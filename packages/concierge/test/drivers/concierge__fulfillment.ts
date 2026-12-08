// spec/concierge/fulfillment.md, "Story: Dispatch an approved provider write exactly once"
import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__fulfillment.conformance.ts";
import { fulfillmentDriverLayer, readFulfillmentDriver, receiveFulfillmentDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["operation"],
  walks: 20,
  steps: 25,
};

export const driver: Driver & AsyncDisposable = effectDriver(
  fulfillmentDriverLayer,
  createEffectDriverApp({
    actors: ["HouseholdTap", "DispatchWorker", "ProviderAdapter", "ReconcileWorker", "OperationsDesk"] as const,
    read: readFulfillmentDriver,
    receive: receiveFulfillmentDriver,
  }),
);
