import { defineCommand } from "../runner.ts";
import { buildDelegatedArgs, runDelegatedTool } from "./delegate.ts";

export const qaCommand = defineCommand({
  name: "qa",
  summary: "Plan, run, record, or inspect cached story-driven QA over spec/**/*.md stories",
  usage: "pnpm cli qa <plan|run|record|status|clean> [options] [--json]",
  flags: {
    changed: {
      kind: "boolean",
      description: "Scope QA to stories affected by uncommitted or branch changes",
    },
    base: {
      kind: "string",
      description: "Base git ref for computing changed files",
    },
    story: {
      kind: "string",
      description: "Filter or select a story by id, slug, or title query",
    },
    all: {
      kind: "boolean",
      description: "Select every story regardless of changed files",
    },
    "no-cache": {
      kind: "boolean",
      description: "Run selected story tests without reusing cached QA receipts",
    },
    summary: {
      kind: "boolean",
      description: "Omit the full per-story list from qa plan, run, or status output",
    },
    status: {
      kind: "string",
      description: "Receipt status (pass or fail) for qa record",
    },
    evidence: {
      kind: "string",
      description: "Evidence bundle path for qa record",
    },
    note: {
      kind: "string",
      description: "Short note for qa record",
    },
    branch: {
      kind: "string",
      description: "Branch name override for QA receipts",
    },
  },
  run: async ({ flags, positionals }, ctx) => {
    const { runQaCommand } = await import("vibestack/qa");
    const args = buildDelegatedArgs({
      positionals,
      strings: [
        ["--base", flags.base],
        ["--story", flags.story],
        ["--status", flags.status],
        ["--evidence", flags.evidence],
        ["--note", flags.note],
        ["--branch", flags.branch],
      ],
      booleans: [
        ["--changed", flags.changed],
        ["--all", flags.all],
        ["--no-cache", flags["no-cache"]],
        ["--summary", flags.summary],
      ],
      json: ctx.json,
    });
    return runDelegatedTool("qa", positionals, args, ctx, runQaCommand);
  },
});
