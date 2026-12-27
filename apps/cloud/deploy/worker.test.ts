// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Approve a password backup in my browser"
import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { inferenceCacheFor, directInferenceReplayKey, type InferenceCache } from "@elizaos/cloud-worker";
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
import * as Logger from "effect/Logger";
import * as Redacted from "effect/Redacted";
import * as References from "effect/References";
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

function requestWithHost(baseUrl: string, host: string, requestPath: string, method = "GET"): Promise<HttpResult> {
  const parsed = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : 80,
        path: requestPath,
        method,
        headers: { host },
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
    sql(`CREATE ROLE cloud_worker LOGIN;
      CREATE SEQUENCE health_identity_reads;
      CREATE VIEW cloud_identity AS
      SELECT true AS singleton, '${identity}'::text AS digest, 'staging'::text AS environment
      WHERE nextval('health_identity_reads') > 0;
      CREATE TABLE device_grants(key text PRIMARY KEY, revision bigint NOT NULL, state jsonb NOT NULL);
      GRANT SELECT ON cloud_identity TO cloud_worker;
      GRANT USAGE ON SEQUENCE health_identity_reads TO cloud_worker;
      GRANT SELECT, UPDATE ON device_grants TO cloud_worker`);
    return {
      origin: { scheme: "postgres", host: "127.0.0.1", port, user: "cloud_worker", database: "postgres", password: Redacted.make("fixture") } as const,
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
    const { origin: { port: _port, ...server }, proxy } = yield* database;
    const origin = { ...server, port: proxy.port };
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

async function startStallingProxy(port: number) {
  const held = new Set<net.Socket>();
  let holds = 0;
  const server = net.createServer((client) => {
    client.on("error", () => client.destroy());
    if (holds > 0) {
      holds -= 1;
      held.add(client);
      client.resume();
      return;
    }
    const upstream = net.connect(port, "127.0.0.1");
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
    client.pipe(upstream).pipe(client);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The proxy needs a loopback TCP port");
  const release = () => { holds = 0; for (const socket of held) socket.destroy(); held.clear(); };
  return { port: address.port, hold: (count: number) => { holds = count; }, held: () => held.size, release, close: () => { release(); server.close(); } };
}

const database = beforeAll(Effect.promise(async () => {
  const pg = await startDatabase();
  return { ...pg, proxy: await startStallingProxy(pg.origin.port) };
}));
const stack = beforeAll(deploy(GraceCloudWorkerdStack));
afterAll(
  Effect.gen(function* () {
    const pg = yield* database;
    yield* destroy(GraceCloudWorkerdStack).pipe(Effect.ensuring(Effect.sync(() => { pg.proxy.close(); pg.close(); })));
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

// spec/cloud/index.md, "Grace Android completes email sign-in and manages its device credential"
test("the deployed Worker carries tablet sign-ins an earlier release stored under its own names, a page at a time", Effect.gen(function* () {
  const url = (yield* stack)?.url;
  if (!url) throw new Error("Missing local workerd URL");
  const pg = yield* database;
  const tick = () => Effect.promise(() => requestWithHost(url, apiHost, "/cdn-cgi/local/scheduled"));
  const stored = () => pg.sql("SELECT key || ' ' || revision || ' ' || state::text FROM device_grants WHERE key NOT LIKE 'many-%' ORDER BY key").split("\n");
  const earlier = () => Number(pg.sql("SELECT count(*) FROM device_grants WHERE state->'phase'->>'tag' = 'LegacyActive' OR state->'origin'->>'tag' = 'LegacyGrant'"));
  const current = ['approved 4 {"phase": {"tag": "Active", "userId": "u1"}, "origin": {"tag": "ApprovedGrant"}}', 'waiting 1 {"phase": {"tag": "Pending"}, "origin": {"tag": "ApprovedGrant"}}'];
  pg.sql(`INSERT INTO device_grants VALUES
    ('approved', 4, '{"phase":{"tag":"Active","userId":"u1"},"origin":{"tag":"ApprovedGrant"}}'),
    ('earlier-both', 7, '{"phase":{"tag":"LegacyActive","userId":"u2","keyHash":"k2"},"origin":{"tag":"LegacyGrant","at":3},"clientId":"grace"}'),
    ('earlier-origin', 2, '{"phase":{"tag":"Active","userId":"u3"},"origin":{"tag":"LegacyGrant"}}'),
    ('waiting', 1, '{"phase":{"tag":"Pending"},"origin":{"tag":"ApprovedGrant"}}')`);
  yield* tick();
  const carried = [
    current[0],
    'earlier-both 8 {"phase": {"tag": "ImportedActive", "userId": "u2", "keyHash": "k2"}, "origin": {"at": 3, "tag": "ImportedGrant"}, "clientId": "grace"}',
    'earlier-origin 3 {"phase": {"tag": "Active", "userId": "u3"}, "origin": {"tag": "ImportedGrant"}}',
    current[1],
  ];
  expect(stored()).toEqual(carried);
  yield* tick();
  expect(stored()).toEqual(carried);

  pg.sql(`INSERT INTO device_grants SELECT 'many-' || n, 1, '{"phase":{"tag":"LegacyActive"},"origin":{"tag":"LegacyGrant"}}' FROM generate_series(1, 250) n`);
  yield* tick();
  expect(earlier()).toBe(50);
  yield* tick();
  expect(earlier()).toBe(0);
  expect(stored()).toEqual(carried);
}));

// spec/cloud/index.md, "Grace Android completes email sign-in and manages its device credential"
test("a database connection that never answers holds up neither the minute's other work nor the next minute", Effect.gen(function* () {
  const url = (yield* stack)?.url;
  if (!url) throw new Error("Missing local workerd URL");
  const pg = yield* database;
  yield* Effect.addFinalizer(() => Effect.sync(() => pg.proxy.release()));
  const tick = () => requestWithHost(url, apiHost, "/cdn-cgi/local/scheduled");
  const reads = pg.reads();
  pg.proxy.hold(1);
  const oneHeld = tick();
  yield* Effect.promise(() => expect.poll(() => pg.reads(), { timeout: 20_000 }).toBeGreaterThan(reads));
  expect(pg.proxy.held()).toBe(1);
  yield* Effect.promise(() => oneHeld);

  pg.proxy.hold(Number.POSITIVE_INFINITY);
  expect((yield* Effect.promise(tick)).status).toBe(200);
  expect(pg.proxy.held()).toBeGreaterThan(1);
  pg.proxy.release();
  pg.sql(`INSERT INTO device_grants VALUES ('after-stall', 1, '{"phase":{"tag":"LegacyActive"},"origin":{"tag":"LegacyGrant"}}')`);
  yield* Effect.promise(tick);
  expect(pg.sql("SELECT state->'phase'->>'tag' FROM device_grants WHERE key = 'after-stall'")).toBe("ImportedActive");
}).pipe(Effect.scoped));

// spec/cloud/index.md, "Grace Android completes email sign-in and manages its device credential"
test("a rewriting that cannot succeed is logged with its cause and without the database address", Effect.gen(function* () {
  const pg = yield* database;
  const { keepEarlierTabletsSignedIn } = yield* Effect.promise(async () =>
    await import(pathToFileURL(path.join(cloudDir, "dist/src/importedGrants.js")).href) as { keepEarlierTabletsSignedIn: (env: Record<string, unknown>) => Effect.Effect<void> });
  const { CLOUD_IDENTITY_DIGEST, CLOUD_ENVIRONMENT } = wrangler.env.staging.vars;
  const env = { CLOUD_IDENTITY_DIGEST, CLOUD_ENVIRONMENT, DATABASE_URL: `postgres://cloud_worker:fixture@127.0.0.1:${pg.origin.port}/postgres` };
  const logged = (bindings: Record<string, unknown>) => Effect.gen(function* () {
    const entries: unknown[] = [];
    const capture = Logger.make(({ logLevel, message, fiber }) => { entries.push([logLevel, message, fiber.getRef(References.CurrentLogAnnotations)]); });
    yield* keepEarlierTabletsSignedIn(bindings).pipe(Effect.provide(Logger.layer([capture])));
    return entries;
  });
  const refused = (facts: Record<string, string>) => [["Error", ["Tablet sign-ins from an earlier release were not carried"], facts]];
  expect(yield* logged(env)).toEqual([]);
  expect(yield* logged({ ...env, CLOUD_IDENTITY_DIGEST: "0".repeat(64) })).toEqual(refused({ problem: "the database is not this environment's" }));
  expect(yield* logged({ ...env, DATABASE_URL: undefined })).toEqual(refused({ problem: "no database is configured" }));
  pg.sql("REVOKE UPDATE ON device_grants FROM cloud_worker");
  yield* Effect.addFinalizer(() => Effect.sync(() => pg.sql("GRANT UPDATE ON device_grants TO cloud_worker")));
  expect(yield* logged(env)).toEqual(refused({ problem: "the database refused", operation: "query", code: "42501" }));
}).pipe(Effect.scoped));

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
  const archived = digestOf("archived");
  const requests = `${namespace}request:customer:`;
  const earlierArchive = `${cache.prefix}legacy:replay:customer:`;
  yield* Effect.promise(() => cache.command(["HSET", earlierArchive + "inference", archived, "chargeable", hello, "chargeable"]));
  yield* Effect.promise(() => cache.command(["HSET", earlierArchive + "speech", archived, "free"]));
  pg.sql(`CREATE TABLE organizations(id text PRIMARY KEY);
    INSERT INTO organizations VALUES ('customer'),('someone-else');
    CREATE TABLE cached_admission_cutover(singleton boolean PRIMARY KEY, epoch text, sealed boolean);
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
  expect(yield* Effect.promise(() => cache.command(["HMGET", directInferenceReplayKey(cache, "customer", "inference"), hello, archived]))).toEqual(["chargeable", "chargeable"]);
  expect(yield* Effect.promise(() => cache.command(["HMGET", directInferenceReplayKey(cache, "customer", "speech"), speak, retry, archived]))).toEqual(["free", "chargeable", "free"]);
  expect(yield* Effect.promise(() => cache.command(["EXISTS", directInferenceReplayKey(cache, "someone-else", "speech")]))).toBe(0);
  const recorded = yield* Effect.promise(() => restControl.requests({ method: "POST", path: "/" }));
  expect(recorded.length).toBeGreaterThan(0);
})), 150_000);
