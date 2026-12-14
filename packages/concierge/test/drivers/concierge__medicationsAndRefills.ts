import { platformLive } from "@repo/platform";
import { auditLogLive, createEffectDriverApp } from "@repo/shared";
import { Layer } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__medicationsAndRefills.conformance.ts";
import { medicationsLive, readMedicationsService, receiveMedicationsService } from "../../src/medications.vibe";
import { makeConciergeProvidersHttpLayer } from "../../src/providers.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    requestPharmacyRefill: ["rx-refill-request"],
    lookupDrugInfo: ["rx-label-lookup"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  Layer.provide(medicationsLive(), Layer.mergeAll(makeConciergeProvidersHttpLayer(), platformLive(), auditLogLive())),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "MedAssistant", "PharmacyObserver", "ConciergeHuman"] as const,
    read: readMedicationsService,
    receive: receiveMedicationsService,
    withOutput: true,
  }),
);
