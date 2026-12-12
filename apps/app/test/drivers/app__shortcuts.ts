import type { Driver, Options } from "../../gen/app__shortcuts.conformance.ts";
import { readShortcuts, receiveShortcuts, shortcutsMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: shortcutsMachineLayer,
  actors: ["ShortcutPerson", "ShortcutHost"] as const,
  read: readShortcuts,
  receive: receiveShortcuts,
});
