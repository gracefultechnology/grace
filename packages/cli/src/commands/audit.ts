import {
  GENESIS_AUDIT_HASH_HEX,
  defaultCryptoBackend,
  minRetentionDays,
  verifyAuditChain,
  type AuditActor,
  type AuditCategory,
  type AuditResultKind,
  type ChainedAuditRecord,
} from "@repo/shared";
import { Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { auditMeta } from "./descriptors.ts";
import {
  fetchEnclaveText,
  parseEnclaveTargetUrl,
  readUtf8File,
  requireSubcommand,
  writeHumanLines,
} from "./parse.ts";

const LIVE_AUDIT_TIMEOUT_MS = 15_000;

const AUDIT_CATEGORIES = [
  "Phi",
  "Vault",
  "RemoteControl",
  "VoiceCall",
  "Emergency",
  "BreakGlass",
  "Auth",
] as const satisfies readonly [AuditCategory, ...AuditCategory[]];

const AUDIT_RESULT_KINDS = [
  "AllowAudit",
  "DenyAudit",
  "ErrorAudit",
] as const satisfies readonly [AuditResultKind, ...AuditResultKind[]];

const AUDIT_ACTORS = [
  "AuditSenior",
  "AuditPrimaryCaregiver",
  "AuditCaregiver",
  "AuditConcierge",
  "AuditResponder",
  "AuditEnclaveService",
] as const satisfies readonly [AuditActor, ...AuditActor[]];

const AuditRecordLineSchema = Schema.Struct({
  seq: Schema.Int,
  householdId: Schema.String,
  category: Schema.Literals(AUDIT_CATEGORIES),
  resultKind: Schema.Literals(AUDIT_RESULT_KINDS),
  actor: Schema.Literals(AUDIT_ACTORS),
  actionCode: Schema.String,
  timestampIso: Schema.String,
  prevHashHex: Schema.String,
  entryHashHex: Schema.String,
  retentionDays: Schema.optionalKey(Schema.Finite),
});

const LiveAuditChainResponseSchema = Schema.Struct({
  retentionMinDays: Schema.Finite,
  records: Schema.Array(AuditRecordLineSchema),
});

type ParsedAuditLine = typeof AuditRecordLineSchema.Type;
const decodeAuditRecordLine = Schema.decodeUnknownOption(AuditRecordLineSchema);
const decodeLiveAuditChainResponse = Schema.decodeUnknownOption(LiveAuditChainResponseSchema);

interface AuditVerifyReport {
  readonly ok: boolean;
  readonly verifiedCount: number;
  readonly headHashHex: string;
  readonly merkleRootHex: string;
  readonly expectedRootMatched: boolean;
  readonly minRetentionDays: number;
  readonly brokenAtSeq?: number;
  readonly reason?: string;
}

type ParseLinesOutcome =
  | { readonly ok: true; readonly records: readonly ParsedAuditLine[] }
  | { readonly ok: false; readonly lineNumber: number; readonly reason: string };

function parseAuditJsonl(content: string): ParseLinesOutcome {
  const rawLines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const records: ParsedAuditLine[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i] ?? "";
    let rawValue: unknown;
    try {
      rawValue = JSON.parse(line) as unknown;
    } catch {
      return { ok: false, lineNumber: i + 1, reason: "invalid_json_line" };
    }
    const decoded = decodeAuditRecordLine(rawValue);
    if (Option.isNone(decoded)) {
      return { ok: false, lineNumber: i + 1, reason: "invalid_record_schema" };
    }
    records.push(decoded.value);
  }
  return { ok: true, records };
}

async function fetchLiveAuditRecords(
  enclaveUrl: URL,
  token: string,
  expectedRoot: string | undefined,
): Promise<
  | { readonly ok: true; readonly records: readonly ParsedAuditLine[]; readonly retentionMinDays: number }
  | { readonly ok: false; readonly message: string }
> {
  const endpoint = new URL("/api/product/enclave/audit/chain", enclaveUrl);
  if (expectedRoot !== undefined) {
    endpoint.searchParams.set("expectedRoot", expectedRoot);
  }
  const fetched = await fetchEnclaveText(
    endpoint,
    {
      method: "GET",
      headers: {
        authorization: `Bearer ${token}`,
        origin: enclaveUrl.origin,
      },
    },
    LIVE_AUDIT_TIMEOUT_MS,
  );
  if (!fetched.ok) return fetched;
  const { response, text } = fetched;
  if (!response.ok && response.status !== 409) {
    const detail = text.trim().slice(0, 500);
    return {
      ok: false,
      message: `Zone-1 HIPAA enclave refused audit chain read (HTTP ${String(response.status)})${detail.length > 0 ? `: ${detail}` : "."}`,
    };
  }

  let body: unknown;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, message: "Zone-1 HIPAA enclave returned malformed JSON for audit chain." };
  }

  const decoded = decodeLiveAuditChainResponse(body);
  if (Option.isNone(decoded)) {
    return { ok: false, message: "Zone-1 HIPAA enclave returned an invalid audit chain payload." };
  }
  return { ok: true, records: decoded.value.records, retentionMinDays: decoded.value.retentionMinDays };
}

function countVerifiedBeforeBreak(records: readonly ChainedAuditRecord[], headHashHex: string): number {
  if (headHashHex === GENESIS_AUDIT_HASH_HEX) return 0;
  const idx = records.findIndex((record) => record.entryHashHex === headHashHex);
  return idx >= 0 ? idx + 1 : 0;
}

function formatAuditLines(report: AuditVerifyReport): readonly string[] {
  const status = report.ok ? "PASS" : "FAIL";
  const lines = [
    `audit verify-chain: ${status}  verified:${String(report.verifiedCount)}  minRetentionDays:${String(report.minRetentionDays)}  expectedRootMatched:${String(report.expectedRootMatched)}`,
    `  head:   ${report.headHashHex}`,
    `  merkle: ${report.merkleRootHex}`,
  ];
  if (report.reason !== undefined) {
    const seqPart = report.brokenAtSeq !== undefined ? ` seq:${String(report.brokenAtSeq)}` : "";
    lines.push(`  reason: ${report.reason}${seqPart}`);
  }
  return lines;
}

function buildFailureReport(
  report: AuditVerifyReport,
  message: string,
  write: (lines: readonly string[]) => void,
) {
  write(formatAuditLines(report));
  return { ok: false as const, message, data: report, exitCode: 1 };
}

export const auditCommand = defineCommand({
  ...auditMeta,
  run: async ({ flags, positionals }, ctx) => {
    const subError = requireSubcommand(positionals, "verify-chain", auditMeta.usage);
    if (subError) return subError;

    const expectedRootRaw = flags["expected-root"];
    if (expectedRootRaw !== undefined && expectedRootRaw.trim().length === 0) {
      return { ok: false, message: "Flag --expected-root must not be empty.", exitCode: 2 };
    }
    const expectedRoot = expectedRootRaw?.trim();

    const fileRaw = flags.file?.trim() ?? "";
    const enclaveUrlRaw = flags["enclave-url"]?.trim() ?? "";
    if (fileRaw.length > 0 && enclaveUrlRaw.length > 0) {
      return { ok: false, message: "Pass either --file or --enclave-url, not both.", exitCode: 2 };
    }
    if (fileRaw.length === 0 && enclaveUrlRaw.length === 0) {
      return { ok: false, message: `Missing required --file or --enclave-url. Usage: ${auditMeta.usage}`, exitCode: 2 };
    }

    const emitFail = (lines: readonly string[]) => {
      writeHumanLines(ctx, lines);
    };

    let records: readonly ParsedAuditLine[];
    let reportedRetentionFloor: number | undefined;
    if (enclaveUrlRaw.length > 0) {
      const targetUrl = parseEnclaveTargetUrl(enclaveUrlRaw);
      if (targetUrl === undefined) {
        return {
          ok: false,
          message: `Invalid --enclave-url "${enclaveUrlRaw}": expected an HTTPS Zone-1 origin (or localhost for testing).`,
          exitCode: 2,
        };
      }
      const token = (flags.token ?? process.env.GRACE_ENCLAVE_TOKEN ?? "").trim();
      if (token.length === 0) {
        return {
          ok: false,
          message: "Live audit verification requires --token or GRACE_ENCLAVE_TOKEN.",
          exitCode: 2,
        };
      }
      const fetched = await fetchLiveAuditRecords(targetUrl, token, expectedRoot);
      if (!fetched.ok) {
        return { ok: false, message: fetched.message, exitCode: 1 };
      }
      records = fetched.records;
      reportedRetentionFloor = fetched.retentionMinDays;
    } else {
      const loaded = readUtf8File(ctx.cwd, fileRaw);
      if (!loaded.ok) return loaded.failure;
      const parsed = parseAuditJsonl(loaded.value.content);
      if (!parsed.ok) {
        const report: AuditVerifyReport = {
          ok: false,
          verifiedCount: 0,
          headHashHex: GENESIS_AUDIT_HASH_HEX,
          merkleRootHex: GENESIS_AUDIT_HASH_HEX,
          expectedRootMatched: false,
          minRetentionDays,
          brokenAtSeq: parsed.lineNumber,
          reason: parsed.reason,
        };
        return buildFailureReport(report, `Audit chain parse failed at line ${String(parsed.lineNumber)}: ${parsed.reason}`, emitFail);
      }
      records = parsed.records;
    }

    if (records.length === 0) {
      const report: AuditVerifyReport = {
        ok: false,
        verifiedCount: 0,
        headHashHex: GENESIS_AUDIT_HASH_HEX,
        merkleRootHex: GENESIS_AUDIT_HASH_HEX,
        expectedRootMatched: false,
        minRetentionDays,
        reason: "empty_audit_log",
      };
      return buildFailureReport(report, "Audit log contains no records.", emitFail);
    }

    const verification = verifyAuditChain(defaultCryptoBackend.sha256Hex, records, expectedRoot);
    if (!verification.ok) {
      const verifiedCount = verification.reason === "merkle_root_mismatch"
        ? verification.count
        : countVerifiedBeforeBreak(records, verification.headHashHex);
      const report: AuditVerifyReport = {
        ok: false,
        verifiedCount,
        headHashHex: verification.headHashHex,
        merkleRootHex: verification.merkleRootHex,
        expectedRootMatched: verification.expectedRootMatched,
        minRetentionDays,
        ...(verification.brokenAtSeq !== undefined ? { brokenAtSeq: verification.brokenAtSeq } : {}),
        ...(verification.reason !== undefined ? { reason: verification.reason } : {}),
      };
      return buildFailureReport(report, `Audit chain verification failed: ${verification.reason ?? "invalid_chain"}`, emitFail);
    }

    if (reportedRetentionFloor !== undefined && reportedRetentionFloor < minRetentionDays) {
      const reason = `retention_below_floor_${String(reportedRetentionFloor)}`;
      const report: AuditVerifyReport = {
        ok: false,
        verifiedCount: verification.count,
        headHashHex: verification.headHashHex,
        merkleRootHex: verification.merkleRootHex,
        expectedRootMatched: verification.expectedRootMatched,
        minRetentionDays,
        reason,
      };
      return buildFailureReport(report, `Audit retention floor violation: ${reason}`, emitFail);
    }

    const retentionViolation = records
      .flatMap((record) => (record.retentionDays !== undefined && record.retentionDays < minRetentionDays
        ? [{ seq: record.seq, retentionDays: record.retentionDays }]
        : []))
      .at(0);
    if (retentionViolation !== undefined) {
      const reason = `retention_below_floor_${String(retentionViolation.retentionDays)}`;
      const report: AuditVerifyReport = {
        ok: false,
        verifiedCount: verification.count,
        headHashHex: verification.headHashHex,
        merkleRootHex: verification.merkleRootHex,
        expectedRootMatched: verification.expectedRootMatched,
        minRetentionDays,
        brokenAtSeq: retentionViolation.seq,
        reason,
      };
      return buildFailureReport(report, `Audit retention floor violation at seq ${String(retentionViolation.seq)}: ${reason}`, emitFail);
    }

    const report: AuditVerifyReport = {
      ok: true,
      verifiedCount: verification.count,
      headHashHex: verification.headHashHex,
      merkleRootHex: verification.merkleRootHex,
      expectedRootMatched: verification.expectedRootMatched,
      minRetentionDays,
    };
    return { ok: true, data: report, lines: formatAuditLines(report) };
  },
});
