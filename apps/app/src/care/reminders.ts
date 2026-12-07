// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/calendar.md, "The detail offers I did it only while it can be answered, and each outcome has one word"
import {
  type Calendar,
  type EntryDetails,
  type EntryIdentity,
  type OutcomeState,
  type ReminderCategory,
  type ReminderRepeatsRecurrence,
  advanceTime,
  approveDelete,
  approveSave,
  beginEdit,
  canAdvanceTime,
  canApproveDelete,
  canApproveSave,
  canBeginEdit,
  canConfirmDelete,
  canCreate,
  canEdit,
  canMarkDone,
  canMarkMissed,
  canRequestDelete,
  canSave,
  canShowReminder,
  canSkipReminder,
  canSnooze,
  confirmDelete,
  create,
  edit,
  initial as emptyCalendar,
  laterFor,
  markDone,
  markMissed,
  maxSnoozes,
  missedAfter,
  requestDelete,
  save,
  showReminder,
  skipReminder,
  snooze,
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

export type TabletReminderRecord = {
  readonly machine: Calendar;
  readonly timeLabel: string;
  readonly snoozedUntilLabel: string;
  readonly doneAtLabel: string;
};

export type TabletReminderStore = {
  readonly records: readonly TabletReminderRecord[];
  readonly nextSeq: number;
  readonly knownIds: readonly string[];
};

const REMINDER_BASE_EPOCH_MS = 1_700_000_000_000;
const DEFAULT_REMINDER_TIME_LABEL = "9:00 am";

function parseTimeLabelMs(timeLabel: string): number {
  const match = timeLabel.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return REMINDER_BASE_EPOCH_MS + 9 * 3_600_000;
  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  const clampedHours = Math.max(0, Math.min(23, Number.isFinite(hours) ? hours : 9));
  const clampedMinutes = Math.max(0, Math.min(59, Number.isFinite(minutes) ? minutes : 0));
  return REMINDER_BASE_EPOCH_MS + (clampedHours * 60 + clampedMinutes) * 60_000;
}

function normalizeDays(recurrence: ReminderRecurrence, days: readonly number[] | undefined): readonly number[] {
  if (recurrence !== "OnDays") return [];
  const unique = [...new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return unique.length > 0 ? unique : [1, 3, 5];
}

function normalizeMedIds(category: ReminderCategory, medIds: readonly string[] | undefined): readonly string[] {
  if (category !== "Medicine") return [];
  return (medIds ?? []).map((id) => id.trim()).filter((id) => id !== "");
}

function buildReminderIdentity(id: string): EntryIdentity {
  return {
    owner: "tablet",
    calendarId: "reminders",
    occurrenceId: id,
    sourceRef: "",
    sourceAccount: 0,
    kind: "Reminder",
    billRef: "",
    billOrigin: "",
    billAccount: "",
  };
}

function buildReminderDetails(planId: string, input: NewReminderInput, fallbackTimeLabel?: string): EntryDetails {
  const timeLabel = input.timeLabel.trim() || fallbackTimeLabel || DEFAULT_REMINDER_TIME_LABEL;
  const startAt = parseTimeLabelMs(timeLabel);
  const days = normalizeDays(input.recurrence, input.days);
  const medIds = normalizeMedIds(input.category, input.medIds);
  return {
    title: input.title.trim(),
    location: "",
    participant: "",
    notes: "",
    startAt,
    endAt: startAt,
    timezone: "UTC",
    allDay: false,
    seriesId: input.recurrence === "Once" ? "" : planId,
    recurrence: input.recurrence,
    reminderEnabled: true,
    leadTime: 0,
    important: false,
    reminder: {
      planId,
      category: input.category,
      tellFamily: input.tellFamily,
      days: [...days],
      medIds: [...medIds],
      photoRef: "",
    },
  };
}

function createSavedReminderMachine(id: string, planId: string, input: NewReminderInput): Calendar | undefined {
  const identity = buildReminderIdentity(id);
  const details = buildReminderDetails(planId, input);
  if (!canCreate(emptyCalendar, identity, "CalendarUser")) return undefined;
  const drafted = create(emptyCalendar, identity, details, "CalendarUser");
  if (!canApproveSave(drafted, drafted.revision, "CalendarUser")) return undefined;
  const approved = approveSave(drafted, drafted.revision, "CalendarUser");
  if (!canSave(approved, approved.revision, true, "CalendarStore")) return undefined;
  return save(approved, approved.revision, true, "CalendarStore");
}

function driveClockAndShow(machine: Calendar): Calendar {
  let current = machine;
  const targetClock = Math.max(current.clock, current.remindAt);
  if (canAdvanceTime(current, targetClock, "CalendarClock")) {
    current = advanceTime(current, targetClock, "CalendarClock");
  }
  if (canShowReminder(current, "CalendarClock")) {
    current = showReminder(current, "CalendarClock");
  }
  return current;
}

function seedReminderRecord(seed: TabletReminder): TabletReminderRecord | undefined {
  const timeLabel = seed.timeLabel.trim() || DEFAULT_REMINDER_TIME_LABEL;
  const planId = seed.planId.trim() || `plan-${seed.id}`;
  const base = createSavedReminderMachine(seed.id, planId, {
    title: seed.title,
    category: seed.category,
    timeLabel,
    recurrence: seed.recurrence,
    days: seed.days,
    medIds: seed.medIds,
    tellFamily: seed.tellFamily,
  });
  if (base === undefined) return undefined;
  let machine = base;
  if (seed.outcome === "Reminded") {
    machine = driveClockAndShow(machine);
  } else if (seed.outcome === "Snoozed") {
    const snoozeTarget = Math.max(1, Math.min(maxSnoozes, seed.snoozes || 1));
    for (let i = 0; i < snoozeTarget; i += 1) {
      machine = driveClockAndShow(machine);
      const until = machine.clock + laterFor;
      if (canSnooze(machine, until, "CalendarUser")) {
        machine = snooze(machine, until, "CalendarUser");
      }
    }
  } else if (seed.outcome === "Done") {
    machine = driveClockAndShow(machine);
    const how = seed.markedByCaregiver ? "InCompanion" : "ByTap";
    const by = seed.markedByCaregiver ? "CalendarStore" : "CalendarUser";
    if (canMarkDone(machine, how, by)) {
      machine = markDone(machine, how, by);
    }
  } else if (seed.outcome === "Skipped") {
    const how = seed.markedByCaregiver ? "InCompanion" : "ByTap";
    const by = seed.markedByCaregiver ? "CalendarStore" : "CalendarUser";
    if (canSkipReminder(machine, how, by)) {
      machine = skipReminder(machine, how, by);
    }
  } else if (seed.outcome === "Missed") {
    const missAt = Math.max(machine.clock, machine.committed.startAt + missedAfter);
    if (canAdvanceTime(machine, missAt, "CalendarClock")) {
      machine = advanceTime(machine, missAt, "CalendarClock");
    }
    if (canMarkMissed(machine, "CalendarClock")) {
      machine = markMissed(machine, "CalendarClock");
    }
  }
  return {
    machine,
    timeLabel,
    snoozedUntilLabel: seed.snoozedUntilLabel,
    doneAtLabel: seed.doneAtLabel,
  };
}

function numericSuffix(id: string): number {
  const match = id.match(/^rem-(\d+)$/);
  return match ? Number(match[1]) : 0;
}

/** @throws {never} */
export function createTabletReminderStore(initial: readonly TabletReminder[] = []): TabletReminderStore {
  const records: TabletReminderRecord[] = [];
  const knownIds: string[] = [];
  let maxSeq = 0;
  for (const item of initial) {
    if (knownIds.includes(item.id)) continue;
    const record = seedReminderRecord(item);
    if (record === undefined) continue;
    records.push(record);
    knownIds.push(item.id);
    maxSeq = Math.max(maxSeq, numericSuffix(item.id));
  }
  return { records, nextSeq: maxSeq + 1, knownIds };
}

/** @throws {never} */
export function projectTabletReminder(record: TabletReminderRecord): TabletReminder {
  const { machine } = record;
  const rawRecurrence = machine.committed.recurrence;
  const recurrence: ReminderRecurrence =
    rawRecurrence === "Daily" || rawRecurrence === "OnDays" || rawRecurrence === "Once" ? rawRecurrence : "Daily";
  return {
    id: machine.identity.occurrenceId,
    planId: machine.committed.reminder.planId,
    title: machine.committed.title,
    category: machine.committed.reminder.category,
    timeLabel: record.timeLabel,
    recurrence,
    days: machine.committed.reminder.days,
    medIds: machine.committed.reminder.medIds,
    tellFamily: machine.committed.reminder.tellFamily,
    outcome: machine.outcome.state,
    snoozes: machine.outcome.snoozes,
    snoozedUntilLabel: record.snoozedUntilLabel,
    doneAtLabel: record.doneAtLabel,
    markedByCaregiver: machine.outcome.who === "Caregiver",
  };
}

/** @throws {never} */
export function listTabletReminders(store: TabletReminderStore): readonly TabletReminder[] {
  return store.records.filter((record) => record.machine.phase !== "Deleted").map(projectTabletReminder);
}

/** @throws {never} */
export function addReminderInStore(
  store: TabletReminderStore,
  input: NewReminderInput,
): { readonly store: TabletReminderStore; readonly added: TabletReminder } | undefined {
  const cleanTitle = input.title.trim();
  if (cleanTitle === "") return undefined;
  let seq = store.nextSeq;
  while (store.knownIds.includes(`rem-${seq}`)) {
    seq += 1;
  }
  const id = `rem-${seq}`;
  const planId = `plan-${id}`;
  const timeLabel = input.timeLabel.trim() || DEFAULT_REMINDER_TIME_LABEL;
  const machine = createSavedReminderMachine(id, planId, { ...input, title: cleanTitle, timeLabel });
  if (machine === undefined) return undefined;
  const record: TabletReminderRecord = { machine, timeLabel, snoozedUntilLabel: "", doneAtLabel: "" };
  return {
    store: {
      records: [...store.records, record],
      nextSeq: seq + 1,
      knownIds: [...store.knownIds, id],
    },
    added: projectTabletReminder(record),
  };
}

/** @throws {never} */
export function editReminderInStore(
  store: TabletReminderStore,
  id: string,
  input: NewReminderInput,
): { readonly store: TabletReminderStore; readonly edited: TabletReminder } | undefined {
  const cleanTitle = input.title.trim();
  if (cleanTitle === "") return undefined;
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return undefined;
  if (!canBeginEdit(target.machine, "CalendarUser")) return undefined;
  const editing = beginEdit(target.machine, "CalendarUser");
  const timeLabel = input.timeLabel.trim() || target.timeLabel;
  const nextDetails = buildReminderDetails(target.machine.committed.reminder.planId, {
    ...input,
    title: cleanTitle,
    timeLabel,
    days: input.recurrence === "OnDays" ? (input.days && input.days.length > 0 ? input.days : target.machine.committed.reminder.days) : [],
    medIds: input.category === "Medicine" ? (input.medIds ?? target.machine.committed.reminder.medIds) : [],
  }, target.timeLabel);
  if (!canEdit(editing, "CalendarUser")) return undefined;
  const editedDraft = edit(editing, nextDetails, "CalendarUser");
  if (!canApproveSave(editedDraft, editedDraft.revision, "CalendarUser")) return undefined;
  const approved = approveSave(editedDraft, editedDraft.revision, "CalendarUser");
  if (!canSave(approved, approved.revision, true, "CalendarStore")) return undefined;
  const saved = save(approved, approved.revision, true, "CalendarStore");
  const nextRecord: TabletReminderRecord = {
    machine: saved,
    timeLabel,
    snoozedUntilLabel: saved.outcome.state === "Snoozed" ? target.snoozedUntilLabel : "",
    doneAtLabel: saved.outcome.state === "Done" ? target.doneAtLabel : "",
  };
  return {
    store: {
      ...store,
      records: store.records.map((record) => (record === target ? nextRecord : record)),
    },
    edited: projectTabletReminder(nextRecord),
  };
}

/** @throws {never} */
export function triggerReminderDueInStore(
  store: TabletReminderStore,
  id: string,
): { readonly store: TabletReminderStore; readonly triggered: boolean } {
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return { store, triggered: false };
  if (target.machine.outcome.state === "Reminded" && target.machine.reminder === "ReminderShown") {
    return { store, triggered: true };
  }
  const shown = driveClockAndShow(target.machine);
  if (shown.outcome.state !== "Reminded") return { store, triggered: false };
  const nextRecord: TabletReminderRecord = { ...target, machine: shown, snoozedUntilLabel: "" };
  return {
    store: {
      ...store,
      records: store.records.map((record) => (record === target ? nextRecord : record)),
    },
    triggered: true,
  };
}

/** @throws {never} */
export function markReminderDoneInStore(
  store: TabletReminderStore,
  id: string,
  doneAtLabel = "just now",
): TabletReminderStore | undefined {
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return undefined;
  if (!canMarkDone(target.machine, "ByTap", "CalendarUser")) return undefined;
  const completed = markDone(target.machine, "ByTap", "CalendarUser");
  const nextRecord: TabletReminderRecord = { ...target, machine: completed, doneAtLabel, snoozedUntilLabel: "" };
  return {
    ...store,
    records: store.records.map((record) => (record === target ? nextRecord : record)),
  };
}

/** @throws {never} */
export function skipReminderInStore(
  store: TabletReminderStore,
  id: string,
): { readonly store: TabletReminderStore; readonly skipped: TabletReminder } | undefined {
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return undefined;
  if (!canSkipReminder(target.machine, "ByTap", "CalendarUser")) return undefined;
  const skippedMachine = skipReminder(target.machine, "ByTap", "CalendarUser");
  const nextRecord: TabletReminderRecord = { ...target, machine: skippedMachine, snoozedUntilLabel: "" };
  return {
    store: {
      ...store,
      records: store.records.map((record) => (record === target ? nextRecord : record)),
    },
    skipped: projectTabletReminder(nextRecord),
  };
}

/** @throws {never} */
export function snoozeReminderInStore(
  store: TabletReminderStore,
  id: string,
  untilLabel = "in 15 min",
): TabletReminderStore | undefined {
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return undefined;
  const until = target.machine.clock + laterFor;
  if (!canSnooze(target.machine, until, "CalendarUser")) return undefined;
  const snoozedMachine = snooze(target.machine, until, "CalendarUser");
  const nextRecord: TabletReminderRecord = { ...target, machine: snoozedMachine, snoozedUntilLabel: untilLabel };
  return {
    ...store,
    records: store.records.map((record) => (record === target ? nextRecord : record)),
  };
}

/** @throws {never} */
export function deleteReminderInStore(
  store: TabletReminderStore,
  id: string,
): TabletReminderStore | undefined {
  const target = store.records.find((record) => record.machine.identity.occurrenceId === id && record.machine.phase !== "Deleted");
  if (target === undefined) return undefined;
  if (!canRequestDelete(target.machine, "CalendarUser")) return undefined;
  const reviewing = requestDelete(target.machine, "CalendarUser");
  if (!canApproveDelete(reviewing, "CalendarUser")) return undefined;
  const approved = approveDelete(reviewing, "CalendarUser");
  if (!canConfirmDelete(approved, true, "CalendarStore")) return undefined;
  const deleted = confirmDelete(approved, true, "CalendarStore");
  const nextRecord: TabletReminderRecord = { ...target, machine: deleted };
  return {
    ...store,
    records: store.records.map((record) => (record === target ? nextRecord : record)),
  };
}

/** @throws {never} */
export function restoreReminderInStore(
  store: TabletReminderStore,
  reminder: TabletReminder,
): TabletReminderStore | undefined {
  const active = store.records.some(
    (record) => record.machine.identity.occurrenceId === reminder.id && record.machine.phase !== "Deleted",
  );
  if (active) return store;
  const restored = seedReminderRecord(reminder);
  if (restored === undefined) return undefined;
  const filtered = store.records.filter((record) => record.machine.identity.occurrenceId !== reminder.id);
  const knownIds = store.knownIds.includes(reminder.id) ? store.knownIds : [...store.knownIds, reminder.id];
  const nextSeq = Math.max(store.nextSeq, numericSuffix(reminder.id) + 1);
  return {
    records: [...filtered, restored],
    nextSeq,
    knownIds,
  };
}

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
