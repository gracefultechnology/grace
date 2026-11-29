import {
  PhiEnclaveService,
  minWormRetentionDays,
  phiEnclaveInitial,
  phiEnclaveLive,
} from "@repo/platform";
import { AuditLogService, auditLogLive } from "@repo/shared";
import { Effect, Layer, Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { parsePositiveIntFlag, requireSubcommand } from "./parse.ts";

const PRIVACY_USAGE = "pnpm cli privacy crypto-shred --household <int> [--actor <PrivacyOfficer|EnclaveSystem>] [--dry-run | --simulate | --enclave-url <url> --token <token>] [--json]";

type ShredActor = "PrivacyOfficer" | "EnclaveSystem";
type ShredMode = "dry-run" | "simulate" | "live";

interface CryptoShredReport {
  readonly householdId: number;
  readonly mode: ShredMode;
  readonly dryRun: boolean;
  readonly simulated: boolean;
  readonly hdekStatus: "HdekActive" | "HdekDestroyed";
  readonly activePhiStored: boolean;
  readonly backupsRecoverable: boolean;
  readonly identityMapPurged: boolean;
  readonly wormRetentionDays: number;
  readonly wormPseudonymizedOnly: boolean;
  readonly auditSeq: number;
  readonly auditHashHex: string;
}

const LiveShredResponseSchema = Schema.Struct({
  hdekStatus: Schema.Literal("HdekDestroyed"),
  activePhiStored: Schema.Literal(false),
  backupsRecoverable: Schema.Literal(false),
  identityMapPurged: Schema.Literal(true),
  wormRetentionDays: Schema.Int.check(Schema.isGreaterThanOrEqualTo(minWormRetentionDays)),
  wormAuditPreserved: Schema.Literal(true),
  auditRecord: Schema.Struct({
    seq: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    entryHashHex: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
  }),
});

function parseShredActor(raw: string | undefined): ShredActor | undefined {
  if (raw === undefined) return "PrivacyOfficer";
  if (raw === "PrivacyOfficer" || raw === "EnclaveSystem") return raw;
  return undefined;
}

function parseEnclaveTargetUrl(raw: string | undefined): URL | undefined {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.length === 0) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol === "https:") return parsed;
  if (parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
    return parsed;
  }
  return undefined;
}

function formatShredLines(report: CryptoShredReport): readonly string[] {
  const modeLabel = report.mode === "dry-run" ? "DRY-RUN" : report.mode === "simulate" ? "SIMULATED" : "SHREDDED";
  return [
    `privacy crypto-shred: ${modeLabel}  household:${String(report.householdId)}  hdek:${report.hdekStatus}`,
    `  activePhi:${String(report.activePhiStored)}  backupsRecoverable:${String(report.backupsRecoverable)}  identityMapPurged:${String(report.identityMapPurged)}`,
    `  wormRetentionDays:${String(report.wormRetentionDays)}  pseudonymizedOnly:${String(report.wormPseudonymizedOnly)}  auditSeq:${String(report.auditSeq)}`,
    `  auditHash: ${report.auditHashHex}`,
  ];
}

async function executeLiveEnclaveShred(
  enclaveUrl: URL,
  token: string,
  householdId: number,
  opaqueHousehold: string,
): Promise<{ readonly ok: true; readonly report: CryptoShredReport } | { readonly ok: false; readonly message: string }> {
  const endpoint = new URL("/api/product/enclave/privacy/shred", enclaveUrl);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        origin: enclaveUrl.origin,
        "content-type": "application/json",
      },
      body: JSON.stringify({ confirmHouseholdId: opaqueHousehold }),
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `Failed to reach Zone-1 HIPAA enclave at ${endpoint.toString()}: ${detail}` };
  }

  let body: unknown;
  try {
    body = (await response.json()) as unknown;
  } catch {
    body = undefined;
  }

  if (!response.ok) {
    return {
      ok: false,
      message: `Zone-1 HIPAA enclave refused crypto-shred (HTTP ${String(response.status)}).`,
    };
  }

  const decoded = Schema.decodeUnknownOption(LiveShredResponseSchema)(body);
  if (Option.isNone(decoded)) {
    return {
      ok: false,
      message: "Zone-1 HIPAA enclave returned an invalid crypto-shred attestation payload.",
    };
  }

  const data = decoded.value;
  return {
    ok: true,
    report: {
      householdId,
      mode: "live",
      dryRun: false,
      simulated: false,
      hdekStatus: data.hdekStatus,
      activePhiStored: data.activePhiStored,
      backupsRecoverable: data.backupsRecoverable,
      identityMapPurged: data.identityMapPurged,
      wormRetentionDays: data.wormRetentionDays,
      wormPseudonymizedOnly: true,
      auditSeq: data.auditRecord.seq,
      auditHashHex: data.auditRecord.entryHashHex,
    },
  };
}

export const privacyCommand = defineCommand({
  name: "privacy",
  summary: "Execute, simulate, or dry-run per-household H-DEK cryptographic shredding",
  usage: PRIVACY_USAGE,
  flags: {
    household: {
      kind: "string",
      description: "Positive integer household identifier",
    },
    actor: {
      kind: "string",
      description: "Authorized shredding actor: PrivacyOfficer or EnclaveSystem",
    },
    "dry-run": {
      kind: "boolean",
      description: "Inspect household enclave readiness without destroying H-DEK",
    },
    simulate: {
      kind: "boolean",
      description: "Run an explicit in-memory state-machine simulation without touching live RDS/KMS",
    },
    "enclave-url": {
      kind: "string",
      description: "Zone-1 HIPAA enclave HTTPS origin (or GRACE_ENCLAVE_URL env var)",
    },
    token: {
      kind: "string",
      description: "Authenticated enclave bearer token (or GRACE_ENCLAVE_TOKEN env var)",
    },
  },
  run: async ({ flags, positionals }) => {
    const subError = requireSubcommand(positionals, "crypto-shred", PRIVACY_USAGE);
    if (subError) return subError;

    const household = parsePositiveIntFlag(flags.household, "household", PRIVACY_USAGE);
    if (!household.ok) return household.failure;

    const actor = parseShredActor(flags.actor);
    if (actor === undefined) {
      return {
        ok: false,
        message: `Invalid --actor "${flags.actor ?? ""}": expected PrivacyOfficer or EnclaveSystem.`,
        exitCode: 2,
      };
    }

    const dryRun = flags["dry-run"];
    const simulate = flags.simulate;
    if (dryRun && simulate) {
      return {
        ok: false,
        message: "Pass either --dry-run or --simulate, not both.",
        exitCode: 2,
      };
    }

    const householdId = household.value;
    const opaqueHousehold = `hh_${String(householdId)}`;

    if (!dryRun && !simulate) {
      const targetUrl = parseEnclaveTargetUrl(flags["enclave-url"] ?? process.env.GRACE_ENCLAVE_URL);
      const token = (flags.token ?? process.env.GRACE_ENCLAVE_TOKEN ?? "").trim();
      if (targetUrl === undefined || token.length === 0) {
        return {
          ok: false,
          message:
            "Live crypto-shred failed closed: configure --enclave-url (or GRACE_ENCLAVE_URL) and --token (or GRACE_ENCLAVE_TOKEN), or pass --dry-run / --simulate.",
          exitCode: 2,
        };
      }
      const liveResult = await executeLiveEnclaveShred(targetUrl, token, householdId, opaqueHousehold);
      if (!liveResult.ok) {
        return { ok: false, message: liveResult.message, exitCode: 1 };
      }
      return { ok: true, data: liveResult.report, lines: formatShredLines(liveResult.report) };
    }

    const initialEnclave = { ...phiEnclaveInitial, ownerHousehold: householdId };
    const program = Effect.gen(function* () {
      const phi = yield* PhiEnclaveService;
      const audit = yield* AuditLogService;

      if (dryRun) {
        const state = yield* phi.state();
        const appended = yield* audit.append({
          householdId: opaqueHousehold,
          category: "Phi",
          resultKind: "AllowAudit",
          actionCode: "privacy.crypto_shred_dry_run",
          by: "AuditEnclaveService",
        });
        const sealed = yield* audit.sealBatch("AuditEnclaveService");
        const verified = yield* audit.verifyChain(sealed.merkleRootHex);
        return { state, record: appended.record, verified };
      }

      yield* phi.requestDeletion(householdId, "PrivacyOfficer");
      yield* audit.append({
        householdId: opaqueHousehold,
        category: "Phi",
        resultKind: "AllowAudit",
        actionCode: "privacy.deletion_requested_simulated",
        by: "AuditEnclaveService",
      });
      const shredded = yield* phi.executeCryptoShred(householdId, actor);
      const appended = yield* audit.append({
        householdId: opaqueHousehold,
        category: "Phi",
        resultKind: "AllowAudit",
        actionCode: "privacy.hdek_crypto_shredded_simulated",
        by: "AuditEnclaveService",
      });
      const sealed = yield* audit.sealBatch("AuditEnclaveService");
      const verified = yield* audit.verifyChain(sealed.merkleRootHex);
      return { state: shredded.state, record: appended.record, verified };
    });

    const layer = Layer.mergeAll(phiEnclaveLive(initialEnclave), auditLogLive());
    const executed = await Effect.runPromise(Effect.provide(program, layer));

    if (!executed.verified.ok || executed.state.wormRetentionDays < minWormRetentionDays || !executed.state.wormPseudonymizedOnly) {
      return {
        ok: false,
        message: "Cryptographic shred audit verification failed.",
        exitCode: 1,
      };
    }

    const hdekStatus = executed.state.hdekStatus;
    if (hdekStatus !== "HdekActive" && hdekStatus !== "HdekDestroyed") {
      return {
        ok: false,
        message: `Unexpected H-DEK status after shred workflow: ${hdekStatus}`,
        exitCode: 1,
      };
    }

    const mode: ShredMode = dryRun ? "dry-run" : "simulate";
    const report: CryptoShredReport = {
      householdId,
      mode,
      dryRun,
      simulated: true,
      hdekStatus,
      activePhiStored: executed.state.activePhiStored,
      backupsRecoverable: executed.state.backupsRecoverable,
      identityMapPurged: executed.state.identityMapPurged,
      wormRetentionDays: executed.state.wormRetentionDays,
      wormPseudonymizedOnly: executed.state.wormPseudonymizedOnly,
      auditSeq: executed.record.seq,
      auditHashHex: executed.record.entryHashHex,
    };
    return { ok: true, data: report, lines: formatShredLines(report) };
  },
});
