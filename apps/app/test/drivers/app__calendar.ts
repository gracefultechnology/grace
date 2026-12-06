import type { Driver, Options } from "../../gen/app__calendar.conformance.ts";
import { calendarEntryMachineLayer, readCalendarEntry, receiveCalendarEntry } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = { ...tabletWalks };

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: calendarEntryMachineLayer,
  actors: ["CalendarUser", "CalendarStore", "CalendarClock"] as const,
  read: readCalendarEntry,
  receive: receiveCalendarEntry,
});
