import type { Driver, Options } from "../../gen/app__localPii.conformance.ts";
import type { PiiActor } from "../../gen/app__localPii.ts";
import { localPiiMachineLayer, readLocalPii, receiveLocalPii } from "../../src/receipts.vibe";
import { machineDriver } from "./shared/harness.ts";

const piiActors = new Set<string>(["PiiPerson", "PiiHost"]);
const isPiiActor = (value: unknown): value is PiiActor => typeof value === "string" && piiActors.has(value);

export const options: Options = {
  keys: ["tablet"],
  walks: 20,
  steps: 25,
};

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: localPiiMachineLayer,
  observe: () => readLocalPii(),
  receive: (_key, raw, by) => (isPiiActor(by) ? receiveLocalPii(raw, by) : undefined),
  hasOutput: true,
});
