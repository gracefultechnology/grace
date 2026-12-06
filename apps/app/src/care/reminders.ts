// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/calendar.md, "The detail offers I did it only while it can be answered, and each outcome has one word"
import {
  type Calendar,
  type EntryDetails,
  type EntryIdentity,
  type OutcomeState,
  type ReminderCategory,
  type ReminderRepeatsRecurrence,
  laterFor,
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

export type ReminderSeed = {
  readonly id: string;
  readonly input: NewReminderInput;
  readonly startAt: number;
  readonly dueNow: boolean;
};

export const maxReminderSnoozes = maxSnoozes;
export const reminderSnoozeMs = laterFor;

export function parseTimeLabelMinutes(label: string): number {
  const match = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(label);
  if (!match) return 9 * 60;
  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return 9 * 60;
  return hours * 60 + minutes;
}

export function formatMinutesLabel(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const period = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, "0")} ${period}`;
}

export function reminderIdentityFor(id: string): EntryIdentity {
  return {
    owner: "tablet-senior",
    calendarId: "tablet",
    occurrenceId: id,
    sourceRef: "",
    sourceAccount: 0,
    kind: "Reminder",
    billRef: "",
    billOrigin: "",
    billAccount: "",
  };
}

export function reminderDetailsFor(id: string, input: NewReminderInput, startAt: number): EntryDetails {
  const normalizedDays = input.recurrence === "OnDays"
    ? [...new Set((input.days && input.days.length > 0 ? input.days : [1, 3, 5]).filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b)
    : [];
  const medIds = input.category === "Medicine" ? (input.medIds ?? []).filter((m) => m.trim() !== "") : [];
  return {
    title: input.title.trim(),
    location: "",
    participant: "",
    notes: input.timeLabel.trim() || "9:00 am",
    startAt,
    endAt: startAt,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    allDay: false,
    seriesId: input.recurrence === "Once" ? "" : `series-${id}`,
    recurrence: input.recurrence,
    reminderEnabled: true,
    leadTime: 0,
    important: false,
    reminder: {
      planId: `plan-${id}`,
      category: input.category,
      tellFamily: input.tellFamily,
      days: normalizedDays,
      medIds,
      photoRef: "",
    },
  };
}

export function tabletReminderFromCalendar(
  entry: Calendar,
  labels?: { readonly doneAtLabel?: string; readonly snoozedUntilLabel?: string },
): TabletReminder {
  const details = entry.committed;
  const recurrence: ReminderRecurrence = details.recurrence === "Daily" || details.recurrence === "OnDays" ? details.recurrence : "Once";
  return {
    id: entry.identity.occurrenceId,
    planId: details.reminder.planId,
    title: details.title,
    category: details.reminder.category,
    timeLabel: details.notes || formatMinutesLabel(Math.floor((details.startAt / 60_000) % 1440)),
    recurrence,
    days: details.reminder.days,
    medIds: details.reminder.medIds,
    tellFamily: details.reminder.tellFamily,
    outcome: entry.outcome.state,
    snoozes: entry.outcome.snoozes,
    snoozedUntilLabel: labels?.snoozedUntilLabel ?? "",
    doneAtLabel: labels?.doneAtLabel ?? "",
    markedByCaregiver: entry.outcome.who === "Caregiver",
  };
}

export const defaultReminderSeeds: readonly ReminderSeed[] = [
  {
    id: "rem-morning-pills",
    input: {
      title: "Morning pills",
      category: "Medicine",
      timeLabel: "8:00 am",
      recurrence: "Daily",
      medIds: ["lisinopril-10mg"],
      tellFamily: true,
    },
    startAt: 8 * 3_600_000,
    dueNow: true,
  },
  {
    id: "rem-water",
    input: {
      title: "Glass of water",
      category: "Water",
      timeLabel: "11:00 am",
      recurrence: "Daily",
      tellFamily: false,
    },
    startAt: 11 * 3_600_000,
    dueNow: false,
  },
  {
    id: "rem-walk",
    input: {
      title: "Short walk",
      category: "Walk",
      timeLabel: "3:00 pm",
      recurrence: "OnDays",
      days: [1, 3, 5],
      tellFamily: false,
    },
    startAt: 15 * 3_600_000,
    dueNow: false,
  },
  {
    id: "rem-evening-pills",
    input: {
      title: "Evening pills",
      category: "Medicine",
      timeLabel: "8:00 pm",
      recurrence: "Daily",
      medIds: ["atorvastatin-20mg"],
      tellFamily: true,
    },
    startAt: 20 * 3_600_000,
    dueNow: false,
  },
];

export function reminderOffersDone(reminder: TabletReminder): boolean {
  return reminder.outcome === "Reminded" || reminder.outcome === "Snoozed" || reminder.outcome === "Missed";
}

export function reminderOffersNotToday(reminder: TabletReminder): boolean {
  return reminder.outcome === "Upcoming" || reminder.outcome === "Reminded" || reminder.outcome === "Snoozed";
}

export function reminderCanSnooze(reminder: TabletReminder): boolean {
  return reminder.outcome === "Reminded" && reminder.snoozes < maxReminderSnoozes;
}

export function reminderTabletStatus(reminder: TabletReminder): string {
  switch (reminder.outcome) {
    case "Upcoming":
      return reminder.timeLabel;
    case "Reminded":
      return "Due now";
    case "Snoozed":
      return reminder.snoozedUntilLabel ? `Asks again at ${reminder.snoozedUntilLabel}` : "Asks again in 15 min";
    case "Done":
      return reminder.markedByCaregiver ? "Done · Susan marked it" : `Done ${reminder.doneAtLabel || "just now"}`;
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
