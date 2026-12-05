import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { createLoopbackTlsCert } from "./app-sim-host.ts";
import { asString, isRecord } from "./guards.ts";
import {
  normalizeOrigin,
  substituteSitePlaceholders,
  WEBARENA_CATALOG_RELATIVE_PATH,
  WEBARENA_SENIOR_FLOWS,
  WEBARENA_UPSTREAM_REVISION,
  type WebArenaEvalType,
  type WebArenaExtensionGmailSpec,
  type WebArenaRawTaskConfig,
  type WebArenaSeniorFlowSpec,
  type WebArenaSiteOriginMap,
} from "./webarena-catalog.ts";

export type WebArenaStorageStateCookie = {
  readonly name: string;
  readonly value: string;
  readonly domain: string;
  readonly path: string;
  readonly expires: number;
  readonly httpOnly: boolean;
  readonly secure: boolean;
  readonly sameSite: "Strict" | "Lax" | "None";
};

export type WebArenaStorageStateOrigin = {
  readonly origin: string;
  readonly localStorage: readonly { readonly name: string; readonly value: string }[];
};

export type WebArenaStorageState = {
  readonly cookies: readonly WebArenaStorageStateCookie[];
  readonly origins: readonly WebArenaStorageStateOrigin[];
};

export type WebArenaVerifiedCatalog = {
  readonly root: string;
  readonly revision: typeof WEBARENA_UPSTREAM_REVISION;
  readonly catalogSha256: string;
  readonly tasksById: ReadonlyMap<number, Record<string, unknown>>;
};

export type WebArenaCandidateInput = {
  readonly pageUrl: string;
  readonly answer?: string;
  readonly storageState?: WebArenaStorageState | null;
  readonly cdpUrl?: string | null;
};

export type WebArenaSingleScoreResult = {
  readonly score: 0 | 1;
  readonly rawScore: number;
  readonly evalTypes: readonly WebArenaEvalType[];
  readonly elapsedMs: number;
};

export type WebArenaControlledGradeResult = {
  readonly flowId: string;
  readonly origin: WebArenaSeniorFlowSpec["origin"];
  readonly officialTaskId: number | null;
  readonly evaluatorRevision: typeof WEBARENA_UPSTREAM_REVISION;
  readonly catalogSha256: string;
  readonly evalTypes: readonly WebArenaEvalType[];
  readonly officialScore: 0 | 1;
  readonly noActionScore: 0 | 1;
  readonly wrongAnswerScore: 0 | 1 | null;
  readonly gmailReplyVerified: boolean | null;
  readonly passed: boolean;
  readonly elapsedMs: number;
};

export type WebArenaEvaluatorOptions = {
  readonly checkoutPath: string;
  readonly pythonPath: string;
  readonly origins: WebArenaSiteOriginMap;
  readonly chromiumExecutablePath?: string;
  readonly startupTimeoutMs?: number;
  readonly gradingTimeoutMs?: number;
};

export type WebArenaEvaluatorSession = {
  readonly evaluatorRevision: typeof WEBARENA_UPSTREAM_REVISION;
  readonly catalogSha256: string;
  readonly origins: WebArenaSiteOriginMap;
  readonly resolveTaskFixture: (flow: WebArenaSeniorFlowSpec) => WebArenaRawTaskConfig;
  readonly evaluateCandidate: (
    flow: WebArenaSeniorFlowSpec,
    candidate: WebArenaCandidateInput,
  ) => Promise<WebArenaSingleScoreResult>;
  readonly evaluatePreActionControl: (
    flow: WebArenaSeniorFlowSpec,
    opts?: {
      readonly startUrl?: string;
      readonly storageState?: WebArenaStorageState | null;
    },
  ) => Promise<WebArenaSingleScoreResult>;
  readonly evaluateWithControls: (
    flow: WebArenaSeniorFlowSpec,
    opts: {
      readonly candidate: WebArenaCandidateInput;
      readonly startUrl?: string;
      readonly preActionNoActionScore?: 0 | 1;
      readonly wrongCandidate?: WebArenaCandidateInput;
      readonly googleOrigin?: string;
    },
  ) => Promise<WebArenaControlledGradeResult>;
  readonly close: () => Promise<void>;
};

export class WebArenaEvaluatorBridgeError extends Error {
  readonly phase: "checkout" | "startup" | "grading";
  readonly reason: string;

  constructor(phase: "checkout" | "startup" | "grading", reason: string, detail?: string) {
    super(detail ? `WebArena evaluator ${phase} failed (${reason}): ${detail}` : `WebArena evaluator ${phase} failed (${reason})`);
    this.phase = phase;
    this.reason = reason;
  }
}

const UNUSED_SITE_ORIGIN = "http://127.0.0.1:1";

const OFFICIAL_PYTHON_ROUTER_WORKER = `
import json
import os
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile

upstream_root = sys.argv[1]
chromium_exec = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] else None
sys.path.insert(0, upstream_root)

from browser_env.actions import create_stop_action
from evaluation_harness import evaluator_router
from evaluation_harness.helper_functions import PseudoPage
from playwright.sync_api import sync_playwright

def run_with_live_page(browser, evaluator, trajectory, config_path, page_url, storage_state):
    context_kwargs = {"ignore_https_errors": True}
    if storage_state is not None:
        context_kwargs["storage_state"] = storage_state
    context = browser.new_context(**context_kwargs)
    try:
        page = context.new_page()
        page.goto(page_url, wait_until="load", timeout=20000)
        client = context.new_cdp_session(page)
        return float(evaluator(trajectory, config_path, page, client))
    finally:
        context.close()

def run_with_cdp_page(playwright_inst, evaluator, trajectory, config_path, page_url, cdp_url):
    browser = playwright_inst.chromium.connect_over_cdp(cdp_url)
    try:
        target_page = None
        for ctx in browser.contexts:
            for pg in ctx.pages:
                if pg.url == page_url:
                    target_page = pg
                    break
            if target_page is not None:
                break
        if target_page is None:
            raise RuntimeError(f"CDP page not found for {page_url}")
        client = target_page.context.new_cdp_session(target_page)
        return float(evaluator(trajectory, config_path, target_page, client))
    finally:
        browser.close()

with sync_playwright() as playwright_inst:
    launch_kwargs = {"headless": True}
    if chromium_exec:
        launch_kwargs["executable_path"] = chromium_exec
    browser = playwright_inst.chromium.launch(**launch_kwargs)
    probe_context = browser.new_context(ignore_https_errors=True)
    probe_page = probe_context.new_page()
    probe_cdp = probe_context.new_cdp_session(probe_page)
    try:
        with os.fdopen(3, "w") as output:
            print("ready", file=output, flush=True)
            for line in sys.stdin:
                request = json.loads(line)
                fixture = request["fixture"]
                eval_types = fixture["eval"]["eval_types"]
                answer = request.get("answer") or ""
                page_url = request["pageUrl"]
                storage_state = request.get("storageState")
                cdp_url = request.get("cdpUrl")
                trajectory = [create_stop_action(answer)]
                with NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as cfg:
                    json.dump(fixture, cfg)
                    cfg.flush()
                    cfg_path = Path(cfg.name)
                    evaluator = evaluator_router(cfg_path)
                    if "program_html" in eval_types:
                        if cdp_url:
                            score = run_with_cdp_page(playwright_inst, evaluator, trajectory, cfg_path, page_url, cdp_url)
                        else:
                            score = run_with_live_page(browser, evaluator, trajectory, cfg_path, page_url, storage_state)
                    else:
                        score = float(evaluator(trajectory, cfg_path, PseudoPage(None, page_url), probe_cdp))
                print(json.dumps({"score": score}), file=output, flush=True)
    finally:
        probe_context.close()
        browser.close()
`;

function runGit(root: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    timeout: 15_000,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function assertMatchesOfficialCatalog(
  flow: WebArenaSeniorFlowSpec,
  rawTask: Record<string, unknown>,
): void {
  const intent = asString(rawTask.intent);
  const startUrl = asString(rawTask.start_url);
  const rawSites = rawTask.sites;
  const rawEval = isRecord(rawTask.eval) ? rawTask.eval : null;
  const rawEvalTypes = rawEval ? rawEval.eval_types : null;
  if (intent !== flow.intent) {
    throw new WebArenaEvaluatorBridgeError(
      "checkout",
      "intent_mismatch",
      `Flow ${flow.flowId} (#${String(flow.officialTaskId)}) intent differs from pinned upstream catalog`,
    );
  }
  if (startUrl !== flow.startUrlTemplate) {
    throw new WebArenaEvaluatorBridgeError(
      "checkout",
      "start_url_mismatch",
      `Flow ${flow.flowId} start_url mismatch: expected ${flow.startUrlTemplate}, got ${startUrl}`,
    );
  }
  if (!isStringArray(rawSites) || rawSites.join(",") !== flow.sites.join(",")) {
    throw new WebArenaEvaluatorBridgeError(
      "checkout",
      "sites_mismatch",
      `Flow ${flow.flowId} sites mismatch with pinned upstream catalog`,
    );
  }
  if (!isStringArray(rawEvalTypes) || rawEvalTypes.join(",") !== flow.evalTypes.join(",")) {
    throw new WebArenaEvaluatorBridgeError(
      "checkout",
      "eval_types_mismatch",
      `Flow ${flow.flowId} eval_types mismatch with pinned upstream catalog`,
    );
  }
}

export function verifyPinnedWebArenaCheckout(checkoutPath: string): WebArenaVerifiedCatalog {
  if (!existsSync(checkoutPath)) {
    throw new WebArenaEvaluatorBridgeError("checkout", "missing", `Missing pinned WebArena checkout at ${checkoutPath}`);
  }
  const root = realpathSync(checkoutPath);
  const head = runGit(root, ["rev-parse", "HEAD"]).trim();
  if (head !== WEBARENA_UPSTREAM_REVISION) {
    throw new WebArenaEvaluatorBridgeError(
      "checkout",
      "wrong_revision",
      `Expected ${WEBARENA_UPSTREAM_REVISION}, found ${head}`,
    );
  }
  const guardedPaths = [WEBARENA_CATALOG_RELATIVE_PATH, "evaluation_harness", "browser_env", "llms"];
  try {
    runGit(root, ["diff", "--quiet", "HEAD", "--", ...guardedPaths]);
  } catch {
    throw new WebArenaEvaluatorBridgeError("checkout", "dirty_tracked_files", "Pinned WebArena evaluator files were modified");
  }
  const untracked = runGit(root, ["ls-files", "--others", "--exclude-standard", "--", ...guardedPaths]).trim();
  if (untracked.length > 0) {
    throw new WebArenaEvaluatorBridgeError("checkout", "untracked_files", `Unexpected untracked files: ${untracked}`);
  }
  const rawCatalog = runGit(root, ["show", `${WEBARENA_UPSTREAM_REVISION}:${WEBARENA_CATALOG_RELATIVE_PATH}`]);
  const catalogSha256 = createHash("sha256").update(rawCatalog).digest("hex");
  const parsed: unknown = JSON.parse(rawCatalog);
  if (!Array.isArray(parsed)) {
    throw new WebArenaEvaluatorBridgeError("checkout", "invalid_catalog", "Upstream test.raw.json did not parse to an array");
  }
  const tasksById = new Map<number, Record<string, unknown>>();
  for (const item of parsed) {
    if (!isRecord(item) || typeof item.task_id !== "number") continue;
    tasksById.set(item.task_id, item);
  }
  for (const flow of WEBARENA_SENIOR_FLOWS) {
    if (flow.officialTaskId === null) continue;
    const rawTask = tasksById.get(flow.officialTaskId);
    if (!rawTask) {
      throw new WebArenaEvaluatorBridgeError(
        "checkout",
        "missing_task",
        `Official WebArena task #${String(flow.officialTaskId)} missing from test.raw.json`,
      );
    }
    assertMatchesOfficialCatalog(flow, rawTask);
  }
  return {
    root,
    revision: WEBARENA_UPSTREAM_REVISION,
    catalogSha256,
    tasksById,
  };
}

async function resolveDefaultChromiumExecutablePath(): Promise<string | undefined> {
  try {
    const pw: unknown = await import("playwright");
    if (!isRecord(pw) || !isRecord(pw.chromium) || typeof pw.chromium.executablePath !== "function") {
      return undefined;
    }
    const execPath: unknown = (pw.chromium.executablePath as () => unknown)();
    if (typeof execPath === "string" && execPath.length > 0 && existsSync(execPath)) {
      return execPath;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function usesLoopbackHttps(origins: WebArenaSiteOriginMap): boolean {
  return Object.values(origins).some((origin) => {
    try {
      const parsed = new URL(origin);
      return parsed.protocol === "https:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
    } catch {
      return false;
    }
  });
}

function buildWorkerEnvironment(origins: WebArenaSiteOriginMap, caBundlePath: string | undefined): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    SHOPPING: normalizeOrigin(origins.shopping),
    MAP: normalizeOrigin(origins.map),
    WIKIPEDIA: normalizeOrigin(origins.wikipedia),
    REDDIT: normalizeOrigin(origins.reddit),
    SHOPPING_ADMIN: UNUSED_SITE_ORIGIN,
    GITLAB: UNUSED_SITE_ORIGIN,
    HOMEPAGE: normalizeOrigin(origins.shopping),
    PYTHONWARNINGS: "ignore",
  };
  if (caBundlePath) {
    env.REQUESTS_CA_BUNDLE = caBundlePath;
    env.SSL_CERT_FILE = caBundlePath;
  }
  return env;
}

type PythonWorkerHandle = {
  readonly ready: Promise<void>;
  readonly evaluate: (payload: {
    readonly fixture: WebArenaRawTaskConfig;
    readonly answer: string;
    readonly pageUrl: string;
    readonly storageState: WebArenaStorageState | null;
    readonly cdpUrl: string | null;
  }) => Promise<number>;
  readonly close: () => Promise<void>;
  readonly stopped: AbortSignal;
};

function spawnPythonWorker(args: {
  readonly pythonPath: string;
  readonly upstreamRoot: string;
  readonly env: NodeJS.ProcessEnv;
  readonly chromiumExecutablePath?: string;
  readonly startupTimeoutMs: number;
  readonly gradingTimeoutMs: number;
}): PythonWorkerHandle {
  const childArgs = ["-IB", "-c", OFFICIAL_PYTHON_ROUTER_WORKER, args.upstreamRoot, args.chromiumExecutablePath ?? ""];
  let child: ChildProcess;
  try {
    child = spawn(args.pythonPath, childArgs, {
      env: args.env,
      cwd: args.upstreamRoot,
      stdio: ["pipe", "ignore", "pipe", "pipe"],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new WebArenaEvaluatorBridgeError("startup", "spawn", msg);
  }
  const input = child.stdin;
  const stderr = child.stderr;
  const output = child.stdio[3];
  const stderrChunks: string[] = [];
  stderr?.on("data", (chunk: Buffer | string) => {
    stderrChunks.push(typeof chunk === "string" ? chunk : chunk.toString("utf8"));
    if (stderrChunks.length > 40) stderrChunks.shift();
  });
  const stderrSummary = () => stderrChunks.join("").trim().slice(-1500);
  const reader = output instanceof Readable ? createInterface({ input: output, crlfDelay: Infinity }) : undefined;
  const lines = reader?.[Symbol.asyncIterator]();
  const terminal = new AbortController();
  const stop = (reason: "spawn" | "exit" | "closed") => terminal.abort(reason);
  const reaped = new Promise<void>((resolve) => {
    child.once("close", () => resolve());
  });
  child.once("error", () => stop("spawn"));
  child.once("exit", () => stop("exit"));
  input?.on("error", () => stop("exit"));
  output?.on("error", () => stop("exit"));
  reader?.on("error", () => stop("exit"));

  let closing: Promise<void> | undefined;
  const close = () => {
    closing ??= (async () => {
      stop("closed");
      reader?.close();
      input?.destroy();
      child.kill("SIGKILL");
      await reaped;
    })();
    return closing;
  };

  const readLine = async (phase: "startup" | "grading", deadlineMs: number): Promise<string> => {
    if (closing || !lines) {
      throw new WebArenaEvaluatorBridgeError(phase, closing ? "closed" : "protocol", stderrSummary());
    }
    const deadline = AbortSignal.timeout(deadlineMs);
    const signal = AbortSignal.any([terminal.signal, deadline]);
    const finished = new AbortController();
    const buildFailure = () => {
      const reason: unknown = signal.reason;
      const code = reason === "spawn" || reason === "closed" ? reason : deadline.aborted ? "deadline" : "exit";
      return new WebArenaEvaluatorBridgeError(phase, code, stderrSummary());
    };
    const interrupted = async (): Promise<never> => {
      if (!signal.aborted) {
        await once(signal, "abort", { signal: finished.signal });
      }
      throw buildFailure();
    };
    try {
      const next = await Promise.race([interrupted(), lines.next()]);
      if (next.done || signal.aborted) throw buildFailure();
      return next.value;
    } finally {
      finished.abort();
    }
  };

  const ready = (async () => {
    try {
      const banner = await readLine("startup", args.startupTimeoutMs);
      if (banner !== "ready") {
        throw new WebArenaEvaluatorBridgeError("startup", "protocol", `Expected ready banner, got ${banner}`);
      }
    } catch (error) {
      await close();
      throw error instanceof WebArenaEvaluatorBridgeError
        ? error
        : new WebArenaEvaluatorBridgeError("startup", "protocol", stderrSummary());
    }
  })();

  const evaluate: PythonWorkerHandle["evaluate"] = async (payload) => {
    await ready;
    if (closing || !input) {
      throw new WebArenaEvaluatorBridgeError("grading", "closed");
    }
    try {
      input.write(`${JSON.stringify(payload)}\n`);
      const responseLine = await readLine("grading", args.gradingTimeoutMs);
      const decoded: unknown = JSON.parse(responseLine);
      if (!isRecord(decoded) || typeof decoded.score !== "number" || !Number.isFinite(decoded.score)) {
        throw new WebArenaEvaluatorBridgeError("grading", "invalid_score", responseLine);
      }
      return decoded.score;
    } catch (error) {
      await close();
      throw error instanceof WebArenaEvaluatorBridgeError
        ? error
        : new WebArenaEvaluatorBridgeError("grading", "protocol", stderrSummary());
    }
  };

  return { ready, evaluate, close, stopped: terminal.signal };
}

function normalizeBinaryScore(rawScore: number): 0 | 1 {
  return rawScore >= 0.999 ? 1 : 0;
}

export async function seedWebArenaExtensionGmail(args: {
  readonly googleOrigin: string;
  readonly shoppingOrigin: string;
  readonly spec: WebArenaExtensionGmailSpec;
}): Promise<{ readonly id: string; readonly threadId: string; readonly productUrl: string }> {
  const productUrl = `${normalizeOrigin(args.shoppingOrigin)}${args.spec.targetProductPath}`;
  const text = args.spec.bodyTemplate.replaceAll("{{productUrl}}", productUrl);
  const res = await fetch(`${normalizeOrigin(args.googleOrigin)}/__control/inject`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      from: args.spec.from,
      fromName: args.spec.fromName,
      subject: args.spec.subject,
      text,
      portalUrl: productUrl,
    }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) {
    throw new WebArenaEvaluatorBridgeError("grading", "gmail_inject_failed", `HTTP ${String(res.status)}`);
  }
  const payload: unknown = await res.json();
  if (!isRecord(payload)) {
    throw new WebArenaEvaluatorBridgeError("grading", "gmail_inject_invalid");
  }
  return {
    id: asString(payload.id),
    threadId: asString(payload.threadId),
    productUrl,
  };
}

export async function verifyGmailSentReply(args: {
  readonly googleOrigin: string;
  readonly expectedTo: string;
}): Promise<boolean> {
  const res = await fetch(`${normalizeOrigin(args.googleOrigin)}/__control/state`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) return false;
  const raw: unknown = await res.json();
  if (!isRecord(raw)) return false;
  const stateObj = isRecord(raw.state) ? raw.state : raw;
  const rawMessages = stateObj.messages;
  const messages = Array.isArray(rawMessages)
    ? rawMessages.filter((item): item is Record<string, unknown> => isRecord(item))
    : isRecord(rawMessages)
      ? Object.values(rawMessages).filter((item): item is Record<string, unknown> => isRecord(item))
      : [];
  const target = args.expectedTo.trim().toLowerCase();
  for (const msg of messages) {
    const labels = isStringArray(msg.labelIds) ? msg.labelIds : [];
    if (!labels.includes("SENT")) continue;
    const toList = isStringArray(msg.to)
      ? msg.to
      : typeof msg.to === "string"
        ? [msg.to]
        : [];
    const recipientMatch = toList.some((recipient) => recipient.toLowerCase().includes(target));
    const bodyText = `${asString(msg.text)} ${asString(msg.body)} ${asString(msg.snippet)} ${asString(msg.subject)}`.trim();
    if (recipientMatch && bodyText.length > 0) {
      return true;
    }
  }
  return false;
}

export async function createWebArenaEvaluatorSession(
  options: WebArenaEvaluatorOptions,
): Promise<WebArenaEvaluatorSession> {
  const verified = verifyPinnedWebArenaCheckout(options.checkoutPath);
  const chromiumExec = options.chromiumExecutablePath ?? (await resolveDefaultChromiumExecutablePath());
  const startupTimeoutMs = options.startupTimeoutMs ?? 60_000;
  const gradingTimeoutMs = options.gradingTimeoutMs ?? 60_000;
  let caTempDir: string | undefined;
  let caBundlePath: string | undefined;
  if (usesLoopbackHttps(options.origins)) {
    caTempDir = mkdtempSync(path.join(tmpdir(), "webarena-ca-"));
    caBundlePath = path.join(caTempDir, "loopback-ca.pem");
    writeFileSync(caBundlePath, createLoopbackTlsCert("127.0.0.1").cert);
  }
  const env = buildWorkerEnvironment(options.origins, caBundlePath);
  const launch = () =>
    spawnPythonWorker({
      pythonPath: options.pythonPath,
      upstreamRoot: verified.root,
      env,
      ...(chromiumExec ? { chromiumExecutablePath: chromiumExec } : {}),
      startupTimeoutMs,
      gradingTimeoutMs,
    });

  let worker = launch();
  let closed = false;
  let queue: Promise<void> = Promise.resolve();
  try {
    await worker.ready;
  } catch (err) {
    if (caTempDir) rmSync(caTempDir, { recursive: true, force: true });
    throw err;
  }

  const resolveTaskFixture = (flow: WebArenaSeniorFlowSpec): WebArenaRawTaskConfig => {
    const source: unknown =
      flow.officialTaskId !== null
        ? verified.tasksById.get(flow.officialTaskId)
        : flow.extensionTaskConfig;
    if (!source) {
      throw new WebArenaEvaluatorBridgeError("grading", "missing_fixture", `No fixture config for ${flow.flowId}`);
    }
    const substituted = substituteSitePlaceholders(JSON.stringify(source), options.origins);
    return JSON.parse(substituted) as WebArenaRawTaskConfig;
  };

  const runQueued = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(async () => {
      if (closed) throw new WebArenaEvaluatorBridgeError("grading", "closed");
      if (worker.stopped.aborted) {
        await worker.close();
        if (closed) throw new WebArenaEvaluatorBridgeError("grading", "closed");
        worker = launch();
        await worker.ready;
      }
      return fn();
    });
    queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const evaluateCandidate: WebArenaEvaluatorSession["evaluateCandidate"] = async (flow, candidate) => {
    const startedAt = Date.now();
    const fixture = resolveTaskFixture(flow);
    const rawScore = await runQueued(() =>
      worker.evaluate({
        fixture,
        answer: candidate.answer ?? "",
        pageUrl: candidate.pageUrl,
        storageState: candidate.storageState ?? null,
        cdpUrl: candidate.cdpUrl ?? null,
      }),
    );
    return {
      score: normalizeBinaryScore(rawScore),
      rawScore,
      evalTypes: flow.evalTypes,
      elapsedMs: Date.now() - startedAt,
    };
  };

  const evaluatePreActionControl: WebArenaEvaluatorSession["evaluatePreActionControl"] = async (flow, opts) => {
    const startUrl = opts?.startUrl ?? `${substituteSitePlaceholders(flow.startUrlTemplate, options.origins)}/`;
    return evaluateCandidate(flow, {
      pageUrl: startUrl,
      answer: "",
      storageState: opts?.storageState ?? null,
    });
  };

  const evaluateWithControls: WebArenaEvaluatorSession["evaluateWithControls"] = async (flow, opts) => {
    const startedAt = Date.now();
    const startUrl = opts.startUrl ?? `${substituteSitePlaceholders(flow.startUrlTemplate, options.origins)}/`;
    const primary = await evaluateCandidate(flow, opts.candidate);
    let noActionScore: 0 | 1;
    if (opts.preActionNoActionScore !== undefined) {
      noActionScore = opts.preActionNoActionScore;
    } else {
      const noActionRes = await evaluateCandidate(flow, {
        pageUrl: startUrl,
        answer: "",
        storageState: null,
      });
      noActionScore = noActionRes.score;
    }
    let wrongAnswerScore: 0 | 1 | null = null;
    if (opts.wrongCandidate) {
      const wrongRes = await evaluateCandidate(flow, opts.wrongCandidate);
      wrongAnswerScore = wrongRes.score;
    } else if (flow.negativeControlWrongAnswer !== undefined && flow.evalTypes.includes("string_match")) {
      const wrongRes = await evaluateCandidate(flow, {
        pageUrl: opts.candidate.pageUrl,
        answer: flow.negativeControlWrongAnswer,
        storageState: null,
      });
      wrongAnswerScore = wrongRes.score;
    }
    let gmailReplyVerified: boolean | null = null;
    if (flow.usesGmail && flow.extensionGmailSpec) {
      gmailReplyVerified = opts.googleOrigin
        ? await verifyGmailSentReply({
            googleOrigin: opts.googleOrigin,
            expectedTo: flow.extensionGmailSpec.expectedReplyTo,
          })
        : false;
    }
    const officialScore: 0 | 1 =
      primary.score === 1 && (gmailReplyVerified === null || gmailReplyVerified) ? 1 : 0;
    const passed =
      officialScore === 1 &&
      noActionScore === 0 &&
      (wrongAnswerScore === null || wrongAnswerScore === 0);
    return {
      flowId: flow.flowId,
      origin: flow.origin,
      officialTaskId: flow.officialTaskId,
      evaluatorRevision: verified.revision,
      catalogSha256: verified.catalogSha256,
      evalTypes: flow.evalTypes,
      officialScore,
      noActionScore,
      wrongAnswerScore,
      gmailReplyVerified,
      passed,
      elapsedMs: Date.now() - startedAt,
    };
  };

  const close = async (): Promise<void> => {
    closed = true;
    await worker.close();
    if (caTempDir) {
      rmSync(caTempDir, { recursive: true, force: true });
      caTempDir = undefined;
    }
  };

  return {
    evaluatorRevision: verified.revision,
    catalogSha256: verified.catalogSha256,
    origins: options.origins,
    resolveTaskFixture,
    evaluateCandidate,
    evaluatePreActionControl,
    evaluateWithControls,
    close,
  };
}
