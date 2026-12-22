// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/calendar.md, "The detail offers I did it only while it can be answered, and each outcome has one word"
import {
  type FamilyAlerts,
  type OutcomeState,
  type ReminderRepeatsRecurrence,
  type Calendar,
  approveSave, create, initial, noIdentity, noDetails, save, maxSnoozes, noOutcome, laterFor, missedAfter, reaskAfter, maxAsked,
  canMarkMissed, markMissed, canShowReminder, showReminder, canRemindAgain, remindAgain,
  canMarkDone, markDone, canSnooze, snooze, canSkipReminder, skipReminder,
} from "../../gen/app__calendar.ts";

import { initial as calendarView } from "../../gen/app__calendarView.ts";
import { reminderOccursOn, reminderRow, reminderGlance, tabletKey } from "../../gen/app__calendars.ts";
import { day, dayOf, instant, midnight } from "../calendarWindow.vibe";

export type ReminderRecurrence = ReminderRepeatsRecurrence;

export type TabletReminder = {
  readonly id: string;
  readonly planId: string;
  readonly startDate?: string;
  readonly outcomeDate?: string;
  readonly notes?: string;
  readonly photoRef?: string;
  readonly snoozedUntilIso?: string;
  readonly asked?: number;
  readonly quiet?: boolean;
  readonly history?: Readonly<Record<string, "Done" | "Skipped" | "Missed">>;
  readonly title: string;
  readonly timeLabel: string;
  readonly recurrence: ReminderRecurrence;
  readonly days: readonly number[];
  readonly tellFamily: boolean;
  readonly outcome: OutcomeState;
  readonly snoozes: number;
  readonly snoozedUntilLabel: string;
  readonly doneAtLabel: string;
  readonly markedByCaregiver: boolean;
};

export type NewReminderInput = {
  readonly startDate?: string;
  readonly notes?: string;
  readonly title: string;
  readonly timeLabel: string;
  readonly recurrence: ReminderRecurrence;
  readonly days?: readonly number[];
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

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"
export function familyAlertsReason(alerts: FamilyAlerts, helperName: string): string | undefined {
  switch (alerts) {
    case "AlertsOn":
      return undefined;
    case "NoPhoneForAlerts":
      return `${helperName} can’t be told yet. ${helperName}’s phone isn’t set up for Grace’s alerts.`;
    case "AlertsTurnedOff":
      return `${helperName} isn’t told. Missed reminder alerts are off on ${helperName}’s phone.`;
    case "AlertsNotOpen":
      return `${helperName} can’t be told yet. Grace can’t send these alerts yet.`;
    case "AlertsUnknown":
      return `Grace can’t check right now if ${helperName} can be told.`;
  }
}

export function reminderRecurrenceLabel(reminder: TabletReminder): string {
  if (reminder.recurrence === "Daily") return `Every day at ${reminder.timeLabel}`;
  if (reminder.recurrence === "Once") return `Once at ${reminder.timeLabel}`;
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const named = reminder.days.map((d) => weekdayNames[d] ?? "").filter(Boolean).join(", ");
  return named ? `${named} at ${reminder.timeLabel}` : `Some days at ${reminder.timeLabel}`;
}

// spec/app/calendars.md, "The selected day sums up its reminders in one row, and Grace sees them on a line of their own"
export const reminderDate = (n: number) => new Date(n * day).toISOString().slice(0, 10);
export const reminderSubject = (r: TabletReminder) => `tablet/${r.id}/${r.outcomeDate ?? ""}/${r.asked ?? 0}/${r.snoozes}`;
export function reminderDay(value: string | undefined): number | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const n = Date.parse(value) / day;
  return Number.isInteger(n) && n >= 0 && reminderDate(n) === value ? n : undefined;
}

export function reminderMinutes(value: string) {
  const match = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i.exec(value.trim());
  if (!match) return undefined;
  const h = Number(match[1]);
  const half = match[3]?.toLowerCase();
  if (half ? h < 1 || h > 12 : h > 23 || match[2] === undefined) return undefined;
  return (half ? h % 12 + (half === "pm" ? 12 : 0) : h) * 60 + Number(match[2] ?? 0);
}

const clockLabel = (at: number) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();

export const clearedAnswer = {
  outcome: "Upcoming", outcomeDate: undefined, snoozedUntilIso: undefined, snoozedUntilLabel: "",
  asked: 0, snoozes: 0, doneAtLabel: "", markedByCaregiver: false, quiet: false,
} as const;

export function reminderOn(r: TabletReminder, selected: number, today: number): TabletReminder | undefined {
  const first = reminderDay(r.startDate) ?? today;
  if (!reminderOccursOn(r.recurrence, [...r.days], first, selected, new Date(selected * day).getUTCDay())) return undefined;
  const date = reminderDate(selected);
  if ((r.outcomeDate ?? reminderDate(today)) === date) return r;
  return { ...r, ...clearedAnswer, outcome: r.history?.[date] ?? (selected < today ? "Missed" : "Upcoming") };
}

export const remindersOn = (plans: readonly TabletReminder[], selected: number, today: number) =>
  plans.map((r) => reminderOn(r, selected, today)).filter((r) => r !== undefined)
    .sort((a, b) => (reminderMinutes(a.timeLabel) ?? 0) - (reminderMinutes(b.timeLabel) ?? 0));

function occurrence(r: TabletReminder, n: number, now: number): Calendar {
  const startAt = instant(n, reminderMinutes(r.timeLabel) ?? 0);
  const entry = create(initial, {
    ...noIdentity, owner: "tablet", calendarId: "tablet", occurrenceId: r.id, kind: "Reminder",
  }, {
    ...noDetails, title: r.title, notes: r.notes ?? "", startAt, endAt: startAt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reminderEnabled: true, recurrence: r.recurrence, seriesId: r.recurrence === "Once" ? "" : r.id,
    reminder: { planId: r.planId, tellFamily: r.tellFamily, days: [...r.days], photoRef: r.photoRef ?? "" },
  }, "CalendarUser");
  const saved = save(approveSave(entry, entry.revision, "CalendarUser"), entry.revision, true, "CalendarStore");
  const snoozed = Date.parse(r.snoozedUntilIso ?? "");
  return {
    ...saved, clock: now, remindAt: r.outcome === "Snoozed" && Number.isFinite(snoozed) ? snoozed : startAt,
    reminder: r.outcome === "Reminded" ? "ReminderShown" : r.outcome === "Upcoming" || r.outcome === "Snoozed" ? "ReminderWaiting" : "ReminderDismissed",
    outcome: { ...noOutcome, state: r.outcome, snoozes: r.snoozes, asked: r.asked ?? (r.outcome === "Upcoming" ? 0 : 1),
      ...(r.outcome === "Done" || r.outcome === "Skipped" ? r.markedByCaregiver
        ? { who: "Caregiver", how: "InCompanion" } as const : { who: "ThePerson", how: "ByTap" } as const : {}) },
  };
}

export function reminderSummary(plans: readonly TabletReminder[], selected: number, today: number) {
  const entries = remindersOn(plans, selected, today).map((r) => occurrence(r, selected, midnight(today)));
  const sources = [{ key: tabletKey, view: { ...calendarView, entries } }];
  const from = midnight(selected);
  const until = midnight(selected + 1);
  const row = reminderRow(sources, from, until);
  const glance = reminderGlance(sources, from, until);
  const label = row.tag === "NoReminderRow" ? undefined : row.tag === "RemindersAllDone" ? "All done"
    : row.tag === "ReminderLate" ? `${row.title} · Not done yet` : `${row.done} of ${row.total} done · Next: ${row.next.title} at ${clockLabel(row.next.at)}`;
  return { glance, label };
}

function withAnswer(r: TabletReminder, entry: Calendar, n: number): TabletReminder {
  const { state, asked, snoozes } = entry.outcome;
  const date = reminderDate(n);
  return {
    ...r, ...clearedAnswer, outcome: state, outcomeDate: date, asked, snoozes,
    ...(state === "Snoozed" ? { snoozedUntilIso: new Date(entry.remindAt).toISOString(), snoozedUntilLabel: clockLabel(entry.remindAt) } : {}),
    ...(state === "Done" || state === "Skipped" || state === "Missed" ? { history: { ...r.history, [date]: state } } : {}),
    ...(state === "Done" ? { doneAtLabel: "just now" } : {}),
  };
}

export function answerReminder(r: TabletReminder, now: number, action: "complete" | "skip" | "snooze") {
  const n = reminderDay(r.outcomeDate) ?? dayOf(now);
  const entry = occurrence(r, n, now);
  if (action === "complete" && canMarkDone(entry, "ByTap", "CalendarUser")) return withAnswer(r, markDone(entry, "ByTap", "CalendarUser"), n);
  if (action === "skip" && canSkipReminder(entry, "ByTap", "CalendarUser")) return withAnswer(r, skipReminder(entry, "ByTap", "CalendarUser"), n);
  if (action === "snooze" && canSnooze(entry, now + laterFor, "CalendarUser")) return withAnswer(r, snooze(entry, now + laterFor, "CalendarUser"), n);
  return undefined;
}

// spec/app/calendar.md, "Grace asks at the time, and once more half an hour later"
export function reminderClock(plans: readonly TabletReminder[], now: number) {
  const today = dayOf(now);
  let next = midnight(today + 1);
  let due: string | null = null;
  let earliest = Infinity;
  const schedule = (at: number) => { if (at > now) next = Math.min(next, at); };
  const reminders = plans.map((original) => {
    let plan = original;
    const prior = reminderDay(plan.outcomeDate) ?? (plan.recurrence === "Once" ? reminderDay(plan.startDate) : undefined);
    const minute = reminderMinutes(plan.timeLabel);
    if (minute === undefined) return plan;
    let n = today;
    if (prior !== undefined && prior < today && (plan.outcome === "Snoozed" || plan.outcome === "Reminded" || plan.outcome === "Upcoming")) {
      const previous = occurrence(plan, prior, now);
      if (canMarkMissed(previous, "CalendarClock")) {
        plan = withAnswer(plan, markMissed(previous, "CalendarClock"), prior);
      } else {
        n = prior;
      }
    }
    const r = n < today ? plan : reminderOn(plan, n, today);
    if (!r) return prior !== undefined && prior < today && plan.recurrence !== "Once" ? { ...plan, ...clearedAnswer } : plan;
    let entry = occurrence(r, n, now);
    const start = entry.committed.startAt;
    if (canMarkMissed(entry, "CalendarClock")) entry = markMissed(entry, "CalendarClock");
    else if (canShowReminder(entry, "CalendarClock")) entry = showReminder(entry, "CalendarClock");
    if (entry.outcome.state === "Reminded" && canRemindAgain(entry, "CalendarClock")) entry = remindAgain(entry, "CalendarClock");
    const current = entry.outcome.state === r.outcome && entry.outcome.asked === (r.asked ?? entry.outcome.asked) ? r : withAnswer(r, entry, n);
    if (current.outcome === "Reminded" && !current.quiet && start < earliest) {
      due = current.id;
      earliest = start;
    }
    if (current.outcome === "Upcoming" || current.outcome === "Snoozed") schedule(entry.remindAt);
    if (current.outcome === "Reminded" && entry.outcome.asked < maxAsked) schedule(start + reaskAfter);
    if (current.outcome === "Reminded" || current.outcome === "Snoozed") schedule(start + missedAfter);
    return current;
  });
  return { reminders: reminders.some((r, i) => r !== plans[i]) ? reminders : plans, due, next };
}

// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
export function appointmentTimes(entries: readonly Calendar[]) {
  const times = entries.filter((entry) => entry.identity.kind !== "Reminder" &&
    canShowReminder({ ...entry, clock: entry.remindAt }, "CalendarClock")).map((entry) => entry.remindAt);
  return [...new Set(times)].sort((a, b) => a - b);
}

export function reminderAlarms(plans: readonly TabletReminder[], now: number, appointments: readonly number[]) {
  const today = dayOf(now);
  const alarms = new Map<number, { at: number; weekly: boolean }>();
  const add = (at: number, weekly: boolean) => {
    if (Number.isSafeInteger(at) && at > now && !alarms.get(at)?.weekly) alarms.set(at, { at, weekly });
  };
  for (const plan of plans) {
    const minutes = reminderMinutes(plan.timeLabel);
    if (minutes === undefined) continue;
    const first = reminderDay(plan.startDate) ?? today;
    const active = reminderDay(plan.outcomeDate);
    const start = Math.max(today, first);
    if (plan.outcome === "Snoozed" && plan.snoozedUntilIso) add(Date.parse(plan.snoozedUntilIso), false);
    if (active !== undefined && active < today && (plan.outcome === "Snoozed" || plan.outcome === "Reminded") && (plan.asked ?? 1) < maxAsked) {
      const reask = instant(active, minutes) + reaskAfter;
      if (reask > (plan.snoozedUntilIso ? Date.parse(plan.snoozedUntilIso) : now)) add(reask, false);
    }
    for (let n = start; n < start + 7; n++) {
      const occurrence = reminderOn(plan, n, today);
      if (!occurrence) continue;
      const time = instant(n, minutes);
      const weekly = plan.recurrence !== "Once";
      const repeatFromNextWeek = weekly && (time <= now || occurrence.outcome !== "Upcoming");
      if (occurrence.outcome === "Upcoming") add(time, weekly);
      if (["Upcoming", "Reminded", "Snoozed"].includes(occurrence.outcome) && (occurrence.asked ?? 0) < maxAsked) {
        const snooze = occurrence.snoozedUntilIso ? Date.parse(occurrence.snoozedUntilIso) : 0;
        if (time + reaskAfter > snooze) add(time + reaskAfter, weekly && !repeatFromNextWeek);
      }
      if (repeatFromNextWeek) {
        const following = instant(n + 7, minutes);
        add(following, true);
        add(following + reaskAfter, true);
      }
    }
  }
  const fixed = appointments.filter((at) => Number.isSafeInteger(at) && at > now).map((at) => ({ at, weekly: false, fixed: true as const }));
  return [...alarms.values(), ...fixed].sort((a, b) => a.at - b.at);
}
