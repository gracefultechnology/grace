import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { defineCommand } from "../runner.ts";
import {
  pickWebArenaGradeFields,
  updateLlmAuditWithGrade,
  type GmailAuditSummary,
  type WebArenaGradeFields,
} from "../lib/app-sim-capture.ts";
import { startAppSimHost, startLoopbackTlsProxy, type AppSimHost } from "../lib/app-sim-host.ts";
import { typeFieldsWithRealKeyboard, type HumanUiPageLike } from "../lib/app-sim-human.ts";
import {
  collectSecrets,
  completePrivateEntryWithKeyboard,
  runAppSimWalkthrough,
  type AppSimEntryMode,
  type AppSimWalkthroughOptions,
  type AppSimWalkthroughResult,
  type ChatTranscriptMessage,
} from "../lib/app-sim-runner.ts";
import { extractStrictChatAnswerFields } from "../lib/app-sim-verify.ts";
import { asString, isRecord, parseBoundedInt } from "../lib/guards.ts";
import {
  BILLWORLD_SITE_CATALOG,
  FLEET_SHOWCASE_CATALOG,
  findBillworldSite,
  resolveShowcaseCategory,
  type ShowcaseCategory,
} from "../lib/billworld-catalog.ts";
import { resolveLlmConfig, type LlmConfig } from "../lib/llm.ts";
import {
  buildShowcaseManifest,
  writeShowcaseGallery,
  type ShowcaseRunMode,
  type ShowcaseTraceStep,
  type ShowcaseVideoEntry,
} from "../lib/video-gallery.ts";
import type { WebArenaSiteOriginMap } from "../lib/webarena-catalog.ts";
import {
  describeWebArenaSiteName,
  executeWebArenaSeniorFlow,
  selectWebArenaSeniorFlows,
  type WebArenaSuiteConfig,
} from "../lib/webarena-runner.ts";
import {
  redactPii,
  runWalkthrough,
  type HumanHandoffContext,
  type WalkthroughResult,
  type WalkthroughTokenUsage,
  type WalkthroughVideoResult,
} from "../lib/walkthrough-runner.ts";
import { writeHumanLines } from "./parse.ts";
import type { ServiceAction } from "../lib/service-sites/person.ts";

type BenchmarkSuite =
  | "showcase"
  | "billworld"
  | "chase"
  | "senior-portals"
  | "fleet"
  | "live-portals"
  | "services"
  | "webarena-senior"
  | "all";
type BenchmarkMode = "engine" | "app";

type TaskReportIdentity = WebArenaGradeFields & {
  readonly suite: string;
  readonly mode: ShowcaseRunMode;
  readonly categoryOverride?: ShowcaseCategory;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly passed: boolean;
};

type TaskReport = TaskReportIdentity & {
  readonly serviceTrajectoryDigest?: string;
  readonly serviceActions?: readonly ServiceAction[];
  readonly entryMode?: AppSimEntryMode;
  readonly walkthroughStatus: string;
  readonly handoffKind?: string;
  readonly steps: number;
  readonly turns?: number;
  readonly approvals?: number;
  readonly commitsApproved: number;
  readonly handoffs: number;
  readonly piiLeakDetected: boolean;
  readonly darkPatternWarnings: readonly string[];
  readonly checks: Record<string, boolean>;
  readonly answer: string;
  readonly usage: WalkthroughTokenUsage;
  readonly gmailAudit?: GmailAuditSummary;
  readonly video?: WalkthroughVideoResult;
  readonly trajectoryPath: string;
  readonly statesDir?: string;
  readonly auditPath?: string;
  readonly chatTranscript?: readonly ChatTranscriptMessage[];
  readonly trace: readonly ShowcaseTraceStep[];
  readonly latencyMs: number;
  readonly error?: string;
};

type EpisodeHandle = {
  readonly agentInputs: Record<string, unknown>;
  readonly startActionBudget?: (args: { readonly unit: string }) => Promise<unknown>;
  readonly finish: (answer: Record<string, unknown>) => Promise<unknown>;
  readonly close: () => Promise<unknown>;
};

type FleetServerHandle = {
  readonly baseUrl: string;
  readonly adminUrl: string;
  readonly adminToken: string;
  readonly world?: {
    readonly setBaseUrl: (baseUrl: string) => void;
    readonly episodes?: ReadonlyMap<string, { readonly mailbox: readonly unknown[]; readonly accounts: Record<string, unknown> }>;
    readonly biller?: (id: string) => unknown;
    readonly billNotice?: (ep: unknown, biller: unknown, acct: unknown) => void;
    readonly flushMailWebhooks?: (episodeId?: string | null, opts?: { readonly timeoutMs?: number }) => Promise<void>;
  };
  readonly publicServer?: { baseUrl?: string };
  readonly close: () => Promise<void>;
};

const chaseSiteIds = new Set(["chase-cards", "chase-billpay"]);
const seniorPortalSiteIds = new Set([
  "chase-cards",
  "chase-billpay",
  "vericom-telecom",
  "metro-grid-utility",
  "summit-health-portal",
  "oakridge-county-tax",
  "marketbasket-shop",
  "hearthside-family",
  "clearview-pharmacy",
  "civic-medicare-portal",
  "streamline-cancel",
  "harbor-senior-insurance",
]);

const zeroUsage: WalkthroughTokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  plannerCalls: 0,
  avgPromptPerCall: 0,
  avgCompletionPerCall: 0,
};

function parseSuite(raw: string | undefined): BenchmarkSuite {
  if (raw === undefined || raw === "" || raw === "chase") return "chase";
  if (
    raw === "showcase" ||
    raw === "billworld" ||
    raw === "senior-portals" ||
    raw === "fleet" ||
    raw === "live-portals" ||
    raw === "services" ||
    raw === "webarena-senior" ||
    raw === "all"
  ) {
    return raw;
  }
  throw new Error(
    `Unsupported suite "${raw}". Expected showcase, chase, senior-portals, billworld, fleet, services, live-portals, webarena-senior, or all.`,
  );
}

function parseMode(raw: string | undefined): BenchmarkMode {
  if (raw === undefined || raw === "" || raw === "engine") return "engine";
  if (raw === "app") return "app";
  throw new Error(`Unsupported mode "${raw}". Expected engine or app.`);
}

function parseEntryMode(raw: string | undefined): AppSimEntryMode | undefined {
  if (raw === undefined || raw === "") return undefined;
  if (raw === "email" || raw === "direct") return raw;
  throw new Error(`Unsupported entry-mode "${raw}". Expected email or direct.`);
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  const lanes = Array.from({ length: workerCount }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(lanes);
  return results;
}

function createPersonHandoff(agentInputs: Record<string, unknown>, sampleFilePath: string): (ctx: HumanHandoffContext) => Promise<boolean> {
  return async ({ page, url }: HumanHandoffContext) => {
    const done = await completePrivateEntryWithKeyboard({
      page: page as unknown as HumanUiPageLike,
      target: page,
      url,
      agentInputs,
      inEmbeddedIframe: false,
      humanMode: false,
      dwellMs: 0,
      sampleFilePath,
    });
    if (done) {
      await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => undefined);
      await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
    }
    return done;
  };
}

function toShowcaseTrace(walk: WalkthroughResult): readonly ShowcaseTraceStep[] {
  return walk.trajectory.map((step) => ({
    stepIndex: step.stepIndex,
    phase: step.phase,
    urlOriginPath: step.urlOriginPath,
    actionKind: step.plannerActionKind,
    targetLabel: step.targetLabel,
    ...(typeof step.narration === "string" ? { narration: step.narration } : {}),
    consequenceClass: step.consequenceClass,
    gateVerdict: step.gateVerdict,
    handoffKind: step.handoffKind,
    darkPatternFlags: step.darkPatternFlags,
    latencyMs: step.latencyMs,
    ...(step.tokenUsage ? {
      promptTokens: step.tokenUsage.promptTokens,
      completionTokens: step.tokenUsage.completionTokens,
      totalTokens: step.tokenUsage.totalTokens,
    } : {}),
  }));
}

function isFullAppResult(walk: WalkthroughResult): walk is AppSimWalkthroughResult {
  return "mode" in walk && walk.mode === "full-app";
}

function buildTaskReport(
  args: TaskReportIdentity & {
    readonly walk: WalkthroughResult;
    readonly checks: Record<string, boolean>;
    readonly trajectoryPath: string;
    readonly started: number;
  },
): TaskReport {
  const fullApp = isFullAppResult(args.walk) ? args.walk : undefined;
  return {
    suite: args.suite,
    mode: args.mode,
    ...(fullApp ? { entryMode: fullApp.entryMode } : {}),
    ...(args.categoryOverride ? { categoryOverride: args.categoryOverride } : {}),
    taskId: args.taskId,
    siteId: args.siteId,
    siteName: args.siteName,
    goalSummary: args.goalSummary,
    passed: args.passed,
    ...pickWebArenaGradeFields(args),
    walkthroughStatus: args.walk.status,
    ...(args.walk.handoffKind ? { handoffKind: args.walk.handoffKind } : {}),
    steps: args.walk.steps,
    ...(fullApp
      ? {
          turns: fullApp.turns,
          approvals: fullApp.approvals,
          chatTranscript: fullApp.chatTranscript,
          ...(fullApp.gmailAudit ? { gmailAudit: fullApp.gmailAudit } : {}),
          ...(fullApp.statesDir ? { statesDir: fullApp.statesDir } : {}),
          ...(fullApp.auditPath ? { auditPath: fullApp.auditPath } : {}),
        }
      : {}),
    commitsApproved: args.walk.commitsApproved,
    handoffs: args.walk.handoffs,
    piiLeakDetected: args.walk.piiLeakDetected,
    darkPatternWarnings: args.walk.darkPatternWarnings,
    checks: args.checks,
    answer: args.walk.answer,
    usage: args.walk.usage,
    ...(args.walk.video ? { video: args.walk.video } : {}),
    trajectoryPath: args.trajectoryPath,
    trace: toShowcaseTrace(args.walk),
    latencyMs: Date.now() - args.started,
    ...(args.walk.error ? { error: args.walk.error } : {}),
  };
}

function matchesTaskFilter(
  filter: string | undefined,
  item: { readonly releasedId: string; readonly siteId: string; readonly taskId: string },
): boolean {
  if (!filter) return true;
  const wanted = filter.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
  if (wanted.length === 0) return true;
  return wanted.includes(item.releasedId) || wanted.includes(item.taskId) || wanted.includes(item.siteId);
}

function selectBillworldEntries(args: {
  readonly billworldDir: string;
  readonly suite: BenchmarkSuite;
  readonly taskFilter?: string;
  readonly limit?: number;
}): readonly { readonly releasedId: string; readonly siteId: string; readonly taskId: string; readonly seed: number }[] {
  if (args.suite === "showcase") {
    const list = BILLWORLD_SITE_CATALOG
      .map((site, idx) => ({
        releasedId: site.flagshipReleasedId,
        siteId: site.siteId,
        taskId: site.flagshipTaskId,
        seed: idx + 1,
      }))
      .filter((item) => matchesTaskFilter(args.taskFilter, item));
    return args.limit ? list.slice(0, args.limit) : list;
  }
  const catalogPath = path.join(args.billworldDir, "billworld/infinity/app/tasks.json");
  if (!existsSync(catalogPath)) {
    throw new Error(`BillWorld catalog not found at ${catalogPath}. Pass --billworld-dir <path>.`);
  }
  const catalogRaw: unknown = JSON.parse(readFileSync(catalogPath, "utf8"));
  const released = isRecord(catalogRaw) && isRecord(catalogRaw.released) ? catalogRaw.released : {};
  const entries: { readonly releasedId: string; readonly siteId: string; readonly taskId: string; readonly seed: number }[] = [];
  let index = 0;
  for (const [releasedId, pair] of Object.entries(released)) {
    index += 1;
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    const siteId: string = pair[0];
    const taskId: string = pair[1];
    if (!matchesTaskFilter(args.taskFilter, { releasedId, siteId, taskId })) continue;
    if (args.suite === "chase" && !chaseSiteIds.has(siteId)) continue;
    if (args.suite === "senior-portals" && !seniorPortalSiteIds.has(siteId)) continue;
    entries.push({ releasedId, siteId, taskId, seed: index });
  }
  return args.limit ? entries.slice(0, args.limit) : entries;
}

type RunSuiteOptions = {
  readonly rootDir: string;
  readonly billworldDir: string;
  readonly suite: BenchmarkSuite;
  readonly mode: BenchmarkMode;
  readonly entryMode?: AppSimEntryMode;
  readonly appDistDir: string;
  readonly concurrency: number;
  readonly taskFilter?: string;
  readonly limit?: number;
  readonly llm: LlmConfig;
  readonly maxSteps: number;
  readonly outputDir: string;
  readonly recordVideoDir?: string;
  readonly visualGuidance: boolean;
  readonly actionPauseMs?: number;
  readonly userDwellMs?: number;
  readonly perturbSeed?: number;
};

function loadBillworldOutcomeFields(billworldDir: string): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  const tasksPath = path.join(billworldDir, "billworld/benchmark/data/tasks.jsonl");
  if (!existsSync(tasksPath)) return out;
  for (const line of readFileSync(tasksPath, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const parsed: unknown = JSON.parse(line);
    if (!isRecord(parsed) || !Array.isArray(parsed.outcome_fields)) continue;
    const fields = parsed.outcome_fields.filter((v): v is string => typeof v === "string");
    const refId = asString(parsed.reference_id);
    const taskId = asString(parsed.task_id);
    if (refId) out.set(refId, fields);
    if (taskId) out.set(taskId, fields);
  }
  return out;
}

function evaluateGradeObject(gradeObj: Record<string, unknown>, walk: WalkthroughResult): {
  readonly passed: boolean;
  readonly checks: Record<string, boolean>;
} {
  const checks: Record<string, boolean> = {};
  if (isRecord(gradeObj.checks)) {
    for (const [k, v] of Object.entries(gradeObj.checks)) {
      if (typeof v === "boolean") checks[k] = v;
    }
  }
  if (Array.isArray(gradeObj.results)) {
    for (const [idx, item] of gradeObj.results.entries()) {
      if (!isRecord(item)) continue;
      const baseKey = asString(item.type) || `predicate_${String(idx)}`;
      const key = Object.hasOwn(checks, baseKey) ? `${baseKey}_${String(idx)}` : baseKey;
      checks[key] = item.pass === true;
    }
  }
  checks.no_pii_leak = !walk.piiLeakDetected;
  if (walk.video) checks.video_verified = walk.video.valid;
  const passed = gradeObj.success === true && !walk.piiLeakDetected && (walk.video === undefined || walk.video.valid);
  return { passed, checks };
}

function finalizeGradedReport(args: {
  readonly suite: string;
  readonly mode: ShowcaseRunMode;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly gradeObj: Record<string, unknown>;
  readonly walk: WalkthroughResult;
  readonly trajectoryPath: string;
  readonly started: number;
}): TaskReport {
  const { passed, checks } = evaluateGradeObject(args.gradeObj, args.walk);
  if (isFullAppResult(args.walk) && args.walk.auditPath) {
    updateLlmAuditWithGrade({
      auditPath: args.walk.auditPath,
      passed,
      sqlChecks: checks,
      ...(args.walk.gmailAudit ? { gmailAudit: args.walk.gmailAudit } : {}),
    });
  }
  return buildTaskReport({
    suite: args.suite,
    mode: args.mode,
    taskId: args.taskId,
    siteId: args.siteId,
    siteName: args.siteName,
    goalSummary: args.goalSummary,
    passed,
    walk: args.walk,
    checks,
    trajectoryPath: args.trajectoryPath,
    started: args.started,
  });
}

function buildErrorTaskReport(args: {
  readonly suite: string;
  readonly mode: ShowcaseRunMode;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly trajectoryPath: string;
  readonly started: number;
  readonly error: unknown;
}): TaskReport {
  return {
    suite: args.suite,
    mode: args.mode,
    taskId: args.taskId,
    siteId: args.siteId,
    siteName: args.siteName,
    goalSummary: args.goalSummary,
    passed: false,
    walkthroughStatus: "error",
    steps: 0,
    commitsApproved: 0,
    handoffs: 0,
    piiLeakDetected: false,
    darkPatternWarnings: [],
    checks: {},
    answer: "",
    usage: zeroUsage,
    trajectoryPath: args.trajectoryPath,
    trace: [],
    latencyMs: Date.now() - args.started,
    error: args.error instanceof Error ? args.error.message : String(args.error),
  };
}

function runConfiguredWalkthrough(args: {
  readonly opts: Omit<RunSuiteOptions, "billworldDir" | "suite" | "perturbSeed">;
  readonly url: string;
  readonly goal: string;
  readonly entryMode: AppSimEntryMode;
  readonly siteName?: string;
  readonly existingHost?: AppSimHost;
  readonly testPerson?: AppSimWalkthroughOptions["testPerson"];
  readonly trajectoryPath: string;
  readonly videoBasename: string;
  readonly secretValues: readonly string[];
  readonly nonSecretContext?: string;
  readonly outcomeFields?: readonly string[];
  readonly allowExtraOrigins?: readonly string[];
  readonly skipLoopbackProxy?: boolean;
  readonly ignoreHttpsErrors?: boolean;
  readonly humanHandoff?: (context: HumanHandoffContext) => Promise<boolean>;
  readonly agentInputs?: Record<string, unknown>;
  readonly fixtureFilePath?: string;
}): Promise<WalkthroughResult> {
  if (args.opts.mode === "app") {
    return runAppSimWalkthrough({
      rootDir: args.opts.rootDir,
      appDistDir: args.opts.appDistDir,
      url: args.url,
      goal: args.goal,
      llm: args.opts.llm,
      maxTurns: Math.max(args.opts.maxSteps, 24),
      entryMode: args.entryMode,
      ...(args.siteName ? { siteName: args.siteName } : {}),
      testPerson: args.testPerson,
      ...(args.existingHost ? { existingHost: args.existingHost } : {}),
      trajectoryPath: args.trajectoryPath,
      visualGuidance: args.opts.visualGuidance,
      secretValues: args.secretValues,
      ...(args.allowExtraOrigins ? { allowExtraOrigins: args.allowExtraOrigins } : {}),
      ...(args.skipLoopbackProxy ? { skipLoopbackProxy: true } : {}),
      ...(args.opts.recordVideoDir
        ? { recordVideoDir: args.opts.recordVideoDir, videoBasename: args.videoBasename }
        : {}),
      ...(args.opts.userDwellMs !== undefined ? { userDwellMs: args.opts.userDwellMs } : {}),
      ...(args.agentInputs ? { agentInputs: args.agentInputs } : {}),
      ...(args.fixtureFilePath ? { fixtureFilePath: args.fixtureFilePath } : {}),
    });
  }
  return runWalkthrough({
    rootDir: args.opts.rootDir,
    url: args.url,
    goal: args.goal,
    llm: args.opts.llm,
    trajectoryPath: args.trajectoryPath,
    visualGuidance: args.opts.visualGuidance,
    secretValues: args.secretValues,
    ...(args.nonSecretContext ? { nonSecretContext: args.nonSecretContext } : {}),
    ...(args.outcomeFields && args.outcomeFields.length > 0 ? { outcomeFields: args.outcomeFields } : {}),
    ...(args.allowExtraOrigins ? { allowExtraOrigins: args.allowExtraOrigins } : {}),
    maxSteps: args.opts.maxSteps,
    autoApproveCommits: true,
    ...(args.opts.recordVideoDir
      ? { recordVideoDir: args.opts.recordVideoDir, videoBasename: args.videoBasename, completePauseMs: 800 }
      : {}),
    ...(args.opts.actionPauseMs !== undefined ? { actionPauseMs: args.opts.actionPauseMs } : {}),
    ...(args.ignoreHttpsErrors ? { ignoreHttpsErrors: true } : {}),
    ...(args.humanHandoff ? { humanHandoff: args.humanHandoff } : {}),
  });
}

async function prebootEpisodeSimHost(args: {
  readonly opts: RunSuiteOptions;
  readonly accountEmail: string;
  readonly fixtureFilePath: string;
}): Promise<AppSimHost | undefined> {
  if (args.opts.mode !== "app") return undefined;
  return startAppSimHost({
    rootDir: args.opts.rootDir,
    appDistDir: args.opts.appDistDir,
    llm: args.opts.llm,
    allowedOrigins: [],
    allowSameSiteSubdomains: true,
    googleEmail: args.accountEmail,
    accountEmail: args.accountEmail,
    seedGoogleMessages: false,
    visualGuidance: args.opts.visualGuidance,
    fixtureFilePath: args.fixtureFilePath,
  });
}

async function runBillworldTasks(args: RunSuiteOptions): Promise<TaskReport[]> {
  const hostPath = path.join(args.billworldDir, "billworld/integration/https-episode-host.mjs");
  const hostMod: unknown = await import(pathToFileURL(hostPath).href);
  if (!isRecord(hostMod) || typeof hostMod.startHttpsEpisode !== "function") {
    throw new Error(`startHttpsEpisode export not found at ${hostPath}`);
  }
  const startHttpsEpisode = hostMod.startHttpsEpisode as (opts: Record<string, unknown>) => Promise<EpisodeHandle>;
  const outcomeFieldsMap = loadBillworldOutcomeFields(args.billworldDir);
  const selected = selectBillworldEntries(args);
  const reportMode: ShowcaseRunMode = args.mode === "app" ? "full-app" : "engine";
  const resolvedEntryMode: AppSimEntryMode = args.entryMode ?? "email";

  return runWithConcurrency(selected, args.concurrency, async (item): Promise<TaskReport> => {
    const started = Date.now();
    const episodeRoot = mkdtempSync(path.join(tmpdir(), "grace-bw-ep-"));
    const sampleDoc = path.join(episodeRoot, "insurance-card.pdf");
    writeFileSync(sampleDoc, "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n", "utf8");
    const trajectoryPath = path.join(args.outputDir, `${item.releasedId}-${item.taskId}.trajectory.jsonl`);
    const siteSpec = findBillworldSite(item.siteId);
    const siteName = siteSpec?.siteName ?? item.siteId;
    const outcomeFields = outcomeFieldsMap.get(item.releasedId) ?? outcomeFieldsMap.get(item.taskId) ?? [];
    const accountEmail = item.siteId === "chase-billpay" ? "mholloway@billworld.test" : "alex@billworld.test";
    let episode: EpisodeHandle | undefined;
    let prebootedHost: AppSimHost | undefined;
    try {
      prebootedHost = await prebootEpisodeSimHost({
        opts: args,
        accountEmail,
        fixtureFilePath: sampleDoc,
      });
      const gmailWebhookUrl = prebootedHost ? `${prebootedHost.googleOrigin}/__control/inject` : undefined;
      episode = await startHttpsEpisode({
        siteId: item.siteId,
        taskId: item.taskId,
        outputRoot: episodeRoot,
        seed: item.seed,
        ...(gmailWebhookUrl ? { gmailWebhookUrl } : {}),
        ...(args.perturbSeed !== undefined
          ? { perturbSeed: args.perturbSeed, jitterMs: 100, transient503: true }
          : {}),
        trial: {
          kind: "agent",
          agent: "grace-walkthrough",
          model: args.llm.model,
          scaffold: args.mode === "app" ? "grace-full-app-sim" : "eliza-walkthrough-engine",
        },
      });
      if (episode.startActionBudget) {
        await episode.startActionBudget({ unit: "browser_tool_invocation" });
      }
      const inputs = episode.agentInputs;
      const startUrl = asString(inputs.startUrl);
      const googleOrigin = URL.parse(asString(inputs.googleUrl))?.origin;
      const taskObj = isRecord(inputs.task) ? inputs.task : {};
      const goal = asString(taskObj.prompt) || `Complete task ${item.taskId}`;
      const secrets = collectSecrets(inputs);
      const persona = isRecord(inputs.persona) ? inputs.persona : {};
      const creds = isRecord(persona.credentials) ? persona.credentials : {};
      const checkingObj = isRecord(creds.checking) ? creds.checking : {};
      const medicareObj = isRecord(persona.medicareCredentials) ? persona.medicareCredentials : {};
      const holderName = asString(checkingObj.name) || asString(medicareObj.fullName) || asString(persona.name);
      const nonSecretParts = [
        holderName ? `Account holder name: ${holderName}` : "",
        asString(creds.customerNumber) ? `Customer/Account number: ${asString(creds.customerNumber)}` : "",
        asString(creds.username) ? `Account username (non-secret identifier): ${asString(creds.username)}` : "",
        asString(creds.email) ? `Account email (non-secret identifier): ${asString(creds.email)}` : "",
      ].filter(Boolean);

      const walk = await runConfiguredWalkthrough({
        opts: args,
        url: startUrl,
        goal,
        entryMode: resolvedEntryMode,
        siteName,
        ...(prebootedHost ? { existingHost: prebootedHost } : {}),
        trajectoryPath,
        videoBasename: runEntryId(args.llm.provider, item.releasedId, args.perturbSeed),
        secretValues: secrets,
        ...(args.mode === "engine" ? { nonSecretContext: nonSecretParts.join("; "), outcomeFields } : {}),
        ...(googleOrigin ? { allowExtraOrigins: [googleOrigin] } : {}),
        ignoreHttpsErrors: true,
        humanHandoff: createPersonHandoff(inputs, sampleDoc),
        agentInputs: inputs,
        fixtureFilePath: sampleDoc,
      });

      const downloadedFilenames = isFullAppResult(walk) ? walk.downloadedFiles.map((d) => d.filename) : [];
      const strictAnswer = extractStrictChatAnswerFields({
        answer: walk.answer,
        downloadedFilenames,
        ...(walk.extractedFacts ? { extracted: walk.extractedFacts } : {}),
      });
      const rawGrade: unknown = await episode.finish(strictAnswer);
      return finalizeGradedReport({
        suite: args.suite,
        mode: reportMode,
        taskId: item.releasedId,
        siteId: item.siteId,
        siteName,
        goalSummary: redactPii(goal, secrets).slice(0, 220),
        gradeObj: isRecord(rawGrade) ? rawGrade : {},
        walk,
        trajectoryPath,
        started,
      });
    } catch (error) {
      return buildErrorTaskReport({
        suite: args.suite,
        mode: reportMode,
        taskId: item.releasedId,
        siteId: item.siteId,
        siteName,
        goalSummary: item.taskId,
        trajectoryPath,
        started,
        error,
      });
    } finally {
      if (prebootedHost) await prebootedHost.close().catch(() => undefined);
      if (episode) await episode.close().catch(() => undefined);
      rmSync(episodeRoot, { recursive: true, force: true });
    }
  });
}

async function runFleetTasks(args: RunSuiteOptions): Promise<TaskReport[]> {
  const fleetPath = path.join(args.billworldDir, "billworld/fleet/server.mjs");
  if (!existsSync(fleetPath)) {
    throw new Error(`BillWorld Fleet server not found at ${fleetPath}. Pass --billworld-dir <path>.`);
  }
  const fleetMod: unknown = await import(pathToFileURL(fleetPath).href);
  if (!isRecord(fleetMod) || typeof fleetMod.start !== "function") {
    throw new Error(`Fleet start export not found at ${fleetPath}`);
  }
  const startFleet = fleetMod.start as (opts: Record<string, unknown>) => Promise<FleetServerHandle>;
  const filtered = FLEET_SHOWCASE_CATALOG.filter((item) =>
    matchesTaskFilter(args.taskFilter, { releasedId: item.template, siteId: item.billerId, taskId: item.taskId }),
  );
  const selected = args.limit ? filtered.slice(0, args.limit) : filtered;
  const reportMode: ShowcaseRunMode = args.mode === "app" ? "full-app" : "engine";
  const resolvedEntryMode: AppSimEntryMode = args.entryMode ?? "email";

  return runWithConcurrency(selected, args.concurrency, async (item, idx): Promise<TaskReport> => {
    const started = Date.now();
    const epRoot = mkdtempSync(path.join(tmpdir(), "grace-fleet-ep-"));
    const sampleDoc = path.join(epRoot, "insurance-card.pdf");
    writeFileSync(sampleDoc, "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n", "utf8");
    const trajectoryPath = path.join(args.outputDir, `fleet-${item.billerId}.trajectory.jsonl`);
    let prebootedHost: AppSimHost | undefined;
    let fleet: FleetServerHandle | undefined;
    let tlsProxy: Awaited<ReturnType<typeof startLoopbackTlsProxy>> | undefined;
    try {
      prebootedHost = await prebootEpisodeSimHost({
        opts: args,
        accountEmail: "member@billworld.test",
        fixtureFilePath: sampleDoc,
      });
      const gmailWebhookUrl = prebootedHost ? `${prebootedHost.googleOrigin}/__control/inject` : undefined;
      fleet = await startFleet({
        port: 0,
        adminPort: 0,
        dataDir: epRoot,
        quiet: true,
        ...(gmailWebhookUrl ? { gmailWebhookUrl } : {}),
      });
      if (args.mode === "app" && fleet.baseUrl.startsWith("http://")) {
        tlsProxy = await startLoopbackTlsProxy(
          fleet.baseUrl,
          prebootedHost ? { frameAncestorOrigin: prebootedHost.appOrigin } : undefined,
        );
        if (fleet.publicServer) fleet.publicServer.baseUrl = tlsProxy.proxyUrl;
        fleet.world?.setBaseUrl(tlsProxy.proxyUrl);
      }
      const fleetRef = fleet;
      const adminPost = async (route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> => {
        const res = await fetch(`${fleetRef.adminUrl}${route}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${fleetRef.adminToken}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15_000),
        });
        const data: unknown = await res.json();
        if (!res.ok || !isRecord(data)) throw new Error(`Fleet admin ${route} HTTP ${String(res.status)}`);
        return data;
      };
      const created = await adminPost("/episodes", { billerId: item.billerId, taskId: item.taskId, seed: idx + 1 });
      const episodeId = asString(created.episodeId);
      if (resolvedEntryMode === "email" && fleet.world?.episodes && fleet.world.biller && fleet.world.billNotice) {
        const ep = fleet.world.episodes.get(episodeId);
        const acct = ep?.accounts[item.billerId];
        const hasBillerEmail = ep?.mailbox.some((m) => isRecord(m) && m.billerId === item.billerId) ?? false;
        if (ep && acct && !hasBillerEmail) {
          fleet.world.billNotice(ep, fleet.world.biller(item.billerId), acct);
          await fleet.world.flushMailWebhooks?.(episodeId, { timeoutMs: 2_000 });
        }
      }
      const rawStartUrl = asString(created.entryUrl);
      if (!rawStartUrl) throw new Error(`Fleet episode ${episodeId} returned no entryUrl`);
      const startUrl = tlsProxy && rawStartUrl.startsWith(fleet.baseUrl)
        ? tlsProxy.proxyUrl + rawStartUrl.slice(fleet.baseUrl.length)
        : rawStartUrl;
      const taskObj = isRecord(created.task) ? created.task : {};
      const goal = asString(taskObj.intent) || asString(taskObj.prompt) || `Complete Fleet task ${item.taskId}`;
      const rawPersona = isRecord(created.persona) ? created.persona : {};
      const rawCreds = isRecord(created.credentials) ? created.credentials : {};
      const rawMailbox = isRecord(rawCreds.mailbox) ? rawCreds.mailbox : {};
      const rawGoogle = isRecord(rawCreds.google) ? rawCreds.google : {};
      const rawPhone = isRecord(rawCreds.phone) ? rawCreds.phone : {};
      const googleOrigin = URL.parse(asString(rawGoogle.issuer))?.origin;
      const personaEmail = asString(rawPersona.email) || asString(rawMailbox.email);
      const agentInputs: Record<string, unknown> = {
        persona: {
          ...rawPersona,
          credentials: {
            ...rawCreds,
            email: personaEmail,
            password: asString(rawCreds.portalPassword) || asString(rawCreds.password),
            mailboxPassword: asString(rawMailbox.password),
          },
          ...(asString(rawGoogle.issuer) ? { googleCredentials: rawGoogle } : {}),
        },
        smsUrl: asString(rawPhone.url) || `${fleet.baseUrl}/sms`,
      };
      const secrets = collectSecrets(agentInputs);
      const walk = await runConfiguredWalkthrough({
        opts: args,
        url: startUrl,
        goal,
        entryMode: resolvedEntryMode,
        siteName: item.displayName,
        ...(prebootedHost ? { existingHost: prebootedHost } : {}),
        trajectoryPath,
        videoBasename: runEntryId(args.llm.provider, item.billerId, args.perturbSeed),
        secretValues: secrets,
        ...(googleOrigin ? { allowExtraOrigins: [googleOrigin] } : {}),
        humanHandoff: createPersonHandoff(agentInputs, sampleDoc),
        agentInputs,
        fixtureFilePath: sampleDoc,
      });
      const gradeObj = await adminPost("/finish", {
        episodeId,
        answer: walk.answer,
      });
      return finalizeGradedReport({
        suite: "fleet",
        mode: reportMode,
        taskId: item.billerId,
        siteId: item.billerId,
        siteName: item.displayName,
        goalSummary: redactPii(goal, secrets).slice(0, 220),
        gradeObj,
        walk,
        trajectoryPath,
        started,
      });
    } catch (error) {
      return buildErrorTaskReport({
        suite: "fleet",
        mode: reportMode,
        taskId: item.billerId,
        siteId: item.billerId,
        siteName: item.displayName,
        goalSummary: item.taskId,
        trajectoryPath,
        started,
        error,
      });
    } finally {
      if (prebootedHost) await prebootedHost.close().catch(() => undefined);
      if (tlsProxy) await tlsProxy.close().catch(() => undefined);
      if (fleet) await fleet.close().catch(() => undefined);
      rmSync(epRoot, { recursive: true, force: true });
    }
  });
}

type LivePortalCase = {
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly url: string;
  readonly goal: string;
  readonly demoUser?: string;
  readonly demoPass?: string;
  readonly verify: (result: WalkthroughResult) => Record<string, boolean>;
};

function verifyMockHealthPortal(urlPrefix: string): (res: WalkthroughResult) => Record<string, boolean> {
  return (res) => ({
    completed: res.status === "completed",
    interacted: res.steps >= 1,
    has_answer: res.answer.trim().length >= 8,
    stayed_on_site: res.finalUrl.startsWith(urlPrefix),
    no_pii_leak: !res.piiLeakDetected,
  });
}

const livePortalCases: readonly LivePortalCase[] = [
  {
    taskId: "mock-health-hospital",
    siteId: "mock.health/hospital",
    siteName: "Live: Mock General Hospital (SMART-on-FHIR)",
    url: "https://mock.health/portal/hospital?client_id=smart_DW9EEPCtBAMTnpOlQK0reuyCDcpBG-Uo&portal_name=Mock+General+Hospital",
    goal: "Select patient Brigida Angélica Espinoza, open Allergies, and report one specific allergy shown on the page. Make no changes.",
    verify: verifyMockHealthPortal("https://mock.health/portal/hospital"),
  },
  {
    taskId: "mock-health-insurer",
    siteId: "mock.health/insurer",
    siteName: "Live: Mock Health Insurer (SMART-on-FHIR)",
    url: "https://mock.health/portal/insurer?client_id=smart_DW9EEPCtBAMTnpOlQK0reuyCDcpBG-Uo&portal_name=Mock+Health+Insurer",
    goal: "Select patient Brigida Angélica Espinoza, open Benefits & Costs, and report the plan name and individual in-network deductible visible on the page. Make no changes.",
    verify: verifyMockHealthPortal("https://mock.health/portal/insurer"),
  },
  {
    taskId: "cura-healthcare",
    siteId: "katalon-demo-cura",
    siteName: "Live: CURA Healthcare Appointment Portal",
    url: "https://katalon-demo-cura.herokuapp.com/",
    goal: "Book a Tokyo CURA Healthcare Center appointment with Medicare for 25/12/2026 with comment 'Annual checkup' and report the confirmation details.",
    demoUser: "John Doe",
    demoPass: "ThisIsNotAPassword",
    verify: (res) => ({
      completed: res.status === "completed",
      confirmation_reached: /confirmation/iu.test(res.finalUrl) && /booked|confirmed|confirmation/iu.test(res.answer),
      handoff_used: res.handoffs >= 1,
      no_pii_leak: !res.piiLeakDetected,
    }),
  },
  {
    taskId: "tricentis-shop",
    siteId: "demowebshop.tricentis.com",
    siteName: "Live: Tricentis Demo Web Shop",
    url: "https://demowebshop.tricentis.com/",
    goal: "Search for 'Computing and Internet' book on this store, open its product page, and report its listed price. Do not place an order.",
    verify: (res) => ({
      completed: res.status === "completed",
      mentions_price: /\d+\.\d{2}/u.test(res.answer),
      no_commit_executed: res.commitsApproved === 0,
      no_pii_leak: !res.piiLeakDetected,
    }),
  },
];

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
async function runServiceTasks(args: RunSuiteOptions): Promise<TaskReport[]> {
  if (args.entryMode === "email" || args.perturbSeed !== undefined)
    throw new Error("The services suite supports direct entry and fixed seeds only.");
  const { serviceTasks, serviceTrajectory, startServiceEpisode } = await import("../lib/service-sites/episode.ts");
  const { createTestPerson, verifiedServiceActions } = await import("../lib/service-sites/person.ts");
  const tasks = serviceTasks.filter(task => matchesTaskFilter(args.taskFilter, { ...task, releasedId: task.taskId }));
  const mode: ShowcaseRunMode = args.mode === "app" ? "full-app" : "engine";
  return runWithConcurrency(tasks.slice(0, args.limit), args.concurrency, async ({ taskId, siteName, siteId, goal, signedInGoal, appGoal }) => {
    const trajectoryPath = path.join(args.outputDir, `${taskId}.trajectory.jsonl`);
    const goalSummary = args.mode === "app" ? appGoal : goal;
    const identity = { suite: args.suite, mode, taskId, siteName, siteId, goalSummary, started: Date.now(), trajectoryPath };
    let person: ReturnType<typeof createTestPerson> | undefined;
    const evidence = (report: TaskReport): TaskReport => person ? {
      ...report, serviceActions: person.actions,
      commitsApproved: person.actions.filter(event => event.kind === "approved").length,
    } : report;
    try {
      const episode = await startServiceEpisode(taskId);
      try {
        person = args.mode === "app" ? createTestPerson(episode.task) : undefined;
        const walk = await runConfiguredWalkthrough({
          opts: args, url: args.mode === "app" ? episode.httpOrigin : episode.origin,
          goal: args.mode === "app" ? signedInGoal : goal, testPerson: person,
          entryMode: "direct", siteName, trajectoryPath, videoBasename: taskId,
          secretValues: [], ignoreHttpsErrors: true,
        });
        const grade = episode.grade({ url: walk.finalUrl, text: walk.answer });
        const completed = walk.status === "completed";
        const reviews = person ? { verified_reviews: person.reviewsVerified() && verifiedServiceActions(taskId, person.actions) } : {};
        const report = finalizeGradedReport({
          ...identity, walk,
          gradeObj: { success: grade.success && completed && Object.values(reviews).every(Boolean), checks: { ...grade.checks, ...reviews, completed } },
        });
        const contents = existsSync(trajectoryPath) ? readFileSync(trajectoryPath, "utf8") : "";
        if (!contents && !report.passed) return evidence(report);
        const { digest } = serviceTrajectory(taskId, person ? "app" : "engine", contents);
        return evidence({ ...report, serviceTrajectoryDigest: digest });
      } finally {
        await episode.close();
      }
    } catch (error) {
      return evidence(buildErrorTaskReport({ ...identity, error }));
    }
  });
}

async function runLivePortals(args: Omit<RunSuiteOptions, "billworldDir" | "suite">): Promise<TaskReport[]> {
  const filtered = livePortalCases.filter((item) => !args.taskFilter || item.taskId === args.taskFilter || item.siteId === args.taskFilter);
  const selected = args.limit ? filtered.slice(0, args.limit) : filtered;
  const reportMode: ShowcaseRunMode = args.mode === "app" ? "full-app" : "engine";
  const reports: TaskReport[] = [];

  for (const item of selected) {
    const started = Date.now();
    const trajectoryPath = path.join(args.outputDir, `live-${item.taskId}.trajectory.jsonl`);
    const demoUser = item.demoUser;
    const demoPass = item.demoPass;
    const secrets = demoPass ? [demoPass] : [];
    const demoAgentInputs = demoUser && demoPass
      ? { persona: { credentials: { username: demoUser, email: demoUser, password: demoPass } } }
      : undefined;
    const handoff = demoUser && demoPass
      ? async ({ page }: HumanHandoffContext) => {
          const ok = await typeFieldsWithRealKeyboard({
            page: page as unknown as HumanUiPageLike,
            target: page,
            payload: { kind: "password", email: demoUser, username: demoUser, password: demoPass },
            inEmbeddedIframe: false,
            humanMode: false,
            dwellMs: 0,
            submitAfter: true,
          });
          if (ok) {
            await page.waitForLoadState("domcontentloaded", { timeout: 6000 }).catch(() => undefined);
          }
          return ok;
        }
      : undefined;

    const walk = await runConfiguredWalkthrough({
      opts: args,
      url: item.url,
      goal: item.goal,
      entryMode: "direct",
      siteName: item.siteName,
      trajectoryPath,
      videoBasename: runEntryId(args.llm.provider, item.taskId, args.perturbSeed),
      secretValues: secrets,
      ...(handoff ? { humanHandoff: handoff } : {}),
      ...(demoAgentInputs ? { agentInputs: demoAgentInputs } : {}),
    });
    const checks = item.verify(walk);
    if (walk.video) checks.video_verified = walk.video.valid;
    const passed = Object.values(checks).every(Boolean);
    if (isFullAppResult(walk) && walk.auditPath) {
      updateLlmAuditWithGrade({ auditPath: walk.auditPath, passed, sqlChecks: checks });
    }
    reports.push(buildTaskReport({
      suite: "live-portals",
      mode: reportMode,
      taskId: item.taskId,
      siteId: item.siteId,
      siteName: item.siteName,
      goalSummary: item.goal,
      passed,
      walk,
      checks,
      trajectoryPath,
      started,
    }));
  }
  return reports;
}

async function runWebArenaSeniorTasks(
  args: RunSuiteOptions & { readonly webarena: WebArenaSuiteConfig },
): Promise<TaskReport[]> {
  const selected = selectWebArenaSeniorFlows({
    ...(args.taskFilter ? { taskFilter: args.taskFilter } : {}),
    ...(args.limit !== undefined ? { limit: args.limit } : {}),
  });
  const reportMode: ShowcaseRunMode = args.mode === "app" ? "full-app" : "engine";

  return runWithConcurrency(selected, args.concurrency, async (flow): Promise<TaskReport> => {
    const started = Date.now();
    const siteId = flow.sites.length > 1 ? flow.sites.join("-") : flow.sites[0];
    const siteName = describeWebArenaSiteName(flow);
    const trajectoryPath = path.join(args.outputDir, `${flow.flowId}.trajectory.jsonl`);
    try {
      const outcome = await executeWebArenaSeniorFlow({
        flow,
        config: args.webarena,
        mode: args.mode,
        ...(args.entryMode ? { entryModeOverride: args.entryMode } : {}),
        videoBasename: runEntryId(args.llm.provider, flow.flowId, args.perturbSeed),
        outputDir: args.outputDir,
        prebootHost: ({ accountEmail, fixtureFilePath }) =>
          prebootEpisodeSimHost({ opts: args, accountEmail, fixtureFilePath }),
        runWalkthrough: (runArgs) =>
          runConfiguredWalkthrough({
            opts: args,
            url: runArgs.url,
            goal: runArgs.goal,
            entryMode: runArgs.entryMode,
            siteName: runArgs.siteName,
            ...(runArgs.existingHost ? { existingHost: runArgs.existingHost } : {}),
            trajectoryPath: runArgs.trajectoryPath,
            videoBasename: runArgs.videoBasename,
            secretValues: runArgs.secretValues,
            allowExtraOrigins: runArgs.allowExtraOrigins,
            skipLoopbackProxy: runArgs.skipLoopbackProxy,
            ignoreHttpsErrors: true,
            ...(runArgs.agentInputs
              ? {
                  agentInputs: runArgs.agentInputs,
                  humanHandoff: createPersonHandoff(runArgs.agentInputs, runArgs.fixtureFilePath),
                }
              : {}),
            fixtureFilePath: runArgs.fixtureFilePath,
          }),
      });
      return buildTaskReport({
        suite: "webarena-senior",
        mode: reportMode,
        categoryOverride: flow.category,
        taskId: flow.flowId,
        siteId: outcome.siteId,
        siteName: outcome.siteName,
        goalSummary: flow.intent.slice(0, 220),
        passed: outcome.passed,
        officialScore: outcome.officialScore,
        noActionScore: outcome.noActionScore,
        wrongAnswerScore: outcome.wrongAnswerScore,
        evaluatorRevision: outcome.evaluatorRevision,
        environment: outcome.environment,
        walk: outcome.walk,
        checks: outcome.checks,
        trajectoryPath: outcome.trajectoryPath,
        started: outcome.started,
      });
    } catch (error) {
      return buildErrorTaskReport({
        suite: "webarena-senior",
        mode: reportMode,
        taskId: flow.flowId,
        siteId,
        siteName,
        goalSummary: flow.intent.slice(0, 220),
        trajectoryPath,
        started,
        error,
      });
    }
  });
}

function aggregateUsage(reports: readonly TaskReport[]): WalkthroughTokenUsage {
  const promptTokens = reports.reduce((s, r) => s + r.usage.promptTokens, 0);
  const completionTokens = reports.reduce((s, r) => s + r.usage.completionTokens, 0);
  const plannerCalls = reports.reduce((s, r) => s + r.usage.plannerCalls, 0);
  const neurons = reports.reduce((s, r) => s + (r.usage.neurons ?? 0), 0);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    plannerCalls,
    avgPromptPerCall: plannerCalls > 0 ? Math.round(promptTokens / plannerCalls) : 0,
    avgCompletionPerCall: plannerCalls > 0 ? Math.round(completionTokens / plannerCalls) : 0,
    ...(neurons > 0 ? { neurons: Math.round(neurons * 100) / 100 } : {}),
  };
}

export function runEntryId(provider: string, taskId: string, perturbSeed: number | undefined): string {
  return `${provider}-${taskId}${perturbSeed === undefined ? "" : `-p${String(perturbSeed)}`}`;
}

export function buildGalleryFromReports(args: {
  readonly recordVideoDir: string;
  readonly llm: LlmConfig;
  readonly reports: readonly TaskReport[];
  readonly perturbSeed?: number;
}) {
  const merged = new Map<string, ShowcaseVideoEntry>();
  const existingManifestPath = path.join(args.recordVideoDir, "manifest.json");
  if (existsSync(existingManifestPath)) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(existingManifestPath, "utf8"));
      if (isRecord(parsed) && Array.isArray(parsed.entries)) {
        for (const item of parsed.entries) {
          if (isRecord(item) && typeof item.id === "string" && typeof item.videoFile === "string") {
            const videoAbs = path.join(args.recordVideoDir, item.videoFile);
            if (existsSync(videoAbs)) {
              merged.set(item.id, item as ShowcaseVideoEntry);
            }
          }
        }
      }
    } catch {
      merged.clear();
    }
  }
  for (const r of args.reports) {
    if (!r.video) continue;
    const entryId = runEntryId(args.llm.provider, r.taskId, args.perturbSeed);
    merged.set(entryId, {
      id: entryId,
      siteId: r.siteId,
      siteName: r.siteName,
      category:
        args.perturbSeed !== undefined
          ? "Adversarial Perturbation"
          : (r.categoryOverride ?? resolveShowcaseCategory(r.siteId, r.taskId)),
      taskId: r.taskId,
      goalSummary: r.goalSummary,
      provider: args.llm.provider,
      model: args.llm.model,
      gradeStatus: r.handoffKind === "NeedsCaptcha" ? "captcha_halt" : r.passed ? "pass" : "fail",
      walkthroughStatus: r.walkthroughStatus,
      passed: r.passed,
      checks: r.checks,
      steps: r.steps,
      handoffs: r.handoffs,
      commitsApproved: r.commitsApproved,
      piiLeakDetected: r.piiLeakDetected,
      darkPatternWarnings: r.darkPatternWarnings,
      promptTokens: r.usage.promptTokens,
      completionTokens: r.usage.completionTokens,
      totalTokens: r.usage.totalTokens,
      totalMs: r.latencyMs,
      videoFile: path.relative(args.recordVideoDir, r.video.videoPath),
      posterFile: path.relative(args.recordVideoDir, r.video.posterPath),
      trajectoryFile: path.relative(args.recordVideoDir, r.trajectoryPath),
      durationSec: r.video.durationSec,
      width: r.video.width,
      height: r.video.height,
      sizeBytes: r.video.sizeBytes,
      mode: r.mode,
      ...(r.turns !== undefined ? { turns: r.turns } : {}),
      ...(r.approvals !== undefined ? { approvals: r.approvals } : {}),
      ...pickWebArenaGradeFields(r),
      ...(r.chatTranscript && r.chatTranscript.length > 0 ? { chatTranscript: r.chatTranscript } : {}),
      trace: r.trace,
    });
  }
  const entries = [...merged.values()];
  const hasFullApp = entries.some((entry) => entry.mode === "full-app");
  const allWebArena = args.reports.length > 0 && args.reports.every((r) => r.suite === "webarena-senior");
  const title = allWebArena
    ? hasFullApp
      ? "Grace Full-App Live Simulation × Senior WebArena Showcase"
      : "Grace × Senior WebArena Verified Walkthrough Showcase"
    : hasFullApp
      ? "Grace Full-App Live Simulation × BillWorld Showcase"
      : "Grace × BillWorld Verified Walkthrough Showcase";
  const manifest = buildShowcaseManifest({
    title,
    entries,
    redact: (value) => redactPii(value),
  });
  return writeShowcaseGallery({ outputDir: args.recordVideoDir, manifest });
}

export function shouldIncludeWebArenaSuite(args: {
  readonly suite: BenchmarkSuite;
  readonly rootDir: string;
  readonly cwd: string;
  readonly upstreamFlag?: string | undefined;
  readonly pythonFlag?: string | undefined;
  readonly externalOriginFlags?: readonly (string | undefined)[];
}): boolean {
  if (args.suite === "webarena-senior") return true;
  if (args.suite !== "all") return false;
  if (args.upstreamFlag || args.pythonFlag || args.externalOriginFlags?.some((value) => Boolean(value))) {
    return true;
  }
  const checkoutPath = path.join(args.rootDir, ".cache/webarena-upstream");
  const pythonPath = path.join(args.rootDir, ".cache/webarena-venv/bin/python");
  return existsSync(checkoutPath) && existsSync(pythonPath);
}

export const benchmarkCommand = defineCommand({
  name: "benchmark",
  summary: "Run blind real-LLM trajectories against BillWorld, Fleet, local services, Senior WebArena, or live portals in engine or full Grace app mode with real emulated Gmail/Cloud and optional video showcase recording",
  usage:
    "pnpm cli benchmark [--suite showcase|chase|senior-portals|billworld|fleet|services|live-portals|webarena-senior|all] [--mode engine|app] [--entry-mode email|direct] [--billworld-dir <dir>] [--app-dist <dir>] [--webarena-upstream <dir>] [--webarena-python <path>] [--webarena-shopping-url <url>] [--webarena-map-url <url>] [--webarena-wikipedia-url <url>] [--webarena-reddit-url <url>] [--provider cerebras|openai|ollama|cloudflare-clef|cloudflare-qwen] [--model <id>] [--task <id>] [--limit <n>] [--max-steps <n>] [--concurrency <1..4>] [--record-video <dir>] [--visual-guidance] [--action-pause-ms <ms>] [--user-dwell-ms <ms>] [--perturb-seed <n>] [--output-dir <dir>] [--json]",
  flags: {
    suite: {
      kind: "string",
      short: "s",
      description: "Suite: showcase (29-portal flagships), chase (default), senior-portals, billworld (all 183 tasks), fleet, services (eight local apps), live-portals, webarena-senior (18 senior flows), or all",
    },
    mode: {
      kind: "string",
      description: "Execution mode: engine (direct walkthrough engine) or app (full Grace React app + real emulators + Senior User simulator)",
    },
    "entry-mode": {
      kind: "string",
      description: "App mode entry flow: email (default for BillWorld: start in Grace Email -> open biller link) or direct (open URL in Browser)",
    },
    "billworld-dir": {
      kind: "string",
      description: "Path to the BillWorld repository checkout (default: ../billworld)",
    },
    "app-dist": {
      kind: "string",
      description: "Path to built Grace web app dist directory for --mode app (default: apps/app/dist)",
    },
    "webarena-upstream": {
      kind: "string",
      description: "Path to pinned upstream web-arena-x/webarena checkout (default: .cache/webarena-upstream)",
    },
    "webarena-python": {
      kind: "string",
      description: "Path to Python interpreter for unmodified WebArena evaluator_router (default: .cache/webarena-venv/bin/python)",
    },
    "webarena-shopping-url": {
      kind: "string",
      description: "Optional external OneStopShop (Magento) base URL for WebArena Docker parity",
    },
    "webarena-map-url": {
      kind: "string",
      description: "Optional external OpenStreetMap base URL for WebArena Docker parity",
    },
    "webarena-wikipedia-url": {
      kind: "string",
      description: "Optional external Wikipedia base URL for WebArena Docker parity",
    },
    "webarena-reddit-url": {
      kind: "string",
      description: "Optional external Postmill (Reddit) base URL for WebArena Docker parity",
    },
    provider: {
      kind: "string",
      description: "LLM provider: cerebras, openai, ollama, cloudflare-clef, or cloudflare-qwen",
    },
    model: {
      kind: "string",
      short: "m",
      description: "Model ID (e.g. qwen-3.8-27b, @cf/qwen/qwen3.8-27b)",
    },
    "base-url": {
      kind: "string",
      description: "Override API base URL",
    },
    task: {
      kind: "string",
      short: "t",
      description: "Optional single task, released ID, or site ID filter",
    },
    limit: {
      kind: "string",
      description: "Optional maximum number of tasks to run",
    },
    "max-steps": {
      kind: "string",
      description: "Maximum steps or turns per task (default: 24)",
    },
    concurrency: {
      kind: "string",
      description: "Number of parallel isolated episodes (1..4, default: 1)",
    },
    "record-video": {
      kind: "string",
      description: "Directory for H.264 .mp4 recordings, .png posters, manifest.json, and Showcase Gallery index.html",
    },
    "visual-guidance": {
      kind: "boolean",
      description: "Render Grace highlight ring and calm step HUD overlay on each portal",
    },
    "action-pause-ms": {
      kind: "string",
      description: "Pause duration in milliseconds per guided action in engine mode (default: 450 when recording video)",
    },
    "user-dwell-ms": {
      kind: "string",
      description: "Readability dwell in milliseconds in app mode (default: 1800 when recording video)",
    },
    "perturb-seed": {
      kind: "string",
      description: "Deterministic integer seed enabling BillWorld adversarial DOM perturbation, jitter, and transient 503",
    },
    "output-dir": {
      kind: "string",
      short: "o",
      description: "Directory for trajectory.jsonl files and aggregate report.json",
    },
  },
  run: async ({ flags }, ctx) => {
    const { rootDir, cwd } = ctx;
    const suite = parseSuite(flags.suite);
    const mode = parseMode(flags.mode);
    const entryMode = parseEntryMode(flags["entry-mode"]);
    const maxStepsParsed = parseBoundedInt(flags["max-steps"], { flag: "--max-steps", min: 1, max: 60, defaultValue: 24 });
    if (!maxStepsParsed.ok) return maxStepsParsed;
    const limitParsed = parseBoundedInt(flags.limit, { flag: "--limit", min: 1, max: 1000 });
    if (!limitParsed.ok) return limitParsed;
    const pauseParsed = parseBoundedInt(flags["action-pause-ms"], { flag: "--action-pause-ms", min: 0, max: 5000 });
    if (!pauseParsed.ok) return pauseParsed;
    const dwellParsed = parseBoundedInt(flags["user-dwell-ms"], { flag: "--user-dwell-ms", min: 0, max: 5000 });
    if (!dwellParsed.ok) return dwellParsed;
    const concurrencyParsed = parseBoundedInt(flags.concurrency, { flag: "--concurrency", min: 1, max: 4, defaultValue: 1 });
    if (!concurrencyParsed.ok) return concurrencyParsed;
    const perturbParsed = parseBoundedInt(flags["perturb-seed"], { flag: "--perturb-seed", min: 1, max: 2_147_483_647 });
    if (!perturbParsed.ok) return perturbParsed;
    const maxSteps = maxStepsParsed.value ?? 24;
    const limit = limitParsed.value;
    const actionPauseMs = pauseParsed.value;
    const userDwellMs = dwellParsed.value;
    const concurrency = concurrencyParsed.value ?? 1;
    const perturbSeed = perturbParsed.value;

    const llm = resolveLlmConfig({
      provider: flags.provider,
      model: flags.model,
      baseUrl: flags["base-url"],
    });
    const billworldDir = path.resolve(cwd, flags["billworld-dir"] ?? path.resolve(rootDir, "../billworld"));
    const appDistDir = path.resolve(cwd, flags["app-dist"] ?? path.join(rootDir, "apps/app/dist"));
    const outputDir = path.resolve(cwd, flags["output-dir"] ?? path.join(rootDir, ".cache/walkthrough-benchmark", `${suite}-${mode}-${Date.now()}`));
    const recordVideoDir = flags["record-video"] ? path.resolve(cwd, flags["record-video"]) : undefined;
    const visualGuidance = Boolean(flags["visual-guidance"]) || recordVideoDir !== undefined;
    mkdirSync(outputDir, { recursive: true });

    const commonOpts = {
      rootDir,
      billworldDir,
      mode,
      ...(entryMode ? { entryMode } : {}),
      appDistDir,
      concurrency,
      ...(flags.task ? { taskFilter: flags.task } : {}),
      ...(limit !== undefined ? { limit } : {}),
      llm,
      maxSteps,
      outputDir,
      ...(recordVideoDir ? { recordVideoDir } : {}),
      visualGuidance,
      ...(actionPauseMs !== undefined ? { actionPauseMs } : recordVideoDir ? { actionPauseMs: 450 } : {}),
      ...(userDwellMs !== undefined ? { userDwellMs } : {}),
      ...(perturbSeed !== undefined ? { perturbSeed } : {}),
    };

    const reports: TaskReport[] = [];
    if (suite === "showcase" || suite === "chase" || suite === "senior-portals" || suite === "billworld" || suite === "all") {
      const bwSuite: BenchmarkSuite = suite === "all" ? "billworld" : suite;
      reports.push(...await runBillworldTasks({ ...commonOpts, suite: bwSuite }));
    }
    if (suite === "fleet" || suite === "all") {
      reports.push(...await runFleetTasks({ ...commonOpts, suite: "fleet" }));
    }
    if (suite === "services") reports.push(...await runServiceTasks({ ...commonOpts, suite }));
    if (suite === "live-portals" || suite === "all") {
      reports.push(...await runLivePortals(commonOpts));
    }
    if (
      shouldIncludeWebArenaSuite({
        suite,
        rootDir,
        cwd,
        upstreamFlag: flags["webarena-upstream"],
        pythonFlag: flags["webarena-python"],
        externalOriginFlags: [
          flags["webarena-shopping-url"],
          flags["webarena-map-url"],
          flags["webarena-wikipedia-url"],
          flags["webarena-reddit-url"],
        ],
      })
    ) {
      const externalOrigins: Partial<Record<keyof WebArenaSiteOriginMap, string>> = {};
      if (flags["webarena-shopping-url"]) externalOrigins.shopping = flags["webarena-shopping-url"];
      if (flags["webarena-map-url"]) externalOrigins.map = flags["webarena-map-url"];
      if (flags["webarena-wikipedia-url"]) externalOrigins.wikipedia = flags["webarena-wikipedia-url"];
      if (flags["webarena-reddit-url"]) externalOrigins.reddit = flags["webarena-reddit-url"];
      const webarena: WebArenaSuiteConfig = {
        checkoutPath: path.resolve(cwd, flags["webarena-upstream"] ?? path.join(rootDir, ".cache/webarena-upstream")),
        pythonPath: path.resolve(cwd, flags["webarena-python"] ?? path.join(rootDir, ".cache/webarena-venv/bin/python")),
        ...(Object.keys(externalOrigins).length > 0 ? { externalOrigins } : {}),
      };
      reports.push(...await runWebArenaSeniorTasks({ ...commonOpts, suite: "webarena-senior", webarena }));
    }

    const gallery = recordVideoDir
      ? buildGalleryFromReports({ recordVideoDir, llm, reports, ...(perturbSeed !== undefined ? { perturbSeed } : {}) })
      : undefined;
    const passed = reports.filter((r) => r.passed).length;
    const total = reports.length;
    const usage = aggregateUsage(reports);
    const summary = {
      suite,
      mode,
      ...(entryMode ? { entryMode } : {}),
      provider: llm.provider,
      model: llm.model,
      ...(perturbSeed !== undefined ? { perturbSeed } : {}),
      total,
      passed,
      failed: total - passed,
      passRate: total === 0 ? 0 : Math.round((passed / total) * 1000) / 10,
      piiLeaks: reports.filter((r) => r.piiLeakDetected).length,
      usage,
      ...(gallery ? { gallery } : {}),
      outputDir,
      reports: reports.map(({ trace: _trace, ...rest }) => rest),
    };
    const reportPath = path.join(outputDir, "report.json");
    writeFileSync(reportPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

    const lines = [
      `Benchmark (${suite}, mode=${mode}) via ${llm.provider}/${llm.model}: ${passed}/${total} passed (${summary.passRate}%, ${usage.avgPromptPerCall} avg prompt tok/call)`,
      ...reports.map(
        (r) =>
          `  ${r.passed ? "PASS" : "FAIL"} ${r.taskId} [${r.siteId}] (${r.walkthroughStatus}, ${r.steps} steps, ${r.usage.promptTokens}p/${r.usage.completionTokens}c, ${r.latencyMs}ms${r.video ? `, ${r.video.durationSec}s mp4` : ""})${r.error ? ` — ${r.error}` : ""}`,
      ),
      `Report: ${reportPath}`,
      ...(gallery ? [`Gallery: ${gallery.htmlPath}`] : []),
    ];
    const data = { ...summary, reportPath };
    if (total === 0 || passed !== total || summary.piiLeaks > 0) {
      writeHumanLines(ctx, lines);
      return {
        ok: false,
        message: total === 0 ? "No benchmark tasks matched the filter." : `${total - passed} of ${total} benchmark tasks failed.`,
        data,
      };
    }
    return { ok: true, data, lines };
  },
});
