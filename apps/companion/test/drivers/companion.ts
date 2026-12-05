import type { Driver, Options } from "../../gen/companion.conformance.ts";
import { pairingMachineLayer, readPairing, receivePairing } from "../../src/receipts.vibe";
import { companionMachineDriver, companionWalks } from "./shared/companionHarness.ts";

export const options: Options = {
  ...companionWalks,
  receipts: {
    joinCircle: ["join-circle"],
    removeThisPhone: ["remove-phone"],
  },
};

export const driver: Driver & AsyncDisposable = companionMachineDriver({
  layer: pairingMachineLayer,
  actors: ["CaregiverTap", "SeniorTablet", "EnclaveRelay", "PhoneOs"] as const,
  read: readPairing,
  receive: receivePairing,
});
