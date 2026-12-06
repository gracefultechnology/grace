import type { Driver, Options } from "../../gen/app__calendarView.conformance.ts";
import { CalendarDriver, calendarDriver } from "../../src/receipts.vibe";
import { defaultWalks, keyedMachineDriver } from "./shared/harness.ts";

export const options: Options = {
  ...defaultWalks,
  receipts: {
    changeOccurrence: ["calendar-store"],
    storeCreated: ["calendar-store"],
    storeCreatedSeries: ["calendar-store"],
    saveSeries: ["calendar-store"],
    deletionResult: ["calendar-delete"],
  },
};

export const driver: Driver & AsyncDisposable = keyedMachineDriver({
  service: CalendarDriver,
  layer: calendarDriver,
  actors: ["ViewUser", "ViewStore", "ViewClock", "ViewConsent"] as const,
});
