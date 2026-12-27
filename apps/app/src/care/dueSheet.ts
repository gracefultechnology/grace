// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"
import { homePaused } from "@repo/shared";
import { sheetShows, type Notices } from "../../gen/app__notices.ts";
import type { CarePlatformSnapshot } from "../carePlatform.vibe";
import { reminderSubject, type TabletReminder } from "./reminders.ts";

export function reminderOnSheet(care: CarePlatformSnapshot, notices: Notices): TabletReminder | undefined {
  const sheet = sheetShows(notices);
  const busy = homePaused(care.circle) || care.rides.rides.some((r) => r.phase === "CarHere") ||
    care.remote.phase === "Ringing" || care.remote.phase === "Live";
  if (busy || sheet.tag !== "ReminderSheet") return undefined;
  return care.reminders.find((r) => r.id === care.dueReminderId && r.outcome === "Reminded" && sheet.reminder === reminderSubject(r));
}
