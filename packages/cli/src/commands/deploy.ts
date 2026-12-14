import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { DeploymentReceipt, StageTarget } from "vibestack/alchemy";
import { defineCommand } from "../runner.ts";
import { resolveBinCommand, type ResolvedBin } from "../workspace.ts";

interface DeploySummary {
  readonly action: "plan" | "deploy" | "destroy";
  readonly stage: StageTarget["stage"];
  readonly stageKind: StageTarget["kind"];
  readonly config: string;
  readonly exitCode: number;
  readonly url?: string;
  readonly receipt?: DeploymentReceipt;
  readonly output?: string;
}

function hasOkHealthPayload(payload: unknown): boolean {
  return Boolean(payload && typeof payload === "object" && (payload as Record<string, unknown>).status === "ok");
}

async function verifyHealthEndpoint(
  verifyDeploymentEndpoints: typeof import("vibestack/alchemy").verifyDeploymentEndpoints,
  baseUrl: string,
): Promise<DeploymentReceipt> {
  const apiHealth = await verifyDeploymentEndpoints(
    baseUrl,
    [{ path: "/api/health", expectedStatus: 200, expectJson: hasOkHealthPayload }],
    { throwOnFailure: false },
  );
  if (apiHealth.ok) return apiHealth;
  if (apiHealth.probes[0]?.status === 404) {
    const rootHealth = await verifyDeploymentEndpoints(
      baseUrl,
      [{ path: "/health", expectedStatus: 200, expectJson: hasOkHealthPayload }],
      { throwOnFailure: false },
    );
    if (rootHealth.ok) return rootHealth;
  }
  return apiHealth;
}

const MAX_SUMMARY_OUTPUT = 8192;

function resolveAlchemyConfig(rootDir: string): string | undefined {
  const candidates = [
    path.join(rootDir, "apps/cloud/alchemy.run.ts"),
    path.join(rootDir, "alchemy.run.ts"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function isAppUrl(candidate: string): boolean {
  const parsed = URL.parse(candidate);
  if (!parsed || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === "alchemy.run" || host.endsWith(".alchemy.run")) return false;
  if (host === "dash.cloudflare.com") return false;
  if ((host === "cloudflare.com" || host.endsWith(".cloudflare.com")) && parsed.pathname.startsWith("/client/v4")) return false;
  return true;
}

function extractDeployedUrl(output: string): string | undefined {
  const clean = stripVTControlCharacters(output);
  for (const line of clean.split(/\r?\n/).toReversed()) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null && "url" in parsed && typeof parsed.url === "string" && /^https?:\/\//.test(parsed.url) && isAppUrl(parsed.url)) {
        return parsed.url;
      }
    } catch {
      continue;
    }
  }
  const matches = clean.match(/https?:\/\/[^\s"'<>]+/g);
  if (!matches) return undefined;
  for (const candidate of matches.toReversed()) {
    const cleaned = candidate.replace(/[.,);\]}]+$/, "");
    if (isAppUrl(cleaned)) return cleaned;
  }
  return undefined;
}

function summarizeOutput(output: string): string | undefined {
  const clean = stripVTControlCharacters(output).trim();
  if (clean.length === 0) return undefined;
  return clean.length > MAX_SUMMARY_OUTPUT ? clean.slice(-MAX_SUMMARY_OUTPUT) : clean;
}

async function runAlchemy(
  bin: ResolvedBin,
  args: readonly string[],
  cwd: string,
  stage: string,
  options: { readonly capture: boolean; readonly tee: boolean },
): Promise<{ readonly exitCode: number; readonly output: string; readonly error?: Error }> {
  return new Promise((resolve) => {
    const child = spawn(bin.command, [...bin.prefixArgs, ...args], {
      cwd,
      env: { ...process.env, ALCHEMY_FAST_DISTILLED: "1", ALCHEMY_STAGE: stage },
      stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
      ...(bin.shell ? { shell: true } : {}),
    });
    const chunks: string[] = [];
    if (options.capture) {
      child.stdout?.setEncoding("utf8");
      child.stderr?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string) => {
        chunks.push(chunk);
        if (options.tee) process.stdout.write(chunk);
      });
      child.stderr?.on("data", (chunk: string) => {
        chunks.push(chunk);
        if (options.tee) process.stderr.write(chunk);
      });
    }
    child.once("error", (error) => {
      resolve({ exitCode: 1, output: chunks.join(""), error });
    });
    child.once("close", (code) => {
      resolve({ exitCode: code ?? 1, output: chunks.join("") });
    });
  });
}

export const deployCommand = defineCommand({
  name: "deploy",
  summary: "Plan, deploy, verify, or destroy Grace Cloud infrastructure via Alchemy",
  usage: "pnpm cli deploy [--stage <name>] [--dry-run] [--verify] [--destroy] [--url <url>] [--json]",
  flags: {
    stage: {
      kind: "string",
      short: "s",
      description: "Target stage (defaults to worktree-scoped dev_<user>_<worktree>)",
    },
    "dry-run": {
      kind: "boolean",
      description: "Run `alchemy plan` without mutating cloud resources",
    },
    verify: {
      kind: "boolean",
      description: "Verify live HTTP endpoints after deploy (or verify --url directly)",
    },
    destroy: {
      kind: "boolean",
      description: "Destroy resources for the target stage",
    },
    url: {
      kind: "string",
      description: "Explicit base URL to verify when running --verify",
    },
  },
  run: async ({ flags }, ctx) => {
    if (flags["dry-run"] && flags.destroy) {
      return { ok: false, message: "Cannot combine --dry-run and --destroy.", exitCode: 2 };
    }
    if (flags.verify && (flags["dry-run"] || flags.destroy)) {
      return { ok: false, message: "Cannot combine --verify with --dry-run or --destroy.", exitCode: 2 };
    }
    if (flags.stage !== undefined && flags.stage.trim().length === 0) {
      return { ok: false, message: "Flag --stage requires a non-empty stage name.", exitCode: 2 };
    }
    if (flags.url !== undefined && flags.url.trim().length === 0) {
      return { ok: false, message: "Flag --url requires a non-empty URL.", exitCode: 2 };
    }

    const { resolveStage, verifyDeploymentEndpoints } = await import("vibestack/alchemy");
    const configPath = resolveAlchemyConfig(ctx.rootDir);
    const target = resolveStage({ stage: flags.stage, cwd: ctx.rootDir });

    if (flags.verify && flags.url && !flags.destroy && !flags["dry-run"]) {
      const receipt = await verifyHealthEndpoint(verifyDeploymentEndpoints, flags.url);
      const data: DeploySummary = {
        action: "deploy",
        stage: target.stage,
        stageKind: target.kind,
        config: configPath ? path.relative(ctx.rootDir, configPath) : "apps/cloud/alchemy.run.ts",
        exitCode: receipt.ok ? 0 : 1,
        url: flags.url,
        receipt,
      };
      return receipt.ok
        ? { ok: true, data, lines: [`verified ${flags.url} (${String(receipt.probes.length)} probe(s) ok)`] }
        : { ok: false, message: `Verification failed for ${flags.url}.`, exitCode: 1, data };
    }

    if (!configPath) {
      return { ok: false, message: `No alchemy.run.ts found in ${ctx.rootDir}.`, exitCode: 1 };
    }

    const alchemyBin = resolveBinCommand(ctx.rootDir, "alchemy", "alchemy");
    if (!alchemyBin) {
      return { ok: false, message: "alchemy binary not found in node_modules/.bin. Run pnpm install.", exitCode: 1 };
    }

    const action: DeploySummary["action"] = flags["dry-run"] ? "plan" : flags.destroy ? "destroy" : "deploy";
    const args = ["--fast-distilled", action, "--stage", target.stage, "--config", configPath];
    if (action !== "destroy") args.push("--adopt");
    if (action !== "plan") args.push("--yes", "--no-input");
    if (ctx.json) args.push("--log-format", "json");

    const capture = ctx.json || (flags.verify && !flags.url && action === "deploy");
    const result = await runAlchemy(alchemyBin, args, path.dirname(configPath), target.stage, {
      capture,
      tee: capture && !ctx.json,
    });

    if (result.error) {
      return { ok: false, message: result.error.message, exitCode: 1 };
    }

    const exitCode = result.exitCode;
    const detectedUrl = flags.url ?? extractDeployedUrl(result.output);
    const output = capture ? summarizeOutput(result.output) : undefined;
    const baseSummary: DeploySummary = {
      action,
      stage: target.stage,
      stageKind: target.kind,
      config: path.relative(ctx.rootDir, configPath),
      exitCode,
      ...(detectedUrl ? { url: detectedUrl } : {}),
    };

    if (exitCode !== 0) {
      const data: DeploySummary = {
        ...baseSummary,
        ...(output ? { output } : {}),
      };
      return {
        ok: false,
        message: `alchemy ${action} for stage "${target.stage}" exited with code ${String(exitCode)}.`,
        exitCode,
        data,
      };
    }

    let receipt: DeploymentReceipt | undefined;
    if (flags.verify && action === "deploy") {
      if (!detectedUrl) {
        return {
          ok: false,
          message: "Post-deploy verification requested (--verify), but no deployed URL was detected. Pass --url <url> explicitly.",
          exitCode: 1,
        };
      }
      receipt = await verifyHealthEndpoint(verifyDeploymentEndpoints, detectedUrl);
    }

    const data: DeploySummary = {
      ...baseSummary,
      ...(receipt ? { receipt } : {}),
      ...(action === "plan" && output ? { output } : {}),
    };

    if (receipt && !receipt.ok) {
      return { ok: false, message: `Post-deploy verification failed for ${detectedUrl}.`, exitCode: 1, data };
    }

    return {
      ok: true,
      data,
      lines: [`alchemy ${action} succeeded for stage ${target.stage}${detectedUrl ? ` (${detectedUrl})` : ""}`],
    };
  },
});
