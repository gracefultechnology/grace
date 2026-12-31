// spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/setup.md, "An enrolled tablet offers one sign-in to update mail and calendar access"; spec/app/email.md, "Story: Read an email and its original attachment"; spec/app/email.md, "Story: Write or reply and confirm before sending"; spec/app/files.md, "A file that cannot be added says why in one plain line"
import { Alert, BrowserDialog, BrowserDialogText, Button, CalendarEventRow, CalendarMonth, CalendarNav, CalendarWeekStrip, EmptyState, Input, MailAttachment, MailFolderNav, MailLink, MailMessageRow, PageHeading, PageText, RetryNotice, SearchField, SegmentedControl, Textarea } from "@repo/ui";
import { Effect, Exit } from "effect";
import { type ReactNode, useMemo, useState, useTransition } from "react";
import type { Recurrence } from "../gen/app__calendar.ts";
import { emptyContent, initial as initialMailbox, step as stepMailbox, worthPreserving, type DraftContent, type Mailbox } from "../gen/app__email.ts";
import { isRefusal, refusalLine } from "../gen/app__files.ts";
import { accountNeedAction, accountNeedWords, type GraceAccount, type Setup, tabletSignInRejected, managedReadAccountId, mayChangeManaged, mayReadManaged, maySendManagedMail, skipsMonthsWithoutItsDay } from "../gen/app__setup.ts";
import { actionableMailBody, inboxTrashVersion, keepMailDraft, localMailDraft, ManagedReads, type EventRow, type LocalMailDraft, type MailReply, type ManagedFolder, type ManagedSnapshot, type ManagedWrite, type AppointmentChange, type ReadView } from "./managedReads.vibe";
import { messageLinkParts } from "./messageLinks.vibe";
import { calendarGrid } from "./calendarDisplay.ts";
import { CalendarReminderRow } from "./Calendar.tsx";
import { EmailBill } from "./EmailBill.tsx";
import { useFamilyCalendar } from "./useFamilyCalendar.tsx";
import { navigation } from "./calendar.vibe";
import { createDayStarts, dayOf, instant, shownDays } from "./calendarWindow.vibe";
import type { Navigation } from "../gen/app__calendarView.ts";
import { webOrigin } from "./graceAccount.vibe";
import { NoticeHost } from "./notices.vibe";
import { senderName, useCalendar, useCalendarActions, useManagedReadsSnapshot, useRuntime, useSetupSelector } from "./useApp.ts";

const calendarDay = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const clock = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const reviewedClock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

function day(value: string) {
  return calendarDay.format(new Date(value.length === 10 ? `${value}T12:00:00` : value));
}

function start(event: EventRow) {
  return event.isAllDay ? "All day" : clock.format(new Date(event.startAt));
}

function draftContentOf(draft: LocalMailDraft): DraftContent {
  return { ...emptyContent, to: draft.recipient, subject: draft.subject, body: draft.text };
}

function initManagedMailbox(accountId: string, email: string, saved: LocalMailDraft, open: boolean): Mailbox {
  let box = stepMailbox(initialMailbox, { type: "connect", owner: accountId, provider: "google", account: email }, "MailUser");
  box = stepMailbox(box, { type: "authorize", generation: box.generation, verified: true, readGranted: true, sendGranted: true }, "MailConnector");
  const content = draftContentOf(saved);
  if (saved.operationId && content.to !== "") {
    box = stepMailbox(box, { type: "startDraft", reply: false }, "MailUser");
    box = stepMailbox(box, { type: "editDraft", content }, "MailUser");
    box = stepMailbox(box, { type: "reviewDraft" }, "MailUser");
    box = stepMailbox(box, { type: "approveDraft", revision: box.revision }, "MailUser");
    box = stepMailbox(box, { type: "sendDraft", operationId: saved.operationId, recipientValid: true, persisted: true }, "MailHost");
    return stepMailbox(box, { type: "sendResult", operationId: saved.operationId, resultStatus: "SendUnknown", evidence: "", persisted: false }, "MailConnector");
  }
  if (open) {
    box = stepMailbox(box, { type: "startDraft", reply: false }, "MailUser");
    return stepMailbox(box, { type: "editDraft", content }, "MailUser");
  }
  if (saved.recipient !== "" || saved.subject !== "" || saved.text !== "") {
    box = stepMailbox(box, { type: "startDraft", reply: false }, "MailUser");
    box = stepMailbox(box, { type: "editDraft", content }, "MailUser");
    if (worthPreserving(box)) {
      box = stepMailbox(box, { type: "preserveDraft", draftId: "managed-draft" }, "MailUser");
      return stepMailbox(box, { type: "draftStoreResult", draftId: box.draftId, revision: box.storedRevision, request: box.draftRequest, persisted: true }, "MailHost");
    }
    return stepMailbox(box, { type: "closeEmptyComposer" }, "MailUser");
  }
  return box;
}

function MailDraft({ accountId, email, grant, reply, open, onEditing }: {
  accountId: string; email: string; grant: string; open?: boolean; onEditing?: (active: boolean) => Promise<void>; reply?: MailReply & { source: string };
}) {
  const runtime = useRuntime();
  const envelope = reply ? { recipient: reply.recipient, subject: reply.subject } : { recipient: "", subject: "" };
  const readSaved = () => {
    const saved = runtime.runSync(localMailDraft(accountId, email, reply?.source));
    return reply && !saved.operationId ? { ...saved, ...envelope } : saved;
  };
  const [initialSaved] = useState(readSaved);
  const [mailbox, setMailbox] = useState<Mailbox>(() => initManagedMailbox(accountId, email, initialSaved, Boolean(open)));
  const [approvedGrant, setApprovedGrant] = useState<string | undefined>(initialSaved.grant);
  const [pending, startTransition] = useTransition();
  const [saveFailed, setSaveFailed] = useState(false);
  const update = (patch: Partial<LocalMailDraft>) => {
    const nextDraft: LocalMailDraft = {
      recipient: patch.recipient ?? mailbox.draft.to,
      subject: patch.subject ?? mailbox.draft.subject,
      text: patch.text ?? mailbox.draft.body,
    };
    const edited = stepMailbox(mailbox, { type: "editDraft", content: draftContentOf(nextDraft) }, "MailUser");
    const persisted = Exit.isSuccess(runtime.runSyncExit(keepMailDraft(accountId, email, nextDraft, reply?.source)));
    setSaveFailed(!persisted);
    if (!persisted && worthPreserving(edited)) {
      const saving = stepMailbox(edited, { type: "preserveDraft", draftId: edited.draftId || "managed-draft" }, "MailUser");
      setMailbox(stepMailbox(saving, { type: "draftStoreResult", draftId: saving.draftId, revision: saving.storedRevision, request: saving.draftRequest, persisted: false }, "MailHost"));
    } else {
      setMailbox(edited);
    }
  };
  const setNoticeReviewing = (reviewing: boolean) => {
    runtime.runFork(Effect.flatMap(Effect.service(NoticeHost), (host) => host.setManagedReviewing(reviewing)));
  };
  const send = (checkOnly: boolean) => startTransition(async () => {
    let current = mailbox;
    let opId = current.operationId;
    let opGrant = approvedGrant;
    if (!checkOnly) {
      opId = crypto.randomUUID();
      opGrant = grant;
      const approved = stepMailbox(current, { type: "approveDraft", revision: current.revision }, "MailUser");
      current = stepMailbox(approved, { type: "sendDraft", operationId: opId, recipientValid: true, persisted: true }, "MailHost");
      setApprovedGrant(opGrant);
      setMailbox(current);
      setNoticeReviewing(true);
    }
    const payload: LocalMailDraft = {
      recipient: current.draft.to,
      subject: current.draft.subject,
      text: current.draft.body,
      operationId: opId,
      grant: opGrant,
    };
    const result = await runtime.runPromiseExit(
      Effect.flatMap(ManagedReads, (reads) => reads.sendMail({ accountId, email, grant, draft: payload, checkOnly, replyTo: reply?.source })),
    );
    setNoticeReviewing(false);
    const answer = Exit.isSuccess(result) ? result.value : "unknown";
    if (answer === "sent") {
      await onEditing?.(false);
      setSaveFailed(false);
      setApprovedGrant(undefined);
      setMailbox((box) => stepMailbox(box, { type: "sendResult", operationId: opId, resultStatus: "Sent", evidence: opId, persisted: true }, "MailConnector"));
    } else if (answer === "notSent") {
      setApprovedGrant(undefined);
      setMailbox((box) => {
        const failed = stepMailbox(box, { type: "sendResult", operationId: opId, resultStatus: "SendFailed", evidence: "refused", persisted: true }, "MailConnector");
        return stepMailbox(failed, { type: "editDraft", content: failed.draft }, "MailUser");
      });
    } else {
      setMailbox((box) => stepMailbox(box, { type: "sendResult", operationId: opId, resultStatus: "SendUnknown", evidence: "", persisted: false }, "MailConnector"));
    }
  });
  const clear = () => startTransition(async () => {
    const nothing: LocalMailDraft = { recipient: "", subject: "", text: "" };
    await runtime.runPromiseExit(keepMailDraft(accountId, email, null, reply?.source));
    await onEditing?.(false);
    setSaveFailed(false);
    setApprovedGrant(undefined);
    setMailbox(initManagedMailbox(accountId, email, nothing, false));
  });
  const edit = (opened: boolean) => startTransition(async () => {
    await onEditing?.(opened);
    if (opened) {
      const content = saveFailed ? mailbox.draft : draftContentOf(readSaved());
      setMailbox((box) => {
        const started = stepMailbox(box, { type: "startDraft", reply: false }, "MailUser");
        return stepMailbox(started, { type: "editDraft", content }, "MailUser");
      });
    } else {
      setMailbox((box) => {
        if (worthPreserving(box)) {
          const saving = stepMailbox(box, { type: "preserveDraft", draftId: box.draftId || "managed-draft" }, "MailUser");
          return stepMailbox(saving, { type: "draftStoreResult", draftId: saving.draftId, revision: saving.storedRevision, request: saving.draftRequest, persisted: true }, "MailHost");
        }
        return stepMailbox(box, { type: "closeEmptyComposer" }, "MailUser");
      });
    }
  });
  if (!mailbox.composeVisible) {
    const savedLocal = mailbox.sendStatus === "Sent" ? undefined : readSaved();
    const hasDraft = mailbox.sendStatus !== "Sent" && (
      mailbox.draft.body !== "" ||
      (!reply && (mailbox.draft.to !== "" || mailbox.draft.subject !== "")) ||
      Boolean(savedLocal && (savedLocal.text !== "" || (!reply && (savedLocal.recipient !== "" || savedLocal.subject !== ""))))
    );
    return <div className="flex flex-col items-start gap-3">
      {mailbox.sendStatus === "Sent" && <PageText role="status">Gmail accepted your email.</PageText>}
      <Button variant="prominent" size="pill" onClick={() => edit(true)}>
        {hasDraft ? "Continue draft" : reply ? "Reply" : "New email"}
      </Button>
    </div>;
  }
  if (mailbox.sendStatus === "Composing") return <form className="flex flex-col gap-3" onSubmit={(event) => {
    event.preventDefault();
    setNoticeReviewing(true);
    setMailbox((box) => stepMailbox(box, { type: "reviewDraft" }, "MailUser"));
  }}>
    <PageHeading>{reply ? "Reply" : "New email"}</PageHeading>
    {reply ? <><PageText>To {mailbox.draft.to}</PageText><PageText>Subject {mailbox.draft.subject || "No subject"}</PageText></> : <>
    <label>To<Input type="email" required maxLength={254} value={mailbox.draft.to} onChange={(event) => update({ recipient: event.target.value })} /></label>
    <label>Subject<Input maxLength={120} value={mailbox.draft.subject} onChange={(event) => update({ subject: event.target.value })} /></label>
    </>}
    <label>Message<Textarea required maxLength={8192} value={mailbox.draft.body}
      onChange={(event) => update({ text: event.target.value })} /></label>
    {mailbox.sendEvidence !== "" && <RetryNotice role="alert">This email wasn’t sent.</RetryNotice>}
    {(saveFailed || mailbox.draftStorage === "DraftStoreFailed") && <RetryNotice role="alert">This browser couldn’t keep the draft.</RetryNotice>}
    <div className="flex gap-3">
      <Button type="button" variant="tinted" size="pill" onClick={() => edit(false)}>Close draft</Button>
      <Button type="submit" variant="prominent" size="pill" disabled={!mailbox.draft.body.trim()}>Review email</Button>
    </div>
  </form>;
  const reviewing = mailbox.sendStatus === "Reviewing" || mailbox.sendStatus === "Sending";
  return <section className="flex flex-col gap-3" aria-busy={pending || undefined}>
    <PageHeading>{reviewing ? "Review your email" : "Check Sent in Gmail"}</PageHeading>
    <PageText>To {mailbox.draft.to}</PageText>
    <PageText>Subject {mailbox.draft.subject || "No subject"}</PageText>
    <PageText className="whitespace-pre-wrap break-words">{mailbox.draft.body}</PageText>
    {reviewing ? (
      <div className="flex gap-3">
        <Button variant="tinted" size="pill" disabled={pending} onClick={() => {
          setNoticeReviewing(false);
          setMailbox((box) => stepMailbox(box, { type: "editDraft", content: box.draft }, "MailUser"));
        }}>Edit draft</Button>
        <Button
          variant="prominent"
          size="pill"
          loading={pending}
          data-story='spec/app/setup.md, "Story: Read the Google mail and calendar I connected"'
          data-quint="maySendManagedMail"
          data-tablet-only="true"
          onClick={() => send(false)}
        >
          Confirm and send
        </Button>
      </div>
    ) : <>
      <RetryNotice role="status">Grace couldn’t confirm whether Gmail accepted this email. Check Sent before sending another copy.</RetryNotice>
      {approvedGrant === grant && <Button variant="tinted" size="pill" loading={pending} onClick={() => send(true)}>Check send status</Button>}
      <Button variant="tinted" size="pill" disabled={pending} onClick={clear}>I checked Sent. Clear this draft</Button>
    </>}
  </section>;
}

type AppointmentDraft = { title: string; start: string; end: string; location: string };
const repeatLabels = { Once: "Never", Daily: "Every day", OnDays: "Some days", Weekly: "Every week", Monthly: "Every month" } satisfies Record<Recurrence, string>;
const repeatOptions = Object.entries(repeatLabels).filter(([value]) => value !== "Daily" && value !== "OnDays").map(([value, label]) => ({ value, label }));

function dateInput(time: Date) {
  return new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function AppointmentEditor({ event, selectedDay, seriesFor, proposal, reviewing, review, write, pending, close }: {
  event?: EventRow;
  selectedDay: number;
  seriesFor?: string;
  proposal?: { title: string; start: string; location: string; repeat: Recurrence };
  reviewing?: AppointmentChange;
  review: (change?: AppointmentChange) => void;
  write: (command: ManagedWrite) => void;
  pending: boolean;
  close: () => void;
}) {
  const allDay = event?.isAllDay === true;
  const [draft, setDraft] = useState<AppointmentDraft>(() => {
    const fresh = Math.max(Date.now(), instant(selectedDay, 10 * 60));
    if (allDay && event) {
      const spanDays = Math.max(86_400_000, Date.parse(event.endAt) - Date.parse(event.startAt));
      const proposalStart = proposal ? proposal.start.slice(0, 10) : event.startAt;
      const proposalEnd = proposal
        ? new Date(Date.parse(`${proposalStart}T00:00:00Z`) + spanDays).toISOString().slice(0, 10)
        : event.endAt;
      return {
        title: proposal?.title ?? event.title,
        start: proposalStart,
        end: proposalEnd,
        location: proposal?.location ?? event.location,
      };
    }
    return {
      title: proposal?.title ?? event?.title ?? "",
      start: proposal?.start ?? dateInput(new Date(event?.startAt ?? fresh)),
      end: proposal
        ? dateInput(new Date(new Date(proposal.start).getTime() + (event ? Date.parse(event.endAt) - Date.parse(event.startAt) : 3600000)))
        : dateInput(new Date(event?.endAt ?? fresh + 3600000)),
      location: proposal?.location ?? event?.location ?? "",
    };
  });
  const [repeat, setRepeat] = useState<Recurrence>(proposal?.repeat ?? "Once");
  const [timeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const update = (field: keyof AppointmentDraft, value: string) => setDraft((previous) => ({ ...previous, [field]: value }));
  const startDate = new Date(draft.start);
  const endDate = new Date(draft.end);
  const shifted = !allDay && endDate > startDate && (dateInput(startDate) !== draft.start || dateInput(endDate) !== draft.end);
  const valid = draft.title.trim() !== "" && endDate > startDate && !shifted;
  const reviewSave = () => {
    const nextUpdate = { title: draft.title, location: draft.location, startAt: allDay ? draft.start : startDate.toISOString(),
      endAt: allDay ? draft.end : endDate.toISOString(), ...(allDay ? { allDay } : {}) };
    if (event?.etag) review({ kind: "appointment", action: "update", id: event.externalId, version: event.etag, seriesFor, event: nextUpdate });
    else if (!event) review({ kind: "appointment", action: "create", event: {
      ...nextUpdate, ...(repeat === "Once" ? {} : { repeat: { frequency: repeat, timeZone } }),
    } });
  };
  if (reviewing) {
    const removing = reviewing.action === "delete";
    const shown = reviewing.action === "delete" ? event : reviewing.event;
    const repeats = reviewing.action === "create" ? reviewing.event.repeat : undefined;
    const reviewedStart = new Date(shown?.startAt ?? "");
    return <section className="flex flex-col items-start gap-3" aria-busy={pending || undefined}>
      <PageHeading>{removing ? "Remove this appointment?" : "Review your appointment"}</PageHeading>
      {reviewing.action !== "create" && reviewing.seriesFor && <PageText>Entire series</PageText>}
      {reviewing.action !== "create" && reviewing.seriesFor && event?.timezone && <PageText tone="secondary">Series time zone {event.timezone}</PageText>}
      {repeats && <PageText>{repeatLabels[repeats.frequency]} · {repeats.timeZone}</PageText>}
      {repeats && skipsMonthsWithoutItsDay(repeats.frequency, reviewedStart.getDate()) && <PageText>Months without day {reviewedStart.getDate()} are skipped.</PageText>}
      <PageText>{shown?.title}</PageText>
      {removing && event ? <PageText>{day(event.startAt)} · {event.isAllDay ? "All day" : clock.format(new Date(event.startAt))}</PageText>
        : reviewing.action !== "delete" && (reviewing.event.allDay ? <PageText>{day(reviewing.event.startAt)} · All day, ends before {day(reviewing.event.endAt)}</PageText>
          : <PageText>{day(reviewing.event.startAt)} · {reviewedClock.format(reviewedStart)} to {day(reviewing.event.endAt)} · {reviewedClock.format(new Date(reviewing.event.endAt))}</PageText>)}
      <PageText>{shown?.location}</PageText>
      <div className="flex flex-wrap gap-3">
        <Button variant="tinted" size="pill" disabled={pending} onClick={() => review(undefined)}>Back</Button>
        <Button data-tablet-only="true" variant={removing ? "tinted-warn" : "prominent"} size="pill" loading={pending} onClick={() => write(reviewing)}>
          {removing ? "Confirm removal" : "Confirm appointment"}
        </Button>
      </div>
    </section>;
  }
  return <form className="flex flex-col items-start gap-3" onSubmit={(e) => {
    e.preventDefault();
    if (valid) reviewSave();
  }}>
    <PageHeading>{seriesFor ? "Edit entire series" : event ? "Edit appointment" : "New appointment"}</PageHeading>
    <label>Title<Input required maxLength={160} value={draft.title} onChange={(e) => update("title", e.target.value)} /></label>
    <label>Start<Input type={allDay ? "date" : "datetime-local"} required value={draft.start} onChange={(e) => update("start", e.target.value)} /></label>
    <label>{allDay ? "Ends before" : "End"}<Input type={allDay ? "date" : "datetime-local"} required min={draft.start} value={draft.end} onChange={(e) => update("end", e.target.value)} /></label>
    {shifted && <PageText role="status">The clock changes at that time. Choose another start or end time.</PageText>}
    <label>Location<Input maxLength={320} value={draft.location} onChange={(e) => update("location", e.target.value)} /></label>
    {!event && <fieldset><legend>Repeats</legend><SegmentedControl aria-label="Repeats" size="sm" options={repeatOptions} value={repeat}
      onValueChange={(value) => { if (value === "Once" || value === "Weekly" || value === "Monthly") setRepeat(value); }} /></fieldset>}
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="tinted" size="pill" onClick={close}>Cancel</Button>
      {event?.etag && <Button type="button" variant="tinted-warn" size="pill" onClick={() => {
        if (event.etag) review({ kind: "appointment", action: "delete", id: event.externalId, version: event.etag, seriesFor });
      }}>Remove appointment</Button>}
      <Button type="submit" variant="prominent" size="pill" disabled={!valid}>Review appointment</Button>
    </div>
  </form>;
}

const folderNames: Record<ManagedFolder, string> = { inbox: "Inbox", sent: "Sent", drafts: "Drafts", trash: "Trash" };

function FolderList({ mail, choose, open, busy, children }: {
  mail: Extract<ManagedSnapshot, { kind: "mail" }>;
  choose: (folder: ManagedFolder, search: string) => void;
  open: (id: string) => void;
  busy: boolean;
  children: ReactNode;
}) {
  const [search, setSearch] = useState(mail.search);
  const formattedRows = useMemo(() => mail.rows.map((row) => ({
    row,
    time: day(row.receivedAt),
  })), [mail.rows]);
  return <section data-sensitive="true" className="grid gap-4 md:grid-cols-[minmax(10rem,15rem)_1fr]">
    <MailFolderNav folder={mail.folder} counts={mail.counts && { inbox: mail.counts.inboxUnread, drafts: mail.counts.drafts }}
      onSelect={(folder) => { if (folder !== "outbox" && folder !== mail.folder) choose(folder, ""); }} />
    <div className="flex min-w-0 flex-col gap-4" aria-busy={busy || undefined}>
      <PageHeading>{folderNames[mail.folder]}</PageHeading>
      {children}
      <SearchField label="Search email" value={search} maxLength={512} onChange={(event) => {
        const text = event.target.value;
        setSearch(text);
        choose(mail.folder, text);
      }} />
      {search === mail.search && (formattedRows.length === 0
        ? <EmptyState title={search ? "No matching emails." : mail.folder === "inbox" ? "Your inbox is empty." : "No messages in this folder."} />
        : formattedRows.map(({ row, time }) => <MailMessageRow key={row.externalId} from={{ name: senderName(row.from) }} subject={row.subject || "No subject"}
          time={time} unread={row.isUnread} onOpen={busy ? undefined : () => open(row.externalId)} />))}
    </div>
  </section>;
}

function instantOf(value: string) {
  return Date.parse(value.length === 10 ? value + "T00:00:00" : value);
}

// spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"
type AgendaRow = EventRow & { tablet?: boolean; shared?: boolean };
type ParsedEvent = { readonly row: AgendaRow; readonly startMs: number; readonly endMs: number };

function Agenda({ calendar, today, move, open, busy, children }: {
  calendar: Pick<Extract<ManagedSnapshot, { kind: "calendar" }>, "window" | "rows">;
  today: number;
  move: (kind: Navigation, day: number) => void;
  open: (id: string) => void;
  busy: boolean;
  children: ReactNode;
}) {
  const tablet = useCalendar(0);
  const actions = useCalendarActions();
  const { family, open: showFamily, dialog } = useFamilyCalendar();
  const window = tablet?.state.opened ? tablet.state.window : calendar.window;
  const selected = window.selectedDay;
  const week = window.mode === "WeekView";
  const parsed = useMemo(() => {
    const list: ParsedEvent[] = calendar.rows.map((row) => ({
      row,
      startMs: instantOf(row.startAt),
      endMs: instantOf(row.endAt),
    }));
    for (const event of family) {
      list.push({
        row: {
          externalId: event.key, title: event.title, location: event.place, description: event.author, isAllDay: false, shared: true,
          startAt: new Date(event.at).toISOString(), endAt: new Date(event.at + 1).toISOString(),
        },
        startMs: event.at, endMs: event.at + 1,
      });
    }
    for (const c of tablet?.state.entries ?? []) {
      if (!c.hasSaved || c.phase === "Deleted" || c.identity.kind === "Reminder") continue;
      const { title, location, notes, allDay, startAt, endAt } = c.committed;
      list.push({
        row: {
          externalId: c.identity.occurrenceId, title, location, description: notes, isAllDay: allDay, tablet: true,
          startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString(),
        },
        startMs: startAt, endMs: endAt,
      });
    }
    list.sort((a, b) => a.startMs - b.startMs);
    return list;
  }, [calendar.rows, tablet, family]);

  const { buckets, selectedEvents, upcomingEvents } = useMemo(() => {
    const days = shownDays(window.mode, window.anchorDay);
    const minDay = Math.min(days[0] ?? selected, selected);
    const maxDay = Math.max(days.at(-1) ?? selected, selected);
    const startOfDay = createDayStarts();
    const byDay = new Map<number, AgendaRow[]>();
    for (const item of parsed) {
      const first = Math.max(minDay, dayOf(item.startMs) - 1);
      const last = Math.min(maxDay, dayOf(Math.max(item.startMs, item.endMs - 1)) + 1);
      for (let d = first; d <= last; d++) {
        if (item.startMs < startOfDay(d + 1) && item.endMs > startOfDay(d)) {
          const group = byDay.get(d);
          if (group) group.push(item.row);
          else byDay.set(d, [item.row]);
        }
      }
    }
    const nextStart = startOfDay(selected + 1);
    const nextEnd = startOfDay(selected + 15);
    const up = week ? parsed.filter((item) => item.startMs >= nextStart && item.startMs < nextEnd).map((item) => item.row) : [];
    return { buckets: byDay, selectedEvents: byDay.get(selected) ?? [], upcomingEvents: up };
  }, [parsed, window.mode, window.anchorDay, selected, week]);

  const grid = calendarGrid(window, today, (from) => buckets.get(from)?.[0], (kind, chosen = today) => () => move(kind, chosen));
  const rows = (list: readonly AgendaRow[]) => list.map((event) => <CalendarEventRow key={`${event.shared ? "family" : event.tablet ? "tablet" : "google"}/${event.externalId}`} title={event.title || "Untitled appointment"} dayLabel={day(event.startAt)}
    startLabel={start(event)} where={event.location || undefined} tag={event.shared ? "Companion" : event.tablet ? "On this tablet" : "Google"}
    disabled={busy} onClick={() => event.shared ? showFamily(event.externalId) : event.tablet ? actions?.open(0, event.externalId, "Occurrence") : open(event.externalId)} />);
  return <section data-sensitive="true" className="flex flex-col gap-4" aria-busy={busy || undefined}>
    <div className="flex flex-wrap items-center gap-3">
      <CalendarNav {...grid.nav} mode={week ? "week" : "month"} />
      <Button variant="tinted" size="pill" onClick={() => move("Today", today)}>Today</Button>
    </div>
    {week ? <CalendarWeekStrip days={grid.week} onSelect={grid.onSelectDay} /> : <CalendarMonth {...grid.month} onSelect={grid.onSelectDay} />}
    {children}
    {dialog}
    {actions && <Button variant="tinted" size="pill" disabled={busy} onClick={() => actions.add(Math.max(today, selected))}>Add on this tablet</Button>}
    {week && <>
      <PageHeading>{grid.dayHeading}</PageHeading>
      <CalendarReminderRow selected={selected} today={today} />
      {selectedEvents.length ? rows(selectedEvents) : <PageText>No appointments this day.</PageText>}
      <PageHeading>Upcoming</PageHeading>
      {upcomingEvents.length ? rows(upcomingEvents) : <EmptyState title="No upcoming appointments." />}
    </>}
  </section>;
}

function TabletAgenda({ today, children }: { today: number; children: ReactNode }) {
  const tablet = useCalendar(0);
  if (!tablet) return children;
  const window = tablet.state.window;
  return <Agenda calendar={{ rows: [], window }} today={today} busy={false} open={() => undefined}
    move={(kind, chosen) => {
      const event = { type: "navigate", report: navigation(window, kind, chosen) } as const;
      if (tablet.can(event)) void tablet.send(event);
    }}>{children}</Agenda>;
}

type ReadCommand = Parameters<ManagedReads.Shape["send"]>[0];

function signedInMailLeaseVersion(account: GraceAccount | undefined) {
  return account?.tag === "GraceDeviceSignedIn" && account.mailLeaseUpgrade.tag === "LeaseMailReady"
    ? account.mailLeaseUpgrade.leaseVersion : undefined;
}

const selectSetup = (setup: Setup | undefined) => setup;

function dedupeAttachments<T extends { readonly partId: string; readonly name: string; readonly mimeType: string; readonly size: number }>(
  attachments: readonly T[] | undefined,
): [string, T][] {
  if (!attachments || attachments.length === 0) return [];
  const seen = new Map<string, T>();
  for (const part of attachments) seen.set(`${part.partId}|${part.name}|${part.mimeType}|${part.size}`, part);
  return Array.from(seen.entries());
}

function WaitingView({ view, reason, rejected, pending, failed, run }: {
  rejected: boolean;
  view: ReadView;
  reason: Extract<ManagedSnapshot, { kind: "waiting" }>["reason"];
  pending: boolean;
  failed: boolean;
  run: (command: ReadCommand) => void;
}) {
  if (rejected) {
    return <EmptyState title={accountNeedWords("SignInAgainNeeded")}>
      <Button variant="prominent" size="pill" loading={pending} data-story='spec/app/setup.md, "Story: Know when my Grace account needs me"' data-quint="accountNeedAction" onClick={() => run({ kind: "account" })}>{accountNeedAction("SignInAgainNeeded")}</Button>
      {failed && <RetryNotice role="alert">Grace couldn’t finish that request.</RetryNotice>}
    </EmptyState>;
  }
  if (reason === "leaseUpgrade") {
    return <EmptyState title="Sign in again to use email and calendar">
      <Button variant="prominent" size="pill" loading={pending} onClick={() => run({ kind: "account" })}>Go to Account</Button>
    </EmptyState>;
  }
  if (reason === "native") {
    return <EmptyState title={view === "Email" ? "Google mail isn’t available right now" : "Google Calendar isn’t available right now"}>
      <Button variant="prominent" size="pill" loading={pending} onClick={() => run({ kind: "refresh" })}>Check again</Button>
      {view === "Calendar" && <Button variant="tinted" size="pill" disabled={pending}
        onClick={() => run({ kind: "enableReminders" })}>Allow tablet reminders</Button>}
      {failed && <RetryNotice role="alert">Grace couldn’t finish that request.</RetryNotice>}
    </EmptyState>;
  }
  if (reason === "connectorUnavailable") {
    return <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>
      {view === "Email" ? "Google mail isn’t available right now" : "Google Calendar isn’t available right now"}
    </RetryNotice>;
  }
  if (reason === "unavailable") {
    return <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>Grace couldn’t check your account.</RetryNotice>;
  }
  const title = reason === "mismatch" ? "Sign in with the Grace account on your tablet" :
    reason === "signedOut" ? "Sign in to Grace" : view === "Email" ? "Connect Google mail" : "Connect Google Calendar";
  return <EmptyState title={title}><Button variant="prominent" size="pill" disabled={pending}
    onClick={() => run({ kind: "account" })}>{reason === "connect" ? "Go to Email & calendar" : "Go to Account"}</Button></EmptyState>;
}

export function ManagedRead({ view, today }: { view: ReadView; today: number }) {
  const runtime = useRuntime();
  const account = useSetupSelector(selectSetup);
  const [failed, setFailed] = useState<{ key: string; text: string; retry?: Extract<ReadCommand, { kind: "mailFolder" }> }>();
  const [pending, startTransition] = useTransition();
  const [editor, setEditor] = useState<{ key: string; event?: EventRow; seriesFor?: string }>();
  const [writeNotice, setWriteNotice] = useState<{ key: string; text: string; undoOf?: string }>();
  const snapshot = useManagedReadsSnapshot();

  const selectedMail = snapshot.kind === "mail" ? snapshot.selected : undefined;
  const mailBodyParts = useMemo(
    () => (selectedMail?.bodyTextAvailable ? messageLinkParts(selectedMail.bodyText) : undefined),
    [selectedMail],
  );
  const billMail = useMemo(() => {
    const read = actionableMailBody(selectedMail);
    return read && { ref: `${read.accountId}/${read.message.externalId}`, from: read.message.from, fromAddress: read.message.fromEmail ?? "", subject: read.message.subject,
      body: read.bodyText, spam: read.message.labels?.includes("SPAM") === true, authentication: read.authenticationResults };
  }, [selectedMail]);
  const uniqueAttachments = useMemo(() => dedupeAttachments(selectedMail?.attachments), [selectedMail]);

  const person = account?.graceAccount;
  const signedIn = person?.tag === "GraceSignedIn" ? person : undefined;
  const authorized = account !== undefined && mayReadManaged(account.graceAccount, account.googleLink, view === "Email" ? "ManagedEmail" : "ManagedCalendar");
  const leaseVersion = signedInMailLeaseVersion(person);

  const link = account?.googleLink;
  const grant = link?.tag === "GoogleLinkConnected" ? link.grant : "";
  const accountId = person ? managedReadAccountId(person) : "";
  const projection = `${view}|${accountId}|${grant}|${leaseVersion ?? ""}`;
  const mailProjection = `${projection}|${selectedMail?.message.externalId ?? ""}|${selectedMail?.historyId ?? ""}`;
  const run = (command: ReadCommand) => startTransition(async () => {
    setFailed(undefined);
    if (command.kind === "refresh") setWriteNotice(undefined);
    const result = await runtime.runPromiseExit(Effect.flatMap(ManagedReads, (reads) => reads.send(command)));
    if (command.kind === "reminder") setWriteNotice({ key: projection, text: Exit.isSuccess(result) && result.value
      ? command.minutes === 0 ? "Reminder removed from your Grace account." : "Reminder choice saved. Your tablet schedules it when it reconnects."
      : "Grace couldn’t save that reminder choice." });
    else if (!Exit.isSuccess(result) || !result.value) setFailed({
      key: projection, retry: command.kind === "mailFolder" ? command : undefined,
      text: "Grace couldn’t open that. Try again.",
    });
    else setFailed(undefined);
  });
  const save = (allPhotos: boolean) => startTransition(async () => {
    setFailed(undefined);
    const result = await runtime.runPromiseExit(Effect.flatMap(ManagedReads, (reads) => reads.saveShown(allPhotos)));
    const outcome = Exit.isSuccess(result) ? result.value : "WriteFailed";
    if (outcome !== "FilesSaved") setFailed({ key: projection, text: isRefusal(outcome) && outcome !== "AddFailed" ? refusalLine(outcome) : "Grace couldn’t save that. Try again." });
  });
  const notice = writeNotice?.key === projection ? writeNotice : undefined;
  const exact = editor?.key === projection ? editor : undefined;
  const canTrash = signedIn && link && mayChangeManaged(signedIn, link, accountId, grant, "ManagedTrash");
  const canSchedule = signedIn && link && mayChangeManaged(signedIn, link, accountId, grant, "ManagedAppointmentChange");
  const editSeries = (occurrenceId: string) => startTransition(async () => {
    setWriteNotice(undefined);
    const result = await runtime.runPromiseExit(Effect.flatMap(ManagedReads, (reads) => reads.series({ accountId, grant }, occurrenceId)));
    if (Exit.isSuccess(result) && result.value) {
      setEditor({ key: projection, event: result.value, seriesFor: occurrenceId });
    } else setWriteNotice({ key: projection, text: "Grace couldn’t open the repeating appointment." });
  });
  const proposalNumber = snapshot.kind === "calendar" ? snapshot.proposed?.number : undefined;
  const review = (change?: AppointmentChange) => startTransition(async () => {
    setWriteNotice(undefined);
    await runtime.runPromise(Effect.flatMap(ManagedReads, (reads) => reads.review({ accountId, grant }, change, proposalNumber)));
  });
  const write = (action: ManagedWrite) => startTransition(async () => {
    setWriteNotice(undefined);
    const out = await runtime.runPromiseExit(Effect.flatMap(ManagedReads, (reads) => reads.change({ accountId, grant }, action, proposalNumber)));
    const receipt = Exit.isSuccess(out) ? out.value : undefined;
    if (action.kind === "appointment" && receipt) setEditor(undefined);
    const text = !receipt ? "Grace couldn’t confirm that change. Refresh to check what Google saved."
      : action.kind === "trash" ? "Moved to Trash."
        : action.kind === "undo" ? "Message restored."
          : action.action === "delete" ? "Appointment removed." : "Appointment saved.";
    setWriteNotice({ key: projection, text, undoOf: action.kind === "trash" ? receipt?.operationId : undefined });
  });
  const undo = canTrash && snapshot.kind === "mail" && notice?.undoOf !== undefined && snapshot.trashed?.operationId === notice.undoOf ? snapshot.trashed : undefined;
  const undoVersion = undo?.version;
  const showNotice = notice && <div className="flex flex-wrap items-center gap-3">
    <PageText role="status">{notice.text}</PageText>
    {undo && undoVersion && <Button variant="tinted" size="pill" disabled={pending}
      onClick={() => write({ kind: "undo", id: undo.itemId, version: undoVersion, prior: undo.operationId })}>Undo</Button>}
    <Button variant="tinted" size="pill" disabled={pending} onClick={() => setWriteNotice(undefined)}>Dismiss</Button>
  </div>;

  if (snapshot.kind === "waiting" && snapshot.view === view && snapshot.reason !== "checking") {
    const waiting = <WaitingView view={view} reason={snapshot.reason} rejected={person !== undefined && tabletSignInRejected(person)} pending={pending} failed={failed !== undefined} run={run} />;
    return view === "Calendar" ? <TabletAgenda today={today}>{waiting}</TabletAgenda> : waiting;
  }

  if (snapshot.kind === "failed" && snapshot.view === view) {
    const error = <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>{view === "Email" ? "Your inbox couldn’t load." : "Your calendar couldn’t load."}</RetryNotice>;
    return view === "Calendar" ? <TabletAgenda today={today}>{error}</TabletAgenda> : error;
  }

  if (!authorized || (snapshot.kind !== "mail" && snapshot.kind !== "calendar") ||
    snapshot.accountId !== accountId || snapshot.grant !== grant || snapshot.leaseVersion !== leaseVersion || (snapshot.kind === "mail") !== (view === "Email")) {
    return <PageText role="status">{view === "Email" ? "Opening your inbox…" : "Opening your calendar…"}</PageText>;
  }

  const back = <Button variant="tinted" size="pill" onClick={() => run({ kind: "back" })}>{snapshot.kind === "mail" ? `Back to ${folderNames[snapshot.folder]}` : "Back to calendar"}</Button>;
  const more = snapshot.next === null ? null :
    <Button variant="tinted" size="pill" loading={pending} onClick={() => run({ kind: "more" })}>Load more</Button>;
  const retry = failed?.retry;
  const problem = failed && (failed.key === projection || failed.key === mailProjection) && <RetryNotice role="alert" retrying={pending} onRetry={retry && (() => run(retry))}>{failed.text}</RetryNotice>;

  if (snapshot.kind === "mail") {
    const selected = snapshot.selected;
    const follow = (href: string, choice: "open" | "confirm" | "cancel") => startTransition(async () => {
      setFailed(undefined);
      const opened = await runtime.runPromise(Effect.flatMap(ManagedReads, (reads) => reads.chooseLink(snapshot, href, choice)));
      if (!opened) setFailed({ key: mailProjection, text: "This link couldn’t open. Reopen the email to check its current contents." });
    });
    const reviewLink = snapshot.linkReview?.link;
    const canFollow = actionableMailBody(selected) && !snapshot.replying && !snapshot.attachment && !snapshot.proposed;
    const suggested = snapshot.proposed?.proposal;
    const draft = suggested?.kind === "draft" ? snapshot.proposed : undefined;
    const photos = selected?.attachments.filter((part) => part.mimeType.startsWith("image/")) ?? [];
    const trashVersion = inboxTrashVersion(snapshot);
    const trash = suggested?.kind === "trash" && suggested.id === selected?.message.externalId;
    return selected ? (
      <section data-sensitive="true" className="flex flex-col items-start gap-4">
        {back}
        {showNotice}
        {problem}
        {canTrash && trashVersion && <Button variant="tinted-warn" size="pill" loading={pending}
          onClick={() => write({ kind: "trash", id: selected.message.externalId, version: trashVersion })}>{trash ? "Confirm move to Trash" : "Move to Trash"}</Button>}
        <PageHeading>{selected.message.subject || "No subject"}</PageHeading>
        <PageText>{selected.message.from || "Unknown sender"}</PageText>
        <PageText tone="secondary">{day(selected.message.receivedAt)}</PageText>
        {selected.message.labels?.includes("SPAM") && <Alert variant="caution">Gmail marked this message as spam.{selected.message.fromEmail && ` It was sent by ${selected.message.fromEmail}.`}</Alert>}
        {billMail && snapshot.folder === "inbox" && <EmailBill key={billMail.ref} shown={billMail} />}
        <PageText className="w-full whitespace-pre-wrap">{mailBodyParts ? mailBodyParts.map((part) => {
          if (typeof part === "string") return part;
          const { href } = part;
          return href && canFollow ? <MailLink key={part.start} onOpen={() => follow(href, "open")}>{part.text}</MailLink> : part.text;
        }) : "This email has no plain-text preview."}</PageText>
        {canFollow && reviewLink && <BrowserDialog title="Open this link?" tone="caution" onEscape={() => follow(reviewLink, "cancel")} actions={<>
          <Button variant="prominent" size="pill" onClick={() => follow(reviewLink, "cancel")}>Stay in email</Button>
          <Button variant="tinted" size="pill" loading={pending} onClick={() => follow(reviewLink, "confirm")}>Open in Browser</Button>
        </>}><BrowserDialogText className="break-all">{reviewLink}</BrowserDialogText></BrowserDialog>}
        {leaseVersion !== undefined && selected.attachments.length > 0 && <PageText>Open attachments on Grace’s website.</PageText>}
        {leaseVersion === undefined && selected.attachments.length > 0 && <section aria-label="Attachments" aria-busy={pending || undefined} className="flex w-full flex-col gap-3">
          {uniqueAttachments.map(([key, part]) => (
            <MailAttachment key={key} name={part.name}
              kind={part.mimeType === "application/pdf" ? "PDF" : part.mimeType.startsWith("image/") ? "Image" : "File"}
              detail={part.supported && selected.historyId ? undefined : "Preview and download unavailable"}
              openDisabled={pending || !part.supported || !selected.historyId}
              openLabel="Open original" onOpen={() => run({ kind: "openAttachment", partId: part.partId })} />
          ))}
          {photos.length > 1 && selected.historyId && !isAndroid() && (snapshot.photosSaved
            ? <PageText role="status">{snapshot.photosSaved} photos saved to Photos</PageText>
            : <Button variant="tinted" size="pill" disabled={pending || photos.some((part) => !part.supported)}
                onClick={() => save(true)}>Save all photos to Photos</Button>)}
          {snapshot.attachment && <section aria-label="Original attachment" className="flex flex-col items-start gap-3">
            <PageHeading>{snapshot.attachment.name}</PageHeading>
            {snapshot.attachment.mimeType.startsWith("image/") &&
              <img src={snapshot.attachment.url} alt={snapshot.attachment.name} className="max-w-full rounded-lg" />}
            {snapshot.attachment.preview && <>
              <PageText className="whitespace-pre-wrap break-words">{snapshot.attachment.preview.text}</PageText>
              {snapshot.attachment.preview.truncated && <PageText tone="secondary">Download the original for the full text.</PageText>}
            </>}
            <div className="flex flex-wrap gap-3">
              {snapshot.attachment.mimeType === "application/pdf" &&
                <Button asChild variant="tinted" size="pill">
                  <a href={snapshot.attachment.url} target="_blank" rel="noopener noreferrer">Open PDF</a>
                </Button>}
              <Button asChild variant="prominent" size="pill">
                <a href={snapshot.attachment.url} download={snapshot.attachment.name}>Download original</a>
              </Button>
              {snapshot.attachment.file && !isAndroid() && (snapshot.attachment.file.saved
                ? <PageText role="status">{snapshot.attachment.mimeType.startsWith("image/") ? "Saved to Photos" : "Saved to Documents"}</PageText>
                : <Button variant="tinted" size="pill" disabled={pending} onClick={() => save(false)}>{snapshot.attachment.mimeType.startsWith("image/") ? "Save to Photos" : "Save to Documents"}</Button>)}
              {snapshot.attachment.deviceTransfer && isAndroid() &&
                <Button variant="tinted" size="pill" asChild>
                  <a href={`${webOrigin}/android/files/import#${snapshot.attachment.deviceTransfer}`} referrerPolicy="no-referrer">{snapshot.attachment.mimeType.startsWith("image/") ? "Save to Photos" : "Save to Documents"}</a>
                </Button>}
              <Button variant="tinted" size="pill" onClick={() => run({ kind: "closeAttachment" })}>Close attachment</Button>
            </div>
          </section>}
        </section>}
        {selected.reply && signedIn && link?.tag === "GoogleLinkConnected" && maySendManagedMail(signedIn, link, snapshot.accountId, grant) && (
          <MailDraft key={`${accountId}|${grant}|${selected.message.externalId}|${draft?.number ?? ""}`} open={draft !== undefined} accountId={accountId} email={link.email}
            grant={grant} onEditing={(active) => runtime.runPromise(Effect.flatMap(ManagedReads, (reads) => reads.replyVisibility(snapshot, active)))}
            reply={{ ...selected.reply, source: selected.message.externalId }} />
        )}
      </section>
    ) : (
      <FolderList key={`${projection}|${snapshot.folder}`} mail={snapshot} busy={pending}
        choose={(folder, search) => run({ kind: "mailFolder", accountId, grant, folder, search })} open={(id) => run({ kind: "open", id })}>
        {showNotice}
        {signedIn && account?.googleLink.tag === "GoogleLinkConnected" &&
          maySendManagedMail(signedIn, account.googleLink, snapshot.accountId, account.googleLink.grant) && (
          <MailDraft key={`${snapshot.accountId}|${account.googleLink.email}|${account.googleLink.grant}|${draft?.number ?? ""}`} open={draft !== undefined}
            accountId={snapshot.accountId} email={account.googleLink.email} grant={account.googleLink.grant} />
        )}
        {problem}
        {more}
      </FolderList>
    );
  }

  const staged = snapshot.proposed;
  if (canSchedule && staged) {
    const suggestion = staged.proposal;
    if (suggestion.kind === "appointment" || suggestion.kind === "removeAppointment") {
      const series = suggestion.kind === "removeAppointment" && suggestion.series ? suggestion.id : undefined;
      const target = series ? snapshot.series : suggestion.id ? snapshot.selected : undefined;
      return <section data-sensitive="true">
        {showNotice}
        <AppointmentEditor key={staged.number} selectedDay={snapshot.window.selectedDay} event={target} seriesFor={series} reviewing={snapshot.reviewing} review={review}
          proposal={suggestion.kind === "appointment" ? suggestion : undefined} write={write} pending={pending} close={() => run({ kind: "dismissProposal" })} />
      </section>;
    }
  }
  if (canSchedule && exact) return <section data-sensitive="true">
    {showNotice}
    <AppointmentEditor selectedDay={snapshot.window.selectedDay} event={exact.event} seriesFor={exact.seriesFor} reviewing={snapshot.reviewing} review={review} write={write} pending={pending} close={() => setEditor(undefined)} />
  </section>;
  const event = snapshot.selected;
  return event ? (
    <section data-sensitive="true" className="flex flex-col items-start gap-4">
      {back}
      {showNotice}
      {canSchedule && event.etag && event.editable && <Button variant="tinted" size="pill"
        onClick={() => setEditor({ key: projection, event })}>{event.seriesId ? "Change this occurrence" : "Change appointment"}</Button>}
      {canSchedule && event.seriesId && event.editable && <Button variant="tinted" size="pill" loading={pending}
        onClick={() => editSeries(event.externalId)}>Change entire series</Button>}
      <PageHeading>{event.title || "Untitled appointment"}</PageHeading>
      <PageText>{day(event.startAt)} · {start(event)}</PageText>
      {event.location && <PageText>{event.location}</PageText>}
      {signedIn && event.editable && !event.isAllDay && event.etag && <fieldset>
        <legend>Reminder on Grace</legend>
        {([["One hour before", 60], ["One day before", 1440], ["Remove reminder", 0]] as const).map(([label, minutes]) =>
          <Button key={minutes} variant="tinted" size="pill" disabled={pending} onClick={() => {
            if (event.etag) run({ kind: "reminder", id: event.externalId, version: event.etag, minutes });
          }}>{label}</Button>)}
      </fieldset>}
      {event.description && <PageText className="w-full whitespace-pre-wrap">{event.description}</PageText>}
    </section>
  ) : (
    <Agenda calendar={snapshot} today={today} busy={pending} move={(move, dayArg) => run({ kind: "calendarWindow", accountId, grant, move, day: dayArg })} open={(id) => run({ kind: "open", id })}>
      {showNotice}
      {snapshot.stale && <RetryNotice role="status" retrying={pending} onRetry={() => run({ kind: "refresh" })}>Google Calendar couldn’t update. Some appointments may be missing.</RetryNotice>}
      {canSchedule && <Button variant="prominent" size="pill" onClick={() => setEditor({ key: projection })}>New appointment</Button>}
      {problem}
      {more}
    </Agenda>
  );
}
