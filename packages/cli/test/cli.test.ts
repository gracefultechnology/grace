import { execFileSync, spawn, type ChildProcessByStdio } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { once } from "node:events";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import * as Redacted from "effect/Redacted";
import { describe, expect, test } from "vitest";
import { buildTokenProject } from "vibestack/design/project";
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
  type GraceUiSnapshot,
  type PrototypeSyncReport,
} from "../src/index.ts";

const templateRoot = path.resolve(import.meta.dirname, "../../..");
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
        rejectUnauthorized: false,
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
    const human = createRecorder();
    expect(await runCli({ argv: ["--help"], commands, rootDir: templateRoot, cwd: templateRoot, io: human.io })).toBe(0);
    expect(human.out()).toContain("Usage: pnpm cli <command> [options]");
    expect(human.out()).toContain("status");
    expect(human.out()).toContain("deploy");
    expect(human.out()).toContain("device");
    expect(human.out()).toContain("verify-live");
    expect(human.out()).toContain("walkthrough");
    expect(human.out()).toContain("benchmark");
    expect(human.out()).toContain("prototype-sync");
    expect(human.out()).toContain("emulate");
    expect(human.out()).toContain("qa");

    const structured = createRecorder();
    expect(await runCli({ argv: ["help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: structured.io })).toBe(0);
    const helpPayload = parseJson(structured.out()) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: { readonly commands: readonly { readonly name: string }[] };
    };
    expect(helpPayload.ok).toBe(true);
    expect(helpPayload.command).toBe("help");
    expect(helpPayload.data.commands.map((cmd) => cmd.name)).toEqual([
      "status",
      "deploy",
      "device",
      "verify-live",
      "walkthrough",
      "benchmark",
      "prototype-sync",
      "emulate",
      "qa",
    ]);

    const single = createRecorder();
    expect(await runCli({ argv: ["status", "--help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: single.io })).toBe(0);
    expect(parseJson(single.out())).toEqual({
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
    const all = createRecorder();
    expect(await runCli({ argv: ["status", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: all.io })).toBe(0);
    const parsed = parseJson(all.out()) as {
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
    expect(parsed.data.packages.map((pkg) => pkg.name)).toEqual(["@repo/app", "@repo/benchmark", "@grace/cloud", "@repo/cli", "@repo/design-system", "@repo/ui", "vibestack-studio"]);

    const filtered = createRecorder();
    expect(await runCli({ argv: ["status", "-p", "@repo/app", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: filtered.io })).toBe(0);
    const filteredParsed = parseJson(filtered.out()) as {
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

    const missing = createRecorder();
    expect(await runCli({ argv: ["status", "--package", "@repo/missing", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: missing.io })).toBe(1);
    const missingParsed = parseJson(missing.out()) as { readonly ok: boolean; readonly command: string; readonly error: string };
    expect(missingParsed.ok).toBe(false);
    expect(missingParsed.command).toBe("status");
    expect(missingParsed.error).toContain("@repo/missing");

    const empty = createRecorder();
    expect(await runCli({ argv: ["status", "--package", "", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: empty.io })).toBe(1);
    const emptyParsed = parseJson(empty.out()) as { readonly ok: boolean; readonly command: string; readonly error: string };
    expect(emptyParsed.ok).toBe(false);
    expect(emptyParsed.command).toBe("status");
    expect(emptyParsed.error).toContain('Unknown workspace package ""');
  });

  test("returns exit code 2 on unknown commands and unknown flags", async () => {
    const unknownCmd = createRecorder();
    expect(await runCli({ argv: ["nope"], commands, rootDir: templateRoot, cwd: templateRoot, io: unknownCmd.io })).toBe(2);
    expect(unknownCmd.err()).toContain('Unknown command "nope"');

    const unknownFlag = createRecorder();
    expect(await runCli({ argv: ["status", "--bogus", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: unknownFlag.io })).toBe(2);
    expect(parseJson(unknownFlag.out())).toMatchObject({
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

  test("executes directly on Node 26 via src/main.ts", () => {
    const stdout = execFileSync(process.execPath, [mainPath, "status", "--json"], {
      cwd: templateRoot,
      encoding: "utf8",
    });
    const parsed = parseJson(stdout) as {
      readonly ok: boolean;
      readonly command: string;
      readonly data: {
        readonly packages: readonly { readonly name: string }[];
      };
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.command).toBe("status");
    expect(parsed.data.packages.map((pkg) => pkg.name)).toContain("@repo/cli");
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

    let includeApproveHeaders = true;
    const server = http.createServer((req, res) => {
      if (req.url === "/api/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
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
        res.end(JSON.stringify([{ target: { package_name: "technology.graceful.grace" } }]));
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
      const live = createRecorder();
      expect(await runCli({
        argv: ["verify-live", "--stage", "staging", "--api-url", base, "--web-url", base, "--json"],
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
        },
      });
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
    const catalog = files.dispatch("list", { lease: opened.lease }) as { readonly entries: readonly { readonly name: string }[] };
    expect(catalog.entries[0]?.name).toBe("statement.pdf");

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

      const generatedCssPath = path.join(scratch, "prototype/tokens.css");
      const generatedCss = readFileSync(generatedCssPath, "utf8");
      buildTokenProject(path.join(scratch, "packages/design-system"));
      const referenceTokensCss = readFileSync(path.join(scratch, "packages/design-system/generated/tokens.css"), "utf8");
      const lightIndex = referenceTokensCss.indexOf(".light {");
      expect(lightIndex).toBeGreaterThan(0);
      const darkMediaSlice = referenceTokensCss.slice(lightIndex);
      expect(generatedCss).toContain(darkMediaSlice);
      const afterDarkMedia = generatedCss.slice(generatedCss.indexOf(darkMediaSlice) + darkMediaSlice.length);
      expect(afterDarkMedia).toContain(".light {");
      expect(afterDarkMedia).toContain("--shadow-field-focus:");
      expect(afterDarkMedia).toContain("--shadow-field-error:");
      expect(afterDarkMedia).toContain("--shadow-guide-ok:");
      expect(afterDarkMedia).toContain("--drop-shadow-label:");
      expect(afterDarkMedia).toContain("--drop-shadow-calendar:");
      for (const line of referenceTokensCss.slice(0, lightIndex).split("\n")) {
        const trimmed = line.trim();
        if (trimmed.startsWith("--")) {
          expect(generatedCss).toContain(`  ${trimmed}\n`);
        }
      }
      expect(lstatSync(generatedCssPath).isSymbolicLink()).toBe(false);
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
        expect(lstatSync(absFontPath).isSymbolicLink()).toBe(false);
        const sourceFontPath = path.join(realFontDir, "files", path.basename(font.path));
        expect(readFileSync(absFontPath).equals(readFileSync(sourceFontPath))).toBe(true);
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

  test("emulate and qa commands report help manifests and summary QA status", async () => {
    const emulateHelp = createRecorder();
    expect(await runCli({ argv: ["emulate", "--help", "--json"], commands, rootDir: templateRoot, cwd: templateRoot, io: emulateHelp.io })).toBe(0);
    expect(parseJson(emulateHelp.out())).toMatchObject({
      ok: true,
      command: "help",
      data: {
        name: "emulate",
        flags: {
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

  test("emulate serve --once outputs full emulator env and seed info, and CLOUDFLARE_API_BASE_URL routes to emulated Workers AI", async () => {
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
        readonly env: Record<string, string>;
        readonly seedInfo: {
          readonly auth: { readonly defaultEmailOtpCode: string; readonly defaultSmsOtpCode: string };
          readonly billing: { readonly promoCodes: readonly string[] };
        };
      };
    };
    expect(served.ok).toBe(true);
    expect(Object.keys(served.data.services).length).toBe(11);
    expect(served.data.env.VITE_GRACE_CLOUD_WEB_ORIGIN).toMatch(/^http:\/\/127\.0\.0\.1:/);
    expect(served.data.env.VITE_DNS_BASE_URL).toMatch(/^http:\/\/127\.0\.0\.1:/);
    expect(served.data.seedInfo.auth.defaultEmailOtpCode).toBe("482910");
    expect(served.data.seedInfo.auth.defaultSmsOtpCode).toBe("739104");
    expect(served.data.seedInfo.billing.promoCodes).toContain("1234-5678-90AB-CDEF");
    expect(served.data.seedInfo.billing.promoCodes).toContain("ABCD-EF12-3456-7890");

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
      readonly startDevelopEmulators: () => Promise<{ readonly graceCloud: { readonly origin: string }; readonly stopAll: () => Promise<void> }>;
    };
    const startedLive = await liveEmus.startDevelopEmulators();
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
    } finally {
      await startedLive.stopAll();
    }
  });
});
