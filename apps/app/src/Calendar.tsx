// spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"; spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event"; spec/app/calendarView.md, "Owned occurrence actions preserve one identity and one reminder lifecycle"; spec/app/calendarView.md, "The form opens its Day or its Time list, one at a time"; spec/app/calendar.md, "Story: Add and correct an appointment or bill reminder"; spec/app/calendar.md, "Story: See a reminder and choose what to do"; spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"; spec/app/calendars.md, "Tags show only when an email’s calendar is on"; spec/app/calendars.md, "The connect banner shows until an email’s calendar is on or she says Not now"; spec/app/calendars.md, "While Grace asks, the appointment shows on its day as not added yet"; spec/app/calendars.md, "Home and the sleep screen show the next saved appointments"; spec/app/calendarView.md, "A shown reminder appears on Home or as a notice and See details opens its event"; spec/app/calendars.md, "Grace is told what changed in a calendar, and being told authorizes nothing"; spec/app/workspace.md, "Guidance is visible only on its current surface and target"; spec/app/calendarView.md, "A change at the company names the revision it read and never overwrites a newer one"
import { Banner, BannerButton, BrowserDialog, BrowserDialogText, Button, CalendarApp, type CalendarAppProps, CalendarDeleteDialog, type CalendarEventItem, CalendarGlyph, PaymentStatusBadge } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Bell, Car } from "lucide-react";
import { useMemo, useState } from "react";
import type { Accounts, Event as AccountEvent } from "../gen/app__accounts.ts";
import { type Calendar as Entry, type EntryDetails, type GettingThere, offersRide, type Recurrence } from "../gen/app__calendar.ts";
import { type CalendarSource, type CalRow, connectBanner, dayRows, openSelected, overlaps, rowTag, tabletKey, upcoming } from "../gen/app__calendars.ts";
import { type Event as CalendarEvent, type FormPicker, keepsRepetition, openBillOffered, selectedOccurrence, shownPicker } from "../gen/app__calendarView.ts";
import type { Pending } from "../gen/app__proposal.ts";
import { boardingBufferFor, rideForEvent } from "@repo/concierge";
import { checkInLeadFor, isOfferPhase, isUnderWay, pickupFor } from "../gen/concierge__ridePlanning.ts";
import { currentCalendarSource, offersHelpToPay, visibleOutcome } from "../gen/app__handoffs.ts";
import { commitmentForSource, commitmentStatuses } from "./commitmentStatus.ts";
import type { Event as WorkspaceEvent } from "../gen/app__workspace.ts";
import { adding, CalendarNews, dayOf, editingPlan, hour, instant, midnight, minutesOf, navigation, rideCalendarRef, shownDays, timeLabel } from "./calendar.vibe";
import { calendarGrid, emptyMonth, emptyWeek, formatLongDate, formatRelative, shortDay, shortMonthDay } from "./calendarDisplay.ts";
import { createDayStarts } from "./calendarWindow.vibe";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import { Handoffs } from "./handoffs.vibe";
import { site } from "./origin.ts";
import { reminderSummary } from "./care/reminders.ts";
import { type CalendarInstance, useAccounts, useCalendarActions, useCalendarKeys, useCalendarNote, useCarePlatform, useCarePlatformActions, useProposal, useRecoveredCalendarDrafts, useRuntime, useWorkspace, WithCalendars } from "./useApp.ts";

const GETTING_THERE_STORAGE_KEY = "grace.calendar.gettingThere";

function isGettingThere(value: unknown): value is GettingThere {
  return value === "NotChosen" || value === "CarService" || value === "FamilyDrives" || value === "OnMyOwn";
}

function loadGettingThereChoices(): Readonly<Record<string, GettingThere>> {
  try {
    const raw = localStorage.getItem(GETTING_THERE_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const loaded: Record<string, GettingThere> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isGettingThere(value)) loaded[key] = value;
    }
    return loaded;
  } catch {
    return {};
  }
}

type Covered = { inert?: boolean; "aria-hidden"?: boolean };

const repeats: Record<Recurrence, string> = { Once: "Never", Daily: "Every day", OnDays: "Some days", Weekly: "Every week", Monthly: "Every month" };
const formRepeats: Recurrence[] = ["Once", "Weekly", "Monthly"];
const repeatLines: Record<Recurrence, string> = { Once: "Doesn’t repeat", Daily: "Repeats every day", OnDays: "Repeats on some days", Weekly: "Repeats every week", Monthly: "Repeats every month" };
const reminders: readonly (readonly [string, number])[] = [["Day before", 24 * hour], ["1 hour before", hour]];

const sourcesOf = (views: readonly CalendarInstance[]): CalendarSource[] => views.map((v) => ({ key: v.key, view: v.state }));
const byStart = (a: CalRow, b: CalRow) => a.details.startAt - b.details.startAt;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
const lead = (minutes: number) => minutes === 24 * 60 ? "day" : minutes % (24 * 60) === 0 ? plural(minutes / (24 * 60), "day") : minutes % 60 === 0 ? plural(minutes / 60, "hour") : plural(minutes, "minute");
const leadLabel = (leadTime: number) => reminders.find(([, at]) => at === leadTime)?.[0] ?? (leadTime === 0 ? "When it starts" : `${lead(Math.round(leadTime / 60_000))} before`);
const reminderLine = (d: EntryDetails) => (!d.reminderEnabled ? "No reminder" : d.leadTime === 0 ? "Reminder when it starts" : `Reminder ${lead(Math.round(d.leadTime / 60_000))} before`);
const withKept = (offered: number[], kept: number[]) => [...new Set([...offered, ...kept])].sort((x, y) => x - y);
const span = (d: EntryDetails) => (d.allDay ? "All day" : `${timeLabel(d.startAt)} to ${timeLabel(d.endAt)}`);

const offer = (box: CalendarInstance, event: CalendarEvent) => (box.can(event) ? () => void box.send(event) : undefined);

const eventRow = (target: string) => {
  const named = /^event:(\d+):(.+)$/.exec(target);
  return named ? `${named[1]}/${named[2]}` : undefined;
};

const emptyBrowsing: Pick<CalendarAppProps, "view" | "nav" | "week" | "month" | "dayHeading" | "dayEvents" | "upcoming"> = {
  view: "week",
  nav: { period: "" },
  week: emptyWeek,
  month: emptyMonth,
  dayHeading: "",
  dayEvents: [],
  upcoming: [],
};

function bucketRows(rows: readonly CalRow[], minDay: number, maxDay: number): Map<number, CalRow[]> {
  const sorted = [...rows].sort(byStart);
  const buckets = new Map<number, CalRow[]>();
  const startOfDay = createDayStarts();
  for (const row of sorted) {
    const first = Math.max(minDay, dayOf(row.details.startAt) - 1);
    const last = Math.min(maxDay, dayOf(Math.max(row.details.startAt, row.details.endAt - 1)) + 1);
    for (let d = first; d <= last; d++) {
      if (overlaps(row.details, startOfDay(d), startOfDay(d + 1))) {
        const list = buckets.get(d);
        if (list) list.push(row);
        else buckets.set(d, [row]);
      }
    }
  }
  return buckets;
}

// spec/app/calendars.md, "Story: See today's reminders at a glance on Home"
// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
export function useFamilyCalendar() {
  const { companionEvents } = useCarePlatform();
  const [opened, open] = useState("");
  const family = useMemo(() => companionEvents.map((row) => ({
    ...row, key: `companion/${row.householdId}/${row.id}`, at: new Date(`${row.date}T${row.time}:00`).getTime(),
  })).sort((a, b) => a.at - b.at), [companionEvents]);
  const event = family.find((row) => row.key === opened);
  const close = () => open("");
  const dialog = event && <BrowserDialog title={event.title} onEscape={close}
    actions={<Button variant="prominent" size="pill" onClick={close}>Close</Button>}>
    <BrowserDialogText>{formatLongDate(dayOf(event.at))} · {timeLabel(event.at)}</BrowserDialogText>
    {event.place && <BrowserDialogText>{event.place}</BrowserDialogText>}
    <BrowserDialogText>Shared by {event.author || "your family"} in Companion</BrowserDialogText>
  </BrowserDialog>;
  return { family, open, dialog };
}

export function CalendarReminderRow({ selected, today }: { selected: number; today: number }) {
  const care = useCarePlatform();
  const { can, send } = useWorkspace();
  const { label } = reminderSummary(care.reminders, selected, today);
  const visit = { type: "visit", destination: "Reminders" } as const;
  if (!label) return null;
  return (
    <button type="button" className="flex min-h-24 w-full items-center gap-4 rounded-row bg-panel px-5 text-left text-foreground"
      data-story={'spec/app/calendars.md, "Story: See today\'s reminders at a glance on Home"'} data-quint="reminderRow"
      disabled={!can(visit)} onClick={() => void send(visit)}>
      <Bell size={24} strokeWidth={2} className="text-primary" aria-hidden />
      <span><b className="block text-lead">Reminders</b>{" "}<span className="text-body text-muted-foreground">{label}</span></span>
    </button>
  );
}

/** @model spec/app/calendars.md */
export function Calendar({ now, tabletOnly = false, ...props }: Covered & { now: number; tabletOnly?: boolean }) {
  const { accounts, can, send } = useAccounts();
  const keys = useCalendarKeys();
  const { proposal } = useProposal();
  if (!accounts || !proposal) return null;
  return (
    <WithCalendars keys={tabletOnly ? [tabletKey] : keys}>
      {(views) => <Shown registry={accounts} canAccount={can} sendAccount={send} pending={proposal} views={views} now={now} {...props} />}
    </WithCalendars>
  );
}

type ShownProps = Covered & {
  registry: Accounts;
  canAccount: (event: AccountEvent) => boolean;
  sendAccount: (event: AccountEvent) => Promise<unknown>;
  pending: Pending;
  views: readonly CalendarInstance[];
  now: number;
};

function Shown({ registry, canAccount, sendAccount, pending, views, now, ...props }: ShownProps) {
  const runtime = useRuntime();
  const { workspace, can, send, guide: graceGuide } = useWorkspace();
  const care = useCarePlatform();
  const careActions = useCarePlatformActions();
  const { family, open: showFamily, dialog } = useFamilyCalendar();
  const [gettingChoice, setGettingChoice] = useState<Readonly<Record<string, GettingThere>>>(loadGettingThereChoices);
  const helperName = primaryHelperNameOf(care.circle);
  const chooseGettingThere = (occurrenceId: string, next: GettingThere) => {
    setGettingChoice((prev) => {
      const updated = { ...prev, [occurrenceId]: next };
      try {
        localStorage.setItem(GETTING_THERE_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        return updated;
      }
      return updated;
    });
  };
  const recoveredDrafts = useRecoveredCalendarDrafts();
  const note = useCalendarNote();
  const actions = useCalendarActions();
  const lead = views.find((v) => v.key === tabletKey);
  const sources = useMemo(() => sourcesOf(views), [views]);
  const openKey = openSelected(registry, sources);
  const open = openKey === -1 ? undefined : views.find((v) => v.key === openKey);
  const today = dayOf(now);
  const w = lead?.state.window;

  // spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
  const browsingData = useMemo(() => {
    if (!lead || !w || open) return undefined;
    const shownRows = dayRows(registry, sources, pending);
    const days = shownDays(w.mode, w.anchorDay);
    const minDay = Math.min(days[0] ?? w.selectedDay, w.selectedDay);
    const maxDay = Math.max(days.at(-1) ?? w.selectedDay, w.selectedDay);
    const buckets = bucketRows(shownRows, minDay, maxDay);
    const names = new Map(registry.accounts.map((a) => [a.id, a.name]));
    const name = (key: number) => (key === tabletKey ? "On this tablet" : names.get(key) ?? "");
    const item = (r: CalRow): CalendarEventItem => ({
      ...r.draft ? {} : {
        "data-story": 'spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"',
        "data-quint": "visibleEntries",
      },
      id: `${r.key}/${r.identity.occurrenceId}`,
      title: r.details.title,
      dayLabel: shortDay(dayOf(r.details.startAt), today),
      startLabel: r.details.allDay ? "All day" : timeLabel(r.details.startAt),
      who: r.details.participant || undefined,
      where: r.details.location || undefined,
      important: r.details.important,
      draft: r.draft,
      repeat: r.details.recurrence === "Once" ? undefined : repeats[r.details.recurrence],
      tag: rowTag(registry, r.key) === -1 ? undefined : name(r.key),
    });
    const selected = w.selectedDay;
    const rows = (events: CalRow[], from: number, until: number) => [
      ...events.map((r) => ({ at: r.details.startAt, item: item(r) })),
      ...family.filter((e) => e.at >= midnight(from) && e.at < midnight(until)).map((e) => ({
        at: e.at, item: { id: e.key, dayLabel: shortDay(dayOf(e.at), today), startLabel: timeLabel(e.at),
          title: e.title, tag: "Companion", who: e.author, where: e.place },
      })),
    ].sort((a, b) => a.at - b.at).map((row) => row.item);
    const dayEvents = rows(buckets.get(selected) ?? [], selected, selected + 1);
    const upcomingEvents = w.mode === "MonthView"
      ? []
      : rows(upcoming(registry, sources, midnight(selected + 1), midnight(selected + 15)), selected + 1, selected + 15).slice(0, 4);
    return { buckets, dayEvents, upcomingEvents };
  }, [lead, w, open, registry, sources, pending, today, family]);

  if (!lead || !w) return null;
  const fire = (event: WorkspaceEvent) => (can(event) ? () => void send(event) : undefined);
  const closeProps = { onClose: fire({ type: "visit", destination: "Home" }), closeLabel: "Close Calendar", ...props };

  if (open) {
    const entry = selectedOccurrence(open.state);
    if (entry.phase === "Editing") {
      const recovery = workspace?.plan.saveRecovery;
      const sameCalendar = recovery?.tag === "GuidedSaveReconcile" && !recovery.occurrence && !entry.hasSaved &&
        Boolean(entry.identity.sourceRef) && entry.identity.owner === recovery.owner && entry.identity.calendarId === recovery.calendar;
      const uncertain = sameCalendar && (recoveredDrafts?.task !== workspace?.assistant.taskId ||
        recoveredDrafts?.occurrences.includes(entry.identity.occurrenceId));
      return <Form key={`${open.key}/${entry.identity.occurrenceId}`} box={open} entry={entry} today={today} closeProps={closeProps} uncertain={Boolean(uncertain)} />;
    }
    const d = entry.committed;
    const deletion = open.state.deletion;
    const id = entry.identity.occurrenceId;
    const calendarName = open.key === tabletKey ? "On this tablet" : registry.accounts.find((a) => a.id === open.key)?.name ?? "";
    // spec/app/calendar.md, "Story: Get to an appointment"
    const choiceKey = JSON.stringify([entry.identity.owner, entry.identity.calendarId, id]);
    const chosenWay: GettingThere = gettingChoice[choiceKey] ?? (open.key === tabletKey ? gettingChoice[id] : undefined) ?? entry.getting;
    const isAppointment = entry.identity.kind === "Appointment";
    // spec/concierge/ridePlanning.md, "Story: See my ride on Home and on my calendar"
    const calendarRef = rideCalendarRef(open.key, id);
    const rideId = rideForEvent(care.rides, calendarRef);
    const ride = care.rides.rides.find((r) => r.id === rideId);
    const waitingRide = ride?.phase === "Requested" && !ride.vendorRef;
    const movedRide = ride?.noLongerFits && isUnderWay(ride.phase);
    const linkedRide = entry.rideAt > 0
      ? `Ride at ${timeLabel(entry.rideAt)}`
      : isAppointment && ride?.vendorRef && isUnderWay(ride.phase) && !isOfferPhase(ride.phase)
        ? movedRide ? "Ride booked for the previous appointment" : "Ride booked"
        : undefined;
    const needsRide = offersRide({ ...entry, getting: chosenWay });
    const gettingOptions: readonly { value: GettingThere; label: string }[] = [
      { value: "CarService", label: "Car service" },
      { value: "FamilyDrives", label: `${helperName} drives` },
      { value: "OnMyOwn", label: "I’ll get there myself" },
    ];
    // spec/app/calendarView.md, "Story: Open the bill behind a calendar entry"
    // spec/app/handoffs.md, "Story: Return to the task and see its actual result"
    const source = currentCalendarSource(open.state);
    const commitment = workspace && commitmentForSource(source, workspace);
    const status = commitment ? commitmentStatuses[visibleOutcome(source, commitment)] : "unknown";
    const baseDeleteDescription = d.recurrence === "Once"
      ? `${formatLongDate(dayOf(d.startAt))} at ${timeLabel(d.startAt)}.`
      : `It repeats ${repeats[d.recurrence].toLowerCase()}.`;
    const deleteDescription = linkedRide
      ? `${baseDeleteDescription} You also have a ride booked for this appointment — cancel it in Rides separately if you no longer need it.`
      : baseDeleteDescription;
    const goToRides = can({ type: "visit", destination: "Rides" }) ? () => {
      const offsetMin = Math.round((d.startAt - now) / 60_000);
      const pickup = pickupFor("ArriveBy", care.rides.clock + offsetMin, 20, checkInLeadFor("MedicalAppointment"), boardingBufferFor(care.rides.mobility), care.rides.clock);
      const whenMin = Math.max(care.rides.clock + 20, pickup);
      void careActions.run((c) => c.setRideBookingDraft({
        destination: d.location || d.title,
        calendarRef,
        purpose: "MedicalAppointment",
        whenMin,
      })).then(() => send({ type: "visit", destination: "Rides" }));
    } : undefined;
    return (
      <>
        <CalendarApp {...emptyBrowsing} {...closeProps} view="detail" onBack={offer(open, { type: "backToCalendar" })}
          event={{
            title: d.title, when: `${formatLongDate(dayOf(d.startAt))} · ${span(d)}`, where: d.location || undefined, who: d.participant || undefined,
            reminder: reminderLine(d), repeat: repeatLines[d.recurrence], note: d.notes || undefined,
            gettingThere: isAppointment ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3 text-body-lg font-bold text-foreground">
                  <Car size={24} strokeWidth={2} className="text-primary" aria-hidden />
                  <span>Getting there</span>
                  {linkedRide ? <span className="text-body font-semibold text-ok">{linkedRide}</span> : null}
                </div>
                {movedRide ? (
                  <Button variant="tinted" size="pill" onClick={fire({ type: "visit", destination: "Rides" })}
                    data-story='spec/concierge/ridePlanning.md, "Story: The appointment moved"' data-quint="mayNoLongerFit">
                    Appointment changed · Check ride
                  </Button>
                ) : waitingRide ? (
                  <Button variant="tinted" size="pill" onClick={fire({ type: "visit", destination: "Rides" })}
                    data-story='spec/concierge/ridePlanning.md, "Story: See my ride on Home and on my calendar"' data-quint="rideForEvent">
                    Check ride in Rides
                  </Button>
                ) : !linkedRide ? (
                  <>
                    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Getting there">
                      {gettingOptions.map((opt) => {
                        const selected = chosenWay === opt.value;
                        return (
                          <Button
                            key={opt.value}
                            role="radio"
                            aria-checked={selected}
                            variant="tinted"
                            size="pill"
                            className={selected ? "ring-2 ring-primary" : undefined}
                            data-story='spec/app/calendar.md, "Story: Get to an appointment"' data-quint="chooseGettingThere"
                            onClick={() => chooseGettingThere(choiceKey, opt.value)}
                          >
                            {opt.label}
                          </Button>
                        );
                      })}
                    </div>
                    {needsRide ? (
                      <div>
                        <Button variant="prominent" size="pill" onClick={goToRides}
                          data-story='spec/app/calendar.md, "Story: Get to an appointment"' data-quint="offersRide">
                          <Car size={20} aria-hidden />
                          Get a ride
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : undefined,
            notice: entry.storageError === "ChangedElsewhere" ? `${calendarName} has a newer version of this appointment, so the tablet didn’t change it. This is how it is now.` : undefined,
            onEdit: actions && editingPlan(open.state, id) ? () => actions.edit(open.key, id) : undefined, onDelete: offer(open, { type: "requestDeletion" }),
            // spec/app/handoffs.md, "Story: Start paying a bill from the bill itself"
            bill: openBillOffered(open.state) ? {
              company: d.title, site: site(entry.identity.billOrigin), status: <PaymentStatusBadge status={status} />,
              openAction: commitment && offersHelpToPay(source, commitment) ? (
                <Button variant="prominent" size="pill"
                  data-story='spec/app/handoffs.md, "Story: Start paying a bill from the bill itself"' data-quint="offersHelpToPay"
                  onClick={() => void runtime.runPromise(Effect.flatMap(Handoffs, (h) => h.openFromCalendar(open.state)))}>
                  Help me pay this bill
                </Button>
              ) : undefined,
            } : undefined,
          }} />
        <CalendarDeleteDialog open={deletion !== "NoDeletion"} title={`Delete ${d.title}?`}
          description={deleteDescription}
          repeating={d.recurrence !== "Once"} pending={deletion === "DeletionPending"}
          error={deletion === "DeletionFailed" ? "This wasn’t deleted. Choose again to try again." : undefined}
          onOpenChange={(opened) => { if (!opened) offer(open, { type: "keepOccurrence" })?.(); }}
          onKeep={offer(open, { type: "keepOccurrence" })}
          onDelete={(scope) => offer(open, { type: "approveDeletion", scope: scope === "series" ? "EntireSeries" : "ThisOccurrence" })?.()} />
      </>
    );
  }

  const go = (kind: Parameters<typeof navigation>[1], chosen = today) => offer(lead, { type: "navigate", report: navigation(w, kind, chosen) });
  const selected = w.selectedDay;
  const connect = fire({ type: "chooseSettingsPage", page: "EmailCalendarSettings" });
  const addOn = Math.max(selected, today);
  const guide = note?.row ? { kind: "confirm" as const, targetId: note.row } : graceGuide(eventRow);
  const buckets = browsingData?.buckets;

  return (
    <CalendarApp
      view={w.mode === "MonthView" ? "month" : "week"}
      banner={connectBanner(registry) ? (
        <Banner tone="dark" icon={<CalendarGlyph name="calendar" size={26} strokeWidth={2} />} title="Connect your email to keep your calendar up to date"
          line="Appointments from your email show up here automatically."
          actions={connect && <BannerButton onClick={connect}>Connect email</BannerButton>}
          onDismiss={canAccount({ type: "dismissBanner" }) ? () => void sendAccount({ type: "dismissBanner" }) : undefined} />
      ) : undefined}
      {...calendarGrid(w, today, (from) => buckets?.get(from)?.[0]?.details ?? family.find((e) => dayOf(e.at) === from), go)}
      dayEvents={browsingData?.dayEvents ?? []}
      daySummary={<><CalendarReminderRow selected={selected} today={today} />{dialog}</>}
      upcoming={browsingData?.upcomingEvents ?? []}
      onOpenEvent={(id) => {
        if (id.startsWith("companion/")) return showFamily(id);
        const [key, ...rest] = id.split("/");
        const box = views.find((v) => v.key === Number(key));
        if (box) offer(box, { type: "openOccurrence", id: rest.join("/") })?.();
      }}
      onToday={go("Today")}
      onAdd={actions && lead.can(adding(lead.state, addOn, "tablet-new")) ? () => actions.add(addOn) : undefined}
      guide={guide}
      {...closeProps}
    />
  );
}

const emptyChoices: { value: string; label: string }[] = [];

type LocalField = { readonly value: string; readonly source: string; readonly inflight: number };

function reconcileField(local: LocalField | undefined, remote: string): { value: string; next: LocalField | undefined } {
  if (!local) return { value: remote, next: undefined };
  if (local.inflight > 0) return { value: local.value, next: local };
  if (remote === local.value.trim()) {
    return { value: local.value, next: local.value === remote ? undefined : local.source === remote ? local : { value: local.value, source: remote, inflight: 0 } };
  }
  if (remote === local.source) return { value: local.value, next: local };
  return { value: remote, next: undefined };
}

function Form({ box, entry, today, closeProps, uncertain }: {
  box: CalendarInstance;
  entry: Entry;
  today: number;
  closeProps: Covered & { onClose?: () => void; closeLabel: string };
  uncertain: boolean;
}) {
  const runtime = useRuntime();
  const { owner, calendarId, occurrenceId: id } = entry.identity;
  const d = entry.draft;
  const [titleDraft, setTitleDraft] = useState<LocalField>();
  const [whereDraft, setWhereDraft] = useState<LocalField>();
  const resolvedTitle = reconcileField(titleDraft, d.title);
  if (resolvedTitle.next !== titleDraft) setTitleDraft(resolvedTitle.next);
  const resolvedWhere = reconcileField(whereDraft, d.location);
  if (resolvedWhere.next !== whereDraft) setWhereDraft(resolvedWhere.next);
  const title = resolvedTitle.value;
  const where = resolvedWhere.value;
  const pick = shownPicker(box.state);
  const toggle = (picker: FormPicker) => (opened: boolean) => offer(box, { type: opened ? "showPicker" : "hidePicker", picker })?.();
  const startingAt = (startAt: number) => ({ startAt, endAt: startAt + d.endAt - d.startAt });
  const sendChange = (next: Partial<EntryDetails>) => {
    const details = { ...d, title: title.trim(), location: where.trim(), ...next };
    const recurring = details.recurrence !== "Once";
    const event: CalendarEvent = {
      type: "changeOccurrence", id,
      command: { tag: "ChangeDetails", details: { ...details, seriesId: entry.committed.seriesId || (recurring ? d.seriesId || id : "") } },
    };
    return box.can(event) ? box.send(event) : undefined;
  };
  const change = (next: Partial<EntryDetails>) => { void sendChange(next); };
  const editText = (
    typed: string,
    remote: string,
    setField: typeof setTitleDraft,
    patch: Partial<EntryDetails>,
  ) => {
    const sending = sendChange(patch);
    if (!sending) return;
    setField((prev) => ({ value: typed, source: prev?.source ?? remote, inflight: (prev?.inflight ?? 0) + 1 }));
    void sending.then((exit) => {
      setField((prev) => {
        if (!prev) return undefined;
        const inflight = Math.max(0, prev.inflight - 1);
        if (inflight === 0 && !Exit.isSuccess(exit)) return undefined;
        return { ...prev, inflight };
      });
    });
  };
  const approve: CalendarEvent = { type: "changeOccurrence", id, command: { tag: "ApproveEntry", revision: entry.revision } };
  const minutes = minutesOf(d.startAt);
  const chosenDay = dayOf(d.startAt);
  const committedStartAt = entry.hasSaved ? entry.committed.startAt : undefined;
  const startOn = (day: number, minute: number) => {
    if (dayOf(d.startAt) === day && minutesOf(d.startAt) === minute) return d.startAt;
    if (committedStartAt !== undefined && dayOf(committedStartAt) === day && minutesOf(committedStartAt) === minute) return committedStartAt;
    const candidate = instant(day, minute);
    if (minutesOf(candidate) === minute) return candidate;
    return instant(day, minute + 60);
  };

  const dayChoices = useMemo(() => {
    if (pick !== "DayPicker") return emptyChoices;
    const keptDays = committedStartAt !== undefined ? [dayOf(d.startAt), dayOf(committedStartAt)] : [dayOf(d.startAt)];
    const days = withKept(Array.from({ length: 21 }, (_, i) => today + i), keptDays);
    return days.map((n) => {
      const long = formatLongDate(n);
      const rel = formatRelative(n, today);
      return { value: String(n), label: rel === long ? long : `${rel} · ${shortMonthDay(n)}` };
    });
  }, [pick, today, d.startAt, committedStartAt]);

  const timeChoices = useMemo(() => {
    if (pick !== "TimePicker") return emptyChoices;
    const keptMinutes = committedStartAt !== undefined ? [minutesOf(d.startAt), minutesOf(committedStartAt)] : [minutesOf(d.startAt)];
    return withKept(Array.from({ length: 25 }, (_, i) => 7 * 60 + 30 * i), keptMinutes).flatMap((minute) => {
      const at = dayOf(d.startAt) === chosenDay && minutesOf(d.startAt) === minute
        ? d.startAt
        : committedStartAt !== undefined && dayOf(committedStartAt) === chosenDay && minutesOf(committedStartAt) === minute
          ? committedStartAt
          : instant(chosenDay, minute);
      return minutesOf(at) === minute ? [{ value: String(at), label: timeLabel(at) }] : [];
    });
  }, [pick, chosenDay, d.startAt, committedStartAt]);

  const repeatable = keepsRepetition(box.state) ? formRepeats : [entry.hasSaved ? entry.committed.recurrence : "Once"];
  const leads = withKept(reminders.map(([, at]) => at), [entry.committed, d].filter((r) => r.reminderEnabled).map((r) => r.leadTime)).reverse();
  const back = offer(box, { type: "changeOccurrence", id, command: { tag: "CancelEditing" } });
  const checkCalendar = () => void runtime.runPromise(Effect.flatMap(CalendarNews, (news) => news.openRecoveredSaveList(owner, calendarId)));
  return (
    <CalendarApp {...emptyBrowsing} {...closeProps} view="form" onBack={uncertain && back ? checkCalendar : back}
      canSave={!uncertain && box.can(approve)} onSave={uncertain ? undefined : offer(box, approve)}
      saveStatus={uncertain ? "failed" : entry.approvedRevision !== -1 ? "saving" : entry.storageError === "SaveFailure" ? "failed" : undefined}
      saveError={uncertain ? "This appointment may already be saved. Go back to Calendar to check." : undefined}
      form={{
        heading: entry.hasSaved ? "Edit appointment" : "New appointment",
        title, onTitleChange: (typed) => editText(typed, d.title, setTitleDraft, { title: typed.trim() }),
        where, onWhereChange: (typed) => editText(typed, d.location, setWhereDraft, { location: typed.trim() }),
        day: {
          value: formatLongDate(chosenDay), selected: String(chosenDay), open: pick === "DayPicker",
          onOpenChange: toggle("DayPicker"),
          choices: dayChoices,
          onPick: (n) => { toggle("DayPicker")(false); change(startingAt(startOn(Number(n), minutes))); },
        },
        time: {
          value: span(d), selected: String(d.startAt), open: pick === "TimePicker", onOpenChange: toggle("TimePicker"),
          choices: timeChoices,
          onPick: (at) => { toggle("TimePicker")(false); change(startingAt(Number(at))); },
        },
        repeat: { options: repeatable.map((r) => repeats[r]), value: repeats[d.recurrence], onChange: (v) => change({ recurrence: repeatable.find((r) => repeats[r] === v) ?? "Once" }) },
        remind: {
          options: ["No", ...leads.map(leadLabel)], value: d.reminderEnabled ? leadLabel(d.leadTime) : "No",
          onChange: (v) => { const at = leads.find((l) => leadLabel(l) === v); change({ reminderEnabled: at !== undefined, leadTime: at ?? 0 }); },
        },
        important: { checked: d.important, onCheckedChange: (important) => change({ important }) },
      }} />
  );
}
