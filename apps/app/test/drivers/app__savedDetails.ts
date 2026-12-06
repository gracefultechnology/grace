import type { Driver, Options } from "../../gen/app__savedDetails.conformance.ts";
import { readSavedDetails, receiveSavedDetails, savedDetailsMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    rememberDetail: ["remember-detail"],
    forgetDetail: ["forget-detail"],
    forgetAll: ["forget-all"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: savedDetailsMachineLayer,
  actors: ["MemoryUser", "MemoryRuntime"] as const,
  read: readSavedDetails,
  receive: receiveSavedDetails,
  hasOutput: true,
});
