import type { Driver, Options } from "../../gen/companion__vaultManager.conformance.ts";
import { readVaultManager, receiveVaultManager, vaultManagerMachineLayer } from "../../src/receipts.vibe";
import { companionMachineDriver, companionWalks } from "./shared/companionHarness.ts";

export const options: Options = {
  ...companionWalks,
  receipts: {
    unlockVault: ["unlock-vault"],
    setDocumentSwitches: ["set-document-switches"],
    inspectAuditLog: ["inspect-audit-log"],
  },
};

export const driver: Driver & AsyncDisposable = companionMachineDriver({
  layer: vaultManagerMachineLayer,
  actors: ["PrimaryCaregiver", "CaregiverEditor", "CareHelper", "FamilyMember", "AttestationHost", "EnclaveRelay"] as const,
  read: readVaultManager,
  receive: receiveVaultManager,
  trackOutput: true,
});
