import {
  GENESIS_AUDIT_HASH_HEX,
  defaultCryptoBackend,
  minRetentionDays,
  verifyAuditChain,
  type ChainedAuditRecord,
} from "@repo/shared";
import { Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { readUtf8File, requireNonEmptyFlag, requireSubcommand, writeHumanLines } from "./parse.ts";

const AUDIT_USAGE = "pnpm cli audit verify-chain --file <jsonl> [--expected-root <hex>] [--json]";

const AuditRecordLineSchema = Schema.Struct({
  seq: Schema.Int,
  householdId: Schema.String,
  category: Schema.Literals(["Phi", "Vault", "RemoteControl", "VoiceCall", "Emergency", "BreakGlass", "Auth"]),
  resultKind: Schema.Literals(["AllowAudit", "DenyAudit", "ErrorAudit"]),
  actor: Schema.Literals([
    "AuditSenior",
    "AuditPrimaryCaregiver",
    "AuditCaregiver",
    "AuditConcierge",
    "AuditResponder",
    "AuditEnclaveService",
  ]),
  actionCode: Schema.String,
  timestampIso: Schema.String,
  prevHashHex: Schema.String,
  entryHashHex: Schema.String,
  retentionDays: Schema.optionalKey(Schema.Finite),
});

type ParsedAuditLine = typeof AuditRecordLineSchema.Type;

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
    const line = rawLines[i];
    if (line === undefined) continue;
    let rawValue: unknown;
    try {
      rawValue = JSON.parse(line) as unknown;
    } catch {
      return { ok: false, lineNumber: i + 1, reason: "invalid_json_line" };
    }
    const decoded = Schema.decodeUnknownOption(AuditRecordLineSchema)(rawValue);
    if (Option.isNone(decoded)) {
      return { ok: false, lineNumber: i + 1, reason: "invalid_record_schema" };
    }
    records.push(decoded.value);
  }
  return { ok: true, records };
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
  name: "audit",
  summary: "Verify hash-chained HIPAA and SOC 2 WORM audit logs",
  usage: AUDIT_USAGE,
  flags: {
    file: {
      kind: "string",
      short: "f",
      description: "Path to hash-chained audit JSONL file",
    },
    "expected-root": {
      kind: "string",
      description: "Expected 64-char SHA-256 Merkle root hex digest",
    },
  },
  run: ({ flags, positionals }, ctx) => {
    const subError = requireSubcommand(positionals, "verify-chain", AUDIT_USAGE);
    if (subError) return subError;

    const fileFlag = requireNonEmptyFlag(flags.file, "file", AUDIT_USAGE);
    if (!fileFlag.ok) return fileFlag.failure;

    const expectedRootRaw = flags["expected-root"];
    if (expectedRootRaw !== undefined && expectedRootRaw.trim().length === 0) {
      return { ok: false, message: "Flag --expected-root must not be empty.", exitCode: 2 };
    }
    const expectedRoot = expectedRootRaw?.trim();

    const loaded = readUtf8File(ctx.cwd, fileFlag.value);
    if (!loaded.ok) return loaded.failure;

    const emitFail = (lines: readonly string[]) => {
      writeHumanLines(ctx, lines);
    };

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

    if (parsed.records.length === 0) {
      const report: AuditVerifyReport = {
        ok: false,
        verifiedCount: 0,
        headHashHex: GENESIS_AUDIT_HASH_HEX,
        merkleRootHex: GENESIS_AUDIT_HASH_HEX,
        expectedRootMatched: false,
        minRetentionDays,
        reason: "empty_audit_log",
      };
      return buildFailureReport(report, "Audit log JSONL contains no records.", emitFail);
    }

    const verification = verifyAuditChain(defaultCryptoBackend.sha256Hex, parsed.records, expectedRoot);
    if (!verification.ok) {
      const verifiedCount = verification.reason === "merkle_root_mismatch"
        ? verification.count
        : countVerifiedBeforeBreak(parsed.records, verification.headHashHex);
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

    const retentionViolation = parsed.records.find(
      (record) => record.retentionDays !== undefined && record.retentionDays < minRetentionDays,
    );
    if (retentionViolation !== undefined) {
      const observedDays = retentionViolation.retentionDays ?? 0;
      const reason = `retention_below_floor_${String(observedDays)}`;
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
