import { Window } from "happy-dom";

export function browserClient(origin) {
  let cookie;
  return async (url, options = {}) => {
    if (new URL(url).origin !== origin) throw new Error("Unexpected emulator origin");
    const headers = new Headers(options.headers);
    if (cookie) headers.set("Cookie", cookie);
    const response = await fetch(url, { ...options, redirect: "manual", headers });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    return response;
  };
}

export function sitePost(visit, origin, name) {
  return (path, data = {}) => visit(`${origin}/api/${name}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(data),
  });
}

async function resolveModuleImports(source, scriptUrl, visit) {
  const importRegex = /import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"];?/g;
  let result = source;
  const matches = [...source.matchAll(importRegex)];
  for (const match of matches) {
    const [full, , relPath] = match;
    const depUrl = new URL(relPath, scriptUrl).href;
    const depRes = await visit(depUrl);
    if (!depRes.ok) throw new Error(`Failed to fetch module ${depUrl}: ${depRes.status}`);
    const depCode = (await depRes.text()).replace(/\bexport\s+(const|let|var|function)\b/g, "$1");
    result = result.replace(full, depCode);
  }
  return result;
}

export async function mountTwinPage(origin, path = "/", existingVisit = null) {
  const visit = existingVisit || browserClient(origin);
  const pageUrl = new URL(path, origin).href;
  const res = await visit(pageUrl);
  const html = await res.text();
  const win = new Window({
    url: pageUrl,
    settings: {
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
    },
  });
  const timeouts = new Set();
  const intervals = new Set();

  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;

  const trackedSetTimeout = (fn, ms, ...args) => {
    const id = origSetTimeout(() => {
      timeouts.delete(id);
      fn(...args);
    }, ms);
    timeouts.add(id);
    return id;
  };
  const trackedClearTimeout = (id) => {
    timeouts.delete(id);
    origClearTimeout(id);
  };
  const trackedSetInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, ms, ...args);
    intervals.add(id);
    return id;
  };
  const trackedClearInterval = (id) => {
    intervals.delete(id);
    origClearInterval(id);
  };

  const boundFetch = (input, init = {}) => {
    const resolved = new URL(String(input), win.location.href).href;
    const headers = new Headers(init.headers || {});
    if ((init.method || "GET").toUpperCase() !== "GET" && !headers.has("Origin")) {
      headers.set("Origin", origin);
    }
    return visit(resolved, { ...init, headers });
  };

  win.fetch = boundFetch;
  if (!win.CSS || typeof win.CSS.escape !== "function") {
    win.CSS = { escape: (v) => String(v).replace(/([^\w-])/g, "\\$1") };
  }
  const copied = [];
  Object.defineProperty(win.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text) => {
        copied.push(String(text));
      },
    },
  });

  const navLog = [];
  const locationProxy = new Proxy(win.location, {
    get(target, prop) {
      if (prop === "assign") return (next) => navLog.push(String(next));
      const val = Reflect.get(target, prop);
      return typeof val === "function" ? val.bind(target) : val;
    },
  });

  const page = new win.DOMParser().parseFromString(html, "text/html");
  const externalScripts = [...page.querySelectorAll("script[src]")];
  const scriptSrcs = externalScripts.map((script) => script.getAttribute("src"));
  for (const script of externalScripts) script.remove();

  win.document.open();
  win.document.write(`<!DOCTYPE html>${page.documentElement.outerHTML}`);
  win.document.close();

  const execInWindow = (code) => {
    const runner = new Function(
      "window",
      "document",
      "location",
      "history",
      "fetch",
      "navigator",
      "CSS",
      "URL",
      "URLSearchParams",
      "Event",
      "KeyboardEvent",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      code,
    );
    runner(
      win,
      win.document,
      locationProxy,
      win.history,
      boundFetch,
      win.navigator,
      win.CSS,
      URL,
      URLSearchParams,
      win.Event,
      win.KeyboardEvent,
      trackedSetTimeout,
      trackedClearTimeout,
      trackedSetInterval,
      trackedClearInterval,
    );
  };

  for (const src of scriptSrcs) {
    const scriptUrl = new URL(src, pageUrl).href;
    const scriptRes = await visit(scriptUrl);
    if (!scriptRes.ok) throw new Error(`Failed to load script ${scriptUrl}: ${scriptRes.status}`);
    const raw = await scriptRes.text();
    const resolvedCode = await resolveModuleImports(raw, scriptUrl, visit);
    execInWindow(resolvedCode);
  }

  const waitFor = async (predicate, timeoutMs = 2000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const value = predicate();
      if (value) return value;
      await new Promise((r) => origSetTimeout(r, 15));
    }
    throw new Error("Timed out waiting for twin DOM condition");
  };

  const close = async () => {
    for (const id of timeouts) origClearTimeout(id);
    for (const id of intervals) origClearInterval(id);
    timeouts.clear();
    intervals.clear();
    await win.happyDOM.close();
  };

  return {
    window: win,
    document: win.document,
    visit,
    copied,
    navLog,
    status: res.status,
    html,
    waitFor,
    close,
  };
}
