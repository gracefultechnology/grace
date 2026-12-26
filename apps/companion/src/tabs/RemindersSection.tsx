// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Label,
  SegmentedControl,
  SignalBadge,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Bell, Check, Clock, Pencil, Plus, SkipForward, Trash2, X } from "lucide-react";
import { useState } from "react";
import { maxSnoozes, mayChooseTellFamily } from "../../gen/app__calendar.ts";
import {
  REMINDER_ROLES,
  WEEKDAY_NAMES,
  familyAlertsReason,
  formatDateIso,
  formatMinuteOfDay,
  reminderForDay,
  reminderOnDay,
  reminderOutcomeWords,
  reminderScheduleWords,
  roleIn,
  type CompanionReminder,
  type ReminderRepeat,
} from "../companionTypes.ts";
import { minuteOnTablet } from "../domains/today.vibe";
import { useActionFeedback, useCalendarMeta, useSession } from "../useCompanion.ts";

const REPEAT_OPTIONS: SegmentedOption[] = [
  { value: "Daily", label: "Every day" },
  { value: "OnDays", label: "Some days" },
  { value: "Once", label: "Once" },
];

interface ReminderFormValues {
  readonly title: string;
  readonly time: string;
  readonly startDate: string;
  readonly repeats: ReminderRepeat;
  readonly days: readonly number[];
  readonly notes: string;
  readonly tellFamily: boolean;
}

function toggleWeekday(prev: readonly number[], dayIndex: number): number[] {
  return prev.includes(dayIndex)
    ? prev.filter((item) => item !== dayIndex)
    : [...prev, dayIndex].sort((a, b) => a - b);
}

export function WeekdayPicker({
  days,
  ariaLabel,
  onChange,
}: {
  readonly days: readonly number[];
  readonly ariaLabel: string;
  readonly onChange: (next: number[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={ariaLabel}>
      {WEEKDAY_NAMES.map((dayName, index) => (
        <Button
          key={dayName}
          variant={days.includes(index) ? "prominent" : "outline"}
          size="sm"
          className="min-h-11 rounded-full"
          onClick={() => onChange(toggleWeekday(days, index))}
        >
          {dayName}
        </Button>
      ))}
    </div>
  );
}

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"
export function TellFamilyChoice({ checked, onChange }: { readonly checked: boolean; readonly onChange: (next: boolean) => void }) {
  const { familyAlerts } = useCalendarMeta();
  const reason = familyAlertsReason(familyAlerts);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile bg-card px-3.5 py-2 text-detail font-semibold text-foreground">
      <Checkbox
        aria-label="Tell family if missed"
        checked={checked}
        disabled={!mayChooseTellFamily(familyAlerts, checked)}
        data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"'
        data-quint="mayChooseTellFamily"
        onCheckedChange={(next) => onChange(next === true)}
      />
      <span className="flex flex-col">
        <span>Tell family if not done</span>
        {reason ? <span className="font-normal text-muted-foreground">{reason}</span> : null}
      </span>
    </label>
  );
}

function ReminderEditorForm({
  heading,
  action,
  submitLabel,
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  readonly heading: string;
  readonly action: "createReminder" | "editReminder";
  readonly submitLabel: string;
  readonly initial: ReminderFormValues;
  readonly busy: boolean;
  readonly onSubmit: (values: ReminderFormValues) => void;
  readonly onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [time, setTime] = useState(initial.time);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [repeats, setRepeats] = useState<ReminderRepeat>(initial.repeats);
  const [days, setDays] = useState<readonly number[]>(initial.days);
  const [notes, setNotes] = useState(initial.notes);
  const [tellFamily, setTellFamily] = useState(initial.tellFamily);

  const selectedDays = repeats === "OnDays" ? days : [];
  const valid = startDate !== "" && time !== "" && title.trim() !== "" && (repeats !== "OnDays" || selectedDays.length > 0);
  const submit = {
    variant: "prominent",
    size: "md",
    loading: busy,
    disabled: busy || !valid,
    className: "min-h-12 self-start rounded-full text-control font-bold",
    onClick: () => onSubmit({
      title: title.trim(),
      time: time.trim() || "09:00",
      startDate,
      repeats,
      days: selectedDays,
      notes: notes.trim(),
      tellFamily,
    }),
  } as const;

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-control font-bold text-foreground">{heading}</span>
        <Button variant="outline" size="sm" className="min-h-10 rounded-full" onClick={onCancel}>
          <X aria-hidden size={15} />
          Cancel
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="rem-form-title">Reminder title</Label>
          <Input
            id="rem-form-title"
            placeholder="Water the plants"
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="rem-form-start">Start date</Label>
          <Input
            id="rem-form-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="rem-form-time">Time</Label>
          <Input
            id="rem-form-time"
            type="time"
            value={time}
            onChange={(event) => setTime(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="rem-form-notes">Note (optional)</Label>
        <Input
          id="rem-form-notes"
          placeholder="By the kitchen window"
          value={notes}
          onChange={(event) => setNotes(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>
      <SegmentedControl
        aria-label="Reminder repeats"
        size="sm"
        value={repeats}
        onValueChange={(next) => {
          if (next === "Daily" || next === "OnDays" || next === "Once") setRepeats(next);
        }}
        options={REPEAT_OPTIONS}
      />
      {repeats === "OnDays" ? (
        <WeekdayPicker days={days} ariaLabel="Reminder days" onChange={setDays} />
      ) : null}
      <TellFamilyChoice checked={tellFamily} onChange={setTellFamily} />
      {action === "createReminder" ? (
        <Button {...submit}
          data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
          data-quint="createReminder">{submitLabel}</Button>
      ) : (
        <Button {...submit}
          data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
          data-quint="editReminder">{submitLabel}</Button>
      )}
    </div>
  );
}

function snoozedUntilWords(snoozedUntilIso: string, tabletZone: string | undefined): string {
  const onTablet = minuteOnTablet(Date.parse(snoozedUntilIso), tabletZone);
  const onPhone = new Date(snoozedUntilIso);
  return formatMinuteOfDay(onTablet ?? onPhone.getHours() * 60 + onPhone.getMinutes());
}

function outcomeTone(outcome: CompanionReminder["outcome"]): "ok" | "warn" | "info" | "neutral" {
  switch (outcome) {
    case "Done":
      return "ok";
    case "Missed":
    case "Snoozed":
      return "warn";
    case "Skipped":
      return "neutral";
    case "Reminded":
    case "Upcoming":
      return "info";
  }
}

export function RemindersSection({ selectedDate }: { readonly selectedDate: string }) {
  const session = useSession();
  const calendarMeta = useCalendarMeta();
  const { error, busy, run } = useActionFeedback();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const canManage = roleIn(session, "calendar", REMINDER_ROLES) !== undefined;
  const [openedOn] = useState(() => formatDateIso(new Date()));
  const today = calendarMeta.reminderDay ?? openedOn;
  const allReminders = calendarMeta.reminders.map((item) => reminderForDay(item, today));

  return (
    <section
      aria-label="All reminders"
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 flex items-center gap-2 text-body font-bold text-foreground">
          <Bell aria-hidden size={18} />
          All reminders
        </h2>
        {canManage ? (
          <Button
            variant={adding ? "outline" : "prominent"}
            size="sm"
            className="min-h-11 rounded-full"
            onClick={() => {
              setEditingId(null);
              setAdding((open) => !open);
            }}
          >
            {adding ? <X aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
            {adding ? "Close" : "Add reminder"}
          </Button>
        ) : null}
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {adding && canManage ? (
        <ReminderEditorForm
          action="createReminder"
          heading="New reminder"
          submitLabel="Save reminder"
          initial={{
            title: "",
            time: "09:00",
            startDate: selectedDate,
            repeats: "Daily",
            days: [1, 3, 5],
            notes: "",
            tellFamily: false,
          }}
          busy={busy}
          onCancel={() => setAdding(false)}
          onSubmit={(values) => {
            void run((shell) =>
              shell.createReminder({
                ...values,
                graceTells: false,
              }),
            ).then((exit) => {
              if (Exit.isSuccess(exit)) setAdding(false);
            });
          }}
        />
      ) : null}

      {allReminders.length === 0 ? (
        <p className="m-0 text-detail text-muted-foreground">No reminders yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {allReminders.map((rem) => {
            const isEditing = editingId === rem.id;
            const isDone = rem.outcome === "Done";
            const isSkipped = rem.outcome === "Skipped";
            const scheduledToday = reminderOnDay(rem, today);
            const canSnooze = scheduledToday && !isDone && !isSkipped && rem.snoozes < maxSnoozes;
            return (
              <li
                key={rem.id}
                className="flex flex-col gap-2.5 rounded-row border border-border bg-panel px-4 py-3"
              >
                {isEditing && canManage ? (
                  <ReminderEditorForm
                    action="editReminder"
                    heading={`Edit ${rem.title}`}
                    submitLabel="Save changes"
                    initial={{
                      title: rem.title,
                      time: rem.time,
                      startDate: rem.startDate ?? today,
                      repeats: rem.repeats,
                      days: rem.days.length > 0 ? rem.days : [1, 3, 5],
                      notes: rem.notes,
                      tellFamily: rem.tellFamily,
                    }}
                    busy={busy}
                    onCancel={() => setEditingId(null)}
                    onSubmit={(values) => {
                      void run((shell) => shell.editReminder({ id: rem.id, ...values })).then((exit) => {
                        if (Exit.isSuccess(exit)) setEditingId(null);
                      });
                    }}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-control font-bold text-foreground">{rem.title}</span>
                        <span className="text-detail text-muted-foreground">
                          {reminderScheduleWords(rem)}
                          {rem.outcome === "Snoozed" && rem.snoozedUntilIso !== ""
                            ? ` · Until ${snoozedUntilWords(rem.snoozedUntilIso, calendarMeta.tabletZone)}`
                            : ""}
                          {rem.tellFamily ? familyAlertsReason(calendarMeta.familyAlerts) ? " · Can’t tell family right now" : " · Tells family if missed" : ""}
                        </span>
                        {rem.notes ? (
                          <span className="text-detail text-muted-foreground">{rem.notes}</span>
                        ) : null}
                      </div>
                      <SignalBadge tone={outcomeTone(rem.outcome)} size="sm">
                        {reminderOutcomeWords(rem)}
                      </SignalBadge>
                    </div>
                    {canManage ? (
                      <div className="flex flex-wrap gap-2">
                        {scheduledToday && !isDone ? (
                          <Button
                            variant="prominent"
                            size="sm"
                            disabled={busy}
                            className="min-h-11 rounded-full"
                            data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
                            data-quint="markReminderDone"
                            onClick={() => void run((shell) => shell.completeReminder(rem.id))}
                          >
                            <Check aria-hidden size={15} />
                            Done
                          </Button>
                        ) : null}
                        {scheduledToday && !isDone && !isSkipped ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            className="min-h-11 rounded-full"
                            data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
                            data-quint="skipReminder"
                            onClick={() => void run((shell) => shell.skipReminder(rem.id))}
                          >
                            <SkipForward aria-hidden size={15} />
                            Not today
                          </Button>
                        ) : null}
                        {canSnooze ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            className="min-h-11 rounded-full"
                            data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
                            data-quint="snoozeReminder"
                            onClick={() => void run((shell) => shell.snoozeReminder(rem.id))}
                          >
                            <Clock aria-hidden size={15} />
                            Snooze
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          aria-label={`Edit ${rem.title}`}
                          className="min-h-11 rounded-full"
                          onClick={() => {
                            setAdding(false);
                            setEditingId(rem.id);
                          }}
                        >
                          <Pencil aria-hidden size={15} />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          aria-label={`Delete ${rem.title}`}
                          className="min-h-11 rounded-full border-destructive/35 text-destructive"
                          data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
                          data-quint="deleteReminder"
                          onClick={() => void run((shell) => shell.deleteReminder(rem.id, "Removed from reminders"))}
                        >
                          <Trash2 aria-hidden size={15} />
                          Delete
                        </Button>
                      </div>
                    ) : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
