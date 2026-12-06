import type { Driver, Options } from "../../gen/app__updates.conformance.ts";
import { readUpdates, receiveUpdates, updatesMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: updatesMachineLayer,
  actors: ["UpdatePerson", "UpdateHost"] as const,
  read: readUpdates,
  receive: receiveUpdates,
});
