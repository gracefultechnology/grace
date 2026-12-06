// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/calendar.md, "The detail offers I did it only while it can be answered, and each outcome has one word"
import {
  type OutcomeState,
  type ReminderCategory,
  type ReminderRepeatsRecurrence,
  maxSnoozes,
} from "../../gen/app__calendar.ts";

export type ReminderRecurrence = ReminderRepeatsRecurrence;

export type TabletReminder = {
  readonly id: string;
  readonly planId: string;
  readonly title: string;
  readonly category: ReminderCategory;
  readonly timeLabel: string;
  readonly recurrence: ReminderRecurrence;
  readonly days: readonly number[];
  readonly medIds: readonly string[];
  readonly tellFamily: boolean;
  readonly outcome: OutcomeState;
  readonly snoozes: number;
  readonly snoozedUntilLabel: string;
  readonly doneAtLabel: string;
  readonly markedByCaregiver: boolean;
};

export type NewReminderInput = {
  readonly title: string;
  readonly category: ReminderCategory;
  readonly timeLabel: string;
  readonly recurrence: ReminderRecurrence;
  readonly days?: readonly number[];
  readonly medIds?: readonly string[];
  readonly tellFamily: boolean;
};

export const maxReminderSnoozes = maxSnoozes;
export function reminderOffersDone(reminder: TabletReminder): boolean {
  return reminder.outcome === "Reminded" || reminder.outcome === "Snoozed" || reminder.outcome === "Missed";
}

export function reminderOffersNotToday(reminder: TabletReminder): boolean {
  return reminder.outcome === "Upcoming" || reminder.outcome === "Reminded" || reminder.outcome === "Snoozed";
}

export function reminderCanSnooze(reminder: TabletReminder): boolean {
  return reminder.outcome === "Reminded" && reminder.snoozes < maxReminderSnoozes;
}

export function reminderTabletStatus(reminder: TabletReminder, helperName = "your family"): string {
  switch (reminder.outcome) {
    case "Upcoming":
      return reminder.timeLabel;
    case "Reminded":
      return "Due now";
    case "Snoozed":
      return reminder.snoozedUntilLabel ? `Asks again at ${reminder.snoozedUntilLabel}` : "Asks again in 15 min";
    case "Done":
      return reminder.markedByCaregiver ? `Done · ${helperName} marked it` : `Done ${reminder.doneAtLabel || "just now"}`;
    case "Skipped":
      return "Skipped today";
    case "Missed":
      return "Not done yet";
  }
}

export function reminderCategoryLabel(category: ReminderCategory): string {
  switch (category) {
    case "Medicine":
      return "Pills";
    case "Water":
      return "Water";
    case "Meal":
      return "Meal";
    case "Walk":
      return "Walk";
    case "Custom":
      return "Other";
  }
}

export function reminderRecurrenceLabel(reminder: TabletReminder): string {
  if (reminder.recurrence === "Daily") return `Every day at ${reminder.timeLabel}`;
  if (reminder.recurrence === "Once") return `Once at ${reminder.timeLabel}`;
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const named = reminder.days.map((d) => weekdayNames[d] ?? "").filter(Boolean).join(", ");
  return named ? `${named} at ${reminder.timeLabel}` : `Some days at ${reminder.timeLabel}`;
}
