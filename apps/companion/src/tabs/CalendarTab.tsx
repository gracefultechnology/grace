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
import { CalendarCheck2, Car, CheckCircle2, ChevronDown, ChevronUp, Cloud, MapPin, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { resolvedSeniorLabel } from "../../gen/companion.ts";
import {
  canCreateSharedEvent,
  canDeleteSharedEvent,
  suggestedTransportFor,
  type CalendarRole,
  type EventKind,
  type ExternalProvider,
  type GraceReceipt,
  type SharedCalendar,
  type TransportKind,
} from "../../gen/companion__sharedCalendar.ts";
import type { TodayDigest } from "../../gen/companion__todayDigest.ts";
import { EDITOR_ROLES, FAMILY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { shallowEqual, useActionFeedback, useCalendarSelector, useSession, useTodayDigestSelector } from "../useCompanion.ts";

const KNOWN_PLACES = ["Riverside Clinic", "Downtown Lab", "Community Center"] as const;

const EVENT_KIND_OPTIONS: SegmentedOption[] = [
  { value: "Appointment", label: "Appointment" },
  { value: "FamilyVisit", label: "Visit" },
  { value: "Reminder", label: "Reminder" },
];

const selectSeniorName = (today: TodayDigest) => today.seniorName;

const selectExternalSync = (calendar: SharedCalendar) => ({
  syncConnected: calendar.syncConnected,
  syncProvider: calendar.syncProvider,
  externalItems: calendar.externalItems,
});

const selectCalendarMain = (calendar: SharedCalendar) => calendar;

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
  const { syncConnected, syncProvider, externalItems } = useCalendarSelector(selectExternalSync, shallowEqual);

  return (
    <section aria-label="External calendar sync" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Calendar Sync</h2>
        <SignalBadge tone={syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {syncConnected ? providerLabel(syncProvider) : "Not connected"}
        </SignalBadge>
      </div>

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
  const [knownPlace, setKnownPlace] = useState("");
  const [tellSenior, setTellSenior] = useState(true);

  const inferredTransport = suggestedTransportFor(knownPlace.trim());
  const canCreate = canCreateSharedEvent(calendar, eventKind, title.trim(), knownPlace.trim(), tellSenior, author);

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
          placeholder="Appointment or visit"
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
          className="h-12 text-detail"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cal-event-place">Location</Label>
        <Input
          id="cal-event-place"
          placeholder="Clinic or address"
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
  const seniorName = useTodayDigestSelector(selectSeniorName);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);
  const [composerOpen, setComposerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  const author = roleIn(session, "calendar", EDITOR_ROLES);
  const remover = roleIn(session, "calendar", FAMILY_ROLES);
  const needsDeleteReason = calendar.phase === "ActiveEvent" && calendar.author !== remover;
  const canConfirmDelete = remover !== undefined && canDeleteSharedEvent(calendar, deleteReason.trim(), remover);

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
            <span className="flex items-center gap-1.5 text-detail text-muted-foreground">
              <MapPin aria-hidden size={14} /> {calendar.knownPlace || "Home"} · {transportLabel(calendar.inferredTransport)}
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
                {receiptLabel(calendar.graceReceipt, seniorLabel)}
              </SignalBadge>
              {remover !== undefined ? (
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
