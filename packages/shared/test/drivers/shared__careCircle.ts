import { effectDriver } from "vibestack/testing";
import type { Driver, Options } from "../../gen/shared__careCircle.conformance.ts";
import { careCircleLive, readCareCircleService, receiveCareCircleService } from "../../src/careCircle.vibe";
import { createEffectDriverApp } from "../../src/conformanceStep.ts";

export const options: Options = {
  keys: ["household"],
  walks: 20,
  steps: 25,
  receipts: {
    acceptInvite: ["circle-grant-change"],
    admitMember: ["circle-grant-change"],
    withdrawJoin: ["circle-grant-change"],
    revokeMember: ["circle-grant-change"],
    setScreenView: ["circle-grant-change"],
    setScreenControl: ["circle-grant-change"],
    changeCarePlanMode: ["circle-grant-change"],
    setVaultMode: ["circle-grant-change"],
  },
};

export const driver: Driver & AsyncDisposable = effectDriver(
  careCircleLive(),
  createEffectDriverApp({
    actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "FamilyMember", "CareHelper", "ConciergeAgent"] as const,
    read: readCareCircleService,
    receive: receiveCareCircleService,
  }),
);
