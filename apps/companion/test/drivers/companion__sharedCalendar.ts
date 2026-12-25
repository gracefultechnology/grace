import type { Driver, Options } from "../../gen/companion__sharedCalendar.conformance.ts";
import { readSharedCalendar, receiveSharedCalendar, sharedCalendarMachineLayer } from "../../src/receipts.vibe";
import { companionMachineDriver, companionWalks } from "./shared/companionHarness.ts";

export const options: Options = {
  ...companionWalks,
  receipts: {
    createSharedEvent: ["create-calendar-event"],
    createReminder: ["create-calendar-event"],
    deleteSharedEvent: ["delete-calendar-event"],
    connectExternalSync: ["connect-calendar-sync"],
  },
};

export const driver: Driver & AsyncDisposable = companionMachineDriver({
  layer: sharedCalendarMachineLayer,
  actors: ["SeniorOwner", "PrimaryCaregiver", "CaregiverEditor", "CareHelper", "FamilyMember", "CalendarProvider"] as const,
  read: readSharedCalendar,
  receive: receiveSharedCalendar,
});
