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
} from "@repo/ui";
import { Exit } from "effect";
import { CalendarCheck2, Car, CheckCircle2, Cloud, MapPin, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { suggestedTransportFor } from "../../gen/companion__sharedCalendar.ts";
import {
  resolvedSeniorLabel,
  type CalendarRole,
  type EventKind,
  type ExternalProvider,
} from "../companion.vibe";
import { HOUSEHOLD_SCHEDULE_BASELINE } from "../companionTypes.ts";
import { useCompanionAction, useSharedCalendar, useTodayDigest } from "../useCompanion.ts";

type CalendarViewRange = "day" | "week" | "month";

const KNOWN_PLACES = ["Riverside Clinic", "Downtown Lab", "Community Center"] as const;

function matchesViewRange(dayOffset: number, range: CalendarViewRange): boolean {
  if (range === "day") return dayOffset === 0;
  if (range === "week") return dayOffset <= 6;
  return true;
}

function ScheduleBrowseSection() {
  const [viewRange, setViewRange] = useState<CalendarViewRange>("week");
  const [searchQuery, setSearchQuery] = useState("");
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const visibleSchedule = HOUSEHOLD_SCHEDULE_BASELINE.filter(
    (item) =>
      matchesViewRange(item.dayOffset, viewRange) &&
      (trimmedQuery === "" ||
        item.title.toLowerCase().includes(trimmedQuery) ||
        item.location.toLowerCase().includes(trimmedQuery)),
  );

  return (
    <section aria-label="Schedule navigation" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <SegmentedControl
        aria-label="Calendar view range"
        size="sm"
        value={viewRange}
        onValueChange={(next) => {
          if (next === "day" || next === "week" || next === "month") setViewRange(next);
        }}
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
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

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {visibleSchedule.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-row border border-border bg-panel px-4 py-3"
          >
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
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExternalSyncSection() {
  const { state: calendar, can: canCal } = useSharedCalendar();
  const runAction = useCompanionAction();
  const [externalProvider, setExternalProvider] = useState<ExternalProvider>("GoogleCal");

  const canConnectSync = canCal(
    { type: "connectExternalSync", provider: externalProvider, direction: "BothWays" },
    "PrimaryCaregiver",
  );
  const canSyncShared = canCal(
    { type: "syncExternalItem", extId: "ext-shared-clinic", visibility: "SharedWithSenior" },
    "PrimaryCaregiver",
  );
  const canSyncPersonal = canCal(
    { type: "syncExternalItem", extId: "ext-caregiver-personal", visibility: "CaregiverPersonal" },
    "PrimaryCaregiver",
  );

  return (
    <section aria-label="External calendar sync" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">External Calendar Sync</h2>
        <SignalBadge tone={calendar.syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {calendar.syncConnected ? calendar.syncProvider : "Not Connected"}
        </SignalBadge>
      </div>

      {!calendar.syncConnected ? (
        <div className="flex flex-wrap gap-2">
          {(["GoogleCal", "AppleIcloud", "OutlookM365"] as const).map((provider) => (
            <Button
              key={provider}
              variant={externalProvider === provider ? "primary" : "outline"}
              size="sm"
              className="min-h-11 rounded-full"
              onClick={() => setExternalProvider(provider)}
            >
              {provider === "GoogleCal" ? "Google Calendar" : provider === "AppleIcloud" ? "Apple iCloud" : "Outlook"}
            </Button>
          ))}
          <Button
            variant="prominent"
            size="md"
            disabled={!canConnectSync}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.connectExternalCalendar(externalProvider, "BothWays"))}
          >
            Connect {externalProvider === "GoogleCal" ? "Google Calendar" : externalProvider}
          </Button>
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
                void runAction((shell) =>
                  shell.syncExternalCalendarItem("ext-shared-clinic", "SharedWithSenior"),
                )
              }
            >
              Sync Shared Appointment
            </Button>
            <Button
              variant="outline"
              size="md"
              disabled={!canSyncPersonal}
              className="min-h-11 rounded-full"
              onClick={() =>
                void runAction((shell) =>
                  shell.syncExternalCalendarItem("ext-caregiver-personal", "CaregiverPersonal"),
                )
              }
            >
              Test Personal Caregiver Event
            </Button>
          </div>
          {withKeys(calendar.externalItems, (ext) => `${ext.extId}-${ext.visibility}`).map(({ item: ext, key }) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">{ext.extId}</span>
              <SignalBadge tone={ext.importedToShared ? "ok" : "lavender"} size="sm">
                {ext.importedToShared ? "Imported to Shared" : "Private Only"}
              </SignalBadge>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function CalendarTab() {
  const { state: calendar, can: canCal } = useSharedCalendar();
  const { state: today } = useTodayDigest();
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const [eventKind, setEventKind] = useState<EventKind>("Appointment");
  const [title, setTitle] = useState("");
  const [knownPlace, setKnownPlace] = useState("Riverside Clinic");
  const [tellSenior, setTellSenior] = useState(true);
  const [authorRole, setAuthorRole] = useState<CalendarRole>("PrimaryCaregiver");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteActor, setDeleteActor] = useState<CalendarRole>("CaregiverEditor");
  const [deleteReason, setDeleteReason] = useState("");

  const inferredTransport = suggestedTransportFor(knownPlace.trim());
  const canCreate = canCal(
    {
      type: "createSharedEvent",
      kind: eventKind,
      title: title.trim(),
      knownPlace: knownPlace.trim(),
      tellSenior,
    },
    authorRole,
  );
  const canConfirmDelivery = canCal({ type: "recordGraceDelivery" }, "GraceAssistant");
  const canSeniorVeto = canCal({ type: "seniorTakeItOff" }, "SeniorOwner");
  const canDeleteNow = canCal({ type: "deleteSharedEvent", reason: deleteReason.trim() }, deleteActor);

  return (
    <div data-companion-tab="calendar" className="flex flex-col gap-4">
      <ScheduleBrowseSection />

      <section aria-label="Shared event composer" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Shared Event</h2>
          <SignalBadge tone="info" size="sm" icon={<Car size={14} />}>
            {calendar.phase === "NoEvent" ? inferredTransport : calendar.inferredTransport}
          </SignalBadge>
        </div>

        {calendar.phase === "NoEvent" ? (
          <div className="flex flex-col gap-3">
            <SegmentedControl
              aria-label="Event kind"
              size="sm"
              value={eventKind}
              onValueChange={(next) => {
                if (next === "Appointment" || next === "FamilyVisit" || next === "Reminder") setEventKind(next);
              }}
              options={[
                { value: "Appointment", label: "Appointment" },
                { value: "FamilyVisit", label: "Visit" },
                { value: "Reminder", label: "Reminder" },
              ]}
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

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile bg-surface-subtle px-3.5 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-control font-bold text-foreground">
                <Checkbox
                  aria-label={`Tell ${seniorLabel}`}
                  checked={tellSenior}
                  onCheckedChange={(checked) => setTellSenior(checked === true)}
                />
                <span>Tell {seniorLabel}</span>
              </label>
              <Button
                variant="outline"
                size="sm"
                className="min-h-11 rounded-full"
                onClick={() =>
                  setAuthorRole((prev) => (prev === "PrimaryCaregiver" ? "CaregiverEditor" : "PrimaryCaregiver"))
                }
              >
                Author: {authorRole}
              </Button>
            </div>

            <Button
              variant="prominent"
              size="md"
              disabled={!canCreate}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void runAction((shell) =>
                  shell.createCalendarEvent({
                    kind: eventKind,
                    title,
                    knownPlace,
                    tellSenior,
                    by: authorRole,
                  }),
                ).then((exit) => {
                  if (Exit.isSuccess(exit)) setTitle("");
                });
              }}
            >
              <CalendarCheck2 aria-hidden size={18} />
              Add Shared Event
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body font-bold text-foreground">{calendar.title}</span>
                <SignalBadge tone={calendar.phase === "DeletedEvent" ? "warn" : "ok"} size="sm">
                  {calendar.phase}
                </SignalBadge>
              </div>
              <span className="text-detail text-muted-foreground">
                {calendar.knownPlace || "Household"} · Transport: {calendar.inferredTransport} · Author: {calendar.author}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <SignalBadge tone="info" size="sm" icon={<CheckCircle2 size={14} />}>
                  Receipt: {calendar.graceReceipt}
                </SignalBadge>
                {calendar.deleteReason ? (
                  <SignalBadge tone="warn" size="sm">
                    Reason: {calendar.deleteReason}
                  </SignalBadge>
                ) : null}
              </div>
            </Panel>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="md"
                disabled={!canConfirmDelivery}
                className="min-h-11 rounded-full text-info"
                onClick={() => void runAction((shell) => shell.confirmGraceCalendarDelivery())}
              >
                Confirm Grace Told {seniorLabel}
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={!canSeniorVeto}
                className="min-h-11 rounded-full"
                onClick={() => void runAction((shell) => shell.seniorTakeCalendarEventOff())}
              >
                {seniorLabel}: Take it off
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={calendar.phase !== "ActiveEvent"}
                className="min-h-11 rounded-full border-destructive/35 text-destructive"
                onClick={() => {
                  setDeleteActor(calendar.author === "PrimaryCaregiver" ? "CaregiverEditor" : "PrimaryCaregiver");
                  setDeleteReason("");
                  setDeleteDialogOpen(true);
                }}
              >
                <Trash2 aria-hidden size={16} />
                Delete Event
              </Button>
            </div>
          </div>
        )}

        {calendar.history.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-mark font-bold text-muted-foreground">Event Audit History</span>
            {calendar.history.map((rec) => (
              <div
                key={rec.seqNum}
                className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3 py-2 text-detail"
              >
                <span className="font-semibold text-foreground">
                  #{rec.seqNum} · {rec.changeKind} ({rec.actor})
                </span>
                <span className="text-info">{rec.reason || rec.receipt}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <ExternalSyncSection />

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent closeLabel="Close delete dialog">
          <DialogTitle>Delete Shared Event</DialogTitle>
          <Alert variant="warn">
            Deleting an event created by {calendar.author} as {deleteActor} requires a logged reason.
          </Alert>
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
              disabled={!canDeleteNow}
              className="min-h-12 rounded-full text-control font-bold"
              onClick={() => {
                void runAction((shell) => shell.deleteCalendarEvent(deleteReason, deleteActor)).then((exit) => {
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
