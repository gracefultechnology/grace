import { existsSync, readdirSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertJsonSerializable, validateSiteModule, validateStateHandle } from "./contract.mjs";
import {
  DEFAULT_CSP,
  assertSameOriginPost,
  HttpFault,
  parseCookies,
  setCookie,
  clearCookie,
  readJsonBody,
  recordWrongTurn,
  renderWrongTurnStub,
  requestOrigin,
  sendHtml,
  sendJson,
} from "./http.mjs";

const DEFAULT_SITES_DIR = fileURLToPath(new URL("../sites", import.meta.url));
const FALLBACK_FAVICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#1c1c1e"/><circle cx="16" cy="16" r="7" fill="#ffffff"/></svg>';

function serializeTasks(tasks) {
  return tasks.map(({ id, prompt, startPath, requiresCommitByPerson }) => ({
    id,
    prompt,
    startPath,
    requiresCommitByPerson,
  }));
}

export async function startTwinServer({
  site,
  port = 0,
  host = "127.0.0.1",
  seed = 1,
  csp = DEFAULT_CSP,
} = {}) {
  if (host !== "127.0.0.1") throw new TypeError("Website emulators require loopback");
  validateSiteModule(site);
  let activeSeed = seed;
  let session;
  let state = validateStateHandle(site.createState(activeSeed), site.SITE_ID);

  const reset = (nextSeed) => {
    session = undefined;
    if (nextSeed !== undefined && nextSeed !== activeSeed) {
      activeSeed = nextSeed;
      state = validateStateHandle(site.createState(activeSeed), site.SITE_ID);
    } else {
      state.reset(activeSeed);
    }
    return assertJsonSerializable(state.getState());
  };

  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", csp);

      if (req.headers.host !== `${host}:${req.socket.localPort}`) throw new HttpFault("Unexpected emulator host", 403);
      assertSameOriginPost(req);
      const origin = requestOrigin(req);
      const url = new URL(req.url || "/", origin);
      if (url.origin !== origin) throw new HttpFault("Unexpected emulator origin", 403);

      if (req.method === "GET" && url.pathname === "/__control/health") {
        return sendJson(res, { ok: true, siteId: site.SITE_ID });
      }
      if (req.method === "GET" && url.pathname === "/__control/state") {
        return sendJson(res, {
          siteId: site.SITE_ID,
          state: assertJsonSerializable(state.getState()),
        });
      }
      if (req.method === "POST" && url.pathname === "/__control/reset") {
        const body = await readJsonBody(req);
        const snapshot = reset(body.seed);
        return sendJson(res, {
          ok: true,
          siteId: site.SITE_ID,
          state: snapshot,
        });
      }
      if (req.method === "GET" && url.pathname === "/__control/tasks") {
        return sendJson(res, {
          siteId: site.SITE_ID,
          tasks: serializeTasks(site.TASKS),
        });
      }
      if (req.method === "POST" && url.pathname === "/__control/verify") {
        const body = await readJsonBody(req);
        const task = site.TASKS.find((entry) => entry.id === body.taskId);
        if (!task) {
          throw new HttpFault(`Unknown taskId "${String(body.taskId ?? "")}"`, 404);
        }
        const snapshot = assertJsonSerializable(state.getState());
        const outcome = await task.verify(snapshot);
        const passed = typeof outcome === "boolean" ? outcome : Boolean(outcome && outcome.passed);
        return sendJson(res, {
          siteId: site.SITE_ID,
          taskId: task.id,
          passed,
          details: outcome,
        });
      }

      const cookies = parseCookies(req);
      if (session && cookies[session.name] !== session.value) {
        throw new HttpFault("This emulator is in use by another browser.", 401);
      }
      const ctx = {
        url,
        origin,
        site,
        seed: activeSeed,
        cookies,
        beginSession(name, value = crypto.randomUUID(), options) {
          session = { name, value };
          setCookie(res, name, value, options);
        },
        endSession(name) {
          session = undefined;
          clearCookie(res, name);
        },
        requestOrigin: origin,
      };

      const handled = await site.handleRequest(req, res, state, ctx);
      if (handled || res.writableEnded) {
        return;
      }

      if (req.method === "GET" && url.pathname.startsWith("/stub/")) {
        const slug = decodeURIComponent(url.pathname.slice("/stub/".length)) || "unknown";
        recordWrongTurn(state, slug, url.pathname);
        return sendHtml(res, renderWrongTurnStub(site.DISPLAY_NAME, slug), 200);
      }

      if (req.method === "GET" && url.pathname === "/favicon.ico") {
        res.writeHead(200, {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(FALLBACK_FAVICON_SVG);
        return;
      }

      return sendJson(res, { error: "Not found", path: url.pathname }, 404);
    } catch (error) {
      if (res.writableEnded) return;
      if (error instanceof HttpFault) {
        return sendJson(res, { error: error.message }, error.status);
      }
      return sendJson(res, { error: "Internal server error" }, 500);
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => reject(err);
    server.once("error", onError);
    server.listen(port, host, () => {
      server.removeListener("error", onError);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  const origin = `http://${host}:${actualPort}`;
  let closed = false;

  const close = async () => {
    if (closed) return;
    closed = true;
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(() => resolve()));
  };

  return {
    siteId: site.SITE_ID,
    site,
    url: origin,
    origin,
    host,
    port: actualPort,
    get state() {
      return state;
    },
    reset,
    close,
  };
}

export async function discoverSiteModules({ sitesDir = DEFAULT_SITES_DIR, siteIds } = {}) {
  const discovered = [];
  if (!existsSync(sitesDir)) {
    if (Array.isArray(siteIds) && siteIds.length > 0) {
      throw new Error(`Twin sites directory not found: ${sitesDir}`);
    }
    return discovered;
  }
  const names = Array.isArray(siteIds)
    ? [...siteIds]
    : readdirSync(sitesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();

  for (const name of names) {
    const entryFile = path.join(sitesDir, name, "index.mjs");
    if (!existsSync(entryFile)) {
      if (Array.isArray(siteIds)) {
        throw new Error(`Twin site module not found: ${entryFile}`);
      }
      continue;
    }
    const mod = await import(pathToFileURL(entryFile).href);
    const site = mod.default && typeof mod.default === "object" && mod.default.SITE_ID ? mod.default : mod;
    discovered.push(validateSiteModule(site));
  }
  return discovered;
}

export async function startAllTwinServers({
  sites,
  sitesDir = DEFAULT_SITES_DIR,
  host = "127.0.0.1",
  seed = 1,
} = {}) {
  let siteList;
  if (Array.isArray(sites)) {
    siteList = sites;
  } else if (sites && typeof sites === "object") {
    siteList = Object.values(sites);
  } else {
    siteList = await discoverSiteModules({ sitesDir });
  }

  const started = [];
  const handles = Object.create(null);
  const origins = Object.create(null);

  try {
    for (const site of siteList) {
      const handle = await startTwinServer({ site, port: 0, host, seed });
      started.push(handle);
      handles[handle.siteId] = handle;
      origins[handle.siteId] = handle.origin;
    }
  } catch (error) {
    await Promise.allSettled(started.map((handle) => handle.close()));
    throw error;
  }

  const closeAll = async () => {
    await Promise.allSettled(started.map((handle) => handle.close()));
  };

  return {
    ...handles,
    sites: handles,
    origins,
    closeAll,
  };
}
