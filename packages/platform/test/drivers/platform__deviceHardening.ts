import type { Driver, Options } from "../../gen/platform__deviceHardening.conformance.ts";
import { deviceHardeningDriverLayer, readDeviceHardeningDriver, receiveDeviceHardeningDriver } from "../../src/receipts.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    issueAttestedLease: ["attestation-verified"],
    destroyHardwareKeystore: ["keystore-wipe"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: deviceHardeningDriverLayer,
  actors: ["DeviceOwnerAgent", "PrimaryAdmin", "EnclaveAttester", "TheftSupport"] as const,
  read: readDeviceHardeningDriver,
  receive: receiveDeviceHardeningDriver,
  emitOutput: true,
});
