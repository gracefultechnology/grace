import { lazyCommand, type RegisteredCommand } from "../runner.ts";
import { benchmarkCommand } from "./benchmark.ts";
import { deployCommand } from "./deploy.ts";
import { auditMeta, companionMeta, drMeta, enclaveMeta, privacyMeta, protoMeta, statusMeta, tourMeta } from "./descriptors.ts";
import { emulateCommand } from "./emulate.ts";
import { prototypeSyncCommand } from "./prototype-sync.ts";
import { qaCommand } from "./qa.ts";
import { verifyLiveCommand } from "./verify-live.ts";
import { walkthroughCommand } from "./walkthrough.ts";

export const commands: readonly RegisteredCommand[] = [
  lazyCommand(statusMeta, async () => (await import("./status.ts")).statusCommand),
  deployCommand,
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
