// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: See how Margaret gets to an appointment"; spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"; spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"
import {
  Alert,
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
  Textarea,
  withKeys,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { CalendarCheck2, Car, CheckCircle2, ChevronDown, ChevronUp, Cloud, MapPin, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { GettingThere, Recurrence, ReminderCategory } from "../../gen/app__calendar.ts";
import { companionMayStart } from "../../gen/companion__servicesHub.ts";
import {
  canConnectExternalSync,
  canCreateReminder,
  canCreateSharedEvent,
  canDeleteSharedEvent,
  canSetGettingThere,
  gettingThereFor,
  type CalendarRole,
  type EventKind,
  type ExternalProvider,
  type GettingThereShown,
  type GraceReceipt,
  type SharedCalendar,
} from "../../gen/companion__sharedCalendar.ts";
import { canCancelRide, rideForEvent, type Rides } from "../../gen/concierge__ridePlanning.ts";
import { EDITOR_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import {
  shallowEqual,
  useActionFeedback,
  useCalendarSelector,
  useRidesSelector,
  useSeniorLabel,
  useSession,
} from "../useCompanion.ts";

const EVENT_KIND_OPTIONS: SegmentedOption[] = [
  { value: "Appointment", label: "Appointment" },
  { value: "FamilyVisit", label: "Visit" },
  { value: "Reminder", label: "Reminder" },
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

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const selectExternalSync = (calendar: SharedCalendar) => ({
  syncConnected: calendar.syncConnected,
  syncProvider: calendar.syncProvider,
  externalItems: calendar.externalItems,
});

const selectCalendarMain = (calendar: SharedCalendar) => calendar;
const selectRides = (rides: Rides) => rides;

function providerLabel(provider: ExternalProvider): string {
  switch (provider) {
    case "GoogleCal":
      return "Google Calendar";
    case "AppleIcloud":
      return "Apple iCloud";
    case "OutlookM365":
      return "Outlook";
    case "IcsFeed":
      return "Calendar Feed";
  }
}

function receiptLabel(receipt: GraceReceipt, seniorLabel: string): string {
  switch (receipt) {
    case "SheSawIt":
      return `${seniorLabel} saw it`;
    case "GraceWillTell":
      return `Grace will tell ${seniorLabel}`;
    case "SheTookItOff":
      return `${seniorLabel} took it off`;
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

function gettingThereLabel(shown: GettingThereShown): string {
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
      return "Ride booked";
  }
}

function GettingThereRow({
  calendar,
  rides,
  author,
}: {
  readonly calendar: SharedCalendar;
  readonly rides: Rides;
  readonly author: CalendarRole | undefined;
}) {
  const { error, run } = useActionFeedback();
  if (calendar.phase !== "ActiveEvent" || calendar.kind === "Reminder") return null;

  const eventRef = calendar.title;
  const shown = gettingThereFor(calendar.gettingThere, rides, eventRef);
  const rideId = rideForEvent(rides, eventRef);
  const linkedRide = rideId ? rides.rides.find((item) => item.id === rideId) : undefined;
  const canBook = author !== undefined && companionMayStart("ARide", shown);
  const rideEditor = author === "PrimaryCaregiver" || author === "CaregiverEditor" ? author : undefined;

  return (
    <div className="flex flex-col gap-2 rounded-tile bg-surface-subtle p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-detail font-bold text-foreground">
          <Car aria-hidden size={16} />
          Getting there
        </span>
        <SignalBadge tone={shown === "RideBooked" || shown === "SomeonesDriving" ? "ok" : "info"} size="sm">
          {gettingThereLabel(shown)}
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
                  whenMin: Math.max(rides.clock + 90, 600),
                  travelMin: 20,
                  returnAtMin: Math.max(rides.clock + 180, 720),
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

function ExternalSyncSection({
  calendar,
  author,
}: {
  readonly calendar: SharedCalendar;
  readonly author: CalendarRole | undefined;
}) {
  const { syncConnected, syncProvider, externalItems } = useCalendarSelector(selectExternalSync, shallowEqual);
  const { error, run } = useActionFeedback();

  return (
    <section aria-label="External calendar sync" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Calendar Sync</h2>
        <SignalBadge tone={syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {syncConnected ? providerLabel(syncProvider) : "Not connected"}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!syncConnected && author !== undefined && canConnectExternalSync(calendar, "GoogleCal", "BothWays", author) ? (
        <div className="flex flex-wrap gap-2">
          {(["GoogleCal", "AppleIcloud", "OutlookM365", "IcsFeed"] as const).map((provider) => (
            <Button
              key={provider}
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.connectExternalCalendar(provider, "BothWays"))}
            >
              Connect {providerLabel(provider)}
            </Button>
          ))}
        </div>
      ) : null}

      {externalItems.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {withKeys(externalItems, (ext) => `${ext.extId}-${ext.visibility}`).map(({ item: ext, key }) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">
                {ext.importedToShared ? "Shared calendar event" : "Personal caregiver event"}
              </span>
              <SignalBadge tone={ext.importedToShared ? "ok" : "lavender"} size="sm">
                {ext.importedToShared ? "Shared" : "Private Only"}
              </SignalBadge>
            </div>
          ))}
        </div>
      ) : null}
    </section>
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
  const [place, setPlace] = useState("");
  const [way, setWay] = useState<GettingThere>("NotChosen");
  const [category, setCategory] = useState<ReminderCategory>("Medicine");
  const [repeats, setRepeats] = useState<Recurrence>("Daily");
  const [days, setDays] = useState<number[]>([0, 2, 4]);
  const [graceTells, setGraceTells] = useState(true);

  const selectedDays = repeats === "OnDays" ? days : [];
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
          if (next === "Appointment" || next === "FamilyVisit" || next === "Reminder") setEventKind(next);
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
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();

  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const author = roleIn(session, "calendar", EDITOR_ROLES);
  const needsDeleteReason = calendar.phase === "ActiveEvent" && calendar.author !== author;
  const canConfirmDelete = author !== undefined && canDeleteSharedEvent(calendar, deleteReason.trim(), author);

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

  return (
    <div data-companion-tab="calendar" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section aria-label="Schedule" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Shared Schedule</h2>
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

        {calendar.phase === "NoEvent" && author !== undefined && composerOpen ? (
          <SharedEventComposer
            calendar={calendar}
            author={author}
            seniorLabel={seniorLabel}
            onSaved={() => setComposerOpen(false)}
          />
        ) : null}

        {calendar.phase === "ActiveEvent" ? (
          <div className="flex flex-col gap-2.5 rounded-row border border-border bg-panel px-4 py-3">
            <span
              className={
                calendar.kind === "FamilyVisit"
                  ? "text-control font-bold text-visit"
                  : "text-control font-bold text-foreground"
              }
            >
              {calendar.title}
            </span>
            {calendar.place ? (
              <span className="flex items-center gap-1.5 text-detail text-muted-foreground">
                <MapPin aria-hidden size={14} /> {calendar.place}
              </span>
            ) : null}

            <GettingThereRow calendar={calendar} rides={rides} author={author} />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
                {receiptLabel(calendar.graceReceipt, seniorLabel)}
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

      <ExternalSyncSection calendar={calendar} author={author} />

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
