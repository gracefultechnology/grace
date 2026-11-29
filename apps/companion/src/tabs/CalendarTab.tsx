// spec/companion/sharedCalendar.md, "Story: Share events with Tell Senior announcements, transport inference and delivery receipts"; spec/companion/sharedCalendar.md, "Story: Honor senior Take it off veto and require reasons when deleting another author's event"; spec/companion/sharedCalendar.md, "Story: Sync external calendars while keeping personal caregiver events private"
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
import { CalendarCheck2, Car, CheckCircle2, ChevronDown, ChevronUp, Cloud, MapPin, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  canConnectExternalSync,
  canCreateSharedEvent,
  canDeleteSharedEvent,
  canSyncExternalItem,
  suggestedTransportFor,
  type GraceReceipt,
  type TransportKind,
} from "../../gen/companion__sharedCalendar.ts";
import {
  resolvedSeniorLabel,
  type CalendarRole,
  type EventKind,
  type ExternalProvider,
  type SharedCalendar,
  type TodayDigest,
} from "../companion.vibe";
import { HOUSEHOLD_SCHEDULE_BASELINE, type HouseholdScheduleEntry } from "../companionTypes.ts";
import {
  shallowEqual,
  useActionFeedback,
  useCalendarSelector,
  useTodayDigestSelector,
} from "../useCompanion.ts";

type CalendarViewRange = "day" | "week" | "month";

const KNOWN_PLACES = ["Riverside Clinic", "Downtown Lab", "Community Center"] as const;

const VIEW_RANGE_OPTIONS: SegmentedOption[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

const EVENT_KIND_OPTIONS: SegmentedOption[] = [
  { value: "Appointment", label: "Appointment" },
  { value: "FamilyVisit", label: "Visit" },
  { value: "Reminder", label: "Reminder" },
];

const EXTERNAL_PROVIDERS: readonly {
  readonly provider: ExternalProvider;
  readonly label: string;
}[] = [
  { provider: "GoogleCal", label: "Google Calendar" },
  { provider: "AppleIcloud", label: "Apple iCloud" },
  { provider: "OutlookM365", label: "Outlook" },
];

const selectSeniorName = (today: TodayDigest) => today.seniorName;

const selectExternalSync = (calendar: SharedCalendar) => ({
  syncConnected: calendar.syncConnected,
  syncProvider: calendar.syncProvider,
  externalItems: calendar.externalItems,
  canConnectGoogle: canConnectExternalSync(calendar, "GoogleCal", "BothWays", "PrimaryCaregiver"),
  canConnectApple: canConnectExternalSync(calendar, "AppleIcloud", "BothWays", "PrimaryCaregiver"),
  canConnectOutlook: canConnectExternalSync(calendar, "OutlookM365", "BothWays", "PrimaryCaregiver"),
  canSyncShared: canSyncExternalItem(calendar, "ext-shared-clinic", "SharedWithSenior", "PrimaryCaregiver"),
});

const selectCalendarMain = (calendar: SharedCalendar) => calendar;

function matchesViewRange(dayOffset: number, range: CalendarViewRange): boolean {
  if (range === "day") return dayOffset === 0;
  if (range === "week") return dayOffset <= 6;
  return true;
}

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

function transportLabel(transport: TransportKind): string {
  switch (transport) {
    case "FamilyDriver":
      return "Family driver";
    case "TaxiRide":
      return "Taxi ride";
    case "BusRoute":
      return "Bus route";
    case "Walks":
      return "Walking";
    case "NoTransport":
      return "At home";
  }
}

function receiptLabel(receipt: GraceReceipt, seniorLabel: string): string {
  switch (receipt) {
    case "ReceiptToldConfirmed":
      return `Grace told ${seniorLabel}`;
    case "ReceiptPending":
      return `Will tell ${seniorLabel}`;
    case "ReceiptVetoedBySenior":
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
    case "GraceAssistant":
      return "Grace";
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
    case "grace_told_senior":
      return `Grace told ${seniorLabel}`;
    case "tell_senior_updated":
      return `${who} updated announcement setting`;
    case "transport_updated":
      return `${who} updated ride details`;
    default:
      return `${who} updated the event`;
  }
}

function ExternalSyncSection() {
  const {
    syncConnected,
    syncProvider,
    externalItems,
    canConnectGoogle,
    canConnectApple,
    canConnectOutlook,
    canSyncShared,
  } = useCalendarSelector(selectExternalSync, shallowEqual);
  const { error, run } = useActionFeedback();

  const canConnectFor = (provider: ExternalProvider): boolean => {
    if (provider === "GoogleCal") return canConnectGoogle;
    if (provider === "AppleIcloud") return canConnectApple;
    return canConnectOutlook;
  };

  return (
    <section aria-label="External calendar sync" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Calendar Sync</h2>
        <SignalBadge tone={syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {syncConnected ? providerLabel(syncProvider) : "Not connected"}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!syncConnected ? (
        <div className="flex flex-wrap gap-2">
          {EXTERNAL_PROVIDERS.map(({ provider, label }) => (
            <Button
              key={provider}
              variant="outline"
              size="md"
              disabled={!canConnectFor(provider)}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.connectExternalCalendar(provider, "BothWays"))}
            >
              Connect {label}
            </Button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="md"
              disabled={!canSyncShared}
              className="min-h-11 rounded-full"
              onClick={() =>
                void run((shell) =>
                  shell.syncExternalCalendarItem("ext-shared-clinic", "SharedWithSenior"),
                )
              }
            >
              Sync Shared Events
            </Button>
          </div>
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
      )}
    </section>
  );
}

function SharedEventComposer({
  calendar,
  seniorLabel,
  onSaved,
}: {
  readonly calendar: SharedCalendar;
  readonly seniorLabel: string;
  readonly onSaved: () => void;
}) {
  const { error, run } = useActionFeedback();
  const [eventKind, setEventKind] = useState<EventKind>("Appointment");
  const [title, setTitle] = useState("");
  const [knownPlace, setKnownPlace] = useState("Riverside Clinic");
  const [tellSenior, setTellSenior] = useState(true);

  const inferredTransport = suggestedTransportFor(knownPlace.trim());
  const canCreate = canCreateSharedEvent(
    calendar,
    eventKind,
    title.trim(),
    knownPlace.trim(),
    tellSenior,
    "PrimaryCaregiver",
  );

  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-surface-subtle p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-control font-bold text-foreground">New Shared Event</span>
        <SignalBadge tone="info" size="sm" icon={<Car size={14} />}>
          {transportLabel(inferredTransport)}
        </SignalBadge>
      </div>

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
          placeholder="Dr. Patel Follow-Up"
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cal-event-place">Location</Label>
        <Input
          id="cal-event-place"
          placeholder="Riverside Clinic"
          value={knownPlace}
          onChange={(event) => setKnownPlace(event.currentTarget.value)}
          className="h-12 text-detail"
        />
        <div className="flex flex-wrap gap-1.5">
          {KNOWN_PLACES.map((place) => (
            <Button
              key={place}
              variant={knownPlace === place ? "primary" : "outline"}
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setKnownPlace(place)}
            >
              {place}
            </Button>
          ))}
        </div>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile bg-card px-3.5 py-2 text-control font-bold text-foreground">
        <Checkbox
          aria-label={`Tell ${seniorLabel}`}
          checked={tellSenior}
          onCheckedChange={(checked) => setTellSenior(checked === true)}
        />
        <span>Tell {seniorLabel}</span>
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
              knownPlace,
              tellSenior,
              by: "PrimaryCaregiver",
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
  const calendar = useCalendarSelector(selectCalendarMain);
  const seniorName = useTodayDigestSelector(selectSeniorName);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);
  const [viewRange, setViewRange] = useState<CalendarViewRange>("week");
  const [searchQuery, setSearchQuery] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const needsDeleteReason = calendar.phase === "ActiveEvent" && calendar.author !== "PrimaryCaregiver";
  const canConfirmDelete = canDeleteSharedEvent(calendar, deleteReason.trim(), "PrimaryCaregiver");

  const visibleSchedule = useMemo(() => {
    const trimmedQuery = searchQuery.trim().toLowerCase();
    const liveEntry: readonly HouseholdScheduleEntry[] =
      calendar.phase === "ActiveEvent"
        ? [
            {
              id: "shared-active-event",
              dayOffset: 0,
              timeLabel: "Today",
              title: calendar.title,
              location: calendar.knownPlace || "Home",
              kind: calendar.kind,
              transportLabel: transportLabel(calendar.inferredTransport),
            },
          ]
        : [];
    return [...liveEntry, ...HOUSEHOLD_SCHEDULE_BASELINE].filter(
      (item) =>
        matchesViewRange(item.dayOffset, viewRange) &&
        (trimmedQuery === "" ||
          item.title.toLowerCase().includes(trimmedQuery) ||
          item.location.toLowerCase().includes(trimmedQuery)),
    );
  }, [calendar.inferredTransport, calendar.kind, calendar.knownPlace, calendar.phase, calendar.title, searchQuery, viewRange]);

  const handleDeleteClick = () => {
    if (needsDeleteReason) {
      setDeleteReason("");
      setDeleteDialogOpen(true);
      return;
    }
    void run((shell) => shell.deleteCalendarEvent("", "PrimaryCaregiver"));
  };

  return (
    <div data-companion-tab="calendar" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section aria-label="Schedule" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Shared Schedule</h2>
          {calendar.phase === "NoEvent" ? (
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

        {calendar.phase === "NoEvent" && composerOpen ? (
          <SharedEventComposer
            calendar={calendar}
            seniorLabel={seniorLabel}
            onSaved={() => setComposerOpen(false)}
          />
        ) : null}

        <SegmentedControl
          aria-label="Calendar view range"
          size="sm"
          value={viewRange}
          onValueChange={(next) => {
            if (next === "day" || next === "week" || next === "month") setViewRange(next);
          }}
          options={VIEW_RANGE_OPTIONS}
        />

        <div className="relative flex items-center">
          <Search aria-hidden size={18} className="pointer-events-none absolute left-4 text-muted-foreground" />
          <Input
            aria-label="Search calendar events"
            placeholder="Search appointments or visits"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.currentTarget.value)}
            className="h-12 pl-11 text-detail"
          />
        </div>

        {visibleSchedule.length === 0 ? (
          <Alert variant="info">No matching events found.</Alert>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {visibleSchedule.map((entry) => {
              const isSharedLive = entry.id === "shared-active-event";
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2.5 rounded-row border border-border bg-panel px-4 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span
                        className={
                          entry.kind === "FamilyVisit"
                            ? "text-control font-bold text-visit"
                            : "text-control font-bold text-foreground"
                        }
                      >
                        {entry.title}
                      </span>
                      <span className="flex items-center gap-1.5 text-detail text-muted-foreground">
                        <MapPin aria-hidden size={14} /> {entry.location} · {entry.transportLabel}
                      </span>
                    </div>
                    <SignalBadge tone={entry.kind === "FamilyVisit" ? "ok" : "info"} size="sm">
                      {entry.timeLabel}
                    </SignalBadge>
                  </div>
                  {isSharedLive ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
                        {receiptLabel(calendar.graceReceipt, seniorLabel)}
                      </SignalBadge>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 rounded-full border-destructive/35 text-destructive"
                        onClick={handleDeleteClick}
                      >
                        <Trash2 aria-hidden size={15} />
                        Delete Event
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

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

      <ExternalSyncSection />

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
                void run((shell) => shell.deleteCalendarEvent(deleteReason, "PrimaryCaregiver")).then((exit) => {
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
