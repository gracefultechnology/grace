import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__billPayGuardrails.conformance.ts";
import { billPayDriverLayer, readBillPayDriver, receiveBillPayDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    dispatchPayment: ["bill-pay-dispatch"],
    confirmBillPayment: ["bill-pay-confirm"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  billPayDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "BillSystem", "ProviderObserver"] as const,
    read: readBillPayDriver,
    receive: receiveBillPayDriver,
    withOutput: true,
  }),
);
