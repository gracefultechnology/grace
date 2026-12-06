import type { Driver, Options } from "../../gen/app__workspace.conformance.ts";
import { readWorkspace, receiveWorkspace, workspaceMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    savePreferences: ["save-preferences"],
    submitCommitment: ["submit-commitment"],
    approveCommitment: ["approveCommitment"],
    approveSpokenCommitment: ["approveSpokenCommitment"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: workspaceMachineLayer,
  actors: ["Person", "Host", "Store", "Actuator"] as const,
  read: readWorkspace,
  receive: receiveWorkspace,
  hasOutput: true,
});
