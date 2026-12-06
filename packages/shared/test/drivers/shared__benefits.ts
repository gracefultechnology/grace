import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__benefits.conformance.ts";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";
import { benefitsDriverLayer, readBenefitsDriver, receiveBenefitsDriver } from "../../src/receipts.vibe";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    prepareCase: ["benefits-case-change"],
    recordTap: ["benefits-case-change"],
    recordEvidence: ["benefits-case-change"],
    confirmLetter: ["benefits-case-change"],
    withdrawCase: ["benefits-case-change"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  benefitsDriverLayer,
  createEffectDriverApp({
    actors: [
      "SeniorOnTablet",
      "PrimaryInCompanion",
      "EditorInCompanion",
      "BenefitsEnclave",
      "GraceAgent",
      "ConciergeDesk",
    ] as const,
    read: readBenefitsDriver,
    receive: receiveBenefitsDriver,
  }),
);
