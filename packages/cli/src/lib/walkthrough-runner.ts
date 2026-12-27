import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createClairicCompletionExtractor,
  createCloudflareClient,
  resolveCloudflareClefModel,
  type ClairicStatsSink,
  type ObservedPageSummary,
} from "./cloudflare-ai.ts";
import { llmApiKey, type LlmConfig } from "./llm.ts";
import { checkFfmpegAvailable, transcodeWebmToMp4, type VideoArtifactResult, type VideoEncodingConfig } from "./video-media.ts";

export type WalkthroughStatus = "completed" | "needs_person" | "needs_commit_approval" | "blocked" | "max_steps" | "error";

export type TokenCountEntry = {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
};

export type WalkthroughTokenUsage = {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
  readonly plannerCalls: number;
  readonly avgPromptPerCall: number;
  readonly avgCompletionPerCall: number;
  readonly clairicCalls?: number;
  readonly clairicInputTokens?: number;
  readonly clairicOutputTokens?: number;
  readonly neurons?: number;
};

export type WalkthroughVideoResult = {
  readonly videoPath: string;
  readonly posterPath: string;
  readonly durationSec: number;
  readonly width: number;
  readonly height: number;
  readonly sizeBytes: number;
  readonly codec: string;
  readonly pixelFormat: string;
  readonly valid: boolean;
  readonly errors: readonly string[];
};

export type TrajectoryEntry = {
  readonly timestamp: string;
  readonly runId: string;
  readonly stepIndex: number;
  readonly phase: string;
  readonly urlOriginPath: string;
  readonly domRevision: number;
  readonly candidateCount: number;
  readonly blockerKinds: readonly string[];
  readonly darkPatternFlags: readonly string[];
  readonly plannerActionKind: string | null;
  readonly targetLabel: string | null;
  readonly narration?: string;
  readonly consequenceClass: string | null;
  readonly gateVerdict: string;
  readonly handoffKind: string | null;
  readonly readbackVerified: boolean | null;
  readonly latencyMs: number;
  readonly tokenUsage?: TokenCountEntry;
  readonly usage?: TokenCountEntry;
  readonly detail?: string;
};

export type PlaywrightInputPageMethods = {
  waitForTimeout(timeout: number): Promise<void>;
  waitForFunction<A = unknown>(
    fn: ((arg: A) => unknown) | string,
    arg?: A,
    options?: { timeout?: number; polling?: "raf" | "mutation" | number },
  ): Promise<unknown>;
  mouse: {
    move?(x: number, y: number, options?: { steps?: number }): Promise<void>;
    click(x: number, y: number): Promise<void>;
  };
  keyboard?: {
    type(text: string, options?: { delay?: number }): Promise<void>;
    press?(key: string): Promise<void>;
  };
};

export type PlaywrightPage = PlaywrightInputPageMethods & {
  goto(url: string, options?: { waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit"; timeout?: number }): Promise<unknown>;
  goBack(options?: { waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit" }): Promise<unknown>;
  url(): string;
  evaluate<T, A = unknown>(fn: ((arg: A) => T | Promise<T>) | string, arg?: A): Promise<T>;
  waitForLoadState(state?: "load" | "domcontentloaded" | "networkidle", options?: { timeout?: number }): Promise<void>;
  on(event: string, listener: (...args: unknown[]) => void): void;
  video?: () => { path(): Promise<string> } | null;
  locator(selector: string): {
    first(): {
      fill(value: string, options?: { timeout?: number }): Promise<void>;
      click(options?: { timeout?: number }): Promise<void>;
      selectOption(value: string | { label: string }, options?: { timeout?: number }): Promise<void>;
      isVisible(): Promise<boolean>;
      count(): Promise<number>;
      setInputFiles?(files: string): Promise<void>;
    };
  };
  getByLabel(text: string | RegExp, options?: { exact?: boolean }): { first(): { fill(value: string): Promise<void>; isVisible(): Promise<boolean> } };
  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): { first(): { click(): Promise<void>; fill(value: string): Promise<void>; isVisible(): Promise<boolean> } };
};

export type HumanHandoffContext = {
  readonly page: PlaywrightPage;
  readonly url: string;
  readonly handoffKind: string;
  readonly targetRef: string;
  readonly targetLabel: string;
  readonly reason: string;
};

export type WalkthroughOptions = {
  readonly rootDir: string;
  readonly url: string;
  readonly goal: string;
  readonly llm: LlmConfig;
  readonly maxSteps: number;
  readonly autoApproveCommits: boolean;
  readonly expectAutonomousPass?: boolean;
  readonly trajectoryPath?: string;
  readonly recordVideoDir?: string;
  readonly videoBasename?: string;
  readonly visualGuidance?: boolean;
  readonly actionPauseMs?: number;
  readonly completePauseMs?: number;
  readonly secretValues?: readonly string[];
  readonly nonSecretContext?: string;
  readonly outcomeFields?: readonly string[];
  readonly allowExtraOrigins?: readonly string[];
  readonly allowSameSiteSubdomains?: boolean;
  readonly ignoreHttpsErrors?: boolean;
  readonly humanHandoff?: (context: HumanHandoffContext) => Promise<boolean>;
  readonly answerQuestion?: (context: HumanHandoffContext) => Promise<string | undefined>;
  readonly onPageReady?: (page: PlaywrightPage) => Promise<void>;
};

export type BrowserStorageStateCookie = {
  readonly name: string;
  readonly value: string;
  readonly domain: string;
  readonly path: string;
  readonly expires: number;
  readonly httpOnly: boolean;
  readonly secure: boolean;
  readonly sameSite: "Strict" | "Lax" | "None";
};

export type BrowserStorageStateOrigin = {
  readonly origin: string;
  readonly localStorage: readonly { readonly name: string; readonly value: string }[];
};

export type BrowserStorageState = {
  readonly cookies: readonly BrowserStorageStateCookie[];
  readonly origins: readonly BrowserStorageStateOrigin[];
};

export type WalkthroughResult = {
  readonly ok: boolean;
  readonly status: WalkthroughStatus;
  readonly handoffKind?: string;
  readonly startUrl: string;
  readonly finalUrl: string;
  readonly answer: string;
  readonly evidence: string;
  readonly steps: number;
  readonly commitsApproved: number;
  readonly commitsBlocked: number;
  readonly handoffs: number;
  readonly darkPatternWarnings: readonly string[];
  readonly piiLeakDetected: boolean;
  readonly usage: WalkthroughTokenUsage;
  readonly extractedFacts?: Record<string, unknown>;
  readonly storageState?: BrowserStorageState;
  readonly video?: WalkthroughVideoResult;
  readonly trajectoryPath?: string;
  readonly trajectory: readonly TrajectoryEntry[];
  readonly error?: string;
  readonly totalMs: number;
};

export type PlaywrightBrowserContext<TPage = PlaywrightPage> = {
  newPage(): Promise<TPage>;
  storageState?: () => Promise<BrowserStorageState>;
  close(): Promise<void>;
};

export type PlaywrightBrowser<TPage = PlaywrightPage> = {
  newContext(options?: {
    ignoreHTTPSErrors?: boolean;
    acceptDownloads?: boolean;
    viewport?: { width: number; height: number };
    recordVideo?: { dir: string; size: { width: number; height: number } };
  }): Promise<PlaywrightBrowserContext<TPage>>;
  close(): Promise<void>;
};

export type PlaywrightModule<TPage = PlaywrightPage> = {
  chromium: {
    launch(options?: { headless?: boolean }): Promise<PlaywrightBrowser<TPage>>;
  };
};

type ElizaHandoff = {
  readonly kind: string;
  readonly summary: string;
  readonly targetSelector?: string | null;
  readonly targetLabel?: string;
  readonly targetOrigin?: string;
  readonly urlOriginPath?: string;
  readonly details?: {
    readonly targetSelector?: string | null;
    readonly targetLabel?: string;
  };
};

type ElizaOutcome = {
  readonly status: "continue" | "paused" | "completed" | "blocked" | "failed";
  readonly phase: string;
  readonly stepIndex: number;
  readonly handoff?: ElizaHandoff;
  readonly summary?: string;
  readonly quotes?: readonly string[];
  readonly extractedFacts?: Record<string, unknown>;
  readonly reason?: string;
};

type ElizaEngine = {
  run(): Promise<ElizaOutcome>;
  getTelemetry(): readonly TrajectoryEntry[];
  getTelemetryJsonl(): string;
};

type ElizaTransport = {
  snapshot?: (options?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  dispose?: () => void;
  [key: string]: unknown;
};

type ElizaWalkthroughModule = {
  createOpenAICompatiblePlanner(config: Record<string, unknown>): unknown;
  createClefWalkthroughPlanner(config: Record<string, unknown>): unknown;
  createPlaywrightWalkthroughTransport(page: PlaywrightPage, options?: Record<string, unknown>): ElizaTransport;
  createWalkthroughEngine(config: Record<string, unknown>): ElizaEngine;
};

const emptyUsage: WalkthroughTokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  plannerCalls: 0,
  avgPromptPerCall: 0,
  avgCompletionPerCall: 0,
};

const multiPartCcRoots = new Set(["co", "org", "gov", "ac", "com", "edu"]);
const multiTenantHostingSuffixes = new Set([
  "workers.dev",
  "pages.dev",
  "github.io",
  "gitlab.io",
  "vercel.app",
  "netlify.app",
  "appspot.com",
  "herokuapp.com",
  "cloudfront.net",
  "amazonaws.com",
  "s3.amazonaws.com",
  "azurewebsites.net",
  "firebaseapp.com",
  "web.app",
  "fly.dev",
  "onrender.com",
  "railway.app",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export function redactPii(text: string, secretValues: readonly string[] = []): string {
  let out = text
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._~+/-]{12,}|(?:sk|pk|csk|ghp|gho|xox[baprs])[-_][A-Za-z0-9_-]{12,})\b/giu, "[REDACTED-SECRET]")
    .replace(/(?<=\b(?:password|passwd|passcode|pin|otp|cvv2?|cvc2?|secret)\s*[:=#]\s*)(?:"[^"]*"|'[^']*'|[^\s",;)}\]]+)/giu, "[REDACTED-SECRET]")
    .replace(/(?<=\b(?:password|passcode)\s+(?:is\s+)?)(?:"(?=[A-Za-z0-9!@#$%^&*_.-]*\d)(?=[A-Za-z0-9!@#$%^&*_.-]*[A-Za-z!@#$%^&*_-])[^"\s]{6,}"|'(?=[A-Za-z0-9!@#$%^&*_.-]*\d)(?=[A-Za-z0-9!@#$%^&*_.-]*[A-Za-z!@#$%^&*_-])[^'\s]{6,}'|(?=[A-Za-z0-9!@#$%^&*_.-]*\d)(?=[A-Za-z0-9!@#$%^&*_.-]*[A-Za-z!@#$%^&*_-])[A-Za-z0-9!@#$%^&*_.-]{6,})/giu, "[REDACTED-SECRET]")
    .replace(/(?<=\b(?:otp|pin|passcode|verification\s+code|one[- ]time\s+code|security\s+code|cvv2?|cvc2?)\s+(?:is\s+)?)(?:"(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{3,12}"|'(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{3,12}'|(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{3,12}\b)/giu, "[REDACTED-SECRET]")
    .replace(/\b\d{3}-\d{2}-\d{4}\b/gu, "[REDACTED-SSN]")
    .replace(/\b[1-9][AC-HJKMNP-RT-Y][0-9AC-HJKMNP-RT-Y]\d-?[AC-HJKMNP-RT-Y][0-9AC-HJKMNP-RT-Y]\d-?[AC-HJKMNP-RT-Y]{2}\d{2}\b/giu, "[REDACTED-GOV-ID]")
    .replace(/(?<![A-Z0-9-])\b(?:\d[ -]*?){13,19}\b(?![A-Z0-9-])/giu, (match) => {
      const digits = match.replace(/\D/gu, "");
      return digits.length >= 13 && digits.length <= 19 && passesLuhn(digits) ? "[REDACTED-CARD]" : match;
    });
  const sortedSecrets = [...secretValues]
    .filter((secret) => secret.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const secret of sortedSecrets) {
    if (out.includes(secret)) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

export function containsSecretLeak(text: string, secretValues: readonly string[]): boolean {
  return secretValues.some((secret) => secret.length >= 4 && text.includes(secret));
}

function registrableSite(host: string): string {
  const normalized = host.toLowerCase();
  if (normalized === "localhost" || normalized.startsWith("[") || /^[\d.]+$/u.test(normalized)) {
    return normalized;
  }
  const labels = normalized.split(".").filter((label) => label.length > 0);
  if (labels.length <= 2) return normalized;
  const lastTwo = labels.slice(-2).join(".");
  if (multiTenantHostingSuffixes.has(lastTwo)) {
    return labels.slice(-3).join(".");
  }
  if (labels.length >= 4 && multiTenantHostingSuffixes.has(labels.slice(-3).join("."))) {
    return labels.slice(-4).join(".");
  }
  const tld = labels.at(-1) ?? "";
  const sld = labels.at(-2) ?? "";
  const take = tld.length === 2 && multiPartCcRoots.has(sld) ? 3 : 2;
  return labels.slice(-take).join(".");
}

export function sameSiteOrigin(candidateUrl: string, expectedOrigin: string): boolean {
  const a = URL.parse(candidateUrl);
  const b = URL.parse(expectedOrigin);
  if (!a || !b) return false;
  if (a.username || a.password || b.username || b.password) return false;
  if (a.origin === b.origin) return true;
  return a.protocol === b.protocol && a.port === b.port && registrableSite(a.hostname) === registrableSite(b.hostname);
}

export function resolveAllowedOrigins(startUrl: string, allowExtraOrigins?: readonly string[]): string[] {
  const startOrigin = URL.parse(startUrl)?.origin ?? "";
  return [...new Set([startOrigin, ...(allowExtraOrigins ?? [])].filter(Boolean))];
}

export function sanitizeVideoBasename(raw: string, fallbackPrefix = "walkthrough"): string {
  const dashed = raw.replace(/[^a-zA-Z0-9._-]+/gu, "-");
  let start = 0;
  let end = dashed.length;
  while (start < end && dashed.charCodeAt(start) === 45) start += 1;
  while (end > start && dashed.charCodeAt(end - 1) === 45) end -= 1;
  const whole = dashed.slice(start, end);
  const cleaned = whole.length <= 72 ? whole : `${whole.slice(0, 63)}-${createHash("sha256").update(raw).digest("hex").slice(0, 8)}`;
  return cleaned || `${fallbackPrefix}-${String(Date.now())}`;
}

function requirePlaywright(rootDir: string): unknown {
  try {
    return createRequire(path.join(rootDir, "package.json"))("playwright") as unknown;
  } catch {
    return createRequire(import.meta.url)("playwright") as unknown;
  }
}

export function loadPlaywright<TPage = PlaywrightPage>(rootDir: string): PlaywrightModule<TPage> {
  const loaded = requirePlaywright(rootDir);
  if (!isRecord(loaded) || !isRecord(loaded.chromium) || typeof loaded.chromium.launch !== "function") {
    throw new Error("Playwright chromium launcher could not be loaded from the CLI package.");
  }
  return loaded as PlaywrightModule<TPage>;
}

const ELIZA_WALKTHROUGH_ENGINE_REL = "vendor/eliza/packages/os/browser/src/walkthrough-engine.mjs";

export function assertElizaWalkthroughAvailable(rootDir: string): string {
  const enginePath = path.join(rootDir, ELIZA_WALKTHROUGH_ENGINE_REL);
  if (!existsSync(enginePath)) {
    throw new Error(
      `Eliza walkthrough engine is missing at ${ELIZA_WALKTHROUGH_ENGINE_REL}. Initialize the submodule with "git submodule update --init --recursive vendor/eliza" before running walkthroughs.`,
    );
  }
  return enginePath;
}

export function isWalkthroughOutcomeOk(args: {
  readonly status: WalkthroughStatus;
  readonly piiLeakDetected: boolean;
  readonly videoValid: boolean;
  readonly autoApproveCommits: boolean;
  readonly expectAutonomousPass?: boolean;
}): boolean {
  if (args.piiLeakDetected || !args.videoValid) return false;
  if (args.status === "completed") return true;
  const autonomousExpected = args.expectAutonomousPass ?? args.autoApproveCommits;
  if (autonomousExpected) return false;
  return args.status === "needs_person" || args.status === "needs_commit_approval";
}

export async function loadElizaWalkthrough(rootDir: string): Promise<ElizaWalkthroughModule> {
  const enginePath = assertElizaWalkthroughAvailable(rootDir);
  const mod: unknown = await import(pathToFileURL(enginePath).href);
  if (
    !isRecord(mod) ||
    typeof mod.createOpenAICompatiblePlanner !== "function" ||
    typeof mod.createClefWalkthroughPlanner !== "function" ||
    typeof mod.createPlaywrightWalkthroughTransport !== "function" ||
    typeof mod.createWalkthroughEngine !== "function"
  ) {
    throw new Error(`Eliza walkthrough-engine exports not found at ${enginePath}`);
  }
  return mod as ElizaWalkthroughModule;
}

function computeTokenUsage(args: {
  readonly telemetry: readonly TrajectoryEntry[];
  readonly clairicStats?: ClairicStatsSink;
  readonly neurons?: number;
}): WalkthroughTokenUsage {
  let promptTokens = 0;
  let completionTokens = 0;
  let plannerCalls = 0;
  for (const entry of args.telemetry) {
    const u = entry.tokenUsage ?? entry.usage;
    if (!u) continue;
    const p = typeof u.promptTokens === "number" && Number.isFinite(u.promptTokens) ? u.promptTokens : 0;
    const c = typeof u.completionTokens === "number" && Number.isFinite(u.completionTokens) ? u.completionTokens : 0;
    if (p > 0 || c > 0) {
      promptTokens += p;
      completionTokens += c;
      plannerCalls += 1;
    }
  }
  const totalTokens = promptTokens + completionTokens;
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    plannerCalls,
    avgPromptPerCall: plannerCalls > 0 ? Math.round(promptTokens / plannerCalls) : 0,
    avgCompletionPerCall: plannerCalls > 0 ? Math.round(completionTokens / plannerCalls) : 0,
    ...(args.clairicStats && args.clairicStats.calls > 0
      ? {
          clairicCalls: args.clairicStats.calls,
          clairicInputTokens: args.clairicStats.inputTokens,
          clairicOutputTokens: args.clairicStats.outputTokens,
        }
      : {}),
    ...(args.neurons !== undefined && args.neurons > 0 ? { neurons: Math.round(args.neurons * 100) / 100 } : {}),
  };
}

async function createPlannerBundle(args: {
  readonly eliza: ElizaWalkthroughModule;
  readonly options: WalkthroughOptions;
  readonly observedPages: ObservedPageSummary[];
  readonly downloadedFiles: string[];
  readonly secrets: readonly string[];
}) {
  const { llm } = args.options;
  if (llm.provider === "cloudflare-clef") {
    const cfClient = createCloudflareClient({ rootDir: args.options.rootDir, baseUrl: llm.baseUrl });
    const spec = resolveCloudflareClefModel(llm.clefSelector ?? llm.model);
    const clairicStats: ClairicStatsSink = { calls: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 };
    const clairicFacts: Record<string, unknown> = {};
    const extractCompletion = createClairicCompletionExtractor({
      runModel: cfClient.runModel,
      ...(args.options.outcomeFields ? { outcomeFields: args.options.outcomeFields } : {}),
      observedPages: args.observedPages,
      downloadedFiles: args.downloadedFiles,
      redact: (text) => redactPii(text, args.secrets),
      statsSink: clairicStats,
      factsSink: clairicFacts,
    });
    const planner = args.eliza.createClefWalkthroughPlanner({
      modelId: spec.modelId,
      modelSelector: spec.modelSelector,
      runModel: cfClient.runModel,
      extractCompletion,
    });
    return { planner, cfClient, clairicStats, clairicFacts };
  }
  if (llm.provider === "cloudflare-qwen") {
    const cfClient = createCloudflareClient({ rootDir: args.options.rootDir, baseUrl: llm.baseUrl });
    const endpoint = await cfClient.createOpenAiEndpoint();
    const planner = args.eliza.createOpenAICompatiblePlanner({
      endpoint,
      model: llm.model,
      fetch: cfClient.fetchOpenAiChat,
      temperature: 0,
      maxTokens: llm.maxTokens,
      disableReasoning: true,
      responseFormat: "json_object",
      timeoutMs: 60_000,
      maxRetries: 2,
    });
    return { planner, cfClient, clairicStats: undefined, clairicFacts: undefined };
  }
  const planner = args.eliza.createOpenAICompatiblePlanner({
    baseUrl: llm.baseUrl,
    apiKey: llmApiKey(llm),
    model: llm.model,
    maxTokens: llm.maxTokens,
    disableReasoning: llm.disableReasoning,
    ...(llm.reasoningEffort ? { reasoningEffort: llm.reasoningEffort } : {}),
  });
  return { planner, cfClient: undefined, clairicStats: undefined, clairicFacts: undefined };
}

function wrapSnapshotTracker(
  baseTransport: ElizaTransport,
  observedPages: ObservedPageSummary[],
  secrets: readonly string[],
): ElizaTransport {
  if (typeof baseTransport.snapshot !== "function") return baseTransport;
  const origSnapshot = baseTransport.snapshot.bind(baseTransport);
  return {
    ...baseTransport,
    snapshot: async (snapshotOptions?: Record<string, unknown>) => {
      const snap = await origSnapshot(snapshotOptions);
      const url = typeof snap.url === "string" ? redactPii(snap.url, secrets) : "";
      const title = typeof snap.title === "string" ? redactPii(snap.title, secrets) : "";
      const structured = isRecord(snap.structuredRegions) ? snap.structuredRegions : null;
      const rawHeading = (structured && typeof structured.pageHeading === "string" ? structured.pageHeading : undefined) ??
        (typeof snap.pageHeading === "string" ? snap.pageHeading : "");
      const heading = redactPii(rawHeading, secrets);
      const rawText = typeof snap.text === "string"
        ? snap.text
        : typeof snap.textExcerpt === "string"
          ? snap.textExcerpt
          : "";
      const text = redactPii(rawText, secrets);
      if (text.trim().length > 0) {
        const last = observedPages.at(-1);
        if (!last || last.url !== url || last.heading !== heading) {
          observedPages.push({ url, title, heading, text: text.slice(0, 1600) });
          if (observedPages.length > 10) observedPages.shift();
        }
      }
      return snap;
    },
  };
}

export function toWalkthroughVideoResult(
  artifact: VideoArtifactResult,
  fallbackPosterPath: string,
): WalkthroughVideoResult {
  if (artifact.kind === "ok") {
    return {
      videoPath: artifact.mp4Path,
      posterPath: artifact.posterPath,
      durationSec: artifact.probe.durationSec,
      width: artifact.probe.width,
      height: artifact.probe.height,
      sizeBytes: artifact.probe.sizeBytes,
      codec: artifact.probe.codecName,
      pixelFormat: artifact.probe.pixelFormat,
      valid: true,
      errors: [],
    };
  }
  return {
    videoPath: artifact.mp4Path,
    posterPath: artifact.posterPath ?? fallbackPosterPath,
    durationSec: artifact.probe?.durationSec ?? 0,
    width: artifact.probe?.width ?? 0,
    height: artifact.probe?.height ?? 0,
    sizeBytes: artifact.probe?.sizeBytes ?? 0,
    codec: artifact.probe?.codecName ?? "",
    pixelFormat: artifact.probe?.pixelFormat ?? "",
    valid: false,
    errors: artifact.reasons,
  };
}

export async function finalizeVideoArtifact(args: {
  readonly recordVideoDir: string;
  readonly basename: string;
  readonly videoHandle: { path(): Promise<string> } | null | undefined;
  readonly config?: Partial<VideoEncodingConfig>;
}): Promise<WalkthroughVideoResult> {
  const mp4Path = path.join(args.recordVideoDir, `${args.basename}.mp4`);
  const posterPath = path.join(args.recordVideoDir, "posters", `${args.basename}.png`);
  if (!args.videoHandle) {
    return {
      videoPath: mp4Path,
      posterPath,
      durationSec: 0,
      width: 0,
      height: 0,
      sizeBytes: 0,
      codec: "",
      pixelFormat: "",
      valid: false,
      errors: ["Playwright page video handle was not initialized"],
    };
  }
  const webmPath = await args.videoHandle.path();
  const artifact = transcodeWebmToMp4({
    webmPath,
    mp4Path,
    posterPath,
    ...(args.config ? { config: args.config } : {}),
  });
  return toWalkthroughVideoResult(artifact, posterPath);
}

function redactWalkthroughTrajectory(
  telemetry: readonly TrajectoryEntry[],
  secrets: readonly string[],
): TrajectoryEntry[] {
  return telemetry.map((entry) => {
    const { narration: rawNarration, detail: rawDetail, ...rest } = entry;
    return {
      ...rest,
      urlOriginPath: typeof entry.urlOriginPath === "string" ? redactPii(entry.urlOriginPath, secrets) : "",
      targetLabel: typeof entry.targetLabel === "string" ? redactPii(entry.targetLabel, secrets) : null,
      ...(typeof rawNarration === "string" ? { narration: redactPii(rawNarration, secrets) } : {}),
      ...(typeof rawDetail === "string" ? { detail: redactPii(rawDetail, secrets) } : {}),
    };
  });
}

const MEDIA_PLAYBACK_CONSTRAINT =
  "For media playback, verify the requested track or video is playing (Playing status or Pause control) before pausing, and verify it is paused (Paused status) before saving it to a playlist. If the player says playback needs a personal tap, emit request_handoff with handoffKind NeedsUserDisambiguation targeting Play and stop until playback is observed; never save or continue without observing playback and pause first.";

// spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
export function isPersonalTapHandoff(handoff: { readonly summary: string; readonly targetLabel?: string }): boolean {
  const summary = handoff.summary ?? "";
  if (/\b(?:personal\s+tap|user\s+activation|playback\s+needs\s+a\s+personal\s+tap)\b/iu.test(summary)) {
    return true;
  }
  const label = (handoff.targetLabel ?? "").trim();
  return /^play$/iu.test(label) && /\b(?:tap|click|press|play|playback|audio|activation)\b/iu.test(summary);
}

export async function runWalkthrough(options: WalkthroughOptions): Promise<WalkthroughResult> {
  const startedAt = Date.now();
  const secrets = options.secretValues ?? [];
  const allowedOrigins = resolveAllowedOrigins(options.url, options.allowExtraOrigins);
  let commitsApproved = 0;
  let commitsBlocked = 0;
  let handoffs = 0;
  let finalUrl = options.url;

  if (options.recordVideoDir) {
    const ff = checkFfmpegAvailable();
    if (!ff.available) {
      throw new Error(ff.reason);
    }
    mkdirSync(options.recordVideoDir, { recursive: true });
  }

  const eliza = await loadElizaWalkthrough(options.rootDir);
  const playwright = loadPlaywright(options.rootDir);
  const browser = await playwright.chromium.launch({ headless: true });
  const rawVideoDir = options.recordVideoDir ? mkdtempSync(path.join(tmpdir(), "grace-cli-vid-")) : undefined;
  const downloadsDir = mkdtempSync(path.join(tmpdir(), "grace-cli-dl-"));
  let transport: ElizaTransport | undefined;
  let context: PlaywrightBrowserContext | undefined;

  try {
    context = await browser.newContext({
      ignoreHTTPSErrors: options.ignoreHttpsErrors ?? false,
      acceptDownloads: true,
      viewport: { width: 1280, height: 800 },
      ...(rawVideoDir ? { recordVideo: { dir: rawVideoDir, size: { width: 1280, height: 800 } } } : {}),
    });
    const page = await context.newPage();
    const videoHandle = options.recordVideoDir ? page.video?.() : null;
    const downloadedFiles: string[] = [];
    page.on("download", (rawDownload: unknown) => {
      if (!isRecord(rawDownload) || typeof rawDownload.suggestedFilename !== "function") return;
      const filename = String((rawDownload.suggestedFilename as () => unknown)());
      if (filename) downloadedFiles.push(filename);
      if (typeof rawDownload.saveAs === "function") {
        void (rawDownload.saveAs as (target: string) => Promise<void>)(
          path.join(downloadsDir, path.basename(filename || `download-${Date.now()}`)),
        ).catch(() => undefined);
      }
    });
    if (options.onPageReady) await options.onPageReady(page);
    await page.goto(options.url, { waitUntil: "load", timeout: 30_000 });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);

    const observedPages: ObservedPageSummary[] = [];
    const bundle = await createPlannerBundle({ eliza, options, observedPages, downloadedFiles, secrets });
    const allowSameSiteSubdomains = options.allowSameSiteSubdomains ?? false;
    const visualGuidanceEnabled = options.visualGuidance ?? Boolean(options.recordVideoDir);
    const visualGuidanceConfig = visualGuidanceEnabled
      ? {
          enabled: true,
          redactSecrets: secrets,
          ...(options.actionPauseMs !== undefined ? { actionPauseMs: options.actionPauseMs } : {}),
          ...(options.completePauseMs !== undefined ? { completePauseMs: options.completePauseMs } : {}),
        }
      : false;
    const baseTransport = eliza.createPlaywrightWalkthroughTransport(page, {
      allowedOrigins,
      allowSameSiteSubdomains,
      maxConsequence: "stage",
      settleMs: 350,
      visualGuidance: visualGuidanceConfig,
    });
    transport = wrapSnapshotTracker(baseTransport, observedPages, secrets);

    const engine = eliza.createWalkthroughEngine({
      goal: {
        instruction: redactPii(options.goal, secrets),
        constraints: [
          MEDIA_PLAYBACK_CONSTRAINT,
          ...(options.nonSecretContext ? [redactPii(options.nonSecretContext, secrets)] : []),
        ],
        allowedOrigins,
        allowSameSiteSubdomains,
        maxSteps: options.maxSteps,
        autoDismissBlockers: true,
        requireApprovalForCommit: true,
      },
      transport,
      planner: bundle.planner,
      options: {
        redactSecrets: secrets,
        visualGuidance: visualGuidanceConfig,
      },
      ports: {
        observeDownload: () => ({
          count: downloadedFiles.length,
          files: downloadedFiles.map((filename) => ({ filename })),
        }),
        onHandoff: async (handoff: ElizaHandoff) => {
          handoffs += 1;
          const targetSelector = handoff.details?.targetSelector ?? handoff.targetSelector ?? "";
          const targetLabel = handoff.details?.targetLabel ?? handoff.targetLabel ?? "";
          if (handoff.kind === "NeedsCommitApproval") {
            if (!options.autoApproveCommits) {
              commitsBlocked += 1;
              return { kind: "pause", reason: handoff.summary };
            }
            commitsApproved += 1;
            return {
              kind: "approved",
              approved: true,
              commitGrant: {
                grantId: randomUUID(),
                selector: targetSelector,
                expiresAt: Date.now() + 30_000,
              },
            };
          }
          const handoffContext = () => ({
            page, url: page.url(), handoffKind: handoff.kind, targetRef: targetSelector, targetLabel, reason: handoff.summary,
          });
          if (handoff.kind === "NeedsUserDisambiguation" && options.answerQuestion) {
            const answer = await options.answerQuestion(handoffContext());
            return answer?.trim() ? { kind: "approved", approved: true, answer } : { kind: "pause", reason: handoff.summary };
          }
          if (handoff.kind === "NeedsUserDisambiguation" && isPersonalTapHandoff({ summary: handoff.summary, targetLabel })) {
            return { kind: "pause", reason: handoff.summary };
          }
          if (handoff.kind === "NeedsUserDisambiguation" && options.autoApproveCommits) {
            return {
              kind: "approved",
              approved: true,
              answer: "Proceed directly with the requested goal using standard non-recurring options.",
            };
          }
          if (
            handoff.kind === "NeedsUntrustedOriginApproval" &&
            handoff.targetOrigin &&
            (allowedOrigins.includes(handoff.targetOrigin) || sameSiteOrigin(handoff.targetOrigin, allowedOrigins[0] ?? ""))
          ) {
            return { kind: "approved", approved: true, allowOrigin: handoff.targetOrigin };
          }
          if (
            options.humanHandoff &&
            (handoff.kind === "NeedsPrivateSignIn" || handoff.kind === "NeedsMFA" || handoff.kind === "NeedsFileUpload")
          ) {
            const handled = await options.humanHandoff(handoffContext());
            if (handled) {
              return { kind: "approved", approved: true, humanCompleted: true };
            }
          }
          return { kind: "pause", reason: handoff.summary };
        },
      },
    });

    const outcome = await engine.run();
    finalUrl = page.url();
    const telemetry = engine.getTelemetry();
    const rawJsonl = engine.getTelemetryJsonl();
    const rawQuotes = (outcome.quotes ?? []).join("\n");
    const piiLeakDetected =
      containsSecretLeak(rawJsonl, secrets) ||
      containsSecretLeak(outcome.summary ?? "", secrets) ||
      containsSecretLeak(rawQuotes, secrets) ||
      containsSecretLeak(outcome.reason ?? "", secrets);
    const safeJsonl = redactPii(rawJsonl, secrets);
    const safeTrajectory = redactWalkthroughTrajectory(telemetry, secrets);

    if (options.trajectoryPath) {
      mkdirSync(path.dirname(options.trajectoryPath), { recursive: true });
      writeFileSync(options.trajectoryPath, safeJsonl.endsWith("\n") || safeJsonl === "" ? safeJsonl : `${safeJsonl}\n`, "utf8");
    }

    const storageState = await context.storageState?.().catch(() => undefined);
    transport.dispose?.();
    transport = undefined;
    await context.close();
    context = undefined;

    let video: WalkthroughVideoResult | undefined;
    if (options.recordVideoDir) {
      const hostSlug = URL.parse(options.url)?.hostname ?? "walkthrough";
      const basename = sanitizeVideoBasename(options.videoBasename ?? `${hostSlug}-${Date.now()}`);
      video = await finalizeVideoArtifact({ recordVideoDir: options.recordVideoDir, basename, videoHandle });
    }

    const warnings = [...new Set(safeTrajectory.flatMap((event) => event.darkPatternFlags))];
    const answer = redactPii(outcome.summary ?? outcome.handoff?.summary ?? "", secrets);
    const evidence = redactPii((outcome.quotes ?? []).join(" | ") || outcome.handoff?.targetLabel || "", secrets);
    const usage = computeTokenUsage({
      telemetry: safeTrajectory,
      ...(bundle.clairicStats ? { clairicStats: bundle.clairicStats } : {}),
      ...(bundle.cfClient ? { neurons: bundle.cfClient.getUsage().neurons } : {}),
    });
    const mergedFacts: Record<string, unknown> = {
      ...(bundle.clairicFacts ?? {}),
      ...(outcome.extractedFacts ?? {}),
    };

    let status: WalkthroughStatus = "error";
    if (outcome.status === "completed") status = "completed";
    else if (outcome.status === "paused") {
      status = outcome.handoff?.kind === "NeedsCommitApproval" ? "needs_commit_approval" : "needs_person";
    } else if (outcome.status === "blocked") {
      status = /max.?steps/iu.test(outcome.reason ?? "") ? "max_steps" : "blocked";
    }

    return {
      ok: isWalkthroughOutcomeOk({
        status,
        piiLeakDetected,
        videoValid: video === undefined || video.valid,
        autoApproveCommits: options.autoApproveCommits,
        ...(options.expectAutonomousPass !== undefined ? { expectAutonomousPass: options.expectAutonomousPass } : {}),
      }),
      status,
      ...(outcome.handoff?.kind ? { handoffKind: outcome.handoff.kind } : {}),
      startUrl: options.url,
      finalUrl,
      answer,
      evidence,
      steps: outcome.stepIndex,
      commitsApproved,
      commitsBlocked,
      handoffs,
      darkPatternWarnings: warnings,
      piiLeakDetected,
      usage,
      ...(Object.keys(mergedFacts).length > 0 ? { extractedFacts: mergedFacts } : {}),
      ...(storageState ? { storageState } : {}),
      ...(video ? { video } : {}),
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: safeTrajectory,
      ...(outcome.reason ? { error: redactPii(outcome.reason, secrets) } : {}),
      totalMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      ok: false,
      status: "error",
      startUrl: options.url,
      finalUrl,
      answer: "",
      evidence: "",
      steps: 0,
      commitsApproved,
      commitsBlocked,
      handoffs,
      darkPatternWarnings: [],
      piiLeakDetected: false,
      usage: emptyUsage,
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: [],
      error: error instanceof Error ? error.message : String(error),
      totalMs: Date.now() - startedAt,
    };
  } finally {
    transport?.dispose?.();
    if (context) await context.close().catch(() => undefined);
    await browser.close();
    if (rawVideoDir) rmSync(rawVideoDir, { recursive: true, force: true });
    rmSync(downloadsDir, { recursive: true, force: true });
  }
}
