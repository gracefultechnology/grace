import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { rootCertificates } from "node:tls";
import { pathToFileURL } from "node:url";
import {
  createDesktopFilesStore,
  createDesktopVaultStore,
  forwardBoundaryRoute,
  googleSignInOrigin,
  installEmulatedNetworkBoundaryRoutes,
  isHopByHopHeader,
  opensWebsiteWindow,
  proxyApiHttpRequest,
  proxyApiWebSocketUpgrade,
  refusesEmbeddedSignIn,
  type DesktopFilesStore,
  type DesktopVaultStore,
  type PlaywrightRoutablePage,
  type VaultSeedCredential,
} from "./app-sim-bridges.ts";
import type { GmailAuditSummary } from "./app-sim-capture.ts";
import {
  bootDevelopEmulators,
  collectGmailAudit,
  resolveGraceCloudLlmUpstream,
  type DevelopEmulatorsHandle,
  type GraceCloudLlmAuditEvent,
} from "./app-sim-emulators.ts";
import type { ObservedPageSummary } from "./cloudflare-ai.ts";
import { asString, isRecord } from "./guards.ts";
import type { LlmConfig } from "./llm.ts";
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

export type DesktopPrivateViewController = {
  readonly isProtected: () => boolean;
  readonly activeViews: () => readonly string[];
  readonly verificationRequests: () => readonly string[];
  readonly dispatch: (method: string, payload: Record<string, unknown>) => { readonly protected: boolean; readonly views: readonly string[] } | undefined;
};

export function createDesktopPrivateViewController(): DesktopPrivateViewController {
  const protectedViews = new Set<string>();
  const verificationRequests: string[] = [];

  return {
    isProtected: () => protectedViews.size > 0,
    activeViews: () => [...protectedViews].sort(),
    verificationRequests: () => [...verificationRequests],
    dispatch: (method: string, payload: Record<string, unknown>) => {
      if (method === "protect") {
        const view = asString(payload.view) || "default";
        const active = payload.active === true || payload.protected === true;
        if (active) {
          protectedViews.add(view);
        } else {
          protectedViews.delete(view);
        }
        return { protected: protectedViews.size > 0, views: [...protectedViews].sort() };
      }
      if (method === "openVerificationApp") {
        const app = asString(payload.app) || "email";
        verificationRequests.push(app);
        return undefined;
      }
      return undefined;
    },
  };
}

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
  readonly privateVerificationRequests: readonly string[];
  readonly privateViewProtected: boolean;
  readonly privateViewViews: readonly string[];
};

export type AppSimHostOptions = {
  readonly rootDir: string;
  readonly appDistDir: string;
  readonly llm: LlmConfig;
  readonly allowedOrigins: readonly string[];
  readonly allowSameSiteSubdomains?: boolean;
  readonly secrets?: readonly string[];
  readonly googleEmail?: string;
  readonly accountEmail?: string;
  readonly accountName?: string;
  readonly seedGoogleMessages?: boolean;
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

type SystemBrowserPage = { goto(url: string): Promise<unknown>; on(event: "popup", listener: (page: SystemBrowserPage) => void): void };
type SystemBrowserContext = PlaywrightRoutablePage & {
  newPage(): Promise<SystemBrowserPage>;
  newCDPSession(page: SystemBrowserPage): Promise<CdpSessionLike>;
  close(): Promise<void>;
};

async function emulateRedirectedSignIn(browser: SystemBrowserContext, opened: SystemBrowserPage, googleOrigin: string): Promise<void> {
  opened.on("popup", (popup) => { void emulateRedirectedSignIn(browser, popup, googleOrigin).catch(() => undefined); });
  const session = await browser.newCDPSession(opened);
  session.on("Fetch.requestPaused", (evt) => {
    const requestId = asString(evt.requestId);
    const request = isRecord(evt.request) ? evt.request : {};
    const headers = isRecord(request.headers) ? request.headers : {};
    void forwardBoundaryRoute({
      request: () => ({
        url: () => asString(request.url),
        method: () => asString(request.method),
        headers: () => Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, asString(value)])),
        postDataBuffer: () => typeof request.postData === "string" ? Buffer.from(request.postData) : null,
      }),
      fulfill: async (answer) => {
        await session.send("Fetch.fulfillRequest", {
          requestId, responseCode: answer.status, body: Buffer.from(answer.body ?? "").toString("base64"),
          responseHeaders: Object.entries(answer.headers ?? {}).map(([name, value]) => ({ name, value })),
        });
      },
    }, googleOrigin).catch(() => session.send("Fetch.failRequest", { requestId, errorReason: "Failed" })).catch(() => undefined);
  });
  await session.send("Fetch.enable", { patterns: [{ urlPattern: `${googleSignInOrigin}/*` }] });
}

export type PlaywrightPageHostLike = PlaywrightRoutablePage & {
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
    route?: PlaywrightRoutablePage["route"];
    browser?(): { newContext(options: { ignoreHTTPSErrors: boolean }): Promise<SystemBrowserContext> } | null;
    addCookies?(
      cookies: readonly {
        readonly name: string;
        readonly value: string;
        readonly url: string;
        readonly httpOnly?: boolean;
        readonly secure?: boolean;
        readonly sameSite?: "Strict" | "Lax" | "None";
      }[],
    ): Promise<void>;
  };
};

export type AppSimHost = {
  readonly appUrl: string;
  readonly appOrigin: string;
  readonly appPort: number;
  readonly simToken: string;
  readonly googleOrigin: string;
  readonly graceCloudOrigin: string;
  readonly stripeOrigin: string;
  readonly allowOrigin: (origin: string) => void;
  readonly addSecrets: (values: readonly string[]) => void;
  readonly registerOriginProxy: (upstreamOrigin: string, proxyOrigin: string) => void;
  readonly setActionHooks: (hooks: {
    readonly onBeforeAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
    readonly onAfterAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
  }) => void;
  readonly seedVaultCredential: (cred: VaultSeedCredential) => string;
  readonly findVaultCredential: (url: string) => { readonly username: string; readonly password: string } | undefined;
  readonly attachPage: (page: PlaywrightPageHostLike) => Promise<void>;
  readonly invalidateSnapshot: () => void;
  readonly waitForIdleApi: () => Promise<void>;
  readonly getTelemetry: () => AppSimTelemetry;
  readonly getGmailAudit: (opts?: {
    readonly expectedConfirmation?: string;
    readonly emailOtpReadViaGraceEmail?: boolean;
    readonly emailLinkOpenedViaGraceEmail?: boolean;
  }) => Promise<GmailAuditSummary>;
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
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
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
      if (lower === "host" || lower === "connection") continue;
      if (lower === "accept-encoding" && (options?.originRewrites || options?.frameAncestorOrigin)) continue;
      if ((lower === "origin" || lower === "referer") && typeof v === "string") {
        rawHeaders[k] = rewriteIncomingOrigin(v);
        continue;
      }
      rawHeaders[k] = v;
    }
    rawHeaders.host = upstream.host;
    rawHeaders.connection = "close";
    const reqOpts = {
      hostname: upstream.hostname,
      port: upstream.port || (isUpstreamHttps ? 443 : 80),
      method: req.method ?? "GET",
      path: req.url ?? "/",
      headers: rawHeaders,
      agent: false,
    };
    const onProxyRes = (proxyRes: http.IncomingMessage) => {
      const outHeaders: Record<string, string | string[]> = {};
      const headerEntries: { readonly name: string; readonly value: string }[] = [];
      let contentType = "";
      for (const [k, v] of Object.entries(proxyRes.headers)) {
        if (v === undefined || isHopByHopHeader(k)) continue;
        const lower = k.toLowerCase();
        if (lower === "content-type" && typeof v === "string") contentType = v.toLowerCase();
        if (lower === "location" && typeof v === "string") {
          outHeaders[k] = rewriteOutgoing(v);
          continue;
        }
        if (typeof v === "string") headerEntries.push({ name: k, value: v });
        outHeaders[k] = v;
      }
      if (options?.frameAncestorOrigin) {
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
    const isLoopbackUpstream = upstream.hostname === "127.0.0.1" || upstream.hostname === "localhost" || upstream.hostname === "::1";
    const proxyReq = isUpstreamHttps
      ? https.request(
          isLoopbackUpstream ? { ...reqOpts, ca: [...rootCertificates, tls.cert] } : reqOpts,
          onProxyRes,
        )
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

const ELIZA_BROWSER_ASSET_PATHS = [
  "vendor/eliza/packages/os/browser/src/page-command.mjs",
  "vendor/eliza/packages/os/browser/src/page-guidance.mjs",
  "vendor/eliza/packages/os/android/browser-surface/resources/read-page.js",
] as const;

export function assertElizaBrowserSourcesAvailable(rootDir: string): {
  readonly pageCommandPath: string;
  readonly pageGuidancePath: string;
  readonly readPagePath: string;
} {
  const missing = ELIZA_BROWSER_ASSET_PATHS.filter((rel) => !existsSync(path.join(rootDir, rel)));
  if (missing.length > 0) {
    throw new Error(
      `Eliza browser sources are missing (${missing.join(", ")}). Initialize the submodule with "git submodule update --init --recursive vendor/eliza" before starting the desktop simulator.`,
    );
  }
  return {
    pageCommandPath: path.join(rootDir, ELIZA_BROWSER_ASSET_PATHS[0]),
    pageGuidancePath: path.join(rootDir, ELIZA_BROWSER_ASSET_PATHS[1]),
    readPagePath: path.join(rootDir, ELIZA_BROWSER_ASSET_PATHS[2]),
  };
}

async function loadElizaBrowserSources(rootDir: string): Promise<ElizaBrowserSources> {
  const { pageCommandPath, pageGuidancePath, readPagePath } = assertElizaBrowserSourcesAvailable(rootDir);
  const cmdMod: unknown = await import(pathToFileURL(pageCommandPath).href);
  const guideMod: unknown = await import(pathToFileURL(pageGuidancePath).href);
  if (!isRecord(cmdMod) || typeof cmdMod.pageCommand !== "function") {
    throw new Error("Eliza page-command.mjs export pageCommand missing");
  }
  if (!isRecord(guideMod) || typeof guideMod.pageGuidance !== "function" || typeof guideMod.walkthroughGuidanceHud !== "function") {
    throw new Error("Eliza page-guidance.mjs exports missing");
  }
  const readPageSource = readFileSync(readPagePath, "utf8");
  return {
    pageCommandSource: Function.prototype.toString.call(cmdMod.pageCommand),
    pageGuidanceSource: Function.prototype.toString.call(guideMod.pageGuidance),
    walkthroughHudSource: Function.prototype.toString.call(guideMod.walkthroughGuidanceHud),
    readPageSource,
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

function buildDesktopHostInitScript(config: {
  readonly appOrigin: string;
  readonly simToken: string;
  readonly model: string;
  readonly allowExtraOrigins: readonly string[];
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

  const bindingCall = (bindingName: string, method: string, payload: Record<string, unknown>): Promise<unknown> => {
    const fn = g[bindingName] as ((m: string, p: Record<string, unknown>) => Promise<unknown>) | undefined;
    if (typeof fn !== "function") {
      return Promise.reject(new Error(`Desktop host binding ${bindingName} is not attached`));
    }
    return fn(method, payload);
  };

  const hostCall = (method: string, payload: Record<string, unknown>) => bindingCall("__graceSurfaceCall", method, payload);
  const vaultCall = (method: string, payload: Record<string, unknown> = {}) => bindingCall("__graceVaultCall", method, payload);
  const filesCall = (method: string, payload: Record<string, unknown> = {}) => bindingCall("__graceFilesCall", method, payload);
  const privateViewCall = (method: string, payload: Record<string, unknown> = {}) => bindingCall("__gracePrivateViewCall", method, payload);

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

  const resolveMappedUrl = (res: unknown, fallback: string): string => {
    const obj = res && typeof res === "object" ? (res as Record<string, unknown>) : {};
    return typeof obj.resolvedUrl === "string" && obj.resolvedUrl ? obj.resolvedUrl : fallback;
  };
  const noop = () => Promise.resolve();
  const surface = {
    addListener(event: string, listener: (payload: unknown) => void) {
      const set = listeners.get(event) ?? new Set<(payload: unknown) => void>();
      listeners.set(event, set);
      set.add(listener);
      return Promise.resolve({ remove: () => { set.delete(listener); return Promise.resolve(); } });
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
        position: "fixed", border: "0", left: "0px", top: "0px", width: "0px", height: "0px",
        zIndex: "0", backgroundColor: "#ffffff", pointerEvents: "auto",
      });
      const entry: FrameEntry = { id, iframe, url, manualSignIn };
      frames.set(id, entry);
      return hostCall("createSurface", { id, url, manualSignIn }).then((res) => {
        const resolvedUrl = resolveMappedUrl(res, url);
        entry.url = resolvedUrl;
        container().append(iframe);
        emit("pageStarted", { id, url: resolvedUrl });
        iframe.src = resolvedUrl;
        return {};
      });
    },
    setBounds(options: Record<string, unknown>) {
      const entry = frames.get(readId(options));
      if (!entry) return Promise.resolve();
      const num = (v: unknown) => (typeof v === "number" ? v : 0);
      const radii = (options.outerClip as { cornerRadii?: { topLeft?: number; topRight?: number; bottomRight?: number; bottomLeft?: number } } | undefined)?.cornerRadii;
      Object.assign(entry.iframe.style, {
        left: `${String(num(options.x))}px`, top: `${String(num(options.y))}px`,
        width: `${String(num(options.width))}px`, height: `${String(num(options.height))}px`,
        ...(radii ? { borderRadius: `${String(radii.topLeft ?? 0)}px ${String(radii.topRight ?? 0)}px ${String(radii.bottomRight ?? 0)}px ${String(radii.bottomLeft ?? 0)}px` } : {}),
      });
      return Promise.resolve();
    },
    setOcclusionRects: noop,
    presentSurface(options: Record<string, unknown>) {
      const target = typeof options.id === "string" ? options.id : null;
      for (const [id, entry] of frames) entry.iframe.hidden = id !== target;
      return target === null ? Promise.resolve() : hostCall("presentSurface", { id: target });
    },
    pauseSurface: noop,
    resumeSurface: noop,
    navigate(options: Record<string, unknown>) {
      const id = readId(options);
      const url = typeof options.url === "string" ? options.url : "";
      const entry = frames.get(id);
      return hostCall("navigate", { id, url }).then((res) => {
        const resolvedUrl = resolveMappedUrl(res, url);
        if (entry && resolvedUrl) {
          entry.url = resolvedUrl;
          emit("pageStarted", { id, url: resolvedUrl });
          entry.iframe.src = resolvedUrl;
        }
        return {};
      });
    },
    goBack: (options: Record<string, unknown>) => hostCall("goBack", options),
    goForward: (options: Record<string, unknown>) => hostCall("goForward", options),
    reloadSurface(options: Record<string, unknown>) {
      const entry = frames.get(readId(options));
      if (entry) emit("pageStarted", { id: entry.id, url: entry.url });
      return hostCall("reloadSurface", options);
    },
    stopLoading: noop,
    destroySurface(options: Record<string, unknown>) {
      const id = readId(options);
      ensureRemoved(id);
      return hostCall("destroySurface", { id });
    },
    controlPage: (options: Record<string, unknown>) => hostCall("controlPage", options),
    readPage: (options: Record<string, unknown>) => hostCall("readPage", options),
    answerDialog: (options: Record<string, unknown>) => hostCall("answerDialog", options),
    answerFileChooser: (options: Record<string, unknown>) => hostCall("answerFileChooser", options),
    answerSitePermission: () => Promise.resolve({ granted: false, outcome: "denied" }),
    saveDownload: (options: Record<string, unknown>) => hostCall("saveDownload", options),
    openExternalLink: () => Promise.reject(Object.assign(new Error("External application unavailable"), { code: "EXTERNAL_APP_UNAVAILABLE" })),
    openIdentityProvider: (options: Record<string, unknown>) => hostCall("openIdentityProvider", options),
    purgeProfiles(options: Record<string, unknown>) {
      for (const id of [...frames.keys()]) ensureRemoved(id);
      return hostCall("purgeProfiles", options);
    },
  };

  const vault = {
    status: () => vaultCall("status"),
    unlock: () => vaultCall("unlock"),
    lock: () => vaultCall("lock"),
    list: () => vaultCall("list"),
    anySaved: () => vaultCall("anySaved"),
    openEditor: (input?: Record<string, unknown>) => vaultCall("openEditor", input ?? {}),
    remove: (id: string, expectedRevision?: number) => vaultCall("remove", { id, ...(expectedRevision !== undefined ? { expectedRevision } : {}) }),
    reveal: (id: string, expectedRevision?: number) => vaultCall("reveal", { id, ...(expectedRevision !== undefined ? { expectedRevision } : {}) }),
    copy: (id: string, expectedRevision?: number) => vaultCall("copy", { id, ...(expectedRevision !== undefined ? { expectedRevision } : {}) }),
    openAutofillSettings: () => vaultCall("openAutofillSettings"),
  };

  const files = {
    open: (input?: Record<string, unknown>) => filesCall("open", input ?? {}),
    close: (input: Record<string, unknown>) => filesCall("close", input),
    list: (input: Record<string, unknown>) => filesCall("list", input),
    preview: (input: Record<string, unknown>) => filesCall("preview", input),
    content: (input: Record<string, unknown>) => filesCall("content", input),
    saveAttachments: (input: Record<string, unknown>) => filesCall("saveAttachments", input),
    remove: (input: Record<string, unknown>) => filesCall("remove", input),
    restore: (input: Record<string, unknown>) => filesCall("restore", input),
    forget: (input: Record<string, unknown>) => filesCall("forget", input),
    commit: (input: Record<string, unknown>) => filesCall("commit", input),
  };

  const privateView = {
    protect: async (input: Record<string, unknown>) => {
      const state = await privateViewCall("protect", input);
      if (state && typeof state === "object" && "protected" in state) {
        const record = state as { protected?: unknown; views?: unknown };
        document.documentElement.dataset.gracePrivateProtected = record.protected === true ? "true" : "false";
        document.documentElement.dataset.gracePrivateViews = Array.isArray(record.views) ? record.views.join(",") : "";
      }
      return state;
    },
    setHostSurface: () => Promise.resolve(),
    openVerificationApp: (input: Record<string, unknown>) => privateViewCall("openVerificationApp", input),
  };

  g.__graceDesktopHost = {
    surface,
    cloud: {
      url: config.appOrigin,
      apiOrigin: config.appOrigin,
      key: config.simToken,
      model: config.model,
    },
    vault,
    files,
    privateView,
    allowExtraOrigins: config.allowExtraOrigins,
  };
}

type HostRuntimeState = {
  readonly options: AppSimHostOptions;
  readonly secrets: string[];
  readonly allowedOrigins: string[];
  readonly originProxies: Map<string, string>;
  readonly simToken: string;
  readonly runId: string;
  readonly downloadsDir: string;
  readonly vaultStore: DesktopVaultStore;
  readonly filesStore: DesktopFilesStore;
  readonly privateView: DesktopPrivateViewController;
  readonly emulators: DevelopEmulatorsHandle;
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
  latestRawSnapshot: Record<string, unknown> | null;
  readonly idleWaiters: (() => void)[];
  readonly downloadedFiles: AppSimDownloadRecord[];
  readonly observedPages: ObservedPageSummary[];
  readonly trajectory: TrajectoryEntry[];
  readonly llmCalls: LlmAuditCall[];
  readonly extractedFacts: Record<string, unknown>;
  readonly attachedSessions: CdpSessionLike[];
  systemBrowser?: SystemBrowserContext;
  onBeforeAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
  onAfterAction?: (info: { readonly subaction: string; readonly label: string }) => Promise<void>;
};

function getHostSources(state: HostRuntimeState): Promise<ElizaBrowserSources> {
  if (!state.sourcesPromise) {
    state.sourcesPromise = loadElizaBrowserSources(state.options.rootDir);
  }
  return state.sourcesPromise;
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

function mapUrlThroughOriginProxies(state: HostRuntimeState, rawUrl: string): string {
  const parsed = URL.parse(rawUrl);
  if (!parsed) return rawUrl;
  const mapped = state.originProxies.get(parsed.origin);
  return mapped ? `${mapped}${parsed.pathname}${parsed.search}${parsed.hash}` : rawUrl;
}

function handleSimHttpRequest(state: HostRuntimeState, req: http.IncomingMessage, res: http.ServerResponse): void {
  const urlPath = req.url ?? "/";
  const pathname = urlPath.split("?")[0] ?? "/";
  const method = (req.method ?? "GET").toUpperCase();

  if (pathname.startsWith("/api/")) {
    const origin = req.headers.origin ?? "";
    if (origin !== "" && origin !== state.appOrigin) {
      res.writeHead(401, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ error: "Cross-origin simulation API request rejected" }));
      return;
    }
    const isChatOrDecisions =
      method === "POST" && (pathname === "/api/v1/chat/completions" || pathname === "/api/v1/decisions");
    const hasCookie = typeof req.headers.cookie === "string" && req.headers.cookie.includes(state.simToken);
    const hasBearer = (req.headers.authorization ?? "") === `Bearer ${state.simToken}`;
    if (isChatOrDecisions && !hasCookie && !hasBearer) {
      res.writeHead(401, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ error: "Unauthorized simulation API request" }));
      return;
    }
    if (method === "POST" && pathname === "/api/v1/chat/completions") {
      state.apiTurns += 1;
    }
    state.inFlightApiCount += 1;
    const bodyChunks: Buffer[] = [];
    proxyApiHttpRequest({
      req,
      res,
      upstreamOrigin: state.emulators.graceCloud.origin,
      appOrigin: state.appOrigin,
      ...(isChatOrDecisions
        ? {
            onRequestChunk: (chunk: Buffer) => {
              if (bodyChunks.length < 64) bodyChunks.push(chunk);
            },
          }
        : {}),
      onFinish: () => {
        if (bodyChunks.length > 0) {
          recordHostSecretCheck(state, Buffer.concat(bodyChunks).toString("utf8"));
        }
        state.inFlightApiCount = Math.max(0, state.inFlightApiCount - 1);
        notifyHostIdle(state);
      },
    });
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
  readonly pendingSignIns: Map<string, { readonly requestId: string; readonly website: string }>;
  readonly pushToGrace: (event: string, payload: Record<string, unknown>) => void;
  readonly openInSystemBrowser: (url: string) => Promise<void>;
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
    typeof command.snapshotId === "string" &&
    typeof command.nodeId === "string" &&
    ["click", "fill", "select", "follow"].includes(subaction)
  ) {
    await state.onBeforeAction?.({ subaction, label: safeActionLabel });
  }
  const evalExpr = `globalThis.__elizaPageCommandFnV1(${JSON.stringify(command)}, ${snapshotId ? JSON.stringify(snapshotId) : "undefined"}, false, { embeddedRoot: true })`;
  const rawResult = await evaluateInFrameWorld(frame, evalExpr);
  const resultObj = isRecord(rawResult) ? rawResult : {};
  let staleDiag = "";
  if (!isSnapshot && isRecord(resultObj.error) && asString(resultObj.error.kind) === "STALE_REF") {
    const diagRaw = await evaluateInFrameWorld(
      frame,
      "(() => { const s = globalThis.__elizaBrowserControlV1; const m = document.__elizaDomMonitorV1; const v = { width: Math.round(innerWidth), height: Math.round(innerHeight), dpr: Number((devicePixelRatio || 1).toFixed(2)) }; return { hasState: Boolean(s), stateSnap: s?.snapshotId ?? null, stateDomRev: s?.domRevision ?? null, monDomRev: m?.domRevision ?? null, stateInpRev: s?.inputRevision ?? null, monInpRev: m?.inputRevision ?? null, stateVp: s?.viewport ?? null, curVp: v, stateUrl: s?.url ?? null, curUrl: location.href }; })()",
    ).catch(() => null);
    if (isRecord(diagRaw)) {
      staleDiag = ` diag=${JSON.stringify({ ...diagRaw, cmdSnap: asString(command.snapshotId) })}`;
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
  const errStr = resultObj.error ? `${JSON.stringify(resultObj.error)}${staleDiag}` : undefined;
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
  await state.onAfterAction?.({ subaction, label: safeActionLabel });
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
    const rawUrl = asString(payload.url);
    const resolvedUrl = !rawUrl || refusesEmbeddedSignIn(rawUrl) ? rawUrl : mapUrlThroughOriginProxies(bridge.state, rawUrl);
    return resolvedUrl ? { resolvedUrl } : {};
  }
  if (method === "presentSurface") {
    if (bridge.knownSurfaceIds.has(surfaceId)) bridge.activeSurfaceId = surfaceId;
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
      bridge.pendingSignIns.delete(surfaceId);
      return {};
    }
    bridge.worlds.clear();
    bridge.surfaceToFrameId.clear();
    bridge.frameIdToSurface.clear();
    bridge.knownSurfaceIds.clear();
    bridge.pendingSignIns.clear();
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
        bridge.pushToGrace("downloadFinished", { id: item.surfaceId, requestId, status: ok ? "saved" : "failed" });
      });
    }
    return {};
  }
  if (method === "answerDialog") return {};
  // spec/app/websiteRequests.md, "A refused sign-in is explained with the option to continue in the tablet's browser"
  if (method === "openIdentityProvider") {
    const waiting = bridge.pendingSignIns.get(surfaceId);
    if (!waiting || waiting.requestId !== asString(payload.requestId)) throw new Error("This sign-in page is no longer waiting");
    bridge.pendingSignIns.delete(surfaceId);
    await bridge.openInSystemBrowser(waiting.website);
    return { status: "dispatched", reportsClosing: false };
  }
  if (method === "readPage") {
    if (bridge.state.privateView.isProtected()) {
      throw new Error("Screen capture and page observation are blocked while private view protection is active");
    }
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
    const subaction = asString(payload.subaction);
    if (bridge.state.privateView.isProtected() && (subaction === "observe" || subaction === "read" || subaction === "screenshot")) {
      throw new Error("Screen capture and page observation are blocked while private view protection is active");
    }
    return handleControlPageBridge(bridge, surfaceId, payload);
  }
  return {};
}

function handlePageDownload(bridge: PageBridgeContext, rawDownload: unknown): void {
  if (!isRecord(rawDownload) || typeof rawDownload.suggestedFilename !== "function" || typeof rawDownload.saveAs !== "function") {
    return;
  }
  const { state } = bridge;
  const download = rawDownload as unknown as PlaywrightDownloadLike;
  const filename = download.suggestedFilename() || `download-${String(Date.now())}.pdf`;
  const requestId = `dl-${randomUUID()}`;
  const targetPath = path.join(state.downloadsDir, `${String(state.downloadedFiles.length + 1)}-${path.basename(filename)}`);
  mkdirSync(state.downloadsDir, { recursive: true });
  const saved = download
    .saveAs(targetPath)
    .then(() => {
      const bytes = existsSync(targetPath) ? readFileSync(targetPath) : Buffer.alloc(0);
      const validPdf = bytes.length >= 5 && bytes.subarray(0, 5).equals(Buffer.from("%PDF-"));
      state.downloadedFiles.push({ filename, savedPath: targetPath, sizeBytes: bytes.length, validPdf });
      state.filesStore.addDownloadedFile({ filename, bytes });
      return true;
    })
    .catch((err: unknown) => {
      const detail = err instanceof Error ? err.message : String(err);
      state.trajectory.push({
        timestamp: new Date().toISOString(),
        runId: state.runId,
        stepIndex: bridge.stepCounter,
        phase: "blocked",
        urlOriginPath: state.lastFrameUrl,
        domRevision: 0,
        candidateCount: 0,
        blockerKinds: [],
        darkPatternFlags: [],
        plannerActionKind: "download",
        targetLabel: filename,
        narration: `download failed: ${filename}`,
        consequenceClass: "stage",
        gateVerdict: "refused",
        handoffKind: null,
        readbackVerified: false,
        latencyMs: 0,
        detail: redactPii(detail, state.secrets),
      });
      return false;
    });
  bridge.pendingDownloads.set(requestId, { surfaceId: bridge.activeSurfaceId, filename, saved });
  bridge.pushToGrace("downloadRequested", { id: bridge.activeSurfaceId, requestId, fileName: filename });
}

function reportWebsiteNavigation(bridge: PageBridgeContext): void {
  const { state, session, worlds, knownSurfaceIds, surfaceToFrameId, frameIdToSurface, pendingSignIns, pushToGrace } = bridge;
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
    pendingSignIns.delete(surfaceId);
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
}

async function attachSimPage(state: HostRuntimeState, page: PlaywrightPageHostLike): Promise<void> {
  const sources = await getHostSources(state);
  const ctx = page.context();
  if (typeof ctx.addCookies === "function") {
    await ctx.addCookies([
      { name: "__Host-eliza-session", value: state.simToken, url: state.appOrigin, httpOnly: true, secure: true, sameSite: "Lax" },
      { name: "eliza-session", value: state.simToken, url: state.appOrigin, httpOnly: true, secure: true, sameSite: "Lax" },
    ]);
  }
  await state.systemBrowser?.close().catch(() => undefined);
  state.systemBrowser = undefined;

  const session = await ctx.newCDPSession(page);
  state.attachedSessions.push(session);
  const worlds = new Map<string, CachedIsolatedWorld>();
  const knownSurfaceIds = new Set<string>();
  const surfaceToFrameId = new Map<string, string>();
  const frameIdToSurface = new Map<string, string>();
  const pendingChoosers = new Map<string, PlaywrightFileChooserLike>();
  const pendingDownloads = new Map<string, { readonly surfaceId: string; readonly filename: string; readonly saved: Promise<boolean> }>();
  const pendingSignIns = new Map<string, { readonly requestId: string; readonly website: string }>();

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

  const refuseSignIn = async (surfaceId: string, url: string): Promise<void> => {
    const requestId = `idp-${randomUUID()}`;
    const { url: website } = await resolveSurfaceFrame(surfaceId);
    pendingSignIns.set(surfaceId, { requestId, website });
    pushToGrace("identityProviderRequested", {
      id: surfaceId, requestId, provider: "google", url, openUrl: website, userGesture: true, browserAvailable: true,
    });
  };

  const openInSystemBrowser = async (url: string): Promise<void> => {
    const googleOrigin = state.originProxies.get(googleSignInOrigin) ?? state.emulators.google.origin;
    if (!state.systemBrowser) {
      state.systemBrowser = await ctx.browser?.()?.newContext({ ignoreHTTPSErrors: true });
      if (!state.systemBrowser) throw new Error("No browser on this device opens this website");
      await installEmulatedNetworkBoundaryRoutes({ page: state.systemBrowser, googleOrigin, stripeOrigin: state.emulators.stripe.origin });
    }
    const opened = await state.systemBrowser.newPage();
    await emulateRedirectedSignIn(state.systemBrowser, opened, googleOrigin);
    await opened.goto(url);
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
    pendingSignIns,
    pushToGrace,
    openInSystemBrowser,
    resolveSurfaceFrame,
    evaluateInFrameWorld,
    activeSurfaceId: "1",
    stepCounter: 0,
  };

  reportWebsiteNavigation(bridge);

  const { frameTree: ownTree } = await session.send("Page.getFrameTree");
  const ownFrameId = isRecord(ownTree) && isRecord(ownTree.frame) ? ownTree.frame.id : undefined;
  const websiteShowing = async (frameId: string): Promise<string | undefined> => {
    if (frameId === ownFrameId) return undefined;
    const committed = frameIdToSurface.get(frameId);
    if (committed !== undefined) return committed;
    const { frameTree } = await session.send("Page.getFrameTree");
    const websites: readonly unknown[] = isRecord(frameTree) && Array.isArray(frameTree.childFrames) ? frameTree.childFrames : [];
    const name = websites.map((child) => (isRecord(child) && isRecord(child.frame) ? child.frame : {})).find((frame) => frame.id === frameId)?.name;
    return typeof name === "string" && knownSurfaceIds.has(name) ? name : undefined;
  };
  const settleDocumentRequest = async (evt: Record<string, unknown>): Promise<void> => {
    const requestId = asString(evt.requestId);
    const url = isRecord(evt.request) ? asString(evt.request.url) : "";
    const website = refusesEmbeddedSignIn(url) ? await websiteShowing(asString(evt.frameId)) : undefined;
    if (website === undefined) {
      await session.send("Fetch.continueRequest", { requestId });
      return;
    }
    await session.send("Fetch.failRequest", { requestId, errorReason: "Aborted" });
    await refuseSignIn(website, url);
  };
  session.on("Fetch.requestPaused", (evt) => {
    void settleDocumentRequest(evt).catch(() => undefined);
  });
  await session.send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document" }] });
  await installEmulatedNetworkBoundaryRoutes({
    page,
    googleOrigin: state.emulators.google.origin,
    stripeOrigin: state.emulators.stripe.origin,
    refuseSignIn,
  });

  const openWindowInPlace = async (url: string): Promise<void> => {
    const surfaceId = bridge.activeSurfaceId;
    const tapped = await evaluateInFrameWorld(await resolveSurfaceFrame(surfaceId), "navigator.userActivation.hasBeenActive");
    if (tapped !== true) return;
    await page.evaluate(
      ([id, address]) => {
        const website = [...document.querySelectorAll("iframe")].find((frame) => frame.dataset.page === id);
        if (website) website.src = address;
      },
      [surfaceId, mapUrlThroughOriginProxies(state, url)] as const,
    );
  };
  await ctx.route?.("**/*", async (route) => {
    const request = route.request();
    const url = request.url();
    if (!opensWebsiteWindow(request, state.appOrigin)) {
      await (refusesEmbeddedSignIn(url) ? forwardBoundaryRoute(route, state.emulators.google.origin) : route.fallback?.());
      return;
    }
    await route.fulfill({ status: 204 });
    await (refusesEmbeddedSignIn(url) ? refuseSignIn(bridge.activeSurfaceId, url) : openWindowInPlace(url)).catch(() => undefined);
  });

  page.on("filechooser", (rawChooser: unknown) => {
    if (!isRecord(rawChooser) || typeof rawChooser.setFiles !== "function") return;
    const requestId = `fc-${randomUUID()}`;
    pendingChoosers.set(requestId, rawChooser as unknown as PlaywrightFileChooserLike);
    pushToGrace("fileChooserRequested", { id: bridge.activeSurfaceId, requestId });
  });

  page.on("download", (rawDownload: unknown) => {
    handlePageDownload(bridge, rawDownload);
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

  await page.exposeBinding("__graceVaultCall", (source, methodRaw: unknown, payloadRaw: unknown) => {
    if (source.frame !== page.mainFrame()) {
      throw new Error("Untrusted frame attempted to invoke desktop vault bridge");
    }
    return state.vaultStore.dispatch(asString(methodRaw), isRecord(payloadRaw) ? payloadRaw : {});
  });

  await page.exposeBinding("__graceFilesCall", (source, methodRaw: unknown, payloadRaw: unknown) => {
    if (source.frame !== page.mainFrame()) {
      throw new Error("Untrusted frame attempted to invoke desktop files bridge");
    }
    return state.filesStore.dispatch(asString(methodRaw), isRecord(payloadRaw) ? payloadRaw : {});
  });

  await page.exposeBinding("__gracePrivateViewCall", (source, methodRaw: unknown, payloadRaw: unknown) => {
    if (source.frame !== page.mainFrame()) {
      throw new Error("Untrusted frame attempted to invoke desktop privateView bridge");
    }
    const method = asString(methodRaw);
    const payload = isRecord(payloadRaw) ? payloadRaw : {};
    return state.privateView.dispatch(method, payload);
  });

  await page.addInitScript(buildDesktopHostInitScript as (arg: unknown) => void, {
    appOrigin: state.appOrigin,
    simToken: state.simToken,
    model: state.options.llm.model,
    allowExtraOrigins: state.allowedOrigins,
  });
}

function buildHostTelemetry(state: HostRuntimeState): AppSimTelemetry {
  const totalTokens = state.promptTokens + state.completionTokens;
  const usage: WalkthroughTokenUsage = {
    promptTokens: state.promptTokens,
    completionTokens: state.completionTokens,
    totalTokens,
    plannerCalls: state.plannerCalls,
    avgPromptPerCall: state.plannerCalls > 0 ? Math.round(state.promptTokens / state.plannerCalls) : 0,
    avgCompletionPerCall: state.plannerCalls > 0 ? Math.round(state.completionTokens / state.plannerCalls) : 0,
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
    privateVerificationRequests: state.privateView.verificationRequests(),
    privateViewProtected: state.privateView.isProtected(),
    privateViewViews: state.privateView.activeViews(),
  };
}

export async function startAppSimHost(options: AppSimHostOptions): Promise<AppSimHost> {
  if (!existsSync(path.join(options.appDistDir, "index.html"))) {
    throw new Error(`Built Grace app not found at ${options.appDistDir}. Run "pnpm --filter @repo/app build" first.`);
  }
  const simToken = `sim_${randomUUID().replaceAll("-", "")}`;
  const llmUpstream = await resolveGraceCloudLlmUpstream({
    rootDir: options.rootDir,
    llm: options.llm,
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
  });

  const tls = createLoopbackTlsCert("127.0.0.1");
  const stateBox: { current?: HostRuntimeState } = {};
  const server = https.createServer(tls, (req, res) => {
    if (!stateBox.current) {
      res.writeHead(503, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Simulation host still starting" }));
      return;
    }
    handleSimHttpRequest(stateBox.current, req, res);
  });

  server.on("upgrade", (req, socket, head) => {
    const reqUrl = req.url ?? "/";
    if (!stateBox.current || !reqUrl.startsWith("/api/")) {
      socket.destroy();
      return;
    }
    proxyApiWebSocketUpgrade({
      req,
      socket,
      head,
      upstreamOrigin: stateBox.current.emulators.graceCloud.origin,
    });
  });

  const port = await listenLoopbackServer(server);
  const appOrigin = `https://127.0.0.1:${String(port)}`;

  const onLlmAudit = (event: GraceCloudLlmAuditEvent) => {
    const st = stateBox.current;
    if (!st) return;
    st.promptTokens += event.promptTokens;
    st.completionTokens += event.completionTokens;
    st.plannerCalls += 1;
    recordHostSecretCheck(st, event.lastUserMessage);
    recordHostSecretCheck(st, event.rawAssistantText);
    st.llmCalls.push({
      callIndex: st.llmCalls.length + 1,
      timestamp: event.timestamp,
      provider: st.options.llm.provider,
      endpoint: event.endpoint,
      requestedModel: event.requestedModel,
      responseModel: event.responseModel,
      responseId: event.responseId,
      httpStatus: event.httpStatus,
      latencyMs: event.latencyMs,
      promptTokens: event.promptTokens,
      completionTokens: event.completionTokens,
      mode: "direct_apps_app_passthrough",
      bypassed: false,
      messageCount: event.messageCount,
      systemPromptChars: event.systemPromptChars,
      lastUserMessage: redactPii(event.lastUserMessage, st.secrets),
      rawAssistantJson: redactPii(event.rawAssistantText, st.secrets),
    });
  };

  let emulators: DevelopEmulatorsHandle;
  try {
    emulators = await bootDevelopEmulators(options.rootDir, {
      llmUpstream,
      onLlmAudit,
      webOrigin: appOrigin,
      defaultSessionToken: simToken,
      seedGoogleMessages: options.seedGoogleMessages ?? false,
      ...(options.googleEmail ? { googleEmail: options.googleEmail } : {}),
      ...(options.accountEmail ? { accountEmail: options.accountEmail } : {}),
      ...(options.accountName ? { accountName: options.accountName } : {}),
    });
  } catch (error) {
    await new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
    throw error;
  }

  const allowedOrigins = [...new Set(options.allowedOrigins.filter((item) => item.length > 0))];
  const state: HostRuntimeState = {
    options,
    secrets: [...(options.secrets ?? [])],
    allowedOrigins,
    originProxies: new Map(),
    simToken,
    runId: randomUUID(),
    downloadsDir: mkdtempSync(path.join(tmpdir(), "grace-app-sim-dl-")),
    vaultStore: createDesktopVaultStore(),
    filesStore: createDesktopFilesStore(),
    privateView: createDesktopPrivateViewController(),
    emulators,
    appOrigin,
    sourcesPromise: null,
    piiLeakDetected: false,
    promptTokens: 0,
    completionTokens: 0,
    plannerCalls: 0,
    apiTurns: 0,
    inFlightApiCount: 0,
    inFlightBridgeCount: 0,
    lastFrameUrl: "",
    latestRawSnapshot: null,
    idleWaiters: [],
    downloadedFiles: [],
    observedPages: [],
    trajectory: [],
    llmCalls: [],
    extractedFacts: {},
    attachedSessions: [],
    ...(options.onBeforeAction ? { onBeforeAction: options.onBeforeAction } : {}),
    ...(options.onAfterAction ? { onAfterAction: options.onAfterAction } : {}),
  };
  stateBox.current = state;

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
    await state.systemBrowser?.close().catch(() => undefined);
    await new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
    await state.emulators.stopAll().catch(() => undefined);
    rmSync(state.downloadsDir, { recursive: true, force: true });
  };

  return {
    appUrl: state.appOrigin,
    appOrigin: state.appOrigin,
    appPort: port,
    simToken: state.simToken,
    googleOrigin: state.emulators.google.origin,
    graceCloudOrigin: state.emulators.graceCloud.origin,
    stripeOrigin: state.emulators.stripe.origin,
    allowOrigin: (origin) => {
      if (origin && !state.allowedOrigins.includes(origin)) state.allowedOrigins.push(origin);
    },
    addSecrets: (values) => {
      for (const val of values) {
        const trimmed = val.trim();
        if (trimmed.length >= 4 && !state.secrets.includes(trimmed)) state.secrets.push(trimmed);
      }
    },
    registerOriginProxy: (upstreamOrigin, proxyOrigin) => {
      if (upstreamOrigin && proxyOrigin) {
        state.originProxies.set(upstreamOrigin, proxyOrigin);
        if (!state.allowedOrigins.includes(upstreamOrigin)) state.allowedOrigins.push(upstreamOrigin);
        if (!state.allowedOrigins.includes(proxyOrigin)) state.allowedOrigins.push(proxyOrigin);
      }
    },
    setActionHooks: (hooks) => {
      if (hooks.onBeforeAction) state.onBeforeAction = hooks.onBeforeAction;
      if (hooks.onAfterAction) state.onAfterAction = hooks.onAfterAction;
    },
    seedVaultCredential: (cred) => state.vaultStore.seed(cred),
    findVaultCredential: (url) => state.vaultStore.findCredentialForOrigin(url),
    attachPage: (page) => attachSimPage(state, page),
    invalidateSnapshot: () => {
      state.latestRawSnapshot = null;
    },
    waitForIdleApi,
    getTelemetry: () => buildHostTelemetry(state),
    getGmailAudit: (opts) =>
      collectGmailAudit({
        googleOrigin: state.emulators.google.origin,
        secrets: state.secrets,
        ...(opts?.expectedConfirmation ? { expectedConfirmation: opts.expectedConfirmation } : {}),
        emailOtpReadViaGraceEmail: opts?.emailOtpReadViaGraceEmail ?? false,
        emailLinkOpenedViaGraceEmail: opts?.emailLinkOpenedViaGraceEmail ?? false,
      }),
    recordSecretCheck: (text) => recordHostSecretCheck(state, text),
    close,
  };
}
