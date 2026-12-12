import { defineCommand, lazyCommand, type RegisteredCommand } from "../runner.ts";
import { benchmarkCommand } from "./benchmark.ts";
import { deployCommand } from "./deploy.ts";
import { auditMeta, companionMeta, drMeta, enclaveMeta, privacyMeta, protoMeta, statusMeta, tourMeta } from "./descriptors.ts";
import { emulateCommand } from "./emulate.ts";
import { prototypeSyncCommand } from "./prototype-sync.ts";
import { qaCommand } from "./qa.ts";
import { verifyLiveCommand } from "./verify-live.ts";
import { walkthroughCommand } from "./walkthrough.ts";

const deviceCommand = defineCommand({
  name: "device",
  summary: "Serve the app on the local network with hot reload, and print a QR code for a phone",
  usage: "pnpm cli device [--app <path>] [--port <number>] [--host <address>] [--ios] [--android] [--capacitor] [--target <device>] [--https] [--json]",
  flags: {
    app: {
      kind: "string",
      short: "a",
      description: "App package to serve (defaults to apps/app)",
    },
    port: {
      kind: "string",
      short: "p",
      description: "Port to serve on, and no other (defaults to the app's Vite port, or the next free one)",
    },
    host: {
      kind: "string",
      description: "IPv4 address to serve on (defaults to every network address, Wi-Fi and Ethernet listed first)",
    },
    ios: {
      kind: "boolean",
      description: "Open the app in an iOS Simulator, booting one if none is",
    },
    android: {
      kind: "boolean",
      description: "Open the app in an Android emulator, or a phone attached over USB, booting the only AVD if none is attached",
    },
    capacitor: {
      kind: "boolean",
      description: "Launch via Capacitor native shell with an ephemeral dev server config (composable with --ios / --android)",
    },
    target: {
      kind: "string",
      description: "The simulator's name or UDID, or the AVD's name or adb serial, to open with --ios or --android",
    },
    https: {
      kind: "boolean",
      description: "Serve over HTTPS with a self-signed certificate, for what a phone's browser allows only on a secure page",
    },
  },
  run: async (args, ctx) => (await import("./device.ts")).runDevice(args, ctx),
});

export const commands: readonly RegisteredCommand[] = [
  lazyCommand(statusMeta, async () => (await import("./status.ts")).statusCommand),
  deployCommand,
  deviceCommand,
  verifyLiveCommand,
  walkthroughCommand,
  benchmarkCommand,
  lazyCommand(auditMeta, async () => (await import("./audit.ts")).auditCommand),
  lazyCommand(drMeta, async () => (await import("./dr.ts")).drCommand),
  lazyCommand(privacyMeta, async () => (await import("./privacy.ts")).privacyCommand),
  lazyCommand(enclaveMeta, async () => (await import("./enclave.ts")).enclaveCommand),
  lazyCommand(tourMeta, async () => (await import("./tour.ts")).tourCommand),
  lazyCommand(companionMeta, async () => (await import("./companion.ts")).companionCommand),
  lazyCommand(protoMeta, async () => (await import("./proto.ts")).protoCommand),
  prototypeSyncCommand,
  emulateCommand,
  qaCommand,
];
