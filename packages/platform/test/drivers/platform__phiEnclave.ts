import type { Driver, Options } from "../../gen/platform__phiEnclave.conformance.ts";
import { phiEnclaveLive, readPhiEnclaveService, receivePhiEnclaveService } from "../../src/phiEnclave.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    accessPhi: ["phi-access"],
    executeCryptoShred: ["crypto-shred"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: phiEnclaveLive(),
  actors: ["HouseholdMember", "CaregiverAdmin", "PrivacyOfficer", "EnclaveSystem"] as const,
  read: readPhiEnclaveService,
  receive: receivePhiEnclaveService,
  emitOutput: true,
});
