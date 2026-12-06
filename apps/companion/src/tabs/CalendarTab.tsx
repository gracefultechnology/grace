// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"
import {
  Alert,
  Avatar,
  Button,
  CalendarMonth,
  CalendarWeekStrip,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Label,
  Panel,
  SegmentedControl,
  SignalBadge,
  Textarea,
  type CalendarMonthDay,
  type CalendarWeekDay,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Bell, CalendarCheck2, Car, CheckCircle2, ChevronDown, ChevronUp, MapPin, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { GettingThere, Recurrence, ReminderCategory } from "../../gen/app__calendar.ts";
import { companionMayStart } from "../../gen/companion__servicesHub.ts";
import {
  canCreateReminder,
  canCreateSharedEvent,
  canDeleteSharedEvent,
  canSetGettingThere,
  canSetGraceTells,
  dayRows,
  gettingThereFor,
  reminderRowsForDay,
  type CalendarRole,
  type EventKind,
  type GettingThereShown,
  type GraceReceipt,
  type SharedCalendar,
} from "../../gen/companion__sharedCalendar.ts";
import { canCancelRide, rideForEvent, type Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  areaConnected,
  formatMinuteOfDay,
  formatShortMinute,
  roleIn,
} from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import {
  useActionFeedback,
  useCalendarSelector,
  useCareCircleSelector,
  useRidesSelector,
  useSeniorLabel,
  useSession,
  useUiMetaState,
} from "../useCompanion.ts";

const EVENT_KIND_OPTIONS: SegmentedOption[] = [
  { value: "Appointment", label: "Appointment" },
  { value: "FamilyVisit", label: "Visit" },
  { value: "Reminder", label: "Reminder" },
  { value: "OtherEvent", label: "Other" },
];

const GETTING_THERE_OPTIONS: SegmentedOption[] = [
  { value: "NotChosen", label: "Not chosen" },
  { value: "FamilyDrives", label: "I'm driving" },
  { value: "CarService", label: "Car service" },
  { value: "OnMyOwn", label: "Not needed" },
];

const REMINDER_CATEGORY_OPTIONS: SegmentedOption[] = [
  { value: "Medicine", label: "Pills" },
  { value: "Water", label: "Water" },
  { value: "Meal", label: "Meal" },
  { value: "Walk", label: "Walk" },
  { value: "Custom", label: "Other" },
];

const REMINDER_REPEAT_OPTIONS: SegmentedOption[] = [
  { value: "Daily", label: "Every day" },
  { value: "OnDays", label: "Some days" },
  { value: "Once", label: "Once" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const selectCalendarMain = (calendar: SharedCalendar) => calendar;
const selectRides = (rides: Rides) => rides;
const selectCircle = (circle: CareCircle) => circle;

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseTimeInput(raw: string): number | undefined {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return undefined;
  return hours * 60 + minutes;
}

function buildWeekDays(anchor: Date, selectedKey: string, todayKey: string, hasEventToday: boolean): CalendarWeekDay[] {
  const mondayOffset = (anchor.getDay() + 6) % 7;
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    const key = toDateKey(current);
    return {
      key,
      weekday: WEEKDAYS[index] ?? "Mon",
      day: String(current.getDate()),
      month: MONTH_NAMES[current.getMonth()],
      today: key === todayKey,
      selected: key === selectedKey,
      busy: hasEventToday && key === todayKey,
    };
  });
}

function buildMonthDays(anchor: Date, selectedKey: string, todayKey: string, eventTitle: string): CalendarMonthDay[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1 - startOffset);
  return Array.from({ length: 35 }, (_, index) => {
    const current = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
    const key = toDateKey(current);
    return {
      key,
      day: String(current.getDate()),
      month: MONTH_NAMES[current.getMonth()],
      outside: current.getMonth() !== anchor.getMonth(),
      today: key === todayKey,
      selected: key === selectedKey,
      event: key === todayKey && eventTitle !== "" ? eventTitle : undefined,
    };
  });
}

function receiptLabel(receipt: GraceReceipt, receiptAtMin: number, seniorLabel: string): string {
  const atSuffix = receiptAtMin > 0 ? ` · ${formatMinuteOfDay(receiptAtMin)}` : "";
  switch (receipt) {
    case "SheSawIt":
      return `${seniorLabel} saw it${atSuffix}`;
    case "GraceWillTell":
      return `Grace will tell ${seniorLabel}`;
    case "SheTookItOff":
      return `${seniorLabel} took it off${atSuffix}`;
    case "ReceiptNone":
      return "On calendar only";
  }
}

function roleLabel(role: CalendarRole, seniorLabel: string): string {
  switch (role) {
    case "PrimaryCaregiver":
      return "Primary caregiver";
    case "CaregiverEditor":
      return "Caregiver";
    case "FamilyMember":
      return "Family member";
    case "SeniorOwner":
      return seniorLabel;
  }
}

function authorProfile(circle: CareCircle, role: CalendarRole, seniorLabel: string): { readonly name: string; readonly photo?: string } {
  const memberId =
    role === "SeniorOwner"
      ? "senior"
      : role === "PrimaryCaregiver"
        ? "primary"
        : role === "CaregiverEditor"
          ? "editor1"
          : "family1";
  const person = personOf(circle, memberId);
  const name = person.name || roleLabel(role, seniorLabel);
  const photo = person.photo.tag === "PhotoRef" && person.photo.hash.startsWith("http") ? person.photo.hash : undefined;
  return { name, photo };
}

function historyChangeLabel(changeKind: string, actor: CalendarRole, seniorLabel: string): string {
  const who = roleLabel(actor, seniorLabel);
  switch (changeKind) {
    case "created":
      return `${who} added the event`;
    case "deleted":
      return `${who} removed the event`;
    case "senior_veto":
      return `${seniorLabel} took the event off`;
    case "she_saw_it":
      return `${seniorLabel} saw it`;
    default:
      return `${who} updated the event`;
  }
}

function gettingThereLabel(shown: GettingThereShown, pickupMin?: number): string {
  switch (shown) {
    case "SomeonesDriving":
      return "Someone's driving";
    case "NotNeeded":
      return "Not needed";
    case "NotSetUp":
      return "Not set up";
    case "BookARide":
      return "Car service";
    case "RideBooking":
      return "Booking…";
    case "RideBooked":
      return pickupMin !== undefined && pickupMin > 0 ? `Ride at ${formatShortMinute(pickupMin)}` : "Ride booked";
  }
}

function GettingThereRow({
  calendar,
  rides,
  author,
  eventWhenMin,
}: {
  readonly calendar: SharedCalendar;
  readonly rides: Rides;
  readonly author: CalendarRole | undefined;
  readonly eventWhenMin: number | undefined;
}) {
  const { error, run } = useActionFeedback();
  if (calendar.phase !== "ActiveEvent" || calendar.kind === "Reminder") return null;

  const eventRef = calendar.title;
  const shown = gettingThereFor(calendar.gettingThere, rides, eventRef);
  const rideId = rideForEvent(rides, eventRef);
  const linkedRide = rideId ? rides.rides.find((item) => item.id === rideId) : undefined;
  const canBook = author !== undefined && companionMayStart("ARide", shown);
  const rideEditor = author === "PrimaryCaregiver" || author === "CaregiverEditor" ? author : undefined;
  const targetWhenMin = eventWhenMin ?? Math.max(rides.clock + 90, 600);
  const targetReturnMin = Math.min(1439, targetWhenMin + 90);
  const badgeLabel = gettingThereLabel(shown, linkedRide ? linkedRide.pickupMin || linkedRide.whenMin : undefined);

  return (
    <div className="flex flex-col gap-2 rounded-tile bg-surface-subtle p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-detail font-bold text-foreground">
          <Car aria-hidden size={16} />
          Getting there
        </span>
        <SignalBadge tone={shown === "RideBooked" || shown === "SomeonesDriving" ? "ok" : "info"} size="sm">
          {badgeLabel}
          {linkedRide?.vendorRef ? ` · #${linkedRide.vendorRef}` : ""}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {rideId === "" && author !== undefined ? (
        <div className="flex flex-wrap gap-2">
          {(["FamilyDrives", "CarService", "OnMyOwn"] as const).map((way) => (
            <Button
              key={way}
              variant={calendar.gettingThere === way ? "prominent" : "outline"}
              size="sm"
              disabled={!canSetGettingThere(calendar, way, false, author)}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.setGettingThere(way, eventRef))}
            >
              {way === "FamilyDrives" ? "I'm driving" : way === "CarService" ? "Car service" : "Not needed"}
            </Button>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canBook ? (
          <Button
            variant="prominent"
            size="sm"
            className="min-h-11 rounded-full font-bold"
            onClick={() =>
              void run((shell) =>
                shell.bookAppointmentRide({
                  destination: calendar.place || calendar.title,
                  calendarRef: eventRef,
                  whenMin: targetWhenMin,
                  travelMin: 20,
                  returnAtMin: targetReturnMin,
                }),
              )
            }
          >
            Book a ride
          </Button>
        ) : null}
        {linkedRide && rideEditor !== undefined && canCancelRide(rides, linkedRide.id, rideEditor) ? (
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full border-destructive/35 text-destructive"
            onClick={() => void run((shell) => shell.cancelRide(linkedRide.id))}
          >
            Cancel ride
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SharedEventComposer({
  calendar,
  author,
  seniorLabel,
  onSaved,
}: {
  readonly calendar: SharedCalendar;
  readonly author: CalendarRole;
  readonly seniorLabel: string;
  readonly onSaved: () => void;
}) {
  const { error, run } = useActionFeedback();
  const [eventKind, setEventKind] = useState<EventKind>("Appointment");
  const [title, setTitle] = useState("");
  const [timeText, setTimeText] = useState("10:00");
  const [place, setPlace] = useState("");
  const [way, setWay] = useState<GettingThere>("NotChosen");
  const [category, setCategory] = useState<ReminderCategory>("Medicine");
  const [repeats, setRepeats] = useState<Recurrence>("Daily");
  const [days, setDays] = useState<number[]>([0, 2, 4]);
  const [graceTells, setGraceTells] = useState(true);

  const selectedDays = repeats === "OnDays" ? days : [];
  const parsedWhenMin = parseTimeInput(timeText);
  const canCreate =
    eventKind === "Reminder"
      ? canCreateReminder(calendar, title.trim(), category, repeats, selectedDays, graceTells, author)
      : canCreateSharedEvent(calendar, eventKind, title.trim(), place.trim(), way, graceTells, author);

  const toggleDay = (dayIndex: number) => {
    setDays((prev) =>
      prev.includes(dayIndex) ? prev.filter((item) => item !== dayIndex) : [...prev, dayIndex].sort((a, b) => a - b),
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <span className="text-control font-bold text-foreground">New Shared Event</span>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <SegmentedControl
        aria-label="Event kind"
        size="sm"
        value={eventKind}
        onValueChange={(next) => {
          if (next === "Appointment" || next === "FamilyVisit" || next === "Reminder" || next === "OtherEvent") {
            setEventKind(next);
          }
        }}
        options={EVENT_KIND_OPTIONS}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cal-event-title">Event title</Label>
        <Input
          id="cal-event-title"
          placeholder={eventKind === "Reminder" ? "Evening pills" : "Appointment or visit"}
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cal-event-time">Time</Label>
        <Input
          id="cal-event-time"
          type="time"
          value={timeText}
          onChange={(event) => setTimeText(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      {eventKind === "Reminder" ? (
        <>
          <SegmentedControl
            aria-label="Reminder kind"
            size="sm"
            value={category}
            onValueChange={(next) => {
              if (next === "Medicine" || next === "Water" || next === "Meal" || next === "Walk" || next === "Custom") {
                setCategory(next);
              }
            }}
            options={REMINDER_CATEGORY_OPTIONS}
          />
          <SegmentedControl
            aria-label="Repeats"
            size="sm"
            value={repeats}
            onValueChange={(next) => {
              if (next === "Daily" || next === "OnDays" || next === "Once") setRepeats(next);
            }}
            options={REMINDER_REPEAT_OPTIONS}
          />
          {repeats === "OnDays" ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days of week">
              {WEEKDAYS.map((dayName, index) => (
                <Button
                  key={dayName}
                  variant={days.includes(index) ? "prominent" : "outline"}
                  size="sm"
                  className="min-h-11 rounded-full"
                  onClick={() => toggleDay(index)}
                >
                  {dayName}
                </Button>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cal-event-place">Location</Label>
            <Input
              id="cal-event-place"
              placeholder="Clinic or address"
              value={place}
              onChange={(event) => setPlace(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-detail font-bold text-foreground">Getting there</span>
            <SegmentedControl
              aria-label="Getting there"
              size="sm"
              value={way}
              onValueChange={(next) => {
                if (next === "NotChosen" || next === "FamilyDrives" || next === "CarService" || next === "OnMyOwn") {
                  setWay(next);
                }
              }}
              options={GETTING_THERE_OPTIONS}
            />
          </div>
        </>
      )}

      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile bg-card px-3.5 py-2 text-control font-bold text-foreground">
        <Checkbox
          aria-label={`Grace tells ${seniorLabel}`}
          checked={graceTells}
          onCheckedChange={(checked) => setGraceTells(checked === true)}
        />
        <span>Grace tells {seniorLabel}</span>
      </label>

      <Button
        variant="prominent"
        size="md"
        disabled={!canCreate}
        className="min-h-12 rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) =>
            shell.createCalendarEvent({
              kind: eventKind,
              title,
              place,
              graceTells,
              whenMin: parsedWhenMin,
              way,
              category,
              repeats,
              days: selectedDays,
            }),
          ).then((exit) => {
            if (Exit.isSuccess(exit)) {
              setTitle("");
              onSaved();
            }
          });
        }}
      >
        <CalendarCheck2 aria-hidden size={18} />
        Save Shared Event
      </Button>
    </div>
  );
}

export function CalendarTab() {
  const session = useSession();
  const calendar = useCalendarSelector(selectCalendarMain);
  const rides = useRidesSelector(selectRides);
  const circle = useCareCircleSelector(selectCircle);
  const uiMeta = useUiMetaState();
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();

  const [today] = useState(() => new Date());
  const todayKey = toDateKey(today);
  const [selectedDayKey, setSelectedDayKey] = useState(todayKey);
  const [monthOpen, setMonthOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const author = roleIn(session, "calendar", EDITOR_ROLES);
  const needsDeleteReason = calendar.phase === "ActiveEvent" && calendar.author !== author;
  const canConfirmDelete = author !== undefined && canDeleteSharedEvent(calendar, deleteReason.trim(), author);
  const canToggleGraceTells =
    author !== undefined && canSetGraceTells(calendar, !calendar.graceTells, author);

  const handleDeleteClick = () => {
    if (needsDeleteReason) {
      setDeleteReason("");
      setDeleteDialogOpen(true);
      return;
    }
    void run((shell) => shell.deleteCalendarEvent(""));
  };

  if (!areaConnected(session, "calendar")) {
    return (
      <div data-companion-tab="calendar" className="flex flex-col gap-4">
        <NotConnected />
      </div>
    );
  }

  const activeRemindersCount = calendar.phase === "ActiveEvent" && calendar.kind === "Reminder" ? 1 : 0;
  const activeAppointmentsCount = calendar.phase === "ActiveEvent" && calendar.kind !== "Reminder" ? 1 : 0;
  const hasReminderSummaryRow = reminderRowsForDay(activeRemindersCount) === 1;
  const totalDayRows = dayRows(activeRemindersCount, activeAppointmentsCount);
  const activeAuthor = authorProfile(circle, calendar.author, seniorLabel);
  const monthHeading = `${MONTH_NAMES[today.getMonth()] ?? "Month"} ${today.getFullYear()}`;
  const weekDays = buildWeekDays(today, selectedDayKey, todayKey, calendar.phase === "ActiveEvent");
  const monthDays = buildMonthDays(
    today,
    selectedDayKey,
    todayKey,
    calendar.phase === "ActiveEvent" ? calendar.title : "",
  );

  return (
    <div data-companion-tab="calendar" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section aria-label="Schedule" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-body font-bold text-foreground">Shared Schedule</h2>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 rounded-full font-bold"
              onClick={() => setMonthOpen((open) => !open)}
            >
              {monthHeading}
              {monthOpen ? <ChevronUp aria-hidden size={15} /> : <ChevronDown aria-hidden size={15} />}
            </Button>
          </div>
          {calendar.phase === "NoEvent" && author !== undefined ? (
            <Button
              variant={composerOpen ? "outline" : "prominent"}
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setComposerOpen((open) => !open)}
            >
              <Plus aria-hidden size={16} />
              {composerOpen ? "Close" : "Add Event"}
            </Button>
          ) : null}
        </div>

        {monthOpen ? (
          <CalendarMonth weekdays={WEEKDAYS} days={monthDays} onSelect={setSelectedDayKey} />
        ) : (
          <CalendarWeekStrip days={weekDays} onSelect={setSelectedDayKey} />
        )}

        {calendar.phase === "NoEvent" && author !== undefined && composerOpen ? (
          <SharedEventComposer
            calendar={calendar}
            author={author}
            seniorLabel={seniorLabel}
            onSaved={() => setComposerOpen(false)}
          />
        ) : null}

        {calendar.phase === "ActiveEvent" ? (
          <div className="flex flex-col gap-2.5" data-day-rows={totalDayRows}>
            {hasReminderSummaryRow ? (
              <div className="flex items-center justify-between rounded-row border border-border bg-surface-subtle px-4 py-2.5">
                <span className="flex items-center gap-2 text-detail font-bold text-foreground">
                  <Bell aria-hidden size={15} />
                  Reminders ({activeRemindersCount})
                </span>
                <span className="text-detail text-muted-foreground">{calendar.title}</span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 rounded-row border border-border bg-panel px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span
                    className={
                      calendar.kind === "FamilyVisit"
                        ? "text-control font-bold text-visit"
                        : "text-control font-bold text-foreground"
                    }
                  >
                    {calendar.title}
                  </span>
                  {uiMeta.calendarEventWhenMin !== undefined ? (
                    <span className="text-detail text-muted-foreground">
                      {formatMinuteOfDay(uiMeta.calendarEventWhenMin)}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 text-detail text-muted-foreground">
                  <Avatar name={activeAuthor.name} src={activeAuthor.photo} size={28} />
                  <span>Added by {activeAuthor.name}</span>
                </div>
              </div>

              {calendar.place ? (
                <span className="flex items-center gap-1.5 text-detail text-muted-foreground">
                  <MapPin aria-hidden size={14} /> {calendar.place}
                </span>
              ) : null}

              <GettingThereRow
                calendar={calendar}
                rides={rides}
                author={author}
                eventWhenMin={uiMeta.calendarEventWhenMin}
              />

              {canToggleGraceTells ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
                  <Checkbox
                    aria-label={`Grace tells ${seniorLabel}`}
                    checked={calendar.graceTells}
                    onCheckedChange={(checked) => void run((shell) => shell.setGraceTells(checked === true))}
                  />
                  <span>Grace tells {seniorLabel}</span>
                </label>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
                  {receiptLabel(calendar.graceReceipt, calendar.receiptAtMin, seniorLabel)}
                </SignalBadge>
                {author !== undefined ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 rounded-full border-destructive/35 text-destructive"
                    onClick={handleDeleteClick}
                  >
                    <Trash2 aria-hidden size={15} />
                    Delete Event
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : calendar.phase === "NoEvent" ? (
          <Alert variant="info">No shared events yet.</Alert>
        ) : null}

        {calendar.phase === "DeletedEvent" ? (
          <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
            <span className="text-detail font-semibold text-foreground">Removed: {calendar.title}</span>
            {calendar.deleteReason ? (
              <SignalBadge tone="warn" size="sm">
                Reason: {calendar.deleteReason}
              </SignalBadge>
            ) : null}
          </Panel>
        ) : null}

        {calendar.history.length > 0 ? (
          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 self-start rounded-full"
              onClick={() => setHistoryOpen((open) => !open)}
            >
              {historyOpen ? <ChevronUp aria-hidden size={15} /> : <ChevronDown aria-hidden size={15} />}
              History ({calendar.history.length})
            </Button>
            {historyOpen ? (
              <div className="flex flex-col gap-1.5">
                {calendar.history.map((rec) => (
                  <div
                    key={rec.seqNum}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
                  >
                    <span className="font-semibold text-foreground">
                      {historyChangeLabel(rec.changeKind, rec.actor, seniorLabel)}
                    </span>
                    {rec.reason ? <span className="text-muted-foreground">{rec.reason}</span> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent closeLabel="Close delete dialog">
          <DialogTitle>Remove Shared Event</DialogTitle>
          <p className="m-0 text-detail text-muted-foreground">
            Add a short note so family knows why this changed.
          </p>
          <div className="mt-2 flex flex-col gap-2">
            <Label htmlFor="cal-delete-reason">Reason for removal</Label>
            <Textarea
              id="cal-delete-reason"
              placeholder="Rescheduled with clinic"
              value={deleteReason}
              onChange={(event) => setDeleteReason(event.currentTarget.value)}
            />
          </div>
          <DialogActions>
            <Button
              variant="destructive"
              size="md"
              disabled={!canConfirmDelete}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void run((shell) => shell.deleteCalendarEvent(deleteReason)).then((exit) => {
                  if (Exit.isSuccess(exit)) setDeleteDialogOpen(false);
                });
              }}
            >
              Confirm Delete
            </Button>
            <Button
              variant="outline"
              size="md"
              className="min-h-12 rounded-full"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}
