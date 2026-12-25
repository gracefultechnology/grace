// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"; spec/companion/sharedCalendar.md, "A calendar an earlier version called connected is corrected once"
import {
  Alert,
  Avatar,
  Button,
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
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import {
  Bell,
  CalendarCheck2,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useId, useState } from "react";
import type { GettingThere, Recurrence } from "../../gen/app__calendar.ts";
import { companionMayStart } from "../../gen/companion__servicesHub.ts";
import {
  canCreateReminder,
  canCreateSharedEvent,
  canDeleteSharedEvent,
  canEditAppointment,
  canSetGettingThere,
  canSetGraceTells,
  dayRows,
  gettingThereFor,
  rideRefFor,
  reminderRowsForDay,
  tellsNeverConnected,
  type CalendarRole,
  type EventKind,
  type ExternalProvider,
  type GettingThereShown,
  type GraceReceipt,
  type SharedCalendar,
} from "../../gen/companion__sharedCalendar.ts";
import { canCancelRide, rideForEvent, type Ride, type Rides } from "../../gen/concierge__ridePlanning.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import {
  EDITOR_ROLES,
  REMINDER_ROLES,
  WEEKDAY_NAMES,
  areaConnected,
  formatDateIso,
  isDateAndTime,
  reminderOnDay,
  formatMinuteOfDay,
  formatShortMinute,
  roleIn,
  storedAppointment,
  type MovedRide,
} from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import {
  useActionFeedback,
  useCalendarMeta,
  useCalendarSelector,
  useCareCircleSelector,
  useRidesSelector,
  useSeniorLabel,
  useSession,
  useUiMetaState,
} from "../useCompanion.ts";
import { RemindersSection, TellFamilyChoice, WeekdayPicker } from "./RemindersSection.tsx";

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

const REMINDER_REPEAT_OPTIONS: SegmentedOption[] = [
  { value: "Daily", label: "Every day" },
  { value: "OnDays", label: "Some days" },
  { value: "Once", label: "Once" },
];

const CALENDAR_VIEW_OPTIONS: SegmentedOption[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

const DELETE_REASON_PRESETS = [
  "Rescheduled with clinic",
  "No longer needed",
  "Added by mistake",
  "Other",
] as const;

const selectCalendarMain = (calendar: SharedCalendar) => calendar;
const selectRides = (rides: Rides) => rides;
const selectCircle = (circle: CareCircle) => circle;

function parseTimeInput(raw: string): number | undefined {
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return undefined;
  return hours * 60 + minutes;
}

function receiptLabel(receipt: GraceReceipt, receiptAtMin: number, seniorLabel: string): string {
  const timeSuffix = receiptAtMin > 0 ? ` · ${formatMinuteOfDay(receiptAtMin)}` : "";
  switch (receipt) {
    case "SheSawIt":
      return `${seniorLabel} saw it${timeSuffix}`;
    case "GraceWillTell":
      return `Grace will tell ${seniorLabel}`;
    case "SheTookItOff":
      return `${seniorLabel} took it off${timeSuffix}`;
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
    case "CareHelper":
      return "Care helper";
    case "FamilyMember":
      return "Family member";
    case "CalendarProvider":
      return "Connected calendar";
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
          : role === "CareHelper"
            ? "helper1"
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
    case "edited":
      return `${who} edited the entry`;
    case "reminder_done":
      return `${who} marked the reminder done`;
    case "reminder_skipped":
      return `${who} skipped the reminder`;
    case "reminder_snoozed":
      return `${who} snoozed the reminder`;
    default:
      return `${who} updated the event`;
  }
}

function pickupLabel(ride: Ride | undefined, date: string, time: string, today: string): string {
  const arriveAt = Date.parse(`${date}T${time}:00Z`);
  if (ride?.whenMode !== "ArriveBy" || !Number.isFinite(arriveAt)) return "Ride booked";
  const pickup = new Date(arriveAt - (ride.whenMin - ride.pickupMin) * 60_000);
  const at = `Ride at ${formatShortMinute(pickup.getUTCHours() * 60 + pickup.getUTCMinutes())}`;
  return pickup.toISOString().slice(0, 10) === today
    ? at
    : `${at}, ${pickup.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
}

const rideLinkedTo = (rides: Rides, shown: ShownAppointment) =>
  rideForEvent(rides, rideRefFor(rides, shown.eventId ?? "", shown.calendar.title));

function gettingThereLabel(shown: GettingThereShown, pickup: string): string {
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
      return pickup;
  }
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + delta);
  return next;
}

function startOfWeekMonday(date: Date): Date {
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}

function GettingThereRow({
  appointment,
  today,
  rides,
  author,
}: {
  readonly appointment: ShownAppointment;
  readonly today: string;
  readonly rides: Rides;
  readonly author: CalendarRole | undefined;
}) {
  const { error, busy, run } = useActionFeedback();
  const { calendar, eventId, movedRide } = appointment;
  if (calendar.phase !== "ActiveEvent" || calendar.kind === "Reminder") return null;

  const shown = gettingThereFor(calendar.gettingThere, rides, rideRefFor(rides, eventId ?? "", calendar.title));
  const rideId = rideLinkedTo(rides, appointment);
  const linkedRide = rideId ? rides.rides.find((item) => item.id === rideId) : undefined;
  const canBook = author !== undefined && companionMayStart("ARide", shown);
  const rideEditor = author === "PrimaryCaregiver" || author === "CaregiverEditor" ? author : undefined;
  const { date, time } = movedRide?.rideId === rideId ? movedRide : appointment;
  const badgeLabel = gettingThereLabel(shown, pickupLabel(linkedRide, date, time, today));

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
              disabled={busy || !canSetGettingThere(calendar, way, false, author)}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.setGettingThere(way, eventId))}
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
            loading={busy}
            disabled={busy}
            className="min-h-11 rounded-full font-bold"
            data-story='spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"'
            data-quint="gettingThereFor"
            onClick={() =>
              void run((shell) =>
                shell.bookAppointmentRide({
                  eventId,
                  destination: calendar.place || calendar.title,
                  travelMin: 20,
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
            disabled={busy}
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
  reminderOnly,
  seniorLabel,
  defaultDate,
  onSaved,
}: {
  readonly calendar: SharedCalendar;
  readonly author: CalendarRole;
  readonly reminderOnly: boolean;
  readonly seniorLabel: string;
  readonly defaultDate: string;
  readonly onSaved: () => void;
}) {
  const { error, busy, run } = useActionFeedback();
  const [eventKind, setEventKind] = useState<EventKind>(reminderOnly ? "Reminder" : "Appointment");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [place, setPlace] = useState("");
  const [eventDate, setEventDate] = useState(defaultDate);
  const [eventTime, setEventTime] = useState("10:00");
  const [way, setWay] = useState<GettingThere>("NotChosen");
  const [repeats, setRepeats] = useState<Recurrence>("Daily");
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [tellFamily, setTellFamily] = useState(false);
  const [graceTellsChosen, setGraceTellsChosen] = useState(true);

  const selectedDays = repeats === "OnDays" ? days : [];
  const parsedWhenMin = parseTimeInput(eventTime);
  const effectiveKind: EventKind = reminderOnly ? "Reminder" : eventKind;
  const graceTells = effectiveKind !== "Reminder" && graceTellsChosen;
  const canCreate =
    isDateAndTime(eventDate, eventTime) &&
    (calendar.phase !== "NoEvent"
      ? title.trim() !== "" && (effectiveKind !== "Reminder" || repeats !== "OnDays" || selectedDays.length > 0)
      : effectiveKind === "Reminder"
        ? canCreateReminder(calendar, title.trim(), notes.trim(), "", repeats, selectedDays, tellFamily, graceTells, author)
        : canCreateSharedEvent(calendar, effectiveKind, title.trim(), place.trim(), way, graceTells, author));

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <span className="text-control font-bold text-foreground">New Shared Event</span>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!reminderOnly ? (
        <SegmentedControl
          aria-label="Event kind"
          size="sm"
          value={effectiveKind}
          onValueChange={(next) => {
            if (next === "Appointment" || next === "FamilyVisit" || next === "Reminder" || next === "OtherEvent") {
              setEventKind(next);
            }
          }}
          options={EVENT_KIND_OPTIONS}
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cal-event-title">Event title</Label>
        <Input
          id="cal-event-title"
          placeholder={effectiveKind === "Reminder" ? "Water the plants" : "Appointment or visit"}
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cal-event-date">Date</Label>
          <Input
            id="cal-event-date"
            type="date"
            value={eventDate}
            onChange={(event) => setEventDate(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cal-event-time">Time</Label>
          <Input
            id="cal-event-time"
            type="time"
            value={eventTime}
            onChange={(event) => setEventTime(event.currentTarget.value)}
            className="h-12 text-detail"
          />
        </div>
      </div>

      {effectiveKind === "Reminder" ? (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cal-reminder-notes">Note (optional)</Label>
            <Input
              id="cal-reminder-notes"
              placeholder="Any helpful details"
              value={notes}
              onChange={(event) => setNotes(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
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
            <WeekdayPicker days={days} ariaLabel="Days of week" onChange={setDays} />
          ) : null}
          <TellFamilyChoice checked={tellFamily} onChange={setTellFamily} />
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
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile bg-card px-3.5 py-2 text-control font-bold text-foreground">
            <Checkbox
              aria-label={`Grace tells ${seniorLabel}`}
              checked={graceTells}
              onCheckedChange={(checked) => setGraceTellsChosen(checked === true)}
            />
            <span>Grace tells {seniorLabel}</span>
          </label>
        </>
      )}

      <Button
        variant="prominent"
        size="md"
        loading={busy}
        disabled={busy || !canCreate}
        data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
        data-quint="createSharedEvent"
        className="min-h-12 rounded-full text-control font-bold"
        onClick={() => {
          void run((shell) =>
            shell.createCalendarEvent({
              kind: effectiveKind,
              title,
              place,
              graceTells,
              whenMin: parsedWhenMin,
              way,
              notes,
              repeats,
              days: selectedDays,
              tellFamily,
              date: eventDate,
              time: eventTime,
            }),
          ).then((exit) => {
            if (Exit.isSuccess(exit)) {
              setTitle("");
              setNotes("");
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

function CalendarRangeHeader({
  viewMode,
  onViewModeChange,
  anchorDate,
  onAnchorChange,
  selectedIso,
  onSelectIso,
}: {
  readonly viewMode: "week" | "month";
  readonly onViewModeChange: (next: "week" | "month") => void;
  readonly anchorDate: Date;
  readonly onAnchorChange: (next: Date) => void;
  readonly selectedIso: string;
  readonly onSelectIso: (iso: string) => void;
}) {
  const weekStart = startOfWeekMonday(anchorDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const monthTitle = anchorDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const daysInMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0).getDate();
  const monthDays = Array.from(
    { length: daysInMonth },
    (_, idx) => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), idx + 1),
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            aria-label={viewMode === "month" ? "Previous month" : "Previous week"}
            className="min-h-11 min-w-11 rounded-full"
            onClick={() =>
              onAnchorChange(
                viewMode === "month"
                  ? new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1)
                  : addDays(anchorDate, -7),
              )
            }
          >
            <ChevronLeft aria-hidden size={16} />
          </Button>
          <span className="px-2 text-control font-bold text-foreground">{monthTitle}</span>
          <Button
            variant="outline"
            size="sm"
            aria-label={viewMode === "month" ? "Next month" : "Next week"}
            className="min-h-11 min-w-11 rounded-full"
            onClick={() =>
              onAnchorChange(
                viewMode === "month"
                  ? new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)
                  : addDays(anchorDate, 7),
              )
            }
          >
            <ChevronRight aria-hidden size={16} />
          </Button>
        </div>
        <SegmentedControl
          aria-label="Calendar range"
          size="sm"
          value={viewMode}
          onValueChange={(next) => {
            if (next === "week" || next === "month") onViewModeChange(next);
          }}
          options={CALENDAR_VIEW_OPTIONS}
        />
      </div>

      <div
        role="group"
        aria-label={viewMode === "month" ? "Month days" : "Week days"}
        className="grid grid-cols-7 gap-1"
      >
        {(viewMode === "month" ? monthDays : weekDays).map((day) => {
          const iso = formatDateIso(day);
          const selected = iso === selectedIso;
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectIso(iso)}
              className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-tile border text-detail font-semibold ${
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-panel text-foreground"
              }`}
            >
              {viewMode === "week" ? (
                <span className="text-mark">{WEEKDAY_NAMES[day.getDay()]}</span>
              ) : null}
              <span>{day.getDate()}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function CalendarDeleteConfirmDialog({
  open,
  onOpenChange,
  linkedRideId,
  needsDeleteReason,
  selectedPreset,
  onSelectPreset,
  customReason,
  onCustomReasonChange,
  canConfirmDelete,
  busy,
  onConfirm,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly linkedRideId: string;
  readonly needsDeleteReason: boolean;
  readonly selectedPreset: string;
  readonly onSelectPreset: (preset: string) => void;
  readonly customReason: string;
  readonly onCustomReasonChange: (value: string) => void;
  readonly canConfirmDelete: boolean;
  readonly busy: boolean;
  readonly onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Close delete dialog">
        <DialogTitle>Remove Shared Event</DialogTitle>
        {linkedRideId !== "" ? (
          <Alert variant="caution">
            A ride is linked to this event. Cancel the linked ride too so a driver isn&rsquo;t dispatched.
          </Alert>
        ) : null}
        {needsDeleteReason ? (
          <>
            <p className="m-0 text-detail text-muted-foreground">
              Choose a reason so family knows why this changed.
            </p>
            <div role="radiogroup" aria-label="Reason for removal" className="flex flex-col gap-2">
              {DELETE_REASON_PRESETS.map((preset) => (
                <label
                  key={preset}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile border border-border bg-panel px-3.5 py-2 text-detail font-semibold text-foreground"
                >
                  <Input
                    type="radio"
                    name="cal-delete-reason"
                    value={preset}
                    checked={selectedPreset === preset}
                    onChange={() => onSelectPreset(preset)}
                    className="h-5 w-5 shrink-0 p-0"
                  />
                  <span>{preset}</span>
                </label>
              ))}
            </div>
            {selectedPreset === "Other" ? (
              <div className="mt-2 flex flex-col gap-1.5">
                <Label htmlFor="cal-delete-reason-other">Other reason</Label>
                <Input
                  id="cal-delete-reason-other"
                  placeholder="Clinic moved visit to Friday"
                  value={customReason}
                  onChange={(event) => onCustomReasonChange(event.currentTarget.value)}
                  className="h-12 text-detail"
                />
              </div>
            ) : null}
          </>
        ) : null}
        <DialogActions>
          <Button
            variant="destructive"
            size="md"
            loading={busy}
            disabled={busy || (needsDeleteReason && !canConfirmDelete)}
            className="min-h-12 rounded-full text-control font-bold"
            onClick={onConfirm}
          >
            Confirm Delete
          </Button>
          <Button
            variant="outline"
            size="md"
            className="min-h-12 rounded-full"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

interface AppointmentEdit {
  readonly expectedRevision?: number;
  readonly title: string;
  readonly place: string;
  readonly way: GettingThere;
  readonly date: string;
  readonly time: string;
  readonly whenMin?: number;
}

interface ShownAppointment {
  readonly eventId: string | undefined;
  readonly extra: boolean;
  readonly calendar: SharedCalendar;
  readonly date: string;
  readonly time: string;
  readonly movedRide: MovedRide | undefined;
}

function AppointmentCard({
  shown,
  today,
  calendarRevision,
  rides,
  author,
  addedBy,
  seniorLabel,
  eventWhenMin,
  busy,
  onToggleGraceTells,
  onEditAppointment,
  onDeleteClick,
}: {
  readonly shown: ShownAppointment;
  readonly today: string;
  readonly calendarRevision: number | undefined;
  readonly rides: Rides;
  readonly author: CalendarRole | undefined;
  readonly addedBy: { readonly name: string; readonly photo?: string };
  readonly seniorLabel: string;
  readonly eventWhenMin: number | undefined;
  readonly busy: boolean;
  readonly onToggleGraceTells: (checked: boolean) => void;
  readonly onEditAppointment: (input: AppointmentEdit) => Promise<boolean>;
  readonly onDeleteClick: () => void;
}) {
  const { calendar, date, time } = shown;
  const fieldId = useId();
  const [editing, setEditing] = useState(false);
  const [editRevision, setEditRevision] = useState<number>();
  const [editTitle, setEditTitle] = useState(calendar.title);
  const [editPlace, setEditPlace] = useState(calendar.place);
  const [editDate, setEditDate] = useState(date);
  const [editTime, setEditTime] = useState(time);
  const [editWay, setEditWay] = useState<GettingThere>(calendar.gettingThere);

  const canEdit =
    author !== undefined &&
    calendar.kind !== "Reminder" &&
    isDateAndTime(editDate, editTime) &&
    canEditAppointment(calendar, editTitle.trim() || calendar.title, editPlace.trim(), editWay, author);

  const canToggleGraceTells =
    author !== undefined && calendar.kind !== "Reminder" && canSetGraceTells(calendar, !calendar.graceTells, author);

  const startEditing = () => {
    setEditRevision(calendarRevision);
    setEditTitle(calendar.title);
    setEditPlace(calendar.place);
    setEditDate(date);
    setEditTime(time);
    setEditWay(calendar.gettingThere);
    setEditing(true);
  };

  return (
    <div
      role="group"
      aria-label={calendar.title}
      className="flex flex-col gap-2.5 rounded-row border border-border bg-panel px-4 py-3"
    >
      {editing ? (
        <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-3.5">
          <span className="text-control font-bold text-foreground">Edit Appointment</span>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${fieldId}-title`}>Appointment title</Label>
            <Input
              id={`${fieldId}-title`}
              value={editTitle}
              onChange={(event) => setEditTitle(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${fieldId}-place`}>Location</Label>
            <Input
              id={`${fieldId}-place`}
              value={editPlace}
              onChange={(event) => setEditPlace(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${fieldId}-date`}>Date</Label>
              <Input
                id={`${fieldId}-date`}
                type="date"
                value={editDate}
                onChange={(event) => setEditDate(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${fieldId}-time`}>Time</Label>
              <Input
                id={`${fieldId}-time`}
                type="time"
                value={editTime}
                onChange={(event) => setEditTime(event.currentTarget.value)}
                className="h-12 text-detail"
              />
            </div>
          </div>
          <SegmentedControl
            aria-label="Edit getting there"
            size="sm"
            value={editWay}
            onValueChange={(next) => {
              if (next === "NotChosen" || next === "FamilyDrives" || next === "CarService" || next === "OnMyOwn") {
                setEditWay(next);
              }
            }}
            options={GETTING_THERE_OPTIONS}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="prominent"
              size="sm"
              loading={busy}
              disabled={busy || editTitle.trim() === "" || !canEdit}
              className="min-h-11 rounded-full font-bold"
              onClick={() => {
                void onEditAppointment({
                  expectedRevision: editRevision,
                  title: editTitle.trim(),
                  place: editPlace.trim(),
                  way: editWay,
                  date: editDate,
                  time: editTime,
                  whenMin: parseTimeInput(editTime),
                }).then((ok) => {
                  if (ok) setEditing(false);
                });
              }}
            >
              Save appointment
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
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
              {date || time ? (
                <span className="text-detail text-muted-foreground tabular-nums">
                  {[date, time].filter(Boolean).join(" · ")}
                </span>
              ) : eventWhenMin !== undefined ? (
                <span className="text-detail text-muted-foreground">
                  {formatMinuteOfDay(eventWhenMin)}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2 text-detail text-muted-foreground">
              <Avatar name={addedBy.name} src={addedBy.photo} size={28} />
              <span>Added by {addedBy.name}</span>
            </div>
          </div>

          {calendar.place ? (
            <span className="flex items-center gap-1.5 text-detail text-muted-foreground">
              <MapPin aria-hidden size={14} /> {calendar.place}
            </span>
          ) : null}
        </>
      )}

      <GettingThereRow appointment={shown} today={today} rides={rides} author={author} />

      {canToggleGraceTells ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-detail font-semibold text-foreground">
          <Checkbox
            aria-label={`Grace tells ${seniorLabel}`}
            checked={calendar.graceTells}
            onCheckedChange={(checked) => onToggleGraceTells(checked === true)}
          />
          <span>Grace tells {seniorLabel}</span>
        </label>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
          {receiptLabel(calendar.graceReceipt, calendar.receiptAtMin, seniorLabel)}
        </SignalBadge>
        {author !== undefined ? (
          <div className="flex flex-wrap items-center gap-2">
            {calendar.kind !== "Reminder" && !editing ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                className="min-h-11 rounded-full"
                data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
                data-quint="editAppointment"
                onClick={startEditing}
              >
                <Pencil aria-hidden size={15} />
                Edit Appointment
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              className="min-h-11 rounded-full border-destructive/35 text-destructive"
              data-story={'spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else\'s entry"'}
              data-quint="deleteSharedEvent"
              onClick={onDeleteClick}
            >
              <Trash2 aria-hidden size={15} />
              Delete Event
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function providerName(provider: ExternalProvider): string {
  switch (provider) {
    case "GoogleCal":
      return "Google Calendar";
    case "AppleIcloud":
      return "Apple iCloud";
    case "OutlookM365":
      return "Outlook";
    case "IcsFeed":
      return "Your calendar link";
  }
}

function NeverConnectedNotice({ provider, seniorLabel, onHeard }: {
  provider: ExternalProvider;
  seniorLabel: string;
  onHeard: () => void;
}) {
  return (
    <section
      aria-label="Calendar connection"
      className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-info-soft px-4 py-3"
    >
      <span className="text-detail font-semibold text-foreground">
        {providerName(provider)} was never connected. Nothing was copied between it and{" "}
        {seniorLabel ? `${seniorLabel}’s` : "her"} calendar.
      </span>
      <Button
        variant="outline"
        size="sm"
        className="min-h-11 rounded-full"
        data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"'
        data-quint="tellsNeverConnected"
        onClick={onHeard}
      >
        OK
      </Button>
    </section>
  );
}

export function CalendarTab() {
  const session = useSession();
  const currentCalendar = useCalendarSelector(selectCalendarMain);
  const calendarMeta = useCalendarMeta();
  const remote = calendarMeta.remoteEvent;
  const calendar = remote ? {
    ...currentCalendar,
    title: remote.title,
    place: remote.place,
    gettingThere: remote.way ?? currentCalendar.gettingThere,
    graceTells: remote.graceTells,
    ...(remote.seenAtMin !== undefined ? { graceReceipt: "SheSawIt" as const, receiptAtMin: remote.seenAtMin } : {}),
  } : currentCalendar;
  const rides = useRidesSelector(selectRides);
  const circle = useCareCircleSelector(selectCircle);
  const uiMeta = useUiMetaState();
  const seniorLabel = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();

  const [viewMode, setViewMode] = useState<"week" | "month">("week");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedIso, setSelectedIso] = useState<string>(() => formatDateIso(new Date()));
  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<{ readonly shown: ShownAppointment; readonly revision: number | undefined }>();
  const [selectedPreset, setSelectedPreset] = useState<string>("");
  const [customReason, setCustomReason] = useState("");

  const author = roleIn(session, "calendar", EDITOR_ROLES);
  const composerActor = author ?? roleIn(session, "calendar", REMINDER_ROLES);
  const needsDeleteReason = deleting !== undefined && deleting.shown.calendar.author !== author;
  const linkedRideId = deleting === undefined ? "" : rideLinkedTo(rides, deleting.shown);
  const effectiveReason = selectedPreset === "Other" ? customReason.trim() : selectedPreset.trim();
  const canConfirmDelete =
    author !== undefined && deleting !== undefined && canDeleteSharedEvent(deleting.shown.calendar, effectiveReason, author);

  const deleteAppointment = (shown: ShownAppointment, reason: string, revision: number | undefined) =>
    run((shell) =>
      shown.extra && shown.eventId !== undefined
        ? shell.removeExtraCalendarEvent(shown.eventId, reason, revision)
        : shell.deleteCalendarEvent(reason, revision),
    );

  const handleDeleteClick = (shown: ShownAppointment) => {
    if (shown.calendar.author !== author || rideLinkedTo(rides, shown) !== "") {
      setSelectedPreset("");
      setCustomReason("");
      setDeleting({ shown, revision: calendarMeta.calendarRevision });
      setDeleteDialogOpen(true);
      return;
    }
    void deleteAppointment(shown, "", calendarMeta.calendarRevision);
  };

  if (!areaConnected(session, "calendar")) {
    return (
      <div data-companion-tab="calendar" className="flex flex-col gap-4">
        <h1 className="m-0 text-title-sm font-bold text-foreground">Calendar</h1>
        <NotConnected />
      </div>
    );
  }

  const reminderItems = calendarMeta.reminders.filter((item) => reminderOnDay(item, selectedIso));
  const appointmentItems = calendarMeta.extraEvents.filter((item) => !item.date || item.date === selectedIso);
  const showActive = calendar.phase === "ActiveEvent" && calendar.kind !== "Reminder" && remote !== null &&
    (!calendarMeta.activeDate || calendarMeta.activeDate === selectedIso);
  const appointments: readonly ShownAppointment[] = [
    ...(showActive
      ? [{
          eventId: calendarMeta.activeEventId, extra: false, calendar, date: calendarMeta.activeDate, time: calendarMeta.activeTime,
          movedRide: remote?.movedRide,
        }]
      : []),
    ...appointmentItems.map((item) => ({
      eventId: item.id, extra: true, calendar: storedAppointment(item), date: item.date, time: item.time, movedRide: item.movedRide,
    })),
  ];
  const hasReminderSummaryRow = reminderRowsForDay(reminderItems.length) === 1;
  const totalDayRows = dayRows(reminderItems.length, appointments.length);

  return (
    <div data-companion-tab="calendar" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}
      {calendarMeta.storedProvider !== undefined && author !== undefined &&
      tellsNeverConnected(true, calendarMeta.neverConnectedTold === true, author) ? (
        <NeverConnectedNotice
          provider={calendarMeta.storedProvider}
          seniorLabel={seniorLabel}
          onHeard={() => void run((shell) => shell.heardNeverConnected())}
        />
      ) : null}

      <section aria-label="Schedule" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="m-0 text-title-sm font-bold text-foreground">Shared Schedule</h1>
          {composerActor !== undefined ? (
            <Button
              variant={composerOpen ? "outline" : "prominent"}
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setComposerOpen((open) => !open)}
            >
              {composerOpen ? <X aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
              {composerOpen ? "Close" : "Add Event"}
            </Button>
          ) : null}
        </div>

        <CalendarRangeHeader
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          anchorDate={anchorDate}
          onAnchorChange={setAnchorDate}
          selectedIso={selectedIso}
          onSelectIso={setSelectedIso}
        />

        {composerActor !== undefined && composerOpen ? (
          <SharedEventComposer
            calendar={calendar}
            author={composerActor}
            reminderOnly={author === undefined}
            seniorLabel={seniorLabel}
            defaultDate={selectedIso}
            onSaved={() => setComposerOpen(false)}
          />
        ) : null}

        {hasReminderSummaryRow ? (
          <div className="flex items-center justify-between gap-2 rounded-row border border-border bg-surface-subtle px-4 py-3">
            <span className="flex items-center gap-2 text-control font-bold text-foreground">
              <Bell aria-hidden size={16} />
              Reminders ({reminderItems.length})
            </span>
            <span className="text-detail text-muted-foreground">
              {reminderItems.map((item) => item.title).join(", ")}
            </span>
          </div>
        ) : null}

        {appointments.length > 0 ? (
          <div className="flex flex-col gap-2.5" data-day-rows={totalDayRows}>
            {appointments.map((shown) => (
              <AppointmentCard
                key={shown.eventId ?? "active"}
                shown={shown}
                today={calendarMeta.reminderDay ?? formatDateIso(new Date())}
                calendarRevision={calendarMeta.calendarRevision}
                rides={rides}
                author={author}
                addedBy={authorProfile(circle, shown.calendar.author, seniorLabel)}
                seniorLabel={seniorLabel}
                eventWhenMin={parseTimeInput(shown.time) ?? (shown.extra ? undefined : uiMeta.calendarEventWhenMin)}
                busy={busy}
                onToggleGraceTells={(checked) => void run((shell) => shell.setGraceTells(checked, shown.eventId))}
                onEditAppointment={async (input) => {
                  const { eventId } = shown;
                  const exit = await run((shell) =>
                    shown.extra && eventId !== undefined
                      ? shell.editExtraCalendarEvent({ ...input, eventId })
                      : shell.editAppointment(input),
                  );
                  return Exit.isSuccess(exit);
                }}
                onDeleteClick={() => handleDeleteClick(shown)}
              />
            ))}
          </div>
        ) : reminderItems.length === 0 ? (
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

      <RemindersSection selectedDate={selectedIso} />

      <CalendarDeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        linkedRideId={linkedRideId}
        needsDeleteReason={needsDeleteReason}
        selectedPreset={selectedPreset}
        onSelectPreset={setSelectedPreset}
        customReason={customReason}
        onCustomReasonChange={setCustomReason}
        canConfirmDelete={canConfirmDelete}
        busy={busy}
        onConfirm={() => {
          if (deleting === undefined) return;
          void deleteAppointment(deleting.shown, needsDeleteReason ? effectiveReason : "", deleting.revision).then((exit) => {
            if (Exit.isSuccess(exit)) setDeleteDialogOpen(false);
          });
        }}
      />
    </div>
  );
}
