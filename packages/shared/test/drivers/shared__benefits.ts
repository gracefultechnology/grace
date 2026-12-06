import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__benefits.conformance.ts";
import { benefitsLive, readBenefitsService, receiveBenefitsService } from "../../src/benefits.vibe";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    prepareCase: ["benefits-case-commit"],
    recordTap: ["benefits-case-commit"],
    recordEvidence: ["benefits-case-commit"],
    confirmLetter: ["benefits-case-commit"],
    withdrawCase: ["benefits-case-commit"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  benefitsLive(),
  createEffectDriverApp({
    actors: ["SeniorOnTablet", "PrimaryInCompanion", "EditorInCompanion", "BenefitsEnclave", "GraceAgent", "ConciergeDesk"] as const,
    read: readBenefitsService,
    receive: receiveBenefitsService,
  }),
);
