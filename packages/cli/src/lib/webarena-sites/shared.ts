import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { startLoopbackTlsProxy } from "../app-sim-host.ts";
import { normalizeOrigin, type WebArenaSiteName } from "../webarena-catalog.ts";

export type RunningWebArenaSite<Site extends string = WebArenaSiteName> = {
  readonly site: Site;
  readonly origin: string;
  readonly httpOrigin: string;
  readonly external: boolean;
  readonly resetEpisode: () => void;
  readonly close: () => Promise<void>;
  readonly getContactSubmissions?: () => number;
};

export type EpisodeSqliteStore = {
  readonly db: () => DatabaseSync;
  readonly dbPath: () => string;
  readonly reset: () => void;
  readonly close: () => void;
};

export type PageNavLink = {
  readonly label: string;
  readonly href: string;
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slugifyText(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  return cleaned.length > 0 ? cleaned.slice(0, 80) : "item";
}

export function openEpisodeSqlite(
  prefix: string,
  initializeAndSeed: (db: DatabaseSync) => void,
): EpisodeSqliteStore {
  let currentDir = "";
  let currentPath = "";
  let currentDb: DatabaseSync | undefined;

  const openFresh = () => {
    currentDir = mkdtempSync(path.join(tmpdir(), `webarena-${prefix}-`));
    currentPath = path.join(currentDir, `${prefix}.sqlite`);
    currentDb = new DatabaseSync(currentPath);
    currentDb.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    initializeAndSeed(currentDb);
  };

  const cleanup = () => {
    if (currentDb) {
      currentDb.close();
      currentDb = undefined;
    }
    if (currentDir) {
      rmSync(currentDir, { recursive: true, force: true });
      currentDir = "";
      currentPath = "";
    }
  };

  openFresh();

  return {
    db: () => {
      if (!currentDb) {
        throw new Error(`Episode SQLite store ${prefix} is closed`);
      }
      return currentDb;
    },
    dbPath: () => currentPath,
    reset: () => {
      cleanup();
      openFresh();
    },
    close: () => {
      cleanup();
    },
  };
}

export async function readRequestBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const rawChunk of req) {
    const chunk: unknown = rawChunk;
    if (Buffer.isBuffer(chunk)) {
      chunks.push(chunk);
    } else if (typeof chunk === "string") {
      chunks.push(Buffer.from(chunk, "utf8"));
    } else if (chunk instanceof Uint8Array) {
      chunks.push(Buffer.from(chunk));
    }
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function parseFormBody(raw: string): URLSearchParams {
  return new URLSearchParams(raw);
}

export function parseJsonBody(raw: string): unknown {
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseCookies(req: http.IncomingMessage): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const header = req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      out.set(key, decodeURIComponent(val));
    }
  }
  return out;
}

export function makeSessionCookieHeader(name: string, value: string, maxAgeSeconds = 86_400): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${String(maxAgeSeconds)}; HttpOnly; SameSite=Lax`;
}

export function clearCookieHeader(name: string): string {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
}

export function sendHtml(
  res: http.ServerResponse,
  html: string,
  status = 200,
  extraHeaders?: Readonly<Record<string, string | readonly string[]>>,
): void {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end(html);
}

export function sendJson(
  res: http.ServerResponse,
  data: unknown,
  status = 200,
): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(data));
}

export function sendRedirect(
  res: http.ServerResponse,
  location: string,
  extraHeaders?: Readonly<Record<string, string | readonly string[]>>,
): void {
  res.writeHead(303, {
    location,
    "cache-control": "no-store",
    ...extraHeaders,
  });
  res.end();
}

export function renderWebArenaPage(opts: {
  readonly title: string;
  readonly siteBrand: string;
  readonly brandHref?: string;
  readonly accentColor: string;
  readonly navLinks: readonly PageNavLink[];
  readonly headerExtraHtml?: string;
  readonly bodyHtml: string;
  readonly footerHtml?: string;
  readonly extraCss?: string;
  readonly extraScript?: string;
}): string {
  const navItems = opts.navLinks
    .map((item) => `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(opts.title)}</title>
<style>
  :root { --accent: ${opts.accentColor}; --bg: #f8fafc; --card: #ffffff; --text: #111827; --muted: #4b5563; --border: #d1d5db; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
  header.site-header { background: var(--accent); color: #ffffff; padding: 12px 20px; display: flex; flex-wrap: wrap; align-items: center; gap: 16px; justify-content: space-between; }
  header.site-header a { color: #ffffff; text-decoration: none; font-weight: 600; }
  header.site-header a:hover { text-decoration: underline; }
  .brand { font-size: 1.2rem; letter-spacing: -0.01em; }
  nav.site-nav { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; font-size: 0.95rem; }
  main.site-main { max-width: 1120px; margin: 20px auto; padding: 0 20px 40px; }
  .card { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 16px; }
  .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .layout-sidebar { display: grid; gap: 20px; grid-template-columns: 280px 1fr; align-items: start; }
  table { width: 100%; border-collapse: collapse; background: var(--card); }
  th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
  th { background: #f3f4f6; font-weight: 600; }
  input[type="text"], input[type="search"], input[type="email"], input[type="password"], select, textarea {
    font: inherit; padding: 8px 10px; border: 1px solid #9ca3af; border-radius: 6px; background: #ffffff; color: var(--text);
  }
  button, .btn {
    font: inherit; padding: 8px 14px; border-radius: 6px; border: 1px solid var(--accent); background: var(--accent);
    color: #ffffff; cursor: pointer; display: inline-block; text-decoration: none; font-weight: 600;
  }
  button.secondary, .btn.secondary { background: #ffffff; color: var(--accent); }
  .muted { color: var(--muted); }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.82rem; background: #e5e7eb; color: #111827; font-weight: 600; }
  footer.site-footer { border-top: 1px solid var(--border); padding: 16px 20px; text-align: center; color: var(--muted); font-size: 0.9rem; background: #ffffff; }
  footer.site-footer a { color: var(--accent); margin: 0 10px; }
  ${opts.extraCss ?? ""}
</style>
</head>
<body>
<header class="site-header">
  <a class="brand" href="${escapeHtml(opts.brandHref ?? "/")}">${escapeHtml(opts.siteBrand)}</a>
  ${opts.headerExtraHtml ?? ""}
  <nav class="site-nav">${navItems}</nav>
</header>
<main class="site-main">
${opts.bodyHtml}
</main>
${opts.footerHtml ? `<footer class="site-footer">${opts.footerHtml}</footer>` : ""}
${opts.extraScript ? `<script>${opts.extraScript}</script>` : ""}
</body>
</html>`;
}

export async function startSiteWithTlsProxy<Site extends string>(args: {
  readonly site: Site;
  readonly handleRequest: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> | void;
  readonly resetEpisode: () => void;
  readonly closeStore: () => void;
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite<Site>> {
  const server = http.createServer((req, res) => {
    Promise.resolve(args.handleRequest(req, res)).catch((err: unknown) => {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : String(err);
        sendHtml(res, `<h1>Internal Error</h1><p>${escapeHtml(message)}</p>`, 500);
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (server.address() as AddressInfo).port;
  const httpOrigin = `http://127.0.0.1:${String(port)}`;
  const tlsProxy = await startLoopbackTlsProxy(
    httpOrigin,
    args.frameAncestorOrigin ? { frameAncestorOrigin: args.frameAncestorOrigin } : undefined,
  );
  return {
    site: args.site,
    origin: normalizeOrigin(tlsProxy.proxyUrl),
    httpOrigin,
    external: false,
    resetEpisode: args.resetEpisode,
    close: async () => {
      await tlsProxy.close();
      await new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
      args.closeStore();
    },
  };
}

export function startSqliteWebArenaSite(args: {
  readonly site: WebArenaSiteName;
  readonly initSchema: (db: DatabaseSync) => void;
  readonly onRequest: (ctx: {
    readonly db: DatabaseSync;
    readonly req: http.IncomingMessage;
    readonly res: http.ServerResponse;
    readonly url: URL;
    readonly method: string;
  }) => Promise<void> | void;
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite> {
  const store = openEpisodeSqlite(args.site, args.initSchema);
  return startSiteWithTlsProxy({
    site: args.site,
    handleRequest: (req, res) =>
      args.onRequest({
        db: store.db(),
        req,
        res,
        url: new URL(req.url ?? "/", "http://127.0.0.1"),
        method: (req.method ?? "GET").toUpperCase(),
      }),
    resetEpisode: () => store.reset(),
    closeStore: () => store.close(),
    ...(args.frameAncestorOrigin ? { frameAncestorOrigin: args.frameAncestorOrigin } : {}),
  });
}

export function createExternalSiteHandle(
  site: WebArenaSiteName,
  externalUrl: string,
): RunningWebArenaSite {
  const normalized = normalizeOrigin(externalUrl);
  return {
    site,
    origin: normalized,
    httpOrigin: normalized,
    external: true,
    resetEpisode: () => undefined,
    close: () => Promise.resolve(),
  };
}
