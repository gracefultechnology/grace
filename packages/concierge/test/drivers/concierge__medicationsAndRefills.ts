import { createEffectDriverApp } from "@repo/shared";
import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/concierge__medicationsAndRefills.conformance.ts";
import { medicationsDriverLayer, readMedicationsDriver, receiveMedicationsDriver } from "../../src/receipts.vibe";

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
  medicationsDriverLayer,
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "MedAssistant", "PharmacyObserver", "ConciergeHuman"] as const,
    read: readMedicationsDriver,
    receive: receiveMedicationsDriver,
    withOutput: true,
  }),
);
