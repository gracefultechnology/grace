import type { Driver, Options } from "../../gen/platform__zoneTwoBoundary.conformance.ts";
import { readZoneTwoDriver, receiveZoneTwoDriver, zoneTwoDriverLayer } from "../../src/receipts.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    dispatchZoneTwo: ["zone2-dispatch"],
    blockZoneTwo: ["zone2-block"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: zoneTwoDriverLayer,
  actors: ["ConciergeBroker", "BillingBroker", "PushBroker"] as const,
  read: readZoneTwoDriver,
  receive: receiveZoneTwoDriver,
  emitOutput: true,
});
