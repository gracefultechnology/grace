// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { AlarmClock, Bell, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { mayChooseTellFamily, showsUnread } from "../gen/app__calendar.ts";
import { useMachine as useNotices } from "../gen/app__notices.react.ts";
import { sentBy } from "./actors.auth.vibe";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import {
  familyAlertsReason,
  reminderCanSnooze,
  reminderDate,
  reminderDay,
  reminderMinutes,
  remindersOn,
  reminderOffersDone,
  reminderOffersNotToday,
  reminderRecurrenceLabel,
  reminderTabletStatus,
  reminderTooLate,
  type NewReminderInput,
  type ReminderRecurrence,
  type TabletReminder,
} from "./care/reminders.ts";
import { LaterThingsList } from "./LaterThings.tsx";
import { WindowNotice } from "./Notices.tsx";
import { useCarePlatform, useCarePlatformActions, useLeaveAfterLifetime, useMinute, useRuntime, useToday } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const recurrences: readonly { readonly value: ReminderRecurrence; readonly label: string }[] = [
  { value: "Daily", label: "Every day" },
  { value: "OnDays", label: "Some days" },
  { value: "Once", label: "Once" },
];
const weekdays: readonly { readonly day: number; readonly label: string }[] = [
  { day: 0, label: "Sun" },
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
];
const moodOptions = ["Feeling Well", "A Little Tired", "Need Check-In"] as const;

function ReminderForm({
  initial,
  helperName,
  submitLabel,
  onSubmit,
}: {
  initial?: TabletReminder;
  helperName: string;
  submitLabel: string;
  onSubmit: (input: NewReminderInput) => void;
}) {
  const today = useToday();
  const { lastNotice, familyAlerts } = useCarePlatform();
  const [startDate, setStartDate] = useState(() => initial?.startDate ?? reminderDate(today));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [timeLabel, setTimeLabel] = useState(initial?.timeLabel ?? "9:00 am");
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>(initial?.recurrence ?? "Daily");
  const [days, setDays] = useState<readonly number[]>(initial?.days.length ? initial.days : [1, 3, 5]);
  const [tellFamily, setTellFamily] = useState(initial?.tellFamily ?? false);
  const now = useMinute().getTime();
  const passed = reminderTooLate({ recurrence, startDate, timeLabel }, now) && !(recurrence === initial?.recurrence &&
    startDate === initial.startDate && reminderMinutes(timeLabel) === reminderMinutes(initial.timeLabel));

  const toggleDay = (day: number) => {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)));
  };

  return (
    <Panel className="flex max-w-[760px] flex-col gap-5">
      {lastNotice && <Alert variant="caution">{lastNotice}</Alert>}
      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-title" className="text-body-lg font-bold text-foreground">What</label>
        <Input
          id="reminder-title"
          placeholder="For example: Water the plants"
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-day" className="text-body-lg font-bold text-foreground">{recurrence === "Once" ? "Day" : "Starts"}</label>
        <Input id="reminder-day" type="date" value={startDate} onChange={(event) => setStartDate(event.currentTarget.value)} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-time" className="text-body-lg font-bold text-foreground">Time</label>
        <Input id="reminder-time" value={timeLabel} onChange={(event) => setTimeLabel(event.currentTarget.value)} />
        {reminderMinutes(timeLabel) === undefined && <PageText>Enter a time like 8:30 am or 14:30.</PageText>}
        {passed && <PageText>That time has passed. Choose a later one.</PageText>}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-notes" className="text-body-lg font-bold text-foreground">Notes</label>
        <Input id="reminder-notes" value={notes} onChange={(event) => setNotes(event.currentTarget.value)} />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-body-lg font-bold text-foreground">Repeats</span>
        <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="How often it repeats">
          {recurrences.map((option) => {
            const selected = recurrence === option.value;
            return (
              <Button
                key={option.value}
                role="radio"
                aria-checked={selected}
                variant="tinted"
                size="pill"
                className={selected ? "ring-2 ring-primary" : undefined}
                onClick={() => setRecurrence(option.value)}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </div>

      {recurrence === "OnDays" ? (
        <div className="flex flex-col gap-2">
          <span className="text-body-lg font-bold text-foreground">Which days</span>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Days of the week">
            {weekdays.map((item) => {
              const selected = days.includes(item.day);
              return (
                <Button
                  key={item.day}
                  aria-pressed={selected}
                  variant="tinted"
                  size="pill"
                  className={selected ? "ring-2 ring-primary" : undefined}
                  onClick={() => toggleDay(item.day)}
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        </div>
      ) : null}

      {helperName !== "your family" && <SettingsSwitchRow
        title={`Tell ${helperName} if it’s not done`}
        subtitle={familyAlertsReason(familyAlerts, helperName) ?? `${helperName} hears only if an hour passes with no answer.`}
        checked={tellFamily}
        disabled={!mayChooseTellFamily(familyAlerts, tellFamily)}
        switchBinding={{ "data-story": 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"', "data-quint": "mayChooseTellFamily" }}
        onCheckedChange={setTellFamily}
      />}

      <div className="flex flex-wrap gap-3 pt-2">
        <Button
          variant="prominent"
          size="pill"
          data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="validReminder"
          disabled={title.trim() === "" || reminderMinutes(timeLabel) === undefined || reminderDay(startDate) === undefined || passed || (recurrence === "OnDays" && days.length === 0)}
          onClick={() => {
            onSubmit({
              title: title.trim(),
              timeLabel: timeLabel.trim(),
              startDate,
              notes: notes.trim(),
              recurrence,
              days: recurrence === "OnDays" ? days : [],
              tellFamily,
            });
          }}
        >
          <Check size={22} aria-hidden />
          {submitLabel}
        </Button>
      </div>
    </Panel>
  );
}

function NewReminderView({
  draft,
  cover,
  helperName,
  onBack,
  onClose,
}: {
  draft?: TabletReminder;
  cover: Covered;
  helperName: string;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  const { familyAlerts } = useCarePlatform();
  const initial = draft && { ...draft, tellFamily: draft.tellFamily && mayChooseTellFamily(familyAlerts, false) };

  return (
    <AppWindow {...cover} title="New reminder" backLabel="Reminders" closeLabel="Close Reminders" onBack={onBack} onClose={onClose}>
      <ReminderForm
        initial={initial}
        helperName={helperName}
        submitLabel="Save reminder"
        onSubmit={(input) => {
          void run((care) => draft ? care.answerTabletReminder(draft.id, input) : care.addTabletReminder(input)).then((result) => { if (!result.lastNotice) onBack(); });
        }}
      />
    </AppWindow>
  );
}

// spec/app/notices.md, "Grace speaks only when the person asks, or to say the reminder on its sheet"; spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"
function ReminderSound() {
  const { state, send } = useNotices(useRuntime());
  return <><SettingsSwitchRow title="Play a chime for my reminders" checked={state?.chimeReminders ?? false}
    switchBinding={{ "data-story": 'spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"', "data-quint": "setChimeReminders" }}
    onCheckedChange={(chime) => void send({ type: "setChimeReminders", chime }, sentBy("Person"))} /><SettingsSwitchRow title="Say my reminders out loud" checked={state?.speakReminders ?? false}
    switchBinding={{ "data-story": 'spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"', "data-quint": "setSpeakReminders" }}
    onCheckedChange={(speak) => void send({ type: "setSpeakReminders", speak }, sentBy("Person"))} /></>;
}

function ReminderDetailView({
  cover,
  reminder,
  helperName,
  onBack,
  onClose,
  onDeleted,
}: {
  cover: Covered;
  reminder: TabletReminder;
  helperName: string;
  onBack: () => void;
  onClose: () => void;
  onDeleted: (deleted: TabletReminder) => void;
}) {
  const { run } = useCarePlatformActions();
  const { lastNotice, familyAlerts } = useCarePlatform();
  const today = useToday();
  const current = remindersOn([reminder], today, today).length > 0;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (editing) {
    return (
      <AppWindow {...cover} title="Edit reminder" backLabel={reminder.title} closeLabel="Close Reminders" onBack={() => setEditing(false)} onClose={onClose}>
        <ReminderForm
          initial={reminder}
          helperName={helperName}
          submitLabel="Save changes"
          onSubmit={(input) => {
            void run((care) => care.editTabletReminder(reminder.id, input)).then((result) => { if (!result.lastNotice) setEditing(false); });
          }}
        />
      </AppWindow>
    );
  }

  return (
    <AppWindow {...cover} title={reminder.title} backLabel="Reminders" closeLabel="Close Reminders" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5 pb-6">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <PageHeading level="section">Reminder</PageHeading>
            {reminder.outcome !== "Upcoming" && (
              <SignalBadge
                tone={reminder.outcome === "Done" ? "ok" : reminder.outcome === "Reminded" ? "signal" : "neutral"}
                size="sm"
              >
                {reminderTabletStatus(reminder, helperName)}
              </SignalBadge>
            )}
          </div>
          {lastNotice && <Alert variant="caution">{lastNotice}</Alert>}
          <PageText>{reminderRecurrenceLabel(reminder)}{reminder.startDate ? ` · ${reminder.startDate}` : ""}</PageText>
          {reminder.notes && <PageText>{reminder.notes}</PageText>}
          <ReminderSound />
          {reminder.tellFamily ? <PageText tone="secondary">{familyAlertsReason(familyAlerts, helperName) ?? `${helperName} hears if it’s not done`}</PageText> : null}
        </Panel>

        <div className="flex flex-wrap gap-3">
          {current && reminderOffersDone(reminder) ? (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.markReminderDone(reminder.id, "just now"))}>
              <Check size={22} aria-hidden />
              I did it
            </Button>
          ) : null}
          {current && reminderCanSnooze(reminder) ? (
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.snoozeReminderLater(reminder.id, "in 15 min"))}>
              <AlarmClock size={22} aria-hidden />
              Later
            </Button>
          ) : null}
          {current && reminderOffersNotToday(reminder) ? (
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.skipReminderToday(reminder.id))}>
              Not today
            </Button>
          ) : null}
          <Button variant="tinted" size="pill" onClick={() => setEditing(true)}>
            <Pencil size={20} aria-hidden />
            Edit
          </Button>
          <Button
            variant="tinted-warn"
            size="pill"
            className="ml-auto"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={22} aria-hidden />
            Delete
          </Button>
        </div>

        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent className="gap-4">
            <DialogTitle>Delete {reminder.title}?</DialogTitle>
            <PageText tone="secondary">
              Grace will stop reminding you about {reminder.title}.
            </PageText>
            <DialogActions>
              <Button
                variant="tinted-warn"
                size="pill"
                onClick={() => {
                  setConfirmDelete(false);
                  void run((care) => care.deleteTabletReminder(reminder.id)).then((result) => {
                    if (result.lastNotice) return;
                    onDeleted(reminder);
                    onBack();
                  });
                }}
              >
                Delete reminder
              </Button>
              <Button variant="tinted" size="pill" onClick={() => setConfirmDelete(false)}>
                Keep reminder
              </Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      </div>
    </AppWindow>
  );
}

export function Reminders({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const helperName = primaryHelperNameOf(snapshot.circle);
  const today = useToday();
  const current = remindersOn(snapshot.reminders, today, today);
  const others = snapshot.reminders.filter((r) => !current.some((item) => item.id === r.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState<false | string>(false);
  const draft = snapshot.reminderDraft;
  const [deletedReminder, setDeletedReminder] = useState<TabletReminder | null>(null);
  const leaveAfterLifetime = useLeaveAfterLifetime();

  if (adding === "new" || (draft && adding === draft.id)) {
    return (
      <NewReminderView
        draft={adding === "new" ? undefined : draft ?? undefined}
        cover={cover}
        helperName={helperName}
        onBack={() => setAdding(false)}
        onClose={onClose}
      />
    );
  }

  const selected = selectedId ? snapshot.reminders.find((r) => r.id === selectedId) : undefined;
  if (selected) {
    return (
      <ReminderDetailView
        cover={cover}
        reminder={selected}
        helperName={helperName}
        onBack={() => setSelectedId(null)}
        onClose={onClose}
        onDeleted={(rem) => {
          const told = { ...rem };
          setDeletedReminder(told);
          leaveAfterLifetime("Undo", () => setDeletedReminder((shown) => shown === told ? null : shown));
        }}
      />
    );
  }

  return (
    <>
      <AppWindow
        {...cover}
        title="Reminders"
        icon={<Bell size={26} strokeWidth={2} aria-hidden />}
        closeLabel="Close Reminders"
        onClose={onClose}
        actions={
          <Button variant="prominent" size="compact" onClick={() => setAdding("new")}>
            <Plus size={22} aria-hidden />
            Add
          </Button>
        }
      >
        <div className="flex flex-col gap-6 pb-6">
          {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}
          {showsUnread(snapshot.reminders.length + snapshot.unreadReminders, snapshot.reminders.length) && <Alert variant="caution"
            data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="showsUnread">
            {snapshot.unreadReminders === 1 ? "Grace couldn’t read one reminder, so it won’t ring." : `Grace couldn’t read ${snapshot.unreadReminders} reminders, so they won’t ring.`}
            {helperName !== "your family" && ` Ask ${helperName} to look at your reminders.`}
          </Alert>}

          {draft && <Panel className="flex flex-col gap-3"
            data-story={'spec/app/calendars.md, "Story: See today\'s reminders at a glance on Home"'} data-quint="reminderDraftRows">
            <PageHeading level="section">{draft.title}</PageHeading>
            <PageText>{reminderRecurrenceLabel(draft)} · {draft.startDate}</PageText>
            {draft.notes && <PageText>{draft.notes}</PageText>}
            {draft.tellFamily && <PageText>{familyAlertsReason(snapshot.familyAlerts, helperName) ?? `Tell ${helperName} if it’s not done`}</PageText>}
            <PageText tone="secondary">Not added yet · Grace is asking you</PageText>
            <div className="flex flex-wrap gap-3">
              <Button variant="prominent" size="pill" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="validReminder"
                onClick={() => void run((care) => care.answerTabletReminder(draft.id, draft))}>Yes, add it</Button>
              <Button variant="tinted" size="pill" onClick={() => setAdding(draft.id)}>Change the time</Button>
              <Button variant="plain" size="pill" onClick={() => void run((care) => care.answerTabletReminder(draft.id, null))}>No</Button>
            </div>
          </Panel>}

          <section aria-label="Today" className="flex flex-col gap-3">
            <PageHeading level="title">Today</PageHeading>
            {current.length === 0 ? (
              <EmptyState title={snapshot.reminders.length ? "Nothing today" : "No reminders yet"} />
            ) : (
              <div className="flex flex-col gap-2.5">
                {current.map((reminder) => (
                  <div
                    key={reminder.id}
                    className="box-border flex min-h-24 items-center gap-4 rounded-row bg-panel px-[22px] py-4 text-foreground"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(reminder.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left outline-none focus-visible:rounded-sm focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring"
                    >
                      <span className="block text-lead leading-[30px] font-bold text-chrome">{reminder.title}</span>
                      <span className="mt-0.5 block text-body leading-[26px] font-semibold text-muted-foreground">
                        {reminderRecurrenceLabel(reminder)}
                        {reminderOffersDone(reminder) && ` · ${reminderTabletStatus(reminder, helperName)}`}
                      </span>
                    </button>
                    <div className="flex flex-none items-center gap-2">
                      {reminderOffersDone(reminder) ? (
                        <Button
                          variant="tinted"
                          size="pill"
                          onClick={() => void run((care) => care.markReminderDone(reminder.id, "just now"))}
                        >
                          I did it
                        </Button>
                      ) : reminder.outcome !== "Upcoming" && (
                        <SignalBadge tone={reminder.outcome === "Done" ? "ok" : "neutral"} size="sm">
                          {reminderTabletStatus(reminder, helperName)}
                        </SignalBadge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {others.length > 0 && <section aria-label="Other reminders" className="flex flex-col gap-3">
            <PageHeading level="title">Other reminders</PageHeading>
            {others.map((r) => <button key={r.id} type="button" className="min-h-24 rounded-row bg-panel px-[22px] py-4 text-left" onClick={() => setSelectedId(r.id)}>
              <span className="block text-lead font-bold text-chrome">{r.title}</span>
              <span className="text-body text-muted-foreground">{reminderRecurrenceLabel(r)}{r.startDate ? ` · ${r.startDate}` : ""}</span>
            </button>)}
          </section>}
          <LaterThingsList />
          <ReminderSound />
          <section aria-label="Morning check-in" className="flex flex-col gap-3">
            <PageHeading level="title">Morning check-in</PageHeading>
            <Panel className="flex flex-col gap-3">
              <PageText>
                {snapshot.morningMood
                  ? `Checked in: ${snapshot.morningMood}. Thank you for sharing how your morning feels.`
                  : snapshot.wellness.checkInStatus === "CheckInSnoozed"
                    ? "Morning check-in is snoozed for later."
                    : "How are you feeling this morning?"}
              </PageText>
              <div className="flex flex-wrap gap-2.5">
                {moodOptions.map((mood) => {
                  const selectedMood = snapshot.morningMood === mood;
                  return (
                    <Button
                      key={mood}
                      aria-pressed={selectedMood}
                      variant="tinted"
                      size="pill"
                      className={selectedMood ? "ring-2 ring-primary" : undefined}
                      onClick={() => void run((care) => care.completeMorningCheckIn(mood))}
                    >
                      {mood}
                    </Button>
                  );
                })}
                <Button variant="plain" size="pill" onClick={() => void run((care) => care.snoozeMorningCheckIn())}>
                  Snooze
                </Button>
              </div>
            </Panel>
          </section>
        </div>
      </AppWindow>
      {deletedReminder ? (
        <WindowNotice
          key={deletedReminder.id}
          onUndo={() => {
            const toRestore = deletedReminder;
            setDeletedReminder(null);
            void run((care) => care.restoreTabletReminder(toRestore));
          }}
          onClose={() => setDeletedReminder(null)}
        >
          {`Deleted ${deletedReminder.title}`}
        </WindowNotice>
      ) : null}
    </>
  );
}
