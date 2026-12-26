import path from "node:path";
import { defineCommand } from "../runner.ts";
import { parseBoundedInt } from "../lib/guards.ts";
import { resolveLlmConfig } from "../lib/llm.ts";
import { runWalkthrough } from "../lib/walkthrough-runner.ts";
import { writeHumanLines } from "./parse.ts";

export const walkthroughCommand = defineCommand({
  name: "walkthrough",
  summary: "Run a blind real-LLM web walkthrough through Grace safety gates",
  usage:
    "pnpm cli walkthrough --url <url> --goal <goal> [--provider cerebras|openai|ollama|cloudflare-clef|cloudflare-qwen] [--model <id>] [--base-url <url>] [--max-steps <n>] [--auto-approve-commits] [--record-video <dir>] [--visual-guidance] [--action-pause-ms <ms>] [--trajectory <path>] [--json]",
  flags: {
    url: {
      kind: "string",
      short: "u",
      description: "Landing URL to open in headless Chromium",
    },
    goal: {
      kind: "string",
      short: "g",
      description: "Natural-language task goal for the walkthrough",
    },
    provider: {
      kind: "string",
      description: "LLM provider: cerebras, openai, ollama, cloudflare-clef, or cloudflare-qwen",
    },
    model: {
      kind: "string",
      short: "m",
      description: "Model ID (e.g. qwen-3.8-27b, @cf/cloudflare/clef, @cf/qwen/qwen3.8-27b)",
    },
    "base-url": {
      kind: "string",
      description: "Override API base URL",
    },
    "max-steps": {
      kind: "string",
      description: "Maximum walkthrough planner steps (default: 15)",
    },
    "auto-approve-commits": {
      kind: "boolean",
      description: "Simulate person approval on irreversible commit gates",
    },
    "record-video": {
      kind: "string",
      description: "Directory to save ffprobe-verified 1280x800 H.264 .mp4 recording and .png poster",
    },
    "visual-guidance": {
      kind: "boolean",
      description: "Render Grace highlight ring and calm step HUD overlay on the page",
    },
    "action-pause-ms": {
      kind: "string",
      description: "Pause duration in milliseconds per guided action (default: 450 when recording video)",
    },
    trajectory: {
      kind: "string",
      description: "Optional file path for zero-PII trajectory.jsonl output",
    },
  },
  run: async ({ flags }, ctx) => {
    const { rootDir, cwd } = ctx;
    const url = flags.url?.trim() ?? "";
    const goal = flags.goal?.trim() ?? "";
    if (!url || !URL.canParse(url)) {
      return { ok: false, message: "Provide a valid --url <http(s)://...>." };
    }
    if (!goal) {
      return { ok: false, message: "Provide a non-empty --goal <description>." };
    }
    const maxStepsParsed = parseBoundedInt(flags["max-steps"], { flag: "--max-steps", min: 1, max: 60, defaultValue: 15 });
    if (!maxStepsParsed.ok) return maxStepsParsed;
    const pauseParsed = parseBoundedInt(flags["action-pause-ms"], { flag: "--action-pause-ms", min: 0, max: 5000 });
    if (!pauseParsed.ok) return pauseParsed;
    const maxSteps = maxStepsParsed.value ?? 15;
    const actionPauseMs = pauseParsed.value;
    const llm = resolveLlmConfig({
      provider: flags.provider,
      model: flags.model,
      baseUrl: flags["base-url"],
    });
    const recordVideoDir = flags["record-video"] ? path.resolve(cwd, flags["record-video"]) : undefined;
    const visualGuidance = Boolean(flags["visual-guidance"]) || recordVideoDir !== undefined;
    const trajectoryPath = flags.trajectory ? path.resolve(cwd, flags.trajectory) : undefined;
    const result = await runWalkthrough({
      rootDir,
      url,
      goal,
      llm,
      maxSteps,
      autoApproveCommits: Boolean(flags["auto-approve-commits"]),
      visualGuidance,
      ...(actionPauseMs !== undefined ? { actionPauseMs } : recordVideoDir ? { actionPauseMs: 450 } : {}),
      ...(recordVideoDir ? { recordVideoDir, completePauseMs: 800 } : {}),
      ...(trajectoryPath ? { trajectoryPath } : {}),
    });
    const lines = [
      `Walkthrough ${result.status} (${result.steps} steps, ${result.usage.promptTokens}p/${result.usage.completionTokens}c tokens, ${result.totalMs}ms) via ${llm.provider}/${llm.model}`,
      `Final URL: ${result.finalUrl}`,
      ...(result.answer ? [`Answer: ${result.answer}`] : []),
      ...(result.evidence ? [`Evidence: ${result.evidence}`] : []),
      ...(result.video ? [`Video: ${result.video.videoPath} (${result.video.durationSec}s, ${result.video.width}x${result.video.height}, valid=${String(result.video.valid)})`] : []),
      ...(result.error ? [`Error: ${result.error}`] : []),
      ...(result.trajectoryPath ? [`Trajectory: ${result.trajectoryPath}`] : []),
    ];
    const data = { provider: llm.provider, model: llm.model, ...result };
    if (!result.ok || result.piiLeakDetected || (result.video && !result.video.valid)) {
      writeHumanLines(ctx, lines);
      return {
        ok: false,
        message: result.piiLeakDetected
          ? "PII leak detected in walkthrough output."
          : result.video && !result.video.valid
            ? `Recorded video failed verification: ${result.video.errors.join("; ")}`
            : (result.error ?? `Walkthrough ended with status ${result.status}`),
        data,
      };
    }
    return { ok: true, data, lines };
  },
});
