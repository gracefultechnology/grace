import { defineCommand } from "../runner.ts";
import { buildDelegatedArgs, runDelegatedTool } from "./delegate.ts";

export const emulateCommand = defineCommand({
  name: "emulate",
  summary: "Audit external services, check emulator verification status, capture real API shapes, or verify parity",
  usage: "pnpm cli emulate <audit|status|capture|verify> [options] [--json]",
  flags: {
    manifest: {
      kind: "string",
      description: "Path to emulator manifest (defaults to emulators/manifest.json)",
    },
    "strict-verified": {
      kind: "boolean",
      description: "Fail status if any emulator is unverified or stale",
    },
    service: {
      kind: "string",
      description: "Service name for capture or verify",
    },
    url: {
      kind: "string",
      description: "Live API URL for capture",
    },
    method: {
      kind: "string",
      description: "HTTP method for capture or verify",
    },
    header: {
      kind: "string",
      multiple: true,
      description: "HTTP header in Key: Value format for capture or verify",
    },
    body: {
      kind: "string",
      description: "JSON or text request body for capture or verify",
    },
    out: {
      kind: "string",
      description: "Output file path for redacted capture",
    },
    capture: {
      kind: "string",
      description: "Path to redacted real-API capture file for verify",
    },
    "emulator-url": {
      kind: "string",
      description: "Local emulator URL for verify",
    },
    path: {
      kind: "string",
      description: "Request path override on the emulator for verify",
    },
    "allow-extra-keys": {
      kind: "boolean",
      description: "Allow extra keys in emulator responses during verify",
    },
    "ignore-key": {
      kind: "string",
      multiple: true,
      description: "Response key to ignore during shape diffing",
    },
  },
  run: async ({ flags, positionals }, ctx) => {
    const { runEmulateCommand } = await import("vibestack/emulate");
    const args = buildDelegatedArgs({
      positionals,
      strings: [
        ["--manifest", flags.manifest],
        ["--service", flags.service],
        ["--url", flags.url],
        ["--method", flags.method],
        ["--body", flags.body],
        ["--out", flags.out],
        ["--capture", flags.capture],
        ["--emulator-url", flags["emulator-url"]],
        ["--path", flags.path],
      ],
      multiStrings: [
        ["--header", flags.header],
        ["--ignore-key", flags["ignore-key"]],
      ],
      booleans: [
        ["--strict-verified", flags["strict-verified"]],
        ["--allow-extra-keys", flags["allow-extra-keys"]],
      ],
      json: ctx.json,
    });
    return runDelegatedTool("emulate", positionals, args, ctx, runEmulateCommand);
  },
});
