import {
  PhiEnclaveService,
  minWormRetentionDays,
  phiEnclaveInitial,
  phiEnclaveLive,
} from "@repo/platform";
import { AuditLogService, auditLogLive } from "@repo/shared";
import { Effect, Layer } from "effect";
import { defineCommand } from "../runner.ts";
import { parsePositiveIntFlag, requireSubcommand } from "./parse.ts";

const PRIVACY_USAGE = "pnpm cli privacy crypto-shred --household <int> [--actor <PrivacyOfficer|EnclaveSystem>] [--dry-run] [--json]";

type ShredActor = "PrivacyOfficer" | "EnclaveSystem";

interface CryptoShredReport {
  readonly householdId: number;
  readonly dryRun: boolean;
  readonly hdekStatus: "HdekActive" | "HdekDestroyed";
  readonly activePhiStored: boolean;
  readonly backupsRecoverable: boolean;
  readonly identityMapPurged: boolean;
  readonly wormRetentionDays: number;
  readonly wormPseudonymizedOnly: boolean;
  readonly auditSeq: number;
  readonly auditHashHex: string;
}

function parseShredActor(raw: string | undefined): ShredActor | undefined {
  if (raw === undefined) return "PrivacyOfficer";
  if (raw === "PrivacyOfficer" || raw === "EnclaveSystem") return raw;
  return undefined;
}

function formatShredLines(report: CryptoShredReport): readonly string[] {
  const mode = report.dryRun ? "DRY-RUN" : "SHREDDED";
  return [
    `privacy crypto-shred: ${mode}  household:${String(report.householdId)}  hdek:${report.hdekStatus}`,
    `  activePhi:${String(report.activePhiStored)}  backupsRecoverable:${String(report.backupsRecoverable)}  identityMapPurged:${String(report.identityMapPurged)}`,
    `  wormRetentionDays:${String(report.wormRetentionDays)}  pseudonymizedOnly:${String(report.wormPseudonymizedOnly)}  auditSeq:${String(report.auditSeq)}`,
    `  auditHash: ${report.auditHashHex}`,
  ];
}

export const privacyCommand = defineCommand({
  name: "privacy",
  summary: "Execute or dry-run per-household H-DEK cryptographic shredding",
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
    const householdId = household.value;
    const opaqueHousehold = `hh_${String(householdId)}`;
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
        actionCode: "privacy.deletion_requested",
        by: "AuditEnclaveService",
      });
      const shredded = yield* phi.executeCryptoShred(householdId, actor);
      const appended = yield* audit.append({
        householdId: opaqueHousehold,
        category: "Phi",
        resultKind: "AllowAudit",
        actionCode: "privacy.hdek_crypto_shredded",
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

    const report: CryptoShredReport = {
      householdId,
      dryRun,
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
