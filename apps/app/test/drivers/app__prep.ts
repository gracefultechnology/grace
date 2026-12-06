import type { Driver, Options } from "../../gen/app__prep.conformance.ts";
import { prepMachineLayer, readPrep, receivePrep } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: prepMachineLayer,
  actors: ["Person", "Host", "Actuator"] as const,
  read: readPrep,
  receive: receivePrep,
  hasOutput: true,
});
