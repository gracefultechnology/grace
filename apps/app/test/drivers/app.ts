import type { Driver, Options } from "../../gen/app.conformance.ts";
import { readVault, receiveVault, vaultMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    unlockPasswords: ["vault-unlock"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: vaultMachineLayer,
  actors: ["PasswordsPerson", "PasswordsHost"] as const,
  read: readVault,
  receive: receiveVault,
});
