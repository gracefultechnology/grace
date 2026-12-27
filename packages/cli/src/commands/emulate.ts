import path from "node:path";
import { pathToFileURL } from "node:url";
import { isRecord } from "../lib/guards.ts";
import { defineCommand, type CliContext, type CommandResult } from "../runner.ts";
import { buildDelegatedArgs, runDelegatedTool } from "./delegate.ts";

interface ServedEmulators {
  readonly graceCloud: { readonly origin: string };
  readonly cerebras: { readonly origin: string };
  readonly cartesia: { readonly origin: string };
  readonly google: { readonly origin: string };
  readonly mailProviders: { readonly origin: string };
  readonly stripe: { readonly origin: string };
  readonly dnsAutoconfig: { readonly origin: string };
  readonly connectivity: { readonly origin: string };
  readonly radio: { readonly origin: string };
  readonly push: { readonly origin: string };
  readonly redisRest: { readonly origin: string };
  readonly cloudflareAi: { readonly origin: string };
  readonly openai: { readonly origin: string };
  readonly uberHealth: { readonly origin: string };
  readonly lyftHealthcare: { readonly origin: string };
  readonly telnyx: { readonly origin: string };
  readonly livekit: { readonly origin: string };
  readonly rxnormOpenfda: { readonly origin: string };
  readonly grocery: { readonly origin: string };
  readonly checkbookPlaid: { readonly origin: string };
  readonly googlePlaces: { readonly origin: string };
  readonly awsKmsS3: { readonly origin: string };
  readonly graceEnclave: { readonly origin: string };
  readonly defaultSessionToken: string;
  readonly defaultAccountId: string;
  readonly defaultGoogleGrantId: string;
  readonly seedInfo: Record<string, unknown>;
  readonly env: Readonly<Record<string, string>>;
  readonly websites: Readonly<Record<string, string>>;
  readonly websiteHosts: Readonly<Record<string, string>>;
  readonly stopAll: () => Promise<void>;
}

async function runServeSubcommand(
  flags: {
    readonly "web-origin"?: string;
    readonly once?: boolean;
  },
  ctx: CliContext,
): Promise<CommandResult> {
  const modPath = path.join(ctx.rootDir, "emulators/index.ts");
  const mod: unknown = await import(pathToFileURL(modPath).href);
  if (!isRecord(mod) || typeof mod.startAllGraceEmulators !== "function") {
    return { ok: false, message: `startAllGraceEmulators export not found at ${modPath}`, exitCode: 1 };
  }
  const start = mod.startAllGraceEmulators as (opts?: { readonly webOrigin?: string }) => Promise<ServedEmulators>;
  const emulators = await start({
    ...(flags["web-origin"] ? { webOrigin: flags["web-origin"] } : {}),
  });

  const payload = {
    services: {
      graceCloud: emulators.graceCloud.origin,
      cerebras: emulators.cerebras.origin,
      cartesia: emulators.cartesia.origin,
      google: emulators.google.origin,
      mailProviders: emulators.mailProviders.origin,
      stripe: emulators.stripe.origin,
      dnsAutoconfig: emulators.dnsAutoconfig.origin,
      connectivity: emulators.connectivity.origin,
      radio: emulators.radio.origin,
      push: emulators.push.origin,
      redisRest: emulators.redisRest.origin,
      cloudflareAi: emulators.cloudflareAi.origin,
      openai: emulators.openai.origin,
      uberHealth: emulators.uberHealth.origin,
      lyftHealthcare: emulators.lyftHealthcare.origin,
      telnyx: emulators.telnyx.origin,
      livekit: emulators.livekit.origin,
      rxnormOpenfda: emulators.rxnormOpenfda.origin,
      grocery: emulators.grocery.origin,
      checkbookPlaid: emulators.checkbookPlaid.origin,
      googlePlaces: emulators.googlePlaces.origin,
      awsKmsS3: emulators.awsKmsS3.origin,
      graceEnclave: emulators.graceEnclave.origin,
    },
    websites: emulators.websites,
    websiteHosts: emulators.websiteHosts,
    env: {
      ...emulators.env,
      VITE_GOOGLE_API_BASE_URL: emulators.google.origin,
      VITE_STRIPE_API_BASE_URL: emulators.stripe.origin,
    },
    seedInfo: emulators.seedInfo,
    defaultAccountId: emulators.defaultAccountId,
    defaultGoogleGrantId: emulators.defaultGoogleGrantId,
    defaultSessionToken: emulators.defaultSessionToken,
  };

  const counts = `${String(Object.keys(payload.services).length)} services and ${String(Object.keys(payload.websites).length)} websites`;
  if (flags.once) {
    await emulators.stopAll();
    return {
      ok: true,
      data: payload,
      lines: [
        `Grace emulators verified and stopped (--once): ${counts}`,
        ...Object.entries(payload.env).map(([k, v]) => `  ${k}=${v}`),
      ],
    };
  }

  if (ctx.json) {
    ctx.io.writeOut(`${JSON.stringify(payload, null, 2)}\n`);
  } else {
    ctx.io.writeOut(`Grace local emulator stack ready (${counts}):\n`);
    for (const [name, origin] of Object.entries(payload.services)) {
      ctx.io.writeOut(`  ${name.padEnd(16)} ${origin}\n`);
    }
    ctx.io.writeOut("\nWebsite emulators (GET /__control/tasks for available journeys):\n");
    for (const [name, origin] of Object.entries(payload.websites)) {
      ctx.io.writeOut(`  ${name.padEnd(16)} ${origin}\n`);
    }
    ctx.io.writeOut("\nEnvironment variables:\n");
    for (const [key, value] of Object.entries(payload.env)) {
      ctx.io.writeOut(`  export ${key}=${value}\n`);
    }
    const authSeed = isRecord(emulators.seedInfo.auth) ? emulators.seedInfo.auth : undefined;
    const billingSeed = isRecord(emulators.seedInfo.billing) ? emulators.seedInfo.billing : undefined;
    const phase2Seed = isRecord(emulators.seedInfo.phase2) ? emulators.seedInfo.phase2 : undefined;
    const circleSeed = phase2Seed && isRecord(phase2Seed.careCircle) ? phase2Seed.careCircle : undefined;
    const inviteSeed = circleSeed && isRecord(circleSeed.pendingInvite) ? circleSeed.pendingInvite : undefined;
    const backupCodes = Array.isArray(authSeed?.backupCodes) ? authSeed.backupCodes.join(", ") : "";
    const promoCodes = Array.isArray(billingSeed?.promoCodes) ? billingSeed.promoCodes.join(", ") : "";
    ctx.io.writeOut("\nSeed credentials & controls:\n");
    ctx.io.writeOut(`  Session Bearer:    ${emulators.defaultSessionToken}\n`);
    ctx.io.writeOut(`  Household ID:      ${emulators.defaultAccountId}\n`);
    ctx.io.writeOut(`  Email OTP Inbox:   ${emulators.graceCloud.origin}/api/test/inbox/{email}\n`);
    ctx.io.writeOut(`  SMS 2FA Inbox:     ${emulators.graceCloud.origin}/api/test/sms/{phone}\n`);
    if (backupCodes) ctx.io.writeOut(`  Backup Codes:      ${backupCodes}\n`);
    if (promoCodes) ctx.io.writeOut(`  Promo Codes:       ${promoCodes}\n`);
    if (typeof inviteSeed?.code === "string") {
      ctx.io.writeOut(`  Companion Invite:  ${inviteSeed.code} (Care Circle: Susan + David)\n`);
    }
    ctx.io.writeOut(`  Enclave Health:    ${emulators.graceEnclave.origin}/api/product/enclave/health\n`);
    ctx.io.writeOut("Press Ctrl+C to stop all emulators.\n");
  }

  await new Promise<void>((resolve) => {
    const finish = () => {
      process.off("SIGINT", finish);
      process.off("SIGTERM", finish);
      resolve();
    };
    process.on("SIGINT", finish);
    process.on("SIGTERM", finish);
  });
  await emulators.stopAll();
  return { ok: true, data: { stopped: true, services: payload.services, websites: payload.websites } };
}

export const emulateCommand = defineCommand({
  name: "emulate",
  summary: "Serve Grace emulators, open shared website twins or inspect and verify external services",
  usage: "pnpm cli emulate <twins [site ...]|serve|start|audit|status|capture|verify> [options] [--json]",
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
      description: "Live API URL for capture or loopback origin for twins",
    },
    run: {
      kind: "string",
      description: "twins: isolated session name for the returned browser and API URLs",
    },
    browse: {
      kind: "boolean",
      description: "twins: verify each site in Chromium with Grace's Eliza walkthrough engine",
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
    "web-origin": {
      kind: "string",
      description: "Web origin for serve/start (defaults to Grace Cloud emulator origin)",
    },
    once: {
      kind: "boolean",
      description: "Boot all emulators, output origins and seed info, then shut down cleanly",
    },
  },
  run: async ({ flags, positionals }, ctx) => {
    if (positionals[0] === "twins") {
      const checkout = process.env.VIBESTACK_EMULATORS_DIR;
      if (!checkout || !path.isAbsolute(checkout)) {
        return { ok: false, exitCode: 2, message: "Set VIBESTACK_EMULATORS_DIR to the absolute path of a trusted vibestack-emulators checkout." };
      }
      const driver = async () => {
        const { loadElizaWalkthrough } = await import("../lib/walkthrough-runner.ts");
        return {
          chromium: (await import("playwright")).chromium,
          walkthrough: await loadElizaWalkthrough(ctx.rootDir),
        };
      };
      function isWebsiteClient(value: unknown): value is {
        websiteAgentCommand(options: {
          sites: readonly string[];
          run: string | undefined;
          baseUrl: string | undefined;
          driver: typeof driver | undefined;
        }): Promise<CommandResult>;
      } {
        return typeof value === "object" && value !== null && "websiteAgentCommand" in value && typeof value.websiteAgentCommand === "function";
      }
      const client: unknown = await import(pathToFileURL(path.join(checkout, "qa/agent.mjs")).href);
      if (!isWebsiteClient(client)) throw new Error("The emulator checkout is missing websiteAgentCommand.");
      return client.websiteAgentCommand({
        sites: positionals.slice(1),
        run: flags.run,
        baseUrl: flags.url,
        driver: flags.browse ? driver : undefined,
      });
    }
    if (positionals[0] === "serve" || positionals[0] === "start") {
      return runServeSubcommand(
        {
          "web-origin": flags["web-origin"],
          once: flags.once,
        },
        ctx,
      );
    }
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
