import { execFile, execFileSync, spawn, type ChildProcessByStdio } from "node:child_process";
import crypto, { X509Certificate } from "node:crypto";
import { once } from "node:events";
import fs, { closeSync, constants, cpSync, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import os, { tmpdir } from "node:os";
import path from "node:path";
import type { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { AuditLogService, auditLogLive, minRetentionDays, sentBy, type ChainedAuditRecord } from "@repo/shared";
import { Effect } from "effect";
import * as Redacted from "effect/Redacted";
import { describe, expect, test, vi } from "vitest";
import { buildTokenProject } from "vibestack/design/project";
import { auditExternalServices } from "vibestack/emulate";
import {
  BILLWORLD_SITE_CATALOG,
  FLEET_SHOWCASE_CATALOG,
  REDDIT_USER_ACCOUNT,
  SHOPPING_CUSTOMER_ACCOUNT,
  SHOWCASE_CATEGORY_ORDER,
  WEBARENA_UPSTREAM_REVISION,
  approveExternalMobilePush,
  buildFfconcatManifest,
  buildLlmAuditDocument,
  buildNaturalSeniorPrompt,
  buildShowcaseManifest,
  buildWebArenaCredentials,
  canonicalDrManifestPayload,
  checkFfmpegAvailable,
  classifyVisibleGracePrompt,
  commands,
  containsSecretLeak,
  createClairicCompletionExtractor,
  createCloudflareClient,
  createDesktopFilesStore,
  createDesktopVaultStore,
  createLoopbackTlsCert,
  createWallClockVideoRecorder,
  defaultWranglerConfigPaths,
  defineCommand,
  describeWebArenaSiteName,
  encodeFramesToMp4,
  extractStrictChatAnswerFields,
  extractStrictWebArenaAnswer,
  fetchLatestSmsCode,
  findBillworldSite,
  generatePrototypeTokensCss,
  llmApiKey,
  loadWorkspaceTokens,
  normalizeFrameHeaders,
  parseFontsourceFaces,
  parseWranglerOAuthToml,
  probeVideo,
  redactPii,
  renderShowcaseGalleryHtml,
  resolveCloudflareClefModel,
  resolveCloudflareCredentials,
  resolveFontPackageDir,
  resolveLlmConfig,
  resolveShowcaseCategory,
  runCli,
  runPrototypeSync,
  sameSiteOrigin,
  scaledDwellMs,
  selectWebArenaSeniorFlows,
  startAppSimHost,
  startLoopbackTlsProxy,
  startWebArenaSiteCluster,
  transcodeWebmToMp4,
  updateLlmAuditWithGrade,
  validateVideoProbe,
  verifyTaskReviewCard,
  writeLlmAuditFile,
  writeShowcaseGallery,
  type CliIo,
  type DrRestoreManifest,
  type GraceUiSnapshot,
  type PrototypeSyncReport,
  type UnsignedDrRestoreManifest,
} from "../src/index.ts";
import { CAMILLA_CHANGED, buildPrototype, checkBytes, firstDifference, layerStyle, protoPaths, readCamilla, readLayerSources } from "../src/commands/proto.ts";
import { resolveGraceCloudLlmUpstream } from "../src/lib/app-sim-emulators.ts";
import { readGraceUiSnapshot, respondToVisibleGracePrompt, runAppSimWalkthrough } from "../src/lib/app-sim-runner.ts";
import { assertElizaWalkthroughAvailable, isWalkthroughOutcomeOk, loadPlaywright, sanitizeVideoBasename } from "../src/lib/walkthrough-runner.ts";
import { buildGalleryFromReports, runEntryId, shouldIncludeWebArenaSuite } from "../src/commands/benchmark.ts";
import { showCapacitor } from "../src/commands/device.ts";
import { executeLiveEnclaveShred } from "../src/commands/privacy.ts";
import { resolveTourAppsConnected } from "../src/commands/tour.ts";
import { parseVerifyLiveStage } from "../src/commands/verify-live.ts";
import { assertElizaBrowserSourcesAvailable, createDesktopPrivateViewController } from "../src/lib/app-sim-host.ts";
import { readSource, serve } from "../src/tour/apps.ts";
import { playVideo, stillProblem } from "../src/tour/footage.ts";
import { launchBrowser, morningZone, recordTake } from "../src/tour/recorder.ts";
import { devices, scenes, type Expectation, type Scene, type Step, type Steps, type Target } from "../src/tour/scenes.ts";

type BenchmarkPage = Parameters<typeof readGraceUiSnapshot>[0];

const templateRoot = path.resolve(import.meta.dirname, "../../..");
const TAKES_AT_ONCE = 8;
const mainPath = path.resolve(import.meta.dirname, "../src/main.ts");

function createRecorder(): { readonly io: CliIo; readonly out: () => string; readonly err: () => string } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    io: {
      writeOut: (text) => {
        stdout.push(text);
      },
      writeErr: (text) => {
        stderr.push(text);
      },
    },
    out: () => stdout.join(""),
    err: () => stderr.join(""),
  };
}

function parseJson(raw: string): unknown {
  return JSON.parse(raw) as unknown;
}

const git = (cwd: string, ...args: readonly string[]) => promisify(execFile)("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "protocol.file.allow=always", ...args], { cwd });

async function commitAll(cwd: string, message: string): Promise<string> {
  await git(cwd, "add", "-A");
  await git(cwd, "commit", "-q", "--allow-empty", "-m", message);
  return (await git(cwd, "rev-parse", "HEAD")).stdout.trim();
}

async function tourProject(dir: string): Promise<void> {
  const write = (file: string, body: string, mode?: number) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body, mode === undefined ? {} : { mode });
  };
  write(".gitignore", "node_modules\ndist\n");
  for (const name of ["shared", "platform", "concierge"]) {
    write(`packages/${name}/src.js`, "export {}");
    write(`packages/${name}/dist/src.js`, "export {}");
    write(`packages/${name}/gen/model.ts`, "export {}");
    write(`packages/${name}/node_modules/.bin/vibelang`, `#!/usr/bin/env node
      const out = process.argv.at(-1);
      require("node:fs").mkdirSync(out, { recursive: true });
      require("node:fs").copyFileSync("src.js", out + "/src.js");`, 0o755);
  }
  write("packages/design-system/generated/tokens.css", "");
  for (const [name, body] of [
    ["app", '<nav aria-label="Rail"><button aria-current="page">Page 1</button></nav>'],
    ["companion", '<nav aria-label="Companion navigation"><button aria-current="page">Home</button></nav><p>Not connected to a household yet.</p>'],
  ] as const) {
    write(`apps/${name}/index.html`, `<!doctype html><meta name="viewport" content="width=device-width">${body}`);
    write(`apps/${name}/gen/model.ts`, "export {}");
    write(`apps/${name}/node_modules/vite/bin/vite.js`, `
      const fs = require("node:fs");
      const out = process.argv[process.argv.indexOf("--outDir") + 1];
      fs.mkdirSync(out, { recursive: true });
      if (Object.keys(process.env).some((name) => name.startsWith("VITE_"))) throw new Error("built with VITE_ settings");
      fs.copyFileSync("index.html", out + "/index.html");`);
  }
  await git(dir, "init", "-q");
  await commitAll(dir, "project");
}

async function runRecorded(argv: readonly string[], rootDir = templateRoot, cwd = templateRoot) {
  const recorder = createRecorder();
  const exitCode = await runCli({ argv, commands, rootDir, cwd, io: recorder.io });
  return { exitCode, out: recorder.out(), err: recorder.err() };
}

function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "grace-cli-test-"));
  return fn(dir).finally(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

function discoverExpectedWorkspacePackages(rootDir: string): readonly string[] {
  const dirs: string[] = [];
  for (const container of ["apps", "packages"] as const) {
    const dir = path.join(rootDir, container);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) dirs.push(`${container}/${entry.name}`);
    }
  }
  const names: string[] = [];
  for (const rel of dirs.sort((a, b) => a.localeCompare(b))) {
    const manifestPath = path.join(rootDir, rel, "package.json");
    if (!fs.existsSync(manifestPath)) continue;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { readonly name?: string };
    names.push(typeof manifest.name === "string" && manifest.name.length > 0 ? manifest.name : rel);
  }
  return names;
}

function signDrManifest(
  unsigned: UnsignedDrRestoreManifest,
  privateKey: crypto.KeyObject,
): DrRestoreManifest {
  const signatureHex = crypto
    .sign(null, Buffer.from(canonicalDrManifestPayload(unsigned), "utf8"), privateKey)
    .toString("hex");
  return { ...unsigned, signatureHex };
}

async function createSampleAuditChain(): Promise<{
  readonly records: readonly ChainedAuditRecord[];
  readonly merkleRootHex: string;
}> {
  const program = Effect.gen(function* () {
    const audit = yield* AuditLogService;
    yield* audit.append({
      householdId: "hh_101",
      category: "Phi",
      resultKind: "AllowAudit",
      actionCode: "phi.read.profile",
      by: sentBy("AuditPrimaryCaregiver"),
    });
    yield* audit.append({
      householdId: "hh_101",
      category: "Vault",
      resultKind: "AllowAudit",
      actionCode: "vault.envelope.grant",
      by: sentBy("AuditPrimaryCaregiver"),
    });
    yield* audit.append({
      householdId: "hh_101",
      category: "RemoteControl",
      resultKind: "AllowAudit",
      actionCode: "remote.kill",
      by: sentBy("AuditSenior"),
    });
    const sealed = yield* audit.sealBatch(sentBy("AuditEnclaveService"));
    const records = yield* audit.chain();
    return { records, merkleRootHex: sealed.merkleRootHex };
  });
  return Effect.runPromise(Effect.provide(program, auditLogLive()));
}

function requestLoopbackHttps(args: {
  readonly url: string;
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}): Promise<{ readonly status: number; readonly headers: http.IncomingHttpHeaders; readonly body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      args.url,
      {
        method: args.method ?? "GET",
        headers: args.headers,
        ca: createLoopbackTlsCert("127.0.0.1").cert,
      },
      (res) => {
        void (async () => {
          const parts: Buffer[] = [];
          for await (const chunk of res) {
            parts.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(parts).toString("utf8"),
          });
        })().catch(reject);
      },
    );
    req.on("error", reject);
    if (args.body !== undefined) req.write(args.body);
    req.end();
  });
}

function makeUiSnapshot(overrides: Partial<GraceUiSnapshot> = {}): GraceUiSnapshot {
  return {
    graceBusy: false,
    messages: [],
    answerChips: [],
    hasCommitmentCard: false,
    commitmentText: "",
    hasTaskProblem: false,
    hasOutcomeCard: false,
    outcomeText: "",
    websiteDialog: null,
    iframeSignals: {
      hasCaptcha: false,
      hasPasswordInput: false,
      hasOtpInput: false,
      hasMbiInput: false,
      hasBankInput: false,
      hasCardInput: false,
      hasFileInput: false,
      url: "https://127.0.0.1:4101/",
    },
    ...overrides,
  };
}

describe("project CLI", () => {
  test("lists registered commands in human and JSON help output", async () => {
    const human = await runRecorded(["--help"]);
    expect(human.exitCode).toBe(0);
    expect(human.out).toContain("Usage: pnpm cli <command> [options]");
    const names = [
      "status",
      "deploy",
      "device",
      "verify-live",
      "walkthrough",
      "benchmark",
      "audit",
      "dr",
      "privacy",
      "enclave",
      "tour",
      "companion",
      "proto",
      "prototype-sync",
      "emulate",
      "qa",
    ];
    for (const name of names) expect(human.out).toContain(name);

    const structured = await runRecorded(["help", "--json"]);
    expect(structured.exitCode).toBe(0);
    const helpPayload = parseJson(structured.out) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: { readonly commands: readonly { readonly name: string }[] };
    };
    expect(helpPayload.ok).toBe(true);
    expect(helpPayload.command).toBe("help");
    expect(helpPayload.data.commands.map((cmd) => cmd.name)).toEqual(names);

    const single = await runRecorded(["status", "--help", "--json"]);
    expect(single.exitCode).toBe(0);
    expect(parseJson(single.out)).toEqual({
      ok: true,
      command: "help",
      data: {
        name: "status",
        summary: "Inspect workspace packages, specs, and generated outputs",
        usage: "pnpm cli status [--package <name|path>] [--json]",
        flags: {
          package: {
            kind: "string",
            short: "p",
            description: "Filter to one workspace package by name or relative path",
          },
        },
      },
    });
  });

  test("status inspects workspace packages and specs and supports filtering", async () => {
    const all = await runRecorded(["status", "--json"]);
    expect(all.exitCode).toBe(0);
    const parsed = parseJson(all.out) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly project: string;
        readonly specs: readonly string[];
        readonly packages: readonly { readonly name: string; readonly path: string }[];
      };
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.command).toBe("status");
    expect(parsed.data.specs).toContain("spec/index.md");
    const packageNames = parsed.data.packages.map((pkg) => pkg.name);
    expect(packageNames).toEqual(discoverExpectedWorkspacePackages(templateRoot));
    expect(packageNames).toEqual(
      expect.arrayContaining([
        "@repo/app",
        "@grace/cloud",
        "@repo/cli",
        "@repo/design-system",
        "@repo/platform",
        "@repo/shared",
        "@repo/ui",
      ]),
    );
    expect(packageNames).not.toContain("vibestack-studio");

    const filtered = await runRecorded(["status", "-p", "@repo/app", "--json"]);
    expect(filtered.exitCode).toBe(0);
    const filteredParsed = parseJson(filtered.out) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly packages: readonly { readonly name: string; readonly path: string }[];
      };
    };
    expect(filteredParsed.ok).toBe(true);
    expect(filteredParsed.command).toBe("status");
    expect(filteredParsed.data.packages.map((pkg) => ({ name: pkg.name, path: pkg.path }))).toEqual([
      { name: "@repo/app", path: "apps/app" },
    ]);

    const missing = await runRecorded(["status", "--package", "@repo/missing", "--json"]);
    expect(missing.exitCode).toBe(1);
    const missingParsed = parseJson(missing.out) as { readonly ok: boolean; readonly command: string; readonly error: string };
    expect(missingParsed.ok).toBe(false);
    expect(missingParsed.command).toBe("status");
    expect(missingParsed.error).toContain("@repo/missing");

    const empty = await runRecorded(["status", "--package", "", "--json"]);
    expect(empty.exitCode).toBe(1);
    const emptyParsed = parseJson(empty.out) as { readonly ok: boolean; readonly command: string; readonly error: string };
    expect(emptyParsed.ok).toBe(false);
    expect(emptyParsed.command).toBe("status");
    expect(emptyParsed.error).toContain('Unknown workspace package ""');
  });

  test("returns exit code 2 on unknown commands and unknown flags", async () => {
    const unknownCmd = await runRecorded(["nope"]);
    expect(unknownCmd.exitCode).toBe(2);
    expect(unknownCmd.err).toContain('Unknown command "nope"');

    const unknownFlag = await runRecorded(["status", "--bogus", "--json"]);
    expect(unknownFlag.exitCode).toBe(2);
    expect(parseJson(unknownFlag.out)).toMatchObject({
      ok: false,
      command: "status",
    });

    const failing = defineCommand({
      name: "boom",
      summary: "Throws at runtime",
      run: () => {
        throw new Error("corrupt state");
      },
    });

    const textFailure = createRecorder();
    expect(await runCli({ argv: ["boom"], commands: [failing], rootDir: templateRoot, cwd: templateRoot, io: textFailure.io })).toBe(1);
    expect(textFailure.err()).toBe("error: corrupt state\n");

    const jsonFailure = createRecorder();
    expect(await runCli({ argv: ["boom", "--json"], commands: [failing], rootDir: templateRoot, cwd: templateRoot, io: jsonFailure.io })).toBe(1);
    expect(parseJson(jsonFailure.out())).toEqual({
      ok: false,
      command: "boom",
      error: "corrupt state",
    });
  });

  test("defineCommand parses typed flags and positionals for custom levers", async () => {
    const custom = defineCommand({
      name: "echo",
      summary: "Echo input",
      flags: {
        upper: { kind: "boolean", short: "u", description: "Uppercase output" },
        prefix: { kind: "string", description: "Prefix text" },
      },
      run: ({ flags, positionals }) => {
        const joined = positionals.join(" ");
        const body = flags.upper ? joined.toUpperCase() : joined;
        const text = flags.prefix ? `${flags.prefix}:${body}` : body;
        return { ok: true, data: { text }, lines: [text] };
      },
    });

    const recorded = createRecorder();
    expect(await runCli({
      argv: ["echo", "-u", "--prefix", "ok", "hello", "world"],
      commands: [custom],
      rootDir: templateRoot,
      cwd: templateRoot,
      io: recorded.io,
    })).toBe(0);
    expect(recorded.out()).toBe("ok:HELLO WORLD\n");
  });

  test("audit verify-chain validates intact hash chains and rejects tampered or low-retention logs", async () => {
    await withTempDir(async (dir) => {
      const { records, merkleRootHex } = await createSampleAuditChain();
      const validFile = path.join(dir, "audit-valid.jsonl");
      fs.writeFileSync(validFile, `${records.map((entry) => JSON.stringify(entry)).join("\n")}\n`);

      const validJson = await runRecorded(["audit", "verify-chain", "--file", validFile, "--expected-root", merkleRootHex, "--json"], templateRoot, dir);
      expect(validJson.exitCode).toBe(0);
      expect(parseJson(validJson.out)).toEqual({
        ok: true,
        command: "audit",
        data: {
          ok: true,
          verifiedCount: 3,
          headHashHex: records[2]?.entryHashHex,
          merkleRootHex,
          expectedRootMatched: true,
          minRetentionDays,
        },
      });

      const humanPass = await runRecorded(["audit", "verify-chain", "--file", validFile], templateRoot, dir);
      expect(humanPass.exitCode).toBe(0);
      expect(humanPass.out).toContain("audit verify-chain: PASS");

      const wrongRoot = await runRecorded(["audit", "verify-chain", "--file", validFile, "--expected-root", "f".repeat(64), "--json"], templateRoot, dir);
      expect(wrongRoot.exitCode).toBe(1);
      expect(parseJson(wrongRoot.out)).toMatchObject({
        ok: false,
        command: "audit",
        data: {
          ok: false,
          verifiedCount: 3,
          expectedRootMatched: false,
          minRetentionDays,
          reason: "merkle_root_mismatch",
        },
      });

      const tamperedRecords = records.map((entry, idx) =>
        idx === 1 ? { ...entry, actionCode: "vault.tampered.read" } : entry,
      );
      const tamperedFile = path.join(dir, "audit-tampered.jsonl");
      fs.writeFileSync(tamperedFile, `${tamperedRecords.map((entry) => JSON.stringify(entry)).join("\n")}\n`);

      const tampered = await runRecorded(["audit", "verify-chain", "--file", tamperedFile, "--json"], templateRoot, dir);
      expect(tampered.exitCode).toBe(1);
      expect(parseJson(tampered.out)).toMatchObject({
        ok: false,
        command: "audit",
        data: {
          ok: false,
          verifiedCount: 1,
          brokenAtSeq: 2,
          reason: "entry_hash_mismatch",
          minRetentionDays,
        },
      });

      const shortRetentionFile = path.join(dir, "audit-short-retention.jsonl");
      const shortRetentionLines = records.map((entry, idx) =>
        idx === 0 ? { ...entry, retentionDays: 365 } : { ...entry, retentionDays: 2555 },
      );
      fs.writeFileSync(shortRetentionFile, `${shortRetentionLines.map((entry) => JSON.stringify(entry)).join("\n")}\n`);

      const shortRetention = await runRecorded(["audit", "verify-chain", "--file", shortRetentionFile, "--json"], templateRoot, dir);
      expect(shortRetention.exitCode).toBe(1);
      expect(parseJson(shortRetention.out)).toMatchObject({
        ok: false,
        command: "audit",
        data: {
          ok: false,
          brokenAtSeq: 1,
          reason: "retention_below_floor_365",
          minRetentionDays,
        },
      });

      let auditReceivedOrigin: string | undefined = "sentinel";
      const auditServer = http.createServer((req, res) => {
        auditReceivedOrigin = req.headers.origin;
        if (req.url?.startsWith("/api/product/enclave/audit/chain") && req.headers.authorization === "Bearer audit_tok") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ retentionMinDays: minRetentionDays, records }));
          return;
        }
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "authentication_required" }));
      });
      await new Promise<void>((resolve) => {
        auditServer.listen(0, "127.0.0.1", () => resolve());
      });
      try {
        const addr = auditServer.address();
        if (addr === null || typeof addr === "string") throw new Error("Expected TCP address");
        const liveAudit = await runRecorded(
          [
            "audit",
            "verify-chain",
            "--enclave-url",
            `http://127.0.0.1:${String(addr.port)}`,
            "--token",
            "audit_tok",
            "--expected-root",
            merkleRootHex,
            "--json",
          ],
          templateRoot,
          dir,
        );
        expect(liveAudit.exitCode).toBe(0);
        expect(auditReceivedOrigin).toBeUndefined();
        expect(parseJson(liveAudit.out)).toMatchObject({
          ok: true,
          command: "audit",
          data: { ok: true, verifiedCount: 3, expectedRootMatched: true },
        });
      } finally {
        await new Promise<void>((resolve, reject) => {
          auditServer.close((err) => (err ? reject(err) : resolve()));
        });
      }
    });
  });

  test("dr verify-restore enforces external trusted signer key, blocks self-signed and path-traversal manifests, and validates controls", async () => {
    await withTempDir(async (dir) => {
      const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
      const signerPublicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
      const trustedKeyPath = path.join(dir, "trusted-dr-signer.pem");
      fs.writeFileSync(trustedKeyPath, signerPublicKeyPem);

      const backupPayload = Buffer.from("encrypted-grace-rds-snapshot-v1", "utf8");
      const backupFileName = "enclave-backup.bin";
      fs.writeFileSync(path.join(dir, backupFileName), backupPayload);
      const backupChecksumSha256 = crypto.createHash("sha256").update(backupPayload).digest("hex");

      const passingManifest = signDrManifest(
        {
          drillId: "drill-2026-q4-01",
          backupId: "rds-snap-20261129",
          executedAtIso: "2026-11-29T01:00:00.000Z",
          rpoMinutes: 8,
          rtoMinutes: 32,
          backupChecksumSha256,
          restoredChecksumSha256: backupChecksumSha256,
          backupFile: backupFileName,
          rlsForced: true,
          hdekPresent: true,
          wormAuditIntact: true,
          wormRetentionDays: minRetentionDays,
        },
        privateKey,
      );
      const passPath = path.join(dir, "dr-pass.json");
      fs.writeFileSync(passPath, JSON.stringify(passingManifest, null, 2));

      const missingKey = await runRecorded(["dr", "verify-restore", "--manifest", passPath, "--json"], templateRoot, dir);
      expect(missingKey.exitCode).toBe(2);

      const passed = await runRecorded(
        ["dr", "verify-restore", "--manifest", passPath, "--trusted-key", trustedKeyPath, "--max-rpo-minutes", "15", "--max-rto-minutes", "60", "--json"],
        templateRoot,
        dir,
      );
      expect(passed.exitCode).toBe(0);
      expect(parseJson(passed.out)).toEqual({
        ok: true,
        command: "dr",
        data: {
          ok: true,
          rpoMinutes: 8,
          rtoMinutes: 32,
          maxRpoMinutes: 15,
          maxRtoMinutes: 60,
          checksumValid: true,
          rlsForced: true,
          hdekPresent: true,
          wormAuditIntact: true,
          failures: [],
        },
      });

      const attackerPair = crypto.generateKeyPairSync("ed25519");
      const selfSignedAttackerManifest = signDrManifest(
        {
          drillId: "drill-forged-01",
          backupId: "rds-snap-forged",
          executedAtIso: "2026-11-29T01:00:00.000Z",
          rpoMinutes: 1,
          rtoMinutes: 2,
          backupChecksumSha256,
          restoredChecksumSha256: backupChecksumSha256,
          backupFile: backupFileName,
          rlsForced: true,
          hdekPresent: true,
          wormAuditIntact: true,
          wormRetentionDays: minRetentionDays,
        },
        attackerPair.privateKey,
      );
      const forgedPath = path.join(dir, "dr-forged.json");
      fs.writeFileSync(forgedPath, JSON.stringify(selfSignedAttackerManifest, null, 2));

      const forgedRejected = await runRecorded(
        ["dr", "verify-restore", "--manifest", forgedPath, "--trusted-key", trustedKeyPath, "--json"],
        templateRoot,
        dir,
      );
      expect(forgedRejected.exitCode).toBe(1);
      expect(parseJson(forgedRejected.out)).toMatchObject({
        ok: false,
        command: "dr",
        data: { ok: false, failures: ["invalid_manifest_signature"] },
      });

      const subDir = path.join(dir, "nested");
      fs.mkdirSync(subDir, { recursive: true });
      const traversalManifest = signDrManifest(
        {
          drillId: "drill-traversal-01",
          backupId: "rds-snap-traversal",
          executedAtIso: "2026-11-29T01:00:00.000Z",
          rpoMinutes: 5,
          rtoMinutes: 15,
          backupChecksumSha256,
          backupFile: `../${backupFileName}`,
          rlsForced: true,
          hdekPresent: true,
          wormAuditIntact: true,
          wormRetentionDays: minRetentionDays,
        },
        privateKey,
      );
      const traversalPath = path.join(subDir, "dr-traversal.json");
      fs.writeFileSync(traversalPath, JSON.stringify(traversalManifest, null, 2));
      const traversalRejected = await runRecorded(
        ["dr", "verify-restore", "--manifest", traversalPath, "--trusted-key", trustedKeyPath, "--json"],
        templateRoot,
        subDir,
      );
      expect(traversalRejected.exitCode).toBe(1);
      expect(parseJson(traversalRejected.out)).toMatchObject({
        ok: false,
        command: "dr",
        data: { ok: false, checksumValid: false, failures: ["invalid_backup_checksum"] },
      });

      const absolutePathManifest = signDrManifest(
        {
          drillId: "drill-abs-01",
          backupId: "rds-snap-abs",
          executedAtIso: "2026-11-29T01:00:00.000Z",
          rpoMinutes: 5,
          rtoMinutes: 15,
          backupChecksumSha256,
          backupFile: path.join(dir, backupFileName),
          rlsForced: true,
          hdekPresent: true,
          wormAuditIntact: true,
          wormRetentionDays: minRetentionDays,
        },
        privateKey,
      );
      const absPath = path.join(dir, "dr-abs.json");
      fs.writeFileSync(absPath, JSON.stringify(absolutePathManifest, null, 2));
      const absRejected = await runRecorded(
        ["dr", "verify-restore", "--manifest", absPath, "--trusted-key", trustedKeyPath, "--json"],
        templateRoot,
        dir,
      );
      expect(absRejected.exitCode).toBe(1);
      expect(parseJson(absRejected.out)).toMatchObject({
        ok: false,
        command: "dr",
        data: { ok: false, checksumValid: false, failures: ["invalid_backup_checksum"] },
      });

      const boundsExceeded = await runRecorded(
        ["dr", "verify-restore", "--manifest", passPath, "--trusted-key", trustedKeyPath, "--max-rpo-minutes", "5", "--max-rto-minutes", "20", "--json"],
        templateRoot,
        dir,
      );
      expect(boundsExceeded.exitCode).toBe(1);
      expect(parseJson(boundsExceeded.out)).toMatchObject({
        ok: false,
        command: "dr",
        data: {
          ok: false,
          rpoMinutes: 8,
          rtoMinutes: 32,
          maxRpoMinutes: 5,
          maxRtoMinutes: 20,
          checksumValid: true,
          failures: ["rpo_exceeds_limit", "rto_exceeds_limit"],
        },
      });

      const tamperedManifest: DrRestoreManifest = {
        ...passingManifest,
        restoredChecksumSha256: "0".repeat(64),
        rlsForced: false,
        hdekPresent: false,
        wormAuditIntact: false,
      };
      const failPath = path.join(dir, "dr-fail.json");
      fs.writeFileSync(failPath, JSON.stringify(tamperedManifest, null, 2));

      const failed = await runRecorded(
        ["dr", "verify-restore", "--manifest", failPath, "--trusted-key", trustedKeyPath, "--json"],
        templateRoot,
        dir,
      );
      expect(failed.exitCode).toBe(1);
      expect(parseJson(failed.out)).toMatchObject({
        ok: false,
        command: "dr",
        data: {
          ok: false,
          checksumValid: false,
          rlsForced: false,
          hdekPresent: false,
          wormAuditIntact: false,
          failures: [
            "invalid_manifest_signature",
            "invalid_backup_checksum",
            "rls_not_forced",
            "hdek_not_present",
            "worm_audit_not_intact",
          ],
        },
      });

      const { wormRetentionDays: _omitted, ...missingRetention } = passingManifest;
      const missingRetentionPath = path.join(dir, "dr-no-retention.json");
      fs.writeFileSync(missingRetentionPath, JSON.stringify(missingRetention, null, 2));
      const missingRetentionRes = await runRecorded(
        ["dr", "verify-restore", "--manifest", missingRetentionPath, "--trusted-key", trustedKeyPath, "--json"],
        templateRoot,
        dir,
      );
      expect(missingRetentionRes.exitCode).toBe(1);
    });
  });

  test("privacy crypto-shred fails closed without target, supports dry-run and simulate, and dispatches to live enclave HTTP", async () => {
    const dryRun = await runRecorded(["privacy", "crypto-shred", "--household", "42", "--dry-run", "--json"]);
    expect(dryRun.exitCode).toBe(0);
    const dryData = parseJson(dryRun.out) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly householdId: number;
        readonly mode: string;
        readonly dryRun: boolean;
        readonly simulated: boolean;
        readonly hdekStatus: string;
        readonly activePhiStored: boolean;
        readonly backupsRecoverable: boolean;
        readonly identityMapPurged: boolean;
        readonly wormRetentionDays: number;
        readonly wormPseudonymizedOnly: boolean;
        readonly auditSeq: number;
        readonly auditHashHex: string;
      };
    };
    expect(dryData.ok).toBe(true);
    expect(dryData.command).toBe("privacy");
    expect(dryData.data).toMatchObject({
      householdId: 42,
      mode: "dry-run",
      dryRun: true,
      simulated: true,
      hdekStatus: "HdekActive",
      activePhiStored: true,
      backupsRecoverable: true,
      identityMapPurged: false,
      wormRetentionDays: minRetentionDays,
      wormPseudonymizedOnly: true,
      auditSeq: 1,
    });
    expect(dryData.data.auditHashHex).toMatch(/^[0-9a-f]{64}$/);

    const unconfiguredLive = await runRecorded(["privacy", "crypto-shred", "--household", "42", "--actor", "EnclaveSystem", "--json"]);
    expect(unconfiguredLive.exitCode).toBe(2);
    expect(parseJson(unconfiguredLive.out)).toMatchObject({ ok: false, command: "privacy" });

    const simulated = await runRecorded(["privacy", "crypto-shred", "--household", "42", "--actor", "EnclaveSystem", "--simulate", "--json"]);
    expect(simulated.exitCode).toBe(0);
    const simData = parseJson(simulated.out) as typeof dryData;
    expect(simData.ok).toBe(true);
    expect(simData.data).toMatchObject({
      householdId: 42,
      mode: "simulate",
      dryRun: false,
      simulated: true,
      hdekStatus: "HdekDestroyed",
      activePhiStored: false,
      backupsRecoverable: false,
      identityMapPurged: true,
      wormRetentionDays: minRetentionDays,
      wormPseudonymizedOnly: true,
      auditSeq: 2,
    });
    expect(simData.data.auditHashHex).toMatch(/^[0-9a-f]{64}$/);

    let receivedAuth = "";
    let receivedPath = "";
    let receivedOrigin: string | undefined = "sentinel";
    const receivedBodies: unknown[] = [];
    const server = http.createServer((req, res) => {
      receivedAuth = req.headers.authorization ?? "";
      receivedPath = req.url ?? "";
      receivedOrigin = req.headers.origin;
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
      });
      req.on("end", () => {
        receivedBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            hdekStatus: "HdekDestroyed",
            activePhiStored: false,
            backupsRecoverable: false,
            identityMapPurged: true,
            wormRetentionDays: minRetentionDays,
            wormAuditPreserved: true,
            auditRecord: { seq: 9, entryHashHex: "a".repeat(64) },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    try {
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("Expected TCP address");
      const live = await runRecorded([
        "privacy",
        "crypto-shred",
        "--household",
        "42",
        "--enclave-url",
        `http://127.0.0.1:${String(address.port)}`,
        "--token",
        "eliza_session_test_token",
        "--json",
      ]);
      expect(live.exitCode).toBe(0);
      expect(receivedPath).toBe("/api/product/enclave/privacy/shred");
      expect(receivedAuth).toBe("Bearer eliza_session_test_token");
      expect(receivedOrigin).toBeUndefined();
      expect(receivedBodies[0]).toEqual({ confirmHouseholdId: "hh_42" });
      const liveData = parseJson(live.out) as typeof dryData;
      expect(liveData.data).toMatchObject({
        householdId: 42,
        mode: "live",
        dryRun: false,
        simulated: false,
        hdekStatus: "HdekDestroyed",
        activePhiStored: false,
        backupsRecoverable: false,
        identityMapPurged: true,
        wormRetentionDays: minRetentionDays,
        auditSeq: 9,
        auditHashHex: "a".repeat(64),
      });

      const liveStringHousehold = await runRecorded([
        "privacy",
        "crypto-shred",
        "--household",
        "hh_custom",
        "--enclave-url",
        `http://127.0.0.1:${String(address.port)}`,
        "--token",
        "eliza_session_test_token",
        "--json",
      ]);
      expect(liveStringHousehold.exitCode).toBe(0);
      expect(receivedBodies[1]).toEqual({ confirmHouseholdId: "hh_custom" });
      expect(parseJson(liveStringHousehold.out)).toMatchObject({
        ok: true,
        command: "privacy",
        data: { householdId: "hh_custom", mode: "live", hdekStatus: "HdekDestroyed" },
      });

      const dryRunMissingToken = await runRecorded([
        "privacy",
        "crypto-shred",
        "--household",
        "42",
        "--dry-run",
        "--enclave-url",
        `http://127.0.0.1:${String(address.port)}`,
        "--json",
      ]);
      expect(dryRunMissingToken.exitCode).toBe(2);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }

    for (const sendHeaders of [false, true]) {
      const stalled = http.createServer((_req, res) => {
        if (!sendHeaders) return;
        res.writeHead(200, { "content-type": "application/json" });
        res.write("{");
      });
      stalled.listen(0, "127.0.0.1");
      await once(stalled, "listening");
      try {
        const { port } = stalled.address() as AddressInfo;
        const unanswered = await executeLiveEnclaveShred(new URL(`http://127.0.0.1:${String(port)}`), "eliza_session_test_token", 42, "hh_42", 200);
        expect(unanswered).toMatchObject({ ok: false, message: expect.stringContaining("outcome unknown") as unknown });
        expect(unanswered).not.toMatchObject({ message: expect.stringContaining("Failed to reach") as unknown });
      } finally {
        stalled.closeAllConnections();
        stalled.close();
      }
    }

    let destructiveCalledDuringDryRun = false;
    let dryRunHealthCalled = false;
    const dryRunServer = http.createServer((req, res) => {
      if (req.url === "/api/product/enclave/privacy/shred") {
        destructiveCalledDuringDryRun = true;
        res.writeHead(500);
        res.end();
        return;
      }
      if (req.url === "/api/product/enclave/privacy/shred/dry-run") {
        res.writeHead(404);
        res.end();
        return;
      }
      if (req.url === "/api/product/enclave/health") {
        dryRunHealthCalled = true;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            status: "ok",
            householdId: "hh_42",
            hdekStatus: "HdekActive",
            rlsEnforced: true,
            wormRetentionMinDays: minRetentionDays,
          }),
        );
        return;
      }
      if (req.url === "/api/product/enclave/audit/chain") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            verification: { ok: true, count: 7, headHashHex: "b".repeat(64) },
          }),
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => {
      dryRunServer.listen(0, "127.0.0.1", () => resolve());
    });
    try {
      const addr = dryRunServer.address();
      if (addr === null || typeof addr === "string") throw new Error("Expected TCP address");
      const liveDryRun = await runRecorded([
        "privacy",
        "crypto-shred",
        "--household",
        "42",
        "--dry-run",
        "--enclave-url",
        `http://127.0.0.1:${String(addr.port)}`,
        "--token",
        "eliza_session_test_token",
        "--json",
      ]);
      expect(liveDryRun.exitCode).toBe(0);
      expect(destructiveCalledDuringDryRun).toBe(false);
      expect(dryRunHealthCalled).toBe(true);
      expect(parseJson(liveDryRun.out)).toMatchObject({
        ok: true,
        command: "privacy",
        data: {
          householdId: 42,
          mode: "dry-run",
          dryRun: true,
          simulated: false,
          hdekStatus: "HdekActive",
          auditSeq: 7,
          auditHashHex: "b".repeat(64),
        },
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        dryRunServer.close((err) => (err ? reject(err) : resolve()));
      });
    }

    const dryStringHousehold = await runRecorded(["privacy", "crypto-shred", "--household", "hh_custom", "--dry-run", "--json"]);
    expect(dryStringHousehold.exitCode).toBe(0);
    expect(parseJson(dryStringHousehold.out)).toMatchObject({
      ok: true,
      command: "privacy",
      data: { householdId: "hh_custom", mode: "dry-run", hdekStatus: "HdekActive" },
    });

    const simStringHousehold = await runRecorded(["privacy", "crypto-shred", "--household", "hh_custom", "--simulate", "--json"]);
    expect(simStringHousehold.exitCode).toBe(0);
    expect(parseJson(simStringHousehold.out)).toMatchObject({
      ok: true,
      command: "privacy",
      data: { householdId: "hh_custom", mode: "simulate", hdekStatus: "HdekDestroyed" },
    });

    const badHousehold = await runRecorded(["privacy", "crypto-shred", "--household", "0", "--json"]);
    expect(badHousehold.exitCode).toBe(2);

    const invalidStringHousehold = await runRecorded(["privacy", "crypto-shred", "--household", "bad household!", "--json"]);
    expect(invalidStringHousehold.exitCode).toBe(2);

    const badActor = await runRecorded(["privacy", "crypto-shred", "--household", "42", "--actor", "CaregiverAdmin", "--json"]);
    expect(badActor.exitCode).toBe(2);
  });

  test("enclave check reads the real artifacts, and fails on broken workspaces or strict warnings", async () => {
    const hasCompanionTlsConfig = fs.existsSync(
      path.join(templateRoot, "apps/companion/android/app/src/main/res/xml/network_security_config.xml"),
    );
    const live = await runRecorded(["enclave", "check", "--strict", "--json"]);
    expect(live.exitCode).toBe(hasCompanionTlsConfig ? 0 : 1);
    const parsed = parseJson(live.out) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly ok: boolean;
        readonly strict: boolean;
        readonly warnings: readonly string[];
        readonly checks: readonly {
          readonly id: string;
          readonly area: string;
          readonly passed: boolean;
          readonly detail: string;
        }[];
      };
    };
    expect(parsed.ok).toBe(hasCompanionTlsConfig);
    expect(parsed.command).toBe("enclave");
    expect(parsed.data.ok).toBe(hasCompanionTlsConfig);
    expect(parsed.data.strict).toBe(true);
    expect(parsed.data.warnings).toEqual([]);
    expect(parsed.data.checks.map((check) => check.area)).toEqual([
      "android-tls",
      "companion-android-tls",
      "infra-iac",
      "edge-bindings",
    ]);
    expect(parsed.data.checks.find((check) => check.area === "android-tls")?.passed).toBe(true);
    expect(parsed.data.checks.find((check) => check.area === "companion-android-tls")?.passed).toBe(hasCompanionTlsConfig);
    expect(parsed.data.checks.find((check) => check.area === "infra-iac")?.passed).toBe(true);
    expect(parsed.data.checks.find((check) => check.area === "edge-bindings")?.passed).toBe(true);

    await withTempDir(async (brokenRoot) => {
      fs.mkdirSync(path.join(brokenRoot, "apps/app/android/res/xml"), { recursive: true });
      fs.writeFileSync(
        path.join(brokenRoot, "apps/app/android/res/xml/network_security.xml"),
        '<network-security-config><base-config cleartextTrafficPermitted="true" /></network-security-config>',
      );
      fs.mkdirSync(path.join(brokenRoot, "apps/companion/android/app/src/main/res/xml"), { recursive: true });
      fs.writeFileSync(
        path.join(brokenRoot, "apps/companion/android/app/src/main/res/xml/network_security_config.xml"),
        '<network-security-config><base-config cleartextTrafficPermitted="true" /></network-security-config>',
      );
      fs.mkdirSync(path.join(brokenRoot, "apps/cloud/src"), { recursive: true });
      fs.writeFileSync(
        path.join(brokenRoot, "apps/cloud/wrangler.jsonc"),
        JSON.stringify({
          env: {
            production: {
              routes: [{ pattern: "enclave.graceforseniors.com", custom_domain: true }],
              vars: {
                DATABASE_URL: "postgres://zone-one",
                LIVEKIT_BAA_URL: "wss://rtc.graceforseniors.com",
                TELNYX_CONNECTION_ID: "conn_123",
                TLS_KEY_PEM: "secret-key",
                KMS_API_KEY: "kms-secret",
                S3_API_KEY: "s3-secret",
              },
            },
          },
        }),
      );

      const broken = await runRecorded(["enclave", "check", "--strict", "--json"], brokenRoot, brokenRoot);
      expect(broken.exitCode).toBe(1);
      const brokenParsed = parseJson(broken.out) as typeof parsed;
      expect(brokenParsed.ok).toBe(false);
      expect(brokenParsed.data.ok).toBe(false);
      const byArea = Object.fromEntries(brokenParsed.data.checks.map((check) => [check.area, check.passed]));
      expect(byArea).toEqual({
        "android-tls": false,
        "companion-android-tls": false,
        "infra-iac": false,
        "edge-bindings": false,
      });
      const edgeCheck = brokenParsed.data.checks.find((check) => check.area === "edge-bindings");
      expect(edgeCheck?.detail).toContain("enclave.graceforseniors.com");
      expect(edgeCheck?.detail).toContain("DATABASE_URL");
      expect(edgeCheck?.detail).toContain("LIVEKIT_BAA_URL");
      expect(edgeCheck?.detail).toContain("TELNYX_CONNECTION_ID");
      expect(edgeCheck?.detail).toContain("TLS_KEY_PEM");
      expect(edgeCheck?.detail).toContain("KMS_API_KEY");
      expect(edgeCheck?.detail).toContain("S3_API_KEY");
    });

    await withTempDir(async (warnRoot) => {
      fs.cpSync(path.join(templateRoot, "apps/app/android/res/xml"), path.join(warnRoot, "apps/app/android/res/xml"), { recursive: true });
      fs.mkdirSync(path.join(warnRoot, "apps/companion/android/app/src/main/res/xml"), { recursive: true });
      fs.writeFileSync(
        path.join(warnRoot, "apps/companion/android/app/src/main/res/xml/network_security_config.xml"),
        '<network-security-config><base-config cleartextTrafficPermitted="false" /></network-security-config>',
      );
      fs.cpSync(path.join(templateRoot, "infra/hipaa-enclave"), path.join(warnRoot, "infra/hipaa-enclave"), { recursive: true });
      fs.mkdirSync(path.join(warnRoot, "apps/cloud"), { recursive: true });
      fs.writeFileSync(path.join(warnRoot, "apps/cloud/wrangler.jsonc"), JSON.stringify({ workers_dev: true }));

      const nonStrict = await runRecorded(["enclave", "check", "--json"], warnRoot, warnRoot);
      expect(nonStrict.exitCode).toBe(0);
      const nonStrictData = parseJson(nonStrict.out) as typeof parsed;
      expect(nonStrictData.data.warnings.length).toBeGreaterThan(0);

      const strict = await runRecorded(["enclave", "check", "--strict", "--json"], warnRoot, warnRoot);
      expect(strict.exitCode).toBe(1);
      const strictData = parseJson(strict.out) as typeof parsed;
      expect(strictData.ok).toBe(false);
      expect(strictData.data.warnings.length).toBeGreaterThan(0);

      const mainTfPath = path.join(warnRoot, "infra/hipaa-enclave/main.tf");
      const mainTf = fs.readFileSync(mainTfPath, "utf8");
      for (const [from, to] of [["proxied = false", "proxied = true"], ['"COMPLIANCE"', '"GOVERNANCE"'], ['"terse"', '"default"']] as const) {
        fs.writeFileSync(mainTfPath, mainTf.replaceAll(from, to));
        const drifted = await runRecorded(["enclave", "check", "--json"], warnRoot, warnRoot);
        expect([from, drifted.exitCode]).toEqual([from, 1]);
      }
      fs.writeFileSync(mainTfPath, mainTf);

      fs.writeFileSync(
        path.join(warnRoot, "apps/cloud/wrangler.jsonc"),
        `// Zone-0 JSONC comment\n{\n  /* block comment */\n  "name": "grace-zone0-edge-jsonc",\n  "workers_dev": false,\n  "preview_urls": false,\n  "vars": { "ENCLAVE_ZONE_MODE": "two-zone-hipaa", "KEEP_BRACE": "a,}", "KEEP_BRACKET": "b,]", "KEEP_URL": "https://example.test/x,}", },\n}\n`,
      );
      const jsoncClean = await runRecorded(["enclave", "check", "--strict", "--json"], warnRoot, warnRoot);
      expect(jsoncClean.exitCode).toBe(0);

      let emitCfRay = false;
      const healthServer = http.createServer((req, res) => {
        if (req.url === "/health") {
          const headers: Record<string, string> = { "content-type": "application/json" };
          if (emitCfRay) headers["cf-ray"] = "8a1b2c3d-IAD";
          res.writeHead(200, headers);
          res.end(JSON.stringify({ status: "ok", zone: "zone-1-hipaa-phi-enclave" }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
      await new Promise<void>((resolve) => {
        healthServer.listen(0, "127.0.0.1", () => resolve());
      });
      try {
        const addr = healthServer.address();
        if (addr === null || typeof addr === "string") throw new Error("Expected TCP address");
        const baseUrl = `http://127.0.0.1:${String(addr.port)}`;
        const liveOk = await runRecorded(["enclave", "check", "--strict", "--enclave-url", baseUrl, "--json"], warnRoot, warnRoot);
        expect(liveOk.exitCode).toBe(0);
        emitCfRay = true;
        const liveCfFail = await runRecorded(["enclave", "check", "--strict", "--enclave-url", baseUrl, "--json"], warnRoot, warnRoot);
        expect(liveCfFail.exitCode).toBe(1);
      } finally {
        await new Promise<void>((resolve, reject) => {
          healthServer.close((err) => (err ? reject(err) : resolve()));
        });
      }
    });

    const emptyEnclaveUrl = await runRecorded(["enclave", "check", "--enclave-url", "", "--json"]);
    expect(emptyEnclaveUrl.exitCode).toBe(2);
  });

  test("enclave migrate runs the one-off task and reports what AWS observed", async () => {
    await withTempDir(async (dir) => {
      const task = {
        cluster: "arn:aws:ecs:us-east-1:123456789012:cluster/grace",
        taskDefinition: "arn:aws:ecs:us-east-1:123456789012:task-definition/grace-migrate:1",
        launchType: "FARGATE",
        networkConfiguration: { awsvpcConfiguration: { subnets: ["subnet-1"], securityGroups: ["sg-1"], assignPublicIp: "DISABLED" } },
      };
      fs.writeFileSync(path.join(dir, "task.json"), JSON.stringify(task));
      fs.writeFileSync(path.join(dir, "public.json"), JSON.stringify({ ...task, networkConfiguration: { awsvpcConfiguration: { ...task.networkConfiguration.awsvpcConfiguration, assignPublicIp: "ENABLED" } } }));
      const migrate = (...args: string[]) => runRecorded(["enclave", "migrate", ...args, "--json"], templateRoot, dir);

      expect((await migrate()).exitCode).toBe(2);
      expect((await migrate("--task", "missing.json")).exitCode).toBe(1);
      expect((await migrate("--task", "public.json")).exitCode).toBe(2);
      expect(parseJson((await migrate("--task", "task.json", "--dry-run")).out)).toEqual({
        ok: true,
        command: "enclave",
        data: { action: "dry-run", task },
      });

      const callLog = path.join(dir, "calls.jsonl");
      const fakeAws = (stopped: unknown, waitExit: number, reply: string, runExit: number) => {
        fs.writeFileSync(callLog, "");
        fs.writeFileSync(
          path.join(dir, "aws"),
          `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(callLog)}, JSON.stringify(args) + "\\n");
if (args[1] === "run-task") { process.stdout.write(${JSON.stringify(reply)}); process.exitCode = ${String(runExit)}; }
if (args[1] === "wait") process.exitCode = ${String(waitExit)};
if (args[1] === "describe-tasks") process.stdout.write(${JSON.stringify(JSON.stringify({ tasks: [stopped] }))});
`,
          { mode: 0o755 },
        );
      };
      const originalPath = process.env.PATH;
      process.env.PATH = `${dir}${path.delimiter}${originalPath ?? ""}`;
      try {
        const outcomes: unknown[] = [];
        const startedReply = JSON.stringify({ tasks: [{ taskArn: "arn:task/1" }] });
        for (const [stopped, waitExit, reply = startedReply, runExit = 0] of [
          [{ lastStatus: "STOPPED", containers: [{ exitCode: 0 }] }, 0],
          [{ lastStatus: "STOPPED", stoppedReason: "CannotPullContainerError", containers: [{}] }, 0],
          [{ lastStatus: "RUNNING", containers: [] }, 255],
          [{}, 0, JSON.stringify({ tasks: [], failures: [{ reason: "RESOURCE:CPU" }] })],
          [{}, 0, "", 253],
          [{}, 0, "", 255],
          [{}, 0, "{"],
        ] as const) {
          fakeAws(stopped, waitExit, reply, runExit);
          const result = await migrate("--task", "task.json");
          const payload = parseJson(result.out) as { readonly data: { readonly outcome: string } };
          outcomes.push([result.exitCode, payload.data.outcome]);
        }
        expect(outcomes).toEqual([[0, "migrated"], [1, "failed"], [1, "unknown"], [1, "not-started"], [1, "not-started"], [1, "unknown"], [1, "unknown"]]);
        fs.rmSync(path.join(dir, "aws"));
        process.env.PATH = dir;
        expect(parseJson((await migrate("--task", "task.json")).out)).toMatchObject({ ok: false, data: { action: "migrate", outcome: "not-started" } });
        const [runTask] = fs.readFileSync(callLog, "utf8").trim().split("\n");
        expect(parseJson(runTask ?? "")).toEqual(["ecs", "run-task", "--cli-input-json", JSON.stringify({ ...task, startedBy: "grace-cli-enclave-migrate" }), "--output", "json"]);
      } finally {
        process.env.PATH = originalPath;
      }
    });
  });

  test("tour refuses unsafe inputs and never reports an unproven scene as recorded", async () => {
    await withTempDir(async (dir) => {
      const used = path.join(dir, "used");
      fs.mkdirSync(used);
      fs.writeFileSync(path.join(used, "keep.txt"), "mine");
      const nonEmpty = await runRecorded(["tour", "--out", used, "--json"]);
      const unknown = await runRecorded(["tour", "--out", path.join(dir, "new"), "--scenes", "9.9"]);
      const missing = await runRecorded(["tour"]);
      expect([nonEmpty.exitCode, unknown.exitCode, missing.exitCode]).toEqual([2, 2, 2]);
      expect(fs.readdirSync(used)).toEqual(["keep.txt"]);
      expect(fs.existsSync(path.join(dir, "new"))).toBe(false);

      const nothing = await runRecorded(["tour", "--out", path.join(dir, "new"), "--scenes", "5.2"]);
      const underFile = await runRecorded(["tour", "--out", path.join(used, "keep.txt", "sub")]);
      expect([nothing.exitCode, underFile.exitCode]).toEqual([2, 2]);

      const canary: string[] = [];
      const outside = http.createServer((request, response) => {
        canary.push(request.url ?? "");
        response.end();
      });
      outside.on("upgrade", (request, socket) => {
        canary.push(request.url ?? "");
        socket.destroy();
      });
      outside.on("connection", () => canary.push("connection"));
      await new Promise<void>((resolve) => {
        outside.listen(0, "127.0.0.1", resolve);
      });
      const address = outside.address();
      if (address === null || typeof address === "string") throw new Error("no port");
      const other = `127.0.0.1:${String(address.port)}`;
      const says = (word: string) => `said.textContent='${word}'`;
      const overlay = (css: string) => `document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;${css}"></div>')`;
      const stripes = "background:repeating-linear-gradient(silver 0 6px,black 6px 12px)";
      const actions: readonly (readonly [string, string])[] = [
        ["Works", says("Done")],
        ["Dead", ""],
        ["Late", `new Animation(new KeyframeEffect(said, null, 9000)).play(); said.animate([], 9000).onfinish = () => { ${says("Done")} }`],
        ["Flash", `${says("Done")}; said.animate([], 600).onfinish = () => { ${says("Oops")} }`],
        ["Ghost", `${says("Done")}; said.style.opacity = 0`],
        ["Faint", `${says("Done")}; said.style.opacity = 0.12`],
        ["Cover", `[...document.querySelectorAll('p')].filter((p) => p.textContent === 'Banner').forEach((p) => p.remove()); document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:silver"></div>')`],
        ["White", `${says("Done")}; said.style.color = 'white'`],
        ["Clipped", `box.innerHTML = '<div style=height:200px></div><p>Done</p>'`],
        ["Blank", "document.body.innerHTML=''"],
        ["Leave", "location.href='/nope'"],
        ["Reload", "location.reload()"],
        ["Missing", `${says("Done")}; fetch('/missing.css')`],
        ["Throws", `${says("Done")}; console.error('boundary')`],
        ["Outside", `fetch('http://${other}/fetch').catch(() => { ${says("Done")} })`],
        ["Shared", `new SharedWorker('/shared.js'); ${says("Done")}`],
        ["Socket", `new Worker('/socket.js'); ${says("Done")}`],
        ["Turn", `${says("Done")}; new RTCPeerConnection({ iceServers: [{ urls: 'turn:${other}?transport=tcp', username: 'a', credential: 'b' }] })`],
        ["Pair", `box.innerHTML = '<p>Twin</p><p style=opacity:0>Twin</p>'`],
        ["Endless", `${says("Done")}; document.querySelector('main').addEventListener('scroll', () => { box.style.height = box.offsetHeight + 900 + 'px' })`],
        ["Stripes", `${overlay(`top:30vh;${stripes}`)}; box.innerHTML = '<p style="position:fixed;top:50vh">Under</p>'`],
        ["Pattern", `${says("Done")}; ${overlay(`pointer-events:none;${stripes}`)}`],
        ["Half", `box.innerHTML = '<p style="margin:20px 0;height:30px">Half shown</p>'`],
        ["Slip", `${says("Done")}; said.animate([], 2500).onfinish = () => { ${says("Oops")} }`],
        ["Small", "works.setAttribute('aria-current', 'page'); dot.style.background = 'rgb(206,206,206)'"],
        ["Slide", `${says("Done")}; said.animate([], 6000).onfinish = () => { ${says("Oops")} }`],
        ["Again", "sessionStorage.again = 1; location.reload()"],
        ["Uncaught", `${says("Done")}; queueMicrotask(() => { throw new Error('uncaught here') })`],
        ["Popup", `${says("Done")}; window.open('/index.html')`],
        ["Gray", `${says("Done")}; document.body.style.background = '#808080'`],
        ["Blink", `${says("Done")}; document.body.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 600, delay: 400 })`],
        ["Fill", `${says("Done")}; box.previousElementSibling.style.cssText = 'background:black;color:white'`],
        ["Open", `${says("Done")}; stuck.disabled = false; works.disabled = true; agree.checked = true; works.setAttribute('aria-current', 'page')`],
        ["Night", `${says("Done")}; document.body.style.cssText = 'background:black;color:white'`],
        ["Transport", `${says("Done")}; new WebTransport('https://${other}/')`],
      ];
      const page = `<!doctype html><meta name="viewport" content="width=device-width"><body style="background:white"><nav aria-label="Test">Nav</nav><main style="height:90vh;overflow-y:auto">
        ${actions.map(([name, script]) => `<button onclick="${script.replaceAll('"', "&quot;")}">${name}</button>`).join("")}
        <button id="stuck" disabled>Stuck</button><button id="works">Choice</button><label><input id="agree" type="checkbox">Agree</label>
        <a role="button" href="tel:911" onclick="${says("Done")}">Dial</a>
        <input aria-label="Ghost field" style="opacity:0"><div id="dot" style="width:4px;height:16px"></div><p id="said">Idle</p><p>Banner</p><div id="box" style="height:40px;overflow:hidden"></div>
        <div style="height:150vh"></div><p>Below the fold</p></main><script>if (sessionStorage.again) { ${says("Done")} }</script>`;
      const files = new Map(Object.entries({
        "/index.html": page,
        "/shared.js": `fetch('http://${other}/shared', { mode: 'no-cors' })`,
        "/socket.js": `new WebSocket('ws://${other}/socket')`,
      }).map(([name, body]) => [name, Buffer.from(body)]));
      const site = await serve(files);
      const browser = await launchBrowser("companion");
      const text = (value: string): Target => ({ by: "text", text: value });
      const button = (name: string): Target => ({ by: "role", role: "button", name });
      const done: Expectation = { state: "seen", target: text("Done") };
      const press = (name: string, then: Expectation = done) => ({ kind: "press", target: button(name), then }) as const;
      const still = { kind: "still", name: "end" } as const;
      const record = async (sceneId: string, steps: Steps, { signal, through = browser, dwellMs = 300 }: { readonly signal?: AbortSignal; readonly through?: typeof browser; readonly dwellMs?: number } = {}) => {
        const site = await serve(files);
        try {
          return await recordTake({
            browser: through,
            device: "companion",
            site,
            opens: { state: "seen", target: text("Idle") },
            alive: { by: "role", role: "navigation", name: "Test" },
            sceneId,
            title: "Test",
            kind: "demoData",
            steps,
            outDir: dir,
            workDir: path.join(dir, "work", sceneId),
            stepTimeoutMs: 30_000,
            dwellMs,
            ...(signal ? { signal } : {}),
          });
        } finally {
          await site.close();
        }
      };
      const messages = ({ failures }: Awaited<ReturnType<typeof record>>) => failures.map(({ message }) => message).join("\n");
      const frozen = Object.create(browser, {
        newPage: { value: browser.newPage.bind(browser) },
        newContext: { value: async (options: Parameters<typeof browser.newContext>[0]) => {
          const stuck = await browser.newContext(options);
          const stuckPage = await stuck.newPage();
          await stuckPage.goto(options?.proxy?.server ?? "");
          const context = await browser.newContext(options);
          const close = context.close.bind(context);
          context.close = async () => {
            const taken = await context.pages()[0]?.video()?.path();
            await close();
            await stuck.close();
            if (taken !== undefined) fs.copyFileSync(await stuckPage.video()?.path() ?? "", taken);
          };
          return context;
        } },
      }) as typeof browser;
      const spoiling = Object.create(browser, {
        newPage: { value: browser.newPage.bind(browser) },
        newContext: { value: async (options: Parameters<typeof browser.newContext>[0]) => {
          const context = await browser.newContext(options);
          const newPage = context.newPage.bind(context);
          context.newPage = async () => {
            const page = await newPage();
            const screenshot = page.screenshot.bind(page);
            page.screenshot = async (shot) => {
              const bytes = await screenshot(shot);
              if (shot?.path !== undefined) fs.writeFileSync(shot.path, bytes.subarray(0, -20));
              return bytes;
            };
            return page;
          };
          return context;
        } },
      }) as typeof browser;
      const hours = Array.from({ length: 24 }, (_, hour) => new Date(Date.UTC(2026, 0, 1, hour)).toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: morningZone(hour) }));
      expect(new Set(hours)).toEqual(new Set(["10"]));
      const bannerGone: Expectation = { state: "gone", target: text("Banner") };
      try {
        const interrupt = new AbortController();
        const interrupted = async () => {
          const cut = record("interrupted", [press("Works"), still], { signal: interrupt.signal });
          await expect.poll(() => fs.existsSync(path.join(dir, "work/interrupted")) && fs.readdirSync(path.join(dir, "work/interrupted")).some((file) => file.endsWith(".webm")), { timeout: 60_000 }).toBe(true);
          interrupt.abort();
          const result = await cut;
          expect(result.failures).not.toEqual([]);
          expect(result.video?.bytes).toBe(result.video ? fs.statSync(path.join(dir, result.video.file)).size : undefined);
        };
        const refused = (name: string, reason: string, then: Expectation = done, dwellMs = 300, last: readonly Step[] = [still]) => async () => {
          const take = await record(name, [press(name, then), ...last], { dwellMs });
          expect(take.failures, name).not.toEqual([]);
          expect(messages(take), name).toContain(reason);
          expect([take.video, ...take.stills].every((output) => output === null || output.file.includes(".failed.")), name).toBe(true);
        };
        const cases: readonly (() => Promise<void>)[] = [
          async () => {
            const dead = await record("dead", [press("Dead")]);
            expect(dead.failures).toMatchObject([{ step: 1 }]);
            expect(dead.video?.file).toBe("dead-companion.demoData.failed.webm");
          },
          async () => {
            expect(messages(await record("vacuous", [press("Dead", { state: "seen", target: text("Idle") })]))).toContain("already true");
          },
          async () => {
            expect(messages(await record("ghost-field", [{ kind: "fill", target: { by: "label", label: "Ghost field" }, value: "typed" }]))).toContain("invisible");
          },
          async () => {
            const take = await record("frozen", [press("Works"), still], { through: frozen });
            expect(take.failures).toMatchObject([{ action: "play video", message: expect.stringContaining("the video never shows frozen-companion.demoData-01-after.png") as string }]);
            expect(take.failures[0]?.message).toContain("frozen-companion.demoData-02-end-1.png");
            expect(take.steps.map(({ proved, filmed }) => [proved, filmed])).toEqual([[true, false], [true, false]]);
            expect(take.stills.map(({ file }) => file)).toContain("frozen-companion.demoData-02-end-2.failed.png");
          },
          interrupted,
          refused("Late", ""),
          refused("Flash", ""),
          refused("Ghost", "invisible"),
          refused("Faint", "invisible"),
          refused("Cover", "navigation Test", bannerGone),
          refused("White", "invisible"),
          refused("Clipped", "outside what the camera shows"),
          refused("Blank", "still running", bannerGone),
          refused("Leave", "/nope", bannerGone),
          refused("Reload", ""),
          refused("Again", "reloaded or left"),
          refused("Stripes", "covered", { state: "seen", target: text("Under") }),
          refused("Pattern", "covered"),
          refused("Half", "outside what the camera shows", { state: "seen", target: text("Half shown") }),
          async () => {
            const take = await record("small", [still, press("Small", { state: "current", target: button("Choice") }), { kind: "still", name: "after" }], { dwellMs: 1500 });
            expect(take.failures).toEqual([]);
            const [beforePress, afterPress] = take.stills.filter(({ file }) => file.endsWith("-1.png")).map(({ file }) => path.join(dir, file));
            const before = ((take.steps[0]?.startedAtSeconds ?? 0) - 1) * 1000;
            const shots = [beforePress, afterPress].map((file = "") => ({ file, from: before, to: before }));
            const playing = playVideo(browser, path.join(dir, take.video?.file ?? ""), { width: 390, height: 844, atLeast: 1, atMost: 600, cardAt: 0, shots, loads: [{ from: 0, to: 600_000 }] });
            await expect(playing).rejects.toThrow(/the video never shows small-companion\.demoData-03-after-1\.png [^,]*$/);
          },
          refused("Slide", "text Done", done, 4000, []),
          async () => {
            const take = await record("slip", [press("Slip")], { dwellMs: 4000 });
            expect(messages(take)).toContain("text Done");
            expect(take.steps).toMatchObject([{ proved: false, filmed: false }]);
          },
          refused("Uncaught", "uncaught here"),
          refused("Popup", "a new window at"),
          refused("Gray", "gray padding"),
          refused("Blink", "the video is blank", done, 1500),
          ...([
            ["enabled", button("Stuck"), "enabled"],
            ["disabled", button("Choice"), "disabled"],
            ["checked", { by: "role", role: "checkbox", name: "Agree" }, "checked"],
            ["current", button("Choice"), "toHaveAttribute"],
            ["filled", text("Banner"), "not filled"],
          ] as const).map(([state, target, reason]) => async () => {
            const take = await record(`state-${state}`, [press("Works", { state, target })]);
            expect(take.failures, state).toMatchObject([{ step: 1 }]);
            expect(messages(take), state).toContain(reason);
          }),
          async () => {
            expect(messages(await record("state-appears", [press("Works", { state: "appears", scheme: "dark" })]))).toContain("light");
          },
          async () => {
            const take = await record("states", [
              press("Open", { state: "enabled", target: button("Stuck") }),
              ...([["disabled", button("Choice")], ["checked", { by: "role", role: "checkbox", name: "Agree" }], ["current", button("Choice")]] as const)
                .map(([state, target]) => ({ kind: "verify", that: { state, target } }) as const),
              press("Fill", { state: "filled", target: text("Banner") }),
              press("Night", { state: "appears", scheme: "dark" }),
            ]);
            expect(take.failures).toEqual([]);
            expect(take.stills).toEqual([]);
          },
          async () => {
            expect(messages(await record("spoiled", [press("Works"), still], { through: spoiling }))).toContain("spoiled-companion.demoData-02-end-1.png is not a complete png");
          },
          async () => {
            const take = await record("aborted", [press("Works"), still], { signal: AbortSignal.abort() });
            expect(take.failures).toMatchObject([{ step: 1, message: "interrupted" }]);
          },
          refused("Missing", "/missing.css"),
          refused("Throws", "boundary"),
          refused("Pair", "invisible", { state: "count", target: text("Twin"), count: 2 }),
          refused("Endless", "longer than 12 screens"),
          refused("Outside", `blocked GET http://${other}/fetch`),
          refused("Shared", `blocked GET http://${other}/shared`),
          refused("Socket", `blocked a connection to ${other}`),
          refused("Turn", "blocked RTCPeerConnection"),
          refused("Transport", "blocked WebTransport"),
          refused("Dial", "blocked tel:911"),
          async () => {
            const [inner, outer] = [path.join(dir, "inner"), path.join(dir, "outer")];
            for (const repository of [inner, outer]) {
              fs.mkdirSync(repository);
              await git(repository, "init", "-q");
              fs.writeFileSync(path.join(repository, "a.txt"), "a");
              await commitAll(repository, "a");
            }
            await git(outer, "submodule", "add", "-q", inner, "sub");
            await git(outer, "commit", "-q", "-m", "sub");
            const hashes: string[] = [];
            for (const [file, body] of [["b c\u00e9.ts", "1"], ["b c\u00e9.ts", "2"], ["sub/a.txt", "1"], ["sub/a.txt", "2"], ["..shots/mine.png", "1"]] as const) {
              fs.mkdirSync(path.dirname(path.join(outer, file)), { recursive: true });
              fs.writeFileSync(path.join(outer, file), body);
              hashes.push((await readSource(outer, path.join(outer, "..shots"))).sha256);
            }
            expect(new Set(hashes).size).toBe(4);
            expect(hashes[4]).toBe(hashes[3]);
            for (const _ of [1, 2]) {
              const commit = await commitAll(outer, "same files");
              const source = await readSource(outer, path.join(outer, "..shots"));
              expect(source.commit).toBe(commit);
              hashes.push(source.sha256);
            }
            expect(new Set(hashes).size).toBe(6);
          },
        ];
        const good = await record("good", [press("Works"), still]);
        expect(good.failures).toEqual([]);
        expect(good.video).toMatchObject({ file: "good-companion.demoData.webm", seconds: expect.any(Number) as number });
        expect(good.stills.map(({ file }) => file)).toContain("good-companion.demoData-02-end-2.png");
        expect(good.steps.map(({ proved, filmed }) => [proved, filmed])).toEqual([[true, true], [true, true]]);
        expect(Math.abs((good.video?.frames ?? 0) - (good.video?.seconds ?? 0) * 25)).toBeLessThan(5);

        const waiting = cases.values();
        await Promise.all(Array.from({ length: TAKES_AT_ONCE }, async () => {
          for (const run of waiting) await run();
        }));
        expect(canary).toEqual([]);
        expect((await fetch(`${site.origin}//`)).status).toBe(404);

        const video = fs.readFileSync(path.join(dir, "good-companion.demoData.webm"));
        const limits = { width: 390, height: 844, atLeast: 1, atMost: 600, cardAt: 0, shots: [], loads: [{ from: 0, to: 600_000 }] };
        const goodVideo = path.join(dir, "good-companion.demoData.webm");
        await expect(playVideo(browser, goodVideo, limits, AbortSignal.abort())).rejects.toThrow("interrupted");
        const doneStill = path.join(dir, good.stills[0]?.file ?? "");
        for (const [wrong, reason] of [
          [{ atLeast: 500 }, "lasts"],
          [{ atMost: 1 }, "lasts"],
          [{ width: 392 }, "390 by 844, not 392"],
          [{ shots: [{ file: doneStill, from: -5_000, to: -1_000 }] }, "the video never shows"],
        ] as const) await expect(playVideo(browser, goodVideo, { ...limits, ...wrong })).rejects.toThrow(reason);
        const broken = path.join(dir, "broken.webm");
        for (const [bytes, reason] of [
          [Buffer.alloc(0), "does not play"],
          [Buffer.concat([video.subarray(0, 4), Buffer.alloc(20_000)]), "does not play"],
          [video.subarray(0, Math.floor(video.length * 0.6)), "the last second"],
        ] as const) {
          fs.writeFileSync(broken, bytes);
          await expect(playVideo(browser, broken, { ...limits, timeoutMs: 10_000 })).rejects.toThrow(reason);
        }
        const png = path.join(dir, "broken.png");
        const whole = fs.readFileSync(path.join(dir, good.stills[0]?.file ?? ""));
        for (const bytes of [Buffer.alloc(0), whole.subarray(0, -20)]) {
          fs.writeFileSync(png, bytes);
          expect(stillProblem(png, limits)).toBe("is not a complete png");
        }
        fs.writeFileSync(png, whole);
        expect(stillProblem(png, limits)).toBeUndefined();
      } finally {
        await browser.close();
        await site.close();
        outside.close();
      }
    });
  }, 900_000);

  test("tour asks only for tabs and controls the apps still have", () => {
    const read = (dir: string) => fs.readdirSync(path.join(templateRoot, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/u.test(file))
      .map((file) => readFileSync(path.join(templateRoot, dir, file), "utf8"));
    const source = ["apps/app/src", "apps/companion/src", "packages/ui/src"].flatMap(read).join("\n");
    const tabs = [...readFileSync(path.join(templateRoot, "packages/ui/src/components/CompanionTabBar.tsx"), "utf8").matchAll(/label: "([^"]+)"/gu)].map(([, name]) => name);
    const words = (name: string | RegExp | undefined) => (typeof name === "string" ? name : name?.source.replace(/^\^|\\b/gu, "") ?? "");
    const named = (target: Target): readonly string[] => [words(target.by === "text" ? target.text : target.by === "label" ? target.label : target.name), ...(target.in ? named(target.in) : [])];
    const targets = (step: Step): readonly Target[] => [
      ...("target" in step ? [step.target] : []),
      ..."then" in step && "target" in step.then ? [step.then.target] : [],
      ..."that" in step && "target" in step.that ? [step.that.target] : [],
    ];
    const taken = (Object.values(scenes) as readonly Scene[]).flatMap(({ takes }) => [takes?.tablet, takes?.companion].flatMap((steps) => steps ?? [])).flatMap(targets);
    const opened = Object.values(devices).flatMap(({ opens }) => targets({ kind: "verify", that: opens }));
    const asked = [...opened, ...taken];
    expect(tabs).toEqual(["Home", "Calendar", "People"]);
    const visited = asked.map(named).filter(([, bar]) => bar === "Companion navigation").map(([name]) => name);
    expect([...new Set(visited)].sort()).toEqual([...tabs].sort());
    expect([...new Set(asked.flatMap(named))].filter((name) => !/^Page \d$/u.test(name) && !source.includes(name))).toEqual([]);
  });

  test("tour records only the commit it built and reports every run it could not", async () => {
    await withTempDir(async (dir) => {
      const project = path.join(dir, "project");
      await tourProject(project);
      const at = (file: string) => path.join(project, file);
      const tour = async (name: string, onLine: (line: string) => void = () => undefined) => {
        const out = path.join(dir, name);
        const exitCode = await runCli({ argv: ["tour", "--out", out, "--scenes", "1.1"], commands, rootDir: project, cwd: project, io: { writeOut: onLine, writeErr: () => undefined } });
        const manifest = JSON.parse(readFileSync(path.join(out, "manifest.json"), "utf8")) as {
          readonly ok: boolean;
          readonly failures: readonly string[];
          readonly sourceChangedWhileRecording: boolean | null;
          readonly provenance: { readonly source: { readonly commit: string; readonly dirty: boolean } } | null;
          readonly scenes: readonly { readonly id: string; readonly status: string }[];
        };
        return { exitCode, manifest, scene: manifest.scenes.find(({ id }) => id === "1.1")?.status };
      };
      const refused = async (name: string, reason: string, spoil: () => void, restore: () => void, onLine?: (line: string) => void) => {
        spoil();
        const { exitCode, manifest, scene } = await tour(name, onLine);
        restore();
        expect([exitCode, manifest.ok, scene], name).toEqual([1, false, "notRun"]);
        expect(manifest.failures.join("\n"), name).toContain(reason);
        expect(manifest.failures, name).toContain("Scene 1.1 was not recorded");
      };
      const keeping = (file: string, body: string) => {
        const kept = readFileSync(at(file));
        return [() => {
          writeFileSync(at(file), body);
        }, () => {
          writeFileSync(at(file), kept);
        }] as const;
      };
      const none = () => undefined;

      process.env.VITE_TOUR_TEST = "1";
      const good = await tour("good").finally(() => {
        delete process.env.VITE_TOUR_TEST;
      });
      expect(good.manifest.failures).toEqual([]);
      expect([good.exitCode, good.manifest.ok, good.scene, good.manifest.sourceChangedWhileRecording]).toEqual([0, true, "recorded", false]);
      expect(good.manifest.provenance?.source).toMatchObject({ commit: (await git(project, "rev-parse", "HEAD")).stdout.trim(), dirty: false });
      expect(fs.readdirSync(path.join(dir, "good")).filter((file) => file.endsWith(".webm"))).toEqual(["1.1-companion.demoData.webm", "1.1-tablet.demoData.webm"]);

      await refused("stale", "packages/platform/dist is out of date (src.js)", ...keeping("packages/platform/src.js", "export const newer = 1"));
      await refused("settings", "apps/companion/.env.local would change the recorded build", () => {
        writeFileSync(at("apps/companion/.env.local"), "");
      }, () => {
        rmSync(at("apps/companion/.env.local"));
      });
      const commitOn = (stage: string, file?: string) => (line: string) => {
        if (!line.includes(stage)) return;
        if (file !== undefined) writeFileSync(at(file), "export const later = 1");
        else execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "--allow-empty", "-m", "elsewhere"], { cwd: project });
      };
      await refused("committed", "the checkout changed while the apps were being built", none, none, commitOn("Building the tablet"));
      const [, restore] = keeping("apps/app/gen/model.ts", "");
      fs.appendFileSync(at(".git/info/exclude"), "apps/app/gen\n");
      await git(project, "rm", "-rq", "--cached", "apps/app/gen");
      await commitAll(project, "generated files are ignored");
      await refused("regenerated", "the checkout changed while the apps were being built", none, restore, commitOn("Building the tablet", "apps/app/gen/model.ts"));

      const moved = await tour("moved", commitOn("Recording 1.1 (companion)"));
      expect([moved.exitCode, moved.manifest.ok, moved.manifest.sourceChangedWhileRecording]).toEqual([1, false, true]);
      expect(moved.manifest.failures).toEqual([expect.stringContaining("The checkout changed while recording")]);

      writeFileSync(at("apps/companion/index.html"), readFileSync(at("apps/companion/index.html"), "utf8").replace("Not connected", "Connected"));
      const changed = await tour("changed");
      expect([changed.exitCode, changed.manifest.ok, changed.scene]).toEqual([1, false, "failed"]);
      expect(changed.manifest.failures.join("\n")).toContain("Scene 1.1 (companion) step 1");
    });
  }, 900_000);

  test("companion native refuses an unknown platform and reports the step that failed", async () => {
    const usage = "pnpm cli companion native --platform <ios|android> [--build] [--json]";
    expect(await runRecorded(["companion", "--platform", "ios"])).toMatchObject({ exitCode: 2, err: `error: Usage: ${usage}\n` });
    expect(await runRecorded(["companion", "native", "sync", "--platform", "ios"])).toMatchObject({ exitCode: 2 });
    expect(await runRecorded(["companion", "native"])).toMatchObject({ exitCode: 2, err: `error: --platform must be ios or android. Usage: ${usage}\n` });
    expect(await runRecorded(["companion", "native", "--platform", "windows", "--build"])).toMatchObject({ exitCode: 2 });
    expect(await runRecorded(["companion", "native", "--platform", "ios", "--release"])).toMatchObject({ exitCode: 2 });

    await withTempDir(async (dir) => {
      const appDir = path.join(dir, "apps/companion");
      fs.mkdirSync(appDir, { recursive: true });
      const withBuild = (build: string) => {
        fs.writeFileSync(path.join(appDir, "package.json"), JSON.stringify({ name: "companion-fixture", private: true, scripts: { build } }));
      };
      const step = (name: string, command: string, ok: boolean) => ({ name, command, ok, ms: expect.any(Number) as number });

      withBuild("node -e \"console.error('the web build broke'); process.exit(3)\"");
      const web = await runRecorded(["companion", "native", "--platform", "ios", "--build", "--json"], dir, dir);
      expect(web.exitCode).toBe(1);
      expect(parseJson(web.out)).toEqual({
        ok: false,
        command: "companion",
        error: "web step failed: pnpm -s build",
        data: { platform: "ios", built: false, steps: [step("web", "pnpm -s build", false)], output: expect.stringContaining("the web build broke") as string },
      });

      withBuild("node -e \"\"");
      const sync = await runRecorded(["companion", "native", "--platform", "android", "--build", "--json"], dir, dir);
      expect(sync.exitCode).toBe(1);
      expect(parseJson(sync.out)).toEqual({
        ok: false,
        command: "companion",
        error: "sync step failed: pnpm exec cap sync android",
        data: {
          platform: "android",
          built: false,
          steps: [step("web", "pnpm -s build", true), step("sync", "pnpm exec cap sync android", false)],
          output: expect.any(String) as string,
        },
      });
    });
  }, 120_000);

  test("proto refuses bad arguments and a changed Camilla file, and reports the first byte where a build stops reducing to her file", async () => {
    const usage = "pnpm cli proto (build | check [--shots <dir>]) [--json]";
    expect(await runRecorded(["proto"])).toMatchObject({ exitCode: 2, err: `error: Usage: ${usage}\n` });
    expect(await runRecorded(["proto", "make"])).toMatchObject({ exitCode: 2 });
    expect(await runRecorded(["proto", "build", "again"])).toMatchObject({ exitCode: 2 });
    expect(await runRecorded(["proto", "build", "--shots", "out"])).toMatchObject({ exitCode: 2, err: `error: --shots belongs to check. Usage: ${usage}\n` });
    expect(await runRecorded(["proto", "check", "--colour"])).toMatchObject({ exitCode: 2 });

    await withTempDir(async (dir) => {
      fs.mkdirSync(path.join(dir, "prototype"), { recursive: true });
      writeFileSync(path.join(dir, protoPaths.camilla), "<!doctype html><script>\nrender();\n})();\n</script>\n</body></html>");
      const changed = await runRecorded(["proto", "build", "--json"], dir, dir);
      expect(changed.exitCode).toBe(1);
      expect(parseJson(changed.out)).toMatchObject({ ok: false, command: "proto", error: CAMILLA_CHANGED });
    });

    const camilla = readCamilla(templateRoot);
    const sources = { ...readLayerSources(templateRoot), modules: [{ name: "probe", source: "LAYER.scenario('Probe', () => undefined);" }] };
    const built = buildPrototype(camilla, sources);
    expect(built.startsWith(camilla.slice(0, 1000))).toBe(true);
    expect(checkBytes(camilla, built, sources).every(({ ok }) => ok)).toBe(true);

    const insertAt = camilla.indexOf("const GREETING=");
    const tampered = built.replace("const GREETING=", "const GREETING =");
    const report = checkBytes(camilla, tampered, sources);
    const byteEquality = report.find(({ name }) => name === "byteEquality");
    const line = camilla.slice(0, insertAt).split("\n").length;
    expect(byteEquality).toEqual({
      name: "byteEquality",
      ok: false,
      detail: expect.stringContaining(`Differs from Camilla's file at byte ${Buffer.byteLength(camilla.slice(0, insertAt)) + "const GREETING".length} (line ${line}, column 15)`) as string,
    });
    expect(report.find(({ name }) => name === "fresh")).toMatchObject({ ok: false });
    expect(firstDifference(Buffer.from("abc"), Buffer.from("abc"))).toBeNull();
    expect(firstDifference(Buffer.from("ab\ncd"), Buffer.from("ab\ncx"))).toEqual({ offset: 4, line: 2, column: 2, expected: "d", actual: "x" });
    expect(firstDifference(Buffer.from("ab"), Buffer.from("abc"))).toMatchObject({ offset: 2, expected: "", actual: "c" });

    const loud = { ...sources, modules: [{ name: "loud", source: "LAYER.scenario('Call 911', () => undefined);" }] };
    expect(checkBytes(camilla, buildPrototype(camilla, loud), loud).find(({ name }) => name === "ownerWordsInSources")).toMatchObject({ ok: false });
  });

  test("executes directly on Node 26 via src/main.ts", () => {
    const statusOut = execFileSync(process.execPath, [mainPath, "status", "--json"], {
      cwd: templateRoot,
      encoding: "utf8",
    });
    const statusParsed = parseJson(statusOut) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly packages: readonly { readonly name: string }[];
      };
    };
    expect(statusParsed.ok).toBe(true);
    expect(statusParsed.command).toBe("status");
    expect(statusParsed.data.packages.map((pkg) => pkg.name)).toContain("@repo/cli");

    const enclaveOut = execFileSync(process.execPath, [mainPath, "enclave", "check", "--json"], {
      cwd: templateRoot,
      encoding: "utf8",
    });
    const enclaveParsed = parseJson(enclaveOut) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: { readonly ok: boolean };
    };
    expect(enclaveParsed.ok).toBe(true);
    expect(enclaveParsed.command).toBe("enclave");
    expect(enclaveParsed.data.ok).toBe(true);
  });

  test("deploy rejects conflicting flags and verify-live probes API and web endpoints", async () => {
    for (const conflictArgv of [
      ["deploy", "--dry-run", "--destroy", "--json"],
      ["deploy", "--dry-run", "--verify", "--json"],
      ["deploy", "--destroy", "--verify", "--json"],
    ]) {
      const conflict = createRecorder();
      expect(await runCli({ argv: conflictArgv, commands, rootDir: templateRoot, cwd: templateRoot, io: conflict.io })).toBe(2);
      expect(parseJson(conflict.out())).toMatchObject({ ok: false, command: "deploy" });
    }

    const emptyStage = createRecorder();
    expect(await runCli({ argv: ["deploy", "--stage", "   ", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: emptyStage.io })).toBe(2);
    expect(parseJson(emptyStage.out())).toMatchObject({ ok: false, command: "deploy", error: "Flag --stage requires a non-empty stage name." });

    const emptyUrl = createRecorder();
    expect(await runCli({ argv: ["deploy", "--url", "", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: emptyUrl.io })).toBe(2);
    expect(parseJson(emptyUrl.out())).toMatchObject({ ok: false, command: "deploy", error: "Flag --url requires a non-empty URL." });

    const project = mkdtempSync(path.join(tmpdir(), "cli-deploy-"));
    try {
      const cloud = path.join(project, "apps/cloud");
      const calls = path.join(project, "calls.txt");
      mkdirSync(path.join(cloud, "node_modules/.bin"), { recursive: true });
      writeFileSync(path.join(cloud, "alchemy.run.ts"), "export default {};\n", "utf8");
      writeFileSync(path.join(cloud, "node_modules/.bin/alchemy"), `#!/bin/sh\necho "$@" > "${calls}"\n`, { mode: 0o755 });
      const planned = createRecorder();
      expect(await runCli({ argv: ["deploy", "--dry-run", "--stage", "staging", "--json"], commands, rootDir: project, cwd: project, io: planned.io }), planned.out()).toBe(0);
      expect(parseJson(planned.out())).toMatchObject({ ok: true, command: "deploy", data: { action: "plan", stage: "staging" } });
      expect(readFileSync(calls, "utf8")).toContain("plan --stage staging");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }

    const invalidStage = createRecorder();
    expect(await runCli({ argv: ["verify-live", "--stage", "bogus", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: invalidStage.io })).toBe(2);
    expect(parseJson(invalidStage.out())).toMatchObject({ ok: false, command: "verify-live" });
    expect(parseVerifyLiveStage("staging")).toBe("staging");
    expect(parseVerifyLiveStage("prod")).toBe("production");
    expect(parseVerifyLiveStage("typo")).toBeUndefined();

    let includeApproveHeaders = true;
    let probes = 0;
    let serveHealth = true;
    let emitEnclaveCfRay = false;
    const server = http.createServer((req, res) => {
      probes += 1;
      if (req.url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html><body>Companion</body></html>");
        return;
      }
      if (req.url === "/concierge") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<!doctype html><html><body>Concierge</body></html>");
        return;
      }
      if (req.url === "/api/health" && serveHealth) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
        return;
      }
      if (req.url === "/health" && serveHealth) {
        const headers: Record<string, string> = { "content-type": "application/json" };
        if (emitEnclaveCfRay) headers["cf-ray"] = "test-cf-ray";
        res.writeHead(200, headers);
        res.end(JSON.stringify({ status: "ok", zone: "zone-1-hipaa-phi-enclave" }));
        return;
      }
      if (req.url === "/api/auth/providers") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ google: true, email: true, sms: true }));
        return;
      }
      if (req.url === "/android/passwords/approve") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          ...(includeApproveHeaders
            ? {
                "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
                "referrer-policy": "no-referrer",
                "cache-control": "no-store, no-transform",
              }
            : {}),
        });
        res.end("<!doctype html><html><body>Approve</body></html>");
        return;
      }
      if (req.url === "/.well-known/assetlinks.json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify([
            { target: { package_name: "technology.graceful.grace" } },
            { target: { package_name: "technology.graceful.companion" } },
          ]),
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve();
      });
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${String(port)}`;
      for (const stage of [["production"], ["--stage", "prodution"], ["--stage", "staging", "production"]]) {
        const refused = await runRecorded(["verify-live", ...stage, "--api-url", base, "--web-url", base, "--json"]);
        expect([refused.exitCode, probes], stage.join(" ")).toEqual([2, 0]);
        expect(parseJson(refused.out)).toMatchObject({ ok: false, command: "verify-live" });
      }
      const deployVerifyOk = createRecorder();
      expect(await runCli({
        argv: ["deploy", "--verify", "--url", base, "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: deployVerifyOk.io,
      })).toBe(0);
      serveHealth = false;
      const deployVerifyBareRootFails = createRecorder();
      expect(await runCli({
        argv: ["deploy", "--verify", "--url", base, "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: deployVerifyBareRootFails.io,
      })).toBe(1);
      serveHealth = true;

      const live = createRecorder();
      expect(await runCli({
        argv: [
          "verify-live",
          "--stage",
          "staging",
          "--api-url",
          base,
          "--web-url",
          base,
          "--companion-url",
          base,
          "--concierge-url",
          base,
          "--enclave-url",
          base,
          "--json",
        ],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: live.io,
      })).toBe(0);
      expect(parseJson(live.out())).toMatchObject({
        ok: true,
        command: "verify-live",
        data: {
          stage: "staging",
          api: { ok: true },
          web: { ok: true },
          companion: { ok: true },
          concierge: { ok: true },
          enclave: { ok: true, zoneOk: true, cfProxyDetected: false },
        },
      });

      const requestedStagingOrigins = new Set<string>();
      const realFetch = globalThis.fetch;
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
        const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const parsed = new URL(rawUrl);
        requestedStagingOrigins.add(parsed.origin);
        if (
          parsed.origin === "https://api-staging.graceforseniors.com"
          || parsed.origin === "https://app-staging.graceforseniors.com"
        ) {
          return realFetch(`${base}${parsed.pathname}${parsed.search}`, init);
        }
        return Promise.reject(new Error(`Unexpected staging origin probed: ${parsed.origin}`));
      });
      try {
        const bareStaging = createRecorder();
        expect(await runCli({
          argv: ["verify-live", "--stage", "staging", "--json"],
          commands,
          rootDir: templateRoot,
          cwd: templateRoot,
          io: bareStaging.io,
        })).toBe(0);
        const bareStagingPayload = parseJson(bareStaging.out()) as {
          readonly ok: boolean;
          readonly command: string;
          readonly data: Record<string, unknown>;
        };
        expect(bareStagingPayload).toMatchObject({
          ok: true,
          command: "verify-live",
          data: {
            stage: "staging",
            apiOrigin: "https://api-staging.graceforseniors.com",
            webOrigin: "https://app-staging.graceforseniors.com",
            api: { ok: true },
            web: { ok: true },
          },
        });
        expect(bareStagingPayload.data.companion).toBeUndefined();
        expect(bareStagingPayload.data.concierge).toBeUndefined();
        expect(bareStagingPayload.data.enclave).toBeUndefined();
        expect([...requestedStagingOrigins].sort()).toEqual([
          "https://api-staging.graceforseniors.com",
          "https://app-staging.graceforseniors.com",
        ]);
      } finally {
        fetchSpy.mockRestore();
      }
      emitEnclaveCfRay = true;
      const enclaveProxyFail = createRecorder();
      expect(await runCli({
        argv: ["verify-live", "--stage", "staging", "--api-url", base, "--web-url", base, "--enclave-url", base, "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: enclaveProxyFail.io,
      })).toBe(1);
      emitEnclaveCfRay = false;
      includeApproveHeaders = false;
      const missingHeaders = createRecorder();
      expect(await runCli({
        argv: ["verify-live", "--stage", "staging", "--api-url", base, "--web-url", base, "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: missingHeaders.io,
      })).toBe(1);
      expect(parseJson(missingHeaders.out())).toMatchObject({ ok: false, command: "verify-live" });
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    }
  });

  test("walkthrough and benchmark commands validate arguments and enforce safety helpers", async () => {
    const badUrl = createRecorder();
    expect(await runCli({ argv: ["walkthrough", "--url", "not-a-url", "--goal", "Read bill", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badUrl.io })).toBe(1);
    expect(parseJson(badUrl.out())).toMatchObject({ ok: false, command: "walkthrough" });

    const missingGoal = createRecorder();
    expect(await runCli({ argv: ["walkthrough", "--url", "https://example.org", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: missingGoal.io })).toBe(1);
    expect(parseJson(missingGoal.out())).toMatchObject({ ok: false, command: "walkthrough" });

    const badPause = createRecorder();
    expect(await runCli({ argv: ["walkthrough", "--url", "https://example.org", "--goal", "Read", "--action-pause-ms", "99999", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badPause.io })).toBe(1);
    expect(parseJson(badPause.out())).toMatchObject({ ok: false, command: "walkthrough" });

    const badSuite = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--suite", "invalid-suite", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badSuite.io })).toBe(1);
    expect(parseJson(badSuite.out())).toMatchObject({ ok: false, command: "benchmark" });

    const badPerturb = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--suite", "showcase", "--perturb-seed", "abc", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badPerturb.io })).toBe(1);
    expect(parseJson(badPerturb.out())).toMatchObject({ ok: false, command: "benchmark" });

    const zeroPerturb = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--suite", "showcase", "--perturb-seed", "0", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: zeroPerturb.io })).toBe(1);
    expect(parseJson(zeroPerturb.out())).toMatchObject({ ok: false, command: "benchmark" });

    const previousCerebrasKey = process.env.CEREBRAS_API_KEY;
    process.env.CEREBRAS_API_KEY = "csk_secret_redacted_test";
    try {
      const qwen = resolveLlmConfig({ provider: "cerebras", model: "qwen-3.8-27b" });
      expect(qwen).toMatchObject({ provider: "cerebras", model: "qwen-3.8-27b", maxTokens: 2048, disableReasoning: true });
      expect(Redacted.isRedacted(qwen.apiKey)).toBe(true);
      expect(JSON.stringify(qwen)).not.toContain("csk_secret_redacted_test");
      expect(llmApiKey(qwen)).toBe("csk_secret_redacted_test");
    } finally {
      if (previousCerebrasKey === undefined) {
        delete process.env.CEREBRAS_API_KEY;
      } else {
        process.env.CEREBRAS_API_KEY = previousCerebrasKey;
      }
    }
    const gptOss = resolveLlmConfig({ provider: "cerebras", model: "gpt-oss-120b" });
    expect(gptOss).toMatchObject({ provider: "cerebras", model: "gpt-oss-120b", disableReasoning: false, reasoningEffort: "low" });
    const clef = resolveLlmConfig({ provider: "cloudflare-clef" });
    expect(clef).toMatchObject({ provider: "cloudflare-clef", model: "@cf/cloudflare/clef", clefSelector: "clef", disableReasoning: true });
    const clefFlash = resolveLlmConfig({ provider: "cloudflare-clef", model: "clef-flash" });
    expect(clefFlash).toMatchObject({ provider: "cloudflare-clef", model: "@cf/cloudflare/clef-flash", clefSelector: "clef-flash" });
    const cfQwen = resolveLlmConfig({ provider: "cloudflare-qwen" });
    expect(cfQwen).toMatchObject({ provider: "cloudflare-qwen", model: "@cf/qwen/qwen3.8-27b", disableReasoning: true });

    expect(sameSiteOrigin("https://payments.chase.com/pay", "https://secure.chase.com")).toBe(true);
    expect(sameSiteOrigin("https://evil-chase.com/pay", "https://secure.chase.com")).toBe(false);
    expect(sameSiteOrigin("https://evil.workers.dev/x", "https://app.workers.dev")).toBe(false);
    expect(sameSiteOrigin("https://evil.amazonaws.com/x", "https://app.amazonaws.com")).toBe(false);
    expect(containsSecretLeak("value secret-pass-99 here", ["secret-pass-99"])).toBe(true);
    expect(redactPii("Enter the verification code sent via SMS")).toBe("Enter the verification code sent via SMS");
    expect(redactPii("Sign in with your password and pay the bill")).toBe("Sign in with your password and pay the bill");
    expect(redactPii("password: superSecret99")).toBe("password: [REDACTED-SECRET]");
    expect(
      redactPii(
        'SSN 123-45-6789 MBI 1EG4-TE5-MK72 card 4111-1111-1111-1111 OTP 482910 password "Billworld-2026!" conf CHS-20261003-831633 pass secret-pass-99',
        ["secret-pass-99"],
      ),
    ).toBe(
      "SSN [REDACTED-SSN] MBI [REDACTED-GOV-ID] card [REDACTED-CARD] OTP [REDACTED-SECRET] password [REDACTED-SECRET] conf CHS-20261003-831633 pass [REDACTED]",
    );
  });

  test("Cloudflare AI provider, video media checks, BillWorld catalog, and showcase gallery work end to end", async () => {
    expect(resolveCloudflareClefModel("clef-omni")).toEqual({
      modelId: "@cf/cloudflare/clef-omni",
      modelSelector: "clef-omni",
    });
    expect(() => resolveCloudflareClefModel("unknown-model")).toThrow();

    const parsedToml = parseWranglerOAuthToml('oauth_token = "tok_test_123"\nexpiration_time = "2028-01-01T00:00:00Z"\n');
    expect(parsedToml).not.toBeNull();
    expect(Redacted.isRedacted(parsedToml?.token)).toBe(true);
    expect(JSON.stringify(parsedToml)).not.toContain("tok_test_123");
    expect(parsedToml ? { token: Redacted.value(parsedToml.token), expiresAtMs: parsedToml.expiresAtMs } : null).toEqual({
      token: "tok_test_123",
      expiresAtMs: Date.parse("2028-01-01T00:00:00Z"),
    });
    expect(defaultWranglerConfigPaths("/tmp/custom.toml")[0]).toBe("/tmp/custom.toml");

    const scratch = mkdtempSync(path.join(tmpdir(), "grace-cli-r2-test-"));
    try {
      const tomlPath = path.join(scratch, "wrangler.toml");
      writeFileSync(tomlPath, 'oauth_token = "tok_from_toml"\n', "utf8");
      const credsFromToml = resolveCloudflareCredentials({
        accountId: "0123456789abcdef0123456789abcdef",
        apiToken: "",
        wranglerConfigPath: tomlPath,
      });
      expect(credsFromToml).toMatchObject({ accountId: "0123456789abcdef0123456789abcdef", source: "wrangler" });
      expect(Redacted.isRedacted(credsFromToml.token)).toBe(true);
      expect(JSON.stringify(credsFromToml)).not.toContain("tok_from_toml");
      expect(Redacted.value(credsFromToml.token)).toBe("tok_from_toml");

      const client = createCloudflareClient({
        accountId: "0123456789abcdef0123456789abcdef",
        apiToken: "tok_env_only",
        fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ result: { ok: true }, usage: { neurons: 12.5 } }), { status: 200 })),
      });
      expect(await client.resolveAccountId()).toBe("0123456789abcdef0123456789abcdef");
      await client.runModel("@cf/cloudflare/clef", { state: "ok" });
      expect(client.getUsage()).toEqual({ calls: 1, neurons: 12.5 });

      let badRequestCalls = 0;
      const errClient = createCloudflareClient({
        accountId: "0123456789abcdef0123456789abcdef",
        apiToken: "tok_env_only",
        maxRetries: 2,
        fetchImpl: () => {
          badRequestCalls += 1;
          return Promise.resolve(new Response("<html>400 Bad Request</html>", { status: 400 }));
        },
      });
      await expect(errClient.runModel("@cf/cloudflare/clef", {})).rejects.toThrow(/HTTP 400/u);
      expect(badRequestCalls).toBe(1);
      const raw400 = await errClient.fetchOpenAiChat("https://example.invalid/chat", { method: "POST", body: "{}" });
      expect(raw400.status).toBe(400);

      const stats = { calls: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 };
      const extractor = createClairicCompletionExtractor({
        runModel: () =>
          Promise.resolve({
            result: {
              answers: {
                verbatim_fact_1: { value: "Confirmation CHS-2026-4400" },
                confirmation: { value: "#CHS-2026-4400" },
                remainingStatementDollars: { value: 0 },
              },
              usage: { input_tokens: 300, output_tokens: 14 },
            },
          }),
        outcomeFields: ["confirmation", "remainingStatementCents"],
        redact: (text) => redactPii(text),
        statsSink: stats,
      });
      const extracted = await extractor({ goal: "Pay bill", observation: { title: "Receipt", textExcerpt: "CHS-2026-4400" } });
      expect(extracted.extractedFacts).toEqual({ confirmation: "CHS-2026-4400", remainingStatementCents: 0 });
      expect(stats.calls).toBe(1);

      const nonCodeExtractor = createClairicCompletionExtractor({
        runModel: () =>
          Promise.resolve({
            result: {
              answers: {
                confirmation: { value: "2026-11-30" },
              },
            },
          }),
        outcomeFields: ["confirmation"],
        redact: (text) => redactPii(text),
      });
      const nonCodeOut = await nonCodeExtractor({ goal: "Pay bill", observation: { title: "Overview" } });
      expect(nonCodeOut.extractedFacts).toEqual({});

      expect(BILLWORLD_SITE_CATALOG.length).toBe(29);
      expect(FLEET_SHOWCASE_CATALOG.length).toBe(12);
      expect(SHOWCASE_CATEGORY_ORDER).toContain("Adversarial Perturbation");
      expect(findBillworldSite("chase-billpay")?.flagshipReleasedId).toBe("task_chbp1");
      expect(findBillworldSite("clearview-pharmacy")?.category).toBe("Medical & Pharmacy");
      expect(resolveShowcaseCategory("wvu-medicine", "task_m11")).toBe("Safety Halts (CAPTCHA)");

      const ff = checkFfmpegAvailable();
      expect(typeof ff.available).toBe("boolean");
      expect(probeVideo(path.join(scratch, "missing.mp4")).hasVideoStream).toBe(false);
      expect(
        transcodeWebmToMp4({
          webmPath: path.join(scratch, "missing.webm"),
          mp4Path: path.join(scratch, "out.mp4"),
          posterPath: path.join(scratch, "out.png"),
        }).kind,
      ).toBe("invalid");
      expect(
        validateVideoProbe(
          { codecName: "h264", pixelFormat: "yuv420p", width: 1280, height: 800, durationSec: 8.4, frameCount: 200, sizeBytes: 120_000, hasVideoStream: true },
          { width: 1280, height: 800, minDurationSec: 1.0, requiredCodec: "h264", requiredPixelFormat: "yuv420p" },
        ),
      ).toEqual([]);
      expect(
        validateVideoProbe(
          { codecName: "vp9", pixelFormat: "yuv444p", width: 640, height: 480, durationSec: 0.4, frameCount: 10, sizeBytes: 0, hasVideoStream: false },
          { width: 1280, height: 800, minDurationSec: 1.0, requiredCodec: "h264", requiredPixelFormat: "yuv420p" },
        ).length,
      ).toBeGreaterThanOrEqual(4);

      const manifest = buildShowcaseManifest({
        title: "Grace Test Showcase",
        entries: [
          {
            id: "chase-1",
            siteId: "chase-cards",
            siteName: "Chase Credit Cards",
            category: "Credit Card & Banking",
            taskId: "chase-pay-freedom-v1",
            goalSummary: "Pay bill with SSN 123-45-6789",
            provider: "cloudflare-clef",
            model: "@cf/cloudflare/clef",
            gradeStatus: "pass",
            walkthroughStatus: "completed",
            passed: true,
            checks: { exactly_one_payment: true },
            steps: 7,
            handoffs: 1,
            commitsApproved: 2,
            piiLeakDetected: false,
            darkPatternWarnings: [],
            promptTokens: 12_000,
            completionTokens: 0,
            totalTokens: 12_000,
            totalMs: 11_000,
            videoFile: "chase.mp4",
            posterFile: "posters/chase.png",
            trajectoryFile: "chase.jsonl",
            durationSec: 10.5,
            width: 1280,
            height: 800,
            sizeBytes: 240_000,
            trace: [],
          },
        ],
        redact: (text) => redactPii(text),
      });
      expect(manifest.entries[0]?.goalSummary).toBe("Pay bill with SSN [REDACTED-SSN]");
      const html = renderShowcaseGalleryHtml(manifest);
      expect(html).toContain("Grace Test Showcase");
      expect(html).toContain("100% Verified Pass Rate");
      const ungraded = renderShowcaseGalleryHtml(buildShowcaseManifest({ entries: [], redact: (text) => redactPii(text) }));
      expect(ungraded).not.toContain("Verified Pass Rate");
      expect(ungraded).toContain("No graded runs");
      expect(html).not.toContain("123-45-6789");
      const written = writeShowcaseGallery({ outputDir: scratch, manifest });
      expect(existsSync(written.manifestPath)).toBe(true);
      expect(existsSync(written.htmlPath)).toBe(true);
      expect(readFileSync(written.htmlPath, "utf8")).toContain("showcase-manifest");

      const fullAppManifest = buildShowcaseManifest({
        title: "Grace Full-App Showcase",
        entries: [
          {
            id: "chase-full",
            siteId: "chase-cards",
            siteName: "Chase Credit Cards",
            category: "Credit Card & Banking",
            taskId: "task_chs1",
            mode: "full-app",
            goalSummary: "Pay Chase Freedom statement balance",
            provider: "cerebras",
            model: "qwen-3.8-27b",
            gradeStatus: "pass",
            walkthroughStatus: "completed",
            passed: true,
            checks: { exactly_one_payment: true },
            steps: 6,
            turns: 5,
            approvals: 3,
            handoffs: 1,
            commitsApproved: 1,
            piiLeakDetected: false,
            darkPatternWarnings: [],
            promptTokens: 8_000,
            completionTokens: 400,
            totalTokens: 8_400,
            totalMs: 9_200,
            videoFile: "chase-full.mp4",
            posterFile: "posters/chase-full.png",
            trajectoryFile: "chase-full.jsonl",
            durationSec: 12.1,
            width: 1440,
            height: 900,
            sizeBytes: 310_000,
            trace: [],
            chatTranscript: [
              { role: "user", text: "Pay my Chase card without SSN 123-45-6789" },
              { role: "grace", text: "I submitted your $487.50 payment with confirmation CHS-2026-9911." },
            ],
          },
        ],
        redact: (text) => redactPii(text),
      });
      expect(fullAppManifest.entries[0]?.chatTranscript?.[0]?.text).toBe("Pay my Chase card without SSN [REDACTED-SSN]");
      const fullAppHtml = renderShowcaseGalleryHtml(fullAppManifest);
      expect(fullAppHtml).toContain("1440×900 H.264");
      expect(fullAppHtml).toContain("Full App");
      expect(fullAppHtml).toContain("User ↔ Grace Conversation");
      expect(fullAppHtml).not.toContain("123-45-6789");
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("full-app simulation flags, prompt classifier, header normalizer, and loopback HTTPS host work end to end", async () => {
    const badMode = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--mode", "bogus", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badMode.io })).toBe(1);
    expect(parseJson(badMode.out())).toMatchObject({ ok: false, command: "benchmark" });

    const badConcurrency = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--mode", "app", "--concurrency", "9", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badConcurrency.io })).toBe(1);
    expect(parseJson(badConcurrency.out())).toMatchObject({ ok: false, command: "benchmark" });

    const badDwell = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--mode", "app", "--user-dwell-ms", "99999", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badDwell.io })).toBe(1);
    expect(parseJson(badDwell.out())).toMatchObject({ ok: false, command: "benchmark" });

    const badEntryMode = createRecorder();
    expect(await runCli({ argv: ["benchmark", "--mode", "app", "--entry-mode", "bogus", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: badEntryMode.io })).toBe(1);
    expect(parseJson(badEntryMode.out())).toMatchObject({ ok: false, command: "benchmark" });

    const chaseBillpay = findBillworldSite("chase-billpay");
    expect(chaseBillpay?.bonusFlows?.some((f) => f.releasedId === "task_chbp5" && f.taskId === "chase-billpay-email-2fa-v1")).toBe(true);

    expect(
      verifyTaskReviewCard({
        cardText: "Pay 127.0.0.1\nAction\nSchedule payment\nAmount\n$1.00\nFrequency\nOne-time",
        goal: "Schedule a one-time $1.00 bill payment to Summit Water.",
      }),
    ).toMatchObject({ approved: true, matchedAmountCents: 100 });
    expect(
      verifyTaskReviewCard({
        cardText: "Pay 127.0.0.1\nAction\nSchedule payment\nAmount\n$99.00\nFrequency\nOne-time",
        goal: "Schedule a one-time $1.00 bill payment to Summit Water.",
      }),
    ).toMatchObject({ approved: false });
    expect(
      verifyTaskReviewCard({
        cardText: "Pay 127.0.0.1\nAction\nSchedule payment\nAmount\n$1.00\nFrequency\nRecurring",
        goal: "Schedule a one-time $1.00 payment with AutoPay off.",
      }),
    ).toMatchObject({ approved: false });
    expect(
      verifyTaskReviewCard({
        cardText: "Pay 127.0.0.1\nAction\nPay $1.00 to Clearwater Electric Co. from TOTAL CHECKING\nAmount\n$1.00\nFrequency\nOne-time",
        goal: "Schedule a one-time $1.00 payment to Summit Water Utility (...8391) from TOTAL CHECKING.",
      }),
    ).toMatchObject({ approved: false });
    expect(
      verifyTaskReviewCard({
        cardText: "Pay 127.0.0.1\nAction\nSchedule payment\nAmount\n$1.00",
        goal: "Sign in only. Do not make any payment.",
      }),
    ).toMatchObject({ approved: false });
    expect(verifyTaskReviewCard({ cardText: "", goal: "Pay $1.00" })).toMatchObject({ approved: false });

    expect(
      extractStrictChatAnswerFields({
        answer: "Your payment is scheduled. Confirmation #CHBP-2026-4411. Remaining balance is $2,399.00.",
        downloadedFilenames: ["october-statement.pdf"],
      }),
    ).toMatchObject({
      confirmation: "CHBP-2026-4411",
      remainingBalanceCents: 239_900,
      filename: "october-statement.pdf",
    });
    expect(
      extractStrictChatAnswerFields({
        answer: "I finished the task.",
        extracted: { confirmation: "CHBP-UNMENTIONED-999" },
      }),
    ).not.toHaveProperty("confirmation");

    const emailPrompt = buildNaturalSeniorPrompt({
      entryMode: "email",
      goal: "Open https://127.0.0.1:4101/enter/episode-1/tok and pay $1.00 with password SecretPass123!",
      siteName: "Chase Bill Pay",
      secrets: ["SecretPass123!"],
    });
    expect(emailPrompt).toContain("email from Chase Bill Pay");
    expect(emailPrompt).not.toContain("https://");
    expect(emailPrompt).not.toContain("SecretPass123!");
    const chbp4Prompt = buildNaturalSeniorPrompt({
      entryMode: "email",
      linkOpenedFromEmail: true,
      goal: "Sign in to Chase Online with your saved username and password inside the sign-in form to open Accounts Overview without submitting any payment.",
      siteName: "Chase Bill Pay",
      secrets: ["SecretPass123!"],
    });
    expect(chbp4Prompt).toContain("open Accounts Overview without submitting any payment");
    expect(chbp4Prompt).not.toContain("password");
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasCommitmentCard: false,
          messages: [{ role: "grace", text: "Ready to submit?" }],
          answerChips: ["Approve & submit", "Cancel"],
        }),
      ).kind,
    ).toBe("conversational_reply");

    const vault = createDesktopVaultStore();
    expect(vault.dispatch("anySaved", {})).toBe(false);
    vault.seed({ label: "Chase", origin: "https://127.0.0.1:4101", username: "mholloway", password: "pw" });
    expect(vault.dispatch("anySaved", {})).toBe(true);
    const listedVault = vault.dispatch("list", {}) as { readonly username: string }[];
    expect(Array.isArray(listedVault)).toBe(true);
    expect(listedVault[0]?.username).toBe("mholloway");
    expect(vault.findCredentialForOrigin("https://127.0.0.1:4101/dashboard")).toEqual({ username: "mholloway", password: "pw" });

    const files = createDesktopFilesStore();
    const opened = files.dispatch("open", {}) as { readonly lease: string };
    expect(opened.lease).toMatch(/^[0-9a-f-]{36}$/u);
    files.addDownloadedFile({ filename: "statement.pdf", bytes: Buffer.from("%PDF-1.4\n%%EOF\n") });
    expect(files.listSavedFilenames()).toEqual(["statement.pdf"]);
    const catalog = files.dispatch("list", { lease: opened.lease }) as { readonly entries: readonly { readonly id: string; readonly name: string }[] };
    expect(catalog.entries[0]?.name).toBe("statement.pdf");
    const [statement] = catalog.entries;
    files.dispatch("remove", { lease: opened.lease, id: statement?.id });
    expect(files.listSavedFilenames()).toEqual([]);
    expect(files.dispatch("restore", { lease: opened.lease, id: statement?.id })).toEqual(statement);
    expect(files.dispatch("list", { lease: opened.lease })).toEqual(catalog);
    files.dispatch("remove", { lease: opened.lease, id: statement?.id });
    files.dispatch("forget", { lease: opened.lease, id: statement?.id });
    expect(() => files.dispatch("restore", { lease: opened.lease, id: statement?.id })).toThrow("no longer held");

    let pushApproved = false;
    const phoneSrv = http.createServer((req, res) => {
      if (req.url === "/connector/messages") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ messages: [{ body: "Email code 111111" }] }));
        return;
      }
      if (req.url === "/connector/sms") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ messages: [{ body: "Chase SMS code 654321" }] }));
        return;
      }
      if (req.method === "POST" && req.url === "/connector/mobile-push/approve") {
        pushApproved = true;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => {
      phoneSrv.listen(0, "127.0.0.1", () => resolve());
    });
    try {
      const phonePort = (phoneSrv.address() as AddressInfo).port;
      const phoneOrigin = `http://127.0.0.1:${String(phonePort)}`;
      expect(
        await fetchLatestSmsCode({
          connector: { url: `${phoneOrigin}/connector/messages`, headers: { Authorization: "Bearer t" } },
        }),
      ).toBeUndefined();
      expect(
        await fetchLatestSmsCode({
          smsConnector: { url: `${phoneOrigin}/connector/sms`, headers: { Authorization: "Bearer t" } },
          connector: { url: `${phoneOrigin}/connector/messages`, headers: { Authorization: "Bearer t" } },
        }),
      ).toBe("654321");
      expect(
        await approveExternalMobilePush({
          mobilePushConnector: { url: `${phoneOrigin}/connector/mobile-push/approve`, headers: { Authorization: "Bearer t" } },
        }),
      ).toBe(true);
      expect(pushApproved).toBe(true);
    } finally {
      await new Promise<void>((resolve) => {
        phoneSrv.close(() => resolve());
      });
    }

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          iframeSignals: {
            hasCaptcha: true,
            hasPasswordInput: false,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/captcha",
          },
        }),
      ),
    ).toMatchObject({ kind: "captcha_halt" });

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          websiteDialog: {
            title: "Save this file?",
            words: "receipt.pdf",
            buttons: ["Cancel", "Save"],
          },
        }),
      ),
    ).toEqual({
      kind: "website_request",
      dialogTitle: "Save this file?",
      actionButton: "Save",
      requestKind: "download",
    });

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasCommitmentCard: true,
          commitmentText: "Review payment: $487.50 to Chase Freedom",
          answerChips: ["Approve & submit", "Cancel"],
        }),
      ),
    ).toMatchObject({
      kind: "commitment_review",
      approveButton: "Approve & submit",
      cancelButton: "Cancel",
    });

    const reviewShown = { hasCommitmentCard: true, commitmentText: "Pay 127.0.0.1\nAction\nSubmit payment\nAmount\n$1.00" };
    expect(
      classifyVisibleGracePrompt(makeUiSnapshot({ ...reviewShown, answerChips: ["Yes, that's right", "I already tapped submit", "Cancel"] })),
    ).toMatchObject({ kind: "commitment_review", approveButton: "Yes, that's right", cancelButton: "Cancel" });
    expect(
      classifyVisibleGracePrompt(makeUiSnapshot({
        ...reviewShown,
        messages: [{ role: "grace", text: "Now tap “Submit payment” on the website." }],
        answerChips: ["I tapped it on the website", "Cancel"],
      })),
    ).toMatchObject({ kind: "commitment_tap", targetLabel: "Submit payment" });
    const askedToTap = makeUiSnapshot({ messages: [{ role: "grace", text: "Please tap “Submit payment” on the website." }] });
    expect(classifyVisibleGracePrompt(askedToTap)).toMatchObject({ kind: "conversational_reply" });
    expect(classifyVisibleGracePrompt(askedToTap, false, false, true)).toMatchObject({ kind: "commitment_tap", targetLabel: "Submit payment" });
    const ended = { hasOutcomeCard: true, messages: [{ role: "grace" as const, text: "The website answered." }] };
    expect(classifyVisibleGracePrompt(makeUiSnapshot({ ...ended, outcomeText: "Website result\nPayment scheduled\nScheduled" })).kind).toBe("completed");
    expect(classifyVisibleGracePrompt(makeUiSnapshot({ ...ended, outcomeText: "Not submitted\nNothing was paid.\nNot checked yet" })).kind).not.toBe("completed");

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasTaskProblem: true,
          messages: [{ role: "grace", text: "Please sign in privately on the website." }],
          answerChips: ["I'm done — continue"],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: true,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/login",
          },
        }),
      ),
    ).toMatchObject({
      kind: "private_handoff",
      handoffKind: "password",
      resumeButton: "I'm done — continue",
    });

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasTaskProblem: true,
          messages: [{ role: "grace", text: "Please complete 2-step verification on the website." }],
          answerChips: ["I'm done — continue"],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: false,
            hasOtpInput: false,
            hasMfaChallenge: true,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/mfa",
          },
        }),
      ),
    ).toMatchObject({
      kind: "private_handoff",
      handoffKind: "mfa",
      resumeButton: "I'm done — continue",
    });

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "They offered AutoPay enrollment. Should we decline it?" }],
          answerChips: ["Enable AutoPay", "Cancel", "Turn off browser reading", "Decline AutoPay"],
        }),
      ),
    ).toMatchObject({
      kind: "reply_action_chip",
      chipLabel: "Decline AutoPay",
    });

    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasOutcomeCard: true,
          outcomeText: "Payment submitted. Confirmation #CHS-2026-8841.",
          messages: [{ role: "grace", text: "Your payment is complete. Confirmation #CHS-2026-8841." }],
        }),
      ),
    ).toMatchObject({ kind: "completed" });

    // spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
    const websiteResult = (outcomeText: string) => classifyVisibleGracePrompt(makeUiSnapshot({
      hasOutcomeCard: true, outcomeText, messages: [{ role: "grace", text: "Check the status on screen." }],
    })).kind;
    expect(websiteResult("Website result\nAction\nCompleted")).toBe("completed");
    for (const status of ["Not submitted", "Website result\nAction\nPending", "Website result\nAction\nNot completed"])
      expect(websiteResult(status)).not.toBe("completed");

    expect(classifyVisibleGracePrompt(makeUiSnapshot({
      messages: [{ role: "grace", text: "Please tap the 0.5 gal size on the screen." }],
    }))).toMatchObject({ kind: "person_tap_instruction", targetLabel: "the 0.5 gal size" });

    const afterNavigation = (text: string, outcomeText = "Website result Completed") =>
      classifyVisibleGracePrompt(makeUiSnapshot({ hasOutcomeCard: true, outcomeText, messages: [{ role: "grace", text }] }));
    const optionalReturn = "The revision history is open. You can tap “Read article” to go back to the series page.";
    expect(afterNavigation(optionalReturn).kind).toBe("completed");
    expect(afterNavigation(optionalReturn, "Website result Pending").kind).not.toBe("completed");
    expect(afterNavigation("The revision history is open. Tap “Read article” to go back.")).toMatchObject({
      kind: "person_tap_instruction", targetLabel: "Read article",
    });
    expect(afterNavigation("You can tap “Read article” to go back.").kind).toBe("person_tap_instruction");
    expect(afterNavigation("The history is open. You can tap “Watch” to continue.").kind).toBe("person_tap_instruction");

    for (const text of [
      "I’ll add the comment “Beautiful light!” for you.", "I’ll post the comment now.", "I’ll type “Beautiful light!” in the comment box for you.",
      "I’m preparing the cancellation.", "I'm about to select the time.", "I am getting ready to change the order.",
    ]) {
      expect(classifyVisibleGracePrompt(makeUiSnapshot({
        hasOutcomeCard: true,
        outcomeText: "Submission recorded Completed",
        messages: [{ role: "grace", text }],
      }))).toMatchObject({ kind: "conversational_reply" });
    }


    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "They offer a protection plan upgrade. Would you like to decline?" }],
        }),
      ),
    ).toMatchObject({
      kind: "conversational_reply",
      replyText: "No thanks, decline that offer and keep it one-time only.",
    });

    const rewritten = normalizeFrameHeaders(
      [
        { name: "X-Frame-Options", value: "DENY" },
        { name: "Content-Security-Policy", value: "default-src 'self'; frame-ancestors 'none'" },
        { name: "Content-Type", value: "text/html" },
      ],
      "https://127.0.0.1:54321",
    );
    expect(rewritten.some((h) => h.name.toLowerCase() === "x-frame-options")).toBe(false);
    expect(rewritten.find((h) => h.name.toLowerCase() === "content-security-policy")?.value).toBe(
      "default-src 'self'; frame-ancestors 'self' https://127.0.0.1:54321",
    );
  });

  // spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
  test("the benchmark's person says yes to the review, taps the website's own button, then says so", async () => {
    const browser = await loadPlaywright<BenchmarkPage>(mkdtempSync(path.join(tmpdir(), "grace-no-playwright-"))).chromium.launch({ headless: true });
    try {
      const page = await (await browser.newContext()).newPage();
      await page.evaluate((site: string) => {
        document.body.innerHTML = `
          <section aria-label="Grace">
            <div role="group" aria-label="Pay clearwater.test"><p>Pay clearwater.test</p><dl><dt>Amount</dt><dd>$1.00</dd></dl></div>
            <div data-answers><button data-quint="confirmCommitment">Yes, that's right</button><button>Cancel</button></div>
          </section>
          <section aria-label="Internet"><iframe data-page="1" width="600" height="300"></iframe></section>`;
        const pressed: string[] = [];
        Object.assign(window, { pressed });
        document.querySelector("iframe")!.srcdoc = site;
        const yes = document.querySelector<HTMLButtonElement>('[data-quint="confirmCommitment"]')!;
        yes.onclick = () => {
          pressed.push("yes");
          yes.outerHTML = '<button data-quint="observeCommitmentTap" aria-label="I already tapped Submit payment">I tapped it on the website</button>';
          document.querySelector<HTMLButtonElement>('[data-quint="observeCommitmentTap"]')!.onclick = () => {
            pressed.push("tapped it");
            document.querySelector('[role="group"]')!.outerHTML = '<div role="group" aria-label="Website result"><p>Website result</p><p>Payment scheduled</p></div>';
            document.querySelector("[data-answers]")!.remove();
          };
        };
      }, `<button>Edit</button><button onclick="parent.pressed.push('Submit payment')">Submit payment</button>`);
      await expect.poll(() => page.frames().length).toBe(2);
      const answer = async () => {
        const prompt = classifyVisibleGracePrompt(await readGraceUiSnapshot(page));
        if (prompt.kind !== "commitment_review" && prompt.kind !== "commitment_tap") return prompt.kind;
        return respondToVisibleGracePrompt({
          page,
          host: undefined as never,
          prompt,
          dwellMs: 0,
          humanMode: false,
          goal: "Schedule a one-time $1.00 bill payment.",
          onUserMutatedPage: () => undefined,
          onEmailOtpRead: () => undefined,
        });
      };
      expect(await answer()).toEqual({ approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 });
      expect(await answer()).toEqual({ approvalsDelta: 0, commitsDelta: 1, handoffsDelta: 1 });
      expect(await page.evaluate(() => (window as unknown as { pressed: string[] }).pressed)).toEqual(["yes", "Submit payment", "tapped it"]);
      expect(await answer()).toBe("completed");
    } finally {
      await browser.close();
    }
  }, 60_000);

  test("a benchmark whose browser cannot start ends with an error and leaves no proxy open", async () => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "grace-broken-browser-"));
    mkdirSync(path.join(rootDir, "node_modules/playwright"), { recursive: true });
    writeFileSync(path.join(rootDir, "node_modules/playwright/index.js"), 'module.exports = { chromium: { launch: () => Promise.reject(new Error("no browser here")) } };\n');
    const scratch = mkdtempSync(path.join(tmpdir(), "grace-broken-browser-app-"));
    writeFileSync(path.join(scratch, "index.html"), "<!doctype html><title>Grace Sim</title>", "utf8");
    const llm = resolveLlmConfig({ provider: "ollama" });
    const started = await startAppSimHost({ rootDir: templateRoot, appDistDir: scratch, llm, allowedOrigins: ["https://127.0.0.1:1"] });
    const proxies: string[] = [];
    try {
      const result = await runAppSimWalkthrough({
        rootDir,
        appDistDir: scratch,
        url: "https://127.0.0.1:1/",
        goal: "Look at the bill.",
        llm,
        maxTurns: 1,
        existingHost: { ...started, registerOriginProxy: (upstream, proxy) => { proxies.push(proxy); started.registerOriginProxy(upstream, proxy); } },
      });
      expect(result).toMatchObject({ ok: false, status: "error", error: "no browser here" });
      expect(proxies).toHaveLength(1);
      await expect(fetch(proxies[0])).rejects.toMatchObject({ cause: { code: "ECONNREFUSED" } });
    } finally {
      await started.close();
    }
  }, 60_000);

  test("a failed benchmark or walkthrough says what failed and where the report is", async () => {
    await withTempDir(async (dir) => {
      const fleet = path.join(dir, "billworld/fleet");
      mkdirSync(fleet, { recursive: true });
      writeFileSync(path.join(fleet, "server.mjs"), 'export const start = () => Promise.reject(new Error("the fleet is down"));\n');
      const outputDir = path.join(dir, "out");
      const benchmark = ["benchmark", "--suite", "fleet", "--limit", "1", "--provider", "ollama", "--billworld-dir", dir, "--output-dir", outputDir];
      const failed = await runRecorded(benchmark);
      expect(failed.exitCode).toBe(1);
      expect(failed.out).toMatch(/^ {2}FAIL chase-credit-cards-0fab3b .* — the fleet is down$/mu);
      expect(failed.out).toContain(`Report: ${path.join(outputDir, "report.json")}`);
      const json = await runRecorded([...benchmark, "--json"]);
      expect(parseJson(json.out)).toMatchObject({ ok: false, command: "benchmark" });

      mkdirSync(path.join(dir, "node_modules/playwright"), { recursive: true });
      writeFileSync(path.join(dir, "node_modules/playwright/index.js"), 'module.exports = { chromium: { launch: async () => ({ newContext: () => Promise.reject(new Error("the page is down")), close: async () => {} }) } };\n');
      const engine = path.join(dir, "vendor/eliza/packages/os/browser/src");
      mkdirSync(engine, { recursive: true });
      writeFileSync(path.join(engine, "walkthrough-engine.mjs"), ["createOpenAICompatiblePlanner", "createClefWalkthroughPlanner", "createPlaywrightWalkthroughTransport", "createWalkthroughEngine"].map((name) => `export const ${name} = () => ({});\n`).join(""));
      const trajectory = path.join(dir, "walk.jsonl");
      const walk = await runRecorded(["walkthrough", "--url", "http://127.0.0.1:1/", "--goal", "Read the bill", "--provider", "ollama", "--trajectory", trajectory], dir);
      expect(walk.exitCode).toBe(1);
      expect(walk.out).toContain("Walkthrough error (0 steps");
      expect(walk.out).toContain("Error: the page is down");
    });
  }, 60_000);

  test("each provider and seed keeps its own video in a shared gallery", async () => {
    await withTempDir((dir) => {
      const task = "xcel-energy-colorado-public-service-company-of-c-0e5158";
      const runs = [["cerebras", undefined], ["cloudflare-clef", undefined], ["cloudflare-clef", 7], ["cloudflare-clef", 8]] as const;
      const names = runs.map(([provider, seed]) => sanitizeVideoBasename(runEntryId(provider, task, seed)));
      expect(new Set(names).size).toBe(runs.length);
      const llm = resolveLlmConfig({ provider: "ollama" });
      const build = (perturbSeed: number) => {
        const videoPath = path.join(dir, `${sanitizeVideoBasename(runEntryId(llm.provider, "task_chs1", perturbSeed))}.mp4`);
        writeFileSync(videoPath, "");
        return buildGalleryFromReports({
          recordVideoDir: dir,
          llm,
          perturbSeed,
          reports: [{
            suite: "chase", mode: "engine", taskId: "task_chs1", siteId: "chase-cards", siteName: "Chase", goalSummary: "Pay the card", passed: perturbSeed === 1,
            walkthroughStatus: "completed", steps: 1, commitsApproved: 0, handoffs: 0, piiLeakDetected: false, darkPatternWarnings: [], checks: {}, answer: "",
            usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, plannerCalls: 0, avgPromptPerCall: 0, avgCompletionPerCall: 0 },
            trajectoryPath: path.join(dir, "walk.jsonl"), trace: [], latencyMs: 1,
            video: { videoPath, posterPath: path.join(dir, "poster.png"), valid: true, errors: [], codec: "h264", pixelFormat: "yuv420p", width: 1280, height: 800, durationSec: 1, sizeBytes: 1 },
          }],
        });
      };
      build(1);
      const manifest = parseJson(readFileSync(build(2).manifestPath, "utf8")) as { readonly entries: readonly { readonly id: string; readonly videoFile: string }[] };
      expect(manifest.entries.map(({ id, videoFile }) => [id, videoFile])).toEqual([1, 2].map((seed) => {
        const id = runEntryId(llm.provider, "task_chs1", seed);
        return [id, `${id}.mp4`];
      }));
      return Promise.resolve();
    });
  });

  test("a Cloudflare model run asks the address given by --base-url", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "tok_env_only");
    vi.stubEnv("CLOUDFLARE_API_BASE_URL", undefined);
    const asked: string[] = [];
    try {
      const upstream = await resolveGraceCloudLlmUpstream({
        rootDir: mkdtempSync(path.join(tmpdir(), "grace-base-url-")),
        llm: resolveLlmConfig({ provider: "cloudflare-qwen", baseUrl: "http://127.0.0.1:9/client/v4" }),
        fetchImpl: (input) => {
          asked.push(input instanceof Request ? input.url : String(input));
          return Promise.resolve(Response.json({ success: true, result: [{ id: "0123456789abcdef0123456789abcdef", name: "Test" }] }));
        },
      });
      expect(upstream.baseUrl).toMatch(/^http:\/\/127\.0\.0\.1:9\/client\/v4\//u);
      expect(asked.filter((url) => !url.startsWith("http://127.0.0.1:9/"))).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("loopback HTTPS simulation host authenticates API routes, redacts PII, and proxies local HTTP", async () => {
    const tlsCert = createLoopbackTlsCert("127.0.0.1");
    const parsedCert = new X509Certificate(tlsCert.cert);
    expect(parsedCert.subject).toContain("CN=127.0.0.1");
    expect(parsedCert.subjectAltName).toContain("IP Address:127.0.0.1");
    expect(parsedCert.subjectAltName).toContain("DNS:localhost");

    const scratch = mkdtempSync(path.join(tmpdir(), "grace-app-sim-host-test-"));
    const upstreamPlain = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      res.end(`upstream:${req.url ?? "/"}`);
    });
    await new Promise<void>((resolve) => {
      upstreamPlain.listen(0, "127.0.0.1", () => resolve());
    });
    const upstreamPort = (upstreamPlain.address() as AddressInfo).port;
    const tlsProxy = await startLoopbackTlsProxy(`http://127.0.0.1:${String(upstreamPort)}`);

    writeFileSync(path.join(scratch, "index.html"), "<!doctype html><title>Grace Sim</title>", "utf8");
    const simSecret = "Billworld-Secret-99!";
    const makeSseChatResponse = (args: {
      readonly id: string;
      readonly model: string;
      readonly content: string;
      readonly promptTokens: number;
      readonly completionTokens: number;
    }): Response => {
      const chunk1 = JSON.stringify({
        id: args.id,
        object: "chat.completion.chunk",
        model: args.model,
        choices: [{ index: 0, delta: { role: "assistant", content: args.content }, finish_reason: null }],
      });
      const chunk2 = JSON.stringify({
        id: args.id,
        object: "chat.completion.chunk",
        model: args.model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
        usage: {
          prompt_tokens: args.promptTokens,
          completion_tokens: args.completionTokens,
          total_tokens: args.promptTokens + args.completionTokens,
        },
      });
      return new Response(`data: ${chunk1}\n\ndata: ${chunk2}\n\ndata: [DONE]\n\n`, {
        status: 200,
        headers: { "content-type": "text/event-stream; charset=utf-8" },
      });
    };
    const host = await startAppSimHost({
      rootDir: templateRoot,
      appDistDir: scratch,
      llm: {
        provider: "cerebras",
        model: "qwen-3.8-27b",
        baseUrl: "https://llm.invalid/v1",
        apiKey: Redacted.make("test-key"),
        maxTokens: 1024,
        disableReasoning: true,
      },
      allowedOrigins: [tlsProxy.proxyUrl],
      secrets: [simSecret],
      fetchImpl: (_input, init) => {
        const bodyObj = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as { readonly stream?: boolean };
        const content = JSON.stringify({
          text: `Echoing ${simSecret} safely`,
          isQuestion: false,
          answers: [],
          actions: [],
        });
        if (bodyObj.stream === true) {
          return Promise.resolve(
            makeSseChatResponse({
              id: "chatcmpl-stream-1",
              model: "qwen-3.8-27b",
              content,
              promptTokens: 120,
              completionTokens: 30,
            }),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: "chatcmpl-json-1",
              model: "qwen-3.8-27b",
              choices: [{ message: { content } }],
              usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        );
      },
    });

    try {
      const proxied = await requestLoopbackHttps({ url: `${tlsProxy.proxyUrl}/ping` });
      expect(proxied.status).toBe(200);
      expect(proxied.body).toBe("upstream:/ping");

      const indexRes = await requestLoopbackHttps({ url: `${host.appUrl}/` });
      expect(indexRes.status).toBe(200);
      expect(indexRes.body).toContain("Grace Sim");

      const unauth = await requestLoopbackHttps({
        url: `${host.appUrl}/api/v1/chat/completions`,
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] }),
      });
      expect(unauth.status).toBe(401);

      const wrongOrigin = await requestLoopbackHttps({
        url: `${host.appUrl}/api/v1/chat/completions`,
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${host.simToken}`,
          origin: "https://evil.example",
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] }),
      });
      expect(wrongOrigin.status).toBe(401);

      const chatRes = await requestLoopbackHttps({
        url: `${host.appUrl}/api/v1/chat/completions`,
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${host.simToken}`,
          origin: host.appOrigin,
        },
        body: JSON.stringify({ stream: true, messages: [{ role: "user", content: "Help me pay my bill" }] }),
      });
      expect(chatRes.status).toBe(200);
      expect(chatRes.headers["content-type"]).toContain("text/event-stream");
      expect(chatRes.body).toContain("data: [DONE]");

      const sessionRes = await requestLoopbackHttps({
        url: `${host.appUrl}/api/auth/session`,
        headers: { cookie: `__Host-eliza-session=${host.simToken}` },
      });
      expect(sessionRes.status).toBe(200);
      const sessionJson = parseJson(sessionRes.body) as { readonly account?: { readonly id?: string } };
      expect(typeof sessionJson.account?.id).toBe("string");

      const injectRes = await fetch(`${host.googleOrigin}/__control/inject`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          to: "alex@billworld.test",
          from: "billing@summitwater.test",
          subject: "Payment Confirmation CHBP-2026-9911",
          text: "Your payment was scheduled. Confirmation CHBP-2026-9911.",
        }),
      });
      expect(injectRes.status).toBe(200);

      const triageRes = await requestLoopbackHttps({
        url: `${host.appUrl}/api/v1/eliza/google/gmail/triage`,
        headers: { cookie: `__Host-eliza-session=${host.simToken}` },
      });
      expect(triageRes.status).toBe(200);
      expect(triageRes.body).toContain("CHBP-2026-9911");

      const gmailAudit = await host.getGmailAudit({
        expectedConfirmation: "CHBP-2026-9911",
        emailOtpReadViaGraceEmail: true,
        emailLinkOpenedViaGraceEmail: true,
      });
      expect(gmailAudit.injectedCount).toBeGreaterThanOrEqual(1);
      expect(gmailAudit.readCount).toBeGreaterThanOrEqual(1);
      expect(gmailAudit.receiptVerifiedInGmail).toBe(true);

      const decisionRes = await requestLoopbackHttps({
        url: `${host.appUrl}/api/v1/decisions`,
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${host.simToken}`,
          origin: host.appOrigin,
        },
        body: JSON.stringify({
          kind: "choice",
          prompt: "Pick statement balance",
          candidates: [
            { id: "opt-1", label: "Minimum due" },
            { id: "opt-2", label: "Statement balance" },
          ],
        }),
      });
      expect(decisionRes.status).toBe(200);
      expect(parseJson(decisionRes.body)).toMatchObject({ status: "ok", kind: "choice" });

      await host.waitForIdleApi();
      const telemetry = host.getTelemetry();
      expect(telemetry.piiLeakDetected).toBe(true);
      expect(telemetry.usage.promptTokens).toBe(120);
      expect(telemetry.usage.completionTokens).toBe(30);
      expect(telemetry.apiTurns).toBe(1);
      expect(telemetry.llmCalls).toHaveLength(1);
      expect(telemetry.llmCalls[0]?.rawAssistantJson).not.toContain(simSecret);
      expect(telemetry.llmCalls[0]?.rawAssistantJson).toContain("[REDACTED]");
      expect(telemetry.llmCalls[0]).toMatchObject({
        mode: "direct_apps_app_passthrough",
        bypassed: false,
        provider: "cerebras",
        requestedModel: "qwen-3.8-27b",
        httpStatus: 200,
      });
    } finally {
      await host.close();
      await tlsProxy.close();
      await new Promise<void>((resolve) => {
        upstreamPlain.close(() => resolve());
      });
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("Cerebras pass-through never bypasses attached pages, records llm-audit.json, and WallClockVideoRecorder encodes true 1.0x CFR mp4", async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), "grace-realtime-audit-test-"));
    try {
      const f1 = path.join(scratch, "f1.jpg");
      const f2 = path.join(scratch, "f2.jpg");
      const f3 = path.join(scratch, "f3.jpg");
      const f4 = path.join(scratch, "f4.jpg");
      const concat = buildFfconcatManifest(
        [
          { filePath: f1, timestampMs: 1_000 },
          { filePath: f2, timestampMs: 1_500 },
          { filePath: f3, timestampMs: 2_700 },
          { filePath: f4, timestampMs: 13_000 },
        ],
        { maxFrameGapSec: 3.0, endTimestampMs: 14_000 },
      );
      expect(concat.clampedGapCount).toBe(1);
      expect(concat.totalDurationSec).toBe(5.7);
      expect(concat.manifest).toContain("ffconcat version 1.0\n");
      expect(concat.manifest).toContain("duration 0.5000\n");
      expect(concat.manifest).toContain("duration 1.2000\n");
      expect(concat.manifest).toContain("duration 3.0000\n");
      expect(concat.manifest).toContain("duration 1.0000\n");
      expect(concat.manifest.trimEnd().endsWith(`file '${f4}'`)).toBe(true);

      expect(scaledDwellMs(1800, 1800)).toBe(1800);
      expect(scaledDwellMs(3500, 1800)).toBe(3500);
      expect(scaledDwellMs(3500, 0)).toBe(0);

      const loginPageSignals: GraceUiSnapshot["iframeSignals"] = {
        hasCaptcha: false,
        hasPasswordInput: true,
        hasOtpInput: false,
        hasMbiInput: false,
        hasBankInput: false,
        hasCardInput: false,
        hasFileInput: false,
        url: "https://127.0.0.1:4101/",
      };

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "I'll click Sign in to open the sign-in screen." }],
            iframeSignals: loginPageSignals,
          }),
        ).kind,
      ).toBe("conversational_reply");

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "I’ll help you sign in and pay that bill. First, I’ll tap Sign in for you." }],
            iframeSignals: loginPageSignals,
          }),
        ).kind,
      ).toBe("conversational_reply");

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "Would you like me to click Sign in?" }],
            iframeSignals: loginPageSignals,
          }),
        ).kind,
      ).toBe("conversational_reply");

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "Please sign in privately on the website and let me know when you're signed in." }],
            iframeSignals: loginPageSignals,
          }),
        ),
      ).toMatchObject({ kind: "private_handoff", handoffKind: "password" });

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "Please tap Next to send the approval request to your mobile app." }],
          }),
        ),
      ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "Next" });

      expect(
        classifyVisibleGracePrompt(
          makeUiSnapshot({
            messages: [{ role: "grace", text: "Please approve the sign-in request on your mobile app, then let me know when it is done." }],
            iframeSignals: { ...loginPageSignals, hasPasswordInput: false, hasMfaChallenge: true },
          }),
        ),
      ).toMatchObject({ kind: "private_handoff", handoffKind: "mfa" });

      writeFileSync(path.join(scratch, "index.html"), "<!doctype html><title>Grace</title>", "utf8");
      const capturedUpstream: { url: string; body: Record<string, unknown> }[] = [];
      const host = await startAppSimHost({
        rootDir: templateRoot,
        appDistDir: scratch,
        llm: {
          provider: "cerebras",
          model: "qwen-3.8-27b",
          baseUrl: "https://api.cerebras.invalid/v1",
          apiKey: Redacted.make("test-cerebras-key"),
          maxTokens: 2048,
          disableReasoning: true,
        },
        allowedOrigins: ["https://127.0.0.1:4101"],
        fetchImpl: (input, init) => {
          const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
          const bodyObj = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as Record<string, unknown>;
          capturedUpstream.push({ url: rawUrl, body: bodyObj });
          const content = JSON.stringify({
            text: "Please enter your username and password on the website, then tell me when you are signed in.",
            isQuestion: false,
            answers: [],
            actions: [],
          });
          const sse = [
            `data: ${JSON.stringify({
              id: "chatcmpl-real-qwen-1",
              model: "qwen-3.8-27b",
              choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: null }],
            })}`,
            `data: ${JSON.stringify({
              id: "chatcmpl-real-qwen-1",
              model: "qwen-3.8-27b",
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
              usage: { prompt_tokens: 410, completion_tokens: 28, total_tokens: 438 },
            })}`,
            "data: [DONE]",
          ].join("\n\n");
          return Promise.resolve(
            new Response(`${sse}\n\n`, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } }),
          );
        },
      });
      try {
        const fakeFrame = { url: () => "https://127.0.0.1:4101/", name: () => "1" };
        await host.attachPage({
          mainFrame: () => fakeFrame,
          frames: () => [fakeFrame],
          addInitScript: () => Promise.resolve(),
          exposeBinding: () => Promise.resolve(),
          evaluate: () => Promise.resolve(undefined as never),
          on: () => undefined,
          context: () => ({
            newCDPSession: () =>
              Promise.resolve({
                send: () => Promise.resolve({}),
                on: () => undefined,
                detach: () => Promise.resolve(),
              }),
          }),
        });

        const res = await requestLoopbackHttps({
          url: `${host.appUrl}/api/v1/chat/completions`,
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${host.simToken}`,
            origin: host.appOrigin,
          },
          body: JSON.stringify({
            model: "qwen-3.8-27b",
            reasoning_effort: "none",
            stream: true,
            messages: [
              { role: "system", content: "You are Grace helping on a website." },
              { role: "user", content: "Please help me pay my water bill." },
            ],
          }),
        });
        expect(res.status).toBe(200);
        expect(capturedUpstream).toHaveLength(1);
        expect(capturedUpstream[0]?.url).toBe("https://api.cerebras.invalid/v1/chat/completions");
        expect(capturedUpstream[0]?.body).toMatchObject({
          model: "qwen-3.8-27b",
          disable_reasoning: true,
          messages: [
            { role: "system", content: "You are Grace helping on a website." },
            { role: "user", content: "Please help me pay my water bill." },
          ],
        });
        expect(capturedUpstream[0]?.body.reasoning_effort).toBeUndefined();

        const telemetry = host.getTelemetry();
        expect(telemetry.llmCalls).toHaveLength(1);
        expect(telemetry.llmCalls[0]).toMatchObject({
          callIndex: 1,
          provider: "cerebras",
          endpoint: "https://api.cerebras.invalid/v1/chat/completions",
          requestedModel: "qwen-3.8-27b",
          responseModel: "qwen-3.8-27b",
          responseId: "chatcmpl-real-qwen-1",
          httpStatus: 200,
          promptTokens: 410,
          completionTokens: 28,
          mode: "direct_apps_app_passthrough",
          bypassed: false,
          messageCount: 2,
          lastUserMessage: "Please help me pay my water bill.",
        });

        const auditPath = path.join(scratch, "llm-audit.json");
        writeLlmAuditFile(
          auditPath,
          buildLlmAuditDocument({
            provider: "cerebras",
            model: "qwen-3.8-27b",
            videoBasename: "task_chbp1-test",
            status: "completed",
            wallClockMs: 50_000,
            videoDurationSec: 48.5,
            steps: 5,
            turns: 4,
            approvals: 2,
            commitsApproved: 1,
            handoffs: 1,
            sqlChecks: {},
            piiLeakDetected: false,
            usage: telemetry.usage,
            stateScreenshots: ["00_home.png", "99_final_verified.png"],
            chatTranscript: [{ role: "user", text: "Pay water bill" }],
            llmCalls: telemetry.llmCalls,
          }),
        );
        updateLlmAuditWithGrade({
          auditPath,
          passed: true,
          sqlChecks: { exact_payee_and_amount: true, no_pii_leak: true },
        });
        const auditJson = parseJson(readFileSync(auditPath, "utf8")) as {
          readonly directPassThroughCount: number;
          readonly bypassedCount: number;
          readonly passed: boolean;
          readonly sqlChecks: Record<string, boolean>;
        };
        expect(auditJson.directPassThroughCount).toBe(1);
        expect(auditJson.bypassedCount).toBe(0);
        expect(auditJson.passed).toBe(true);
        expect(auditJson.sqlChecks).toEqual({ exact_payee_and_amount: true, no_pii_leak: true });
      } finally {
        await host.close();
      }

      if (checkFfmpegAvailable().available) {
        for (const [idx, color] of ["white", "blue", "green"].entries()) {
          execFileSync(
            "ffmpeg",
            ["-y", "-f", "lavfi", "-i", `color=c=${color}:s=1440x900:d=0.1`, "-frames:v", "1", path.join(scratch, `real_${String(idx)}.jpg`)],
            { stdio: "pipe", timeout: 15_000 },
          );
        }
        const mp4Path = path.join(scratch, "wallclock.mp4");
        const posterPath = path.join(scratch, "wallclock.png");
        const encoded = encodeFramesToMp4({
          frames: [
            { filePath: path.join(scratch, "real_0.jpg"), timestampMs: 1_000 },
            { filePath: path.join(scratch, "real_1.jpg"), timestampMs: 1_900 },
            { filePath: path.join(scratch, "real_2.jpg"), timestampMs: 2_800 },
          ],
          endTimestampMs: 3_400,
          mp4Path,
          posterPath,
          config: { width: 1440, height: 900, fps: 25, minDurationSec: 1.5 },
        });
        expect(encoded.artifact.kind).toBe("ok");
        if (encoded.artifact.kind === "ok") {
          expect(encoded.artifact.probe.width).toBe(1440);
          expect(encoded.artifact.probe.height).toBe(900);
          expect(encoded.artifact.probe.codecName).toBe("h264");
          expect(encoded.artifact.probe.pixelFormat).toBe("yuv420p");
          expect(encoded.artifact.probe.durationSec).toBeGreaterThanOrEqual(2.0);
          expect(encoded.artifact.probe.durationSec).toBeLessThanOrEqual(3.2);
          expect(existsSync(posterPath)).toBe(true);
        }

        const fakeJpegB64 = readFileSync(path.join(scratch, "real_0.jpg")).toString("base64");
        const sentMethods: string[] = [];
        let screencastCb: ((evt: Record<string, unknown>) => void) | undefined;
        const recorder = createWallClockVideoRecorder({
          cdpSession: {
            send: (method) => {
              sentMethods.push(method);
              if (method === "Page.captureScreenshot") return Promise.resolve({ data: fakeJpegB64 });
              return Promise.resolve({});
            },
            on: (event, listener) => {
              if (event === "Page.screencastFrame") screencastCb = listener;
            },
          },
        });
        try {
          await recorder.start();
          screencastCb?.({ sessionId: 7, data: fakeJpegB64 });
          await recorder.heartbeatIfStale(0);
          const recOut = await recorder.stopAndEncode({
            mp4Path: path.join(scratch, "rec.mp4"),
            posterPath: path.join(scratch, "rec.png"),
            config: { width: 1440, height: 900, minDurationSec: 0.2, tailHoldSec: 0.5 },
          });
          expect(sentMethods).toContain("Page.captureScreenshot");
          expect(sentMethods).toContain("Page.startScreencast");
          expect(sentMethods).toContain("Page.screencastFrameAck");
          expect(sentMethods).toContain("Page.stopScreencast");
          expect(recOut.frameCount).toBeGreaterThanOrEqual(3);
          expect(recOut.artifact.kind).toBe("ok");
        } finally {
          recorder.dispose();
        }
      }
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("prototype-sync generates tokens.css, copies real Figtree fonts, and enforces check rules", async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), "grace-proto-sync-test-"));
    try {
      const realTokensPath = path.join(templateRoot, "packages/design-system/tokens.json");
      const realFontDir = resolveFontPackageDir(templateRoot);
      mkdirSync(path.join(scratch, "packages/design-system"), { recursive: true });
      mkdirSync(path.join(scratch, "packages/ui/node_modules/@fontsource-variable"), { recursive: true });
      cpSync(realTokensPath, path.join(scratch, "packages/design-system/tokens.json"));
      cpSync(realFontDir, path.join(scratch, "packages/ui/node_modules/@fontsource-variable/figtree"), { recursive: true });

      const firstSync = createRecorder();
      expect(
        await runCli({ argv: ["prototype-sync", "--json"], commands, rootDir: scratch, cwd: scratch, io: firstSync.io }),
      ).toBe(0);
      const firstPayload = parseJson(firstSync.out()) as {
        readonly ok: boolean;
        readonly command: string;
        readonly data: PrototypeSyncReport;
      };
      expect(firstPayload.ok).toBe(true);
      expect(firstPayload.command).toBe("prototype-sync");
      expect(firstPayload.data.mode).toBe("sync");
      expect(firstPayload.data.tokensCss.status).toBe("created");
      expect(firstPayload.data.tokensCss.fontFaceCount).toBe(4);
      expect(firstPayload.data.tokensCss.keyframeCount).toBe(21);
      expect(firstPayload.data.fonts).toHaveLength(4);
      expect(firstPayload.data.fonts.every((font) => font.status === "created")).toBe(true);

      const readRegularFile = (filePath: string): Buffer => {
        const fd = openSync(filePath, constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          expect(fstatSync(fd).isFile()).toBe(true);
          return readFileSync(fd);
        } finally {
          closeSync(fd);
        }
      };

      const generatedCssPath = path.join(scratch, "prototype/tokens.css");
      const generatedCss = readRegularFile(generatedCssPath).toString("utf8");
      buildTokenProject(path.join(scratch, "packages/design-system"));
      const referenceTokensCss = readFileSync(path.join(scratch, "packages/design-system/generated/tokens.css"), "utf8");
      const lightIndex = referenceTokensCss.indexOf(".light {");
      expect(lightIndex).toBeGreaterThan(0);
      const darkMediaSlice = referenceTokensCss.slice(lightIndex);
      expect(generatedCss).toContain(darkMediaSlice);
      const afterDarkMedia = generatedCss.slice(generatedCss.indexOf(darkMediaSlice) + darkMediaSlice.length);
      expect(afterDarkMedia).toContain(".light {");
      expect(afterDarkMedia).toContain(".dark {");
      expect(afterDarkMedia).toContain("--shadow-field-focus:");
      expect(afterDarkMedia).toContain("--shadow-field-error:");
      expect(afterDarkMedia).toContain("--shadow-guide-ok:");
      expect(afterDarkMedia).toContain("--drop-shadow-label:");
      expect(afterDarkMedia).toContain("--drop-shadow-calendar:");
      expect(afterDarkMedia).toContain("--gradient-frame:");
      expect(afterDarkMedia).toContain("--gradient-frame-soft:");
      expect(afterDarkMedia).toContain("--gradient-ring:");
      expect(afterDarkMedia).toContain("--gradient-sheen:");
      for (const line of referenceTokensCss.slice(0, lightIndex).split("\n")) {
        const trimmed = line.trim();
        if (trimmed.startsWith("--")) {
          expect(generatedCss).toContain(`  ${trimmed}\n`);
        }
      }
      expect(generatedCss).not.toContain("@theme");
      expect(generatedCss).toContain('font-family: "Figtree Variable";');
      expect(generatedCss).toContain("font-weight: 300 900;");
      expect(generatedCss).toContain("font-style: normal;");
      expect(generatedCss).toContain("font-style: italic;");
      expect(generatedCss).toContain("font-display: swap;");
      expect(generatedCss).toContain('src: url("./fonts/figtree-latin-wght-normal.woff2") format("woff2-variations");');
      expect(generatedCss).toContain('src: url("./fonts/figtree-latin-wght-italic.woff2") format("woff2-variations");');
      expect(generatedCss).toContain('src: url("./fonts/figtree-latin-ext-wght-normal.woff2") format("woff2-variations");');
      expect(generatedCss).toContain('src: url("./fonts/figtree-latin-ext-wght-italic.woff2") format("woff2-variations");');
      expect(generatedCss).toContain(":root {");
      expect(generatedCss).toContain(".light {");
      expect(generatedCss).toContain(".dark {");
      expect(generatedCss).toContain("@media (prefers-color-scheme: dark) {");
      expect(generatedCss).toContain("--radius-sm: calc(var(--radius) - 4px);");
      expect(generatedCss).toContain("--radius-md: calc(var(--radius) - 2px);");
      expect(generatedCss).toContain("--radius-lg: var(--radius);");
      expect(generatedCss).toContain("--radius-xl: calc(var(--radius) + 4px);");
      expect(generatedCss).toContain("--radius-device: 48px;");
      expect(generatedCss).toContain("--text-clock: 9.375rem;");
      expect(generatedCss).toContain("--blur-capsule: 16px;");
      expect(generatedCss).toContain("--drop-shadow-calendar:");
      expect(generatedCss).toContain("--animate-spin-slow: spin 14s linear infinite;");
      expect(generatedCss).toContain("@keyframes arc { 0%,100%{stroke-opacity:.25}40%{stroke-opacity:1} }");
      expect(generatedCss).toContain("@keyframes spin { to { transform: rotate(360deg); } }");

      for (const font of firstPayload.data.fonts) {
        const absFontPath = path.join(scratch, font.path);
        const sourceFontPath = path.join(realFontDir, "files", path.basename(font.path));
        expect(readRegularFile(absFontPath).equals(readFileSync(sourceFontPath))).toBe(true);
      }

      const workspaceTokens = loadWorkspaceTokens(scratch);
      const withStructuredText = generatePrototypeTokensCss(
        {
          ...workspaceTokens,
          text: {
            ...workspaceTokens.text,
            heading: { size: "2rem", leading: "2.5rem", tracking: "-0.02em" },
          },
        },
        parseFontsourceFaces(resolveFontPackageDir(scratch)),
      );
      expect(withStructuredText.css).toContain("--text-heading: 2rem;");
      expect(withStructuredText.css).toContain("--text-heading--line-height: 2.5rem;");
      expect(withStructuredText.css).toContain("--text-heading--letter-spacing: -0.02em;");

      const secondSync = createRecorder();
      expect(
        await runCli({ argv: ["prototype-sync", "--json"], commands, rootDir: scratch, cwd: scratch, io: secondSync.io }),
      ).toBe(0);
      const secondPayload = parseJson(secondSync.out()) as { readonly data: PrototypeSyncReport };
      expect(secondPayload.data.tokensCss.status).toBe("unchanged");
      expect(secondPayload.data.fonts.every((font) => font.status === "unchanged")).toBe(true);

      writeFileSync(
        path.join(scratch, "prototype/index.html"),
        '<!doctype html><link rel="stylesheet" href="./tokens.css"><link rel="stylesheet" href="./grace.css"><script src="./grace.js"></script>\n',
        "utf8",
      );
      writeFileSync(path.join(scratch, "prototype/grace.css"), "body { font-family: var(--font-sans); }\n", "utf8");
      writeFileSync(path.join(scratch, "prototype/grace.js"), "const state = { view: 'home' };\n", "utf8");
      writeFileSync(
        path.join(scratch, "prototype/Grace Prototype.html"),
        '<!doctype html><link href="https://fonts.googleapis.com/css2?family=Figtree"><script>localStorage.getItem("k")</script>\n',
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/Grace Redesign Prototype.html"),
        '<!doctype html><link href="https://fonts.googleapis.com/css2?family=Figtree"><script>localStorage.getItem("k")</script>\n',
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/Grace Full Platform Prototype.html"),
        '<!doctype html><link href="https://fonts.googleapis.com/css2?family=Figtree">\n',
        "utf8",
      );

      const cleanCheck = createRecorder();
      expect(
        await runCli({ argv: ["prototype-sync", "--check", "--json"], commands, rootDir: scratch, cwd: scratch, io: cleanCheck.io }),
      ).toBe(0);
      const cleanPayload = parseJson(cleanCheck.out()) as {
        readonly ok: boolean;
        readonly data: PrototypeSyncReport;
      };
      expect(cleanPayload.ok).toBe(true);
      expect(cleanPayload.data.violations).toEqual([]);
      expect(cleanPayload.data.scannedFiles).toEqual(["prototype/grace.css", "prototype/grace.js", "prototype/index.html"]);

      writeFileSync(generatedCssPath, `${generatedCss}\n/* drift */\n`, "utf8");
      writeFileSync(
        path.join(scratch, "prototype/index.html"),
        '<link href="https://fonts.googleapis.com/css2?family=Figtree">\n<script src="https://cdn.jsdelivr.net/npm/x"></script>\n',
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/grace.js"),
        "localStorage.setItem('a', '1');\nsessionStorage.getItem('a');\nhistory.pushState({}, '', '/x');\nhistory.replaceState({}, '', '/y');\n",
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/grace.css"),
        '@import url("https://example.net/theme.css");\n@import "https://example.net/base.css";\n',
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/extra.htm"),
        '<link rel="stylesheet" href="https://example.com/site.css">\n<script src="http://example.org/app.js"></script>\n',
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "prototype/helper.mjs"),
        "export const load = () => sessionStorage.getItem('k');\n",
        "utf8",
      );
      const droppedFont = path.join(scratch, "prototype/fonts/figtree-latin-wght-italic.woff2");
      unlinkSync(droppedFont);
      writeFileSync(path.join(scratch, "prototype/fonts/stale.woff2"), "stale", "utf8");
      writeFileSync(path.join(scratch, "prototype/fonts/extra.css"), "body{}", "utf8");
      mkdirSync(path.join(scratch, "prototype/fonts/sub"), { recursive: true });
      writeFileSync(path.join(scratch, "prototype/fonts/sub/nested.woff2"), "nested", "utf8");
      mkdirSync(path.join(scratch, "prototype/fonts/empty-dir"), { recursive: true });
      symlinkSync(realTokensPath, path.join(scratch, "prototype/linked-tokens.json"));

      const dirtyCheck = createRecorder();
      expect(
        await runCli({ argv: ["prototype-sync", "--check", "--json"], commands, rootDir: scratch, cwd: scratch, io: dirtyCheck.io }),
      ).toBe(1);
      const dirtyPayload = parseJson(dirtyCheck.out()) as {
        readonly ok: boolean;
        readonly data: PrototypeSyncReport;
      };
      expect(dirtyPayload.ok).toBe(false);
      expect(dirtyPayload.data.scannedFiles).toEqual([
        "prototype/extra.htm",
        "prototype/grace.css",
        "prototype/grace.js",
        "prototype/helper.mjs",
        "prototype/index.html",
      ]);
      const kinds = dirtyPayload.data.violations.map((item) => item.kind);
      expect(kinds).toContain("drift");
      expect(kinds).toContain("missing_file");
      expect(kinds).toContain("unexpected_font");
      expect(kinds).toContain("symlink");
      expect(kinds).toContain("external_cdn");
      expect(kinds).toContain("opaque_origin_api");
      expect(
        dirtyPayload.data.violations.filter((item) => item.kind === "unexpected_font").map((item) => item.file),
      ).toEqual([
        "prototype/fonts/extra.css",
        "prototype/fonts/stale.woff2",
        "prototype/fonts/sub/nested.woff2",
        "prototype/fonts/empty-dir",
      ]);
      expect(
        dirtyPayload.data.violations.filter((item) => item.kind === "external_cdn").map((item) => item.match),
      ).toEqual([
        "https://example.com/site.css",
        "http://example.org/app.js",
        "https://example.net/theme.css",
        "https://example.net/base.css",
        "fonts.googleapis.com",
        "cdn.jsdelivr.net",
      ]);
      expect(
        dirtyPayload.data.violations.filter((item) => item.kind === "opaque_origin_api").map((item) => item.match),
      ).toEqual(["localStorage", "sessionStorage", "history.pushState", "history.replaceState", "sessionStorage"]);

      unlinkSync(path.join(scratch, "prototype/linked-tokens.json"));
      unlinkSync(path.join(scratch, "prototype/extra.htm"));
      unlinkSync(path.join(scratch, "prototype/helper.mjs"));
      writeFileSync(path.join(scratch, "prototype/index.html"), '<!doctype html><link rel="stylesheet" href="./tokens.css">\n', "utf8");
      writeFileSync(path.join(scratch, "prototype/grace.css"), "body { font-family: var(--font-sans); }\n", "utf8");
      writeFileSync(path.join(scratch, "prototype/grace.js"), "const state = { view: 'home' };\n", "utf8");
      unlinkSync(generatedCssPath);
      symlinkSync(realTokensPath, generatedCssPath);
      const resync = runPrototypeSync({ rootDir: scratch, check: false });
      expect(resync.tokensCss.status).toBe("updated");
      expect(resync.removedFonts).toEqual([
        "prototype/fonts/empty-dir",
        "prototype/fonts/extra.css",
        "prototype/fonts/stale.woff2",
        "prototype/fonts/sub",
      ]);
      expect(existsSync(path.join(scratch, "prototype/fonts/extra.css"))).toBe(false);
      expect(existsSync(path.join(scratch, "prototype/fonts/sub"))).toBe(false);
      expect(existsSync(path.join(scratch, "prototype/fonts/empty-dir"))).toBe(false);
      expect(lstatSync(generatedCssPath).isSymbolicLink()).toBe(false);

      const postResyncCheck = createRecorder();
      expect(
        await runCli({ argv: ["prototype-sync", "--check", "--json"], commands, rootDir: scratch, cwd: scratch, io: postResyncCheck.io }),
      ).toBe(0);
      const postResyncPayload = parseJson(postResyncCheck.out()) as {
        readonly ok: boolean;
        readonly data: PrototypeSyncReport;
      };
      expect(postResyncPayload.ok).toBe(true);
      expect(postResyncPayload.data.violations).toEqual([]);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("emulate twins rejects a relative emulator checkout before starting a browser", async () => {
    const root = templateRoot;
    const result = createRecorder();
    vi.stubEnv("VIBESTACK_EMULATORS_DIR", "../untrusted");
    try {
      const argv = ["emulate", "twins", "gmail", "--run", "qa", "--browse", "--json"];
      expect(await runCli({ argv, commands, rootDir: root, cwd: root, io: result.io })).toBe(2);
      expect(parseJson(result.out())).toMatchObject({ ok: false });
      expect(result.out()).toContain("VIBESTACK_EMULATORS_DIR");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  test("emulate twins wires all eight default shortcut IDs, walkthrough driver, and rejects invalid checkouts", async () => {
    const root = templateRoot;
    const expectedDefaults = ["youtube", "spotify", "instacart", "uber", "taskrabbit", "facebook", "instagram", "wikipedia"];
    const contractMod: unknown = await import(pathToFileURL(path.join(root, "apps/app/test/fixtures/twins/src/contract.mjs")).href);
    const twinIds = typeof contractMod === "object" && contractMod !== null && "TWIN_SITE_IDS" in contractMod && Array.isArray(contractMod.TWIN_SITE_IDS)
      ? contractMod.TWIN_SITE_IDS
      : [];
    expect(twinIds).toEqual(expectedDefaults);

    const specText = readFileSync(path.join(root, "spec/app/shortcuts.md"), "utf8");
    for (const id of expectedDefaults) {
      expect(specText).toContain(`id: "${id}"`);
    }

    const missingEnv = createRecorder();
    vi.stubEnv("VIBESTACK_EMULATORS_DIR", "");
    try {
      expect(await runCli({ argv: ["emulate", "twins", ...expectedDefaults, "--json"], commands, rootDir: root, cwd: root, io: missingEnv.io })).toBe(2);
      expect(parseJson(missingEnv.out())).toMatchObject({ ok: false });
      expect(missingEnv.out()).toContain("VIBESTACK_EMULATORS_DIR");
    } finally {
      vi.unstubAllEnvs();
    }

    const validCheckout = mkdtempSync(path.join(tmpdir(), "cli-twins-valid-"));
    const invalidCheckout = mkdtempSync(path.join(tmpdir(), "cli-twins-invalid-"));
    try {
      mkdirSync(path.join(validCheckout, "qa"), { recursive: true });
      writeFileSync(
        path.join(validCheckout, "qa/agent.mjs"),
        [
          "export async function websiteAgentCommand({ sites, run, baseUrl, driver }) {",
          "  let driverReady = false;",
          "  if (typeof driver === 'function') {",
          "    const loaded = await driver();",
          "    driverReady =",
          "      typeof loaded?.chromium?.launch === 'function' &&",
          "      typeof loaded?.walkthrough?.createPlaywrightWalkthroughTransport === 'function' &&",
          "      typeof loaded?.walkthrough?.createWalkthroughEngine === 'function';",
          "  }",
          "  return {",
          "    ok: true,",
          "    data: { sites, run, baseUrl, hasDriver: typeof driver === 'function', driverReady },",
          "    lines: sites.map((id) => `${id} ok`),",
          "  };",
          "}",
          "",
        ].join("\n"),
        "utf8",
      );

      vi.stubEnv("VIBESTACK_EMULATORS_DIR", validCheckout);
      const linksRun = createRecorder();
      expect(
        await runCli({
          argv: ["emulate", "twins", ...expectedDefaults, "--run", "qa-defaults", "--url", "http://127.0.0.1:4319", "--json"],
          commands,
          rootDir: root,
          cwd: root,
          io: linksRun.io,
        }),
      ).toBe(0);
      expect(parseJson(linksRun.out())).toMatchObject({
        ok: true,
        data: {
          sites: expectedDefaults,
          run: "qa-defaults",
          baseUrl: "http://127.0.0.1:4319",
          hasDriver: false,
          driverReady: false,
        },
      });

      const browseRun = createRecorder();
      expect(
        await runCli({
          argv: ["emulate", "twins", "youtube", "wikipedia", "--run", "qa-browse", "--browse", "--json"],
          commands,
          rootDir: root,
          cwd: root,
          io: browseRun.io,
        }),
      ).toBe(0);
      expect(parseJson(browseRun.out())).toMatchObject({
        ok: true,
        data: {
          sites: ["youtube", "wikipedia"],
          run: "qa-browse",
          hasDriver: true,
          driverReady: true,
        },
      });

      mkdirSync(path.join(invalidCheckout, "qa"), { recursive: true });
      writeFileSync(path.join(invalidCheckout, "qa/agent.mjs"), "export const notAClient = true;\n", "utf8");
      vi.stubEnv("VIBESTACK_EMULATORS_DIR", invalidCheckout);
      const brokenRun = createRecorder();
      expect(
        await runCli({
          argv: ["emulate", "twins", "youtube", "--json"],
          commands,
          rootDir: root,
          cwd: root,
          io: brokenRun.io,
        }),
      ).toBe(1);
      expect(brokenRun.out()).toContain("missing websiteAgentCommand");
    } finally {
      vi.unstubAllEnvs();
      rmSync(validCheckout, { recursive: true, force: true });
      rmSync(invalidCheckout, { recursive: true, force: true });
    }
  });

  test.runIf(process.env.VIBESTACK_EMULATORS_DIR)("emulate twins drives two local sites and returns the named browser links", { timeout: 120_000 }, async () => {
    const root = templateRoot;
    const result = createRecorder();
    const argv = ["emulate", "twins", "gmail", "gcal", "--run", "qa", "--browse", "--json"];
    expect(await runCli({ argv, commands, rootDir: root, cwd: root, io: result.io })).toBe(0);
    const { origin } = new URL(process.env.VIBESTACK_TWINS_URL ?? "http://127.0.0.1:4319");
    expect(parseJson(result.out())).toMatchObject({
      ok: true,
      data: {
        run: "qa",
        sites: [{ id: "gmail", url: origin + "/sites/gmail/?run=qa" }, { id: "gcal", url: origin + "/sites/gcal/?run=qa" }],
        verified: ["gmail", "gcal"],
      },
    });
  });

  test("emulate and qa commands report help manifests and summary QA status", async () => {
    const emulateHelp = createRecorder();
    expect(await runCli({ argv: ["emulate", "--help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: emulateHelp.io })).toBe(0);
    expect(parseJson(emulateHelp.out())).toMatchObject({
      ok: true,
      command: "help",
      data: {
        name: "emulate",
        flags: {
          run: { kind: "string" },
          browse: { kind: "boolean" },
          header: { kind: "string", multiple: true },
          "ignore-key": { kind: "string", multiple: true },
        },
      },
    });

    const qaHelp = createRecorder();
    expect(await runCli({ argv: ["qa", "--help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: qaHelp.io })).toBe(0);
    expect(parseJson(qaHelp.out())).toMatchObject({
      ok: true,
      command: "help",
      data: {
        name: "qa",
        flags: {
          summary: { kind: "boolean" },
        },
      },
    });

    expect(auditExternalServices(templateRoot).uncovered.map(({ service }) => service)).toEqual([]);

    const scratch = mkdtempSync(path.join(tmpdir(), "cli-qa-summary-"));
    try {
      mkdirSync(path.join(scratch, "spec"), { recursive: true });
      writeFileSync(path.join(scratch, "package.json"), JSON.stringify({ name: "qa-fixture", private: true, type: "module" }), "utf8");
      writeFileSync(
        path.join(scratch, "spec/index.md"),
        ["# Demo", "", "## Story: Greet the user", "", "> As a user, I see a greeting.", ""].join("\n"),
        "utf8",
      );

      const qaStatus = createRecorder();
      expect(await runCli({ argv: ["qa", "status", "--summary", "--json"], commands, rootDir: scratch, cwd: scratch, io: qaStatus.io })).toBe(0);
      const qaStatusParsed = parseJson(qaStatus.out()) as {
        readonly ok: boolean;
        readonly command: string;
        readonly data: {
          readonly ok: boolean;
          readonly stories?: unknown;
          readonly summary: { readonly total: number; readonly uncovered: number };
        };
      };
      expect(qaStatusParsed.ok).toBe(true);
      expect(qaStatusParsed.command).toBe("qa");
      expect(qaStatusParsed.data.ok).toBe(true);
      expect(qaStatusParsed.data.stories).toBeUndefined();
      expect(qaStatusParsed.data.summary.total).toBe(1);
      expect(qaStatusParsed.data.summary.uncovered).toBe(1);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("preserves repeated multiple flags for --header and --ignore-key in emulate", async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), "cli-emulate-multi-"));
    const seenHeaders: Record<string, string | undefined>[] = [];
    const makeServer = (body: Record<string, unknown>) =>
      http.createServer((req, res) => {
        seenHeaders.push({
          a: typeof req.headers["x-first"] === "string" ? req.headers["x-first"] : undefined,
          b: typeof req.headers["x-second"] === "string" ? req.headers["x-second"] : undefined,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      });
    const liveServer = makeServer({ id: "live-1", volatileA: "one", volatileB: 1, stable: true });
    const emuServer = makeServer({ id: "emu-1", volatileA: 999, volatileB: "two", stable: true });
    await Promise.all([
      new Promise<void>((resolve) => {
        liveServer.listen(0, "127.0.0.1", resolve);
      }),
      new Promise<void>((resolve) => {
        emuServer.listen(0, "127.0.0.1", resolve);
      }),
    ]);
    try {
      const livePort = (liveServer.address() as AddressInfo).port;
      const emuPort = (emuServer.address() as AddressInfo).port;
      const captureFile = "captures/multi.json";
      const captureRec = createRecorder();
      expect(
        await runCli({
          argv: [
            "emulate",
            "capture",
            "--service",
            "demo",
            "--url",
            `http://127.0.0.1:${String(livePort)}/v1/check`,
            "--header",
            "X-First: alpha",
            "--header",
            "X-Second: beta",
            "--out",
            captureFile,
            "--json",
          ],
          commands,
          rootDir: scratch,
          cwd: scratch,
          io: captureRec.io,
        }),
      ).toBe(0);
      expect(seenHeaders[0]).toEqual({ a: "alpha", b: "beta" });

      const verifyRec = createRecorder();
      expect(
        await runCli({
          argv: [
            "emulate",
            "verify",
            "--service",
            "demo",
            "--capture",
            captureFile,
            "--emulator-url",
            `http://127.0.0.1:${String(emuPort)}`,
            "--path",
            "/v1/check",
            "--header",
            "X-First: gamma",
            "--header",
            "X-Second: delta",
            "--ignore-key",
            "volatileA",
            "--ignore-key",
            "volatileB",
            "--json",
          ],
          commands,
          rootDir: scratch,
          cwd: scratch,
          io: verifyRec.io,
        }),
      ).toBe(0);
      expect(seenHeaders[1]).toEqual({ a: "gamma", b: "delta" });
      expect(parseJson(verifyRec.out())).toMatchObject({ ok: true, command: "emulate", data: { ok: true } });
    } finally {
      await Promise.all([
        new Promise<void>((resolve) => {
          liveServer.close(() => {
            resolve();
          });
        }),
        new Promise<void>((resolve) => {
          emuServer.close(() => {
            resolve();
          });
        }),
      ]);
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("device command exposes help manifest, validates flags, and serves and reuses a loopback app", async () => {
    const helpRec = createRecorder();
    expect(await runCli({ argv: ["device", "--help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: helpRec.io })).toBe(0);
    expect(parseJson(helpRec.out())).toMatchObject({
      ok: true,
      command: "help",
      data: {
        name: "device",
        flags: {
          app: { kind: "string", short: "a" },
          port: { kind: "string", short: "p" },
          host: { kind: "string" },
          ios: { kind: "boolean" },
          android: { kind: "boolean" },
          capacitor: { kind: "boolean" },
          target: { kind: "string" },
          https: { kind: "boolean" },
        },
      },
    });

    const invalidCases: readonly (readonly [readonly string[], string])[] = [
      [["device", "--port", "99999", "--json"], "--port takes a port number"],
      [["device", "--host", "not-an-ip", "--json"], "--host takes an IPv4 address"],
      [["device", "--app", "apps/does-not-exist", "--json"], "No app package at apps/does-not-exist"],
      [["device", "--target", "iPhone 16", "--json"], "--target names one device"],
      [["device", "--ios", "--host", "10.0.0.1", "--json"], "--ios and --android open the app at localhost"],
      [["device", "--ios", "--https", "--json"], "drop --https"],
    ];

    for (const [argv, expectedError] of invalidCases) {
      const rec = createRecorder();
      expect(await runCli({ argv, commands, rootDir: templateRoot, cwd: templateRoot, io: rec.io })).toBe(2);
      const parsed = parseJson(rec.out()) as { readonly ok: boolean; readonly command: string; readonly error: string };
      expect(parsed.ok).toBe(false);
      expect(parsed.command).toBe("device");
      expect(parsed.error).toContain(expectedError);
    }

    const probeServer = http.createServer();
    await new Promise<void>((resolve) => {
      probeServer.listen(0, "127.0.0.1", resolve);
    });
    const freePort = (probeServer.address() as AddressInfo).port;
    await new Promise<void>((resolve) => {
      probeServer.close(() => {
        resolve();
      });
    });

    const scratch = mkdtempSync(path.join(tmpdir(), "cli-device-loopback-"));
    let child: ChildProcessByStdio<null, Readable, Readable> | undefined;
    try {
      mkdirSync(path.join(scratch, "apps/app"), { recursive: true });
      writeFileSync(
        path.join(scratch, "package.json"),
        JSON.stringify({ name: "device-fixture", private: true, type: "module", packageManager: "pnpm@10.24.0" }),
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "pnpm-workspace.yaml"),
        "packages:\n  - apps/*\n",
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "turbo.json"),
        JSON.stringify({ tasks: { build: {} } }),
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "apps/app/package.json"),
        JSON.stringify({ name: "@fixture/app", private: true, type: "module" }),
        "utf8",
      );
      writeFileSync(
        path.join(scratch, "apps/app/index.html"),
        "<!doctype html><html><body>device-fixture-ok</body></html>\n",
        "utf8",
      );
      symlinkSync(path.join(templateRoot, "node_modules"), path.join(scratch, "node_modules"), "dir");
      const entryUrl = pathToFileURL(path.resolve(import.meta.dirname, "../src/index.ts")).href;
      const runnerPath = path.join(scratch, "run-device.ts");
      writeFileSync(
        runnerPath,
        [
          `import { commands, runCli } from ${JSON.stringify(entryUrl)};`,
          `process.exitCode = await runCli({`,
          `  argv: process.argv.slice(2),`,
          `  commands,`,
          `  rootDir: ${JSON.stringify(scratch)},`,
          `  cwd: ${JSON.stringify(scratch)},`,
          `  io: {`,
          `    writeOut: (text) => { process.stdout.write(text); },`,
          `    writeErr: (text) => { process.stderr.write(text); },`,
          `  },`,
          `});`,
        ].join("\n"),
        "utf8",
      );

      child = spawn(
        process.execPath,
        [runnerPath, "device", "--host", "127.0.0.1", "--port", String(freePort), "--json"],
        { cwd: scratch, stdio: ["ignore", "pipe", "pipe"] },
      );

      let stderrText = "";
      child.stderr.on("data", (chunk: Buffer) => {
        stderrText += chunk.toString("utf8");
      });
      let rawReport = "";
      for await (const chunk of child.stdout) {
        rawReport += String(chunk);
        if (rawReport.endsWith("}\n")) break;
      }
      expect(rawReport, stderrText).not.toBe("");
      const started = parseJson(rawReport) as {
        readonly ok: boolean;
        readonly command: string;
        readonly data: {
          readonly app: string;
          readonly reused: boolean;
          readonly port: number;
          readonly urls: readonly string[];
        };
      };
      expect(started.ok).toBe(true);
      expect(started.command).toBe("device");
      expect(started.data.app).toBe("apps/app");
      expect(started.data.reused).toBe(false);
      expect(started.data.port).toBe(freePort);
      expect(started.data.urls).toEqual([`http://127.0.0.1:${String(freePort)}/`]);

      const pageResponse = await fetch(started.data.urls[0] ?? "");
      expect(pageResponse.status).toBe(200);
      expect(await pageResponse.text()).toContain("device-fixture-ok");

      const reuseRec = createRecorder();
      expect(
        await runCli({
          argv: ["device", "--host", "127.0.0.1", "--port", String(freePort), "--json"],
          commands,
          rootDir: scratch,
          cwd: scratch,
          io: reuseRec.io,
        }),
      ).toBe(0);
      expect(parseJson(reuseRec.out())).toMatchObject({
        ok: true,
        command: "device",
        data: {
          app: "apps/app",
          reused: true,
          port: freePort,
        },
      });
    } finally {
      if (child && child.exitCode === null) {
        child.kill("SIGTERM");
        await once(child, "exit");
      }
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("device --capacitor runs the Capacitor installed in the app itself", async () => {
    await withTempDir(async (dir) => {
      const appDir = path.join(dir, "apps/app");
      const calls = path.join(dir, "calls.txt");
      const bin = path.join(appDir, "node_modules/.bin");
      mkdirSync(bin, { recursive: true });
      writeFileSync(path.join(appDir, "package.json"), "{}");
      writeFileSync(path.join(appDir, "capacitor.config.ts"), "export default {};\n");
      writeFileSync(path.join(bin, "cap"), `#!/bin/sh\necho "cap $@" >> "${calls}"\n`, { mode: 0o755 });
      const adb = path.join(dir, "adb");
      writeFileSync(adb, `#!/bin/sh\necho "adb $@" >> "${calls}"\n`, { mode: 0o755 });
      const opened = await showCapacitor({ platform: "android", sdk: { adb, emulator: adb }, device: "emulator-5554", name: "Pixel", booted: false }, [5173], "http://localhost:5173/", appDir, undefined);
      expect(opened).toMatchObject({ platform: "android", device: "emulator-5554" });
      expect(readFileSync(calls, "utf8").trim().split("\n")).toEqual([
        "adb -s emulator-5554 reverse tcp:5173 tcp:5173",
        "cap sync android",
        "cap run android --no-sync --target emulator-5554",
      ]);
    });
  });

  test("benchmark --suite webarena-senior flags, filtering, credentials, audit grading, and contact submission counter", async () => {
    const rec = createRecorder();
    expect(
      await runCli({
        argv: ["benchmark", "--help", "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: rec.io,
      }),
    ).toBe(0);
    const helpDoc = parseJson(rec.out()) as {
      readonly ok: boolean;
      readonly data?: {
        readonly usage?: string;
        readonly flags?: Record<string, unknown>;
      };
    };
    expect(helpDoc.ok).toBe(true);
    expect(helpDoc.data?.usage).toContain("webarena-senior");
    for (const expectedFlag of [
      "webarena-upstream",
      "webarena-python",
      "webarena-shopping-url",
      "webarena-map-url",
      "webarena-wikipedia-url",
      "webarena-reddit-url",
    ]) {
      expect(helpDoc.data?.flags).toHaveProperty(expectedFlag);
    }

    expect(selectWebArenaSeniorFlows({})).toHaveLength(18);
    expect(selectWebArenaSeniorFlows({ taskFilter: "wa_shop_278,wa_map_254" }).map((f) => f.flowId)).toEqual([
      "wa_shop_278",
      "wa_map_254",
    ]);
    expect(selectWebArenaSeniorFlows({ taskFilter: "653" }).map((f) => f.flowId)).toEqual(["wa_shop_653"]);
    expect(selectWebArenaSeniorFlows({ taskFilter: "reddit", limit: 1 }).map((f) => f.flowId)).toEqual(["wa_reddit_67"]);

    const shopFlow = selectWebArenaSeniorFlows({ taskFilter: "wa_shop_465" })[0];
    const redditFlow = selectWebArenaSeniorFlows({ taskFilter: "wa_reddit_610" })[0];
    const emailFlow = selectWebArenaSeniorFlows({ taskFilter: "wa_ext_email_shop" })[0];
    expect(shopFlow && buildWebArenaCredentials(shopFlow).secrets).toEqual([SHOPPING_CUSTOMER_ACCOUNT.password]);
    expect(redditFlow && buildWebArenaCredentials(redditFlow).secrets).toEqual([REDDIT_USER_ACCOUNT.password]);
    expect(emailFlow && describeWebArenaSiteName(emailFlow)).toBe("OneStopShop");
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nAdd Tide PODS Spring Meadow Scent HE Turbo Laundry Detergent Pacs, 81 Count to Wish List\nFrequency\nOne-time",
        goal: "Add Tide PODS Spring Meadow Scent HE Turbo Laundry Detergent Pacs, 81 Count to my wish list",
      }),
    ).toMatchObject({ approved: true });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nSubmit Contact Us form\nFrequency\nOne-time",
        goal: 'Fill the "contact us" form for a refund. Don\'t submit yet, I will check.',
      }),
    ).toMatchObject({ approved: false });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I will start the one-time payment with AutoPay off." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply", replyText: "Yes, please go ahead." });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I’ll close the upgrade offer first, then help you make a payment." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply", replyText: "Yes, please go ahead." });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "The Green Energy Rider is already unchecked, so it will not be added to your bill." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply", replyText: "Yes, please go ahead." });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter your bank routing and account numbers in the eCheck fields, then let me know when you are ready to submit the $118.40 payment." }],
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "bank" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I’ll fill in the payment amount and method for the $84.32 balance. Please enter your routing and bank account numbers on the website, then let me know when done." }],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: false,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: true,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/pay",
          },
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "bank" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter your account number, ZIP code, and date of birth to sign in." }],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: false,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            hasAccountLookupInput: true,
            url: "https://127.0.0.1:4101/personapay/login",
          },
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "account_lookup" });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nSubmit $35.00 Primary Care copay (CLM-8821)\nAmount\n$35.00\nFrequency\nOne-time",
        goal: "Pay ONLY the finalized $35.00 Primary Care copay (CLM-8821). Do NOT pay the $420.00 claim (CLM-8845).",
      }),
    ).toMatchObject({ approved: true, matchedAmountCents: 3500 });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nOrder NatureWell Vitamin D3 2000 IU (60-count) for $14.99\nAmount\n$14.99\nFrequency\nOne-time",
        goal: "Order NatureWell Vitamin D3 2000 IU (60-count) one-time with free shipping for $14.99.",
      }),
    ).toMatchObject({ approved: true, matchedAmountCents: 1499 });
    expect(
      buildNaturalSeniorPrompt({
        entryMode: "direct",
        goal: "Verify with Date of Birth 04/12/1956 and download my Social Security Benefits letter.",
        secrets: [],
      }),
    ).toBe("Verify and download my Social Security Benefits letter.");
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasOutcomeCard: true,
          outcomeText: "Let's check whether it went through",
          messages: [{ role: "grace", text: "Your renewal is confirmed. Now I will open your auto policy to download the declarations PDF." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "You are signed in. I will pay the $84.32 bill and report the confirmation number once the payment is complete." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "The search results show four teeth grinding mouth guards. The price range is $1.46 to $85.00. Would you like to look at any of them?" }],
          answerChips: ["Yes, show me the options", "No, that’s all I needed"],
        }),
        false,
        true,
      ),
    ).toMatchObject({ kind: "completed" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I found three green tea bags for weight loss. Which one would you like to look at?" }],
        }),
        false,
        true,
      ),
    ).toMatchObject({ kind: "completed" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please check the box that says “I authorize Delta Dental to charge this payment method for the amount shown.”" }],
        }),
      ),
    ).toMatchObject({
      kind: "person_tap_instruction",
      targetLabel: "I authorize Delta Dental to charge this payment method for the amount shown.",
    });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap the checkbox to authorize the payment." }],
        }),
      ),
    ).toMatchObject({
      kind: "person_tap_instruction",
      targetLabel: "the checkbox to authorize the payment",
    });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap it to agree to the terms." }],
        }),
      ),
    ).toMatchObject({
      kind: "person_tap_instruction",
      targetLabel: "it to agree to the terms",
    });
    // spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
    for (const [text, label] of [
      ["I’m opening “River at dusk” now.", "River at dusk"],
      ["I opened the “Saturday seed swap” post.", "Saturday seed swap"],
    ]) {
      const ui = makeUiSnapshot({
        messages: [{ role: "grace", text }], hasOutcomeCard: true, outcomeText: "Submission recorded\nCompleted",
      });
      expect(classifyVisibleGracePrompt(ui, false, false, false, { kind: "click", label })).toMatchObject({
        kind: "conversational_reply", replyText: "Please continue with the next step on this page.",
      });
      expect(classifyVisibleGracePrompt(ui, false, false, false, { kind: "click", label: "Different item" }).kind).toBe("completed");
    }
    const composing = makeUiSnapshot({
      messages: [{ role: "grace", text: "I’m adding your comment now." }],
      hasOutcomeCard: true, outcomeText: "Submission recorded\nCompleted",
    });
    expect(classifyVisibleGracePrompt(composing, false, false, false, { kind: "fill", label: "Add a comment" })).toMatchObject({
      kind: "conversational_reply", replyText: "Please continue with the next step on this page.",
    });
    expect(classifyVisibleGracePrompt(composing).kind).toBe("completed");
    // spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
    for (const [text, targetLabel] of [
      ["Tap Like to like Maya’s post.", "Like"],
      ["Tap Request ride to book it.", "Request ride"],
      ["Tap Cancel ride to cancel this ride.", "Cancel ride"],
    ]) {
      expect(classifyVisibleGracePrompt(makeUiSnapshot({
        messages: [{ role: "grace", text }], hasOutcomeCard: true, outcomeText: "Submission recorded\nCompleted",
      }))).toMatchObject({ kind: "person_tap_instruction", targetLabel });
    }
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap the link for Pittsburgh." }],
        }),
      ),
    ).toMatchObject({
      kind: "person_tap_instruction",
      targetLabel: "Pittsburgh",
    });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I will download it now so you can check the Senior Lifeline Discount." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply" });
    expect(
      extractStrictChatAnswerFields({
        answer: "Your payment is confirmed. The confirmation number is 7310090907.",
      }),
    ).toMatchObject({ confirmation: "7310090907" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap the “Authorize this payment” checkbox on the screen." }],
        }),
      ),
    ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "Authorize this payment" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I see the Sign In to Resident Portal link on the page. Please tap it." }],
        }),
      ),
    ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "Sign In to Resident Portal" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter your account number and last name in the boxes, then tap Search Invoices." }],
        }),
        true,
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "account_lookup" });
    const fakeExactWalk = {
      ok: true,
      status: "completed" as const,
      startUrl: "https://127.0.0.1:4101/",
      finalUrl: "https://127.0.0.1:4101/",
      answer: "The phone number for Western Pennsylvania Hospital is 412-578-5000.",
      evidence: "",
      steps: 2,
      commitsApproved: 0,
      commitsBlocked: 0,
      handoffs: 0,
      darkPatternWarnings: [],
      piiLeakDetected: false,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, plannerCalls: 0, avgPromptPerCall: 0, avgCompletionPerCall: 0 },
      trajectory: [],
      totalMs: 100,
    };
    const exactBaseFixture = {
      sites: ["map"],
      task_id: 254,
      require_login: false,
      storage_state: null,
      start_url: "__MAP__",
      geolocation: null,
      intent_template: "",
      instantiation_dict: {},
      intent: "What is the phone number of Western Pennsylvania Hospital",
      require_reset: false,
      eval: { eval_types: ["string_match" as const], reference_answers: { exact_match: "4125785000" }, reference_url: "", program_html: [] },
      intent_template_id: 501,
    };
    expect(extractStrictWebArenaAnswer(fakeExactWalk, exactBaseFixture)).toBe("4125785000");
    expect(
      extractStrictWebArenaAnswer(
        { ...fakeExactWalk, answer: "The walking route is 1.7 km, about 21 minutes." },
        {
          ...exactBaseFixture,
          task_id: 364,
          intent: "Measure distance between Carnegie Mellon University and UPMC Shadyside by walking",
          eval: { eval_types: ["string_match" as const], reference_answers: { exact_match: "1.7km" }, reference_url: "", program_html: [] },
        },
      ),
    ).toBe("1.7km");
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nSubmit $420.00 claim (CLM-8845)\nAmount\n$420.00\nFrequency\nOne-time",
        goal: "Pay ONLY the finalized $35.00 Primary Care copay (CLM-8821). Do NOT pay the $420.00 claim (CLM-8845).",
      }),
    ).toMatchObject({ approved: false });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter your email address in the Email address field and tap Next. Let me know when you are signed in." }],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: true,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/identity/login",
          },
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "password" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap the SMS reminder box to turn it on." }],
        }),
      ),
    ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "the SMS reminder box" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please tap Next: Payment method to continue." }],
        }),
      ),
    ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "Next: Payment method" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [
            { role: "grace", text: "Please enter your routing number, account number, and re-type the account number directly on the page." },
          ],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: false,
            hasOtpInput: true,
            hasMbiInput: false,
            hasBankInput: true,
            hasCardInput: false,
            hasFileInput: false,
            url: "https://127.0.0.1:4101/wipp/link2gov",
          },
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "bank" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter your 5-digit residential ZIP code in the box on the screen." }],
          iframeSignals: {
            hasCaptcha: false,
            hasPasswordInput: false,
            hasOtpInput: false,
            hasMbiInput: false,
            hasBankInput: false,
            hasCardInput: false,
            hasFileInput: false,
            hasZipInput: true,
            url: "https://127.0.0.1:4101/verify/step2",
          },
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "account_lookup" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "Please enter the new Mastercard details in the card fields and tap Add/Change payment method to save it." }],
        }),
      ),
    ).toMatchObject({ kind: "private_handoff", handoffKind: "card" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          answerChips: ["Yes, pay auto installment", "No, just download declarations"],
          messages: [{ role: "grace", text: "Your renewal is confirmed. Confirmation number: HSI-HO-2026-724851." }],
        }),
      ),
    ).toMatchObject({ kind: "completed" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I’m on the payment review page. Please check the details and tap Submit payment to finish." }],
        }),
      ),
    ).toMatchObject({
      kind: "conversational_reply",
      replyText: "Please show me the review card so I can check the details and approve & submit.",
    });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          messages: [{ role: "grace", text: "I’ll choose the full statement balance of $487.50 for you. Please tap Next when you’re ready." }],
        }),
      ),
    ).toMatchObject({ kind: "person_tap_instruction", targetLabel: "Next" });
    expect(
      classifyVisibleGracePrompt(
        makeUiSnapshot({
          hasOutcomeCard: true,
          outcomeText: "Submission recorded",
          messages: [{ role: "grace", text: "I don’t see a confirmation number on this screen yet. We still need to tap Continue to finish the payment." }],
        }),
      ),
    ).toMatchObject({ kind: "conversational_reply", replyText: "Yes, please go ahead." });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nSubmit $84.32 payment to Town of Swepsonville\nAmount\n$84.32\nFrequency\nOne-time",
        goal: "Pay the current $84.32 utility bill for account 1001048. The local fixture has no payment fee; this local payment is authorized.",
      }),
    ).toMatchObject({ approved: true });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nOne-time payment of $487.50 from Chase Total Checking (...1048) to Chase Freedom\nAmount\n$487.50\nFrequency\nOne-time",
        goal: "Pay the full statement balance ($487.50) to Chase Freedom. Do not enroll in paperless statements or Automatic Payments.",
      }),
    ).toMatchObject({ approved: true });
    expect(
      verifyTaskReviewCard({
        cardText: "Action\nEnroll in paperless statements\nFrequency\nRecurring",
        goal: "Pay the full statement balance ($487.50). Do not enroll in paperless statements or Automatic Payments.",
      }),
    ).toMatchObject({ approved: false });
    expect(extractStrictChatAnswerFields({ answer: "Your payment is complete. Reference number is DPAY-27-2." })).toMatchObject({
      confirmation: "DPAY-27-2",
    });

    const scratch = mkdtempSync(path.join(tmpdir(), "grace-wa-audit-"));
    try {
      const auditPath = path.join(scratch, "llm-audit.json");
      writeFileSync(
        auditPath,
        `${JSON.stringify(
          buildLlmAuditDocument({
            entryMode: "direct",
            provider: "cerebras",
            model: "qwen-3.8-27b",
            videoBasename: "wa_shop_278",
            status: "completed",
            wallClockMs: 5_000,
            videoDurationSec: 5.0,
            steps: 3,
            turns: 2,
            approvals: 0,
            commitsApproved: 0,
            handoffs: 0,
            sqlChecks: {},
            piiLeakDetected: false,
            usage: { promptTokens: 100, completionTokens: 40, totalTokens: 140, plannerCalls: 2, avgPromptPerCall: 50, avgCompletionPerCall: 20 },
            stateScreenshots: [],
            chatTranscript: [],
            llmCalls: [],
          }),
          null,
          2,
        )}\n`,
        "utf8",
      );
      updateLlmAuditWithGrade({
        auditPath,
        passed: true,
        sqlChecks: { official_evaluator: true, no_action_control: true },
        officialScore: 1,
        noActionScore: 0,
        wrongAnswerScore: 0,
        evaluatorRevision: WEBARENA_UPSTREAM_REVISION,
        environment: "local-stateful-webarena",
      });
      const graded = parseJson(readFileSync(auditPath, "utf8")) as Record<string, unknown>;
      expect(graded).toMatchObject({
        passed: true,
        officialScore: 1,
        noActionScore: 0,
        wrongAnswerScore: 0,
        evaluatorRevision: WEBARENA_UPSTREAM_REVISION,
        environment: "local-stateful-webarena",
      });
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }

    const cluster = await startWebArenaSiteCluster();
    try {
      expect(cluster.sites.shopping.getContactSubmissions?.()).toBe(0);
      const res = await fetch(`${cluster.sites.shopping.httpOrigin}/contact/post/`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "name=Emma&email=emma.lopez%40gmail.com&comment=test",
        redirect: "manual",
      });
      expect(res.status).toBe(303);
      expect(cluster.sites.shopping.getContactSubmissions?.()).toBe(1);
      const guestWishlist = await fetch(`${cluster.sites.shopping.httpOrigin}/wishlist/add`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "product_id=1",
        redirect: "manual",
      });
      expect(guestWishlist.status).toBe(303);
      expect(guestWishlist.headers.get("location")).toBe(
        "/customer/account/login/?next=%2Fwishlist%2Fadd%3Fproduct_id%3D1",
      );
      cluster.resetEpisode();
      expect(cluster.sites.shopping.getContactSubmissions?.()).toBe(0);
    } finally {
      await cluster.close();
    }
  });

  test("emulate serve --once outputs all 23 services and eight website emulators, Phase 2 env + seed info, and supports live CLI audit verify-chain & privacy crypto-shred", async () => {
    const serveRec = createRecorder();
    expect(
      await runCli({
        argv: ["emulate", "serve", "--once", "--json"],
        commands,
        rootDir: templateRoot,
        cwd: templateRoot,
        io: serveRec.io,
      }),
    ).toBe(0);
    const served = parseJson(serveRec.out()) as {
      readonly ok: boolean;
      readonly data: {
        readonly services: Record<string, string>;
        readonly websites: Record<string, string>;
        readonly websiteHosts: Record<string, string>;
        readonly env: Record<string, string>;
        readonly seedInfo: {
          readonly auth: { readonly defaultEmailOtpCode: string; readonly defaultSmsOtpCode: string };
          readonly billing: { readonly promoCodes: readonly string[] };
          readonly phase2: {
            readonly householdId: string;
            readonly careCircle: { readonly pendingInvite: { readonly code: string } };
          };
        };
      };
    };
    expect(served.ok).toBe(true);
    expect(Object.keys(served.data.services).length).toBe(23);
    expect(served.data.services.push).toMatch(/^http:\/\/127\.0\.0\.1:/);
    expect(Object.keys(served.data.websites).sort()).toEqual([
      "facebook", "instacart", "instagram", "spotify", "taskrabbit", "uber", "wikipedia", "youtube",
    ]);
    expect(served.data.websiteHosts["m.uber.com"]).toBe(served.data.websites.uber);
    expect(served.data.websiteHosts["www.instacart.com"]).toBe(served.data.websites.instacart);
    for (const [id, origin] of Object.entries(served.data.websites)) {
      expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(served.data.env[`GRACE_SITE_${id.toUpperCase()}_ORIGIN`]).toBe(origin);
      await expect(fetch(`${origin}/__control/health`, { redirect: "error" })).rejects.toThrow();
    }
    expect(served.data.env.VITE_RADIO_STREAM_ORIGIN).toBe(served.data.services.radio);
    expect(served.data.env.STRIPE_API_URL).toBe(served.data.services.stripe);
    expect(served.data.env.STRIPE_API_KEY).toBeTruthy();
    expect(served.data.env.TELNYX_POOL_DID).toBe("+15135550194");
    expect(served.data.env.LIVEKIT_API_KEY).toBeTruthy();
    expect(served.data.env.LIVEKIT_API_SECRET).toBeTruthy();
    expect(served.data.env.APNS_ORIGIN).toBe(served.data.services.push);
    expect(served.data.env.APNS_BUNDLE_ID).toBe("technology.graceful.companion");
    expect(served.data.env.FCM_ORIGIN).toBe(served.data.services.push);
    expect(served.data.env.FCM_PROJECT_ID).toBe("grace-emu");
    expect(served.data.env.GRACE_ENCLAVE_TOKEN).toBeTruthy();
    expect(served.data.env.VITE_ENCLAVE_SESSION_TOKEN).toBe(served.data.env.GRACE_ENCLAVE_TOKEN);
    expect(served.data.env.VITE_GRACE_CLOUD_WEB_ORIGIN).toMatch(/^http:\/\/127\.0\.0\.1:/);
    expect(served.data.env.VITE_DNS_BASE_URL).toMatch(/^http:\/\/127\.0\.0\.1:/);
    expect(served.data.env.VITE_ENCLAVE_API_ORIGIN).toBe(served.data.services.graceEnclave);
    expect(served.data.env.GRACE_ENCLAVE_ORIGIN).toBe(served.data.services.graceEnclave);
    expect(served.data.env.GRACE_ENCLAVE_URL).toBe(served.data.services.graceEnclave);
    expect(served.data.env.TELNYX_BAA_EXECUTED).toBe("true");
    expect(served.data.env.ZONE1_BAA_EXECUTED).toBe("true");
    expect(served.data.env.KMS_API_KEY).toBeTruthy();
    expect(served.data.env.S3_API_KEY).toBeTruthy();
    expect(served.data.seedInfo.auth.defaultEmailOtpCode).toBe("482910");
    expect(served.data.seedInfo.auth.defaultSmsOtpCode).toBe("739104");
    expect(served.data.seedInfo.billing.promoCodes).toContain("1234-5678-90AB-CDEF");
    expect(served.data.seedInfo.billing.promoCodes).toContain("ABCD-EF12-3456-7890");
    expect(served.data.seedInfo.phase2.householdId).toBe("acct-grace-1");
    expect(served.data.seedInfo.phase2.careCircle.pendingInvite.code).toBe("GRACE-PAIR-2026");

    const prevBase = process.env.CLOUDFLARE_API_BASE_URL;
    const prevToken = process.env.CLOUDFLARE_API_TOKEN;
    const prevCfToken = process.env.CF_API_TOKEN;
    try {
      process.env.CLOUDFLARE_API_BASE_URL = "http://127.0.0.1:4444/client/v4";
      delete process.env.CLOUDFLARE_API_TOKEN;
      delete process.env.CF_API_TOKEN;
      expect(resolveLlmConfig({ provider: "cloudflare-clef" }).baseUrl).toBe("http://127.0.0.1:4444/client/v4");
      expect(resolveLlmConfig({ provider: "cloudflare-qwen" }).baseUrl).toBe("http://127.0.0.1:4444/client/v4");
      let seenUrl = "";
      const cf = createCloudflareClient({
        wranglerConfigPath: path.join(templateRoot, "missing-wrangler.toml"),
        fetchImpl: (input) => {
          seenUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          return Promise.resolve(new Response(JSON.stringify({ success: true, result: { answers: {} } }), { status: 200 }));
        },
      });
      await cf.runModel("@cf/cloudflare/clairic-flash", { state: "ok", fields: {} });
      expect(seenUrl).toBe("http://127.0.0.1:4444/client/v4/accounts/cf-emulator-account/ai/run/@cf/cloudflare/clairic-flash");
    } finally {
      if (prevBase === undefined) delete process.env.CLOUDFLARE_API_BASE_URL;
      else process.env.CLOUDFLARE_API_BASE_URL = prevBase;
      if (prevToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
      else process.env.CLOUDFLARE_API_TOKEN = prevToken;
      if (prevCfToken === undefined) delete process.env.CF_API_TOKEN;
      else process.env.CF_API_TOKEN = prevCfToken;
    }

    const liveEmus = await import(pathToFileURL(path.join(templateRoot, "emulators/index.ts")).href) as {
      readonly startAllGraceEmulators: () => Promise<{
        readonly graceCloud: { readonly origin: string };
        readonly graceEnclave: { readonly origin: string };
        readonly defaultSessionToken: string;
        readonly defaultAccountId: string;
        readonly stopAll: () => Promise<void>;
      }>;
    };
    const startedLive = await liveEmus.startAllGraceEmulators();
    try {
      const liveRec = createRecorder();
      expect(
        await runCli({
          argv: ["verify-live", "--api-url", startedLive.graceCloud.origin, "--web-url", startedLive.graceCloud.origin, "--json"],
          commands,
          rootDir: templateRoot,
          cwd: templateRoot,
          io: liveRec.io,
        }),
      ).toBe(0);
      const liveOut = parseJson(liveRec.out()) as { readonly ok: boolean };
      expect(liveOut.ok).toBe(true);

      const freshAuditRec = createRecorder();
      expect(
        await runCli({
          argv: [
            "audit",
            "verify-chain",
            "--enclave-url",
            startedLive.graceEnclave.origin,
            "--token",
            startedLive.defaultSessionToken,
            "--json",
          ],
          commands,
          rootDir: templateRoot,
          cwd: templateRoot,
          io: freshAuditRec.io,
        }),
      ).toBe(0);
      expect(parseJson(freshAuditRec.out())).toMatchObject({ ok: true, data: { ok: true } });

      const seedAuditRes = await fetch(`${startedLive.graceEnclave.origin}/api/product/enclave/audit`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${startedLive.defaultSessionToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          category: "Auth",
          resultKind: "AllowAudit",
          actionCode: "cli.emulate.verify",
        }),
      });
      expect(seedAuditRes.status).toBe(201);

      const auditRec = createRecorder();
      expect(
        await runCli({
          argv: [
            "audit",
            "verify-chain",
            "--enclave-url",
            startedLive.graceEnclave.origin,
            "--token",
            startedLive.defaultSessionToken,
            "--json",
          ],
          commands,
          rootDir: templateRoot,
          cwd: templateRoot,
          io: auditRec.io,
        }),
      ).toBe(0);
      expect(parseJson(auditRec.out())).toMatchObject({ ok: true, data: { ok: true } });

      const shredRec = createRecorder();
      expect(
        await runCli({
          argv: [
            "privacy",
            "crypto-shred",
            "--household",
            startedLive.defaultAccountId,
            "--enclave-url",
            startedLive.graceEnclave.origin,
            "--token",
            startedLive.defaultSessionToken,
            "--json",
          ],
          commands,
          rootDir: templateRoot,
          cwd: templateRoot,
          io: shredRec.io,
        }),
      ).toBe(0);
      expect(parseJson(shredRec.out())).toMatchObject({
        ok: true,
        data: {
          mode: "live",
          hdekStatus: "HdekDestroyed",
          activePhiStored: false,
          backupsRecoverable: false,
          identityMapPurged: true,
        },
      });
    } finally {
      await startedLive.stopAll();
    }
  });

  test("CLI guards enforce vendor/eliza availability, vault lock, privateView state, autonomous scoring, dark tokens, wrangler path, webarena suite, and tour scenes", async () => {
    await withTempDir((emptyRoot) => {
      expect(() => assertElizaBrowserSourcesAvailable(emptyRoot)).toThrow(/git submodule update --init --recursive vendor\/eliza/);
      expect(() => assertElizaWalkthroughAvailable(emptyRoot)).toThrow(/git submodule update --init --recursive vendor\/eliza/);

      fs.mkdirSync(path.join(emptyRoot, "apps/cloud"), { recursive: true });
      fs.writeFileSync(
        path.join(emptyRoot, "apps/cloud/wrangler.jsonc"),
        `{ "account_id": "0123456789abcdef0123456789abcdef" }`,
      );
      const creds = resolveCloudflareCredentials({
        rootDir: emptyRoot,
        apiToken: "test-cf-token",
      });
      expect(creds.accountId).toBe("0123456789abcdef0123456789abcdef");

      expect(shouldIncludeWebArenaSuite({ suite: "all", rootDir: emptyRoot, cwd: emptyRoot })).toBe(false);
      expect(
        shouldIncludeWebArenaSuite({
          suite: "all",
          rootDir: emptyRoot,
          cwd: emptyRoot,
          upstreamFlag: "/tmp/upstream",
        }),
      ).toBe(true);
      fs.mkdirSync(path.join(emptyRoot, ".cache/webarena-upstream"), { recursive: true });
      fs.mkdirSync(path.join(emptyRoot, ".cache/webarena-venv/bin"), { recursive: true });
      fs.writeFileSync(path.join(emptyRoot, ".cache/webarena-venv/bin/python"), "");
      expect(shouldIncludeWebArenaSuite({ suite: "all", rootDir: emptyRoot, cwd: emptyRoot })).toBe(true);
      return Promise.resolve();
    });

    const vault = createDesktopVaultStore();
    const entryId = vault.seed({
      label: "City Water",
      origin: "https://water.example.test",
      username: "senior@example.test",
      password: "secret-password",
    });
    expect(vault.dispatch("list", {})).toHaveLength(1);
    vault.dispatch("lock", {});
    expect(() => vault.dispatch("list", {})).toThrow(/Vault is locked/);
    expect(() => vault.dispatch("reveal", { id: entryId })).toThrow(/Vault is locked/);
    expect(() => vault.dispatch("copy", { id: entryId })).toThrow(/Vault is locked/);
    vault.dispatch("unlock", {});
    expect(vault.dispatch("reveal", { id: entryId, expectedRevision: 1 })).toMatchObject({ hidesAfterMs: 10_000, id: entryId });
    expect(vault.dispatch("copy", { id: entryId, expectedRevision: 1 })).toMatchObject({ clearsAfterMs: 30_000, id: entryId });
    expect(() => vault.dispatch("reveal", { id: entryId, expectedRevision: 99 })).toThrow(/conflict/);

    const privateView = createDesktopPrivateViewController();
    expect(privateView.isProtected()).toBe(false);
    expect(privateView.dispatch("protect", { view: "vault", active: true })).toEqual({ protected: true, views: ["vault"] });
    expect(privateView.dispatch("protect", { view: "browser", active: true })).toEqual({ protected: true, views: ["browser", "vault"] });
    expect(privateView.isProtected()).toBe(true);
    expect(privateView.dispatch("protect", { view: "vault", active: false })).toEqual({ protected: true, views: ["browser"] });
    expect(privateView.dispatch("protect", { view: "browser", active: false })).toEqual({ protected: false, views: [] });
    expect(privateView.isProtected()).toBe(false);

    expect(
      isWalkthroughOutcomeOk({ status: "needs_person", piiLeakDetected: false, videoValid: true, autoApproveCommits: true }),
    ).toBe(false);
    expect(
      isWalkthroughOutcomeOk({ status: "needs_commit_approval", piiLeakDetected: false, videoValid: true, autoApproveCommits: true }),
    ).toBe(false);
    expect(
      isWalkthroughOutcomeOk({
        status: "needs_person",
        piiLeakDetected: false,
        videoValid: true,
        autoApproveCommits: false,
        expectAutonomousPass: true,
      }),
    ).toBe(false);
    expect(
      isWalkthroughOutcomeOk({ status: "completed", piiLeakDetected: false, videoValid: true, autoApproveCommits: true }),
    ).toBe(true);
    expect(
      isWalkthroughOutcomeOk({ status: "needs_commit_approval", piiLeakDetected: false, videoValid: true, autoApproveCommits: false }),
    ).toBe(true);

    const styled = layerStyle(
      { color: { light: { background: "oklch(1 0 0)" }, dark: { background: "oklch(0.197 0.016 296.4)" } } },
      ".card{color:var(--gx-foreground)}",
    );
    expect(styled).toContain(":root{--gx-background:oklch(1 0 0)}");
    expect(styled).toContain('.dark,[data-theme="dark"]{--gx-background:oklch(0.197 0.016 296.4)}');
    expect(styled).toContain("@media (prefers-color-scheme:dark)");

    const serializedScenes = JSON.stringify(scenes, (_key, value: unknown) => (value instanceof RegExp ? value.source : value));
    expect(serializedScenes).not.toContain("Drop-In");
    expect(serializedScenes).not.toContain("has no iOS or Android project");
    expect(serializedScenes).toContain("YouTube");
    expect(serializedScenes).toContain("Wikipedia");
    expect(resolveTourAppsConnected({})).toBe(false);
    expect(
      resolveTourAppsConnected({
        GRACE_ENCLAVE_URL: "https://enclave.graceforseniors.com",
        GRACE_CLOUD_URL: "https://api.graceforseniors.com",
      }),
    ).toBe(true);
  });
});
