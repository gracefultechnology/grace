import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { minRetentionDays, timingSafeEqualStrings } from "@repo/shared";
import { Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import {
  isLowerSha256Hex,
  parseNonNegativeNumberFlag,
  readUtf8File,
  requireNonEmptyFlag,
  requireSubcommand,
  writeHumanLines,
} from "./parse.ts";

const DR_USAGE = "pnpm cli dr verify-restore --manifest <json> --trusted-key <pem> [--max-rpo-minutes <n>] [--max-rto-minutes <n>] [--json]";
const DEFAULT_MAX_RPO_MINUTES = 15;
const DEFAULT_MAX_RTO_MINUTES = 60;

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/));

const DrRestoreManifestSchema = Schema.Struct({
  drillId: NonBlankText,
  backupId: NonBlankText,
  executedAtIso: NonBlankText,
  rpoMinutes: Schema.Finite,
  rtoMinutes: Schema.Finite,
  backupChecksumSha256: NonBlankText,
  restoredChecksumSha256: Schema.optionalKey(NonBlankText),
  backupFile: Schema.optionalKey(NonBlankText),
  rlsForced: Schema.Boolean,
  hdekPresent: Schema.Boolean,
  wormAuditIntact: Schema.Boolean,
  wormRetentionDays: Schema.optionalKey(Schema.Finite),
  signerPublicKeyPem: Schema.optionalKey(NonBlankText),
  signatureHex: NonBlankText,
});

export type DrRestoreManifest = typeof DrRestoreManifestSchema.Type;
export type UnsignedDrRestoreManifest = Omit<DrRestoreManifest, "signatureHex">;

interface DrRestoreReport {
  readonly ok: boolean;
  readonly rpoMinutes: number;
  readonly rtoMinutes: number;
  readonly maxRpoMinutes: number;
  readonly maxRtoMinutes: number;
  readonly checksumValid: boolean;
  readonly rlsForced: boolean;
  readonly hdekPresent: boolean;
  readonly wormAuditIntact: boolean;
  readonly failures: readonly string[];
}

export function canonicalDrManifestPayload(manifest: UnsignedDrRestoreManifest): string {
  return JSON.stringify([
    "grace-dr-restore-v1",
    manifest.drillId,
    manifest.backupId,
    manifest.executedAtIso,
    manifest.rpoMinutes,
    manifest.rtoMinutes,
    manifest.backupChecksumSha256,
    manifest.restoredChecksumSha256 ?? "",
    manifest.backupFile ?? "",
    manifest.rlsForced,
    manifest.hdekPresent,
    manifest.wormAuditIntact,
    manifest.wormRetentionDays ?? minRetentionDays,
  ]);
}

function verifyManifestSignature(manifest: DrRestoreManifest, trustedPublicKeyPem: string): boolean {
  if (!/^(?:[\da-f]{2})+$/i.test(manifest.signatureHex)) return false;
  try {
    const trustedKey = crypto.createPublicKey(trustedPublicKeyPem);
    return crypto.verify(
      null,
      Buffer.from(canonicalDrManifestPayload(manifest), "utf8"),
      trustedKey,
      Buffer.from(manifest.signatureHex, "hex"),
    );
  } catch {
    return false;
  }
}

function sha256FileStream(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => {
      hash.update(chunk);
    });
    stream.on("error", reject);
    stream.on("end", () => {
      resolve(hash.digest("hex"));
    });
  });
}

function resolveContainedBackupFile(manifestPath: string, backupFile: string): string | undefined {
  if (backupFile.includes("\0") || path.isAbsolute(backupFile)) return undefined;
  const normalized = path.posix.normalize(backupFile.replaceAll("\\", "/"));
  if (normalized === ".." || normalized.startsWith("../") || normalized.startsWith("/")) return undefined;
  let realManifestDir: string;
  try {
    realManifestDir = fs.realpathSync(path.dirname(manifestPath));
  } catch {
    return undefined;
  }
  const resolvedBackup = path.resolve(realManifestDir, backupFile);
  if (!fs.existsSync(resolvedBackup)) return undefined;
  let realBackup: string;
  try {
    realBackup = fs.realpathSync(resolvedBackup);
  } catch {
    return undefined;
  }
  if (!realBackup.startsWith(`${realManifestDir}${path.sep}`)) return undefined;
  if (!fs.statSync(realBackup).isFile()) return undefined;
  return realBackup;
}

async function verifyBackupChecksum(manifest: DrRestoreManifest, manifestPath: string): Promise<boolean> {
  if (!isLowerSha256Hex(manifest.backupChecksumSha256)) return false;
  const hasRestored = manifest.restoredChecksumSha256 !== undefined;
  const hasFile = manifest.backupFile !== undefined;
  if (!hasRestored && !hasFile) return false;

  if (manifest.restoredChecksumSha256 !== undefined) {
    if (!isLowerSha256Hex(manifest.restoredChecksumSha256)) return false;
    if (!timingSafeEqualStrings(manifest.backupChecksumSha256, manifest.restoredChecksumSha256)) return false;
  }

  if (manifest.backupFile !== undefined) {
    const containedBackup = resolveContainedBackupFile(manifestPath, manifest.backupFile);
    if (containedBackup === undefined) return false;
    try {
      const digest = await sha256FileStream(containedBackup);
      if (!timingSafeEqualStrings(manifest.backupChecksumSha256, digest)) return false;
    } catch {
      return false;
    }
  }

  return true;
}

function formatDrLines(report: DrRestoreReport): readonly string[] {
  const status = report.ok ? "PASS" : "FAIL";
  const lines = [
    `dr verify-restore: ${status}  RPO:${String(report.rpoMinutes)}/${String(report.maxRpoMinutes)}m  RTO:${String(report.rtoMinutes)}/${String(report.maxRtoMinutes)}m`,
    `  checksum:${String(report.checksumValid)}  rlsForced:${String(report.rlsForced)}  hdekPresent:${String(report.hdekPresent)}  wormAuditIntact:${String(report.wormAuditIntact)}`,
  ];
  if (report.failures.length > 0) {
    lines.push(`  failures: ${report.failures.join(", ")}`);
  }
  return lines;
}

export const drCommand = defineCommand({
  name: "dr",
  summary: "Verify signed disaster-recovery restore drill manifests",
  usage: DR_USAGE,
  flags: {
    manifest: {
      kind: "string",
      short: "m",
      description: "Path to signed DR restore drill manifest JSON",
    },
    "trusted-key": {
      kind: "string",
      short: "k",
      description: "Path to external trusted Ed25519 signer public key PEM",
    },
    "max-rpo-minutes": {
      kind: "string",
      description: "Maximum allowed RPO in minutes (default: 15)",
    },
    "max-rto-minutes": {
      kind: "string",
      description: "Maximum allowed RTO in minutes (default: 60)",
    },
  },
  run: async ({ flags, positionals }, ctx) => {
    const subError = requireSubcommand(positionals, "verify-restore", DR_USAGE);
    if (subError) return subError;

    const manifestFlag = requireNonEmptyFlag(flags.manifest, "manifest", DR_USAGE);
    if (!manifestFlag.ok) return manifestFlag.failure;

    const trustedKeyFlag = requireNonEmptyFlag(flags["trusted-key"], "trusted-key", DR_USAGE);
    if (!trustedKeyFlag.ok) return trustedKeyFlag.failure;

    const maxRpo = parseNonNegativeNumberFlag(flags["max-rpo-minutes"], DEFAULT_MAX_RPO_MINUTES, "max-rpo-minutes");
    if (!maxRpo.ok) return maxRpo.failure;

    const maxRto = parseNonNegativeNumberFlag(flags["max-rto-minutes"], DEFAULT_MAX_RTO_MINUTES, "max-rto-minutes");
    if (!maxRto.ok) return maxRto.failure;

    const loaded = readUtf8File(ctx.cwd, manifestFlag.value);
    if (!loaded.ok) return loaded.failure;

    const trustedKey = readUtf8File(ctx.cwd, trustedKeyFlag.value);
    if (!trustedKey.ok) return trustedKey.failure;

    let rawManifest: unknown;
    try {
      rawManifest = JSON.parse(loaded.value.content) as unknown;
    } catch {
      return { ok: false, message: `Invalid JSON in DR manifest: ${loaded.value.resolvedPath}`, exitCode: 1 };
    }

    const decoded = Schema.decodeUnknownOption(DrRestoreManifestSchema)(rawManifest);
    if (Option.isNone(decoded)) {
      return { ok: false, message: `DR manifest schema validation failed: ${loaded.value.resolvedPath}`, exitCode: 1 };
    }

    const manifest = decoded.value;
    const failures: string[] = [];

    if (!verifyManifestSignature(manifest, trustedKey.value.content)) failures.push("invalid_manifest_signature");
    if (manifest.rpoMinutes < 0) failures.push("negative_rpo_minutes");
    else if (manifest.rpoMinutes > maxRpo.value) failures.push("rpo_exceeds_limit");
    if (manifest.rtoMinutes < 0) failures.push("negative_rto_minutes");
    else if (manifest.rtoMinutes > maxRto.value) failures.push("rto_exceeds_limit");

    const checksumValid = await verifyBackupChecksum(manifest, loaded.value.resolvedPath);
    if (!checksumValid) failures.push("invalid_backup_checksum");
    if (!manifest.rlsForced) failures.push("rls_not_forced");
    if (!manifest.hdekPresent) failures.push("hdek_not_present");

    const retentionOk = manifest.wormRetentionDays === undefined || manifest.wormRetentionDays >= minRetentionDays;
    if (!retentionOk) failures.push("worm_retention_below_floor");
    const wormAuditIntact = manifest.wormAuditIntact && retentionOk;
    if (!manifest.wormAuditIntact) failures.push("worm_audit_not_intact");

    const report: DrRestoreReport = {
      ok: failures.length === 0,
      rpoMinutes: manifest.rpoMinutes,
      rtoMinutes: manifest.rtoMinutes,
      maxRpoMinutes: maxRpo.value,
      maxRtoMinutes: maxRto.value,
      checksumValid,
      rlsForced: manifest.rlsForced,
      hdekPresent: manifest.hdekPresent,
      wormAuditIntact,
      failures,
    };

    const lines = formatDrLines(report);
    if (!report.ok) {
      writeHumanLines(ctx, lines);
      return {
        ok: false,
        message: `DR restore verification failed: ${failures.join(", ")}`,
        data: report,
        exitCode: 1,
      };
    }
    return { ok: true, data: report, lines };
  },
});
