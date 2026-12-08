// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import type { Medicine } from "@repo/concierge";
import { Alert, AppWindow, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { AlarmClock, Bell, Check, Pencil, Pill, Plus, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import type { ReminderCategory } from "../gen/app__calendar.ts";
import { isHouseholdFeatureAvailable, primaryHelperNameOf } from "./carePlatform.vibe";
import { HouseholdUnavailableWindow } from "./NoInternet.tsx";
import {
  reminderCanSnooze,
  reminderCategoryLabel,
  reminderOffersDone,
  reminderOffersNotToday,
  reminderRecurrenceLabel,
  reminderTabletStatus,
  type NewReminderInput,
  type ReminderRecurrence,
  type TabletReminder,
} from "./care/reminders.ts";
import { WindowNotice } from "./Notices.tsx";
import { useCarePlatform, useCarePlatformActions } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const categories: readonly ReminderCategory[] = ["Medicine", "Water", "Meal", "Walk", "Custom"];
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
  medicines,
  helperName,
  submitLabel,
  onSubmit,
}: {
  initial?: TabletReminder;
  medicines: readonly Medicine[];
  helperName: string;
  submitLabel: string;
  onSubmit: (input: NewReminderInput) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<ReminderCategory>(initial?.category ?? "Medicine");
  const [timeLabel, setTimeLabel] = useState(initial?.timeLabel ?? "9:00 am");
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>(initial?.recurrence ?? "Daily");
  const [days, setDays] = useState<readonly number[]>(initial?.days.length ? initial.days : [1, 3, 5]);
  const [medIds, setMedIds] = useState<readonly string[]>(initial?.medIds ?? []);
  const [tellFamily, setTellFamily] = useState(initial?.tellFamily ?? true);

  const toggleDay = (day: number) => {
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)));
  };

  const toggleMed = (medId: string) => {
    setMedIds((prev) => (prev.includes(medId) ? prev.filter((id) => id !== medId) : [...prev, medId]));
  };

  return (
    <Panel className="flex max-w-[760px] flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-title" className="text-body-lg font-bold text-foreground">What</label>
        <Input
          id="reminder-title"
          placeholder="For example: Take evening pills"
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-body-lg font-bold text-foreground">Kind</span>
        <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Kind of reminder">
          {categories.map((cat) => {
            const selected = category === cat;
            return (
              <Button
                key={cat}
                role="radio"
                aria-checked={selected}
                variant="tinted"
                size="pill"
                className={selected ? "ring-2 ring-primary" : undefined}
                onClick={() => {
                  setCategory(cat);
                  if (!initial) setTellFamily(cat === "Medicine");
                }}
              >
                {reminderCategoryLabel(cat)}
              </Button>
            );
          })}
        </div>
      </div>

      {category === "Medicine" && medicines.length > 0 ? (
        <div className="flex flex-col gap-2">
          <span className="text-body-lg font-bold text-foreground">Which medicines</span>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Medicines for this reminder">
            {medicines.map((med) => {
              const selected = medIds.includes(med.medId);
              return (
                <Button
                  key={med.medId}
                  aria-pressed={selected}
                  variant="tinted"
                  size="pill"
                  className={selected ? "ring-2 ring-primary" : undefined}
                  onClick={() => toggleMed(med.medId)}
                >
                  {med.name}
                </Button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="reminder-time" className="text-body-lg font-bold text-foreground">Time</label>
        <Input id="reminder-time" value={timeLabel} onChange={(event) => setTimeLabel(event.currentTarget.value)} />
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

      <SettingsSwitchRow
        title={`Tell ${helperName} if it’s not done`}
        subtitle={`${helperName} hears only if an hour passes with no answer.`}
        checked={tellFamily}
        onCheckedChange={setTellFamily}
      />

      <div className="flex flex-wrap gap-3 pt-2">
        <Button
          variant="prominent"
          size="pill"
          disabled={title.trim() === "" || (recurrence === "OnDays" && days.length === 0)}
          onClick={() => {
            onSubmit({
              title: title.trim(),
              category,
              timeLabel: timeLabel.trim() || "9:00 am",
              recurrence,
              days: recurrence === "OnDays" ? days : [],
              medIds: category === "Medicine" ? medIds : [],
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
  cover,
  medicines,
  helperName,
  onBack,
  onClose,
}: {
  cover: Covered;
  medicines: readonly Medicine[];
  helperName: string;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();

  return (
    <AppWindow {...cover} title="New reminder" backLabel="Reminders" closeLabel="Close Reminders" onBack={onBack} onClose={onClose}>
      <ReminderForm
        medicines={medicines}
        helperName={helperName}
        submitLabel="Save reminder"
        onSubmit={(input) => {
          void run((care) => care.addTabletReminder(input));
          onBack();
        }}
      />
    </AppWindow>
  );
}

function ReminderDetailView({
  cover,
  reminder,
  medicines,
  helperName,
  onBack,
  onClose,
  onDeleted,
}: {
  cover: Covered;
  reminder: TabletReminder;
  medicines: readonly Medicine[];
  helperName: string;
  onBack: () => void;
  onClose: () => void;
  onDeleted: (deleted: TabletReminder) => void;
}) {
  const { run } = useCarePlatformActions();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (editing) {
    return (
      <AppWindow {...cover} title="Edit reminder" backLabel={reminder.title} closeLabel="Close Reminders" onBack={() => setEditing(false)} onClose={onClose}>
        <ReminderForm
          initial={reminder}
          medicines={medicines}
          helperName={helperName}
          submitLabel="Save changes"
          onSubmit={(input) => {
            void run((care) => care.editTabletReminder(reminder.id, input));
            setEditing(false);
          }}
        />
      </AppWindow>
    );
  }

  const linkedMedNames = reminder.medIds
    .map((id) => medicines.find((m) => m.medId === id)?.name)
    .filter((name): name is string => Boolean(name));

  return (
    <AppWindow {...cover} title={reminder.title} backLabel="Reminders" closeLabel="Close Reminders" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5 pb-6">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <PageHeading level="section">{reminderCategoryLabel(reminder.category)}</PageHeading>
            <SignalBadge
              tone={reminder.outcome === "Done" ? "ok" : reminder.outcome === "Reminded" ? "signal" : "neutral"}
              size="sm"
            >
              {reminderTabletStatus(reminder, helperName)}
            </SignalBadge>
          </div>
          <PageText>{reminderRecurrenceLabel(reminder)}</PageText>
          {linkedMedNames.length > 0 ? <PageText tone="secondary">Medicines: {linkedMedNames.join(", ")}</PageText> : null}
          <PageText tone="secondary">Grace says it out loud</PageText>
          {reminder.tellFamily ? <PageText tone="secondary">{helperName} hears if it’s not done</PageText> : null}
        </Panel>

        <div className="flex flex-wrap gap-3">
          {reminderOffersDone(reminder) ? (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.markReminderDone(reminder.id, "just now"))}>
              <Check size={22} aria-hidden />
              I did it
            </Button>
          ) : null}
          {reminderCanSnooze(reminder) ? (
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.snoozeReminderLater(reminder.id, "in 15 min"))}>
              <AlarmClock size={22} aria-hidden />
              Later
            </Button>
          ) : null}
          {reminderOffersNotToday(reminder) ? (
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
                  void run((care) => care.deleteTabletReminder(reminder.id));
                  onDeleted(reminder);
                  onBack();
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deletedReminder, setDeletedReminder] = useState<TabletReminder | null>(null);

  if (!isHouseholdFeatureAvailable(snapshot, "HouseholdReminders")) {
    return (
      <HouseholdUnavailableWindow
        {...cover}
        snapshot={snapshot}
        title="Reminders"
        featureLabel="Reminders"
        icon={<Bell size={26} strokeWidth={2} aria-hidden />}
        onClose={onClose}
      />
    );
  }

  const medsAvailable = isHouseholdFeatureAvailable(snapshot, "HouseholdMedications");
  const medicines = medsAvailable ? snapshot.medicines.meds : [];

  if (adding) {
    return (
      <NewReminderView
        cover={cover}
        medicines={medicines}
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
        medicines={medicines}
        helperName={helperName}
        onBack={() => setSelectedId(null)}
        onClose={onClose}
        onDeleted={(rem) => setDeletedReminder(rem)}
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
          <Button variant="prominent" size="compact" onClick={() => setAdding(true)}>
            <Plus size={22} aria-hidden />
            Add
          </Button>
        }
      >
        <div className="flex flex-col gap-6 pb-6">
          {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

          <section aria-label="Today" className="flex flex-col gap-3">
            <PageHeading level="title">Today</PageHeading>
            {snapshot.reminders.length === 0 ? (
              <EmptyState title="No reminders yet" />
            ) : (
              <div className="flex flex-col gap-2.5">
                {snapshot.reminders.map((reminder) => (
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
                      <span className="mt-0.5 block text-body leading-[26px] font-medium text-muted-foreground">
                        {reminderCategoryLabel(reminder.category)} · {reminderTabletStatus(reminder, helperName)}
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
                      ) : (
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

          {medsAvailable ? (
            <section aria-label="Medicines" className="flex flex-col gap-3">
              <PageHeading level="title">Medicines</PageHeading>
              {medicines.length === 0 ? (
                <EmptyState title="No medicines listed" />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {medicines.map((med) => {
                    const low = med.daysSupplyRemaining <= 7;
                    const ready = med.refillStatus === "RefillReady";
                    const requested = med.refillStatus === "RefillRequested" || med.refillStatus === "RefillHumanEscalated";
                    return (
                      <ListRow
                        key={med.medId}
                        leading={<Pill size={24} strokeWidth={2} className="text-primary" aria-hidden />}
                        title={med.name}
                        subtitle={`${med.daysSupplyRemaining} days left · ${med.refillsRemaining} refills remaining`}
                        trailing={
                          <div className="flex items-center gap-2">
                            {ready ? (
                              <Button variant="tinted" size="pill" onClick={() => void run((care) => care.completeMedicationRefill(med.medId))}>
                                It came
                              </Button>
                            ) : requested ? (
                              <SignalBadge tone="info" size="sm">Refill requested</SignalBadge>
                            ) : (
                              <>
                                {low ? <SignalBadge tone="warn" size="sm">Low supply</SignalBadge> : null}
                                <Button
                                  variant="tinted"
                                  size="pill"
                                  onClick={() => void run((care) => care.requestMedicationRefill(
                                    med.medId,
                                    snapshot.medicines.pharmacyDelivers && !med.isControlledSubstance ? "Delivery" : "Pickup",
                                  ))}
                                >
                                  Refill
                                </Button>
                              </>
                            )}
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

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
