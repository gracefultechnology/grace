// spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "vitest";
import {
  DEFAULT_CSP,
  HttpFault,
  TWIN_SITE_IDS,
  assertSameOriginPost,
  clearCookie,
  createDefaultCredentials,
  createSeededRng,
  discoverSiteModules,
  parseCookies,
  readJsonBody,
  renderWrongTurnStub,
  sendHtml,
  sendJson,
  serveStaticFile,
  setCookie,
  startAllTwinServers,
  startTwinServer,
  validateSiteModule,
} from "../src/index.mjs";

function createSampleSite(siteId, staticDir) {
  const credentials = createDefaultCredentials();
  return {
    SITE_ID: siteId,
    DISPLAY_NAME: `Sample ${siteId}`,
    SUBTITLE: "Deterministic twin harness fixture",
    CANONICAL_URL: `https://www.${siteId}.example/`,
    HOSTNAMES: [`www.${siteId}.example`, `${siteId}.localhost`],
    DEFAULT_CREDENTIALS: credentials,
    createState(seed = 1) {
      let data = {
        seed,
        signedIn: false,
        wrongTurns: [],
        items: [],
      };
      return {
        get wrongTurns() {
          return data.wrongTurns;
        },
        signIn() {
          data.signedIn = true;
        },
        signOut() {
          data.signedIn = false;
        },
        addItem(item) {
          data.items.push(item);
        },
        reset(nextSeed = seed) {
          data = {
            seed: nextSeed,
            signedIn: false,
            wrongTurns: [],
            items: [],
          };
        },
        getState() {
          return structuredClone(data);
        },
      };
    },
    async handleRequest(req, res, state, ctx) {
      if (req.method === "GET" && ctx.url.pathname === "/") {
        sendHtml(res, `<!doctype html><html><body><h1>${siteId}</h1></body></html>`);
        return true;
      }
      if (req.method === "GET" && ctx.url.pathname.startsWith("/assets/")) {
        return serveStaticFile(res, staticDir, ctx.url.pathname.slice("/assets/".length));
      }
      if (req.method === "POST" && ctx.url.pathname === "/api/login") {
        assertSameOriginPost(req);
        const body = await readJsonBody(req);
        if (body.password !== credentials.password) {
          throw new HttpFault("Invalid credentials", 401);
        }
        state.signIn();
        setCookie(res, "twin_session", `sess-${siteId}`);
        sendJson(res, { ok: true, signedIn: true });
        return true;
      }
      if (req.method === "POST" && ctx.url.pathname === "/api/logout") {
        assertSameOriginPost(req);
        state.signOut();
        clearCookie(res, "twin_session");
        sendJson(res, { ok: true, signedIn: false });
        return true;
      }
      if (req.method === "GET" && ctx.url.pathname === "/api/whoami") {
        const cookies = parseCookies(req);
        sendJson(res, { session: cookies.twin_session ?? null, signedIn: state.getState().signedIn });
        return true;
      }
      if (req.method === "POST" && ctx.url.pathname === "/api/items") {
        assertSameOriginPost(req);
        const body = await readJsonBody(req);
        state.addItem(String(body.name || ""));
        sendJson(res, { ok: true, count: state.getState().items.length });
        return true;
      }
      return false;
    },
    TASKS: [
      {
        id: `${siteId}-sign-in-and-add`,
        prompt: `Sign in to ${siteId} and add one item`,
        startPath: "/",
        requiresCommitByPerson: true,
        verify(snapshot) {
          return Boolean(snapshot.signedIn && snapshot.items.length === 1);
        },
      },
    ],
  };
}

describe("@repo/twins harness", () => {
  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("validates site module contracts and deterministic RNG", () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "twins-contract-"));
    try {
      const site = createSampleSite("youtube", tmp);
      assert.equal(validateSiteModule(site), site);
      assert.throws(() => validateSiteModule({ ...site, SITE_ID: "BAD ID" }), TypeError);
      assert.throws(() => validateSiteModule({ ...site, TASKS: [{ id: "x" }] }), TypeError);

      const rngA = createSeededRng(42);
      const rngB = createSeededRng(42);
      assert.deepEqual([rngA(), rngA(), rngA()], [rngB(), rngB(), rngB()]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("serves security headers, static assets without traversal, cookies, same-origin checks, control endpoints, and wrong-turn stubs", async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "twins-server-"));
    mkdirSync(path.join(tmp, "public"), { recursive: true });
    writeFileSync(path.join(tmp, "public", "style.css"), "body { color: #111; }\n", "utf8");
    writeFileSync(path.join(tmp, "secret.txt"), "top-secret\n", "utf8");
    symlinkSync("../secret.txt", path.join(tmp, "public", "outside.txt"));
    symlinkSync("..", path.join(tmp, "public", "outside"), "dir");

    const site = createSampleSite("youtube", path.join(tmp, "public"));
    await assert.rejects(startTwinServer({ site, host: "0.0.0.0" }), /require loopback/);
    const handle = await startTwinServer({ site, seed: 7 });

    try {
      const homeRes = await fetch(`${handle.url}/`);
      assert.equal(homeRes.status, 200);
      assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
      assert.equal(homeRes.headers.get("content-security-policy"), DEFAULT_CSP);
      assert.match(await homeRes.text(), /<h1>youtube<\/h1>/);

      const cssRes = await fetch(`${handle.url}/assets/style.css`);
      assert.equal(cssRes.status, 200);
      assert.equal(cssRes.headers.get("content-type"), "text/css; charset=utf-8");
      assert.match(await cssRes.text(), /color: #111/);

      const traversalRes = await fetch(`${handle.url}/assets/%2e%2e/secret.txt`);
      assert.equal(traversalRes.status, 404);
      for (const file of ["outside.txt", "outside/secret.txt", "missing.css"]) {
        const refused = await fetch(`${handle.url}/assets/${file}`);
        assert.equal(refused.status, 404);
      }
      const cookie = "first=one%20two; __proto__=ignored; constructor=ignored; prototype=ignored; broken=%zz; duplicate=1; duplicate=2";
      assert.deepEqual(parseCookies({ headers: { cookie } }), { first: "one two", broken: "%zz", duplicate: "2" });

      const crossOriginRes = await fetch(`${handle.url}/api/login`, {
        method: "POST",
        headers: {
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: site.DEFAULT_CREDENTIALS.password }),
      });
      assert.equal(crossOriginRes.status, 403);

      const unauthorizedReset = await fetch(`${handle.url}/__control/reset`, {
        method: "POST",
        headers: { Origin: "https://unrelated.example", "Content-Type": "application/json" },
        body: "{}",
      });
      assert.equal(unauthorizedReset.status, 403);

      const badLoginRes = await fetch(`${handle.url}/api/login`, {
        method: "POST",
        headers: {
          Origin: handle.origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: "wrong" }),
      });
      assert.equal(badLoginRes.status, 401);

      const loginRes = await fetch(`${handle.url}/api/login`, {
        method: "POST",
        headers: {
          Origin: handle.origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: site.DEFAULT_CREDENTIALS.password }),
      });
      assert.equal(loginRes.status, 200);
      const setCookieHeader = loginRes.headers.get("set-cookie") || "";
      assert.match(setCookieHeader, /twin_session=sess-youtube/);
      assert.match(setCookieHeader, /HttpOnly/);
      assert.match(setCookieHeader, /SameSite=Lax/);

      const whoamiRes = await fetch(`${handle.url}/api/whoami`, {
        headers: { Cookie: "twin_session=sess-youtube" },
      });
      assert.deepEqual(await whoamiRes.json(), { session: "sess-youtube", signedIn: true });

      const addItemRes = await fetch(`${handle.url}/api/items`, {
        method: "POST",
        headers: {
          Origin: handle.origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "tea" }),
      });
      assert.equal(addItemRes.status, 200);

      const stubRes = await fetch(`${handle.url}/stub/shorts-detour`);
      assert.equal(stubRes.status, 200);
      const stubHtml = await stubRes.text();
      assert.match(stubHtml, /data-stub-slug="shorts-detour"/);
      assert.match(stubHtml, /Return to Sample youtube/);

      const stateRes = await fetch(`${handle.url}/__control/state`);
      const statePayload = await stateRes.json();
      assert.equal(statePayload.siteId, "youtube");
      assert.equal(statePayload.state.seed, 7);
      assert.equal(statePayload.state.signedIn, true);
      assert.deepEqual(statePayload.state.items, ["tea"]);
      assert.equal(statePayload.state.wrongTurns.length, 1);
      assert.equal(statePayload.state.wrongTurns[0].slug, "shorts-detour");

      const tasksRes = await fetch(`${handle.url}/__control/tasks`);
      const tasksPayload = await tasksRes.json();
      assert.equal(tasksPayload.tasks.length, 1);
      assert.equal(tasksPayload.tasks[0].id, "youtube-sign-in-and-add");
      assert.equal(tasksPayload.tasks[0].requiresCommitByPerson, true);

      const verifyRes = await fetch(`${handle.url}/__control/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "youtube-sign-in-and-add" }),
      });
      assert.equal((await verifyRes.json()).passed, true);

      const resetRes = await fetch(`${handle.url}/__control/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seed: 9 }),
      });
      const resetPayload = await resetRes.json();
      assert.equal(resetPayload.ok, true);
      assert.equal(resetPayload.state.seed, 9);
      assert.equal(resetPayload.state.signedIn, false);
      assert.deepEqual(resetPayload.state.items, []);
      assert.deepEqual(resetPayload.state.wrongTurns, []);

      assert.match(renderWrongTurnStub("Spotify", "premium"), /Spotify/);
    } finally {
      await handle.close();
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("starts and closes multiple twin servers via startAllTwinServers", async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "twins-all-"));
    try {
      const yt = createSampleSite("youtube", tmp);
      const sp = createSampleSite("spotify", tmp);
      const all = await startAllTwinServers({ sites: [yt, sp], seed: 3 });

      try {
        assert.ok(all.youtube.port > 0);
        assert.ok(all.spotify.port > 0);
        assert.notEqual(all.youtube.port, all.spotify.port);

        const [ytHealth, spHealth] = await Promise.all([
          fetch(`${all.youtube.url}/__control/health`).then((r) => r.json()),
          fetch(`${all.spotify.url}/__control/health`).then((r) => r.json()),
        ]);
        assert.deepEqual(ytHealth, { ok: true, siteId: "youtube" });
        assert.deepEqual(spHealth, { ok: true, siteId: "spotify" });
      } finally {
        await all.closeAll();
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  it("auto-discovers and boots all 8 digital twins with control endpoints and wrong-turn resets", async () => {
    const discovered = await discoverSiteModules();
    assert.deepEqual(
      discovered.map((mod) => mod.SITE_ID).sort(),
      [...TWIN_SITE_IDS].sort(),
    );

    const all = await startAllTwinServers({ seed: 42 });
    try {
      const ports = new Set();
      for (const siteId of TWIN_SITE_IDS) {
        const handle = all[siteId];
        assert.ok(handle);
        assert.ok(!ports.has(handle.port));
        ports.add(handle.port);

        const health = await fetch(`${handle.url}/__control/health`);
        assert.equal(health.status, 200);
        assert.deepEqual(await health.json(), { ok: true, siteId });

        const stateRes = await fetch(`${handle.url}/__control/state`);
        assert.equal(stateRes.status, 200);
        const stateBody = await stateRes.json();
        assert.equal(stateBody.siteId, siteId);
        assert.equal(typeof stateBody.state.signedIn, "boolean");
        assert.ok(Array.isArray(stateBody.state.wrongTurns));

        const tasksRes = await fetch(`${handle.url}/__control/tasks`);
        assert.equal(tasksRes.status, 200);
        const tasksBody = await tasksRes.json();
        assert.ok(tasksBody.tasks.length >= 1);

        const homeRes = await fetch(`${handle.url}/`);
        assert.equal(homeRes.status, 200);
        assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
        assert.ok(homeRes.headers.get("content-security-policy"));

        const stubRes = await fetch(`${handle.url}/stub/harness-detour`);
        assert.equal(stubRes.status, 200);
        const afterStub = await fetch(`${handle.url}/__control/state`).then((r) => r.json());
        assert.ok(afterStub.state.wrongTurns.length >= 1);

        const resetRes = await fetch(`${handle.url}/__control/reset`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ seed: 99 }),
        });
        assert.equal(resetRes.status, 200);
        const resetBody = await resetRes.json();
        assert.equal(resetBody.ok, true);
        assert.equal(resetBody.state.wrongTurns.length, 0);
      }
    } finally {
      await all.closeAll();
    }
  });
});
