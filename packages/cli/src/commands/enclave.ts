import fs from "node:fs";
import path from "node:path";
import { isEndpointZoneOneBaa, projectForZoneTwo } from "@repo/platform";
import { AuditLogService, auditLogLive, minRetentionDays } from "@repo/shared";
import { Effect, Option, Schema } from "effect";
import { defineCommand } from "../runner.ts";
import { requireSubcommand, writeHumanLines } from "./parse.ts";

const ENCLAVE_USAGE = "pnpm cli enclave check [--strict] [--json]";
const MAX_SCP_BYTES = 5120;
const IGNORED_DIRS = new Set(["node_modules", "dist", ".wrangler", "gen", ".vibe", ".cache", "artifacts", "test", ".terraform"]);
const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".vibe", ".js", ".mjs", ".cjs", ".json", ".jsonc", ".sql", ".tf", ".yml", ".yaml", ".xml"]);
const MIGRATION_FILES = [
  "0200_grace_households_rls.sql",
  "0201_grace_audit_worm.sql",
  "0202_grace_vault_envelopes.sql",
  "0203_grace_documents_concierge.sql",
] as const;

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
  readonly warnings: readonly string[];
}

interface EnclaveCheckReport {
  readonly ok: boolean;
  readonly strict: boolean;
  readonly warnings: readonly string[];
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
  return { id: "android-tls-no-cleartext", area: "android-tls", passed, detail, warnings: [] };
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

function checkAccessLogBucketUsesAes256(mainTf: string, resourceName: string): boolean {
  const block = new RegExp(
    `resource\\s+"aws_s3_bucket_server_side_encryption_configuration"\\s+"${resourceName}"\\s*\\{([\\s\\S]*?)\\n\\}`,
  ).exec(mainTf);
  if (!block?.[1]) return false;
  return /\bsse_algorithm\s*=\s*"AES256"/.test(block[1]) && !/\bsse_algorithm\s*=\s*"aws:kms"/.test(block[1]);
}

function checkInfraIac(rootDir: string): EnclaveCheckItem {
  const enclaveDir = path.join(rootDir, "infra/hipaa-enclave");
  const mainTf = readOptionalFile(path.join(enclaveDir, "main.tf"));
  const scpRaw = readOptionalFile(path.join(enclaveDir, "scp.json"));
  const rlsSql = readOptionalFile(path.join(enclaveDir, "rds-rls.sql"));
  const variablesTf = readOptionalFile(path.join(enclaveDir, "variables.tf"));
  const warnings: string[] = [];

  const filesExist = mainTf !== undefined && scpRaw !== undefined && rlsSql !== undefined;
  let scpValid = false;
  let scpDeniesPublicRds = false;
  let scpCompactBytes = -1;
  if (scpRaw !== undefined) {
    try {
      const parsed: unknown = JSON.parse(scpRaw);
      scpCompactBytes = Buffer.byteLength(JSON.stringify(parsed), "utf8");
      scpValid = Option.isSome(Schema.decodeUnknownOption(ScpDocumentSchema)(parsed)) && scpCompactBytes <= MAX_SCP_BYTES;
      scpDeniesPublicRds = /"rds:PubliclyAccessible"\s*:\s*"true"/.test(scpRaw);
    } catch {
      scpValid = false;
    }
  }

  const cfRecords = mainTf !== undefined ? extractCloudflareProxyByName(mainTf) : new Map<string, boolean>();
  const apiGrayCloud = cfRecords.get("api") === false;
  const rtcGrayCloud = cfRecords.get("rtc") === false;
  const worm = mainTf !== undefined ? resolveWormRetentionDays(mainTf, variablesTf) : { modeOk: false, days: undefined };
  const wormOk = worm.modeOk && worm.days !== undefined && worm.days >= minRetentionDays;
  const accessLogsAes256 = mainTf !== undefined
    && checkAccessLogBucketUsesAes256(mainTf, "document_vault_access_logs")
    && checkAccessLogBucketUsesAes256(mainTf, "compliance_audit_access_logs");
  const logParamZero = mainTf !== undefined && /name\s*=\s*"log_parameter_max_length"\s+value\s*=\s*"0"/.test(mainTf);
  if (mainTf !== undefined && !/path\s*=\s*"\/health"/.test(mainTf)) {
    warnings.push("ALB target group health_check.path does not match /health");
  }

  const passed = filesExist
    && scpValid
    && scpDeniesPublicRds
    && apiGrayCloud
    && rtcGrayCloud
    && wormOk
    && accessLogsAes256
    && logParamZero;
  const detail = passed
    ? `IaC valid, scp.json=${String(scpCompactBytes)}B<=${String(MAX_SCP_BYTES)}B with rds:PubliclyAccessible deny, api/rtc proxied=false, COMPLIANCE=${String(worm.days)}d, access-logs AES256, log_parameter_max_length=0`
    : `files=${String(filesExist)} scpValid=${String(scpValid)}(${String(scpCompactBytes)}B) publicRdsDeny=${String(scpDeniesPublicRds)} apiGray=${String(apiGrayCloud)} rtcGray=${String(rtcGrayCloud)} wormOk=${String(wormOk)} accessLogsAes256=${String(accessLogsAes256)} logParamZero=${String(logParamZero)}`;
  return { id: "hipaa-enclave-iac", area: "infra-iac", passed, detail, warnings };
}

function extractCreatedTables(sql: string): readonly string[] {
  const names: string[] = [];
  for (const match of sql.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z0-9_]+)/gi)) {
    const name = match[1];
    if (name !== undefined && !names.includes(name)) {
      names.push(name);
    }
  }
  return names;
}

function tablesMissingForcedRls(sql: string, tables: readonly string[]): readonly string[] {
  return tables.filter((table) => {
    const enableRe = new RegExp(`\\bALTER\\s+TABLE\\s+${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\b`, "i");
    const forceRe = new RegExp(`\\bALTER\\s+TABLE\\s+${table}\\s+FORCE\\s+ROW\\s+LEVEL\\s+SECURITY\\b`, "i");
    return !enableRe.test(sql) || !forceRe.test(sql);
  });
}

function hasForAllPolicy(sql: string): boolean {
  return /\bCREATE\s+POLICY\b[\s\S]*?\bFOR\s+ALL\b/i.test(sql);
}

function hasWormProtections(sql: string, tableName: string): boolean {
  const rowTrig = new RegExp(`\\bBEFORE\\s+UPDATE\\s+OR\\s+DELETE\\s+ON\\s+${tableName}\\b`, "i").test(sql);
  const truncTrig = new RegExp(`\\bBEFORE\\s+TRUNCATE\\s+ON\\s+${tableName}\\b[\\s\\S]*?\\bFOR\\s+EACH\\s+STATEMENT\\b`, "i").test(sql);
  const revoke = new RegExp(`\\bREVOKE\\s+UPDATE\\s*,\\s*DELETE\\s*,\\s*TRUNCATE\\s+ON\\b[^;]*\\b${tableName}\\b`, "i").test(sql);
  return rowTrig && truncTrig && revoke;
}

const CARE_CIRCLE_POLICY_NAMES = [
  "grace_care_circle_members_rls_select",
  "grace_care_circle_members_rls_insert",
  "grace_care_circle_members_rls_update",
  "grace_care_circle_members_rls_delete",
] as const;

function extractPolicyStatement(sql: string, tableName: string, policyName: string): string | undefined {
  const pattern = new RegExp(`\\bCREATE\\s+POLICY\\s+${policyName}\\s+ON\\s+${tableName}\\b[\\s\\S]*?;`, "i");
  const match = pattern.exec(sql);
  if (!match?.[0]) return undefined;
  return match[0].replace(/\s+/g, " ").trim();
}

function checkCareCircleInviteTokenInvariants(sql: string): readonly string[] {
  const missing: string[] = [];
  const rules: readonly (readonly [string, RegExp, boolean])[] = [
    [
      "grace_current_invite_token_hash_fn",
      /\bCREATE\s+OR\s+REPLACE\s+FUNCTION\s+grace_current_invite_token_hash\s*\(\s*\)\s+RETURNS\s+TEXT\b[\s\S]*?current_setting\(\s*'app\.current_invite_token_hash'\s*,\s*true\s*\)/i,
      true,
    ],
    [
      "invite_token_hash_column_upgrade",
      /\bALTER\s+TABLE\s+grace_care_circle_members\s+ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+invite_token_hash\s+TEXT\b/i,
      true,
    ],
    [
      "invite_token_hash_format_check",
      /invite_token_hash\s+IS\s+NULL\s+OR\s+invite_token_hash\s*~\s*'\^\[0-9a-f\]\{64\}\$'/i,
      true,
    ],
    [
      "invited_requires_token_check",
      /member_status\s*<>\s*'InvitedMember'\s+OR\s*\(\s*account_key\s+IS\s+NULL\s+AND\s+invite_token_hash\s+IS\s+NOT\s+NULL\s*\)/i,
      true,
    ],
    [
      "non_invited_clears_token_check",
      /member_status\s*=\s*'InvitedMember'\s+OR\s+invite_token_hash\s+IS\s+NULL/i,
      true,
    ],
    [
      "drop_legacy_household_account_idx",
      /\bDROP\s+INDEX\s+IF\s+EXISTS\s+idx_grace_care_circle_household_account\b/i,
      true,
    ],
    [
      "active_household_account_idx",
      /\bCREATE\s+UNIQUE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_grace_care_circle_household_account\s+ON\s+grace_care_circle_members\s*\(\s*household_id\s*,\s*account_key\s*\)\s+WHERE\s+account_key\s+IS\s+NOT\s+NULL\s+AND\s+member_status\s*=\s*'ActiveMember'/i,
      true,
    ],
    [
      "drop_legacy_account_key_idx",
      /\bDROP\s+INDEX\s+IF\s+EXISTS\s+idx_grace_care_circle_account_key\b/i,
      true,
    ],
    [
      "no_legacy_account_key_idx",
      /\bCREATE\s+UNIQUE\s+INDEX\b[^;]*\bidx_grace_care_circle_account_key\b/i,
      false,
    ],
    [
      "active_account_key_idx",
      /\bCREATE\s+UNIQUE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_grace_care_circle_active_account_key\s+ON\s+grace_care_circle_members\s*\(\s*account_key\s*\)\s+WHERE\s+account_key\s+IS\s+NOT\s+NULL\s+AND\s+member_status\s*=\s*'ActiveMember'/i,
      true,
    ],
    [
      "invite_token_hash_idx",
      /\bCREATE\s+UNIQUE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+idx_grace_care_circle_invite_token_hash\s+ON\s+grace_care_circle_members\s*\(\s*invite_token_hash\s*\)\s+WHERE\s+invite_token_hash\s+IS\s+NOT\s+NULL/i,
      true,
    ],
  ];
  for (const [label, pattern, shouldMatch] of rules) {
    if (pattern.test(sql) !== shouldMatch) {
      missing.push(label);
    }
  }
  const selectPolicy = extractPolicyStatement(sql, "grace_care_circle_members", "grace_care_circle_members_rls_select");
  if (
    selectPolicy === undefined
    || !selectPolicy.includes("invite_token_hash = grace_current_invite_token_hash()")
    || !selectPolicy.includes("member_status IN ('ActiveMember', 'RevokedMember')")
  ) {
    missing.push("rls_select_invite_token_policy");
  }
  const insertPolicy = extractPolicyStatement(sql, "grace_care_circle_members", "grace_care_circle_members_rls_insert");
  if (
    insertPolicy === undefined
    || !insertPolicy.includes("member_status = 'InvitedMember'")
    || !insertPolicy.includes("account_key IS NULL")
    || !insertPolicy.includes("invite_token_hash IS NOT NULL")
  ) {
    missing.push("rls_insert_invite_token_policy");
  }
  const updatePolicy = extractPolicyStatement(sql, "grace_care_circle_members", "grace_care_circle_members_rls_update");
  if (
    updatePolicy === undefined
    || !updatePolicy.includes("invite_token_hash = grace_current_invite_token_hash()")
    || !updatePolicy.includes("invite_token_hash IS NULL")
  ) {
    missing.push("rls_update_invite_token_policy");
  }
  return missing;
}

function diffCareCirclePolicies(rlsSql: string, householdsSql: string): readonly string[] {
  const drifted: string[] = [];
  for (const policyName of CARE_CIRCLE_POLICY_NAMES) {
    const rlsPolicy = extractPolicyStatement(rlsSql, "grace_care_circle_members", policyName);
    const migPolicy = extractPolicyStatement(householdsSql, "grace_care_circle_members", policyName);
    if (rlsPolicy === undefined || migPolicy === undefined || rlsPolicy !== migPolicy) {
      drifted.push(policyName);
    }
  }
  return drifted;
}

function checkRlsMigrations(rootDir: string): EnclaveCheckItem {
  const rlsSql = readOptionalFile(path.join(rootDir, "infra/hipaa-enclave/rds-rls.sql"));
  const migrationsDir = path.join(rootDir, "apps/cloud/src/migrations");
  const migrationContents: string[] = [];
  const missingMigrations: string[] = [];
  let householdsSql: string | undefined;
  for (const fileName of MIGRATION_FILES) {
    const content = readOptionalFile(path.join(migrationsDir, fileName));
    if (content === undefined) {
      missingMigrations.push(fileName);
    } else {
      migrationContents.push(content);
      if (fileName === "0200_grace_households_rls.sql") {
        householdsSql = content;
      }
    }
  }
  const combinedMigrations = migrationContents.join("\n");

  const rlsTables = rlsSql !== undefined ? extractCreatedTables(rlsSql) : [];
  const rlsMissingForce = rlsSql !== undefined ? tablesMissingForcedRls(rlsSql, rlsTables) : ["rds-rls.sql"];
  const rlsNoForAll = rlsSql !== undefined && !hasForAllPolicy(rlsSql);
  const rlsNoBypass = rlsSql !== undefined && /\bNOBYPASSRLS\b/i.test(rlsSql);
  const rlsAuditWorm = rlsSql !== undefined && hasWormProtections(rlsSql, "audit_log");
  const rlsInviteMissing = rlsSql !== undefined ? checkCareCircleInviteTokenInvariants(rlsSql) : ["rds-rls.sql"];

  const migTables = extractCreatedTables(combinedMigrations);
  const migMissingForce = missingMigrations.length === 0 ? tablesMissingForcedRls(combinedMigrations, migTables) : missingMigrations;
  const migNoForAll = missingMigrations.length === 0 && !hasForAllPolicy(combinedMigrations);
  const migNoBypass = /\bNOBYPASSRLS\b/i.test(combinedMigrations);
  const migAuditWorm = hasWormProtections(combinedMigrations, "grace_audit_log")
    && hasWormProtections(combinedMigrations, "grace_audit_merkle_batches");
  const migSeqGrant = /\bGRANT\s+USAGE\s*,\s*SELECT\s+ON\s+SEQUENCE\s+grace_audit_merkle_batches_batch_id_seq\s+TO\s+grace_app\b/i.test(combinedMigrations);
  const migVaultHardDeny = /\bCREATE\s+POLICY\s+grace_vault_envelopes_rls_select\b[\s\S]*?app_current_actor_role\(\)\s+IN\s*\(\s*'SeniorOwner'\s*,\s*'PrimaryCaregiver'\s*,\s*'CaregiverEditor'\s*\)/i.test(combinedMigrations);
  const migInviteMissing = householdsSql !== undefined
    ? checkCareCircleInviteTokenInvariants(householdsSql)
    : ["0200_grace_households_rls.sql"];
  const policyDrift = rlsSql !== undefined && householdsSql !== undefined
    ? diffCareCirclePolicies(rlsSql, householdsSql)
    : CARE_CIRCLE_POLICY_NAMES;

  const passed = rlsSql !== undefined
    && missingMigrations.length === 0
    && rlsTables.length > 0
    && migTables.length > 0
    && rlsMissingForce.length === 0
    && rlsNoForAll
    && rlsNoBypass
    && rlsAuditWorm
    && rlsInviteMissing.length === 0
    && migMissingForce.length === 0
    && migNoForAll
    && migNoBypass
    && migAuditWorm
    && migSeqGrant
    && migVaultHardDeny
    && migInviteMissing.length === 0
    && policyDrift.length === 0;

  const detail = passed
    ? `rds-rls.sql (${String(rlsTables.length)} tables) and 0200..0203 (${String(migTables.length)} tables) enforce FORCE RLS, split policies, grace_app NOBYPASSRLS + sequence grants, WORM BEFORE TRUNCATE, vault HARD DENY, and invite_token_hash RLS/index parity`
    : `missingMig=[${missingMigrations.join(",")}] rlsMissingForce=[${rlsMissingForce.join(",")}] rlsNoForAll=${String(rlsNoForAll)} rlsWorm=${String(rlsAuditWorm)} rlsInviteMissing=[${rlsInviteMissing.join(",")}] migMissingForce=[${migMissingForce.join(",")}] migNoForAll=${String(migNoForAll)} migNoBypass=${String(migNoBypass)} migWorm=${String(migAuditWorm)} migSeqGrant=${String(migSeqGrant)} migVaultHardDeny=${String(migVaultHardDeny)} migInviteMissing=[${migInviteMissing.join(",")}] policyDrift=[${policyDrift.join(",")}]`;
  return { id: "rds-forced-rls-and-worm-trigger", area: "rls-migrations", passed, detail, warnings: [] };
}

function scanDirectoryForPattern(
  rootDir: string,
  relDir: string,
  pattern: RegExp,
  excludedRelPaths: ReadonlySet<string>,
): readonly string[] | undefined {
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
      if (!SCAN_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
      const fullPath = path.join(current, entry.name);
      const relPath = path.relative(rootDir, fullPath).split(path.sep).join("/");
      if (excludedRelPaths.has(relPath)) continue;
      const content = fs.readFileSync(fullPath, "utf8");
      if (pattern.test(content)) {
        hits.push(relPath);
      }
    }
  }
  return hits.sort();
}

function inspectWranglerTwoZone(rootDir: string): {
  readonly ok: boolean;
  readonly violations: readonly string[];
  readonly warnings: readonly string[];
} {
  const wranglerPath = path.join(rootDir, "apps/cloud/wrangler.jsonc");
  const raw = readOptionalFile(wranglerPath);
  if (raw === undefined) {
    return { ok: false, violations: ["missing apps/cloud/wrangler.jsonc"], warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return { ok: false, violations: ["invalid JSON in apps/cloud/wrangler.jsonc"], warnings: [] };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { ok: false, violations: ["wrangler.jsonc root is not an object"], warnings: [] };
  }
  const rootObj = parsed as Readonly<Record<string, unknown>>;
  const violations: string[] = [];
  const warnings: string[] = [];

  const inspectEnvBlock = (label: string, block: Readonly<Record<string, unknown>>) => {
    const routes = block.routes;
    if (Array.isArray(routes)) {
      for (const route of routes) {
        if (typeof route !== "object" || route === null) continue;
        const r = route as Readonly<Record<string, unknown>>;
        const pattern = typeof r.pattern === "string" ? r.pattern : "";
        const customDomain = r.custom_domain === true;
        if (/^(?:api|rtc)(?:[.-]|$)/i.test(pattern)) {
          violations.push(`${label}.routes forbids Zone-1 hostname "${pattern}" (custom_domain=${String(customDomain)})`);
        }
      }
    }
    if (Array.isArray(block.hyperdrive) && block.hyperdrive.length > 0) {
      violations.push(`${label} binds Hyperdrive on Zone-0 Cloudflare edge`);
    }
    if (block.ai !== undefined) {
      violations.push(`${label} binds Workers AI on Zone-0 Cloudflare edge`);
    }
    if (block.workers_dev === true || block.preview_urls === true) {
      warnings.push(`${label} enables workers_dev or preview_urls`);
    }
    const vars = block.vars;
    if (typeof vars === "object" && vars !== null) {
      const varsRecord = vars as Readonly<Record<string, unknown>>;
      for (const forbiddenVar of ["CHAT_UPSTREAM_MODEL", "CARTESIA_VOICE_ID", "BLOOIO_API_KEY", "BLOOIO_SMS_CHANNEL_ID"]) {
        if (Object.hasOwn(varsRecord, forbiddenVar)) {
          violations.push(`${label}.vars contains forbidden non-BAA Zone-0 binding ${forbiddenVar}`);
        }
      }
    }
  };

  inspectEnvBlock("root", rootObj);
  if (typeof rootObj.env === "object" && rootObj.env !== null) {
    for (const [envName, envValue] of Object.entries(rootObj.env as Readonly<Record<string, unknown>>)) {
      if (typeof envValue === "object" && envValue !== null) {
        inspectEnvBlock(`env.${envName}`, envValue as Readonly<Record<string, unknown>>);
      }
    }
  }
  return { ok: violations.length === 0, violations, warnings };
}

function checkBaaRouting(rootDir: string): EnclaveCheckItem {
  const excluded = new Set(["packages/cli/src/commands/enclave.ts"]);
  const scanRoots: string[] = [];
  for (const container of ["apps", "packages"] as const) {
    const dir = path.join(rootDir, container);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        scanRoots.push(`${container}/${entry.name}`);
      }
    }
  }
  if (fs.existsSync(path.join(rootDir, "infra"))) {
    scanRoots.push("infra");
  }

  const matchedFiles: string[] = [];
  for (const rel of scanRoots) {
    const hits = scanDirectoryForPattern(rootDir, rel, /blooio/i, excluded);
    if (hits !== undefined) {
      matchedFiles.push(...hits);
    }
  }
  const requiredPresent = fs.existsSync(path.join(rootDir, "apps/cloud")) && fs.existsSync(path.join(rootDir, "apps/app/src"));
  const wranglerCheck = inspectWranglerTwoZone(rootDir);
  const endpointGuardOk = !isEndpointZoneOneBaa("BlooioSms")
    && !isEndpointZoneOneBaa("CloudflareOrangeProxy")
    && !isEndpointZoneOneBaa("NonBaaCartesia")
    && !isEndpointZoneOneBaa("CloudflareWorkersAi")
    && isEndpointZoneOneBaa("AwsRdsPostgres");
  const passed = requiredPresent && matchedFiles.length === 0 && wranglerCheck.ok && endpointGuardOk;
  const detail = passed
    ? `0 forbidden Blooio references across ${String(scanRoots.length)} workspace roots; wrangler.jsonc Zone-0 clean; Zone-1 BAA allowlist verified`
    : `requiredPresent=${String(requiredPresent)} blooioHits=[${matchedFiles.join(", ")}] wranglerViolations=[${wranglerCheck.violations.join("; ")}] endpointGuardOk=${String(endpointGuardOk)}`;
  return { id: "baa-routing-zero-blooio", area: "baa-routing", passed, detail, warnings: wranglerCheck.warnings };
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
  return { id: "zone2-phi-scrubber-fail-closed", area: "zone2-scrubber", passed, detail, warnings: [] };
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
  return { id: "worm-audit-merkle-chain", area: "worm-audit", passed, detail, warnings: [] };
}

function formatEnclaveLines(report: EnclaveCheckReport): readonly string[] {
  const passedCount = report.checks.filter((check) => check.passed).length;
  const header = `enclave check: ${report.ok ? "PASS" : "FAIL"}  (${String(passedCount)}/${String(report.checks.length)} passed, ${String(report.warnings.length)} warnings)`;
  const lines = [
    header,
    ...report.checks.map((check) => `  [${check.passed ? "PASS" : "FAIL"}] ${check.area} (${check.id}): ${check.detail}`),
  ];
  for (const warning of report.warnings) {
    lines.push(`  [WARN] ${warning}`);
  }
  return lines;
}

export const enclaveCommand = defineCommand({
  name: "enclave",
  summary: "Verify Sprint 0 HIPAA enclave, TLS, RLS, BAA, scrubber, and WORM invariants",
  usage: ENCLAVE_USAGE,
  flags: {
    strict: {
      kind: "boolean",
      description: "Exit non-zero if any compliance check fails or any warning is present",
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

    const warnings = checks.flatMap((check) => check.warnings);
    const allPassed = checks.every((check) => check.passed);
    const strict = flags.strict;
    const ok = allPassed && (!strict || warnings.length === 0);
    const report: EnclaveCheckReport = { ok, strict, warnings, checks };
    const lines = formatEnclaveLines(report);

    if (!ok) {
      const failedAreas = checks.filter((check) => !check.passed).map((check) => check.area).join(", ");
      const reason = !allPassed ? failedAreas : `${String(warnings.length)} warning(s) under --strict`;
      const modeNote = strict ? " (strict)" : "";
      writeHumanLines(ctx, lines);
      return {
        ok: false,
        message: `Enclave compliance check failed${modeNote}: ${reason}`,
        data: report,
        exitCode: 1,
      };
    }
    return { ok: true, data: report, lines };
  },
});
