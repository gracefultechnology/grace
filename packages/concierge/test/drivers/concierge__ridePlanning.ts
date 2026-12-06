import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__ridePlanning.conformance.ts";
import { readRidePlanningDriver, receiveRidePlanningDriver, ridePlanningDriverLayer } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    bookRide: ["ride-book"],
    cancelRide: ["ride-cancel"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  ridePlanningDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "RideOrchestrator", "DriverWebhook"] as const,
    read: readRidePlanningDriver,
    receive: receiveRidePlanningDriver,
  }),
);
