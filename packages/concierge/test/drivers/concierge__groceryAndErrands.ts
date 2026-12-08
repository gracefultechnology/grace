import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__groceryAndErrands.conformance.ts";
import { groceryDriverLayer, readGroceryDriver, receiveGroceryDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    submitGroceryCart: ["grocery-order"],
    submitMealMeOrder: ["grocery-order"],
    approveMealMeOrder: ["grocery-order"],
    confirmGroceryOrder: ["grocery-confirm"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  groceryDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "GroceryAgent", "MerchantObserver"] as const,
    read: readGroceryDriver,
    receive: receiveGroceryDriver,
  }),
);
