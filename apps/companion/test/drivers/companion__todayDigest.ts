import type { Driver, Options } from "../../gen/companion__todayDigest.conformance.ts";
import { readTodayDigest, receiveTodayDigest, todayDigestMachineLayer } from "../../src/receipts.vibe";
import { companionMachineDriver, companionWalks } from "./shared/companionHarness.ts";

export const options: Options = {
  ...companionWalks,
  receipts: {
    changeCarePlanMode: ["change-care-plan"],
  },
};

export const driver: Driver & AsyncDisposable = companionMachineDriver({
  layer: todayDigestMachineLayer,
  actors: [
    "SeniorOwner",
    "PrimaryCaregiver",
    "CaregiverEditor",
    "FamilyMember",
    "CareHelper",
    "TabletHost",
    "CloudRelay",
  ] as const,
  read: readTodayDigest,
  receive: receiveTodayDigest,
});
