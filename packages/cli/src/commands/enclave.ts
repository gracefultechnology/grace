import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { minRetentionDays } from "@repo/shared";
import { Option, Schema } from "effect";
import { type CommandResult, defineCommand } from "../runner.ts";
import { enclaveMeta } from "./descriptors.ts";
import {
  isPlainRecord,
  parseEnclaveTargetUrl,
  readUtf8File,
  requireNonEmptyFlag,
  writeHumanLines,
} from "./parse.ts";

const MAX_SCP_BYTES = 5120;
const LIVE_HEALTH_TIMEOUT_MS = 10_000;
const ENCLAVE_ONLY_BINDINGS = [
  "DATABASE_URL",
  "TLS_CERT_PEM",
  "TLS_KEY_PEM",
  "ENCLAVE_SYSTEM_SECRET",
  "TELNYX_BAA_API_KEY",
  "TELNYX_BAA_API_URL",
  "TELNYX_CONNECTION_ID",
  "CARRIER_WEBHOOK_SECRET",
  "LIVEKIT_BAA_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
  "KMS_API_KEY",
  "KMS_ENDPOINT_URL",
  "KMS_HDEK_ALIAS_PREFIX",
  "S3_API_KEY",
  "S3_ENDPOINT_URL",
  "S3_PHI_BUCKET",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
] as const;

const ScpDocumentSchema = Schema.Struct({
  Version: Schema.NonEmptyString,
  Statement: Schema.NonEmptyArray(Schema.Unknown),
});
const decodeScpDocument = Schema.decodeUnknownOption(ScpDocumentSchema);

const LiveHealthResponseSchema = Schema.Struct({
  status: Schema.Literal("ok"),
  zone: Schema.Literal("zone-1-hipaa-phi-enclave"),
});
const decodeLiveHealthResponse = Schema.decodeUnknownOption(LiveHealthResponseSchema);

const RunTaskSchema = Schema.Struct({
  cluster: Schema.NonEmptyString,
  taskDefinition: Schema.NonEmptyString,
  launchType: Schema.Literal("FARGATE"),
  networkConfiguration: Schema.Struct({
    awsvpcConfiguration: Schema.Struct({
      subnets: Schema.NonEmptyArray(Schema.NonEmptyString),
      securityGroups: Schema.NonEmptyArray(Schema.NonEmptyString),
      assignPublicIp: Schema.Literal("DISABLED"),
    }),
  }),
});
const decodeRunTask = Schema.decodeUnknownOption(Schema.fromJsonString(RunTaskSchema));

const RunTaskReplySchema = Schema.Struct({ tasks: Schema.Array(Schema.Struct({ taskArn: Schema.NonEmptyString })) });
const decodeRunTaskReply = Schema.decodeUnknownOption(Schema.fromJsonString(RunTaskReplySchema));

const StoppedTaskSchema = Schema.Struct({
  tasks: Schema.NonEmptyArray(Schema.Struct({
    lastStatus: Schema.String,
    stoppedReason: Schema.optionalKey(Schema.String),
    containers: Schema.Array(Schema.Struct({ exitCode: Schema.optionalKey(Schema.Int) })),
  })),
});
const decodeStoppedTask = Schema.decodeUnknownOption(Schema.fromJsonString(StoppedTaskSchema));

type EnclaveCheckArea = "android-tls" | "companion-android-tls" | "infra-iac" | "edge-bindings" | "live-health";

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
  let fd: number;
  try {
    fd = fs.openSync(filePath, "r");
  } catch {
    return undefined;
  }
  try {
    if (!fs.fstatSync(fd).isFile()) return undefined;
    return fs.readFileSync(fd, "utf8");
  } catch {
    return undefined;
  } finally {
    fs.closeSync(fd);
  }
}

function isStrictNetworkSecurityXml(xml: string | undefined): boolean {
  if (xml === undefined) return false;
  const withoutDebugOverrides = xml.replace(/<debug-overrides>[\s\S]*?<\/debug-overrides>/gi, "");
  return /cleartextTrafficPermitted="false"/.test(withoutDebugOverrides)
    && !/cleartextTrafficPermitted="true"/.test(withoutDebugOverrides);
}

const httpsOnlyDomains = ["graceforseniors.com", "eliza.app"];

// spec/platform/deviceHardening.md, "Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic"
function checkAndroidTls(rootDir: string): EnclaveCheckItem {
  const xml = readOptionalFile(path.join(rootDir, "apps/app/android/res/xml/network_security.xml")) ?? "";
  const refusing = [...xml.matchAll(/<domain-config cleartextTrafficPermitted="false">([\s\S]*?)<\/domain-config>/g)].map((match) => match[1] ?? "").join("");
  const permitting = xml.replace('<base-config cleartextTrafficPermitted="true" />', "").includes('cleartextTrafficPermitted="true"');
  const refused = xml.includes('<base-config cleartextTrafficPermitted="false"') ||
    httpsOnlyDomains.every((domain) => refusing.includes(`<domain includeSubdomains="true">${domain}</domain>`));
  const passed = refused && !permitting;
  const detail = passed ? "network_security.xml refuses cleartext to Grace's own domains" : "network_security.xml is missing or permits cleartext to Grace's own domains";
  return { id: "android-tls-no-cleartext", area: "android-tls", passed, detail, warnings: [] };
}

function checkCompanionAndroidTls(rootDir: string): EnclaveCheckItem {
  const companionXmlPath = path.join(rootDir, "apps/companion/android/app/src/main/res/xml/network_security_config.xml");
  const fallbackXmlPath = path.join(rootDir, "apps/companion/android/app/src/main/res/xml/network_security.xml");
  const xml = readOptionalFile(companionXmlPath) ?? readOptionalFile(fallbackXmlPath);
  const manifest = readOptionalFile(path.join(rootDir, "apps/companion/android/app/src/main/AndroidManifest.xml"));
  const manifestAllowsCleartext = manifest !== undefined && /android:usesCleartextTraffic="true"/.test(manifest);
  const xmlOk = isStrictNetworkSecurityXml(xml);
  const passed = xmlOk && !manifestAllowsCleartext;
  const detail = passed
    ? "apps/companion/android network_security_config.xml disables cleartext"
    : manifestAllowsCleartext
      ? "apps/companion/android AndroidManifest.xml enables android:usesCleartextTraffic=\"true\""
      : "apps/companion/android network_security_config.xml is missing or permits cleartext";
  return { id: "companion-android-tls-no-cleartext", area: "companion-android-tls", passed, detail, warnings: [] };
}

function zoneOneRecordsAreGrayCloud(mainTf: string): boolean {
  const records = [...mainTf.matchAll(/resource\s+"cloudflare_record"\s+"[^"]+"\s*\{([\s\S]*?)\n\}/g)];
  return records.length > 0 && records.every((record) => /\bproxied\s*=\s*false\b/.test(record[1] ?? ""));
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
  const variablesTf = readOptionalFile(path.join(enclaveDir, "variables.tf"));
  const warnings: string[] = [];

  const filesExist = mainTf !== undefined && scpRaw !== undefined;
  let scpValid = false;
  let scpDeniesPublicRds = false;
  let scpDeniesKeyScopeTag = false;
  let scpCompactBytes = -1;
  if (scpRaw !== undefined) {
    try {
      const parsed: unknown = JSON.parse(scpRaw);
      scpCompactBytes = Buffer.byteLength(JSON.stringify(parsed), "utf8");
      scpValid = Option.isSome(decodeScpDocument(parsed)) && scpCompactBytes <= MAX_SCP_BYTES;
      scpDeniesPublicRds = /"rds:PubliclyAccessible"\s*:\s*"true"/.test(scpRaw);
      scpDeniesKeyScopeTag = /"kms:TagResource"/.test(scpRaw)
        && /"kms:UntagResource"/.test(scpRaw)
        && /"aws:TagKeys"\s*:\s*"GraceKeyScope"/.test(scpRaw);
    } catch {
      scpValid = false;
    }
  }

  const grayCloud = mainTf !== undefined && zoneOneRecordsAreGrayCloud(mainTf);
  const worm = mainTf !== undefined ? resolveWormRetentionDays(mainTf, variablesTf) : { modeOk: false, days: undefined };
  const wormOk = worm.modeOk && worm.days !== undefined && worm.days >= minRetentionDays;
  const accessLogsAes256 = mainTf !== undefined
    && checkAccessLogBucketUsesAes256(mainTf, "compliance_audit_access_logs");
  const errorsTerse = mainTf !== undefined && /name\s*=\s*"log_error_verbosity"\s+value\s*=\s*"terse"/.test(mainTf);
  const logParamZero = mainTf !== undefined && /name\s*=\s*"log_parameter_max_length"\s+value\s*=\s*"0"/.test(mainTf);
  if (mainTf !== undefined && !/path\s*=\s*"\/health"/.test(mainTf)) {
    warnings.push("ALB target group health_check.path does not match /health");
  }

  const passed = filesExist
    && scpValid
    && scpDeniesPublicRds
    && scpDeniesKeyScopeTag
    && grayCloud
    && wormOk
    && accessLogsAes256
    && errorsTerse
    && logParamZero;
  const detail = passed
    ? `IaC valid, scp.json=${String(scpCompactBytes)}B<=${String(MAX_SCP_BYTES)}B with rds:PubliclyAccessible and GraceKeyScope tag-tamper deny, Zone-1 DNS proxied=false, COMPLIANCE=${String(worm.days)}d, access-logs AES256, log_parameter_max_length=0, log_error_verbosity=terse`
    : `files=${String(filesExist)} scpValid=${String(scpValid)}(${String(scpCompactBytes)}B) publicRdsDeny=${String(scpDeniesPublicRds)} keyScopeTagDeny=${String(scpDeniesKeyScopeTag)} grayCloud=${String(grayCloud)} wormOk=${String(wormOk)} accessLogsAes256=${String(accessLogsAes256)} errorsTerse=${String(errorsTerse)} logParamZero=${String(logParamZero)}`;
  return { id: "hipaa-enclave-iac", area: "infra-iac", passed, detail, warnings };
}

function scanJsonStringEnd(source: string, quoteStart: number): number {
  let index = quoteStart + 1;
  while (index < source.length && source[index] !== '"') {
    index += source[index] === "\\" ? 2 : 1;
  }
  return Math.min(source.length, index + 1);
}

function stripJsonc(source: string): string {
  let noComments = "";
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (char === '"') {
      const end = scanJsonStringEnd(source, index);
      noComments += source.slice(index, end);
      index = end;
    } else if (char === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index += 1;
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      index = end === -1 ? source.length : end + 2;
    } else {
      noComments += char;
      index += 1;
    }
  }
  let out = "";
  let pos = 0;
  while (pos < noComments.length) {
    const char = noComments[pos];
    if (char === '"') {
      const end = scanJsonStringEnd(noComments, pos);
      out += noComments.slice(pos, end);
      pos = end;
    } else if (char === ",") {
      let lookahead = pos + 1;
      while (lookahead < noComments.length && /\s/.test(noComments[lookahead] ?? "")) {
        lookahead += 1;
      }
      const nextToken = noComments[lookahead];
      if (nextToken !== "}" && nextToken !== "]") {
        out += ",";
      }
      pos += 1;
    } else {
      out += char;
      pos += 1;
    }
  }
  return out;
}

function inspectWranglerTwoZone(rootDir: string): {
  readonly violations: readonly string[];
  readonly warnings: readonly string[];
} {
  const wranglerPath = path.join(rootDir, "apps/cloud/wrangler.jsonc");
  const raw = readOptionalFile(wranglerPath);
  if (raw === undefined) {
    return { violations: ["missing apps/cloud/wrangler.jsonc"], warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonc(raw)) as unknown;
  } catch {
    return { violations: ["invalid JSONC in apps/cloud/wrangler.jsonc"], warnings: [] };
  }
  if (!isPlainRecord(parsed)) {
    return { violations: ["wrangler.jsonc root is not an object"], warnings: [] };
  }
  const violations: string[] = [];
  const warnings: string[] = [];

  const inspectEnvBlock = (label: string, block: Readonly<Record<string, unknown>>) => {
    const routes = block.routes;
    if (Array.isArray(routes)) {
      for (const route of routes) {
        if (!isPlainRecord(route)) continue;
        const pattern = typeof route.pattern === "string" ? route.pattern : "";
        if (/^(?:enclave|rtc)(?:[.-]|$)/i.test(pattern)) {
          violations.push(`${label}.routes forbids Zone-1 hostname "${pattern}"`);
        }
      }
    }
    if (block.workers_dev === true || block.preview_urls === true) {
      warnings.push(`${label} enables workers_dev or preview_urls`);
    }
    if (isPlainRecord(block.vars)) {
      for (const forbiddenVar of ENCLAVE_ONLY_BINDINGS) {
        if (Object.hasOwn(block.vars, forbiddenVar)) {
          violations.push(`${label}.vars contains enclave-only binding ${forbiddenVar}`);
        }
      }
    }
  };

  inspectEnvBlock("root", parsed);
  if (isPlainRecord(parsed.env)) {
    for (const [envName, envValue] of Object.entries(parsed.env)) {
      if (isPlainRecord(envValue)) {
        inspectEnvBlock(`env.${envName}`, envValue);
      }
    }
  }
  return { violations, warnings };
}

function checkEdgeBindings(rootDir: string): EnclaveCheckItem {
  const { violations, warnings } = inspectWranglerTwoZone(rootDir);
  const passed = violations.length === 0;
  const detail = passed ? "wrangler.jsonc claims no Zone-1 hostname or enclave binding" : violations.join("; ");
  return { id: "edge-claims-no-enclave-binding", area: "edge-bindings", passed, detail, warnings };
}

async function checkLiveEnclaveHealth(enclaveUrl: URL): Promise<EnclaveCheckItem> {
  const endpoint = new URL("/health", enclaveUrl);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      signal: AbortSignal.timeout(LIVE_HEALTH_TIMEOUT_MS),
    });
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      id: "live-enclave-health-probe",
      area: "live-health",
      passed: false,
      detail: `Failed to reach ${endpoint.toString()}: ${detail}`,
      warnings: [],
    };
  }

  const cfProxyDetected = response.headers.has("cf-ray")
    || response.headers.has("cf-connecting-ip")
    || (response.headers.get("server")?.toLowerCase().includes("cloudflare") ?? false);

  let payloadOk: boolean;
  try {
    const body: unknown = await response.json();
    payloadOk = Option.isSome(decodeLiveHealthResponse(body));
  } catch {
    payloadOk = false;
  }

  const passed = response.status === 200 && payloadOk && !cfProxyDetected;
  const detail = passed
    ? `Live Zone-1 ${endpoint.toString()} returned HTTP 200 zone-1-hipaa-phi-enclave with zero Cloudflare proxy headers`
    : `status=${String(response.status)} payloadOk=${String(payloadOk)} cfProxyDetected=${String(cfProxyDetected)}`;
  return { id: "live-enclave-health-probe", area: "live-health", passed, detail, warnings: [] };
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

const MIGRATION_STARTED_BY = "grace-cli-enclave-migrate";
const AWS_EXITS_BEFORE_REQUEST: readonly (number | null)[] = [252, 253];

function runAws(args: readonly string[]): { readonly ok: boolean; readonly neverSent: boolean; readonly output: string } {
  const result = spawnSync("aws", [...args, "--output", "json"], { encoding: "utf8" });
  if (result.error) return { ok: false, neverSent: result.pid === 0, output: result.error.message };
  return { ok: result.status === 0, neverSent: AWS_EXITS_BEFORE_REQUEST.includes(result.status), output: result.status === 0 ? result.stdout : result.stderr.trim() };
}

function runMigration(rawTask: string | undefined, dryRun: boolean, cwd: string): CommandResult {
  const taskFlag = requireNonEmptyFlag(rawTask, "task", enclaveMeta.usage);
  if (!taskFlag.ok) return taskFlag.failure;
  const file = readUtf8File(cwd, taskFlag.value);
  if (!file.ok) return file.failure;
  const decoded = decodeRunTask(file.value.content);
  if (Option.isNone(decoded)) {
    return { ok: false, message: `${file.value.resolvedPath} is not the output of "tofu output -json enclave_migrate_run_task".`, exitCode: 2 };
  }
  const task = decoded.value;
  if (dryRun) {
    return { ok: true, data: { action: "dry-run", task }, lines: [`would run ${task.taskDefinition} on ${task.cluster}`] };
  }

  const started = runAws(["ecs", "run-task", "--cli-input-json", JSON.stringify({ ...task, startedBy: MIGRATION_STARTED_BY })]);
  const reply = started.ok ? Option.getOrUndefined(decodeRunTaskReply(started.output)) : undefined;
  const taskArn = reply?.tasks[0]?.taskArn;
  if (taskArn === undefined) {
    const notStarted = started.neverSent || reply !== undefined;
    return {
      ok: false,
      message: notStarted
        ? `aws ecs run-task started no task: ${started.output}`
        : `Migration outcome unknown: aws ecs run-task gave no usable reply, and may have started a task. Look for it with "aws ecs list-tasks --cluster ${task.cluster} --started-by ${MIGRATION_STARTED_BY}", with and without "--desired-status STOPPED", before running it again. ${started.output}`.trim(),
      data: { action: "migrate", outcome: notStarted ? "not-started" : "unknown" },
    };
  }

  const target = ["--cluster", task.cluster, "--tasks", taskArn];
  const waited = runAws(["ecs", "wait", "tasks-stopped", ...target]);
  const described = waited.ok ? runAws(["ecs", "describe-tasks", ...target]) : waited;
  const stopped = described.ok ? Option.getOrUndefined(decodeStoppedTask(described.output))?.tasks[0] : undefined;
  if (stopped?.lastStatus !== "STOPPED") {
    return {
      ok: false,
      message: `Migration outcome unknown for ${taskArn}; read its log stream before running it again. ${described.output}`.trim(),
      data: { action: "migrate", taskArn, outcome: "unknown" },
    };
  }
  const exitCodes = stopped.containers.map((container) => container.exitCode);
  if (exitCodes.length === 0 || exitCodes.some((code) => code !== 0)) {
    return {
      ok: false,
      message: `Migration task ${taskArn} failed: ${stopped.stoppedReason ?? "no reason reported"}`,
      data: { action: "migrate", taskArn, outcome: "failed", exitCodes },
    };
  }
  return { ok: true, data: { action: "migrate", taskArn, outcome: "migrated" }, lines: [`enclave schema migrated by ${taskArn}`] };
}

export const enclaveCommand = defineCommand({
  ...enclaveMeta,
  run: async ({ flags, positionals }, ctx) => {
    const [subcommand, ...extra] = positionals;
    if (extra.length > 0 || (subcommand !== "check" && subcommand !== "migrate")) {
      return { ok: false, message: `Usage: ${enclaveMeta.usage}`, exitCode: 2 };
    }
    if (subcommand === "migrate") return runMigration(flags.task, flags["dry-run"], ctx.cwd);

    const enclaveUrlFlag = flags["enclave-url"];
    let liveUrl: URL | undefined;
    if (enclaveUrlFlag !== undefined) {
      const enclaveUrlRaw = enclaveUrlFlag.trim();
      liveUrl = parseEnclaveTargetUrl(enclaveUrlRaw);
      if (liveUrl === undefined) {
        return {
          ok: false,
          message: `Invalid --enclave-url "${enclaveUrlFlag}": expected an HTTPS Zone-1 origin (or localhost for testing).`,
          exitCode: 2,
        };
      }
    }

    const checks: EnclaveCheckItem[] = [
      checkAndroidTls(ctx.rootDir),
      checkCompanionAndroidTls(ctx.rootDir),
      checkInfraIac(ctx.rootDir),
      checkEdgeBindings(ctx.rootDir),
    ];
    if (liveUrl !== undefined) {
      checks.push(await checkLiveEnclaveHealth(liveUrl));
    }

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
