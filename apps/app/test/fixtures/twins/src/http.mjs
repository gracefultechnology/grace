import { closeSync, constants, fstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

export const DEFAULT_CSP =
  "default-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data: blob:; frame-ancestors 'none'";

export const MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".pdf": "application/pdf",
});

export class HttpFault extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "HttpFault";
    this.status = status;
  }
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function requestOrigin(req) {
  const protocol = req.socket && req.socket.encrypted ? "https" : "http";
  const host = req.headers.host || "127.0.0.1";
  return `${protocol}://${host}`;
}

export function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header || typeof header !== "string") return {};
  const entries = [];
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key || key === "prototype" || Object.hasOwn(Object.prototype, key)) continue;
    try {
      entries.push([key, decodeURIComponent(rawValue)]);
    } catch {
      entries.push([key, rawValue]);
    }
  }
  return Object.fromEntries(entries);
}

export function serializeCookie(name, value, options = {}) {
  const {
    maxAge = 3600,
    path: cookiePath = "/",
    httpOnly = true,
    sameSite = "Lax",
    secure = false,
  } = options;
  const parts = [`${name}=${encodeURIComponent(String(value ?? ""))}`];
  if (cookiePath) parts.push(`Path=${cookiePath}`);
  if (typeof maxAge === "number") parts.push(`Max-Age=${maxAge}`);
  if (httpOnly) parts.push("HttpOnly");
  if (sameSite) parts.push(`SameSite=${sameSite}`);
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function setCookie(res, name, value, options = {}) {
  const headerValue = serializeCookie(name, value, options);
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", [headerValue]);
    return;
  }
  const list = Array.isArray(existing) ? [...existing, headerValue] : [String(existing), headerValue];
  res.setHeader("Set-Cookie", list);
}

export function clearCookie(res, name, options = {}) {
  setCookie(res, name, "", { ...options, maxAge: 0 });
}

export function assertSameOriginPost(req, { requireOrigin = false } = {}) {
  if (req.method !== "POST") return;
  const origin = req.headers.origin;
  if (!origin) {
    if (requireOrigin) {
      throw new HttpFault("Same-origin request required", 403);
    }
    return;
  }
  if (origin !== requestOrigin(req)) {
    throw new HttpFault("Same-origin request required", 403);
  }
}

export function sendJson(res, data, status = 200, headers = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(payload);
}

export function sendHtml(res, html, status = 200, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(html);
}

export function sendText(res, text, status = 200, contentType = "text/plain; charset=utf-8", headers = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(text);
}

export function redirect(res, location, status = 302, headers = {}) {
  res.writeHead(status, {
    Location: location,
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end();
}

async function readRawBody(req, maxBytes = 65536) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpFault("Request too large", 413);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readJsonBody(req, { maxBytes = 65536 } = {}) {
  const raw = await readRawBody(req, maxBytes);
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpFault("Invalid JSON body", 400);
  }
}

export async function readFormBody(req, { maxBytes = 65536 } = {}) {
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (contentType.includes("application/json")) {
    return readJsonBody(req, { maxBytes });
  }
  const raw = await readRawBody(req, maxBytes);
  if (!raw.trim()) return {};
  return Object.fromEntries(new URLSearchParams(raw).entries());
}

export function serveStaticFile(res, rootDir, relativePath, headers = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const cleaned = String(relativePath ?? "").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("\0")) return false;
  const candidate = path.resolve(resolvedRoot, cleaned);
  const rel = path.relative(resolvedRoot, candidate);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return false;
  }
  let content;
  let fd;
  try {
    const root = realpathSync(resolvedRoot);
    const parent = realpathSync(path.dirname(candidate));
    const directory = path.relative(root, parent);
    if (directory.startsWith("..") || path.isAbsolute(directory)) return false;
    fd = openSync(path.join(parent, path.basename(candidate)), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    if (!fstatSync(fd).isFile()) return false;
    content = readFileSync(fd);
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EISDIR", "ELOOP"].includes(error.code)) return false;
    throw error;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  const ext = path.extname(candidate).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(content);
  return true;
}

export function recordWrongTurn(state, slug, pathname = `/stub/${slug}`) {
  const target = state && typeof state === "object" ? state : null;
  if (!target) return;
  if (typeof target.recordWrongTurn === "function") {
    target.recordWrongTurn(slug, pathname);
    return;
  }
  if (Array.isArray(target.wrongTurns)) {
    target.wrongTurns.push({
      slug: String(slug),
      pathname: String(pathname),
    });
  }
}

export function renderWrongTurnStub(siteName, slug, options = {}) {
  const safeSite = escapeHtml(siteName);
  const safeSlug = escapeHtml(slug);
  const titleLabel = escapeHtml(
    String(slug || "page")
      .replaceAll(/[-_]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase()),
  );
  const homeHref = escapeHtml(options.homeHref || "/");
  const homeLabel = escapeHtml(options.homeLabel || `Return to ${siteName}`);
  const note = escapeHtml(
    options.note ||
      `This ${siteName} destination (${slug}) is outside your current task. Return to the main ${siteName} page to continue.`,
  );
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titleLabel} — ${safeSite}</title>
  <style>
    :root { color-scheme: light; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #f5f5f7;
      color: #1c1c1e;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    main {
      max-width: 480px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #d2d2d7;
      border-radius: 12px;
      padding: 28px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06);
    }
    .stub-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: #eef2ff;
      color: #3730a3;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    h1 { margin: 14px 0 8px; font-size: 22px; line-height: 1.3; }
    p { margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #4a4a4f; }
    a.stub-back {
      display: inline-block;
      padding: 10px 18px;
      border-radius: 8px;
      background: #1c1c1e;
      color: #ffffff;
      text-decoration: none;
      font-size: 15px;
      font-weight: 600;
    }
    a.stub-back:focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
  </style>
</head>
<body data-twin-stub="true" data-stub-slug="${safeSlug}">
  <main role="main" aria-labelledby="stub-heading">
    <span class="stub-badge">${safeSite}</span>
    <h1 id="stub-heading">${titleLabel}</h1>
    <p>${note}</p>
    <a class="stub-back" href="${homeHref}">${homeLabel}</a>
  </main>
</body>
</html>`;
}
