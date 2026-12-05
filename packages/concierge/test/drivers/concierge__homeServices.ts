import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__homeServices.conformance.ts";
import { homeServicesDriverLayer, readHomeServicesDriver, receiveHomeServicesDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    releaseAddressAndDispatch: ["home-service-dispatch"],
    cancelService: ["home-service-cancel"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  homeServicesDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "ConciergeAgent", "ConciergeHuman", "CareCircleRelay"] as const,
    read: readHomeServicesDriver,
    receive: receiveHomeServicesDriver,
  }),
);
