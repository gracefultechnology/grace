import type { Driver, Options } from "../../gen/app__workspace.conformance.ts";
import { readWorkspace, receiveWorkspace, workspaceMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    savePreferences: ["save-preferences"],
    confirmCommitment: ["submit-commitment"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: workspaceMachineLayer,
  actors: ["Person", "Host", "Store", "Actuator"] as const,
  read: readWorkspace,
  receive: receiveWorkspace,
  hasOutput: true,
});
