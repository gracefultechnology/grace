// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/medicationsAndRefills.md, "Story: Refill a medicine with my own tap"; spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import { Alert, AppWindow, Button, EmptyState, Input, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { AlarmClock, Bell, Check, Pill, Plus, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import type { ReminderCategory } from "../gen/app__calendar.ts";
import {
  reminderCanSnooze,
  reminderCategoryLabel,
  reminderOffersDone,
  reminderOffersNotToday,
  reminderRecurrenceLabel,
  reminderTabletStatus,
  type ReminderRecurrence,
  type TabletReminder,
} from "./care/reminders.ts";
import { useCarePlatform, useCarePlatformActions } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const categories: readonly ReminderCategory[] = ["Medicine", "Water", "Meal", "Walk", "Custom"];
const recurrences: readonly { value: ReminderRecurrence; label: string }[] = [
  { value: "Daily", label: "Every day" },
  { value: "OnDays", label: "Some days" },
  { value: "Once", label: "Once" },
];
const moodOptions = ["Feeling Well", "A Little Tired", "Need Check-In"] as const;

function NewReminderView({ cover, onBack, onClose }: { cover: Covered; onBack: () => void; onClose: () => void }) {
  const { run } = useCarePlatformActions();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReminderCategory>("Medicine");
  const [timeLabel, setTimeLabel] = useState("9:00 am");
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>("Daily");
  const [tellFamily, setTellFamily] = useState(true);

  return (
    <AppWindow {...cover} title="New reminder" backLabel="Reminders" onBack={onBack} onClose={onClose}>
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
          <div className="flex flex-wrap gap-2.5">
            {categories.map((cat) => (
              <Button
                key={cat}
                variant={category === cat ? "prominent" : "tinted"}
                size="compact"
                onClick={() => {
                  setCategory(cat);
                  setTellFamily(cat === "Medicine");
                }}
              >
                {reminderCategoryLabel(cat)}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="reminder-time" className="text-body-lg font-bold text-foreground">Time</label>
          <Input id="reminder-time" value={timeLabel} onChange={(event) => setTimeLabel(event.currentTarget.value)} />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-body-lg font-bold text-foreground">Repeats</span>
          <div className="flex flex-wrap gap-2.5">
            {recurrences.map((option) => (
              <Button
                key={option.value}
                variant={recurrence === option.value ? "prominent" : "tinted"}
                size="compact"
                onClick={() => setRecurrence(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        <SettingsSwitchRow
          title="Tell Susan if it’s not done"
          subtitle="Susan hears only if an hour passes with no answer."
          checked={tellFamily}
          onCheckedChange={setTellFamily}
        />

        <div className="flex flex-wrap gap-3 pt-2">
          <Button
            variant="prominent"
            size="pill"
            disabled={title.trim() === ""}
            onClick={() => {
              void run((care) => care.addTabletReminder({
                title: title.trim(),
                category,
                timeLabel: timeLabel.trim() || "9:00 am",
                recurrence,
                tellFamily,
              }));
              onBack();
            }}
          >
            <Check size={22} aria-hidden />
            Save reminder
          </Button>
          <Button variant="tinted" size="pill" onClick={onBack}>Cancel</Button>
        </div>
      </Panel>
    </AppWindow>
  );
}

function ReminderDetailView({
  cover,
  reminder,
  onBack,
  onClose,
}: {
  cover: Covered;
  reminder: TabletReminder;
  onBack: () => void;
  onClose: () => void;
}) {
  const { run } = useCarePlatformActions();
  return (
    <AppWindow {...cover} title={reminder.title} backLabel="Reminders" onBack={onBack} onClose={onClose}>
      <div className="flex max-w-[780px] flex-col gap-5">
        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <PageHeading level="title">{reminder.title}</PageHeading>
            <SignalBadge
              tone={reminder.outcome === "Done" ? "ok" : reminder.outcome === "Reminded" ? "signal" : "neutral"}
              size="sm"
            >
              {reminderTabletStatus(reminder)}
            </SignalBadge>
          </div>
          <PageText>{reminderRecurrenceLabel(reminder)}</PageText>
          <PageText tone="secondary">Grace says it out loud</PageText>
          {reminder.tellFamily ? <PageText tone="secondary">Susan hears if it’s not done</PageText> : null}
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
          <Button
            variant="tinted-warn"
            size="pill"
            className="ml-auto"
            onClick={() => {
              void run((care) => care.deleteTabletReminder(reminder.id));
              onBack();
            }}
          >
            <Trash2 size={22} aria-hidden />
            Delete
          </Button>
        </div>
      </div>
    </AppWindow>
  );
}

export function Reminders({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  if (adding) return <NewReminderView cover={cover} onBack={() => setAdding(false)} onClose={onClose} />;

  const selected = selectedId ? snapshot.reminders.find((r) => r.id === selectedId) : undefined;
  if (selected) return <ReminderDetailView cover={cover} reminder={selected} onBack={() => setSelectedId(null)} onClose={onClose} />;

  const medicines = snapshot.medicines.meds;
  return (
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
                <ListRow
                  key={reminder.id}
                  title={reminder.title}
                  subtitle={`${reminderCategoryLabel(reminder.category)} · ${reminderTabletStatus(reminder)}`}
                  onClick={() => setSelectedId(reminder.id)}
                  trailing={
                    <div className="flex items-center gap-2">
                      {reminderOffersDone(reminder) ? (
                        <Button
                          variant="prominent"
                          size="compact"
                          onClick={(event) => {
                            event.stopPropagation();
                            void run((care) => care.markReminderDone(reminder.id, "just now"));
                          }}
                        >
                          I did it
                        </Button>
                      ) : (
                        <SignalBadge tone={reminder.outcome === "Done" ? "ok" : "neutral"} size="sm">
                          {reminderTabletStatus(reminder)}
                        </SignalBadge>
                      )}
                    </div>
                  }
                />
              ))}
            </div>
          )}
        </section>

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
                          <Button variant="prominent" size="compact" onClick={() => void run((care) => care.completeMedicationRefill(med.medId))}>
                            It came
                          </Button>
                        ) : requested ? (
                          <SignalBadge tone="info" size="sm">Refill requested</SignalBadge>
                        ) : (
                          <>
                            {low ? <SignalBadge tone="warn" size="sm">Low supply</SignalBadge> : null}
                            <Button
                              variant={low ? "prominent" : "tinted"}
                              size="compact"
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
              {moodOptions.map((mood) => (
                <Button
                  key={mood}
                  variant={snapshot.morningMood === mood ? "prominent" : "tinted"}
                  size="compact"
                  onClick={() => void run((care) => care.completeMorningCheckIn(mood))}
                >
                  {mood}
                </Button>
              ))}
              <Button variant="plain" size="compact" onClick={() => void run((care) => care.snoozeMorningCheckIn())}>
                Snooze
              </Button>
            </div>
          </Panel>
        </section>
      </div>
    </AppWindow>
  );
}
