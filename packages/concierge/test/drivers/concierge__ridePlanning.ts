import { createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__ridePlanning.conformance.ts";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";
import { readRidePlanningService, receiveRidePlanningService, ridePlanningLive } from "../../src/ridePlanning.vibe";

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
  Layer.provide(ridePlanningLive(), makeConciergeProvidersHttpLayer()),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "RideOrchestrator", "DriverWebhook"] as const,
    read: readRidePlanningService,
    receive: receiveRidePlanningService,
  }),
);
