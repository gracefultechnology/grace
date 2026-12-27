import { platformLive } from "@repo/platform";
import { createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__groceryAndErrands.conformance.ts";
import { groceryLive, readGroceryService, receiveGroceryService } from "../../src/grocery.vibe";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    submitGroceryCart: ["grocery-order"],
    confirmGroceryOrder: ["grocery-confirm"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  Layer.provide(groceryLive(), Layer.mergeAll(makeConciergeProvidersHttpLayer(), platformLive())),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "GroceryAgent", "MerchantObserver"] as const,
    read: readGroceryService,
    receive: receiveGroceryService,
  }),
);
