import type { Driver, Options } from "../../gen/app__accounts.conformance.ts";
import { accountsMachineLayer, readAccounts, receiveAccounts } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    sheetResult: ["connect-account"],
    otherResult: ["connect-account"],
    serversResult: ["connect-account"],
    removeAccount: ["remove-account"],
    removeAnyway: ["remove-account"],
    discardAndRemove: ["remove-account"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: accountsMachineLayer,
  actors: ["AccountPerson", "AccountConnector", "AccountHost"] as const,
  read: readAccounts,
  receive: receiveAccounts,
});
