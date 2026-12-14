// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
import { Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import type { Driver, Options } from "../../gen/app__shortcuts.conformance.ts";
import { readShortcuts, receiveShortcuts } from "../../src/receipts.vibe";
import { storedShortcuts } from "../../src/shortcuts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: Layer.provide(storedShortcuts, KeyValueStore.layerMemory),
  actors: ["ShortcutPerson", "ShortcutHost"] as const,
  read: readShortcuts,
  receive: receiveShortcuts,
});
