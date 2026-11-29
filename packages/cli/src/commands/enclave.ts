import fs from "node:fs";
import path from "node:path";
import { isEndpointZoneOneBaa, projectForZoneTwo } from "@repo/platform";
import { AuditLogService, auditLogLive, minRetentionDays } from "@repo/shared";
import { Effect, Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { requireSubcommand, writeHumanLines } from "./parse.ts";

const ENCLAVE_USAGE = "pnpm cli enclave check [--strict] [--json]";
const MAX_SCP_BYTES = 5120;
const IGNORED_DIRS = new Set(["node_modules", "dist", ".wrangler", "gen", ".vibe", ".cache", "artifacts"]);
const ScpDocumentSchema = Schema.Struct({
  Version: Schema.NonEmptyString,
  Statement: Schema.NonEmptyArray(Schema.Unknown),
});

type EnclaveCheckArea =
  | "android-tls"
  | "rls-migrations"
  | "worm-audit"
  | "baa-routing"
  | "zone2-scrubber"
  | "infra-iac";

interface EnclaveCheckItem {
  readonly id: string;
  readonly area: EnclaveCheckArea;
  readonly passed: boolean;
  readonly detail: string;
}

interface EnclaveCheckReport {
  readonly ok: boolean;
  readonly checks: readonly EnclaveCheckItem[];
}

function readOptionalFile(filePath: string): string | undefined {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return undefined;
  return fs.readFileSync(filePath, "utf8");
}

function checkAndroidTls(rootDir: string): EnclaveCheckItem {
  const xmlPath = path.join(rootDir, "apps/app/android/res/xml/network_security.xml");
  const scriptPath = path.join(rootDir, "apps/app/scripts/android.ts");
  const xml = readOptionalFile(xmlPath);
  const script = readOptionalFile(scriptPath);
  const xmlOk = xml !== undefined
    && /cleartextTrafficPermitted="false"/.test(xml)
    && !/cleartextTrafficPermitted="true"/.test(xml);
  const scriptOk = script !== undefined
    && script.includes("checkNetworkSecurity")
    && /!\s*xml\.includes\((["'])[^"']*0xffffffff[^"']*\1\)/.test(script);
  const passed = xmlOk && scriptOk;
  const detail = passed
    ? "network_security.xml disables cleartext and android.ts rejects 0xffffffff"
    : `xmlOk=${String(xmlOk)} scriptRejects0xffffffff=${String(scriptOk)}`;
  return { id: "android-tls-no-cleartext", area: "android-tls", passed, detail };
}

function extractCloudflareProxyByName(mainTf: string): ReadonlyMap<string, boolean> {
  const result = new Map<string, boolean>();
  const blockPattern = /resource\s+"cloudflare_record"\s+"[^"]+"\s*\{([\s\S]*?)\n\}/g;
  for (const match of mainTf.matchAll(blockPattern)) {
    const body = match[1] ?? "";
    const nameMatch = /\bname\s*=\s*"([^"]+)"/.exec(body);
    const proxiedMatch = /\bproxied\s*=\s*(true|false)\b/.exec(body);
    if (nameMatch?.[1] !== undefined && proxiedMatch?.[1] !== undefined) {
      const name = nameMatch[1];
      result.set(name, result.get(name) === true || proxiedMatch[1] === "true");
    }
  }
  return result;
}

function resolveWormRetentionDays(mainTf: string, variablesTf: string | undefined): { readonly modeOk: boolean; readonly days: number | undefined } {
  const lockMatch = /resource\s+"aws_s3_bucket_object_lock_configuration"\s+"[^"]+"\s*\{([\s\S]*?)\n\}/.exec(mainTf);
  if (!lockMatch?.[1]) return { modeOk: false, days: undefined };
  const body = lockMatch[1];
  const modeOk = /\bmode\s*=\s*"COMPLIANCE"/.test(body);
  const literalDays = /\bdays\s*=\s*(\d+)/.exec(body);
  if (literalDays?.[1] !== undefined) {
    return { modeOk, days: Number(literalDays[1]) };
  }
  const varDays = /\bdays\s*=\s*var\.([A-Za-z0-9_]+)/.exec(body);
  if (varDays?.[1] !== undefined && variablesTf !== undefined) {
    const varName = varDays[1];
    const varBlock = new RegExp(`variable\\s+"${varName}"\\s*\\{([\\s\\S]*?)\\n\\}`).exec(variablesTf);
    const defaultMatch = varBlock?.[1] ? /\bdefault\s*=\s*(\d+)/.exec(varBlock[1]) : null;
    if (defaultMatch?.[1] !== undefined) {
      return { modeOk, days: Number(defaultMatch[1]) };
    }
  }
  return { modeOk, days: undefined };
}

function checkInfraIac(rootDir: string): EnclaveCheckItem {
  const enclaveDir = path.join(rootDir, "infra/hipaa-enclave");
  const mainTf = readOptionalFile(path.join(enclaveDir, "main.tf"));
  const scpRaw = readOptionalFile(path.join(enclaveDir, "scp.json"));
  const rlsSql = readOptionalFile(path.join(enclaveDir, "rds-rls.sql"));
  const variablesTf = readOptionalFile(path.join(enclaveDir, "variables.tf"));

  const filesExist = mainTf !== undefined && scpRaw !== undefined && rlsSql !== undefined;
  let scpValid = false;
  let scpBytes = -1;
  if (scpRaw !== undefined) {
    scpBytes = Buffer.byteLength(scpRaw, "utf8");
    try {
      const parsed: unknown = JSON.parse(scpRaw);
      scpValid = Option.isSome(Schema.decodeUnknownOption(ScpDocumentSchema)(parsed)) && scpBytes <= MAX_SCP_BYTES;
    } catch {
      scpValid = false;
    }
  }

  const cfRecords = mainTf !== undefined ? extractCloudflareProxyByName(mainTf) : new Map<string, boolean>();
  const apiGrayCloud = cfRecords.get("api") === false;
  const rtcGrayCloud = cfRecords.get("rtc") === false;
  const worm = mainTf !== undefined ? resolveWormRetentionDays(mainTf, variablesTf) : { modeOk: false, days: undefined };
  const wormOk = worm.modeOk && worm.days !== undefined && worm.days >= minRetentionDays;

  const passed = filesExist && scpValid && apiGrayCloud && rtcGrayCloud && wormOk;
  const detail = passed
    ? `IaC files present, scp.json=${String(scpBytes)}B<=${String(MAX_SCP_BYTES)}B, api/rtc proxied=false, COMPLIANCE=${String(worm.days)}d`
    : `files=${String(filesExist)} scpValid=${String(scpValid)}(${String(scpBytes)}B) apiGray=${String(apiGrayCloud)} rtcGray=${String(rtcGrayCloud)} wormOk=${String(wormOk)}`;
  return { id: "hipaa-enclave-iac", area: "infra-iac", passed, detail };
}

function checkRlsMigrations(rootDir: string): EnclaveCheckItem {
  const rlsSql = readOptionalFile(path.join(rootDir, "infra/hipaa-enclave/rds-rls.sql"));
  const hasForceRls = rlsSql !== undefined && /\bFORCE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(rlsSql);
  const hasNoBypass = rlsSql !== undefined && /\bNOBYPASSRLS\b/i.test(rlsSql);
  const hasAuditTrigger = rlsSql !== undefined
    && /\bCREATE\s+TRIGGER\b[\s\S]*?\bBEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+audit_log\b/i.test(rlsSql)
    && /\bRAISE\s+EXCEPTION\b/i.test(rlsSql);
  const passed = hasForceRls && hasNoBypass && hasAuditTrigger;
  const detail = passed
    ? "rds-rls.sql enforces FORCE ROW LEVEL SECURITY, NOBYPASSRLS, and append-only audit_log trigger"
    : `forceRls=${String(hasForceRls)} nobypassrls=${String(hasNoBypass)} auditTrigger=${String(hasAuditTrigger)}`;
  return { id: "rds-forced-rls-and-worm-trigger", area: "rls-migrations", passed, detail };
}

function scanDirectoryForPattern(rootDir: string, relDir: string, pattern: RegExp): readonly string[] | undefined {
  const baseDir = path.join(rootDir, relDir);
  if (!fs.existsSync(baseDir) || !fs.statSync(baseDir).isDirectory()) return undefined;
  const hits: string[] = [];
  const stack: string[] = [baseDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          stack.push(path.join(current, entry.name));
        }
        continue;
      }
      if (!entry.isFile()) continue;
      const fullPath = path.join(current, entry.name);
      const content = fs.readFileSync(fullPath, "utf8");
      if (pattern.test(content)) {
        hits.push(path.relative(rootDir, fullPath).split(path.sep).join("/"));
      }
    }
  }
  return hits.sort();
}

function checkBaaRouting(rootDir: string): EnclaveCheckItem {
  const cloudHits = scanDirectoryForPattern(rootDir, "apps/cloud", /blooio/i);
  const appHits = scanDirectoryForPattern(rootDir, "apps/app/src", /blooio/i);
  const dirsPresent = cloudHits !== undefined && appHits !== undefined;
  const matchedFiles = [...(cloudHits ?? []), ...(appHits ?? [])];
  const endpointGuardOk = !isEndpointZoneOneBaa("BlooioSms")
    && !isEndpointZoneOneBaa("CloudflareOrangeProxy")
    && isEndpointZoneOneBaa("AwsRdsPostgres");
  const passed = dirsPresent && matchedFiles.length === 0 && endpointGuardOk;
  const detail = passed
    ? "0 blooio references in apps/cloud and apps/app/src; Zone-1 BAA endpoint allowlist verified"
    : `dirsPresent=${String(dirsPresent)} blooioHits=[${matchedFiles.join(", ")}] endpointGuardOk=${String(endpointGuardOk)}`;
  return { id: "baa-routing-zero-blooio", area: "baa-routing", passed, detail };
}

function checkZoneTwoScrubber(): EnclaveCheckItem {
  const blockedUber = projectForZoneTwo("UberGuestVendor", {
    householdId: "hh_probe",
    deliveryAddress: "100 Main St",
    curbsideMobilityNote: "metformin diagnosis",
  });
  const blockedStripe = projectForZoneTwo("StripeVendor", {
    householdId: "hh_probe",
    planCode: "metformin diagnosis",
  });
  const allowedClean = projectForZoneTwo("StripeVendor", {
    householdId: "hh_probe",
    planCode: "grace_care_plus",
  });
  const passed = !blockedUber.ok
    && blockedUber.decision === "BlockedPhiDetected"
    && !blockedStripe.ok
    && blockedStripe.decision === "BlockedPhiDetected"
    && allowedClean.ok
    && allowedClean.decision === "DispatchedClean";
  const detail = passed
    ? 'projectForZoneTwo blocked "metformin diagnosis" (BlockedPhiDetected) and allowed clean Stripe projection'
    : `uber=${blockedUber.decision} stripePhi=${blockedStripe.decision} clean=${allowedClean.decision}`;
  return { id: "zone2-phi-scrubber-fail-closed", area: "zone2-scrubber", passed, detail };
}

async function checkWormAudit(): Promise<EnclaveCheckItem> {
  const program = Effect.gen(function* () {
    const audit = yield* AuditLogService;
    yield* audit.append({
      householdId: "hh_enclave_probe",
      category: "Phi",
      resultKind: "AllowAudit",
      actionCode: "enclave.check.phi_probe",
      by: "AuditEnclaveService",
    });
    yield* audit.append({
      householdId: "hh_enclave_probe",
      category: "Auth",
      resultKind: "AllowAudit",
      actionCode: "enclave.check.worm_seal",
      by: "AuditEnclaveService",
    });
    const sealed = yield* audit.sealBatch("AuditEnclaveService");
    const verification = yield* audit.verifyChain(sealed.merkleRootHex);
    const state = yield* audit.state();
    return { sealed, verification, state };
  });

  const result = await Effect.runPromise(Effect.provide(program, auditLogLive()));
  const passed = result.verification.ok
    && result.verification.expectedRootMatched
    && result.verification.count === 2
    && result.state.retentionDays >= minRetentionDays
    && result.state.ephemeralRaw === "";
  const detail = passed
    ? `AuditLogService sealed 2 chained entries with retention=${String(result.state.retentionDays)}d merkle=${result.sealed.merkleRootHex.slice(0, 16)}...`
    : `ok=${String(result.verification.ok)} count=${String(result.verification.count)} retention=${String(result.state.retentionDays)}`;
  return { id: "worm-audit-merkle-chain", area: "worm-audit", passed, detail };
}

function formatEnclaveLines(report: EnclaveCheckReport): readonly string[] {
  const passedCount = report.checks.filter((check) => check.passed).length;
  const header = `enclave check: ${report.ok ? "PASS" : "FAIL"}  (${String(passedCount)}/${String(report.checks.length)} passed)`;
  return [
    header,
    ...report.checks.map((check) => `  [${check.passed ? "PASS" : "FAIL"}] ${check.area} (${check.id}): ${check.detail}`),
  ];
}

export const enclaveCommand = defineCommand({
  name: "enclave",
  summary: "Verify Sprint 0 HIPAA enclave, TLS, RLS, BAA, scrubber, and WORM invariants",
  usage: ENCLAVE_USAGE,
  flags: {
    strict: {
      kind: "boolean",
      description: "Exit non-zero if any compliance check fails",
    },
  },
  run: async ({ flags, positionals }, ctx) => {
    const subError = requireSubcommand(positionals, "check", ENCLAVE_USAGE);
    if (subError) return subError;

    const checks: readonly EnclaveCheckItem[] = [
      checkAndroidTls(ctx.rootDir),
      checkInfraIac(ctx.rootDir),
      checkRlsMigrations(ctx.rootDir),
      checkBaaRouting(ctx.rootDir),
      checkZoneTwoScrubber(),
      await checkWormAudit(),
    ];

    const allPassed = checks.every((check) => check.passed);
    const report: EnclaveCheckReport = { ok: allPassed, checks };
    const lines = formatEnclaveLines(report);

    if (!allPassed) {
      const failedAreas = checks.filter((check) => !check.passed).map((check) => check.area).join(", ");
      const modeNote = flags.strict ? " (strict)" : "";
      writeHumanLines(ctx, lines);
      return {
        ok: false,
        message: `Enclave compliance check failed${modeNote}: ${failedAreas}`,
        data: report,
        exitCode: 1,
      };
    }
    return { ok: true, data: report, lines };
  },
});
