import type { Driver, Options } from "../../gen/platform__phiEnclave.conformance.ts";
import { phiEnclaveDriverLayer, readPhiEnclaveDriver, receivePhiEnclaveDriver } from "../../src/receipts.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    accessPhi: ["phi-access"],
    executeCryptoShred: ["crypto-shred"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: phiEnclaveDriverLayer,
  actors: ["HouseholdMember", "CaregiverAdmin", "PrivacyOfficer", "EnclaveSystem"] as const,
  read: readPhiEnclaveDriver,
  receive: receivePhiEnclaveDriver,
  emitOutput: true,
});
