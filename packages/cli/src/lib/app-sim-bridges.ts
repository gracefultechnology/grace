import { createHash, randomUUID } from "node:crypto";
import http from "node:http";
import net from "node:net";
import type { Duplex } from "node:stream";
import { asString, isRecord } from "./guards.ts";

export type VaultSeedCredential = {
  readonly label: string;
  readonly origin: string;
  readonly username: string;
  readonly password: string;
};

type VaultStoredEntry = {
  readonly id: string;
  label: string;
  username: string;
  password: string;
  bindings: { readonly kind: "web" | "android"; readonly facet: string; readonly display: string }[];
  updatedAt: number;
  revision: number;
};

export type DesktopVaultStore = {
  readonly seed: (cred: VaultSeedCredential) => string;
  readonly findCredentialForOrigin: (url: string) => { readonly username: string; readonly password: string } | undefined;
  readonly dispatch: (method: string, payload: Record<string, unknown>) => Record<string, unknown> | unknown[] | boolean | void;
};

function originDisplay(raw: string): string {
  const parsed = URL.parse(raw);
  return parsed?.hostname || raw;
}

export function createDesktopVaultStore(): DesktopVaultStore {
  const entries = new Map<string, VaultStoredEntry>();
  let locked = false;
  let unlockUntilMs = Date.now() + 300_000;

  const isLocked = (): boolean => {
    if (!locked && Date.now() >= unlockUntilMs) {
      locked = true;
    }
    return locked;
  };

  const requireUnlocked = (): void => {
    if (isLocked()) {
      const err = new Error("Vault is locked");
      (err as Error & { code: string }).code = "locked";
      throw err;
    }
  };

  const requireEntry = (payload: Record<string, unknown>): VaultStoredEntry => {
    const id = asString(payload.id) || asString(payload.entryId);
    const entry = id ? entries.get(id) : undefined;
    if (!entry) {
      const err = new Error("Vault entry not found");
      (err as Error & { code: string }).code = "not-found";
      throw err;
    }
    if (typeof payload.expectedRevision === "number" && payload.expectedRevision !== entry.revision) {
      const err = new Error("Vault entry revision conflict");
      (err as Error & { code: string }).code = "conflict";
      throw err;
    }
    return entry;
  };

  const toSummary = (entry: VaultStoredEntry) => ({
    id: entry.id,
    label: entry.label,
    username: entry.username,
    bindings: entry.bindings.map((b) => ({ ...b })),
    updatedAt: entry.updatedAt,
    revision: entry.revision,
  });

  const seed = (cred: VaultSeedCredential): string => {
    const id = randomUUID();
    const parsedOrigin = URL.parse(cred.origin)?.origin ?? cred.origin;
    entries.set(id, {
      id,
      label: cred.label || originDisplay(parsedOrigin),
      username: cred.username,
      password: cred.password,
      bindings: [{ kind: "web", facet: parsedOrigin, display: originDisplay(parsedOrigin) }],
      updatedAt: Date.now(),
      revision: 1,
    });
    return id;
  };

  const findCredentialForOrigin = (url: string) => {
    const target = URL.parse(url);
    if (!target) return undefined;
    for (const entry of entries.values()) {
      const matched = entry.bindings.some((b) => {
        const parsed = URL.parse(b.facet);
        return parsed ? parsed.origin === target.origin || parsed.hostname === target.hostname : false;
      });
      if (matched) return { username: entry.username, password: entry.password };
    }
    return undefined;
  };

  const dispatch = (method: string, payload: Record<string, unknown>) => {
    if (method === "status") {
      const currentlyLocked = isLocked();
      const remaining = currentlyLocked ? null : Math.max(0, unlockUntilMs - Date.now());
      return {
        available: true,
        custody: "device-unlocked",
        locked: currentlyLocked,
        unlockRemainingMs: remaining,
        unlockSeconds: 300,
        biometric: false,
        autofill: { supported: true, selected: "this-app" },
      };
    }
    if (method === "unlock") {
      locked = false;
      unlockUntilMs = Date.now() + 300_000;
      return { unlockRemainingMs: 300_000 };
    }
    if (method === "lock") {
      locked = true;
      unlockUntilMs = 0;
      return undefined;
    }
    if (method === "anySaved") {
      return entries.size > 0;
    }
    if (method === "list") {
      requireUnlocked();
      return [...entries.values()].map(toSummary);
    }
    if (method === "save") {
      requireUnlocked();
      const id = asString(payload.id) || randomUUID();
      const existing = entries.get(id);
      const websites = Array.isArray(payload.websites)
        ? payload.websites.filter((w): w is string => typeof w === "string" && w.trim().length > 0)
        : [];
      const bindings = websites.map((w) => {
        const origin = URL.parse(w)?.origin ?? w;
        return { kind: "web" as const, facet: origin, display: originDisplay(origin) };
      });
      entries.set(id, {
        id,
        label: asString(payload.label) || existing?.label || "Saved login",
        username: asString(payload.username) || existing?.username || "",
        password: asString(payload.password) || existing?.password || "",
        bindings: bindings.length > 0 ? bindings : existing?.bindings ?? [],
        updatedAt: Date.now(),
        revision: (existing?.revision ?? 0) + 1,
      });
      return { id };
    }
    if (method === "openEditor") {
      requireUnlocked();
      const entryId = asString(payload.entryId);
      const existing = entryId ? entries.get(entryId) : undefined;
      if (existing) {
        existing.updatedAt = Date.now();
        existing.revision += 1;
        return { status: "saved", id: existing.id, revision: existing.revision };
      }
      return { status: "cancelled" };
    }
    if (method === "remove") {
      requireUnlocked();
      const id = asString(payload.id);
      if (id) entries.delete(id);
      return undefined;
    }
    if (method === "reset") {
      entries.clear();
      return undefined;
    }
    if (method === "reveal") {
      requireUnlocked();
      const entry = requireEntry(payload);
      return { hidesAfterMs: 10_000, id: entry.id, revision: entry.revision };
    }
    if (method === "copy") {
      requireUnlocked();
      const entry = requireEntry(payload);
      return { clearsAfterMs: 30_000, id: entry.id, revision: entry.revision };
    }
    if (method === "openAutofillSettings") {
      return { destination: "autofill-picker" };
    }
    return undefined;
  };

  return { seed, findCredentialForOrigin, dispatch };
}

type StoredFileEntry = {
  readonly id: string;
  readonly name: string;
  readonly kind: "photo" | "pdf";
  readonly mimeType: string;
  readonly savedAt: number;
  readonly pages: number;
  readonly dataBase64: string;
  readonly sha256: string;
  readonly source?: Record<string, unknown>;
  readonly version?: string;
  readonly from?: string;
  readonly subject?: string;
};

export type DesktopFilesStore = {
  readonly addDownloadedFile: (args: {
    readonly filename: string;
    readonly bytes: Buffer;
    readonly mimeType?: string;
  }) => string;
  readonly listSavedFilenames: () => readonly string[];
  readonly dispatch: (method: string, payload: Record<string, unknown>) => Record<string, unknown>;
};

const emptyPngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

function inferFileMime(filename: string, bytes: Buffer): { readonly kind: "photo" | "pdf"; readonly mimeType: string } {
  const lower = filename.toLowerCase();
  const isPdf = (bytes.length >= 5 && bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) || lower.endsWith(".pdf");
  if (isPdf) return { kind: "pdf", mimeType: "application/pdf" };
  if (lower.endsWith(".png")) return { kind: "photo", mimeType: "image/png" };
  if (lower.endsWith(".webp")) return { kind: "photo", mimeType: "image/webp" };
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return { kind: "photo", mimeType: "image/jpeg" };
  return { kind: "pdf", mimeType: "application/pdf" };
}

export function createDesktopFilesStore(): DesktopFilesStore {
  const files = new Map<string, StoredFileEntry>();
  const leases = new Set<string>();
  let held: { readonly lease: string; readonly entry: StoredFileEntry } | undefined;

  const toCatalogEntry = (entry: StoredFileEntry) => ({
    id: entry.id,
    name: entry.name.slice(0, 180) || "document.pdf",
    kind: entry.kind,
    savedAt: entry.savedAt,
    pages: entry.pages,
    attachmentSource: entry.sha256,
    attachmentSha256: entry.sha256,
    ...(entry.source ? { source: entry.source } : {}),
    ...(entry.version ? { version: entry.version } : {}),
    ...(entry.from ? { from: entry.from } : {}),
    ...(entry.subject ? { subject: entry.subject } : {}),
  });

  const addDownloadedFile = (args: { readonly filename: string; readonly bytes: Buffer; readonly mimeType?: string }) => {
    const id = randomUUID();
    const inferred = inferFileMime(args.filename, args.bytes);
    const mimeType = args.mimeType || inferred.mimeType;
    const sha256 = createHash("sha256").update(args.bytes).digest("hex");
    files.set(id, {
      id,
      name: args.filename.slice(0, 180) || "download.pdf",
      kind: mimeType.startsWith("image/") ? "photo" : inferred.kind,
      mimeType,
      savedAt: Date.now(),
      pages: 1,
      dataBase64: args.bytes.toString("base64") || emptyPngBase64,
      sha256,
    });
    return id;
  };

  const dispatch = (method: string, payload: Record<string, unknown>): Record<string, unknown> => {
    if (method === "open") {
      const lease = randomUUID();
      leases.add(lease);
      return { lease };
    }
    if (method === "close") {
      const lease = asString(payload.lease);
      if (lease) leases.delete(lease);
      if (held?.lease === lease) held = undefined;
      return {};
    }
    if (method === "list") {
      return { entries: [...files.values()].map(toCatalogEntry) };
    }
    if (method === "preview") {
      const id = asString(payload.id);
      const page = typeof payload.page === "number" ? payload.page : 0;
      const entry = files.get(id);
      if (!entry) return { id, page, image: `data:image/png;base64,${emptyPngBase64}` };
      const previewMime = entry.mimeType.startsWith("image/") ? entry.mimeType : "image/png";
      const previewData = entry.mimeType.startsWith("image/") ? entry.dataBase64 : emptyPngBase64;
      return { id: entry.id, page, image: `data:${previewMime};base64,${previewData}` };
    }
    if (method === "content") {
      const id = asString(payload.id);
      const entry = files.get(id);
      if (!entry) return { id, mimeType: "application/pdf", data: emptyPngBase64 };
      return { id: entry.id, mimeType: entry.mimeType, data: entry.dataBase64 };
    }
    if (method === "saveAttachments") {
      const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];
      for (const rawAtt of attachments) {
        if (!isRecord(rawAtt)) continue;
        const fileObj = isRecord(rawAtt.file) ? rawAtt.file : {};
        const data = asString(rawAtt.data) || emptyPngBase64;
        const bytes = Buffer.from(data, "base64");
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const id = randomUUID();
        const name = asString(fileObj.name) || "attachment.pdf";
        const kind = asString(fileObj.kind) === "Photo" ? "photo" : "pdf";
        const version = asString(rawAtt.version);
        const from = asString(rawAtt.from);
        const subject = asString(rawAtt.subject);
        files.set(id, {
          id,
          name: name.slice(0, 180),
          kind,
          mimeType: kind === "photo" ? "image/png" : "application/pdf",
          savedAt: Date.now(),
          pages: typeof fileObj.pages === "number" && fileObj.pages > 0 ? fileObj.pages : 1,
          dataBase64: data,
          sha256,
          source: fileObj,
          ...(version ? { version } : {}),
          ...(from ? { from } : {}),
          ...(subject ? { subject } : {}),
        });
      }
      return { entries: [...files.values()].map(toCatalogEntry) };
    }
    if (method === "remove") {
      const id = asString(payload.id);
      const entry = files.get(id);
      held = entry ? { lease: asString(payload.lease), entry } : undefined;
      files.delete(id);
      return {};
    }
    if (method === "restore") {
      if (held === undefined || held.lease !== asString(payload.lease) || held.entry.id !== asString(payload.id)) {
        throw new Error("That file is no longer held");
      }
      const { entry } = held;
      held = undefined;
      files.set(entry.id, entry);
      return toCatalogEntry(entry);
    }
    if (method === "forget") {
      if (held?.entry.id === asString(payload.id)) held = undefined;
      return {};
    }
    if (method === "commit") {
      return { id: asString(payload.id) || randomUUID() };
    }
    return {};
  };

  return {
    addDownloadedFile,
    listSavedFilenames: () => [...files.values()].map((f) => f.name),
    dispatch,
  };
}

type PlaywrightBoundaryFrame = {
  parentFrame(): PlaywrightBoundaryFrame | null;
  frameElement(): Promise<{ getAttribute(name: string): Promise<string | null> }>;
  page(): { url(): string };
};

export type PlaywrightBoundaryRouteRequest = {
  url(): string;
  method(): string;
  headers(): Record<string, string>;
  postDataBuffer(): Buffer | null;
  isNavigationRequest(): boolean;
  frame(): PlaywrightBoundaryFrame;
};

export type PlaywrightBoundaryRoute = {
  request(): PlaywrightBoundaryRouteRequest;
  fulfill(options: { status: number; headers?: Record<string, string>; body?: Buffer | string }): Promise<void>;
  fallback?(): Promise<void>;
};

export type PlaywrightRoutablePage = {
  route?(
    url: string | RegExp,
    handler: (route: PlaywrightBoundaryRoute) => Promise<void> | void,
  ): Promise<void>;
};

type ForwardedRoute = {
  request(): Pick<PlaywrightBoundaryRouteRequest, "url" | "method" | "headers" | "postDataBuffer">;
  fulfill: PlaywrightBoundaryRoute["fulfill"];
};

export async function forwardBoundaryRoute(route: ForwardedRoute, upstreamOrigin: string): Promise<void> {
  const req = route.request();
  const parsed = URL.parse(req.url());
  if (!parsed) {
    await route.fulfill({ status: 400, body: "Invalid boundary route URL" });
    return;
  }
  const targetUrl = `${upstreamOrigin}${parsed.pathname}${parsed.search}`;
  const fwdHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers())) {
    const lower = k.toLowerCase();
    if (lower === "host" || lower === "content-length" || lower === "connection") continue;
    fwdHeaders[k] = v;
  }
  const method = req.method().toUpperCase();
  const bodyBuf = method !== "GET" && method !== "HEAD" ? req.postDataBuffer() : null;
  const res = await fetch(targetUrl, {
    method,
    headers: fwdHeaders,
    ...(bodyBuf ? { body: new Uint8Array(bodyBuf) } : {}),
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  const outHeaders: Record<string, string> = {};
  res.headers.forEach((val, key) => {
    if (key.toLowerCase() === "transfer-encoding") return;
    outHeaders[key] = val;
  });
  const body = Buffer.from(await res.arrayBuffer());
  await route.fulfill({ status: res.status, headers: outHeaders, body });
}

export const googleSignInOrigin = "https://accounts.google.com";

export function refusesEmbeddedSignIn(url: string): boolean {
  return URL.parse(url)?.origin === googleSignInOrigin;
}

async function websiteNavigating(request: PlaywrightBoundaryRouteRequest): Promise<string | undefined> {
  if (!request.isNavigationRequest()) return undefined;
  const frame = request.frame();
  if (frame.parentFrame()?.parentFrame() !== null) return undefined;
  const website = await frame.frameElement().then((element) => element.getAttribute("data-page")).catch(() => null);
  return website ?? undefined;
}

function windowShowsAddress(request: PlaywrightBoundaryRouteRequest): boolean {
  try {
    return /^https?:/iu.test(request.frame().page().url());
  } catch {
    return false;
  }
}

export function opensWebsiteWindow(request: PlaywrightBoundaryRouteRequest, graceOrigin: string): boolean {
  if (!request.isNavigationRequest() || windowShowsAddress(request)) return false;
  const opener = request.headers().referer;
  return opener ? URL.parse(opener)?.origin !== graceOrigin : refusesEmbeddedSignIn(request.url());
}

export async function installEmulatedNetworkBoundaryRoutes(args: {
  readonly page: PlaywrightRoutablePage;
  readonly googleOrigin: string;
  readonly stripeOrigin: string;
  readonly refuseSignIn?: (surfaceId: string, url: string) => Promise<void>;
}): Promise<void> {
  if (typeof args.page.route !== "function") return;
  await args.page.route(`${googleSignInOrigin}/**`, async (route) => {
    const website = args.refuseSignIn && await websiteNavigating(route.request());
    if (website === undefined) {
      await forwardBoundaryRoute(route, args.googleOrigin);
      return;
    }
    await args.refuseSignIn?.(website, route.request().url());
    await route.fulfill({ status: 204 });
  });
  await args.page.route("https://checkout.stripe.com/**", (route) =>
    forwardBoundaryRoute(route, args.stripeOrigin),
  );
  await args.page.route("https://billing.stripe.com/**", (route) =>
    forwardBoundaryRoute(route, args.stripeOrigin),
  );
}

const hopByHopHeaders = new Set(["connection", "keep-alive", "proxy-connection"]);

export function isHopByHopHeader(headerName: string): boolean {
  return hopByHopHeaders.has(headerName.toLowerCase());
}

export function proxyApiHttpRequest(args: {
  readonly req: http.IncomingMessage;
  readonly res: http.ServerResponse;
  readonly upstreamOrigin: string;
  readonly appOrigin: string;
  readonly onRequestChunk?: (chunk: Buffer) => void;
  readonly onFinish: () => void;
}): void {
  const upstream = new URL(args.upstreamOrigin);
  const rawHeaders: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(args.req.headers)) {
    if (v === undefined) continue;
    if (k.toLowerCase() === "host") continue;
    rawHeaders[k] = v;
  }
  rawHeaders.host = upstream.host;
  rawHeaders["x-forwarded-proto"] = "https";
  rawHeaders["x-forwarded-host"] = new URL(args.appOrigin).host;

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    args.onFinish();
  };

  const proxyReq = http.request(
    {
      hostname: upstream.hostname,
      port: upstream.port || 80,
      method: args.req.method ?? "GET",
      path: args.req.url ?? "/",
      headers: rawHeaders,
    },
    (proxyRes) => {
      const outHeaders: Record<string, string | string[]> = {};
      for (const [k, v] of Object.entries(proxyRes.headers)) {
        if (v === undefined || isHopByHopHeader(k)) continue;
        outHeaders[k] = v;
      }
      if (!outHeaders["cache-control"] && !outHeaders["Cache-Control"]) {
        outHeaders["cache-control"] = "no-store";
      }
      args.res.writeHead(proxyRes.statusCode ?? 502, outHeaders);
      args.res.flushHeaders();
      proxyRes.on("end", finishOnce);
      proxyRes.on("error", finishOnce);
      proxyRes.pipe(args.res);
    },
  );

  proxyReq.on("error", (err) => {
    if (!args.res.headersSent) {
      args.res.writeHead(502, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    }
    if (!args.res.writableEnded) {
      args.res.end(JSON.stringify({ error: err.message }));
    }
    finishOnce();
  });

  args.res.on("close", finishOnce);

  if (args.onRequestChunk) {
    args.req.on("data", (chunk: Buffer) => args.onRequestChunk?.(chunk));
  }
  args.req.pipe(proxyReq);
}

export function proxyApiWebSocketUpgrade(args: {
  readonly req: http.IncomingMessage;
  readonly socket: Duplex;
  readonly head: Buffer;
  readonly upstreamOrigin: string;
}): void {
  const upstream = new URL(args.upstreamOrigin);
  const port = Number(upstream.port || 80);
  const upstreamSocket = net.connect(port, upstream.hostname, () => {
    const lines: string[] = [`${args.req.method ?? "GET"} ${args.req.url ?? "/"} HTTP/1.1`];
    const rawHeaders = args.req.rawHeaders;
    for (let i = 0; i < rawHeaders.length; i += 2) {
      const name = rawHeaders[i] ?? "";
      const val = rawHeaders[i + 1] ?? "";
      if (!name) continue;
      if (name.toLowerCase() === "host") {
        lines.push(`Host: ${upstream.host}`);
      } else {
        lines.push(`${name}: ${val}`);
      }
    }
    lines.push("", "");
    upstreamSocket.write(lines.join("\r\n"));
    if (args.head.length > 0) upstreamSocket.write(args.head);
    upstreamSocket.pipe(args.socket);
    args.socket.pipe(upstreamSocket);
  });
  const teardown = () => {
    if (!args.socket.destroyed) args.socket.destroy();
    if (!upstreamSocket.destroyed) upstreamSocket.destroy();
  };
  upstreamSocket.on("error", teardown);
  args.socket.on("error", teardown);
}
