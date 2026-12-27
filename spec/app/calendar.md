# Calendar

Camilla's prototype, `prototype/Grace Prototype.html`, supplies Calendar:
`calView` draws Week and Month, Today, the selected day, Coming up and an
event's detail; `calForm` the New and Edit appointment form ("What",
"Where", "Day", "Time", "Repeats", "Remind me", Save); `calDlg` the
one-or-all question for a repeating event; `drawBanner` the heads-up with
See details and Close. Reminders, the Reminders app and Getting there build
on it. [Calendar view](./calendarView.md) owns navigation and series
deletion. Calendar-to-bill handoff is the user's explicit MVP extension; the
prototype itself contains no calendar payment action. Dates, recurrence and
reminders organize the person's day; they never authorize a browser action
or submit a payment.

This module defines one calendar occurrence's lifecycle. Calendar view owns
the actual occurrence values and routes these transitions to them; the runtime
does not create a second live occurrence store. It retains past occurrences by
owner/calendar/occurrence identity. Timed entries carry a named timezone and exact instants; all-day
entries carry calendar-local date boundaries. Adapters validate timezone and
calendar-date conversions, including daylight-saving gaps and overlaps, before
supplying the validated instants used here. The model does not substitute a
fixed day length for calendar arithmetic.

A bill occurrence refers to the shared payment aggregate by owner, provider
origin, provider account and unique provider invoice/cycle reference. The
calendar occurrence ID is a view identity, not a second payment key. There is no duplicate
paid/pending flag here: the UI obtains those labels from that aggregate.
The host authenticates the user, persistence service and clock as `CalendarUser`,
`CalendarStore` and `CalendarClock`; `by` never comes from an untrusted event.
A user approves a revision; only its durable storage acknowledgment saves it.

## Story: Add and correct an appointment or bill reminder

> As Margaret, I want to add, review, correct and remove calendar entries,
> with a clear time and source, without changing the bill or payment they
> refer to. When an appointment came from an email, I want its note to open
> that email, and a form that came with it to open in Documents.

### A new occurrence has no saved entry or scheduled reminder

An appointment made from an email retains the source mailbox's registry ID and
the provider's message reference, including when it is saved to the tablet's
calendar, so the detail's note can open that email, and a form saved from it
is found in Documents by that same source ([Photos and Documents](./files.md)). Zero records an occurrence without an identified source mailbox.
`version` is the company's revision of the saved entry as the tablet last read
it, which a change or deletion at the company names; it is empty for the
tablet's own calendar and for an entry the company has not yet shown.
An entry is an appointment, a bill or a reminder. Only a bill carries a bill
reference. An appointment or a bill lasts from its start to a later end; a
reminder has a time and no end, so its end is its start, and it is said at
that time, never before it. An appointment or a bill happens once, every
week or every month, Camilla's Never, Every week and Every month; a
reminder happens once, every day or on some days of the week, the form's
Once, Every day and Some days. Only a reminder carries a reminder's plan, days and optional photo. Each occurrence also carries the outcome of its
reminder, which only a reminder ever moves, and how she gets to an
appointment, with the ride booked for it (later stories).

```quint
type CalendarActor = CalendarUser | CalendarStore | CalendarClock
type EntryKind = Appointment | Bill | Reminder
type CalendarPhase = Empty | Editing | Saved | DeleteReview | DeleteApproved | Deleted
type Recurrence = Once | Daily | OnDays | Weekly | Monthly
type StorageError = NoStorageError | SaveFailure | DeleteFailure | ChangedElsewhere
type ReminderStatus = ReminderOff | ReminderWaiting | ReminderShown | ReminderDismissed
type EntryIdentity = {
  owner: str, calendarId: str, occurrenceId: str, sourceRef: str, sourceAccount: int,
  kind: EntryKind, billRef: str, billOrigin: str, billAccount: str
}
type EntryDetails = {
  title: str, location: str, participant: str, notes: str, startAt: int, endAt: int, timezone: str, allDay: bool,
  seriesId: str, recurrence: Recurrence, reminderEnabled: bool, leadTime: int, important: bool,
  reminder: ReminderDetails
}
type Calendar = {
  phase: CalendarPhase, identity: EntryIdentity,
  committed: EntryDetails, draft: EntryDetails, hasSaved: bool,
  revision: int, approvedRevision: int, storageError: StorageError, clock: int, reminder: ReminderStatus, remindAt: int,
  version: str, outcome: ReminderOutcome, getting: GettingThere, rideAt: int
}
pure val noIdentity: EntryIdentity = {
  owner: "", calendarId: "", occurrenceId: "", sourceRef: "", sourceAccount: 0,
  kind: Appointment, billRef: "", billOrigin: "", billAccount: ""
}
pure val noDetails: EntryDetails = {
  title: "", location: "", participant: "", notes: "", startAt: 0, endAt: 0, timezone: "", allDay: false,
  seriesId: "", recurrence: Once, reminderEnabled: false, leadTime: 0, important: false, reminder: noReminder
}
pure val initial: Calendar = {
  phase: Empty, identity: noIdentity, committed: noDetails, draft: noDetails,
  hasSaved: false, revision: 0, approvedRevision: -1, storageError: NoStorageError, clock: 0, reminder: ReminderOff, remindAt: 0,
  version: "", outcome: noOutcome, getting: NotChosen, rideAt: 0
}
pure def validIdentity(identity: EntryIdentity): bool =
  identity.owner != "" and identity.calendarId != "" and identity.occurrenceId != "" and identity.sourceAccount >= 0 and
  (identity.sourceAccount > 0 implies (identity.kind == Appointment and identity.sourceRef != "")) and
  (identity.kind == Bill implies (identity.sourceRef != "" and identity.billRef != "" and
    identity.billOrigin != "" and identity.billAccount != "")) and
  (identity.kind != Bill implies
    (identity.billRef == "" and identity.billOrigin == "" and identity.billAccount == ""))
pure def validDetails(details: EntryDetails): bool =
  details.title != "" and details.timezone != "" and details.leadTime >= 0 and
  (details.recurrence == Once or details.seriesId != "") and
  (if (isReminder(details))
     details.endAt == details.startAt and details.reminderEnabled and details.leadTime == 0 and not(details.allDay) and
     reminderRepeats(details.recurrence) and validReminder(details.recurrence, details.reminder)
   else details.endAt > details.startAt and not(reminderRepeats(details.recurrence) and details.recurrence != Once) and
     details.reminder == noReminder)
pure def reminderRepeats(r: Recurrence): bool = r == Once or r == Daily or r == OnDays
```

### Creation binds a unique occurrence and editing changes only its draft

The registry admits a fresh occurrence ID once; importing the same source
occurrence again selects its existing machine instead of duplicating it.
A bill's immutable source reference points to the email/provider evidence, not
a sample biller. Editing a title or reminder cannot change its payment identity.
Incomplete drafts remain editable and cannot be saved. The form edits title, day,
start time, location, repeat and reminder; detail also displays the imported
participant and notes. `edit` replaces the draft with what it is given; Calendar
view gives it the form applied by `formDetails` (next rule), so imported fields
survive edits. The prototype's hour-long
new appointment is a default; existing duration and real calendar dates are not
restricted to its sample 21-day picker or half-hour daytime options. Repeat UI
choices are Never, Every week and Every month. Remind me offers No, Day
before and 1 hour before (`calForm`), interpreted in the occurrence
timezone; there is no choice to be reminded when it starts. An entry
marked important, such as the clinic appointment that came from the clinic's
email, draws the red bar, red month label and red Home day label (`calRow`,
`calView`, `homeCards`). By the owner's decision the form
has an Important switch, which the prototype's form lacks, so she can mark or
unmark any appointment herself, and Grace can propose the mark with an
appointment or a change she agrees to. The mark is the tablet's own: it is
never sent to an email account's company, and a refresh from the company
keeps it. `formDetails` takes it from the form, and Calendar view makes it a
setting of a repeating event's whole series.

```quint
pure def canCreate(c: Calendar, identity: EntryIdentity, by: CalendarActor): bool =
  by == CalendarUser and c.phase == Empty and not(c.hasSaved) and validIdentity(identity)
pure def create(c: Calendar, identity: EntryIdentity, details: EntryDetails, by: CalendarActor): Calendar =
  { ...c, phase: Editing, identity: identity, draft: details, revision: c.revision + 1, approvedRevision: -1, storageError: NoStorageError }
pure def canBeginEdit(c: Calendar, by: CalendarActor): bool = by == CalendarUser and c.phase == Saved
pure def beginEdit(c: Calendar, by: CalendarActor): Calendar =
  { ...c, phase: Editing, draft: c.committed, revision: c.revision + 1, approvedRevision: -1, storageError: NoStorageError }
pure def canEdit(c: Calendar, by: CalendarActor): bool = by == CalendarUser and c.phase == Editing
pure def edit(c: Calendar, details: EntryDetails, by: CalendarActor): Calendar =
  { ...c, draft: details, revision: c.revision + 1, approvedRevision: -1, storageError: NoStorageError }
pure def canCancelEdit(c: Calendar, by: CalendarActor): bool = by == CalendarUser and c.phase == Editing
pure def cancelEdit(c: Calendar, by: CalendarActor): Calendar =
  { ...c, phase: if (c.hasSaved) Saved else Empty,
    identity: if (c.hasSaved) c.identity else noIdentity,
    draft: c.committed, approvedRevision: -1, storageError: NoStorageError }
```

### Changing the start keeps the event's length

The form has a start time and no end time. Choosing another day or time moves
the whole event: `formDetails` takes the form's start and keeps the draft's
length, so the end follows the start by that duration. The form shows "start to
end" from the draft. This deliberately departs from the prototype, whose form
always shows the start to one hour later (`calForm`) and sets
the end to one hour after the start on every save (`axClick`'s `formsave`),
which silently shortens the 90-minute "Lunch with Susan"
(the prototype's sample events); the model keeps the duration. Only a new
appointment's seed carries the one-hour default length. `formDetails` takes the
title, location, repeat (with its series ID), reminder, important mark and a
reminder's plan and family setting from the form; the fields it has
no control for, the participant, notes, timezone and all-day flag, stay as
they are in the draft.

```quint
pure def withStart(details: EntryDetails, startAt: int): EntryDetails =
  { ...details, startAt: startAt, endAt: startAt + (details.endAt - details.startAt) }
pure def formDetails(draft: EntryDetails, form: EntryDetails): EntryDetails =
  { ...withStart(draft, form.startAt), title: form.title, location: form.location, seriesId: form.seriesId,
    recurrence: form.recurrence, reminderEnabled: form.reminderEnabled, leadTime: form.leadTime, important: form.important,
    reminder: form.reminder }
pure def lawChangingStartKeepsDuration(details: EntryDetails, startAt: int): bool =
  val shifted = withStart(details, startAt)
  shifted.startAt == startAt and shifted.endAt - shifted.startAt == details.endAt - details.startAt and
    (validDetails(details) implies validDetails(shifted))
pure def lawFormKeepsLengthAndImportedFields(draft: EntryDetails, form: EntryDetails): bool =
  val applied = formDetails(draft, form)
  applied.startAt == form.startAt and applied.endAt - applied.startAt == draft.endAt - draft.startAt and
    applied.participant == draft.participant and applied.notes == draft.notes and
    applied.important == form.important and applied.timezone == draft.timezone and applied.allDay == draft.allDay
```

### Saving requires the current complete draft and explicit confirmation

The visible form Save button approves the exact displayed revision; the model
does not add a second confirmation dialog. Assisted creation remains a visible
unsaved draft until the user approves it. Confirmation names that draft revision. A changed draft
cannot consume an old approval. The storage adapter commits durably before
publishing this transition; failed storage leaves the draft visible and retryable
with an explicit SaveFailure result. Retrying requires another user approval.
Discovered by retry review: a failed write retires its revision. Without that
fence, another Save of the same draft could accept a delayed acknowledgment
from the failed attempt. Retrying the unchanged draft uses the new revision.
Calendar provider synchronization, when present, may report pending or failure
separately and never turns a local save into a claimed remote acknowledgment.
A draft is saved only as the kind of entry it is: a reminder's draft keeps a
reminder's plan, and an appointment's or a bill's has none. Saving a reminder
keeps the outcome of an occurrence that has finished, done, skipped or missed,
while its time stays the same, and does not ask about it again; any other
save starts the occurrence afresh.

```quint
pure def canApproveSave(c: Calendar, revision: int, by: CalendarActor): bool =
  by == CalendarUser and c.phase == Editing and validDetails(c.draft) and fitsKind(c.identity.kind, c.draft) and
  revision == c.revision
pure def approveSave(c: Calendar, revision: int, by: CalendarActor): Calendar =
  { ...c, approvedRevision: revision, storageError: NoStorageError }
pure def canSave(c: Calendar, revision: int, persisted: bool, by: CalendarActor): bool =
  by == CalendarStore and c.phase == Editing and validDetails(c.draft) and fitsKind(c.identity.kind, c.draft) and
  revision == c.revision and c.approvedRevision == revision and persisted
pure def save(c: Calendar, revision: int, persisted: bool, by: CalendarActor): Calendar =
  { ...c, phase: Saved, committed: c.draft, hasSaved: true, approvedRevision: -1, storageError: NoStorageError,
    reminder: if (keepsOutcome(c)) ReminderDismissed else if (c.draft.reminderEnabled) ReminderWaiting else ReminderOff,
    remindAt: if (c.draft.reminderEnabled) c.draft.startAt - c.draft.leadTime else 0,
    outcome: if (keepsOutcome(c)) c.outcome else noOutcome }
pure def keepsOutcome(c: Calendar): bool = finished(c.outcome) and c.hasSaved and c.draft.startAt == c.committed.startAt
pure def canSaveFailed(c: Calendar, revision: int, by: CalendarActor): bool =
  by == CalendarStore and c.phase == Editing and revision == c.revision and c.approvedRevision == revision
pure def saveFailed(c: Calendar, revision: int, by: CalendarActor): Calendar =
  { ...c, revision: c.revision + 1, approvedRevision: -1, storageError: SaveFailure }
pure def lawSaveFailureRetiresRevision(c: Calendar, revision: int, by: CalendarActor): bool =
  val failed = saveFailed(c, revision, by)
  val retried = approveSave(failed, failed.revision, CalendarUser)
  canSaveFailed(c, revision, by) implies
    failed.draft == c.draft and failed.committed == c.committed and failed.hasSaved == c.hasSaved and
    failed.revision == c.revision + 1 and failed.approvedRevision == -1 and
    not(canSave(retried, revision, true, CalendarStore)) and
    not(canSaveFailed(retried, revision, CalendarStore))
pure def sometimesSaveFailure(c: Calendar): bool = c.storageError == SaveFailure
pure def alwaysIdentityIsBound(c: Calendar): bool =
  c.phase != Empty implies validIdentity(c.identity)
pure def alwaysSavedEntryIsComplete(c: Calendar): bool =
  c.hasSaved implies validDetails(c.committed)
pure def alwaysSavedPhaseHasEntry(c: Calendar): bool =
  (c.phase == Saved or c.phase == DeleteReview or c.phase == DeleteApproved or c.phase == Deleted) implies c.hasSaved
pure def alwaysEmptyHasNoSavedEntry(c: Calendar): bool =
  c.phase == Empty implies not(c.hasSaved)
pure def alwaysCalendarCounters(c: Calendar): bool =
  c.revision >= 0 and c.clock >= 0 and c.approvedRevision >= -1
pure def alwaysStorageErrorHasContext(c: Calendar): bool =
  (c.storageError == SaveFailure implies c.phase == Editing) and
  (c.storageError == DeleteFailure implies c.phase == DeleteReview) and
  (c.storageError == ChangedElsewhere implies c.phase == Saved)
pure def alwaysSaveApprovalIsCurrent(c: Calendar): bool =
  c.approvedRevision != -1 implies (c.phase == Editing and c.approvedRevision == c.revision)
pure def sometimesAppointmentSaved(c: Calendar): bool =
  c.phase == Saved and c.identity.kind == Appointment
pure def sometimesBillSaved(c: Calendar): bool =
  c.phase == Saved and c.identity.kind == Bill
```

### A change the company has since changed shows the company's version

A change to an entry the company holds names the `version` the tablet last
read. If an older tablet record has no provider version, it first reads the
current event for the person to review. When the company says its event has
changed, the store reads it again. In both cases the entry returns
to Saved with the company's current details and version, its reminder
scheduled from them, and `ChangedElsewhere` telling her that her change was
not made. The reread details keep the tablet's own fields, such as the
important mark and the reminder, and are the same kind of entry as before.
The revision moves, so an approval of the
old draft cannot apply. `withCurrent` is the same answer for a deletion the
company refused for the same reason, published as a refresh of the saved
entry.

```quint
pure def withCurrent(latest: EntryDetails, c: Calendar, version: str): Calendar =
  { ...save({ ...c, draft: latest }, c.revision, true, CalendarStore),
    version: version, revision: c.revision + 1, storageError: ChangedElsewhere }
pure def canSaveOutdated(c: Calendar, revision: int, latest: EntryDetails, version: str, by: CalendarActor): bool =
  canSaveFailed(c, revision, by) and c.hasSaved and validDetails(latest) and fitsKind(c.identity.kind, latest)
pure def saveOutdated(c: Calendar, revision: int, latest: EntryDetails, version: str, by: CalendarActor): Calendar =
  withCurrent(latest, c, version)
pure def noticed(c: Calendar): Calendar =
  if (c.storageError == ChangedElsewhere) { ...c, storageError: NoStorageError } else c
pure def lawOutdatedSaveKeepsTheCompanysVersion(c: Calendar, revision: int, latest: EntryDetails, version: str, by: CalendarActor): bool =
  val after = saveOutdated(c, revision, latest, version, by)
  canSaveOutdated(c, revision, latest, version, by) implies
    (after.phase == Saved and after.committed == latest and after.draft == latest and after.version == version and
      after.approvedRevision == -1 and after.revision > c.revision and after.identity == c.identity and
      not(canSave(after, revision, true, CalendarStore)))
pure def sometimesChangedElsewhere(c: Calendar): bool = c.storageError == ChangedElsewhere
```

### Deleting an occurrence requires confirmation and leaves payment records alone

The user can cancel the deletion question. A DeleteFailure returns to that
question with the saved entry intact, so retry needs renewed approval.
Deletion stops future reminders and
removes this occurrence from calendar lists, while retaining its identity as a
tombstone against duplicate imports. Deleting a recurring occurrence affects
only that occurrence. The prototype's recurring deletion question offers only this occurrence or
every occurrence. Calendar view records a series tombstone for the latter so
future recurrence materialization cannot resurrect the series. Choosing a scope
in that question is the single deletion approval; there is no second question.

```quint
pure def canRequestDelete(c: Calendar, by: CalendarActor): bool = by == CalendarUser and c.phase == Saved
pure def requestDelete(c: Calendar, by: CalendarActor): Calendar = { ...c, phase: DeleteReview, storageError: NoStorageError }
pure def canCancelDelete(c: Calendar, by: CalendarActor): bool = by == CalendarUser and (c.phase == DeleteReview or c.phase == DeleteApproved)
pure def cancelDelete(c: Calendar, by: CalendarActor): Calendar = { ...c, phase: Saved, storageError: NoStorageError }
pure def canApproveDelete(c: Calendar, by: CalendarActor): bool =
  by == CalendarUser and c.phase == DeleteReview
pure def approveDelete(c: Calendar, by: CalendarActor): Calendar = { ...c, phase: DeleteApproved, storageError: NoStorageError }
pure def canConfirmDelete(c: Calendar, persisted: bool, by: CalendarActor): bool =
  by == CalendarStore and c.phase == DeleteApproved and persisted
pure def confirmDelete(c: Calendar, persisted: bool, by: CalendarActor): Calendar =
  { ...c, phase: Deleted, reminder: ReminderOff, revision: c.revision + 1, storageError: NoStorageError }
pure def canDeleteFailed(c: Calendar, by: CalendarActor): bool = by == CalendarStore and c.phase == DeleteApproved
pure def deleteFailed(c: Calendar, by: CalendarActor): Calendar =
  { ...c, phase: DeleteReview, storageError: DeleteFailure }
pure def sometimesDeleteFailure(c: Calendar): bool = c.storageError == DeleteFailure
pure def stepSavedIdentityNeverChanges(before: Calendar, after: Calendar): bool =
  before.hasSaved implies after.identity == before.identity
pure def alwaysDeletedHasNoReminder(c: Calendar): bool =
  c.phase == Deleted implies c.reminder == ReminderOff
pure def sometimesDeleted(c: Calendar): bool = c.phase == Deleted
```

## Story: See a reminder and choose what to do

> As Margaret, I want a heads-up before an appointment that I can open or
> close, and I want opening a bill to take me to its details without paying it
> automatically.

An appointment's own Remind me setting, No, Day before or 1 hour before,
schedules its heads-up. The notice stays until she taps See details or ✕,
or the appointment ceases to be due, which it does when it ends. Both buttons leave the appointment
unchanged. The detail has no Snooze or Dismiss. General reminders have
their own Later action on the due sheet.

### Time only makes an enabled reminder eligible and never executes the task

Clock updates do not change entries, approvals or payment state. A reminder is
shown once while waiting; Later explicitly schedules another display. Editing
an entry retains its existing reminder until the new draft is saved. Closing a
calendar view does not delete an entry or dismiss its reminder. For a
reminder, the entry kind, showing it at its time is Grace's first time of
asking, and showing it again after Later is the sheet coming back with a
chime, not another time of asking. Later on a reminder lasts exactly fifteen
minutes, at most twice for one occurrence, and only while Grace is asking.
A separate snooze request for an appointment or bill uses the next of
one hour and fifteen minutes before its start that is still to come, and
when neither is, only dismissal is available. An occurrence already done,
skipped or missed is never shown again.

```quint
pure def canAdvanceTime(c: Calendar, now: int, by: CalendarActor): bool = by == CalendarClock and now >= c.clock
pure def advanceTime(c: Calendar, now: int, by: CalendarActor): Calendar = { ...c, clock: now }
pure def canShowReminder(c: Calendar, by: CalendarActor): bool =
  by == CalendarClock and c.hasSaved and c.phase != Deleted and c.reminder == ReminderWaiting and c.clock >= c.remindAt and
  not(finished(c.outcome))
pure def showReminder(c: Calendar, by: CalendarActor): Calendar =
  { ...c, reminder: ReminderShown,
    outcome: if (c.identity.kind != Reminder) c.outcome
      else if (c.outcome.state == Upcoming) { ...c.outcome, state: Reminded, asked: c.outcome.asked + 1, saidAt: c.clock }
      else { ...c.outcome, state: Reminded } }
pure val hourBefore: int = 3600000
pure val quarterBefore: int = 900000
pure def laterStop(c: Calendar): int =
  if (c.clock < c.committed.startAt - hourBefore) c.committed.startAt - hourBefore
  else if (c.clock < c.committed.startAt - quarterBefore) c.committed.startAt - quarterBefore
  else 0
pure def canSnooze(c: Calendar, until: int, by: CalendarActor): bool =
  (by == CalendarUser or (by == CalendarStore and c.identity.kind == Reminder)) and
  c.reminder == ReminderShown and until > c.clock and
  (if (c.identity.kind == Reminder)
     c.outcome.state == Reminded and c.outcome.snoozes < maxSnoozes and until == c.clock + laterFor
   else laterStop(c) != 0 and until == laterStop(c))
pure def snooze(c: Calendar, until: int, by: CalendarActor): Calendar =
  { ...c, reminder: ReminderWaiting, remindAt: until,
    outcome: if (c.identity.kind == Reminder) { ...c.outcome, state: Snoozed, snoozes: c.outcome.snoozes + 1 } else c.outcome }
pure def canDismissReminder(c: Calendar, by: CalendarActor): bool =
  by == CalendarUser and c.reminder == ReminderShown and (c.identity.kind == Reminder or laterStop(c) == 0)
pure def dismissReminder(c: Calendar, by: CalendarActor): Calendar = { ...c, reminder: ReminderDismissed }
pure def alwaysReminderHasEntry(c: Calendar): bool =
  c.reminder != ReminderOff implies
    (c.hasSaved and c.committed.reminderEnabled and c.phase != Deleted)
pure def sometimesReminderShown(c: Calendar): bool = c.reminder == ReminderShown
pure def sometimesReminderDismissed(c: Calendar): bool = c.reminder == ReminderDismissed
pure def lawLaterComesBackBeforeTheStart(c: Calendar, until: int): bool =
  (canSnooze(c, until, CalendarUser) and c.identity.kind != Reminder) implies
    (until == c.committed.startAt - hourBefore or until == c.committed.startAt - quarterBefore)
pure def sometimesAppointmentPutOff(c: Calendar): bool =
  c.identity.kind == Appointment and c.reminder == ReminderWaiting and c.hasSaved and
    c.remindAt == c.committed.startAt - quarterBefore
```

### A reminder she asks Grace to change or delete is named on a button she taps

When Margaret says "move my pills to nine" or "delete the plants reminder",
Grace offers a button that names the reminder and what will change, its days
and its time, such as "Change Take pills: Every day at 9:00 am" or "Delete
Water the plants". Nothing changes until she taps it, and saying yes aloud is
not a tap. When two of her reminders fit her words Grace offers no button and
asks which one she means, unless her words are one reminder's whole name, and
when none fits she says she didn't find it. A new time that has already passed
is not offered.

The button does only what it says. When that reminder was changed, replaced or
deleted before her tap, or its new time has passed by then, the tap changes
nothing and Grace says she can't do that.

```quint
type NamedReminder = { reminder: str, title: str, plan: str }
type OfferTap = DoesWhatTheButtonSays | ChangesNothing
type ReminderAsk = OffersTheChange | AsksWhichReminder | SaysNoReminderFits
pure def reminderAsk(fitting: int): ReminderAsk =
  if (fitting == 1) OffersTheChange else if (fitting > 1) AsksWhichReminder else SaysNoReminderFits
pure val fittingValues = Set(0, 1, 2, 3)
pure def lawOnlyOneFittingReminderIsOffered(fitting: int): bool =
  reminderAsk(fitting) == OffersTheChange iff fitting == 1
pure def offerTap(onTheButton: NamedReminder, asItIsNow: NamedReminder, newTimePassed: bool): OfferTap =
  if (onTheButton == asItIsNow and not(newTimePassed)) DoesWhatTheButtonSays else ChangesNothing
pure val takePills: NamedReminder = { reminder: "rem-1", title: "Take pills", plan: "Every day at 9:00 am" }
pure val onTheButtonValues: Set[NamedReminder] = Set(takePills)
pure val asItIsNowValues: Set[NamedReminder] = Set(takePills, { ...takePills, title: "Heart pills" }, { ...takePills, reminder: "rem-2" },
  { ...takePills, plan: "Every day at 8:00 am" }, { reminder: "", title: "", plan: "" })
pure def lawAButtonNeverTouchesAnotherReminder(onTheButton: NamedReminder, asItIsNow: NamedReminder, newTimePassed: bool): bool =
  (onTheButton != asItIsNow or newTimePassed) implies offerTap(onTheButton, asItIsNow, newTimePassed) == ChangesNothing
```

### A bill handoff names the saved occurrence and carries no approval

Only saved, undeleted bill occurrences can start a bill-details handoff. The
caller resolves the canonical payment record and its current outcome before
presenting a next step. Due date, notification display and calendar presence are
not payment authorization. All-day and timed views use the same occurrence ID.

```quint
pure def billAvailable(c: Calendar): bool =
  c.hasSaved and c.phase != Deleted and c.identity.kind == Bill
pure def occurrenceBill(c: Calendar): str = if (billAvailable(c)) c.identity.billRef else ""
pure def lawEmptyCalendarCannotOpenBill(c: Calendar): bool =
  c.phase == Empty and not(c.hasSaved) implies occurrenceBill(c) == ""
```

## Story: Be reminded at the time and say I did it

> As Margaret, I want Grace to remind me at the time of everyday things I set
> up, once, every day or on some days, once or several times a day; to ask me
> once more if I have not answered; and to tell Susan only if I miss one I
> chose to share. In Reminders I want to add, edit, delete, snooze, skip or
> mark done any reminder. As Susan or a permitted caregiver, I want to add,
> edit, delete, snooze, skip or mark done reminders symmetrically in the
> Companion and see what happened.

A reminder is a plain generic calendar entry of its own kind, kept in the
tablet's calendar like an appointment, so the calendar's store, repetition,
deletion and alarms serve it too. There are no hardcoded medication categories
or medicine lists: reminding to take medication is simply an ordinary reminder
a user or caregiver can add. Its plan names it across its times: a reminder
said several times a day is one series per time of day, all with the same plan.
Times here are in milliseconds, as everywhere in the calendar.

Reminders lists two groups: Today, and All reminders, one row per plan
("Take out the trash · Mondays at 7 am"). A row opens the reminder's detail,
in the shape of an appointment's: back "Reminders", the title, "Every day at
8 am", optional note and photo, "Grace says it out loud", "Susan hears if it's
not done" when enabled; then I did it, prominent and only while it can be
answered, Not today, Edit and Delete. The form, New reminder or Edit reminder,
has What (free-text title with an optional note and photo), Time with Add
another time, Repeats (Every day, Some days, Once) and, only when someone is
paired, Tell Susan if it's not done, off by default (`tellFamily: false`) and
offered only while an alert can reach her phone.

### A reminder has a time, a plan and its days, and no end

A reminder's details carry its plan, the days of the week it comes on when it
repeats on some days (0 for Sunday to 6 for Saturday, each once, in order, and
none otherwise), an optional photo reference (or none), and whether family is
told if it is missed (`tellFamily`, defaulting to `false`). An entry with a
plan is a reminder, and a saved reminder always has one; a saved appointment or
bill never does, nor any of a reminder's days or photo.

```quint
type ReminderDetails = {
  planId: str, tellFamily: bool, days: List[int], photoRef: str
}
pure val noReminder: ReminderDetails =
  { planId: "", tellFamily: false, days: List(), photoRef: "" }
pure def isReminder(details: EntryDetails): bool = details.reminder.planId != ""
pure def fitsKind(kind: EntryKind, details: EntryDetails): bool = (kind == Reminder) iff isReminder(details)
type DayCursor = { inOrder: bool, lastDay: int }
pure def validDays(days: List[int]): bool =
  val start: DayCursor = { inOrder: true, lastDay: -1 }
  days.every(d => d >= 0 and d <= 6) and
  days.foldl(start, (r, d) => { inOrder: r.inOrder and d > r.lastDay, lastDay: d }).inOrder
pure def validReminder(r: Recurrence, plan: ReminderDetails): bool =
  validDays(plan.days) and ((r == OnDays) iff (plan.days.length() > 0))
pure def alwaysSavedEntryFitsItsKind(c: Calendar): bool =
  c.hasSaved implies fitsKind(c.identity.kind, c.committed)
pure def sometimesReminderSaved(c: Calendar): bool = c.phase == Saved and c.identity.kind == Reminder
pure def sometimesDailyReminder(c: Calendar): bool =
  c.hasSaved and c.identity.kind == Reminder and c.committed.recurrence == Daily
pure def sometimesReminderOnSomeDays(c: Calendar): bool =
  c.hasSaved and c.identity.kind == Reminder and c.committed.recurrence == OnDays
pure def lawSomeDaysNameTheirDays(details: EntryDetails): bool =
  (validDetails(details) and isReminder(details)) implies
    ((details.recurrence == OnDays) iff details.reminder.days.length() > 0)
pure def lawAppointmentsRepeatAsCamillasFormSays(details: EntryDetails): bool =
  (validDetails(details) and not(isReminder(details))) implies
    (details.recurrence == Once or details.recurrence == Weekly or details.recurrence == Monthly)
pure def lawDefaultReminderDoesNotTellFamily(details: EntryDetails): bool =
  details == noDetails implies not(details.reminder.tellFamily)
```

### The household keeps only a reminder the tablet can read, and never writes over a list it cannot read

A reminder the tablet cannot read would never ring, and nobody would know. So
the household takes a new or changed reminder only when its time is a time of
day, its days are real days of the week in order, and it names days exactly
when it comes on some days. Anything else is refused, wherever it comes from,
and nothing changes. One bad reminder in a whole list refuses the whole list.

If the household's stored list itself cannot be read, the household says so and
keeps it as it is. It never answers with an empty list, which would clear her
alarms, and it never puts a new list in its place. The tablet then goes on with
the list it kept.

One stored reminder the tablet cannot read never silences the others: they are
shown and ring as usual, and Reminders says how many it could not read, so that
the person who set it can look at it.

```quint
pure def readsReminder(minutes: int, r: Recurrence, named: List[int]): bool =
  minutes >= 0 and minutes < 1440 and reminderRepeats(r) and validDays(named) and ((r == OnDays) iff (named.length() > 0))
pure def listTaken(listReads: bool, everyOneReads: bool): bool = listReads and everyOneReads
pure def showsUnread(total: int, readable: int): bool = total > readable
pure val minutesValues = Set(-1, 0, 480, 1439, 1440)
pure val namedValues: Set[List[int]] = Set(List(), List(1, 3, 5), List(5, 1), List(7))
pure def lawAReminderTheTabletCannotPlaceIsRefused(minutes: int, r: Recurrence, named: List[int]): bool =
  readsReminder(minutes, r, named) implies
    (minutes >= 0 and minutes < 1440 and (r == OnDays implies named.length() > 0) and (r != OnDays implies named.length() == 0))
pure def lawAnUnreadableListIsNeverReplaced(everyOneReads: bool): bool = not(listTaken(false, everyOneReads))
```

### A reminder comes at its time

A saved reminder waiting for its first time of asking is due at its own
time: there is no lead time to choose.

```quint
pure def alwaysReminderComesAtItsTime(c: Calendar): bool =
  (c.hasSaved and c.identity.kind == Reminder and c.reminder == ReminderWaiting and c.outcome.state == Upcoming) implies
    c.remindAt == c.committed.startAt
```

### Each time a reminder comes due has one outcome, and only a person finishes it

Each occurrence of a reminder is waiting (Upcoming), being asked about
(Reminded), put off with Later (Snoozed), Done, Skipped or Missed. Done and
Skipped come only from a person: Margaret's tap, or her voice for Done, on
the tablet, or Susan's tap in the Companion, which reaches the tablet through
the calendar's store. The outcome says who and how. Never the clock, and
never Grace on her own: Grace only hears Margaret say it. A Not today said
aloud is recorded only by Margaret's tap on the question that confirms it.
An answer waiting to be sent to the household still counts here, at once, and
is sent once, for the day it belongs to.
An appointment's or a bill's occurrence keeps no outcome, and neither does
an occurrence never saved.

```quint
type OutcomeState = Upcoming | Reminded | Snoozed | Done | Skipped | Missed
type Confirmer = NoOne | ThePerson | Caregiver
type HowConfirmed = NotConfirmed | ByTap | ByVoice | InCompanion
type ReminderOutcome = { state: OutcomeState, snoozes: int, asked: int, saidAt: int, who: Confirmer, how: HowConfirmed, at: int }
pure val noOutcome: ReminderOutcome = { state: Upcoming, snoozes: 0, asked: 0, saidAt: 0, who: NoOne, how: NotConfirmed, at: 0 }
pure def finished(o: ReminderOutcome): bool = o.state == Done or o.state == Skipped or o.state == Missed
pure def answerable(c: Calendar): bool = c.identity.kind == Reminder and c.hasSaved and c.phase != Deleted
pure def beingAsked(o: ReminderOutcome): bool = o.state == Reminded or o.state == Snoozed
pure def answerer(how: HowConfirmed): Confirmer = if (how == InCompanion) Caregiver else ThePerson
pure def answered(result: OutcomeState, how: HowConfirmed, c: Calendar): Calendar =
  { ...c, outcome: { ...c.outcome, state: result, how: how, who: answerer(how), at: c.clock },
    reminder: if (c.reminder == ReminderOff) ReminderOff else ReminderDismissed }
pure def canMarkDone(c: Calendar, how: HowConfirmed, by: CalendarActor): bool =
  answerable(c) and
  ((by == CalendarUser and how == ByTap and (beingAsked(c.outcome) or c.outcome.state == Missed)) or
   (by == CalendarUser and how == ByVoice and beingAsked(c.outcome) and c.clock <= c.outcome.saidAt + listenFor) or
   (by == CalendarStore and how == InCompanion and (beingAsked(c.outcome) or c.outcome.state == Missed)))
pure def markDone(c: Calendar, how: HowConfirmed, by: CalendarActor): Calendar = answered(Done, how, c)
pure def canSkipReminder(c: Calendar, how: HowConfirmed, by: CalendarActor): bool =
  answerable(c) and (c.outcome.state == Upcoming or beingAsked(c.outcome)) and
  ((by == CalendarUser and how == ByTap) or (by == CalendarStore and how == InCompanion))
pure def skipReminder(c: Calendar, how: HowConfirmed, by: CalendarActor): Calendar = answered(Skipped, how, c)
pure def alwaysOnlyRemindersHaveOutcomes(c: Calendar): bool =
  (c.identity.kind != Reminder or not(c.hasSaved) or c.outcome.state == Upcoming) implies c.outcome == noOutcome
pure def alwaysAnsweredSaysWhoAndHow(c: Calendar): bool =
  ((c.outcome.state == Done or c.outcome.state == Skipped) iff c.outcome.who != NoOne) and
  (c.outcome.who == NoOne iff c.outcome.how == NotConfirmed) and
  (c.outcome.who == Caregiver iff c.outcome.how == InCompanion) and
  (c.outcome.state == Skipped implies c.outcome.how != ByVoice)
pure def stepOnlyAPersonFinishesAReminder(before: Calendar, via: str, after: Calendar): bool =
  ((after.outcome.state == Done or after.outcome.state == Skipped) and after.outcome != before.outcome) implies
    (via == "markDone" or via == "skipReminder")
pure def sometimesReminderDone(c: Calendar): bool = c.outcome.state == Done and c.outcome.how == ByTap
pure def sometimesReminderDoneByVoice(c: Calendar): bool = c.outcome.state == Done and c.outcome.how == ByVoice
pure def sometimesDoneInTheCompanion(c: Calendar): bool = c.outcome.state == Done and c.outcome.who == Caregiver
pure def sometimesReminderSkipped(c: Calendar): bool = c.outcome.state == Skipped
```

### An answer or change made while the household can't be reached waits on the tablet and counts once

I did it, Later, Not today, and a reminder added, changed or deleted, count on
the tablet at once. Each waits in the tablet's own storage, with its reminder,
its day and its time, before the sheet closes, so a restart keeps it. If the
tablet cannot save it and cannot send it either, the sheet stays open and says
so. Waiting ones are sent in the order she made them once the household answers
again, each against the household's newest list. Her words are never put in a
log or a notice, and the list is erased when she signs out, when another
account signs in and when the household refuses the tablet.

An answer already recorded, or one a person has since answered in the
Companion, is dropped rather than sent again. Her I did it or Not today stands
over a Missed the clock counted. If the household is already on a later day,
the answer is written down for its own day and the later day stays as it is; a
Later for a day gone by is dropped, and so is one that would be a third Later
or that asks again no later than the one already kept.

Changing a reminder's time or days lets it come due again on a day already
answered. Each waiting answer therefore keeps the time and days she was
answering. If the family answered that day and then changed them, her answer to
the old ones is dropped, and what the family answered stands; her answer to the
new ones is sent.

A change she made applies to each part of the reminder that is still as she saw
it: its title, its note, telling the family, and its time and days together. A
part the family changed in between stays as the family left it. A first day the
household never stored is only the tablet's guess, so it never counts as a
change by the family. A reminder she deleted stays deleted, and a change to one
the family deleted is dropped.

The tablet reports a reminder as Missed only once it has read what waits. If
its storage cannot be read, it tries again each time it asks the household.

```quint
type HerAnswer = AnsweredDone | AnsweredNotToday | AnsweredLater
type WaitingAnswer = { answer: HerAnswer, day: int, until: int, plan: str }
type HouseholdDay = { day: int, state: OutcomeState, snoozes: int, snoozedUntil: int, earlier: OutcomeState, plan: str }
type AnswerFate = SendAnswer | RecordEarlierDay | DropAnswer
pure def personAnswered(answered: OutcomeState): bool = answered == Done or answered == Skipped
pure def answeredAs(answer: HerAnswer): OutcomeState =
  if (answer == AnsweredDone) Done else if (answer == AnsweredNotToday) Skipped else Snoozed
pure def answeredBeforeTheChange(household: HouseholdDay, waiting: WaitingAnswer): bool =
  waiting.day > household.day and personAnswered(household.earlier) and waiting.plan != household.plan
pure def answerFate(household: HouseholdDay, waiting: WaitingAnswer): AnswerFate =
  if (waiting.day < household.day) {
    if (waiting.answer == AnsweredLater or personAnswered(household.earlier)) DropAnswer else RecordEarlierDay
  }
  else if (waiting.day > household.day) { if (answeredBeforeTheChange(household, waiting)) DropAnswer else SendAnswer }
  else if (personAnswered(household.state)) DropAnswer
  else if (waiting.answer != AnsweredLater) SendAnswer
  else if (household.state == Missed or household.snoozes >= maxSnoozes or waiting.until <= household.snoozedUntil) DropAnswer
  else SendAnswer
pure def householdAfter(household: HouseholdDay, waiting: WaitingAnswer): HouseholdDay =
  if (answerFate(household, waiting) == DropAnswer) household
  else if (answerFate(household, waiting) == RecordEarlierDay) { ...household, earlier: answeredAs(waiting.answer) }
  else {
    ...household, day: waiting.day, state: answeredAs(waiting.answer),
    snoozes: (if (waiting.day == household.day) household.snoozes else 0) + (if (waiting.answer == AnsweredLater) 1 else 0),
    snoozedUntil: if (waiting.answer == AnsweredLater) waiting.until else 0
  }
pure val householdValues: Set[HouseholdDay] = tuples(Set(0, 1), Set(Upcoming, Snoozed, Done, Missed), Set(0, 2), Set(0, 900003), Set(Upcoming, Skipped)).map(((on, now, laters, until, before)) =>
  { day: on, state: now, snoozes: laters, snoozedUntil: until, earlier: before, plan: "morning" })
pure val waitingValues: Set[WaitingAnswer] = tuples(Set(AnsweredDone, AnsweredNotToday, AnsweredLater), Set(0, 1, 2), Set(900003, 1800003), Set("morning", "evening")).map(((said, on, later, seen)) =>
  { answer: said, day: on, until: later, plan: seen })
pure def afterWaitingChange(asSheSawIt: str, hers: str, theirs: str): str =
  if (theirs == asSheSawIt) hers else theirs
pure def lawAWaitingAnswerCountsOnce(household: HouseholdDay, waiting: WaitingAnswer): bool =
  answerFate(householdAfter(household, waiting), waiting) == DropAnswer
pure def lawAWaitingAnswerNeverReplacesAPersons(household: HouseholdDay, waiting: WaitingAnswer): bool =
  ((waiting.day == household.day and personAnswered(household.state)) or
    (waiting.day < household.day and personAnswered(household.earlier)) or
    answeredBeforeTheChange(household, waiting)) implies householdAfter(household, waiting) == household
pure def lawHerAnswerStandsOverACountedMiss(household: HouseholdDay, waiting: WaitingAnswer): bool =
  (waiting.day == household.day and household.state == Missed and waiting.answer != AnsweredLater) implies
    householdAfter(household, waiting).state == answeredAs(waiting.answer)
pure def lawALaterDayStaysAsItIs(household: HouseholdDay, waiting: WaitingAnswer): bool =
  waiting.day < household.day implies
    (householdAfter(household, waiting).day == household.day and householdAfter(household, waiting).state == household.state and
      householdAfter(household, waiting).snoozes == household.snoozes)
pure def lawAFamilyChangeInBetweenStays(asSheSawIt: str, hers: str, theirs: str): bool =
  theirs != asSheSawIt implies afterWaitingChange(asSheSawIt, hers, theirs) == theirs
pure def lawAWaitingChangeAppliesOnce(asSheSawIt: str, hers: str, theirs: str): bool =
  afterWaitingChange(asSheSawIt, hers, afterWaitingChange(asSheSawIt, hers, theirs)) ==
    afterWaitingChange(asSheSawIt, hers, theirs)
```

### A tablet that starts without internet keeps the last list the household confirmed

Every time the household answers with the reminders, and every time it takes
one of hers, the tablet writes that list to its own storage: the native app's
private records, never the web page's storage. When the tablet starts, it
reads the kept list before it asks the household, so with no internet Grace
still shows today's reminders, asks about them at their times and takes her
answers, which wait as above. A list that has never been read from the
household is not made up: without a kept list the reminders stay unread.

The kept list belongs to the signed-in account and its household. It is erased
when she signs out, when another account signs in, when the household refuses
the tablet and when the account turns out to belong to another household. If the
tablet cannot erase it at once it tries again and shows it to nobody in the
meantime. It can be behind: a change the family made since then shows only
once the household answers, and the household's list then takes the kept
list's place. Titles and notes are in it, so it never goes into a log, a push
message or the native alarm store.

A list from the tablet is not the household's word on what is set. While
nothing of hers waits, Grace leaves the alarms Android holds as they are, and
a private notification stays, until the household answers. Once she answers or
changes a reminder without internet, the alarms follow the kept list with her
change in it.

```quint
type PlansSource = FromTheHousehold | FromTheTablet | PlansUnread | PlansRefused
type HouseholdReply = NoReplyYet | ListReply | RefusedReply
type KeptPlans = { account: str, household: str }
pure val noKeptPlans: KeptPlans = { account: "", household: "" }
pure val homeValues = Set("homeA", "homeB")
pure val signedInValues = Set("", "ownerA", "ownerB")
pure val replyValues = Set(NoReplyYet, ListReply, RefusedReply)
pure val keptPlansValues = Set(noKeptPlans, { account: "ownerA", household: "homeA" }, { account: "ownerB", household: "homeA" })
pure def plansSource(signedIn: str, keptPlans: KeptPlans, reply: HouseholdReply): PlansSource =
  if (reply == RefusedReply) PlansRefused
  else if (reply == ListReply) FromTheHousehold
  else if (signedIn != "" and keptPlans.account == signedIn) FromTheTablet
  else PlansUnread
pure def keptPlansAfter(signedIn: str, home: str, keptPlans: KeptPlans, reply: HouseholdReply): KeptPlans =
  if (signedIn == "" or reply == RefusedReply) noKeptPlans
  else if (reply == ListReply) { account: signedIn, household: home }
  else if (keptPlans.account == signedIn) keptPlans
  else noKeptPlans
pure def setsReminderAlarms(source: PlansSource, herChangesWait: bool): bool =
  source == FromTheHousehold or source == PlansRefused or (source == FromTheTablet and herChangesWait)
pure def lawOnlyTheHouseholdOrHerOwnChangeMovesAnAlarm(signedIn: str, keptPlans: KeptPlans, reply: HouseholdReply, herChangesWait: bool): bool =
  reply == NoReplyYet and setsReminderAlarms(plansSource(signedIn, keptPlans, reply), herChangesWait) implies
    (herChangesWait and signedIn != "" and keptPlans.account == signedIn)
pure def lawKeptPlansShowOnlyToTheirAccount(signedIn: str, keptPlans: KeptPlans, reply: HouseholdReply): bool =
  plansSource(signedIn, keptPlans, reply) == FromTheTablet implies (signedIn != "" and keptPlans.account == signedIn)
pure def lawTheHouseholdsListTakesTheKeptOnesPlace(signedIn: str, home: str, keptPlans: KeptPlans): bool =
  plansSource(signedIn, keptPlans, ListReply) == FromTheHousehold and
    (signedIn != "" implies keptPlansAfter(signedIn, home, keptPlans, ListReply) == { account: signedIn, household: home })
pure def lawSigningOutOrARefusalErasesTheKeptList(home: str, keptPlans: KeptPlans, reply: HouseholdReply, signedIn: str): bool =
  keptPlansAfter("", home, keptPlans, reply) == noKeptPlans and
    keptPlansAfter(signedIn, home, keptPlans, RefusedReply) == noKeptPlans
```

### Grace asks at the time, and once more half an hour later

Grace asks about a reminder at its time, and asks once more 30 minutes
later if it is still not answered: at most twice for one occurrence. Later
brings the sheet back after fifteen minutes with a chime, which is not another
time of asking, and she may say Later again when it comes back: at most twice
for one occurrence. A timer that stood still while the tablet slept never
decides what is due. Grace works that out again from the tablet's clock when
the tablet wakes, when she comes back on screen, when Android's own alarm
rings, and every 30 seconds while she is on screen. An occurrence already
answered is not asked again.

```quint
pure val dueRecheckMs: int = 30000
pure val reaskAfter: int = 1800000
pure val laterFor: int = 900000
pure val maxSnoozes: int = 2
pure val maxAsked: int = 2
pure def canRemindAgain(c: Calendar, by: CalendarActor): bool =
  by == CalendarClock and answerable(c) and beingAsked(c.outcome) and c.outcome.asked < maxAsked and
  c.reminder != ReminderOff and c.clock >= c.committed.startAt + reaskAfter and c.clock < c.committed.startAt + missedAfter
pure def remindAgain(c: Calendar, by: CalendarActor): Calendar =
  { ...c, reminder: ReminderShown, outcome: { ...c.outcome, state: Reminded, asked: c.outcome.asked + 1, saidAt: c.clock } }
pure def alwaysAskedAtMostTwice(c: Calendar): bool =
  c.outcome.asked >= 0 and c.outcome.asked <= maxAsked and c.outcome.snoozes >= 0 and c.outcome.snoozes <= maxSnoozes
pure def alwaysAskedAgainOnlyAfterHalfAnHour(c: Calendar): bool =
  c.outcome.asked == maxAsked implies c.clock >= c.committed.startAt + reaskAfter
pure def sometimesAskedAgain(c: Calendar): bool = c.outcome.asked == maxAsked
pure def sometimesLaterTwice(c: Calendar): bool = c.outcome.snoozes == maxSnoozes
```

### A sleeping tablet looks for changed reminders about every fifteen minutes

While Grace is not in front, Android lets her look at the household's
reminders about every fifteen minutes, whenever the tablet has internet, so a
reminder Susan adds, moves or removes on her phone changes the alarms of a
tablet that sleeps. The household works out the times in the tablet's own time
zone by the same rule Grace uses when she is awake. The alarms hold only
those times and whether each comes back weekly: no title and no name. The list
that came with them takes the place of the kept list above in the same look, so
a tablet that then wakes without internet shows the reminder its alarm rang
for. Appointments saved on the tablet keep their alarms, and the look also
brings the alerts for her Google appointments up to date.

A look that finds no answer keeps the alarms as they are, and so does a
sign-in that has lapsed. A household that refuses this account clears its
reminders' alarms and the kept list. A reminder that comes due while the look
is under way is asked at once. While an answer or change of hers is still
waiting on the tablet, while an alarm is just ringing, when Grace herself
changed the alarms or the kept list during the look and while Grace saves
power, a look changes nothing. When an alarm rings or she comes back to the
front, Grace asks the household at once rather than waiting for her next
regular look.

Android decides when a sleeping tablet may look, and in a long sleep that can
be hours apart. So a change made shortly before the reminder's time can come
too late: the old time may ring and find nothing due, and a new time may be
asked only at the second asking or when she next opens Grace. Companion never
says a change has already reached the tablet.

```quint
pure val lookEveryMs: int = 900000
type AlarmLook = KeepAlarms | TakeAlarms | ClearAlarms
pure def alarmsAfterLook(reply: HouseholdReply, answersWait: bool, alarmRinging: bool, changedMeanwhile: bool): AlarmLook =
  if (answersWait or alarmRinging or changedMeanwhile or reply == NoReplyYet) KeepAlarms
  else if (reply == RefusedReply) ClearAlarms
  else TakeAlarms
pure def keptPlansAfterLook(signedIn: str, home: str, keptPlans: KeptPlans, reply: HouseholdReply, look: AlarmLook): KeptPlans =
  if (look == KeepAlarms) keptPlans else keptPlansAfter(signedIn, home, keptPlans, reply)
pure def asksAtItsTime(dayState: OutcomeState, startsAt: int, clockNow: int): bool =
  dayState == Upcoming and startsAt > clockNow
pure def asksOnceMore(dayState: OutcomeState, timesAsked: int, startsAt: int, laterUntil: int, clockNow: int): bool =
  Set(Upcoming, Reminded, Snoozed).contains(dayState) and timesAsked < maxAsked and
  startsAt + reaskAfter > laterUntil and startsAt + reaskAfter > clockNow
pure def repeatsFromNextWeek(comesBack: bool, dayState: OutcomeState, startsAt: int, clockNow: int): bool =
  comesBack and (startsAt <= clockNow or dayState != Upcoming)
pure val dayStateValues = Set(Upcoming, Reminded, Snoozed, Done, Skipped, Missed)
pure val timesAskedValues = Set(0, 1, 2)
pure val startsAtValues = Set(0, 10, 1800000, 3600000)
pure val laterUntilValues = Set(0, 900010, 1800010, 2700000)
pure val clockNowValues = Set(0, 9, 10, 1800009, 1800010, 3600000)
pure def lawALookNeverUndoesHerAnswer(reply: HouseholdReply, answersWait: bool, alarmRinging: bool, changedMeanwhile: bool): bool =
  (answersWait or alarmRinging or changedMeanwhile) implies alarmsAfterLook(reply, answersWait, alarmRinging, changedMeanwhile) == KeepAlarms
pure def lawAFailedLookKeepsTheAlarms(answersWait: bool, alarmRinging: bool, changedMeanwhile: bool): bool =
  alarmsAfterLook(NoReplyYet, answersWait, alarmRinging, changedMeanwhile) == KeepAlarms
pure def lawALookChangesTheKeptListOnlyWithTheAlarms(signedIn: str, home: str, keptPlans: KeptPlans, reply: HouseholdReply, answersWait: bool, alarmRinging: bool, changedMeanwhile: bool): bool =
  val look = alarmsAfterLook(reply, answersWait, alarmRinging, changedMeanwhile)
  val after = keptPlansAfterLook(signedIn, home, keptPlans, reply, look)
  (look == KeepAlarms implies after == keptPlans) and (look == ClearAlarms implies after == noKeptPlans) and
    ((look == TakeAlarms and signedIn != "") implies after == { account: signedIn, household: home })
pure def lawAnAnsweredDaySetsNoAlarm(timesAsked: int, startsAt: int, laterUntil: int, clockNow: int): bool =
  Set(Done, Skipped, Missed).forall(answered =>
    not(asksAtItsTime(answered, startsAt, clockNow)) and not(asksOnceMore(answered, timesAsked, startsAt, laterUntil, clockNow)))
pure def lawNoAlarmIsSetForThePast(dayState: OutcomeState, timesAsked: int, startsAt: int, laterUntil: int, clockNow: int): bool =
  (asksAtItsTime(dayState, startsAt, clockNow) implies startsAt > clockNow) and
  (asksOnceMore(dayState, timesAsked, startsAt, laterUntil, clockNow) implies startsAt + reaskAfter > clockNow)
```

### Her voice counts only while Grace is listening

A spoken I did it counts only within 20 seconds of Grace asking, while she
is still asking; anything unclear records nothing. After a miss only a tap
records it. Grace's last asking and the answer are never later than the
tablet's clock.

While the reminder's sheet is on the screen, a few plain phrases answer it, and
only when they are all she said. "I did it" and "later" are recorded at once,
and Grace says what she wrote down. "Not today" is never recorded from her
voice: Grace asks her to tap it. When the 20 seconds are over, or Later was
already said as often as it may be, Grace asks for a tap as well. Any other
words are an ordinary request to Grace and leave the reminder as it is. A
spoken answer never opens the microphone by itself.

"I'm done", "Done", "It's done" and "All done" do not say what is done. While
Grace also waits for a step of Margaret's on a website, they are about the
website: "I'm done" [goes on with the task](./billCues.md) and nothing is
recorded for the reminder, which stays on the screen. "I did it" and a tap
still answer it.

```quint
pure val listenFor: int = 20000
type SpokenAnswer = SaysDidIt | SaysLater | SaysNotToday | SaysSomethingElse
type VoiceOutcome = RecordsDone | RecordsLater | AsksForHerTap | LeavesItToGrace
pure def spokenAnswer(heard: str): SpokenAnswer =
  if (Set("i did it", "yes i did it", "i did", "i already did it", "i did that", "did it", "done", "it's done", "all done", "i'm done").contains(heard)) SaysDidIt
  else if (Set("later", "ask me later", "remind me later", "in a little while", "not yet").contains(heard)) SaysLater
  else if (Set("not today", "skip it", "skip it today", "skip today").contains(heard)) SaysNotToday
  else SaysSomethingElse
pure def voiceOutcome(heard: str, sheetUp: bool, sinceAsked: int, laters: int): VoiceOutcome =
  if (not(sheetUp) or spokenAnswer(heard) == SaysSomethingElse) LeavesItToGrace
  else if (sinceAsked < 0 or sinceAsked > listenFor) AsksForHerTap
  else if (spokenAnswer(heard) == SaysDidIt) RecordsDone
  else if (spokenAnswer(heard) == SaysLater and laters < maxSnoozes) RecordsLater
  else AsksForHerTap
pure def saysOnlyDone(heard: str): bool = Set("done", "it's done", "all done", "i'm done").contains(heard)
pure def reminderAnswer(heard: str, sheetUp: bool, websiteWaits: bool, sinceAsked: int, laters: int): VoiceOutcome =
  if (websiteWaits and saysOnlyDone(heard)) LeavesItToGrace else voiceOutcome(heard, sheetUp, sinceAsked, laters)
pure val heardValues = Set("i did it", "i'm done", "done", "later", "not today", "i did it yesterday", "")
pure val sheetUpValues = Set(true, false)
pure val sinceAskedValues = Set(-1, 0, 20000, 20001)
pure val latersValues = Set(0, 1, 2)
pure def lawHerVoiceRecordsOnlyWhileGraceAsks(heard: str, sheetUp: bool, sinceAsked: int, laters: int): bool =
  Set(RecordsDone, RecordsLater).contains(voiceOutcome(heard, sheetUp, sinceAsked, laters)) implies
    (sheetUp and sinceAsked >= 0 and sinceAsked <= listenFor)
pure def lawNotTodayAloudAsksForHerTap(heard: str, sinceAsked: int, laters: int): bool =
  spokenAnswer(heard) == SaysNotToday implies voiceOutcome(heard, true, sinceAsked, laters) == AsksForHerTap
pure def lawUnclearWordsRecordNothing(heard: str, sheetUp: bool, sinceAsked: int, laters: int): bool =
  spokenAnswer(heard) == SaysSomethingElse implies voiceOutcome(heard, sheetUp, sinceAsked, laters) == LeavesItToGrace
pure def lawDoneIsAboutTheWebsiteThatWaits(heard: str, sheetUp: bool, sinceAsked: int, laters: int): bool =
  (saysOnlyDone(heard) implies reminderAnswer(heard, sheetUp, true, sinceAsked, laters) == LeavesItToGrace) and
  (not(saysOnlyDone(heard)) implies reminderAnswer(heard, sheetUp, true, sinceAsked, laters) == voiceOutcome(heard, sheetUp, sinceAsked, laters)) and
  reminderAnswer(heard, sheetUp, false, sinceAsked, laters) == voiceOutcome(heard, sheetUp, sinceAsked, laters)
pure def alwaysVoiceOnlyWhileListening(c: Calendar): bool =
  (c.outcome.how == ByVoice implies (c.outcome.at <= c.outcome.saidAt + listenFor and c.outcome.saidAt <= c.outcome.at)) and
  c.outcome.saidAt <= c.clock and c.outcome.at <= c.clock
```

### An occurrence not answered within the hour is missed, and the family hears only of one they asked to

An hour after its time an occurrence still not answered is Missed; Later
never moves that hour. The family is told of a missed reminder only when its
plan says to tell them; the Companion's alert is raised by the service that
watches the occurrence, two minutes after the hour so the tablet's own word
can reach it first, and the tablet says only what it saw. A late tap of I
did it, by Margaret or by Susan, still records Done, stamped with the
tablet's time when the tap reached it, not the reminder's time, and ends the
alert.

A time already past when a reminder is added, or when its time or days are
changed, does not count: Grace never asks about it or calls it missed, and the
family is never told of it. The reminder starts with its next time to come. If
she had already answered that day, or it was already missed, and the new time
has passed too, what was recorded stays. A reminder said Once needs a time
still to come.

```quint
pure val missedAfter: int = 3600000
pure def timeCounts(startAt: int, countsFrom: int): bool = startAt >= countsFrom
pure def keepsTodaysAnswer(recorded: OutcomeState, startAt: int, countsFrom: int): bool =
  (recorded == Missed or personAnswered(recorded)) and not(timeCounts(startAt, countsFrom))
pure def onceIsTooLate(repeats: Recurrence, startAt: int, now: int): bool =
  repeats == Once and not(timeCounts(startAt, now))
pure def lawAnAnswerIsAskedForAgainOnlyAtATimeToCome(recorded: OutcomeState, startAt: int, countsFrom: int): bool =
  (personAnswered(recorded) and not(keepsTodaysAnswer(recorded, startAt, countsFrom))) implies timeCounts(startAt, countsFrom)
pure def lawASavedOnceReminderIsAlwaysAsked(startAt: int, now: int): bool =
  timeCounts(startAt, now) iff not(onceIsTooLate(Once, startAt, now))
pure val startAtValues = Set(0, 3, 3600000)
pure val countsFromValues = Set(0, 3, 4, 3600000)
pure def canMarkMissed(c: Calendar, by: CalendarActor): bool =
  by == CalendarClock and answerable(c) and not(finished(c.outcome)) and c.clock >= c.committed.startAt + missedAfter
pure def markMissed(c: Calendar, by: CalendarActor): Calendar =
  { ...c, outcome: { ...c.outcome, state: Missed },
    reminder: if (c.reminder == ReminderOff) ReminderOff else ReminderDismissed }
pure def familyAlert(c: Calendar): bool =
  answerable(c) and c.outcome.state == Missed and c.committed.reminder.tellFamily
pure def alwaysMissedOnlyAfterTheHour(c: Calendar): bool =
  c.outcome.state == Missed implies c.clock >= c.committed.startAt + missedAfter
pure def lawLateDoneEndsTheAlert(c: Calendar, how: HowConfirmed, by: CalendarActor): bool =
  canMarkDone(c, how, by) implies not(familyAlert(markDone(c, how, by)))
pure def lawDoneIsStampedWhenItReachesTheTablet(c: Calendar, how: HowConfirmed, by: CalendarActor): bool =
  canMarkDone(c, how, by) implies markDone(c, how, by).outcome.at == c.clock
pure def lawFamilyHearsOnlyWhatTheyAskedFor(c: Calendar): bool =
  familyAlert(c) implies (c.committed.reminder.tellFamily and c.outcome.state == Missed and c.identity.kind == Reminder)
pure def sometimesFamilyAlerted(c: Calendar): bool = familyAlert(c)
pure def sometimesDoneAfterMissed(c: Calendar): bool = c.outcome.state == Done and c.outcome.at >= c.committed.startAt + missedAfter
```

### Telling the family is offered only while an alert can reach them

Tell Susan if it's not done is offered only while the service that watches
reminders may send alerts and can reach her phone's push service, her phone is
set up for them and she has Missed reminders turned on. Otherwise the choice is
off and the form says which of those is missing, on the tablet and in the
Companion. A phone that is set up is never blamed for a push service Grace
cannot use yet: the form then says Grace can't send these alerts yet. A choice
made just before an alert became impossible is saved as off. While the tablet or the
Companion cannot ask the service, it does not know, and says so. A reminder
that already tells her keeps its choice and can always be changed to not
telling, and its detail says that she is not being told and why. Her quiet hours only
hold an alert, so they change nothing here. The service answers with one of
these words and never with the reason's private detail.

```quint
type FamilyAlerts = AlertsUnknown | AlertsNotOpen | NoPhoneForAlerts | AlertsTurnedOff | AlertsOn
pure def familyAlertsFor(mayPush: bool, phones: int, reachable: int, missedRemindersOn: bool): FamilyAlerts =
  if (not(mayPush)) AlertsNotOpen
  else if (phones <= 0) NoPhoneForAlerts
  else if (reachable <= 0) AlertsNotOpen
  else if (not(missedRemindersOn)) AlertsTurnedOff
  else AlertsOn
pure def mayChooseTellFamily(alerts: FamilyAlerts, telling: bool): bool = telling or alerts == AlertsOn
pure def lawTellingIsOfferedOnlyWhenAnAlertCanArrive(mayPush: bool, phones: int, reachable: int, missedRemindersOn: bool): bool =
  mayChooseTellFamily(familyAlertsFor(mayPush, phones, reachable, missedRemindersOn), false) iff
    (mayPush and phones > 0 and reachable > 0 and missedRemindersOn)
pure def lawASetUpPhoneIsNeverBlamed(mayPush: bool, phones: int, reachable: int, missedRemindersOn: bool): bool =
  phones > 0 implies familyAlertsFor(mayPush, phones, reachable, missedRemindersOn) != NoPhoneForAlerts
pure def lawTellingCanAlwaysBeTurnedOff(alerts: FamilyAlerts): bool = mayChooseTellFamily(alerts, true)
pure val phonesValues = Set(0, 1, 2)
pure val reachableValues = Set(0, 1, 2)
```

### The detail offers I did it only while it can be answered, and each outcome has one word

A reminder's detail and its due sheet offer I did it only while her tap can
record it: while Grace is asking, after Later, or once it was missed. Not
today is offered while it is still to come or being asked about. Each
outcome has one word on the tablet and one in the Companion:

| Outcome | Tablet | Companion |
|---|---|---|
| Upcoming | its time | its time |
| Reminded | Due now | Asking now |
| Snoozed | Asks again at 8:15 | Asks again at 8:15 |
| Done | Done 8:04, or Done · Susan marked it when Susan tapped it | Done 8:04, or Done · you marked it when Susan tapped it |
| Skipped | Skipped today | Skipped today |
| Missed | Not done yet | Not marked done |
| not finished while the tablet is offline | (never) | Not known · tablet offline |

The tablet never says an outcome is not known: it is the tablet that
records it. The Companion says Not known only for one not yet finished
while the tablet cannot be reached, never for one done, skipped or missed.
Nothing says Done before a person said so, and a Done that Susan tapped
says so on both. The Companion's Missed word says what the tablet observed,
not a judgement.

```quint
type OutcomeWord = AtItsTime | DueNow | AskingNow | AsksAgainAt | DoneAt | DoneSusanMarkedIt | DoneYouMarkedIt
  | SkippedToday | NotDoneYet | NotMarkedDone | NotKnownOffline
pure def offersDone(c: Calendar): bool = canMarkDone(c, ByTap, CalendarUser)
pure def offersNotToday(c: Calendar): bool = canSkipReminder(c, ByTap, CalendarUser)
pure def tabletWord(o: ReminderOutcome): OutcomeWord =
  if (o.state == Reminded) DueNow
  else if (o.state == Snoozed) AsksAgainAt
  else if (o.state == Done) (if (o.who == Caregiver) DoneSusanMarkedIt else DoneAt)
  else if (o.state == Skipped) SkippedToday
  else if (o.state == Missed) NotDoneYet
  else AtItsTime
pure def companionWord(o: ReminderOutcome, tabletReachable: bool): OutcomeWord =
  if (not(tabletReachable) and not(finished(o))) NotKnownOffline
  else if (o.state == Reminded) AskingNow
  else if (o.state == Snoozed) AsksAgainAt
  else if (o.state == Done) (if (o.who == Caregiver) DoneYouMarkedIt else DoneAt)
  else if (o.state == Skipped) SkippedToday
  else if (o.state == Missed) NotMarkedDone
  else AtItsTime
pure def lawDoneIsOfferedOnlyWhileItCanBeAnswered(c: Calendar): bool =
  offersDone(c) implies (answerable(c) and (beingAsked(c.outcome) or c.outcome.state == Missed))
pure def lawTheTabletAlwaysKnows(o: ReminderOutcome): bool = tabletWord(o) != NotKnownOffline
pure def lawNotKnownOnlyWhileOffline(o: ReminderOutcome, tabletReachable: bool): bool =
  (companionWord(o, tabletReachable) == NotKnownOffline) iff (not(tabletReachable) and not(finished(o)))
pure def lawDoneWordOnlyWhenDone(o: ReminderOutcome, tabletReachable: bool): bool =
  ((tabletWord(o) == DoneAt or tabletWord(o) == DoneSusanMarkedIt) iff (o.state == Done)) and
  ((companionWord(o, tabletReachable) == DoneAt or companionWord(o, tabletReachable) == DoneYouMarkedIt) iff o.state == Done) and
  (tabletWord(o) == DoneSusanMarkedIt iff (o.state == Done and o.who == Caregiver)) and
  (companionWord(o, tabletReachable) == DoneYouMarkedIt iff (o.state == Done and o.who == Caregiver))
pure val oValues = Set(noOutcome, { ...noOutcome, state: Reminded, asked: 1 }, { ...noOutcome, state: Snoozed, asked: 1, snoozes: 1 },
  { ...noOutcome, state: Done, asked: 1, who: ThePerson, how: ByTap }, { ...noOutcome, state: Done, asked: 1, who: Caregiver, how: InCompanion },
  { ...noOutcome, state: Skipped, who: ThePerson, how: ByTap }, { ...noOutcome, state: Missed, asked: 2 })
```

## Story: Get to an appointment

> As Margaret, I want an appointment to say how I get there, Car service,
> Susan drives or I'll get there myself, to offer me a ride when I need one,
> and to show my ride once it is booked, without a ride ever being a row of
> its own.

An appointment's detail has one row, Getting there, with Car service, Susan
drives and I'll get there myself. While she has not chosen, or chose Car
service, and no ride is booked for it, the detail offers Get a ride, which
opens Rides with a draft to the appointment's place and time; nothing is
booked until her own tap in Rides. Once the ride company accepted the ride,
the calendar's store links it, and the appointment's row says "Ride at 9:20
am" under its place. A ride is never its own row, and a ride with no
appointment stays off the calendar. Delivery windows and visits are ordinary
appointments with an icon. There is no phone-call button.

### An appointment says how she gets there, and offers Get a ride only while a car may be needed

Only a saved appointment says how she gets there; a bill or a reminder never
does. She may change it while no ride is linked to it. Get a ride is offered
only for a saved appointment with no ride linked, while she has not chosen or
chose Car service.

```quint
type GettingThere = NotChosen | CarService | FamilyDrives | OnMyOwn
pure def wantsCar(c: Calendar): bool = c.getting == NotChosen or c.getting == CarService
pure def offersRide(c: Calendar): bool =
  c.identity.kind == Appointment and c.hasSaved and c.phase == Saved and wantsCar(c) and c.rideAt == 0
pure def canChooseGettingThere(c: Calendar, way: GettingThere, by: CalendarActor): bool =
  by == CalendarUser and c.phase == Saved and c.identity.kind == Appointment and c.rideAt == 0
pure def chooseGettingThere(c: Calendar, way: GettingThere, by: CalendarActor): Calendar = { ...c, getting: way }
pure def alwaysOnlyAppointmentsSayHowToGetThere(c: Calendar): bool =
  (c.identity.kind != Appointment or not(c.hasSaved)) implies (c.getting == NotChosen and c.rideAt == 0)
pure def lawNoRideOfferedWhenSomeoneDrives(c: Calendar): bool =
  (c.getting == FamilyDrives or c.getting == OnMyOwn or c.rideAt != 0) implies not(offersRide(c))
pure def sometimesSusanDrives(c: Calendar): bool = c.getting == FamilyDrives and c.phase == Saved
pure def sometimesRideOffered(c: Calendar): bool = offersRide(c)
```

### A ride shows on its appointment only once its company accepted it

Only the calendar's store links a ride, once the ride company accepted it,
to a saved appointment that may need a car, at a pick-up before the
appointment starts; linking it marks the appointment Car service. The store
unlinks it when the ride is cancelled. A linked ride stays with its
appointment through edits.

```quint
pure def canLinkRide(c: Calendar, at: int, by: CalendarActor): bool =
  by == CalendarStore and c.phase == Saved and c.identity.kind == Appointment and wantsCar(c) and
  at > 0 and at < c.committed.startAt
pure def linkRide(c: Calendar, at: int, by: CalendarActor): Calendar = { ...c, rideAt: at, getting: CarService }
pure def canUnlinkRide(c: Calendar, by: CalendarActor): bool = by == CalendarStore and c.rideAt != 0
pure def unlinkRide(c: Calendar, by: CalendarActor): Calendar = { ...c, rideAt: 0 }
pure def alwaysRideOnlyWhereACarIsWanted(c: Calendar): bool =
  c.rideAt != 0 implies (c.rideAt > 0 and c.identity.kind == Appointment and c.hasSaved and c.getting == CarService)
pure def stepRideOnlyFromTheStore(before: Calendar, via: str, after: Calendar): bool =
  (after.rideAt != before.rideAt and after.rideAt != 0) implies via == "linkRide"
pure def sometimesRideShown(c: Calendar): bool = c.rideAt > 0 and c.phase == Saved
pure val atValues = Set(-1, 0, 2, 3, 3600000)
```

## Story: Keep repeating entries distinct

> As a user, I want recurring appointments and bills to appear as distinct
> occurrences so that finishing this month's task does not finish next month's.

### Recurrence creates another occurrence rather than changing an existing identity

A recurring series has a stable series ID and an explicit recurrence rule.
Deleting one occurrence leaves its series rule available for later dates;
Calendar view's deleted-series tombstone alone blocks materializing an entire
canceled series. The calendar adapter computes the next valid local date in the named timezone,
then supplies its validated instants. Monthly recurrence preserves the original local day of the month and skips
months that do not contain that day, matching the prototype's `evOn`
predicate. January 31 therefore next occurs March 31; it does not clamp to
February's last day or roll into March. Use calendar arithmetic, never a fixed
number of seconds. Weekly recurrence preserves the local weekday and wall time.
An invalid or ambiguous local time requires an explicit validated resolution
before an occurrence is materialized; the adapter cannot silently choose one. The registry creates a new machine after checking that the
new occurrence ID is unused; the prior occurrence, receipt and reminder remain
independent. A following bill requires a distinct verified invoice/cycle reference
and source evidence before it becomes payable: Calendar view's publishing
checks `followingAllowed` against every live saved member of the bill's series,
so a series' bills are materialized in date order. Its amount and provider evidence
are fetched for that bill, never copied from the last payment. Two calendar
entries for the same invoice still resolve the same payment ledger entry.

```quint
pure def followingAllowed(c: Calendar, nextId: str, nextBillRef: str, nextSourceRef: str, details: EntryDetails): bool =
  c.hasSaved and c.committed.recurrence != Once and
  nextId != "" and nextId != c.identity.occurrenceId and validDetails(details) and
  details.startAt > c.committed.startAt and details.seriesId == c.committed.seriesId and
  details.recurrence == c.committed.recurrence and details.timezone == c.committed.timezone and
  (c.identity.kind == Appointment implies nextBillRef == "") and
  (c.identity.kind == Bill implies (nextBillRef != "" and nextBillRef != c.identity.billRef and nextSourceRef != ""))
pure def followingIdentity(identity: EntryIdentity, nextId: str, nextBillRef: str, nextSourceRef: str): EntryIdentity =
  { ...identity, occurrenceId: nextId, billRef: nextBillRef, sourceRef: nextSourceRef }
pure def lawFollowingKeepsAccount(identity: EntryIdentity, nextId: str, nextBillRef: str, nextSourceRef: str): bool =
  val following = followingIdentity(identity, nextId, nextBillRef, nextSourceRef)
  following.owner == identity.owner and following.calendarId == identity.calendarId and
  following.billOrigin == identity.billOrigin and following.billAccount == identity.billAccount and
  following.occurrenceId == nextId and following.billRef == nextBillRef and following.sourceRef == nextSourceRef
pure def sometimesRecurring(c: Calendar): bool = c.hasSaved and c.committed.recurrence != Once
```

### Simulation includes appointments, bills, reminders, incomplete drafts and recurring dates

Sample instants have no production meaning. The model places no fixed limit on
calendar entries, users, providers, duration or recurrence count. The sample
times reach a reminder's time, Grace's listening window, Later, the second
asking and the missed hour.

```quint
pure val appointmentIdentity: EntryIdentity = {
  owner: "ownerA", calendarId: "calendarA", occurrenceId: "visitA", sourceRef: "manual", sourceAccount: 0,
  kind: Appointment, billRef: "", billOrigin: "", billAccount: ""
}
pure val billIdentity: EntryIdentity = {
  owner: "ownerA", calendarId: "calendarA", occurrenceId: "periodA", sourceRef: "messageA", sourceAccount: 0,
  kind: Bill, billRef: "billA", billOrigin: "https://biller.example", billAccount: "billerAccount"
}
pure val timedDetails: EntryDetails = {
  title: "Appointment", location: "Clinic", participant: "", notes: "", startAt: 3, endAt: 4, timezone: "America/New_York", allDay: false,
  seriesId: "", recurrence: Once, reminderEnabled: true, leadTime: 1, important: false, reminder: noReminder
}
pure val repeatingDetails: EntryDetails = {
  title: "Bill due", location: "", participant: "", notes: "", startAt: 5, endAt: 6, timezone: "America/New_York", allDay: true,
  seriesId: "seriesA", recurrence: Monthly, reminderEnabled: true, leadTime: 2, important: false, reminder: noReminder
}
pure val reminderIdentity: EntryIdentity = {
  owner: "ownerA", calendarId: "tablet", occurrenceId: "reminderA", sourceRef: "", sourceAccount: 0,
  kind: Reminder, billRef: "", billOrigin: "", billAccount: ""
}
pure val dailyReminderDetails: EntryDetails = {
  title: "Water the plants", location: "", participant: "", notes: "", startAt: 3, endAt: 3, timezone: "America/New_York", allDay: false,
  seriesId: "plantsSeries", recurrence: Daily, reminderEnabled: true, leadTime: 0, important: false,
  reminder: { planId: "plantsPlan", tellFamily: true, days: List(), photoRef: "" }
}
pure val walkDetails: EntryDetails = {
  ...dailyReminderDetails, title: "Short walk", seriesId: "walkSeries", recurrence: OnDays,
  reminder: { planId: "walkPlan", tellFamily: false, days: List(1, 3, 5), photoRef: "" }
}
pure val dayBeforeDetails: EntryDetails =
  { ...timedDetails, title: "Doctor appointment", startAt: 7200000, endAt: 10800000, leadTime: 86400000 }
pure val savedDailyReminder: Calendar =
  save(approveSave(create(initial, reminderIdentity, dailyReminderDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore)
pure val nowValues = Set(3, 5, 8, 10003, 900003, 1800003, 1810003, 3600000, 3600003, 3700003, 6300000)
pure val untilValues = Set(4, 7, 900003, 1800003, 1810003, 2700003, 3600000, 6300000)
pure val eval_witness_sometimesLaterTwice = (
  ("create", reminderIdentity, dailyReminderDetails, CalendarUser),
  ("approveSave", 1, CalendarUser),
  ("save", 1, true, CalendarStore),
  ("advanceTime", 3, CalendarClock),
  ("showReminder", CalendarClock),
  ("snooze", 900003, CalendarUser),
  ("advanceTime", 900003, CalendarClock),
  ("showReminder", CalendarClock),
  ("snooze", 1800003, CalendarUser)
)
pure val wayValues = Set(NotChosen, CarService, FamilyDrives, OnMyOwn)
pure val howValues = Set(ByTap, ByVoice, InCompanion, NotConfirmed)
pure val identityValues = Set(noIdentity, appointmentIdentity, billIdentity, reminderIdentity)
pure val detailsValues = Set(noDetails, timedDetails, repeatingDetails, { ...timedDetails, recurrence: Weekly, seriesId: "weeklySeries" },
  dailyReminderDetails, walkDetails, dayBeforeDetails, { ...timedDetails, leadTime: 0 },
  { ...walkDetails, reminder: { ...walkDetails.reminder, days: List(3, 1) } })
pure val draftValues = detailsValues
pure val formValues = detailsValues
pure val latestValues = Set(timedDetails, { ...timedDetails, title: "Changed elsewhere", startAt: 5, endAt: 6 })
pure val versionValues = Set("", "v1", "v2")
pure val nextIdValues = Set("", "periodA", "periodB")
pure val nextBillRefValues = Set("", "billA", "billB")
pure val nextSourceRefValues = Set("", "messageA", "messageB")
pure val weight_save = 5
pure val weight_showReminder = 5
pure val weight_advanceTime = 3
pure val weight_markDone = 3
pure val weight_remindAgain = 3
pure val weight_confirmDelete = 3
```

## Story: Browse my calendar and select the right occurrence

> As a user, I want a day, week or month view of my own calendar, with each
> occurrence shown once and the selected occurrence opening its own details.

### A calendar view filters by owner, calendar and an explicit time interval

The UI computes its day/week/month interval in the chosen timezone and passes
that interval here. An entry is visible when its interval overlaps the view;
ending exactly at the view's start or starting at its end is excluded. Deleted
entries are hidden. Editing a saved entry keeps its committed occurrence visible
until Save. The returned order is registry order; presentation sorts by the
committed start time without changing identities.

```quint
pure def inView(c: Calendar, owner: str, calendarId: str, fromTime: int, untilTime: int): bool =
  c.hasSaved and c.phase != Deleted and c.identity.owner == owner and
  c.identity.calendarId == calendarId and fromTime < untilTime and
  c.committed.startAt < untilTime and c.committed.endAt > fromTime
pure def visibleEntries(entries: List[Calendar], owner: str, calendarId: str, fromTime: int, untilTime: int): List[Calendar] =
  entries.select(c => inView(c, owner, calendarId, fromTime, untilTime))
type ViewQuery = { owner: str, calendarId: str, fromTime: int, untilTime: int }
pure def lawViewExcludesAnotherOwner(c: Calendar, query: ViewQuery): bool =
  c.identity.owner != query.owner implies not(inView(c, query.owner, query.calendarId, query.fromTime, query.untilTime))
pure def lawEmptyIntervalHasNoEntry(c: Calendar, query: ViewQuery): bool =
  query.fromTime >= query.untilTime implies not(inView(c, query.owner, query.calendarId, query.fromTime, query.untilTime))
pure def lawDeletedEntryIsHidden(c: Calendar, query: ViewQuery): bool =
  c.phase == Deleted implies not(inView(c, query.owner, query.calendarId, query.fromTime, query.untilTime))
pure val queryValues = Set(
  { owner: "ownerA", calendarId: "calendarA", fromTime: 0, untilTime: 6 },
  { owner: "ownerB", calendarId: "calendarA", fromTime: 0, untilTime: 6 },
  { owner: "ownerA", calendarId: "calendarB", fromTime: 0, untilTime: 6 },
  { owner: "ownerA", calendarId: "calendarA", fromTime: 6, untilTime: 0 })
```

### Registering an occurrence replaces its own identity instead of adding a duplicate

The registry includes deletion tombstones. Upsert removes every prior row with
that owner/calendar/occurrence key, then appends exactly the current occurrence.
It never replaces another owner's or another calendar's same-named occurrence.
An empty or unbound occurrence cannot be registered. Every imported value
satisfies the complete occurrence invariants. Older or conflicting same-
revision snapshots are refused, and a deleted occurrence cannot be resurrected
by a late import or callback. The complete identity of an existing occurrence
must match, including its source and bill reference; a higher content revision
does not authorize retargeting the bill. This import boundary does not handle
live reminder updates: Calendar view routes them to its actual stored row.
Calendar view's selection returns no entry for a missing or ambiguous key,
rather than displaying somebody else's entry.

```quint
pure def sameOccurrence(left: Calendar, right: Calendar): bool =
  left.identity.owner == right.identity.owner and left.identity.calendarId == right.identity.calendarId and
  left.identity.occurrenceId == right.identity.occurrenceId
pure def validState(c: Calendar): bool =
  alwaysIdentityIsBound(c) and alwaysSavedEntryIsComplete(c) and alwaysSavedPhaseHasEntry(c) and
  alwaysEmptyHasNoSavedEntry(c) and alwaysCalendarCounters(c) and alwaysStorageErrorHasContext(c) and
  alwaysSaveApprovalIsCurrent(c) and alwaysDeletedHasNoReminder(c) and alwaysReminderHasEntry(c) and
  alwaysSavedEntryFitsItsKind(c) and alwaysReminderComesAtItsTime(c) and alwaysOnlyRemindersHaveOutcomes(c) and
  alwaysAnsweredSaysWhoAndHow(c) and alwaysAskedAtMostTwice(c) and alwaysAskedAgainOnlyAfterHalfAnHour(c) and
  alwaysVoiceOnlyWhileListening(c) and alwaysMissedOnlyAfterTheHour(c) and
  alwaysOnlyAppointmentsSayHowToGetThere(c) and alwaysRideOnlyWhereACarIsWanted(c)
pure def admissibleOccurrence(entries: List[Calendar], incoming: Calendar): bool =
  validState(incoming) and validIdentity(incoming.identity) and incoming.hasSaved and
  (incoming.phase == Saved or incoming.phase == Deleted) and
  entries.every(c => not(sameOccurrence(c, incoming)) or
    (c.identity == incoming.identity and (c == incoming or (c.phase != Deleted and incoming.revision > c.revision))))
pure def upsertOccurrence(entries: List[Calendar], incoming: Calendar): List[Calendar] =
  if (admissibleOccurrence(entries, incoming))
    entries.select(c => not(sameOccurrence(c, incoming))).append(incoming)
  else entries
pure def lawOccurrenceIdentityIsSymmetric(left: Calendar, right: Calendar): bool =
  sameOccurrence(left, right) == sameOccurrence(right, left)
pure def lawDistinctOwnersAreDistinctOccurrences(left: Calendar, right: Calendar): bool =
  left.identity.owner != right.identity.owner implies not(sameOccurrence(left, right))
pure def lawImportCannotChangeIdentity(entries: List[Calendar], incoming: Calendar): bool =
  admissibleOccurrence(entries, incoming) implies
    entries.every(c => sameOccurrence(c, incoming) implies c.identity == incoming.identity)
```

### An admitted upsert leaves one current row and refused updates preserve the registry

```quint
pure def lawUpsertLeavesOne(entries: List[Calendar], incoming: Calendar): bool =
  admissibleOccurrence(entries, incoming) implies
    upsertOccurrence(entries, incoming).select(c => sameOccurrence(c, incoming)).length() == 1
pure def lawRefusedUpsertPreservesEntries(entries: List[Calendar], incoming: Calendar): bool =
  not(admissibleOccurrence(entries, incoming)) implies upsertOccurrence(entries, incoming) == entries
pure val incomingValues = Set(initial,
  approveSave(create(initial, appointmentIdentity, timedDetails, CalendarUser), 1, CalendarUser),
  save(approveSave(create(initial, appointmentIdentity, timedDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore),
  save(approveSave(create(initial, billIdentity, repeatingDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore),
  savedDailyReminder)
pure val leftValues = incomingValues
pure val rightValues = incomingValues
pure val entriesValues = Set(List(initial),
  List(save(approveSave(create(initial, appointmentIdentity, timedDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore)),
  List(save(approveSave(create(initial, billIdentity, repeatingDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore),
    save(approveSave(create(initial, billIdentity, repeatingDetails, CalendarUser), 1, CalendarUser), 1, true, CalendarStore)))
pure val ownerValues = Set("", "ownerA", "ownerB")
pure val calendarIdValues = Set("", "calendarA", "calendarB")
```

### Grace's reminder dismissal reply action binds only the person-admitted dismiss step

```quint
import agentAction.* from "../kinds/agentAction"
pure val dismissReminderAction: AgentAction = { name: "dismissReminder", machine: reflected, does: "dismissReminder", as: senderName(CalendarUser), irreversible: false }
```
