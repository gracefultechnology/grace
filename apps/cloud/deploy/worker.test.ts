// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Approve a password backup in my browser"
import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { inferenceCacheFor, legacyInferenceReplayKey, type InferenceCache } from "@elizaos/cloud-worker";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Test from "@alchemy.run/test/Vitest";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import { expect } from "vitest";
import { hashAssetDirectory, resolveStage } from "vibestack/alchemy";
import { createEmulatorControlClient, type RunningEmulator } from "vibestack/emulate";

interface RedisRestModule {
  readonly createRedisRestEmulator: (options?: {
    readonly token?: string;
    readonly execute?: (args: readonly (string | number)[]) => unknown;
  }) => Promise<RunningEmulator<unknown>>;
  readonly armRedisCommandFault: (
    origin: string,
    fault: { readonly command: string; readonly status: number; readonly remaining?: number },
  ) => Promise<void>;
}

async function loadRedisRestEmulator(): Promise<RedisRestModule> {
  const modUrl = pathToFileURL(path.resolve(import.meta.dirname, "../../../emulators/redis-rest.ts")).href;
  return (await import(modUrl)) as RedisRestModule;
}

interface YoutubeEmulatorModule {
  readonly createYoutubeEmulator: () => Promise<RunningEmulator<unknown>>;
}

async function loadYoutubeEmulator(): Promise<YoutubeEmulatorModule> {
  const modUrl = pathToFileURL(path.resolve(import.meta.dirname, "../../../emulators/youtube.ts")).href;
  return (await import(modUrl)) as YoutubeEmulatorModule;
}

const cloudDir = path.resolve(import.meta.dirname, "..");
const workerBundlePath = path.join(cloudDir, "dist/bundle/worker.mjs");
const wranglerConfigPath = path.join(cloudDir, "wrangler.jsonc");
const stage = resolveStage({ mode: "test", cwd: cloudDir }).stage;

const webHost = "app-staging.graceforseniors.com";
const apiHost = "api-staging.graceforseniors.com";
const localWebOrigin = `http://${webHost}`;
const localApiOrigin = `http://${apiHost}`;
const debugCertificate = "41:C2:73:72:4A:EA:BA:69:3F:1B:B0:91:A0:8B:E7:60:7E:75:AD:D8:A4:C4:19:9B:AF:69:50:0C:3A:89:C0:64";

const fixtureAssetsDir = fs.mkdtempSync(path.join(os.tmpdir(), "grace-cloud-workerd-assets-"));
fs.writeFileSync(path.join(fixtureAssetsDir, "index.html"), "<!doctype html><div id=\"root\">Grace</div>\n");
fs.writeFileSync(path.join(fixtureAssetsDir, "return-to-app.html"), "<!doctype html>template\n");

interface RawWrangler {
  readonly compatibility_date: string;
  readonly compatibility_flags: readonly string[];
  readonly env: {
    readonly staging: {
      readonly vars: Readonly<Record<string, string>>;
      readonly send_email: readonly { readonly allowed_sender_addresses?: readonly string[] }[];
    };
  };
}

const wrangler = JSON.parse(fs.readFileSync(wranglerConfigPath, "utf8")) as RawWrangler;

interface HttpResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
}

function requestWithHost(
  baseUrl: string,
  host: string,
  requestPath: string,
  method = "GET",
  extraHeaders: Readonly<Record<string, string>> = {},
  body?: string,
): Promise<HttpResult> {
  const parsed = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : 80,
        path: requestPath,
        method,
        headers: { host, ...extraHeaders },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

async function startDatabase() {
  const binaries = execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim();
  const run = (name: string, args: string[]) => execFileSync(path.join(binaries, name), args, { encoding: "utf8" }).trim();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "grace-workerd-postgres-"));
  const data = path.join(directory, "data");
  let started = false;
  function close() {
    try {
      if (started) run("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  }
  try {
    run("initdb", ["-D", data, "--no-sync", "--auth=trust", "--username=postgres"]);
    const reserved = net.createServer().listen(0, "127.0.0.1");
    await new Promise<void>((resolve, reject) => reserved.once("listening", resolve).once("error", reject));
    const address = reserved.address();
    await new Promise<void>((resolve, reject) => reserved.close((error) => error ? reject(error) : resolve()));
    if (!address || typeof address === "string") throw new Error("PostgreSQL needs a loopback TCP port");
    const port = address.port;
    run("pg_ctl", ["-D", data, "-l", path.join(directory, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`, "-w", "start"]);
    started = true;
    const sql = (statement: string) => run("psql", ["-XAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-c", statement]);
    const identity = wrangler.env.staging.vars.CLOUD_IDENTITY_DIGEST;
    if (!identity || !/^[a-f0-9]{64}$/.test(identity)) throw new Error("Invalid staging database identity");
    sql(`CREATE SEQUENCE health_identity_reads;
      CREATE VIEW cloud_identity AS
      SELECT true AS singleton, '${identity}'::text AS digest, 'staging'::text AS environment
      WHERE nextval('health_identity_reads') > 0`);
    return {
      origin: { scheme: "postgres", host: "127.0.0.1", port, user: "postgres", database: "postgres", password: Redacted.make("fixture") } as const,
      url: `postgres://postgres@127.0.0.1:${port}/postgres`,
      sql,
      reads: () => Number(sql("SELECT CASE WHEN is_called THEN last_value ELSE 0 END FROM health_identity_reads")),
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

const GraceCloudWorkerdStack = Alchemy.Stack(
  "GraceCloudWorkerdTest",
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const { origin } = yield* database;
    const yt = yield* youtubeEmu;
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connection("Hyperdrive", { origin, dev: { ...origin, sslmode: "disable" } });
    const assets = hashAssetDirectory(fixtureAssetsDir);
    const signInEmail = yield* Cloudflare.Email.SendEmail("SIGN_IN_EMAIL", {
      allowedSenderAddresses: [...(wrangler.env.staging.send_email[0]?.allowed_sender_addresses ?? ["signin@auth.graceforseniors.com"])],
    });
    const worker = yield* Cloudflare.Worker("GraceCloud", {
      main: workerBundlePath,
      bundle: false,
      compatibility: {
        date: wrangler.compatibility_date > "2026-11-02" ? "2026-11-02" : wrangler.compatibility_date,
        flags: [...wrangler.compatibility_flags],
      },
      workersDev: true,
      assets: {
        directory: assets.directory,
        hash: assets.hash,
        htmlHandling: "none",
        notFoundHandling: "single-page-application",
        runWorkerFirst: true,
      },
      env: {
        ...wrangler.env.staging.vars,
        WEB_ORIGIN: localWebOrigin,
        PUBLIC_API_ORIGIN: localApiOrigin,
        YOUTUBE_API_KEY: "workerd-yt-test-key",
        YOUTUBE_API_BASE_URL: `${yt.origin}/youtube/v3`,
        HYPERDRIVE: hyperdrive,
        AI: Cloudflare.Workers.AI(),
        SIGN_IN_EMAIL: signInEmail,
      },
    });
    return { url: worker.url, assetHash: assets.hash };
  }),
);

const { test, beforeAll, afterAll, deploy, destroy } = Test.make({
  providers: Cloudflare.providers(),
  dev: true,
  stage,
});

const database = beforeAll(Effect.promise(startDatabase));
const youtubeEmu = beforeAll(Effect.promise(async () => (await loadYoutubeEmulator()).createYoutubeEmulator()));
const stack = beforeAll(deploy(GraceCloudWorkerdStack));
afterAll(
  Effect.gen(function* () {
    const pg = yield* database;
    const yt = yield* youtubeEmu;
    yield* destroy(GraceCloudWorkerdStack).pipe(
      Effect.ensuring(Effect.promise(() => (yt ? yt.stop() : Promise.resolve()))),
      Effect.ensuring(Effect.sync(() => pg?.close())),
    );
    fs.rmSync(fixtureAssetsDir, { recursive: true, force: true });
  }),
);

test("boots Grace Cloud in local workerd and serves assetlinks, SPA assets, CSP, and template blocks", Effect.gen(function* () {
  const outputs = yield* stack;
  expect(outputs?.url).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):/);
  const url = outputs?.url;
  if (!url) throw new Error("Missing local workerd URL");

  const assetLinks = yield* Effect.promise(() => requestWithHost(url, webHost, "/.well-known/assetlinks.json"));
  expect(assetLinks.status).toBe(200);
  expect(JSON.parse(assetLinks.body)).toEqual([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "technology.graceful.grace",
        sha256_cert_fingerprints: [debugCertificate],
      },
    },
  ]);

  const rootPage = yield* Effect.promise(() => requestWithHost(url, webHost, "/"));
  expect(rootPage.status).toBe(200);
  expect(rootPage.body).toContain("Grace");

  const approval = yield* Effect.promise(() => requestWithHost(url, webHost, "/android/passwords/approve"));
  expect(approval.status).toBe(200);
  expect(approval.headers["referrer-policy"]).toBe("no-referrer");
  expect(approval.headers["cache-control"]).toBe("no-store, no-transform");
  expect(String(approval.headers["content-security-policy"])).toContain(`connect-src 'self' ${localApiOrigin}`);

  const rawTemplate = yield* Effect.promise(() => requestWithHost(url, webHost, "/return-to-app.html"));
  expect(rawTemplate.status).toBe(404);

  const encodedTemplate = yield* Effect.promise(() => requestWithHost(url, webHost, "/%72eturn-to-app.html"));
  expect(encodedTemplate.status).toBe(404);

  const apiTemplate = yield* Effect.promise(() => requestWithHost(url, apiHost, "/checkout-outcome.paid.html"));
  expect(apiTemplate.status).toBe(404);

  const unknownOrigin = yield* Effect.promise(() => requestWithHost(url, "foreign.example.test", "/"));
  expect(unknownOrigin.status).toBe(404);

  for (const host of [apiHost, webHost]) {
    const enclave = yield* Effect.promise(() => requestWithHost(url, host, "/api/product/enclave/health"));
    expect(enclave.status).toBe(403);
  }

  const pg = yield* database;
  const reads = pg.reads();
  const health = yield* Effect.promise(() => requestWithHost(url, apiHost, "/api/health"));
  expect(health.status).toBe(503);
  expect(pg.reads()).toBeGreaterThan(reads);
}));

test('serves YouTube browse, search, CORS preflight, quota handling, and history auth in local workerd (spec/cloud/index.md, "Story: Keep YouTube API credentials secret at the cloud gateway"; spec/app/videos.md, "Story: Find, watch, and revisit YouTube videos")', Effect.gen(function* () {
  const outputs = yield* stack;
  const url = outputs?.url;
  if (!url) throw new Error("Missing local workerd URL");

  const browse = yield* Effect.promise(() =>
    requestWithHost(url, apiHost, "/api/product/videos/browse?topic=music", "GET", { origin: localWebOrigin }),
  );
  expect(browse.status).toBe(200);
  expect(browse.headers["access-control-allow-origin"]).toBe(localWebOrigin);
  expect(browse.body).not.toContain("workerd-yt-test-key");
  const browseJson = JSON.parse(browse.body) as { readonly topic: string; readonly items: readonly { readonly id: string }[] };
  expect(browseJson.topic).toBe("music");
  expect(browseJson.items.some((item) => item.id === "yt-music-1")).toBe(true);
  expect(browseJson.items.some((item) => item.id === "yt-blocked-music")).toBe(false);

  const search = yield* Effect.promise(() =>
    requestWithHost(url, apiHost, "/api/product/videos/search?q=gardening", "GET", { origin: localWebOrigin }),
  );
  expect(search.status).toBe(200);
  const searchJson = JSON.parse(search.body) as { readonly query: string; readonly items: readonly { readonly id: string }[] };
  expect(searchJson.query).toBe("gardening");
  expect(searchJson.items.some((item) => item.id === "yt-garden-1")).toBe(true);
  expect(searchJson.items.some((item) => item.id === "yt-blocked-garden")).toBe(false);

  const quota = yield* Effect.promise(() =>
    requestWithHost(url, apiHost, "/api/product/videos/search?q=__quota__", "GET", { origin: localWebOrigin }),
  );
  expect(quota.status).toBe(429);
  expect(JSON.parse(quota.body)).toEqual({ error: "youtube_quota_exceeded" });

  const preflight = yield* Effect.promise(() =>
    requestWithHost(url, apiHost, "/api/product/videos/history", "OPTIONS", {
      origin: localWebOrigin,
      "access-control-request-method": "DELETE",
    }),
  );
  expect(preflight.status).toBe(204);
  expect(preflight.headers["access-control-allow-origin"]).toBe(localWebOrigin);
  expect(preflight.headers["access-control-allow-methods"]).toBe("DELETE");

  const unauthHistory = yield* Effect.promise(() =>
    requestWithHost(
      url,
      apiHost,
      "/api/product/videos/history",
      "POST",
      { origin: localWebOrigin, "content-type": "application/json" },
      JSON.stringify({ id: "yt-music-1", title: "Evening Piano" }),
    ),
  );
  expect(unauthHistory.status).toBe(401);
  expect(unauthHistory.headers["access-control-allow-origin"]).toBe(localWebOrigin);
}));

test('retire prepaid speech and chat after preserving each account’s receipts (spec/app/conversation.md, "Story: Talk with Grace through her cloud voice")', Effect.scoped(Effect.gen(function* () {
  const pg = yield* database;
  const { CLOUD_IDENTITY_DIGEST: digest, PUBLIC_API_ORIGIN, WEB_ORIGIN } = wrangler.env.staging.vars;
  if (!digest || !PUBLIC_API_ORIGIN || !WEB_ORIGIN) throw new Error("Missing staging bindings");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "grace-replay-cache-"));
  const socket = path.join(directory, "redis.sock");
  const redis = spawn("redis-server", ["--dir", directory, "--save", "", "--appendonly", "no", "--port", "0", "--unixsocket", socket], { stdio: ["ignore", "pipe", "inherit"] });
  const closed = once(redis, "close");
  yield* Effect.addFinalizer(() => Effect.promise(async () => {
    redis.kill();
    await closed.finally(() => fs.rmSync(directory, { recursive: true, force: true }));
  }));
  yield* Effect.promise(async () => {
    let available = "";
    for await (const line of redis.stdout.iterator({ destroyOnReturn: false })) {
      available += String(line);
      if (/ready to accept connections/i.test(available)) return;
    }
    throw new Error("Redis stopped before accepting connections");
  });
  const location = inferenceCacheFor({ CLOUD_PROFILE: fs.readFileSync(path.join(cloudDir, "profile.json"), "utf8"), CLOUD_ENVIRONMENT: "staging", CLOUD_IDENTITY_DIGEST: digest,
    PUBLIC_API_ORIGIN, WEB_ORIGIN, INFERENCE_CACHE_URL: "http://127.0.0.1", INFERENCE_CACHE_TOKEN: "fixture" });
  if (!location) throw new Error("Missing cache namespace");
  const cache: InferenceCache = { ...location, async command(args) {
    const result = execFileSync("redis-cli", ["-s", socket, "--json", ...args.map(String)], { encoding: "utf8" });
    return JSON.parse(result) as unknown;
  } };
  const namespace = `{admission:${digest}}:`;
  const digestOf = (id: string) => createHash("sha256").update(id).digest("hex");
  const hello = digestOf("hello");
  const speak = digestOf("speak");
  const retry = digestOf("retry");
  const requests = `${namespace}request:customer:`;
  pg.sql(`CREATE TABLE cached_admission_cutover(singleton boolean PRIMARY KEY, epoch text, sealed boolean);
    CREATE TABLE cached_service_tickets(hold_key text PRIMARY KEY,organization_id text,service text,request_fingerprint text,receipt text,reconciled_at bigint,cache_pruned_at bigint);
    INSERT INTO cached_admission_cutover VALUES (true,'epoch-a',true);
    INSERT INTO cached_service_tickets VALUES ('a','customer','chat','${requests}chat:${hello}','{"kind":"known","actual":9}',1,1),
      ('b','customer','tts','${requests}tts:${speak}','{"kind":"release"}',NULL,NULL),
      ('c','customer','stt','${namespace}speech:session:6d4cfe57-163f-445d-a55e-1cb07e213d9c:1:stt','{"kind":"known","actual":4}',1,1)`);
  const redisMod = yield* Effect.promise(() => loadRedisRestEmulator());
  const rest = yield* Effect.acquireRelease(
    Effect.promise(() => redisMod.createRedisRestEmulator({ token: "fixture", execute: (args) => cache.command(args) })),
    (emulator) => Effect.promise(() => emulator.stop()),
  );
  const restControl = createEmulatorControlClient(rest.origin);
  const inventory = path.join(directory, "receipt-keys");
  const marker = namespace + "inventory:epoch-a:paused";
  fs.writeFileSync(inventory, [marker + ":begin", requests + "tts:" + retry, marker + ":complete", ""].join("\n"), { mode: 0o600 });
  const cutover = (...args: readonly string[]) => promisify(execFile)(process.execPath, ["dist/src/migrate.js", ...args], {
    cwd: cloudDir, env: { ...process.env, CLOUD_ENVIRONMENT: "staging", DATABASE_URL: pg.url,
      INFERENCE_CACHE_REST_URL: rest.origin, INFERENCE_CACHE_REST_TOKEN: "fixture" },
  });
  yield* Effect.promise(() => cache.command(["SET", namespace + "ledger", "epoch-a"]));
  yield* Effect.promise(() => cache.command(["SET", namespace + "sealed", "epoch-a"]));
  yield* Effect.promise(() => cache.command(["SET", requests + "tts:" + retry, "historical-repeat"]));
  const pause = () => cutover("--pause-prepaid-tickets");
  const retire = () => cutover("--retire-prepaid-tickets", inventory);
  yield* Effect.promise(() => expect(pause()).rejects.toThrow());
  expect(yield* Effect.promise(() => cache.command(["GET", namespace + "ledger"]))).toBe("epoch-a");
  pg.sql("UPDATE cached_service_tickets SET reconciled_at=1,cache_pruned_at=1 WHERE hold_key='b'");
  yield* Effect.promise(() => expect(retire()).rejects.toThrow());
  yield* Effect.promise(() => cache.command(["SET", namespace + "ledger", "later-epoch"]));
  yield* Effect.promise(() => expect(pause()).rejects.toThrow());
  const late = "INSERT INTO cached_service_tickets(hold_key,organization_id,service) VALUES ('late','customer','chat')";
  pg.sql("BEGIN; " + late + "; ROLLBACK");
  yield* Effect.promise(() => cache.command(["SET", namespace + "ledger", "epoch-a"]));
  yield* Effect.promise(() => redisMod.armRedisCommandFault(rest.origin, { command: "EVAL", status: 503, remaining: 1 }));
  yield* Effect.promise(() => expect(pause()).rejects.toThrow());
  expect(() => pg.sql(late)).toThrow();
  yield* Effect.promise(pause);
  yield* Effect.promise(pause);
  expect(pg.sql("SELECT sealed FROM cached_admission_cutover")).toBe("t");
  expect(yield* Effect.promise(() => cache.command(["MGET", namespace + "ledger", namespace + "sealed", namespace + "retired-ledger"]))).toEqual([null, null, "epoch-a"]);
  yield* Effect.promise(retire);
  expect(pg.sql("SELECT count(*) FROM cached_service_tickets WHERE reconciled_at IS NOT NULL")).toBe("3");
  const retiredEpoch = pg.sql("SELECT epoch FROM cached_admission_cutover");
  expect(retiredEpoch).not.toBe("epoch-a");
  yield* Effect.promise(() => cache.command(["SET", namespace + "sealed", retiredEpoch]));
  expect(() => pg.sql("UPDATE cached_admission_cutover SET sealed=true")).toThrow();
  const activate = "if redis.call('GET',KEYS[1]..'sealed') ~= ARGV[1] then return 0 end redis.call('SET',KEYS[1]..'ledger',ARGV[1]); return 1";
  expect(yield* Effect.promise(() => cache.command(["EVAL", activate, 1, namespace, "epoch-a"]))).toBe(0);
  yield* Effect.promise(retire);
  expect(yield* Effect.promise(() => cache.command(["GET", namespace + "ledger"]))).toBeNull();
  expect(yield* Effect.promise(() => cache.command(["HGET", legacyInferenceReplayKey(cache, "customer", "inference"), hello]))).toBe("chargeable");
  expect(yield* Effect.promise(() => cache.command(["HMGET", legacyInferenceReplayKey(cache, "customer", "speech"), speak, retry]))).toEqual(["free", "chargeable"]);
  expect(yield* Effect.promise(() => cache.command(["EXISTS", legacyInferenceReplayKey(cache, "someone-else", "speech")]))).toBe(0);
  const recorded = yield* Effect.promise(() => restControl.requests({ method: "POST", path: "/" }));
  expect(recorded.length).toBeGreaterThan(0);
})), 150_000);
