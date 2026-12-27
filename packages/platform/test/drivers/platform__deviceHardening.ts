import type { Driver, Options } from "../../gen/platform__deviceHardening.conformance.ts";
import { deviceHardeningLive, readDeviceHardeningService, receiveDeviceHardeningService } from "../../src/deviceHardening.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    issueAttestedLease: ["attestation-verified"],
    destroyHardwareKeystore: ["keystore-wipe"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: deviceHardeningLive(),
  actors: ["DeviceOwnerAgent", "PrimaryAdmin", "EnclaveAttester", "TheftSupport"] as const,
  read: readDeviceHardeningService,
  receive: receiveDeviceHardeningService,
  emitOutput: true,
});
