import { platformLive } from "@repo/platform";
import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__billPayGuardrails.conformance.ts";
import { billPayGuardrailLive, readBillPayService, receiveBillPayService } from "../../src/billPay.vibe";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";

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
  Layer.provide(billPayGuardrailLive(), Layer.mergeAll(makeConciergeProvidersHttpLayer(), platformLive(), auditLogLive())),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "BillSystem", "ProviderObserver"] as const,
    read: readBillPayService,
    receive: receiveBillPayService,
    withOutput: true,
  }),
);
