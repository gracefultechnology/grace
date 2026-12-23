import {
  PhiEnclaveService,
  minWormRetentionDays,
  phiEnclaveInitial,
  phiEnclaveLive,
  platformSentBy,
} from "@repo/platform";
import { AuditLogService, auditLogLive, defaultCryptoBackend, sentBy } from "@repo/shared";
import { Effect, Layer, Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { privacyMeta } from "./descriptors.ts";
import { fetchEnclaveText, parseEnclaveTargetUrl, parseHouseholdFlag, requireSubcommand } from "./parse.ts";


type ShredActor = "PrivacyOfficer" | "EnclaveSystem";
type ShredMode = "dry-run" | "simulate" | "live";

interface CryptoShredReport {
  readonly householdId: number | string;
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
const decodeLiveShredResponse = Schema.decodeUnknownOption(LiveShredResponseSchema);
const LIVE_SHRED_TIMEOUT_MS = 5 * 60_000;

function parseShredActor(raw: string | undefined): ShredActor | undefined {
  if (raw === undefined) return "PrivacyOfficer";
  if (raw === "PrivacyOfficer" || raw === "EnclaveSystem") return raw;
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

export async function executeLiveEnclaveShred(
  enclaveUrl: URL,
  token: string,
  householdId: number | string,
  opaqueHousehold: string,
  timeoutMs = LIVE_SHRED_TIMEOUT_MS,
): Promise<{ readonly ok: true; readonly report: CryptoShredReport } | { readonly ok: false; readonly message: string }> {
  const endpoint = new URL("/api/product/enclave/privacy/shred", enclaveUrl);
  const fetched = await fetchEnclaveText(
    endpoint,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ confirmHouseholdId: opaqueHousehold }),
    },
    timeoutMs,
  );
  if (!fetched.ok) {
    return {
      ok: false,
      message: fetched.timedOut
        ? "Crypto-shred outcome unknown: the enclave did not answer in time and may still be deleting the data. Check the household key status before running it again."
        : fetched.message,
    };
  }
  const { response, text } = fetched;
  if (!response.ok) {
    const detail = text.trim().slice(0, 500);
    return {
      ok: false,
      message: `Zone-1 HIPAA enclave refused crypto-shred (HTTP ${String(response.status)})${detail.length > 0 ? `: ${detail}` : "."}`,
    };
  }

  let body: unknown;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    body = undefined;
  }

  const decoded = decodeLiveShredResponse(body);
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

function deriveOwnerHouseholdNum(householdId: string): number {
  const digest = defaultCryptoBackend.sha256Hex(householdId);
  return 1 + (Number.parseInt(digest.slice(0, 8), 16) % 1_000_000);
}

export const privacyCommand = defineCommand({
  ...privacyMeta,
  run: async ({ flags, positionals }) => {
    const subError = requireSubcommand(positionals, "crypto-shred", privacyMeta.usage);
    if (subError) return subError;

    const household = parseHouseholdFlag(flags.household, "household", privacyMeta.usage, deriveOwnerHouseholdNum);
    if (!household.ok) return household.failure;

    const actor = parseShredActor(flags.actor);
    if (actor === undefined) {
      return {
        ok: false,
        message: `Invalid --actor "${String(flags.actor)}": expected PrivacyOfficer or EnclaveSystem.`,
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

    const { reportId: householdId, confirmHouseholdId: opaqueHousehold, numericOwnerHousehold } = household.value;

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

    const initialEnclave = { ...phiEnclaveInitial, ownerHousehold: numericOwnerHousehold };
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
          by: sentBy("AuditEnclaveService"),
        });
        const sealed = yield* audit.sealBatch(sentBy("AuditEnclaveService"));
        const verified = yield* audit.verifyChain(sealed.merkleRootHex);
        return { state, record: appended.record, verified };
      }

      yield* phi.requestDeletion(numericOwnerHousehold, platformSentBy("PrivacyOfficer"));
      yield* audit.append({
        householdId: opaqueHousehold,
        category: "Phi",
        resultKind: "AllowAudit",
        actionCode: "privacy.deletion_requested_simulated",
        by: sentBy("AuditEnclaveService"),
      });
      const shredded = yield* phi.executeCryptoShred(numericOwnerHousehold, platformSentBy(actor));
      const appended = yield* audit.append({
        householdId: opaqueHousehold,
        category: "Phi",
        resultKind: "AllowAudit",
        actionCode: "privacy.hdek_crypto_shredded_simulated",
        by: sentBy("AuditEnclaveService"),
      });
      const sealed = yield* audit.sealBatch(sentBy("AuditEnclaveService"));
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
