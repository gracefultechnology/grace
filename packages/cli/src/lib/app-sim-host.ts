import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createClairicCompletionExtractor,
  createCloudflareClient,
  resolveCloudflareClefModel,
  type ClairicStatsSink,
  type CloudflareClient,
  type ObservedPageSummary,
} from "./cloudflare-ai.ts";
import { asString, isRecord } from "./guards.ts";
import { llmApiKey, type LlmConfig } from "./llm.ts";
import {
  containsSecretLeak,
  redactPii,
  sameSiteOrigin,
  type TrajectoryEntry,
  type WalkthroughTokenUsage,
} from "./walkthrough-runner.ts";

export type LoopbackTlsCert = {
  readonly key: Buffer;
  readonly cert: Buffer;
};

export type LoopbackTlsProxy = {
  readonly proxyUrl: string;
  readonly port: number;
  readonly close: () => Promise<void>;
};

export type AppSimDownloadRecord = {
  readonly filename: string;
  readonly savedPath: string;
  readonly sizeBytes: number;
  readonly validPdf: boolean;
};

export type LlmAuditMode = "direct_apps_app_passthrough" | "cloudflare_clef_system_one";

export type LlmAuditCall = {
  readonly callIndex: number;
  readonly timestamp: string;
  readonly provider: LlmConfig["provider"];
  readonly endpoint: string;
  readonly requestedModel: string;
  readonly responseModel: string;
  readonly responseId: string;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly mode: LlmAuditMode;
  readonly bypassed: boolean;
  readonly messageCount: number;
  readonly systemPromptChars: number;
  readonly lastUserMessage: string;
  readonly rawAssistantJson: string;
};

export type AppSimTelemetry = {
  readonly usage: WalkthroughTokenUsage;
  readonly piiLeakDetected: boolean;
  readonly downloadedFiles: readonly AppSimDownloadRecord[];
  readonly observedPages: readonly ObservedPageSummary[];
  readonly trajectory: readonly TrajectoryEntry[];
  readonly llmCalls: readonly LlmAuditCall[];
  readonly extractedFacts: Readonly<Record<string, unknown>>;
  readonly latestSnapshot: Readonly<Record<string, unknown>> | null;
  readonly apiTurns: number;
  readonly lastFrameUrl: string;
  readonly plannerCompleted: boolean;
};

export type AppSimHostOptions = {
  readonly rootDir: string;
  readonly appDistDir: string;
  readonly llm: LlmConfig;
  readonly allowedOrigins: readonly string[];
  readonly allowSameSiteSubdomains?: boolean;
  readonly secrets?: readonly string[];
  readonly goal?: string;
  readonly nonSecretContext?: string;
  readonly outcomeFields?: readonly string[];
  readonly visualGuidance?: boolean;
  readonly fixtureFilePath?: string;
  readonly fetchImpl?: typeof fetch;
  readonly onBeforeAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
  readonly onAfterAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
};

export type CdpSessionLike = {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  on(event: string, listener: (payload: Record<string, unknown>) => void): void;
  detach(): Promise<void>;
};

export type PlaywrightFileChooserLike = {
  setFiles(files: string | readonly string[]): Promise<void>;
};

export type PlaywrightDownloadLike = {
  suggestedFilename(): string;
  saveAs(target: string): Promise<void>;
};

export type PlaywrightFrameLike = {
  url(): string;
  name(): string;
};

export type PlaywrightPageHostLike = {
  mainFrame(): PlaywrightFrameLike;
  frames(): PlaywrightFrameLike[];
  addInitScript(fn: ((arg: unknown) => void) | string, arg?: unknown): Promise<void>;
  exposeBinding(
    name: string,
    callback: (source: { readonly frame: PlaywrightFrameLike }, ...args: unknown[]) => unknown,
  ): Promise<void>;
  evaluate<T, A = unknown>(fn: ((arg: A) => T | Promise<T>) | string, arg?: A): Promise<T>;
  on(event: string, listener: (...args: unknown[]) => void): void;
  context(): {
    newCDPSession(page: PlaywrightPageHostLike): Promise<CdpSessionLike>;
  };
};

export type AppSimHost = {
  readonly appUrl: string;
  readonly appOrigin: string;
  readonly appPort: number;
  readonly simToken: string;
  readonly allowOrigin: (origin: string) => void;
  readonly attachPage: (page: PlaywrightPageHostLike) => Promise<void>;
  readonly invalidateSnapshot: () => void;
  readonly waitForIdleApi: () => Promise<void>;
  readonly getTelemetry: () => AppSimTelemetry;
  readonly recordSecretCheck: (text: string) => boolean;
  readonly close: () => Promise<void>;
};

type CachedIsolatedWorld = {
  readonly loaderId: string;
  readonly executionContextId: number;
};

type CdpFrameNode = {
  readonly frame: {
    readonly id: string;
    readonly loaderId: string;
    readonly name?: string;
    readonly url: string;
  };
  readonly childFrames?: readonly CdpFrameNode[];
};

type ElizaBrowserSources = {
  readonly pageCommandSource: string;
  readonly pageGuidanceSource: string;
  readonly walkthroughHudSource: string;
  readonly readPageSource: string;
  readonly sanitizeObservationForPlanner: (
    snapshot: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => Record<string, unknown>;
  readonly createClefWalkthroughPlanner: (config: Record<string, unknown>) => {
    plan(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  };
};

const mimeByExt: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};

const embeddedGuidanceWorld = "grace-app-sim-isolated";

let cachedTlsCert: LoopbackTlsCert | undefined;

function derLen(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  const bytes: number[] = [];
  let remaining = length;
  while (remaining > 0) {
    bytes.unshift(remaining & 0xff);
    remaining >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(items: readonly Buffer[]): Buffer {
  return derTag(0x30, Buffer.concat(items));
}

function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yy = pad(date.getUTCFullYear() % 100);
  const mm = pad(date.getUTCMonth() + 1);
  const dd = pad(date.getUTCDate());
  const hh = pad(date.getUTCHours());
  const mi = pad(date.getUTCMinutes());
  const ss = pad(date.getUTCSeconds());
  return derTag(0x17, Buffer.from(`${yy}${mm}${dd}${hh}${mi}${ss}Z`, "ascii"));
}

export function createLoopbackTlsCert(commonName = "127.0.0.1"): LoopbackTlsCert {
  if (commonName === "127.0.0.1" && cachedTlsCert) {
    return cachedTlsCert;
  }
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const ecdsaSha256Alg = derSeq([Buffer.from([0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02])]);
  const serialBytes = randomBytes(16);
  serialBytes[0] = (serialBytes[0] & 0x7f) | 0x01;
  const serial = derTag(0x02, serialBytes);
  const cnAttr = derSeq([
    Buffer.from([0x06, 0x03, 0x55, 0x04, 0x03]),
    derTag(0x0c, Buffer.from(commonName, "utf8")),
  ]);
  const name = derSeq([derTag(0x31, cnAttr)]);
  const now = Date.now();
  const validity = derSeq([derUtcTime(new Date(now - 3_600_000)), derUtcTime(new Date(now + 7 * 86_400_000))]);
  const spki = publicKey.export({ type: "spki", format: "der" });
  const sanSeq = derSeq([
    derTag(0x82, Buffer.from("localhost", "ascii")),
    derTag(0x87, Buffer.from([127, 0, 0, 1])),
  ]);
  const sanExt = derSeq([Buffer.from([0x06, 0x03, 0x55, 0x1d, 0x11]), derTag(0x04, sanSeq)]);
  const extensions = derTag(0xa3, derSeq([sanExt]));
  const tbs = derSeq([
    derTag(0xa0, derTag(0x02, Buffer.from([0x02]))),
    serial,
    ecdsaSha256Alg,
    name,
    validity,
    name,
    spki,
    extensions,
  ]);
  const signature = sign("sha256", tbs, privateKey);
  const certDer = derSeq([tbs, ecdsaSha256Alg, derTag(0x03, Buffer.concat([Buffer.from([0x00]), signature]))]);
  const b64 = certDer.toString("base64").replace(/.{1,64}/gu, "$&\n").trimEnd();
  const certPem = Buffer.from(`-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`, "utf8");
  const keyPem = Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" }));
  const result = { key: keyPem, cert: certPem };
  if (commonName === "127.0.0.1") {
    cachedTlsCert = result;
  }
  return result;
}

async function listenLoopbackServer(server: https.Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  return (server.address() as AddressInfo).port;
}

const embeddedSiteRootExpr =
  "((()=>{let _w=window;try{while(_w.parent&&_w.parent!==_w&&_w.parent.location.origin===window.location.origin)_w=_w.parent;}catch{}return _w;})())";

function rewriteEmbeddedTopNavigation(scriptText: string): string {
  if (!scriptText.includes("top.location")) return scriptText;
  return scriptText.replace(/\bwindow\.top\.location\b/gu, `${embeddedSiteRootExpr}.location`);
}

export async function startLoopbackTlsProxy(
  targetUrl: string,
  options?: {
    readonly frameAncestorOrigin?: string;
    readonly originRewrites?: ReadonlyMap<string, string>;
  },
): Promise<LoopbackTlsProxy> {
  const upstream = new URL(targetUrl);
  const isUpstreamHttps = upstream.protocol === "https:";
  const tls = createLoopbackTlsCert("127.0.0.1");
  let localOrigin = "";
  const rewriteOutgoing = (text: string): string => {
    let out = text;
    if (localOrigin && out.includes(upstream.origin)) {
      out = out.replaceAll(upstream.origin, localOrigin);
    }
    if (options?.originRewrites) {
      for (const [fromOrigin, toOrigin] of options.originRewrites) {
        if (fromOrigin && toOrigin && out.includes(fromOrigin)) {
          out = out.replaceAll(fromOrigin, toOrigin);
        }
      }
    }
    return out;
  };
  const rewriteIncomingOrigin = (value: string): string => {
    if (localOrigin && value.startsWith(localOrigin)) {
      return upstream.origin + value.slice(localOrigin.length);
    }
    if (options?.originRewrites) {
      for (const [fromOrigin, toOrigin] of options.originRewrites) {
        if (toOrigin && value.startsWith(toOrigin)) {
          return fromOrigin + value.slice(toOrigin.length);
        }
      }
    }
    return value;
  };
  const server = https.createServer(tls, (req, res) => {
    const rawHeaders: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      const lower = k.toLowerCase();
      if (lower === "host") continue;
      if (lower === "accept-encoding" && (options?.originRewrites || options?.frameAncestorOrigin)) continue;
      if ((lower === "origin" || lower === "referer") && typeof v === "string") {
        rawHeaders[k] = rewriteIncomingOrigin(v);
        continue;
      }
      rawHeaders[k] = v;
    }
    rawHeaders.host = upstream.host;
    const reqOpts = {
      hostname: upstream.hostname,
      port: upstream.port || (isUpstreamHttps ? 443 : 80),
      method: req.method ?? "GET",
      path: req.url ?? "/",
      headers: rawHeaders,
    };
    const onProxyRes = (proxyRes: http.IncomingMessage) => {
      const outHeaders: Record<string, string | string[]> = {};
      const headerEntries: { readonly name: string; readonly value: string }[] = [];
      let contentType = "";
      for (const [k, v] of Object.entries(proxyRes.headers)) {
        if (v === undefined) continue;
        const lower = k.toLowerCase();
        if (lower === "content-type" && typeof v === "string") contentType = v.toLowerCase();
        if (lower === "location" && typeof v === "string") {
          outHeaders[k] = rewriteOutgoing(v);
          continue;
        }
        if (typeof v === "string") headerEntries.push({ name: k, value: v });
        outHeaders[k] = v;
      }
      if (options?.frameAncestorOrigin && !isDownloadOrPdfResponse(headerEntries)) {
        for (const k of Object.keys(outHeaders)) {
          const lower = k.toLowerCase();
          if (lower === "x-frame-options" || lower === "content-security-policy") {
            delete outHeaders[k];
          }
        }
        const rewritten = normalizeFrameHeaders(headerEntries, options.frameAncestorOrigin);
        const csp = rewritten.find((h) => h.name.toLowerCase() === "content-security-policy");
        if (csp) outHeaders["content-security-policy"] = csp.value;
      }
      const rewriteOrigins = Boolean(options?.originRewrites && options.originRewrites.size > 1);
      const rewriteJsTopNav = Boolean(options?.frameAncestorOrigin) && /javascript/iu.test(contentType);
      const shouldRewriteBody =
        (rewriteOrigins || rewriteJsTopNav) &&
        !isDownloadOrPdfResponse(headerEntries) &&
        /text\/html|application\/json|javascript/iu.test(contentType);
      if (!shouldRewriteBody) {
        res.writeHead(proxyRes.statusCode ?? 502, outHeaders);
        proxyRes.pipe(res);
        return;
      }
      const chunks: Buffer[] = [];
      proxyRes.on("data", (chunk: Buffer) => chunks.push(chunk));
      proxyRes.on("error", () => {
        if (!res.writableEnded) res.end();
      });
      proxyRes.on("end", () => {
        let text = Buffer.concat(chunks).toString("utf8");
        if (rewriteOrigins) text = rewriteOutgoing(text);
        if (rewriteJsTopNav) text = rewriteEmbeddedTopNavigation(text);
        const body = Buffer.from(text, "utf8");
        delete outHeaders["content-length"];
        delete outHeaders["Content-Length"];
        delete outHeaders["transfer-encoding"];
        delete outHeaders["Transfer-Encoding"];
        outHeaders["content-length"] = String(body.length);
        res.writeHead(proxyRes.statusCode ?? 502, outHeaders);
        res.end(body);
      });
    };
    const proxyReq = isUpstreamHttps
      ? https.request({ ...reqOpts, rejectUnauthorized: false }, onProxyRes)
      : http.request(reqOpts, onProxyRes);
    proxyReq.on("error", (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
      }
      res.end(err.message);
    });
    req.pipe(proxyReq);
  });

  const port = await listenLoopbackServer(server);
  localOrigin = `https://127.0.0.1:${String(port)}`;
  return {
    proxyUrl: localOrigin,
    port,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function readRequestBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 4_000_000) {
        reject(new Error("Request payload exceeded 4MB limit"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function formatSseSingleChunk(content: string): string {
  const payload = JSON.stringify({ choices: [{ delta: { content } }] });
  return `data: ${payload}\n\ndata: [DONE]\n\n`;
}

function rewriteCspForAppFrame(rawCsp: string, appOrigin: string): string {
  if (/frame-ancestors\s+[^;]+/iu.test(rawCsp)) {
    return rawCsp.replace(/frame-ancestors\s+[^;]+/iu, `frame-ancestors 'self' ${appOrigin}`);
  }
  return `${rawCsp}; frame-ancestors 'self' ${appOrigin}`;
}

export function normalizeFrameHeaders(
  headers: readonly { readonly name: string; readonly value: string }[],
  appOrigin: string,
): readonly { readonly name: string; readonly value: string }[] {
  const out: { readonly name: string; readonly value: string }[] = [];
  for (const header of headers) {
    const lower = header.name.toLowerCase();
    if (lower === "x-frame-options") continue;
    if (lower === "content-security-policy") {
      out.push({ name: header.name, value: rewriteCspForAppFrame(header.value, appOrigin) });
      continue;
    }
    out.push(header);
  }
  return out;
}

function isDownloadOrPdfResponse(headers: readonly { readonly name: string; readonly value: string }[]): boolean {
  for (const header of headers) {
    const lower = header.name.toLowerCase();
    const val = header.value.toLowerCase();
    if (lower === "content-type" && val.includes("application/pdf")) return true;
    if (lower === "content-disposition" && val.includes("attachment")) return true;
  }
  return false;
}

function findFrameInTree(node: CdpFrameNode | undefined, predicate: (frame: CdpFrameNode["frame"]) => boolean): CdpFrameNode["frame"] | undefined {
  if (!node) return undefined;
  if (predicate(node.frame)) return node.frame;
  for (const child of node.childFrames ?? []) {
    const found = findFrameInTree(child, predicate);
    if (found) return found;
  }
  return undefined;
}

function decodeCdpFrameNode(raw: unknown): CdpFrameNode | undefined {
  if (!isRecord(raw) || !isRecord(raw.frame)) return undefined;
  const id = asString(raw.frame.id);
  const loaderId = asString(raw.frame.loaderId);
  const url = asString(raw.frame.url);
  if (!id || !loaderId) return undefined;
  const name = typeof raw.frame.name === "string" ? raw.frame.name : undefined;
  const rawChildren = Array.isArray(raw.childFrames) ? raw.childFrames : [];
  const childFrames = rawChildren
    .map((child) => decodeCdpFrameNode(child))
    .filter((child): child is CdpFrameNode => child !== undefined);
  return {
    frame: { id, loaderId, url, ...(name !== undefined ? { name } : {}) },
    ...(childFrames.length > 0 ? { childFrames } : {}),
  };
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function extractAssistantTextFromChatJson(payload: Record<string, unknown>): {
  readonly content: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
} {
  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const first: unknown = choices[0];
  const message = isRecord(first) && isRecord(first.message) ? first.message : null;
  const rawContent = message ? asString(message.content) : "";
  const usage = isRecord(payload.usage) ? payload.usage : null;
  const promptTokens = usage ? asNumber(usage.prompt_tokens) : 0;
  const completionTokens = usage ? asNumber(usage.completion_tokens) : 0;
  const totalTokens = usage ? asNumber(usage.total_tokens) || promptTokens + completionTokens : 0;
  return { content: rawContent, promptTokens, completionTokens, totalTokens };
}

async function loadElizaBrowserSources(rootDir: string): Promise<ElizaBrowserSources> {
  const browserSrcDir = path.join(rootDir, "vendor/eliza/packages/os/browser/src");
  const cmdMod: unknown = await import(pathToFileURL(path.join(browserSrcDir, "page-command.mjs")).href);
  const guideMod: unknown = await import(pathToFileURL(path.join(browserSrcDir, "page-guidance.mjs")).href);
  const engineMod: unknown = await import(pathToFileURL(path.join(browserSrcDir, "walkthrough-engine.mjs")).href);
  if (!isRecord(cmdMod) || typeof cmdMod.pageCommand !== "function") {
    throw new Error("Eliza page-command.mjs export pageCommand missing");
  }
  if (!isRecord(guideMod) || typeof guideMod.pageGuidance !== "function" || typeof guideMod.walkthroughGuidanceHud !== "function") {
    throw new Error("Eliza page-guidance.mjs exports missing");
  }
  if (
    !isRecord(engineMod) ||
    typeof engineMod.sanitizeObservationForPlanner !== "function" ||
    typeof engineMod.createClefWalkthroughPlanner !== "function"
  ) {
    throw new Error("Eliza walkthrough-engine.mjs exports missing");
  }
  const readPagePath = path.join(rootDir, "vendor/eliza/packages/os/android/browser-surface/resources/read-page.js");
  const readPageSource = readFileSync(readPagePath, "utf8");
  return {
    pageCommandSource: Function.prototype.toString.call(cmdMod.pageCommand),
    pageGuidanceSource: Function.prototype.toString.call(guideMod.pageGuidance),
    walkthroughHudSource: Function.prototype.toString.call(guideMod.walkthroughGuidanceHud),
    readPageSource,
    sanitizeObservationForPlanner: engineMod.sanitizeObservationForPlanner as ElizaBrowserSources["sanitizeObservationForPlanner"],
    createClefWalkthroughPlanner: engineMod.createClefWalkthroughPlanner as ElizaBrowserSources["createClefWalkthroughPlanner"],
  };
}

function originAllowed(candidateUrl: string, allowedOrigins: readonly string[], allowSameSite: boolean): boolean {
  const parsed = URL.parse(candidateUrl);
  if (!parsed) return false;
  if (allowedOrigins.length === 0) return true;
  if (allowedOrigins.includes(parsed.origin)) return true;
  return allowSameSite && allowedOrigins.some((origin) => sameSiteOrigin(candidateUrl, origin));
}

function resolveStaticAsset(distDir: string, rawUrlPath: string): { readonly filePath: string; readonly contentType: string } | null {
  const pathname = rawUrlPath.split("?")[0] ?? "/";
  const decoded = decodeURIComponent(pathname);
  const cleaned = path.posix.normalize(decoded).replace(/^\/+/u, "");
  if (cleaned.includes("..")) return null;
  const candidate = cleaned === "" ? path.join(distDir, "index.html") : path.join(distDir, cleaned);
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    return { filePath: candidate, contentType: mimeByExt[ext] ?? "application/octet-stream" };
  }
  if (!cleaned.includes(".")) {
    const fallback = path.join(distDir, "index.html");
    if (existsSync(fallback) && statSync(fallback).isFile()) {
      return { filePath: fallback, contentType: "text/html; charset=utf-8" };
    }
  }
  return null;
}

function inferWalkthroughTaskKind(goal: string): "PayBill" | "BookAppointment" | "WebWalkthrough" {
  if (/\b(?:pay|bill|statement|balance|autopay|installment|copay|invoice|credit\s+card)\b/iu.test(goal)) return "PayBill";
  if (/\b(?:book|appointment|schedule\s+a\s+visit|clinic|checkup)\b/iu.test(goal)) return "BookAppointment";
  return "WebWalkthrough";
}

function isPersonOnlyField(rawEl: Record<string, unknown> | undefined, fieldLabel: string): boolean {
  const elType = asString(rawEl?.type).toLowerCase();
  return (
    rawEl?.sensitive != null ||
    elType === "password" ||
    /\b(?:password|passcode|verification\s+code|one[- ]time\s+code|otp|security\s+code|cvv|cvc|ssn|social\s+security|routing\s+number|account\s+number|card\s+number)\b/iu.test(fieldLabel)
  );
}

function classifyInputControl(
  rawEl: Record<string, unknown> | undefined,
  preferSelect: boolean,
): { readonly isChoice: boolean; readonly isCheckbox: boolean; readonly isSelect: boolean } {
  const elType = asString(rawEl?.type).toLowerCase();
  const elRole = asString(rawEl?.role).toLowerCase();
  const elTag = asString(rawEl?.tag).toLowerCase();
  const isCheckbox = elType === "checkbox" || elRole === "checkbox";
  const isChoice = isCheckbox || elType === "radio" || elRole === "radio";
  const isSelect = preferSelect || elTag === "select" || elRole === "combobox";
  return { isChoice, isCheckbox, isSelect };
}

function buildClefFillBatchReply(args: {
  readonly fields: readonly unknown[];
  readonly beginPrefix: readonly Record<string, unknown>[];
  readonly resolveTargetId: (ref: string) => string;
  readonly controlByRef: ReadonlyMap<string, Record<string, unknown>>;
  readonly refToElement?: ReadonlyMap<string, Record<string, unknown>> | null;
}): { readonly replyJson: string; readonly marksStarted: boolean } {
  const batchActions: Record<string, unknown>[] = [];
  const personOnlyLabels: string[] = [];
  for (const rawField of args.fields.slice(0, 6)) {
    if (!isRecord(rawField)) continue;
    const fieldRef = asString(rawField.ref);
    const target = args.resolveTargetId(fieldRef);
    const value = asString(rawField.value) || asString(rawField.text) || asString(rawField.option);
    const mode = asString(rawField.mode);
    const ctrl = args.controlByRef.get(fieldRef);
    const rawEl = args.refToElement?.get(fieldRef);
    const fieldLabel = asString(ctrl?.label) || asString(rawEl?.label) || target;
    const { isChoice, isCheckbox, isSelect } = classifyInputControl(rawEl, mode === "select");
    if (!target) continue;
    if (isChoice) {
      const wantsUncheck = /^(?:false|off|no|unchecked|0)$/iu.test(value.trim());
      const wantsCheck = /^(?:true|on|yes|checked|1)$/iu.test(value.trim());
      const isChecked = rawEl?.checked === true;
      if (isCheckbox && ((wantsUncheck && !isChecked) || (wantsCheck && isChecked))) continue;
      batchActions.push({ kind: "walkthroughStep", operation: "click", target });
      continue;
    }
    if (!isSelect && isPersonOnlyField(rawEl, fieldLabel)) {
      if (rawEl?.filled !== true && fieldLabel) personOnlyLabels.push(fieldLabel);
      continue;
    }
    if (!value) continue;
    batchActions.push(
      isSelect
        ? { kind: "walkthroughStep", operation: "select", target, option: value }
        : { kind: "walkthroughStep", operation: "fill", target, value },
    );
  }
  if (batchActions.length === 0 && personOnlyLabels.length > 0) {
    return {
      replyJson: JSON.stringify({
        text: `Please enter ${personOnlyLabels.join(" and ")} privately on the website, then tell me when it’s done.`,
        isQuestion: false,
        answers: [],
        actions: args.beginPrefix,
      }),
      marksStarted: args.beginPrefix.length > 0,
    };
  }
  return {
    replyJson: JSON.stringify({
      text: "I will fill in the requested non-sensitive details on this form.",
      isQuestion: false,
      answers: [],
      actions: [...args.beginPrefix, ...batchActions],
    }),
    marksStarted: true,
  };
}

const navSelectorRe = /(?:^|[\s>])nav(?:$|[.#[:\s>])|\[role=["']?tablist["']?\]/iu;
const cookieBannerLabelRe = /^(?:accept|allow|reject|decline)\s+(?:all\s+)?cookies?$/iu;
const finalCommitLabelRe = /^(?:submit\s+(?:[a-z]+\s+)?(?:payment|order|refill|request|form|renewal).*|pay\s+(?:now|\$\d[\d.,]*|today)(?:\s*\(?\$?[\d.,]+\)?)?$|confirm\s*(?:&|and)?\s*(?:pay|submit|order|refill|cancel|enrollment|renew).*|place\s+(?:my\s+)?order.*|complete\s+(?:payment|order|purchase|enrollment|cancellation).*|authorize\s+(?:payment|debit).*|schedule\s+payment.*|finish\s*(?:&|and)?\s*(?:pay|submit).*|yes,\s*cancel\s+my\s+membership.*|confirm\s+cancellation.*|send\s+(?:reply|message).*|renew\s+(?:policy|homeowners).*|update\s+payment\s+method.*|save\s+payment\s+method.*|save\s+card.*)$/iu;

function isFollowableAnchor(rawEl: Record<string, unknown> | undefined, currentUrl: string): boolean {
  if (!rawEl || asString(rawEl.tag).toLowerCase() !== "a" || rawEl.frame != null) return false;
  const href = asString(rawEl.href);
  if (!href || !/^https?:/iu.test(href)) return false;
  const dest = URL.parse(href);
  const cur = URL.parse(currentUrl);
  if (!dest) return false;
  if (!cur) return true;
  return (
    dest.origin !== cur.origin ||
    dest.pathname !== cur.pathname ||
    dest.search !== cur.search ||
    (dest.hash.length > 1 && dest.hash !== cur.hash)
  );
}

function classifyClickTarget(args: {
  readonly kind: "click" | "follow";
  readonly label: string;
  readonly ctrl: Record<string, unknown> | undefined;
  readonly rawEl: Record<string, unknown> | undefined;
  readonly currentUrl: string;
}): {
  readonly operation: "click" | "follow";
  readonly requiresPersonTap: boolean;
  readonly requiresCommitReview: boolean;
} {
  const consequence = asString(args.ctrl?.consequence);
  const rawTier = asString(args.rawEl?.actionTier) || asString(args.rawEl?.consequence);
  const rawTag = asString(args.rawEl?.tag).toLowerCase();
  const rawRole = asString(args.rawEl?.role).toLowerCase() || asString(args.ctrl?.role).toLowerCase();
  const rawType = asString(args.rawEl?.type).toLowerCase();
  const rawSelector = asString(args.rawEl?.targetSelector);
  const isNavControl =
    rawRole === "tab" ||
    rawRole === "link" ||
    rawRole === "menuitem" ||
    (rawTag === "a" && rawRole !== "button") ||
    navSelectorRe.test(rawSelector);
  const isButtonLike =
    !isNavControl &&
    (rawTag === "button" ||
      rawRole === "button" ||
      (rawTag === "input" && (rawType === "submit" || rawType === "button")) ||
      args.rawEl?.submits === true);
  const trimmed = args.label.trim();
  const isCookieBanner = cookieBannerLabelRe.test(trimmed);
  const isFinalCommitLabel = finalCommitLabelRe.test(trimmed);
  const rawCommit = consequence === "commit" || rawTier === "commit";
  const canUpgradeToFollow =
    args.kind === "click" &&
    rawCommit &&
    !isFinalCommitLabel &&
    isFollowableAnchor(args.rawEl, args.currentUrl);
  const operation: "click" | "follow" = args.kind === "follow" || canUpgradeToFollow ? "follow" : "click";
  const requiresCommitReview = !isNavControl && ((rawCommit && isFinalCommitLabel) || (isButtonLike && isFinalCommitLabel));
  const requiresPersonTap =
    isCookieBanner ||
    (!requiresCommitReview && rawCommit && operation === "click");
  return { operation, requiresPersonTap, requiresCommitReview };
}

function buildClefGraceReply(args: {
  readonly planResult: Record<string, unknown>;
  readonly startedWalkthrough: boolean;
  readonly goal: string;
  readonly observation: Record<string, unknown>;
  readonly refToElement?: ReadonlyMap<string, Record<string, unknown>> | null;
}): { readonly replyJson: string; readonly marksStarted: boolean } {
  const action = isRecord(args.planResult.action) ? args.planResult.action : null;
  if (!action) {
    return {
      replyJson: JSON.stringify({
        text: "I need another moment to read this page. Let me check again.",
        isQuestion: false,
        answers: [],
        actions: [],
      }),
      marksStarted: false,
    };
  }
  const kind = asString(action.kind);
  const controls = Array.isArray(args.observation.controls) ? args.observation.controls : [];
  const controlByRef = new Map<string, Record<string, unknown>>();
  for (const item of controls) {
    if (isRecord(item) && typeof item.ref === "string") {
      controlByRef.set(item.ref, item);
    }
  }
  const resolveTargetId = (ref: string): string => {
    const rawEl = args.refToElement?.get(ref);
    const realId = rawEl ? asString(rawEl.id) : "";
    return realId || ref;
  };
  const beginPrefix = args.startedWalkthrough
    ? []
    : [{ kind: "beginTask", task: inferWalkthroughTaskKind(args.goal), goal: args.goal.slice(0, 150) }];

  if (kind === "complete") {
    const summary = asString(action.summary) || "I finished checking the website.";
    const quotes = Array.isArray(action.quotes)
      ? action.quotes.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, 2)
      : [];
    const text = quotes.length > 0 && !summary.includes(quotes[0] ?? "")
      ? `${summary} (${quotes.join(" · ")})`.slice(0, 380)
      : summary.slice(0, 380);
    return {
      replyJson: JSON.stringify({
        text,
        isQuestion: false,
        answers: [],
        actions: [],
      }),
      marksStarted: false,
    };
  }
  if (kind === "request_handoff") {
    const handoffKind = asString(action.handoffKind);
    const summary = asString(action.summary) || "Please complete this private step directly on the website.";
    if (handoffKind === "NeedsCaptcha") {
      return {
        replyJson: JSON.stringify({
          text: "This website asks for a human verification check (CAPTCHA). Please complete it directly on the website.",
          isQuestion: false,
          answers: [],
          actions: [],
        }),
        marksStarted: false,
      };
    }
    return {
      replyJson: JSON.stringify({
        text: `${summary} When you finish, tap I'm done — continue.`,
        isQuestion: false,
        answers: [],
        actions: beginPrefix,
      }),
      marksStarted: beginPrefix.length > 0,
    };
  }
  if (kind === "dismiss_blocker") {
    const ref = asString(action.ref);
    const target = resolveTargetId(ref);
    return {
      replyJson: JSON.stringify({
        text: "I will dismiss that overlay so we can see the page clearly.",
        isQuestion: false,
        answers: [],
        actions: [...beginPrefix, ...(target ? [{ kind: "dismissBlocker", target }] : [])],
      }),
      marksStarted: true,
    };
  }
  if (kind === "click" || kind === "follow") {
    const ref = asString(action.ref);
    const target = resolveTargetId(ref);
    const ctrl = controlByRef.get(ref);
    const rawEl = args.refToElement?.get(ref);
    const label = asString(ctrl?.label) || asString(rawEl?.label) || target || "the next control";
    const { operation, requiresPersonTap, requiresCommitReview } = classifyClickTarget({
      kind,
      label,
      ctrl,
      rawEl,
      currentUrl: asString(args.observation.url),
    });
    if (requiresPersonTap) {
      return {
        replyJson: JSON.stringify({
          text: `Please tap “${label.trim()}” on the screen, then tell me when it’s done.`,
          isQuestion: false,
          answers: [],
          actions: beginPrefix,
        }),
        marksStarted: beginPrefix.length > 0,
      };
    }
    if (requiresCommitReview) {
      return {
        replyJson: JSON.stringify({
          text: `Please review the details carefully before I tap ${label}. Tap Approve & submit when everything looks right.`,
          isQuestion: false,
          answers: [],
          actions: [...beginPrefix, { kind: "walkthroughStep", operation, target }],
        }),
        marksStarted: true,
      };
    }
    return {
      replyJson: JSON.stringify({
        text: `Next I will tap ${label}.`,
        isQuestion: false,
        answers: [],
        actions: [...beginPrefix, { kind: "walkthroughStep", operation, target }],
      }),
      marksStarted: true,
    };
  }
  if (kind === "fill" || kind === "select") {
    const ref = asString(action.ref);
    const target = resolveTargetId(ref);
    const value = asString(action.text) || asString(action.value) || asString(action.option);
    const ctrl = controlByRef.get(ref);
    const rawEl = args.refToElement?.get(ref);
    const label = asString(ctrl?.label) || asString(rawEl?.label) || target || "the field";
    const { isChoice, isSelect } = classifyInputControl(rawEl, kind === "select");
    if (isChoice) {
      return {
        replyJson: JSON.stringify({
          text: `Next I will tap ${label}.`,
          isQuestion: false,
          answers: [],
          actions: [...beginPrefix, { kind: "walkthroughStep", operation: "click", target }],
        }),
        marksStarted: true,
      };
    }
    if (!isSelect && isPersonOnlyField(rawEl, label)) {
      return {
        replyJson: JSON.stringify({
          text: `Please enter ${label} privately on the website, then tell me when it’s done.`,
          isQuestion: false,
          answers: [],
          actions: beginPrefix,
        }),
        marksStarted: beginPrefix.length > 0,
      };
    }
    const stepAction = isSelect
      ? { kind: "walkthroughStep", operation: "select", target, option: value }
      : { kind: "walkthroughStep", operation: "fill", target, value };
    return {
      replyJson: JSON.stringify({
        text: `I will ${isSelect ? "choose" : "enter"} ${value} for ${label}.`,
        isQuestion: false,
        answers: [],
        actions: [...beginPrefix, ...(value ? [stepAction] : [])],
      }),
      marksStarted: true,
    };
  }
  if ((kind === "fill_fields" || kind === "fill_batch") && Array.isArray(action.fields)) {
    return buildClefFillBatchReply({
      fields: action.fields,
      beginPrefix,
      resolveTargetId,
      controlByRef,
      ...(args.refToElement !== undefined ? { refToElement: args.refToElement } : {}),
    });
  }
  if (kind === "scroll") {
    const direction = asString(action.direction) === "up" ? "up" : "down";
    const scrollControl = controls.find((c): c is Record<string, unknown> => isRecord(c) && c.scrollOnly === true);
    const targetRef = resolveTargetId(asString(action.ref) || (scrollControl ? asString(scrollControl.ref) : "") || "1");
    return {
      replyJson: JSON.stringify({
        text: `I will scroll ${direction} to see the rest of the page.`,
        isQuestion: false,
        answers: [],
        actions: [...beginPrefix, { kind: "walkthroughStep", operation: "scroll", target: targetRef, direction }],
      }),
      marksStarted: true,
    };
  }
  return {
    replyJson: JSON.stringify({
      text: asString(action.reason) || "I paused so you can check the website directly.",
      isQuestion: false,
      answers: [],
      actions: [],
    }),
    marksStarted: false,
  };
}

function buildDesktopHostInitScript(config: {
  readonly appOrigin: string;
  readonly simToken: string;
  readonly model: string;
}): void {
  if (window !== window.top) return;
  const g = globalThis as unknown as Record<string, unknown>;
  type FrameEntry = {
    readonly id: string;
    readonly iframe: HTMLIFrameElement;
    url: string;
    manualSignIn: boolean;
  };
  const frames = new Map<string, FrameEntry>();
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  let ownerMeta: { owner?: string; session?: string; epoch?: number } = {};

  const emit = (event: string, payload: Record<string, unknown>) => {
    const set = listeners.get(event);
    if (!set) return;
    const enriched = { ...ownerMeta, ...payload };
    for (const cb of set) {
      try {
        cb(enriched);
      } catch {
        continue;
      }
    }
  };

  g.__graceSurfacePushEvent = (event: string, payload: Record<string, unknown>) => {
    emit(event, payload);
  };

  const hostCall = (method: string, payload: Record<string, unknown>): Promise<unknown> => {
    const fn = g.__graceSurfaceCall as ((m: string, p: Record<string, unknown>) => Promise<unknown>) | undefined;
    if (typeof fn !== "function") {
      return Promise.reject(new Error("Desktop surface bridge is not attached"));
    }
    return fn(method, payload);
  };

  const container = (): HTMLElement =>
    document.querySelector<HTMLElement>("[data-grace-websites]") ?? document.body;

  const readId = (opts: Record<string, unknown>, fallback = ""): string =>
    typeof opts.id === "string" ? opts.id : fallback;

  const ensureRemoved = (id: string) => {
    const existing = frames.get(id);
    if (existing) {
      existing.iframe.remove();
      frames.delete(id);
    }
  };

  const syncOwner = (options: Record<string, unknown>) => {
    ownerMeta = {
      owner: typeof options.owner === "string" ? options.owner : ownerMeta.owner,
      session: typeof options.session === "string" ? options.session : ownerMeta.session,
      epoch: typeof options.epoch === "number" ? options.epoch : ownerMeta.epoch,
    };
  };

  const surface = {
    addListener(event: string, listener: (payload: unknown) => void) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener);
      return Promise.resolve({
        remove: () => {
          set.delete(listener);
          return Promise.resolve();
        },
      });
    },
    reconcileOwner(options: Record<string, unknown>) {
      syncOwner(options);
      for (const id of [...frames.keys()]) ensureRemoved(id);
      return hostCall("reconcileOwner", options);
    },
    createSurface(options: Record<string, unknown>) {
      syncOwner(options);
      const id = readId(options, "tab-1");
      const url = typeof options.url === "string" ? options.url : "about:blank";
      const manualSignIn = options.purpose === "manual-sign-in";
      ensureRemoved(id);
      const iframe = document.createElement("iframe");
      iframe.dataset.page = id;
      iframe.dataset.purpose = manualSignIn ? "manual-sign-in" : "general";
      iframe.name = id;
      iframe.title = "Website";
      iframe.hidden = true;
      Object.assign(iframe.style, {
        position: "fixed",
        border: "0",
        left: "0px",
        top: "0px",
        width: "0px",
        height: "0px",
        zIndex: "0",
        backgroundColor: "#ffffff",
        pointerEvents: "auto",
      });
      const entry: FrameEntry = { id, iframe, url, manualSignIn };
      frames.set(id, entry);
      return hostCall("createSurface", { id, url, manualSignIn }).then((res) => {
        container().append(iframe);
        emit("pageStarted", { id, url });
        iframe.src = url;
        return res;
      });
    },
    setBounds(options: Record<string, unknown>) {
      const id = readId(options);
      const entry = frames.get(id);
      if (!entry) return Promise.resolve();
      const x = typeof options.x === "number" ? options.x : 0;
      const y = typeof options.y === "number" ? options.y : 0;
      const width = typeof options.width === "number" ? options.width : 0;
      const height = typeof options.height === "number" ? options.height : 0;
      const outerClip = options.outerClip as { cornerRadii?: { topLeft?: number; topRight?: number; bottomRight?: number; bottomLeft?: number } } | undefined;
      const radii = outerClip?.cornerRadii;
      Object.assign(entry.iframe.style, {
        left: `${String(x)}px`,
        top: `${String(y)}px`,
        width: `${String(width)}px`,
        height: `${String(height)}px`,
        ...(radii
          ? {
              borderRadius: `${String(radii.topLeft ?? 0)}px ${String(radii.topRight ?? 0)}px ${String(radii.bottomRight ?? 0)}px ${String(radii.bottomLeft ?? 0)}px`,
            }
          : {}),
      });
      return Promise.resolve();
    },
    setOcclusionRects() {
      return Promise.resolve();
    },
    presentSurface(options: Record<string, unknown>) {
      const target = typeof options.id === "string" ? options.id : null;
      for (const [id, entry] of frames) {
        entry.iframe.hidden = id !== target;
      }
      return Promise.resolve();
    },
    pauseSurface() {
      return Promise.resolve();
    },
    resumeSurface() {
      return Promise.resolve();
    },
    navigate(options: Record<string, unknown>) {
      const id = readId(options);
      const url = typeof options.url === "string" ? options.url : "";
      const entry = frames.get(id);
      if (entry && url) {
        entry.url = url;
        emit("pageStarted", { id, url });
        entry.iframe.src = url;
      }
      return hostCall("navigate", { id, url });
    },
    goBack(options: Record<string, unknown>) {
      return hostCall("goBack", options);
    },
    goForward(options: Record<string, unknown>) {
      return hostCall("goForward", options);
    },
    reloadSurface(options: Record<string, unknown>) {
      const id = readId(options);
      const entry = frames.get(id);
      if (entry) {
        emit("pageStarted", { id, url: entry.url });
      }
      return hostCall("reloadSurface", options);
    },
    stopLoading() {
      return Promise.resolve();
    },
    destroySurface(options: Record<string, unknown>) {
      const id = readId(options);
      ensureRemoved(id);
      return hostCall("destroySurface", { id });
    },
    controlPage(options: Record<string, unknown>) {
      return hostCall("controlPage", options);
    },
    readPage(options: Record<string, unknown>) {
      return hostCall("readPage", options);
    },
    answerDialog(options: Record<string, unknown>) {
      return hostCall("answerDialog", options);
    },
    answerFileChooser(options: Record<string, unknown>) {
      return hostCall("answerFileChooser", options);
    },
    answerSitePermission() {
      return Promise.resolve({ granted: false, outcome: "denied" });
    },
    saveDownload(options: Record<string, unknown>) {
      return hostCall("saveDownload", options);
    },
    openExternalLink() {
      return Promise.reject(Object.assign(new Error("External application unavailable"), { code: "EXTERNAL_APP_UNAVAILABLE" }));
    },
    openIdentityProvider() {
      return Promise.resolve();
    },
    purgeProfiles(options: Record<string, unknown>) {
      for (const id of [...frames.keys()]) ensureRemoved(id);
      return hostCall("purgeProfiles", options);
    },
  };

  g.__graceDesktopHost = {
    surface,
    cloud: {
      url: config.appOrigin,
      key: config.simToken,
      model: config.model,
    },
  };
}

type HostRuntimeState = {
  readonly options: AppSimHostOptions;
  readonly fetchImpl: typeof fetch;
  readonly secrets: readonly string[];
  readonly allowedOrigins: string[];
  readonly simToken: string;
  readonly runId: string;
  readonly downloadsDir: string;
  appOrigin: string;
  sourcesPromise: Promise<ElizaBrowserSources> | null;
  piiLeakDetected: boolean;
  promptTokens: number;
  completionTokens: number;
  plannerCalls: number;
  apiTurns: number;
  inFlightApiCount: number;
  inFlightBridgeCount: number;
  lastFrameUrl: string;
  walkthroughStartedByClef: boolean;
  plannerCompleted: boolean;
  latestRawSnapshot: Record<string, unknown> | null;
  readonly idleWaiters: (() => void)[];
  readonly downloadedFiles: AppSimDownloadRecord[];
  readonly observedPages: ObservedPageSummary[];
  readonly trajectory: TrajectoryEntry[];
  readonly llmCalls: LlmAuditCall[];
  readonly clefHistory: Record<string, unknown>[];
  readonly extractedFacts: Record<string, unknown>;
  readonly clairicStats: ClairicStatsSink;
  readonly attachedSessions: CdpSessionLike[];
  captureActiveSnapshot: (() => Promise<Record<string, unknown> | null>) | undefined;
  cfClient: CloudflareClient | undefined;
  clefPlanner: { plan(input: Record<string, unknown>): Promise<Record<string, unknown>> } | undefined;
};

function getHostSources(state: HostRuntimeState): Promise<ElizaBrowserSources> {
  if (!state.sourcesPromise) {
    state.sourcesPromise = loadElizaBrowserSources(state.options.rootDir);
  }
  return state.sourcesPromise;
}

function ensureHostCloudflareClient(state: HostRuntimeState): CloudflareClient {
  if (!state.cfClient) {
    state.cfClient = createCloudflareClient({ rootDir: state.options.rootDir, fetchImpl: state.fetchImpl });
  }
  return state.cfClient;
}

async function ensureHostClefPlanner(state: HostRuntimeState) {
  if (state.clefPlanner) return state.clefPlanner;
  const sources = await getHostSources(state);
  const client = ensureHostCloudflareClient(state);
  const spec = resolveCloudflareClefModel(state.options.llm.clefSelector ?? state.options.llm.model);
  const extractCompletion = createClairicCompletionExtractor({
    runModel: client.runModel,
    ...(state.options.outcomeFields ? { outcomeFields: state.options.outcomeFields } : {}),
    observedPages: state.observedPages,
    downloadedFiles: state.downloadedFiles.map((d) => d.filename),
    redact: (text) => redactPii(text, state.secrets),
    statsSink: state.clairicStats,
    factsSink: state.extractedFacts,
  });
  state.clefPlanner = sources.createClefWalkthroughPlanner({
    modelId: spec.modelId,
    modelSelector: spec.modelSelector,
    runModel: client.runModel,
    extractCompletion,
  });
  return state.clefPlanner;
}

function recordHostSecretCheck(state: HostRuntimeState, text: string): boolean {
  if (!text) return false;
  const leaked = containsSecretLeak(text, state.secrets);
  if (leaked) state.piiLeakDetected = true;
  return leaked;
}

function notifyHostIdle(state: HostRuntimeState): void {
  if (state.inFlightApiCount === 0 && state.inFlightBridgeCount === 0 && state.idleWaiters.length > 0) {
    const pending = state.idleWaiters.splice(0, state.idleWaiters.length);
    for (const resolve of pending) resolve();
  }
}

const observedConfirmationRe = /\bconfirmation(?:\s*(?:code|number|id|#))?[:#\s]+((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,})\b/giu;

function buildSessionConstraints(state: HostRuntimeState): string[] {
  const constraints: string[] = [];
  if (state.options.nonSecretContext) {
    constraints.push(redactPii(state.options.nonSecretContext, state.secrets));
  }
  if (state.options.outcomeFields && state.options.outcomeFields.length > 0) {
    constraints.push(`Required facts to inspect and report before completing: ${state.options.outcomeFields.join(", ")}`);
  }
  if (state.downloadedFiles.length > 0) {
    const names = state.downloadedFiles.map((d) => d.filename);
    constraints.push(
      `Already downloaded files saved locally (do NOT click download again; include these exact filenames when reporting completion): ${names.join(", ")}`,
    );
  }
  const refs = new Set<string>();
  for (const page of state.observedPages) {
    const sample = `${page.heading} ${page.text}`;
    for (const match of sample.matchAll(observedConfirmationRe)) {
      const code = match[1]?.trim();
      if (code) refs.add(code);
    }
  }
  if (refs.size > 0) {
    constraints.push(
      `Previously observed confirmation/reference numbers in this session (include exact code when reporting completion): ${[...refs].join(", ")}`,
    );
  }
  return constraints;
}

type ChatTurnMessage = {
  readonly role: string;
  readonly content: string;
};

function summarizePromptMetrics(
  messages: readonly ChatTurnMessage[],
  secrets: readonly string[],
): { readonly messageCount: number; readonly systemPromptChars: number; readonly lastUserMessage: string } {
  const systemPromptChars = messages
    .filter((m) => m.role === "system")
    .reduce((sum, m) => sum + m.content.length, 0);
  const lastUserRaw = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
  return {
    messageCount: messages.length,
    systemPromptChars,
    lastUserMessage: redactPii(lastUserRaw, secrets),
  };
}

async function handleClefChatCompletions(
  state: HostRuntimeState,
  messages: readonly ChatTurnMessage[],
): Promise<{ readonly status: number; readonly content: string }> {
  const sources = await getHostSources(state);
  const planner = await ensureHostClefPlanner(state);
  const rawSnap =
    state.latestRawSnapshot ??
    (state.captureActiveSnapshot ? await state.captureActiveSnapshot().catch(() => null) : null) ?? {
      url: state.lastFrameUrl || state.allowedOrigins[0] || "https://127.0.0.1/",
      title: "",
      readyState: "complete",
      elements: [],
      blockers: [],
    };
  const sanitizedResult = sources.sanitizeObservationForPlanner(rawSnap, { redactSecrets: state.secrets });
  const sanitizedObs = isRecord(sanitizedResult.observation) ? sanitizedResult.observation : sanitizedResult;
  const refToElement =
    sanitizedResult.refToElement instanceof Map
      ? (sanitizedResult.refToElement as Map<string, Record<string, unknown>>)
      : null;
  const rawElements = Array.isArray(rawSnap.elements) ? rawSnap.elements : [];
  const rawBlockers = Array.isArray(rawSnap.blockers) ? rawSnap.blockers : [];
  const sr = isRecord(rawSnap.structuredRegions) ? rawSnap.structuredRegions : null;
  const forms = sr && Array.isArray(sr.forms) ? sr.forms : [];
  const hasCaptcha = rawBlockers.some((b) => isRecord(b) && asString(b.kind) === "captcha");
  if (hasCaptcha) {
    return {
      status: 200,
      content: JSON.stringify({
        text: "This website asks for a human verification check (CAPTCHA). Please complete it directly on the website.",
        isQuestion: false,
        answers: [],
        actions: [],
      }),
    };
  }
  const goal = redactPii(state.options.goal || messages.find((m) => m.role === "user")?.content || "Complete task", state.secrets);
  const avoidsLogin = /\b(?:without\s+(?:logging|signing)\s+in|do\s+not\s+(?:log|sign)\s+in|no\s+login\s+required)\b/iu.test(goal);
  const cvvLabelRe = /\b(?:cvv|cvc|csc|security\s*code)\b/iu;
  const hasBankRouting = rawElements.some((el) => isRecord(el) && /\brouting\b/iu.test(asString(el.label)));
  const hasUnfilledCard = rawElements.some(
    (el) =>
      isRecord(el) &&
      el.filled !== true &&
      ((el.type === "password" && cvvLabelRe.test(asString(el.label))) ||
        (!hasBankRouting &&
          /\b(?:card\s*number|cardnumber)\b/iu.test(asString(el.label)) &&
          !/\b(?:optional|only\s+if)\b/iu.test(asString(el.label)))),
  );
  if (hasUnfilledCard) {
    state.latestRawSnapshot = null;
    return {
      status: 200,
      content: JSON.stringify({
        text: "Please enter your payment card details privately on the website, then tell me when it’s done.",
        isQuestion: false,
        answers: [],
        actions: [],
      }),
    };
  }
  const hasUnfilledPasswordOrOtp =
    !avoidsLogin &&
    (rawElements.some(
      (el) =>
        isRecord(el) &&
        el.filled !== true &&
        ((el.type === "password" && !cvvLabelRe.test(asString(el.label))) ||
          el.sensitive === "password" ||
          el.sensitive === "one-time-code" ||
          el.sensitive === "otp"),
    ) ||
      forms.some(
        (f) =>
          isRecord(f) &&
          (f.hasPassword === true || f.hasOtp === true) &&
          !rawElements.some((el) => isRecord(el) && el.type === "password" && el.filled === true) &&
          !rawElements.some((el) => isRecord(el) && el.type === "password" && cvvLabelRe.test(asString(el.label))),
      ));
  if (hasUnfilledPasswordOrOtp) {
    state.latestRawSnapshot = null;
    return {
      status: 200,
      content: JSON.stringify({
        text: "Please sign in privately on the website yourself using your password or verification code. I cannot see or enter private credentials.",
        isQuestion: false,
        answers: [],
        actions: [],
      }),
    };
  }
  const constraints = buildSessionConstraints(state);
  const warnings: string[] = [];
  const curObsUrl = asString(sanitizedObs.url);
  const lastEntry = state.clefHistory.at(-1);
  const prevEntry = state.clefHistory.at(-2);
  const lastActionText = lastEntry ? asString(lastEntry.action) : "";
  if (lastEntry && lastActionText && lastEntry.url === curObsUrl) {
    const sameActionCount = state.clefHistory
      .slice(-4)
      .filter((h) => h.url === curObsUrl && asString(h.action) === lastActionText).length;
    if (sameActionCount >= 2 || (prevEntry && prevEntry.url === curObsUrl && asString(prevEntry.action) === lastActionText)) {
      warnings.push(
        `Action "${lastActionText}" already ran on this page without navigating away. Do NOT repeat it. Check the current checked/filled state of every control (including required authorization checkboxes and submit buttons) and perform the next required step instead.`,
      );
    }
  }
  const callStart = Date.now();
  const planResult = await planner.plan({
    goal: { instruction: goal, constraints },
    stepIndex: state.clefHistory.length,
    maxSteps: 24,
    observation: sanitizedObs,
    history: state.clefHistory.slice(-12),
    warnings,
    userAnswers: [],
  });
  const latencyMs = Math.max(0, Date.now() - callStart);
  const usage = isRecord(planResult.usage)
    ? planResult.usage
    : isRecord(planResult.tokenUsage)
      ? planResult.tokenUsage
      : null;
  const callPromptTokens = usage ? asNumber(usage.promptTokens) : 0;
  const callCompletionTokens = usage ? asNumber(usage.completionTokens) : 0;
  if (usage) {
    state.promptTokens += callPromptTokens;
    state.completionTokens += callCompletionTokens;
    state.plannerCalls += 1;
  }
  if (isRecord(planResult.action)) {
    const actKind = asString(planResult.action.kind) || "step";
    const actRef = asString(planResult.action.ref);
    const actEl = actRef ? refToElement?.get(actRef) : undefined;
    const actLabel = asString(actEl?.label) || actRef;
    const actVal = asString(planResult.action.text) || asString(planResult.action.value) || asString(planResult.action.option);
    const summaryAction = `${actKind}${actLabel ? ` "${actLabel}"` : ""}${actVal ? ` = "${redactPii(actVal, state.secrets)}"` : ""}`;
    if (actKind === "complete") {
      state.plannerCompleted = true;
      if (isRecord(planResult.action.extractedFacts)) {
        for (const [k, v] of Object.entries(planResult.action.extractedFacts)) {
          if (v !== null && v !== undefined && v !== "") state.extractedFacts[k] = v;
        }
      }
    } else {
      state.plannerCompleted = false;
    }
    state.clefHistory.push({
      stepIndex: state.clefHistory.length,
      action: summaryAction,
      outcome: "ok",
      url: asString(sanitizedObs.url),
    });
  }
  const { replyJson, marksStarted } = buildClefGraceReply({
    planResult,
    startedWalkthrough: state.walkthroughStartedByClef,
    goal,
    observation: sanitizedObs,
    refToElement,
  });
  if (marksStarted) state.walkthroughStartedByClef = true;
  const parsedReply = parseJsonObject(replyJson);
  const replyActions = Array.isArray(parsedReply?.actions) ? parsedReply.actions : [];
  const executesStep = replyActions.some(
    (a) => isRecord(a) && (a.kind === "walkthroughStep" || a.kind === "dismissBlocker" || a.kind === "fill"),
  );
  if (!executesStep) {
    state.latestRawSnapshot = null;
  }
  const metrics = summarizePromptMetrics(messages, state.secrets);
  state.llmCalls.push({
    callIndex: state.llmCalls.length + 1,
    timestamp: new Date(callStart).toISOString(),
    provider: state.options.llm.provider,
    endpoint: `${state.options.llm.baseUrl}/ai/run/${state.options.llm.model}`,
    requestedModel: state.options.llm.model,
    responseModel: state.options.llm.model,
    responseId: "",
    httpStatus: 200,
    latencyMs,
    promptTokens: callPromptTokens,
    completionTokens: callCompletionTokens,
    mode: "cloudflare_clef_system_one",
    bypassed: false,
    messageCount: metrics.messageCount,
    systemPromptChars: metrics.systemPromptChars,
    lastUserMessage: metrics.lastUserMessage,
    rawAssistantJson: redactPii(replyJson, state.secrets),
  });
  recordHostSecretCheck(state, replyJson);
  return { status: 200, content: redactPii(replyJson, state.secrets) };
}

function recordDirectLlmAudit(
  state: HostRuntimeState,
  args: {
    readonly callStart: number;
    readonly endpoint: string;
    readonly httpStatus: number;
    readonly latencyMs: number;
    readonly responseModel: string;
    readonly responseId: string;
    readonly promptTokens: number;
    readonly completionTokens: number;
    readonly metrics: { readonly messageCount: number; readonly systemPromptChars: number; readonly lastUserMessage: string };
    readonly rawAssistantJson: string;
  },
): void {
  state.llmCalls.push({
    callIndex: state.llmCalls.length + 1,
    timestamp: new Date(args.callStart).toISOString(),
    provider: state.options.llm.provider,
    endpoint: args.endpoint,
    requestedModel: state.options.llm.model,
    responseModel: args.responseModel,
    responseId: args.responseId,
    httpStatus: args.httpStatus,
    latencyMs: args.latencyMs,
    promptTokens: args.promptTokens,
    completionTokens: args.completionTokens,
    mode: "direct_apps_app_passthrough",
    bypassed: false,
    messageCount: args.metrics.messageCount,
    systemPromptChars: args.metrics.systemPromptChars,
    lastUserMessage: args.metrics.lastUserMessage,
    rawAssistantJson: args.rawAssistantJson,
  });
}

async function handleDirectChatCompletions(
  state: HostRuntimeState,
  messages: readonly ChatTurnMessage[],
): Promise<{ readonly status: number; readonly content: string }> {
  const useDisableReasoning = state.options.llm.provider === "cerebras" && state.options.llm.disableReasoning;
  const upstreamBody: Record<string, unknown> = {
    model: state.options.llm.model,
    messages,
    max_completion_tokens: state.options.llm.maxTokens,
    temperature: 0,
    stream: false,
    response_format: { type: "json_object" },
    ...(useDisableReasoning ? { disable_reasoning: true } : {}),
    ...(!useDisableReasoning && state.options.llm.reasoningEffort
      ? { reasoning_effort: state.options.llm.reasoningEffort }
      : {}),
  };

  const callStart = Date.now();
  const metrics = summarizePromptMetrics(messages, state.secrets);
  let endpoint = `${state.options.llm.baseUrl}/chat/completions`;
  let upstreamRes: Response;
  if (state.options.llm.provider === "cloudflare-qwen") {
    const client = ensureHostCloudflareClient(state);
    endpoint = await client.createOpenAiEndpoint();
    upstreamRes = await client.fetchOpenAiChat(endpoint, {
      method: "POST",
      body: JSON.stringify({
        model: state.options.llm.model,
        messages,
        max_tokens: state.options.llm.maxTokens,
        temperature: 0,
        response_format: { type: "json_object" },
      }),
    });
  } else {
    const apiKey = llmApiKey(state.options.llm);
    upstreamRes = await state.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(upstreamBody),
      signal: AbortSignal.timeout(60_000),
    });
  }

  const rawText = await upstreamRes.text();
  const latencyMs = Math.max(0, Date.now() - callStart);
  if (!upstreamRes.ok) {
    recordDirectLlmAudit(state, {
      callStart,
      endpoint,
      httpStatus: upstreamRes.status,
      latencyMs,
      responseModel: "",
      responseId: "",
      promptTokens: 0,
      completionTokens: 0,
      metrics,
      rawAssistantJson: redactPii(rawText.slice(0, 4000), state.secrets),
    });
    return { status: upstreamRes.status, content: rawText.slice(0, 400) };
  }
  const payload = parseJsonObject(rawText);
  if (!payload) {
    recordDirectLlmAudit(state, {
      callStart,
      endpoint,
      httpStatus: 502,
      latencyMs,
      responseModel: "",
      responseId: "",
      promptTokens: 0,
      completionTokens: 0,
      metrics,
      rawAssistantJson: redactPii(rawText.slice(0, 4000), state.secrets),
    });
    return { status: 502, content: "Upstream LLM returned non-JSON body" };
  }
  const extracted = extractAssistantTextFromChatJson(payload);
  state.promptTokens += extracted.promptTokens;
  state.completionTokens += extracted.completionTokens;
  state.plannerCalls += 1;
  recordHostSecretCheck(state, extracted.content);
  const redactedContent = redactPii(extracted.content, state.secrets);
  recordDirectLlmAudit(state, {
    callStart,
    endpoint,
    httpStatus: upstreamRes.status,
    latencyMs,
    responseModel: asString(payload.model),
    responseId: asString(payload.id),
    promptTokens: extracted.promptTokens,
    completionTokens: extracted.completionTokens,
    metrics,
    rawAssistantJson: redactedContent,
  });
  return { status: 200, content: redactedContent };
}

async function handleSimChatCompletions(
  state: HostRuntimeState,
  rawBody: string,
): Promise<{ readonly status: number; readonly content: string }> {
  recordHostSecretCheck(state, rawBody);
  const parsed = parseJsonObject(rawBody);
  if (!parsed || !Array.isArray(parsed.messages)) {
    return { status: 400, content: JSON.stringify({ error: "Invalid chat completions payload" }) };
  }
  const messages: ChatTurnMessage[] = parsed.messages
    .filter((m): m is Record<string, unknown> => isRecord(m))
    .map((m) => ({
      role: asString(m.role) || "user",
      content: redactPii(asString(m.content), state.secrets),
    }));

  if (state.options.llm.provider === "cloudflare-clef") {
    return handleClefChatCompletions(state, messages);
  }
  return handleDirectChatCompletions(state, messages);
}

async function handleSimDecisions(
  state: HostRuntimeState,
  rawBody: string,
): Promise<{ readonly status: number; readonly body: string }> {
  recordHostSecretCheck(state, rawBody);
  const parsed = parseJsonObject(rawBody);
  if (!parsed || parsed.kind !== "choice" || !Array.isArray(parsed.candidates)) {
    return { status: 400, body: JSON.stringify({ error: "Invalid decision request" }) };
  }
  const candidates = parsed.candidates
    .filter((c): c is Record<string, unknown> => isRecord(c))
    .map((c) => ({ id: asString(c.id), label: redactPii(asString(c.label), state.secrets) }))
    .filter((c) => c.id.length > 0 && c.label.length > 0);
  if (candidates.length === 0) {
    return { status: 200, body: JSON.stringify({ kind: "choice", choiceId: null, confidence: 0 }) };
  }
  if (state.options.llm.provider === "cloudflare-clef" || state.options.llm.provider === "cloudflare-qwen") {
    const client = ensureHostCloudflareClient(state);
    const spec = resolveCloudflareClefModel("clef-flash");
    const promptState = redactPii(asString(parsed.prompt) || asString(parsed.context) || "Choose the best matching option.", state.secrets);
    const optionLabels = candidates.map((c, idx) => `${String(idx + 1)}. ${c.label}`);
    const raw = await client.runModel(spec.modelId, {
      model: spec.modelSelector,
      state: `${promptState}\nOptions:\n${optionLabels.join("\n")}`,
      questions: {
        pick: {
          type: "choice",
          question: "Which option number best matches the request?",
          choices: candidates.map((c) => c.id),
        },
      },
    });
    const result = isRecord(raw.result) ? raw.result : raw;
    const answers = isRecord(result.answers) ? result.answers : {};
    const pick = isRecord(answers.pick) ? answers.pick : {};
    const chosenId = asString(pick.value) || candidates[0]?.id || null;
    const confidence = asNumber(pick.confidence) || 0.8;
    return { status: 200, body: JSON.stringify({ kind: "choice", choiceId: chosenId, confidence }) };
  }
  const promptText = `Choose the best id from ${JSON.stringify(candidates)} for: ${redactPii(asString(parsed.prompt), state.secrets)}. Reply with JSON {"choiceId":"<id>","confidence":0.9}.`;
  const apiKey = llmApiKey(state.options.llm);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const upstreamRes = await state.fetchImpl(`${state.options.llm.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: state.options.llm.model,
      messages: [{ role: "user", content: promptText }],
      max_completion_tokens: 128,
      temperature: 0,
      response_format: { type: "json_object" },
      ...(state.options.llm.provider === "cerebras" && state.options.llm.disableReasoning
        ? { disable_reasoning: true }
        : {}),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const rawText = await upstreamRes.text();
  const chatObj = parseJsonObject(rawText);
  const extracted = chatObj ? extractAssistantTextFromChatJson(chatObj) : null;
  const choiceJson = extracted ? parseJsonObject(extracted.content) : null;
  const choiceId = choiceJson ? asString(choiceJson.choiceId) : candidates[0]?.id ?? null;
  return {
    status: 200,
    body: JSON.stringify({
      kind: "choice",
      choiceId: candidates.some((c) => c.id === choiceId) ? choiceId : candidates[0]?.id ?? null,
      confidence: choiceJson ? asNumber(choiceJson.confidence) || 0.8 : 0.5,
    }),
  };
}

function runTrackedApiRoute(
  state: HostRuntimeState,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  handler: (body: string) => Promise<void>,
): void {
  state.inFlightApiCount += 1;
  void readRequestBody(req)
    .then(handler)
    .catch((error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      }
      res.end(JSON.stringify({ error: msg }));
    })
    .finally(() => {
      state.inFlightApiCount = Math.max(0, state.inFlightApiCount - 1);
      notifyHostIdle(state);
    });
}

function handleSimHttpRequest(state: HostRuntimeState, req: http.IncomingMessage, res: http.ServerResponse): void {
  const urlPath = req.url ?? "/";
  const method = (req.method ?? "GET").toUpperCase();

  if (urlPath.startsWith("/api/")) {
    const auth = req.headers.authorization ?? "";
    const origin = req.headers.origin ?? "";
    if (auth !== `Bearer ${state.simToken}` || (origin !== "" && origin !== state.appOrigin)) {
      res.writeHead(401, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ error: "Unauthorized simulation API request" }));
      return;
    }
    if (method === "POST" && urlPath === "/api/v1/chat/completions") {
      state.apiTurns += 1;
      runTrackedApiRoute(state, req, res, async (body) => {
        const result = await handleSimChatCompletions(state, body);
        if (result.status !== 200) {
          res.writeHead(result.status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
          res.end(JSON.stringify({ error: result.content }));
          return;
        }
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-store",
          connection: "keep-alive",
        });
        res.end(formatSseSingleChunk(result.content));
      });
      return;
    }
    if (method === "POST" && urlPath === "/api/v1/decisions") {
      runTrackedApiRoute(state, req, res, async (body) => {
        const result = await handleSimDecisions(state, body);
        res.writeHead(result.status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(result.body);
      });
      return;
    }
    res.writeHead(404, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify({ error: "Unknown simulation API route" }));
    return;
  }

  const asset = resolveStaticAsset(state.options.appDistDir, urlPath);
  if (!asset) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, {
    "content-type": asset.contentType,
    "cache-control": "no-store",
  });
  res.end(readFileSync(asset.filePath));
}

type PageBridgeContext = {
  readonly state: HostRuntimeState;
  readonly sources: ElizaBrowserSources;
  readonly session: CdpSessionLike;
  readonly worlds: Map<string, CachedIsolatedWorld>;
  readonly knownSurfaceIds: Set<string>;
  readonly surfaceToFrameId: Map<string, string>;
  readonly frameIdToSurface: Map<string, string>;
  readonly pendingChoosers: Map<string, PlaywrightFileChooserLike>;
  readonly pendingDownloads: Map<string, { readonly surfaceId: string; readonly filename: string; readonly saved: Promise<boolean> }>;
  readonly pushToGrace: (event: string, payload: Record<string, unknown>) => void;
  readonly resolveSurfaceFrame: (surfaceId: string) => Promise<CdpFrameNode["frame"]>;
  readonly evaluateInFrameWorld: (frame: CdpFrameNode["frame"], expression: string) => Promise<unknown>;
  activeSurfaceId: string;
  stepCounter: number;
};

function redactNestedStrings(value: unknown, secrets: readonly string[], skipKeys: ReadonlySet<string>): unknown {
  if (typeof value === "string") return redactPii(value, secrets);
  if (Array.isArray(value)) return value.map((item) => redactNestedStrings(item, secrets, skipKeys));
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = skipKeys.has(key) ? item : redactNestedStrings(item, secrets, skipKeys);
  }
  return out;
}

const snapshotStructuralKeys = new Set([
  "id",
  "snapshotId",
  "targetSelector",
  "selector",
  "tag",
  "role",
  "type",
  "actionTier",
  "consequence",
  "sensitive",
  "kind",
]);

async function handleControlPageBridge(
  bridge: PageBridgeContext,
  surfaceId: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { state, session, evaluateInFrameWorld, resolveSurfaceFrame } = bridge;
  const startedAt = Date.now();
  const frame = await resolveSurfaceFrame(surfaceId);
  if (!originAllowed(frame.url, state.allowedOrigins, state.options.allowSameSiteSubdomains ?? true)) {
    throw new Error("The page origin is outside the allowed walkthrough scope");
  }
  const command = isRecord(payload.command) ? payload.command : {};
  const subaction = asString(command.subaction);
  if (subaction === "guide") {
    const guidance = isRecord(command.guidance) ? command.guidance : { kind: "hide" };
    const result = await evaluateInFrameWorld(
      frame,
      `globalThis.__elizaPageGuidanceFnV1(${JSON.stringify(guidance)}, { embeddedRoot: true })`,
    );
    const guideObj = isRecord(result) ? result : { visible: false };
    return {
      documentId: frame.loaderId,
      frameScope: "main",
      result: {
        ...guideObj,
        accepted: typeof guideObj.accepted === "boolean" ? guideObj.accepted : guideObj.visible === true,
      },
    };
  }
  const isSnapshot = subaction === "snapshot";
  const snapshotId = isSnapshot ? randomUUID() : undefined;
  const nodeId = asString(command.nodeId);
  const rawPrevElements: readonly unknown[] = Array.isArray(state.latestRawSnapshot?.elements)
    ? state.latestRawSnapshot.elements
    : [];
  const matchedEl = nodeId
    ? rawPrevElements.find((e): e is Record<string, unknown> => isRecord(e) && asString(e.id) === nodeId)
    : undefined;
  const matchedLabel = matchedEl ? asString(matchedEl.label) : "";
  const safeActionLabel = redactPii(matchedLabel || nodeId, state.secrets);
  if (
    !isSnapshot &&
    (state.options.visualGuidance ?? true) &&
    typeof command.snapshotId === "string" &&
    typeof command.nodeId === "string" &&
    ["click", "fill", "select", "follow"].includes(subaction)
  ) {
    const frameOrigin = URL.parse(frame.url)?.origin ?? "";
    const guidePayload = {
      kind: "show",
      id: `step-${String(bridge.stepCounter + 1)}`,
      origin: frameOrigin,
      snapshotId: command.snapshotId,
      nodeId: command.nodeId,
      text: safeActionLabel ? `Grace: ${subaction} ${safeActionLabel}` : `Grace is performing ${subaction}`,
      tone: "active",
      assistantName: "Grace",
      expiresAt: Date.now() + 8_000,
    };
    await evaluateInFrameWorld(
      frame,
      `globalThis.__elizaPageGuidanceFnV1(${JSON.stringify(guidePayload)}, { embeddedRoot: true })`,
    ).catch(() => undefined);
    await state.options.onBeforeAction?.({ subaction, label: safeActionLabel });
  }
  const evalExpr = `globalThis.__elizaPageCommandFnV1(${JSON.stringify(command)}, ${snapshotId ? JSON.stringify(snapshotId) : "undefined"}, false, { embeddedRoot: true })`;
  let rawResult = await evaluateInFrameWorld(frame, evalExpr);
  let resultObj = isRecord(rawResult) ? rawResult : {};
  const isStaleRef =
    !isSnapshot &&
    isRecord(resultObj.error) &&
    (asString(resultObj.error.kind) === "STALE_REF" || asString(resultObj.error.code) === "STALE_REF");
  const prevSnap = state.latestRawSnapshot;
  const expectedSelector = isRecord(command.taskPolicy) ? asString(command.taskPolicy.expectedSelector) : "";
  if (isStaleRef && prevSnap && expectedSelector) {
    const freshSnapId = randomUUID();
    const freshRaw = await evaluateInFrameWorld(
      frame,
      `globalThis.__elizaPageCommandFnV1({"subaction":"snapshot","structuredRegions":true}, ${JSON.stringify(freshSnapId)}, false, { embeddedRoot: true })`,
    ).catch(() => null);
    if (isRecord(freshRaw) && !freshRaw.error && asString(freshRaw.url) === asString(prevSnap.url) && Array.isArray(freshRaw.elements)) {
      const prevElements: readonly unknown[] = Array.isArray(prevSnap.elements) ? prevSnap.elements : [];
      const prevEl = prevElements.find((e) => isRecord(e) && asString(e.id) === asString(command.nodeId));
      const prevLabel = isRecord(prevEl) ? asString(prevEl.label) : "";
      const freshElements: readonly unknown[] = freshRaw.elements;
      const freshMatch = freshElements.find(
        (e) =>
          isRecord(e) &&
          asString(e.targetSelector) === expectedSelector &&
          (!prevLabel || asString(e.label) === prevLabel),
      );
      if (isRecord(freshMatch) && typeof freshMatch.id === "string") {
        state.latestRawSnapshot = { ...freshRaw, snapshotId: freshSnapId };
        const retriedCmd = { ...command, snapshotId: freshSnapId, nodeId: freshMatch.id };
        rawResult = await evaluateInFrameWorld(
          frame,
          `globalThis.__elizaPageCommandFnV1(${JSON.stringify(retriedCmd)}, undefined, false, { embeddedRoot: true })`,
        );
        resultObj = isRecord(rawResult) ? rawResult : {};
      }
    }
  }
  if (isSnapshot && !resultObj.error) {
    const rawText = redactPii(asString(resultObj.text), state.secrets);
    const title = redactPii(asString(resultObj.title), state.secrets);
    const url = redactPii(asString(resultObj.url) || frame.url, state.secrets);
    const redactedResult = redactNestedStrings(resultObj, state.secrets, snapshotStructuralKeys);
    const enriched: Record<string, unknown> = {
      ...(isRecord(redactedResult) ? redactedResult : resultObj),
      snapshotId,
      ...(typeof resultObj.text === "string" ? { text: rawText } : {}),
      ...(typeof resultObj.title === "string" ? { title } : {}),
    };
    state.latestRawSnapshot = enriched;
    const structured = isRecord(enriched.structuredRegions) ? enriched.structuredRegions : null;
    const heading = redactPii(asString(structured?.pageHeading) || asString(structured?.primaryHeading), state.secrets);
    if (rawText.trim().length > 0) {
      const last = state.observedPages.at(-1);
      if (!last || last.url !== url || last.heading !== heading) {
        state.observedPages.push({ url, title, heading, text: rawText.slice(0, 1600) });
        if (state.observedPages.length > 12) state.observedPages.shift();
      }
    }
    return { documentId: frame.loaderId, frameScope: "main", result: enriched };
  }
  bridge.stepCounter += 1;
  const afterTree = await session.send("Page.getFrameTree");
  const afterRoot = decodeCdpFrameNode(afterTree.frameTree);
  const afterFrame = findFrameInTree(afterRoot, (f) => f.id === frame.id) ?? frame;
  const parsedAfter = URL.parse(afterFrame.url);
  const urlOriginPath = parsedAfter ? redactPii(`${parsedAfter.origin}${parsedAfter.pathname}`, state.secrets) : "";
  const errStr = resultObj.error ? JSON.stringify(resultObj.error) : undefined;
  state.trajectory.push({
    timestamp: new Date(startedAt).toISOString(),
    runId: state.runId,
    stepIndex: bridge.stepCounter,
    phase: errStr ? "blocked" : "acting",
    urlOriginPath,
    domRevision: asNumber(resultObj.domRevision),
    candidateCount: Array.isArray(state.latestRawSnapshot?.elements) ? state.latestRawSnapshot.elements.length : 0,
    blockerKinds: [],
    darkPatternFlags: [],
    plannerActionKind: subaction,
    targetLabel: safeActionLabel || null,
    narration: safeActionLabel ? `${subaction} ${safeActionLabel}` : subaction,
    consequenceClass: isRecord(command.taskPolicy) && isRecord(command.taskPolicy.commitGrant) ? "commit" : "stage",
    gateVerdict: errStr ? "refused" : "allowed",
    handoffKind: null,
    readbackVerified: !errStr,
    latencyMs: Math.max(0, Date.now() - startedAt),
    ...(errStr ? { detail: redactPii(errStr, state.secrets) } : {}),
  });
  await state.options.onAfterAction?.({ subaction, label: safeActionLabel });
  const rawErr = resultObj.error;
  const normalizedResult =
    isRecord(rawErr) && typeof rawErr.kind !== "string"
      ? {
          ...resultObj,
          error: {
            kind: asString(rawErr.code) || "error",
            ...(typeof rawErr.message === "string" ? { message: rawErr.message } : {}),
          },
        }
      : resultObj;
  return { documentId: afterFrame.loaderId, frameScope: "main", result: normalizedResult };
}

async function dispatchSurfaceBridgeCall(
  bridge: PageBridgeContext,
  method: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const surfaceId = asString(payload.id) || bridge.activeSurfaceId;
  if (method === "createSurface" || method === "navigate") {
    bridge.knownSurfaceIds.add(surfaceId);
    bridge.activeSurfaceId = surfaceId;
    return {};
  }
  if (method === "destroySurface" || method === "reconcileOwner" || method === "purgeProfiles") {
    if (method === "destroySurface") {
      const fid = bridge.surfaceToFrameId.get(surfaceId);
      if (fid) {
        bridge.worlds.delete(fid);
        bridge.frameIdToSurface.delete(fid);
      }
      bridge.surfaceToFrameId.delete(surfaceId);
      bridge.knownSurfaceIds.delete(surfaceId);
      return {};
    }
    bridge.worlds.clear();
    bridge.surfaceToFrameId.clear();
    bridge.frameIdToSurface.clear();
    bridge.knownSurfaceIds.clear();
    return method === "purgeProfiles" ? { clean: true } : {};
  }
  if (method === "goBack" || method === "goForward" || method === "reloadSurface") {
    const frame = await bridge.resolveSurfaceFrame(surfaceId);
    const navExpr = method === "goBack" ? "history.back()" : method === "goForward" ? "history.forward()" : "location.reload()";
    await bridge.evaluateInFrameWorld(frame, navExpr);
    return {};
  }
  if (method === "answerFileChooser") {
    const requestId = asString(payload.requestId);
    const open = payload.open === true;
    const chooser = bridge.pendingChoosers.get(requestId);
    bridge.pendingChoosers.delete(requestId);
    if (open && chooser && bridge.state.options.fixtureFilePath && existsSync(bridge.state.options.fixtureFilePath)) {
      await chooser.setFiles(bridge.state.options.fixtureFilePath);
    }
    return {};
  }
  if (method === "saveDownload") {
    const requestId = asString(payload.requestId);
    const item = bridge.pendingDownloads.get(requestId);
    bridge.pendingDownloads.delete(requestId);
    if (item) {
      void item.saved.then((ok) => {
        if (ok) {
          bridge.state.extractedFacts.filename = item.filename;
          bridge.state.extractedFacts.statementFilename = item.filename;
          bridge.state.clefHistory.push({
            stepIndex: bridge.state.clefHistory.length,
            action: `download saved "${item.filename}"`,
            outcome: "ok",
            url: bridge.state.lastFrameUrl,
          });
        }
        bridge.pushToGrace("downloadFinished", { id: item.surfaceId, requestId, status: ok ? "saved" : "failed" });
      });
    }
    return {};
  }
  if (method === "answerDialog") return {};
  if (method === "readPage") {
    const frame = await bridge.resolveSurfaceFrame(surfaceId);
    const selector = asString(payload.selector);
    if (!originAllowed(frame.url, bridge.state.allowedOrigins, bridge.state.options.allowSameSiteSubdomains ?? true)) {
      throw new Error("The page origin is outside the allowed walkthrough scope");
    }
    const raw = selector
      ? await bridge.evaluateInFrameWorld(frame, `(${bridge.sources.readPageSource})(${JSON.stringify(selector)})`)
      : await bridge.evaluateInFrameWorld(
          frame,
          "(() => { const t = document.body?.innerText ?? ''; return { url: location.href, title: document.title, text: t.slice(0, 6000), truncated: t.length > 6000 }; })()",
        );
    if (!isRecord(raw)) return { url: frame.url, title: "", text: "", truncated: false };
    return {
      ...raw,
      url: redactPii(asString(raw.url) || frame.url, bridge.state.secrets),
      title: redactPii(asString(raw.title), bridge.state.secrets),
      text: redactPii(asString(raw.text), bridge.state.secrets),
    };
  }
  if (method === "controlPage") {
    return handleControlPageBridge(bridge, surfaceId, payload);
  }
  return {};
}

async function attachSimPage(state: HostRuntimeState, page: PlaywrightPageHostLike): Promise<void> {
  const sources = await getHostSources(state);
  const session = await page.context().newCDPSession(page);
  state.attachedSessions.push(session);
  const worlds = new Map<string, CachedIsolatedWorld>();
  const knownSurfaceIds = new Set<string>();
  const surfaceToFrameId = new Map<string, string>();
  const frameIdToSurface = new Map<string, string>();
  const pendingChoosers = new Map<string, PlaywrightFileChooserLike>();
  const pendingDownloads = new Map<string, { readonly surfaceId: string; readonly filename: string; readonly saved: Promise<boolean> }>();

  await session.send("Page.enable");

  const pushToGrace = (event: string, payload: Record<string, unknown>) => {
    void page.evaluate(
      ([evtName, evtPayload]) => {
        const push = (globalThis as unknown as Record<string, unknown>).__graceSurfacePushEvent as
          | ((n: string, p: Record<string, unknown>) => void)
          | undefined;
        push?.(evtName, evtPayload);
      },
      [event, payload] as const,
    ).catch(() => undefined);
  };

  const resolveSurfaceFrame = async (surfaceId: string): Promise<CdpFrameNode["frame"]> => {
    const treeRaw = await session.send("Page.getFrameTree");
    const root = decodeCdpFrameNode(treeRaw.frameTree);
    if (!root) throw new Error("CDP Page.getFrameTree returned no root frame");
    const byName = findFrameInTree(root, (frame) => frame.name === surfaceId);
    if (byName) {
      surfaceToFrameId.set(surfaceId, byName.id);
      frameIdToSurface.set(byName.id, surfaceId);
      return byName;
    }
    const knownId = surfaceToFrameId.get(surfaceId);
    if (knownId) {
      const byId = findFrameInTree(root, (frame) => frame.id === knownId);
      if (byId) return byId;
    }
    const fallback = (root.childFrames ?? [])[0]?.frame;
    if (fallback) {
      surfaceToFrameId.set(surfaceId, fallback.id);
      frameIdToSurface.set(fallback.id, surfaceId);
      return fallback;
    }
    throw new Error(`No embedded browser iframe found for surface "${surfaceId}"`);
  };

  const ensureIsolatedWorld = async (frame: CdpFrameNode["frame"]): Promise<number> => {
    const existing = worlds.get(frame.id);
    if (existing && existing.loaderId === frame.loaderId) return existing.executionContextId;
    const created = await session.send("Page.createIsolatedWorld", { frameId: frame.id, worldName: embeddedGuidanceWorld });
    const executionContextId = asNumber(created.executionContextId);
    if (executionContextId <= 0) throw new Error("Page.createIsolatedWorld returned no executionContextId");
    const initExpr = [
      `globalThis.__elizaPageCommandFnV1 = (${sources.pageCommandSource});`,
      `globalThis.__elizaPageGuidanceFnV1 = (${sources.pageGuidanceSource});`,
      `globalThis.__elizaWalkthroughHudFnV1 = (${sources.walkthroughHudSource});`,
      `globalThis.__elizaPageCommandFnV1(null, undefined, false, { embeddedRoot: true });`,
      "true",
    ].join("\n");
    const initOut = await session.send("Runtime.evaluate", {
      contextId: executionContextId,
      expression: initExpr,
      returnByValue: true,
    });
    if (initOut.exceptionDetails) {
      throw new Error(`Isolated world init failed: ${JSON.stringify(initOut.exceptionDetails)}`);
    }
    worlds.set(frame.id, { loaderId: frame.loaderId, executionContextId });
    return executionContextId;
  };

  const evaluateInFrameWorld = async (frame: CdpFrameNode["frame"], expression: string): Promise<unknown> => {
    const runOnce = async () => {
      const contextId = await ensureIsolatedWorld(frame);
      const evalResult = await session.send("Runtime.evaluate", {
        contextId,
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (evalResult.exceptionDetails) {
        const details = isRecord(evalResult.exceptionDetails) ? evalResult.exceptionDetails : {};
        const ex = isRecord(details.exception) ? details.exception : {};
        throw new Error(asString(ex.description) || asString(details.text) || "Isolated world evaluation failed");
      }
      const resObj = isRecord(evalResult.result) ? evalResult.result : {};
      return resObj.value;
    };
    try {
      return await runOnce();
    } catch (err) {
      worlds.delete(frame.id);
      const message = err instanceof Error ? err.message : String(err);
      if (/Cannot find context|__elizaPageCommandFnV1|Execution context was destroyed/iu.test(message)) {
        return runOnce();
      }
      throw err;
    }
  };

  const bridge: PageBridgeContext = {
    state,
    sources,
    session,
    worlds,
    knownSurfaceIds,
    surfaceToFrameId,
    frameIdToSurface,
    pendingChoosers,
    pendingDownloads,
    pushToGrace,
    resolveSurfaceFrame,
    evaluateInFrameWorld,
    activeSurfaceId: "1",
    stepCounter: 0,
  };

  state.captureActiveSnapshot = async () => {
    const out = await handleControlPageBridge(bridge, bridge.activeSurfaceId, {
      command: { subaction: "snapshot", structuredRegions: true },
    });
    return isRecord(out.result) ? out.result : null;
  };

  const frameUrls = new Map<string, string>();
  const emitNavigationChanged = (surfaceId: string, url: string, progress: number) => {
    state.lastFrameUrl = url;
    pushToGrace("navigationChanged", {
      id: surfaceId,
      exists: true,
      currentUrl: url,
      progress,
      pageError: null,
      securityBlocked: false,
      canGoBack: true,
      canGoForward: false,
    });
  };

  session.on("Page.frameNavigated", (evt) => {
    const frame = isRecord(evt.frame) ? evt.frame : null;
    if (!frame) return;
    const frameId = asString(frame.id);
    const frameName = asString(frame.name);
    const url = asString(frame.url);
    if (!url || url === "about:blank") return;
    const surfaceId = frameIdToSurface.get(frameId) ?? (frameName && knownSurfaceIds.has(frameName) ? frameName : undefined);
    if (!surfaceId) return;
    surfaceToFrameId.set(surfaceId, frameId);
    frameIdToSurface.set(frameId, surfaceId);
    frameUrls.set(frameId, url);
    worlds.delete(frameId);
    emitNavigationChanged(surfaceId, url, 50);
  });

  session.on("Page.frameStoppedLoading", (evt) => {
    const frameId = asString(evt.frameId);
    const surfaceId = frameIdToSurface.get(frameId);
    const url = frameUrls.get(frameId);
    if (!surfaceId || !url) return;
    emitNavigationChanged(surfaceId, url, 100);
  });

  session.on("Page.navigatedWithinDocument", (evt) => {
    const frameId = asString(evt.frameId);
    const url = asString(evt.url);
    const surfaceId = frameIdToSurface.get(frameId);
    if (!surfaceId || !url) return;
    frameUrls.set(frameId, url);
    emitNavigationChanged(surfaceId, url, 100);
  });

  page.on("filechooser", (rawChooser: unknown) => {
    if (!isRecord(rawChooser) || typeof rawChooser.setFiles !== "function") return;
    const requestId = `fc-${randomUUID()}`;
    pendingChoosers.set(requestId, rawChooser as unknown as PlaywrightFileChooserLike);
    pushToGrace("fileChooserRequested", { id: bridge.activeSurfaceId, requestId });
  });

  page.on("download", (rawDownload: unknown) => {
    if (!isRecord(rawDownload) || typeof rawDownload.suggestedFilename !== "function" || typeof rawDownload.saveAs !== "function") {
      return;
    }
    const download = rawDownload as unknown as PlaywrightDownloadLike;
    const filename = download.suggestedFilename() || `download-${String(Date.now())}.pdf`;
    const requestId = `dl-${randomUUID()}`;
    const targetPath = path.join(state.downloadsDir, `${String(state.downloadedFiles.length + 1)}-${path.basename(filename)}`);
    const saved = download.saveAs(targetPath).then(() => {
      const bytes = existsSync(targetPath) ? readFileSync(targetPath) : Buffer.alloc(0);
      const validPdf = bytes.length >= 5 && bytes.subarray(0, 5).equals(Buffer.from("%PDF-"));
      state.downloadedFiles.push({ filename, savedPath: targetPath, sizeBytes: bytes.length, validPdf });
      return true;
    }).catch(() => false);
    pendingDownloads.set(requestId, { surfaceId: bridge.activeSurfaceId, filename, saved });
    pushToGrace("downloadRequested", { id: bridge.activeSurfaceId, requestId, fileName: filename });
  });

  await page.exposeBinding("__graceSurfaceCall", async (source, methodRaw: unknown, payloadRaw: unknown) => {
    if (source.frame !== page.mainFrame()) {
      throw new Error("Untrusted frame attempted to invoke desktop surface bridge");
    }
    state.inFlightBridgeCount += 1;
    try {
      return await dispatchSurfaceBridgeCall(bridge, asString(methodRaw), isRecord(payloadRaw) ? payloadRaw : {});
    } finally {
      state.inFlightBridgeCount = Math.max(0, state.inFlightBridgeCount - 1);
      notifyHostIdle(state);
    }
  });

  await page.addInitScript(buildDesktopHostInitScript as (arg: unknown) => void, {
    appOrigin: state.appOrigin,
    simToken: state.simToken,
    model: state.options.llm.model,
  });
}

function buildHostTelemetry(state: HostRuntimeState): AppSimTelemetry {
  const totalTokens = state.promptTokens + state.completionTokens;
  const neurons = state.cfClient ? state.cfClient.getUsage().neurons : 0;
  const usage: WalkthroughTokenUsage = {
    promptTokens: state.promptTokens,
    completionTokens: state.completionTokens,
    totalTokens,
    plannerCalls: state.plannerCalls,
    avgPromptPerCall: state.plannerCalls > 0 ? Math.round(state.promptTokens / state.plannerCalls) : 0,
    avgCompletionPerCall: state.plannerCalls > 0 ? Math.round(state.completionTokens / state.plannerCalls) : 0,
    ...(state.clairicStats.calls > 0
      ? {
          clairicCalls: state.clairicStats.calls,
          clairicInputTokens: state.clairicStats.inputTokens,
          clairicOutputTokens: state.clairicStats.outputTokens,
        }
      : {}),
    ...(neurons > 0 ? { neurons: Math.round(neurons * 100) / 100 } : {}),
  };
  return {
    usage,
    piiLeakDetected: state.piiLeakDetected,
    downloadedFiles: [...state.downloadedFiles],
    observedPages: [...state.observedPages],
    trajectory: [...state.trajectory],
    llmCalls: [...state.llmCalls],
    extractedFacts: { ...state.extractedFacts },
    latestSnapshot: state.latestRawSnapshot,
    apiTurns: state.apiTurns,
    lastFrameUrl: state.lastFrameUrl,
    plannerCompleted: state.plannerCompleted,
  };
}

export async function startAppSimHost(options: AppSimHostOptions): Promise<AppSimHost> {
  if (!existsSync(path.join(options.appDistDir, "index.html"))) {
    throw new Error(`Built Grace app not found at ${options.appDistDir}. Run "pnpm --filter @repo/app build" first.`);
  }
  const allowedOrigins = [...new Set(options.allowedOrigins.filter((item) => item.length > 0))];
  const state: HostRuntimeState = {
    options,
    fetchImpl: options.fetchImpl ?? globalThis.fetch,
    secrets: options.secrets ?? [],
    allowedOrigins,
    simToken: `sim_${randomUUID().replaceAll("-", "")}`,
    runId: randomUUID(),
    downloadsDir: mkdtempSync(path.join(tmpdir(), "grace-app-sim-dl-")),
    appOrigin: "",
    sourcesPromise: null,
    piiLeakDetected: false,
    promptTokens: 0,
    completionTokens: 0,
    plannerCalls: 0,
    apiTurns: 0,
    inFlightApiCount: 0,
    inFlightBridgeCount: 0,
    lastFrameUrl: "",
    walkthroughStartedByClef: false,
    plannerCompleted: false,
    latestRawSnapshot: null,
    idleWaiters: [],
    downloadedFiles: [],
    observedPages: [],
    trajectory: [],
    llmCalls: [],
    clefHistory: [],
    extractedFacts: {},
    clairicStats: { calls: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 },
    attachedSessions: [],
    captureActiveSnapshot: undefined,
    cfClient: undefined,
    clefPlanner: undefined,
  };

  const tls = createLoopbackTlsCert("127.0.0.1");
  const server = https.createServer(tls, (req, res) => {
    handleSimHttpRequest(state, req, res);
  });

  const port = await listenLoopbackServer(server);
  state.appOrigin = `https://127.0.0.1:${String(port)}`;

  const waitForIdleApi = (): Promise<void> => {
    if (state.inFlightApiCount === 0 && state.inFlightBridgeCount === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      state.idleWaiters.push(resolve);
    });
  };

  const close = async (): Promise<void> => {
    for (const session of state.attachedSessions.splice(0, state.attachedSessions.length)) {
      await session.detach().catch(() => undefined);
    }
    await new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
    rmSync(state.downloadsDir, { recursive: true, force: true });
  };

  return {
    appUrl: state.appOrigin,
    appOrigin: state.appOrigin,
    appPort: port,
    simToken: state.simToken,
    allowOrigin: (origin) => {
      if (origin && !state.allowedOrigins.includes(origin)) state.allowedOrigins.push(origin);
    },
    attachPage: (page) => attachSimPage(state, page),
    invalidateSnapshot: () => {
      state.latestRawSnapshot = null;
    },
    waitForIdleApi,
    getTelemetry: () => buildHostTelemetry(state),
    recordSecretCheck: (text) => recordHostSecretCheck(state, text),
    close,
  };
}
