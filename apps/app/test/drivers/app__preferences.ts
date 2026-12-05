import type { Driver, Options } from "../../gen/app__preferences.conformance.ts";
import type { PreferenceActor } from "../../gen/app__preferences.ts";
import { preferencesMachineLayer, readPreferences, receivePreferences } from "../../src/receipts.vibe";
import { machineDriver } from "./shared/harness.ts";

const preferenceActors = new Set<string>(["PreferenceUser", "PreferenceStore"]);
const isPreferenceActor = (value: unknown): value is PreferenceActor => typeof value === "string" && preferenceActors.has(value);

export const options: Options = {
  keys: ["tablet"],
  walks: 20,
  steps: 25,
  receipts: {
    save: ["save-preferences"],
  },
};

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: preferencesMachineLayer,
  observe: () => readPreferences(),
  receive: (_key, raw, by) => (isPreferenceActor(by) ? receivePreferences(raw, by) : undefined),
  hasOutput: true,
});
