import type { Driver, Options } from "../../gen/platform__zoneTwoBoundary.conformance.ts";
import { readZoneTwoService, receiveZoneTwoService, zoneTwoScrubberLive } from "../../src/zoneTwoScrubber.vibe";
import { platformDriver, platformWalks } from "./shared/harness.ts";

export const options: Options = {
  ...platformWalks,
  receipts: {
    dispatchZoneTwo: ["zone2-dispatch"],
    blockZoneTwo: ["zone2-block"],
  },
};

export const driver: Driver & AsyncDisposable = platformDriver({
  layer: zoneTwoScrubberLive(),
  actors: ["ConciergeBroker", "BillingBroker", "PushBroker"] as const,
  read: readZoneTwoService,
  receive: receiveZoneTwoService,
  emitOutput: true,
});
