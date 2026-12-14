import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { minRetentionDays, timingSafeEqualStrings } from "@repo/shared";
import { Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { drMeta } from "./descriptors.ts";
import {
  isLowerSha256Hex,
  parseNonNegativeNumberFlag,
  readUtf8File,
  requireNonEmptyFlag,
  requireSubcommand,
  writeHumanLines,
} from "./parse.ts";

const DEFAULT_MAX_RPO_MINUTES = 15;
const DEFAULT_MAX_RTO_MINUTES = 60;

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/));

const NO_FILE = -1;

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
  wormRetentionDays: Schema.Finite,
  signatureHex: NonBlankText,
});

const decodeDrRestoreManifest = Schema.decodeUnknownOption(DrRestoreManifestSchema);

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
    manifest.wormRetentionDays,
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

function sha256FileStream(fd: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream("", { fd, autoClose: true });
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
  let realBackup: string;
  try {
    realBackup = fs.realpathSync(path.resolve(realManifestDir, backupFile));
  } catch {
    return undefined;
  }
  return realBackup.startsWith(`${realManifestDir}${path.sep}`) ? realBackup : undefined;
}

function sha256RegularFile(filePath: string): Promise<string | undefined> {
  let fd = NO_FILE;
  try {
    fd = fs.openSync(filePath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    if (!fs.fstatSync(fd).isFile()) {
      fs.closeSync(fd);
      return Promise.resolve(undefined);
    }
  } catch {
    if (fd !== NO_FILE) fs.closeSync(fd);
    return Promise.resolve(undefined);
  }
  return sha256FileStream(fd);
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
    const digest = await sha256RegularFile(containedBackup).catch(() => undefined);
    if (digest === undefined || !timingSafeEqualStrings(manifest.backupChecksumSha256, digest)) return false;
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
  ...drMeta,
  run: async ({ flags, positionals }, ctx) => {
    const subError = requireSubcommand(positionals, "verify-restore", drMeta.usage);
    if (subError) return subError;

    const manifestFlag = requireNonEmptyFlag(flags.manifest, "manifest", drMeta.usage);
    if (!manifestFlag.ok) return manifestFlag.failure;

    const trustedKeyFlag = requireNonEmptyFlag(flags["trusted-key"], "trusted-key", drMeta.usage);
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

    const decoded = decodeDrRestoreManifest(rawManifest);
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

    const retentionOk = manifest.wormRetentionDays >= minRetentionDays;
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
