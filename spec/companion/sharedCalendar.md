# Companion shared calendar

The Calendar tab of the Companion is her calendar shared with her circle, backed by a per-entry history that is never shortened: the month title (tap it for the month grid), a week strip and the day's list. Each day has one **Reminders** row that sums up that day's reminders with how each went, and appointments are rows of their own; a ride is never its own row. The **+** sheet adds an appointment (when, where, **Getting there**) or a plain generic reminder in the calendar's words: free-text title, optional note and photo, its times, Repeats (Every day, Some days or Once) and `tellFamily` (off by default). There are no hardcoded medication categories; reminding to take medication is simply a normal reminder a user can add. Both Margaret (`SeniorOwner`) on her tablet and permitted companions (`PrimaryCaregiver`, `CaregiverEditor`, `CareHelper`) can symmetrically create, edit, delete, mark done, skip, and snooze reminders, and permitted editors can edit appointments too. Rows show "Added by Susan" with her photo. An appointment or a visit has a **Grace tells** her switch (it names her as this caregiver calls her: "Grace tells Mom" for Susan); a reminder has none, because Grace speaks it at its time. With the switch on, her tablet shows the notice "Susan added Dr. Patel · Tuesday at 2 pm" with OK and Take it off; Grace never announces it on her own, and says it only when Margaret opens Grace or asks what's new. The receipt reads "Grace will tell" her, then she "saw it · 2:10 pm" or she "took it off · 2:12 pm", each with the name she is called by. Getting there comes from the [calendar](../app/calendar.md) and the [ride records](../concierge/ridePlanning.md), never from guessing by place name. She can always take an entry off from her tablet, deleting someone else's entry needs a reason kept in its history, and a caregiver's personal events are never copied into her calendar. Grace has no connection to a caregiver's Google Calendar, Apple iCloud, Outlook/M365 or `.ics` feed yet, so the Companion offers none and never says one is connected.

## Story: Add an appointment or a reminder Margaret sees on her tablet

> As Susan, I want to add an appointment or a reminder in the same words her
> tablet uses, choose whether Grace tells Margaret by a notice on her tablet, and
> see whether she saw it or took it off.

### Creating an entry records its author, and Grace tells her only by the notice when the switch is on

Creating an appointment or a reminder records its author, kind and title. With Grace tells her on for an appointment, the receipt starts as Grace will tell her; switching it off before she saw it clears the receipt. Only her own OK on the tablet's notice makes it she saw it, with the time, and that is added to the entry's history.

```quint
import calendar as CAL from "../app/calendar"
import ridePlanning as RP from "../concierge/ridePlanning"

type CalendarRole = SeniorOwner | PrimaryCaregiver | CaregiverEditor | CareHelper | FamilyMember | CalendarProvider
type EventPhase = NoEvent | ActiveEvent | DeletedEvent
type EventKind = Appointment | FamilyVisit | Reminder | OtherEvent
type GraceReceipt = ReceiptNone | GraceWillTell | SheSawIt | SheTookItOff
type ExternalProvider = GoogleCal | AppleIcloud | OutlookM365 | IcsFeed
type SyncDirection = BothWays | IntoDayOnly | OutToProviderOnly
type ExternalVisibility = CaregiverPersonal | SharedWithSenior

type ExternalItem = {
  extId: str,
  provider: ExternalProvider,
  visibility: ExternalVisibility,
  importedToShared: bool
}

type HistoryRecord = {
  seqNum: int,
  actor: CalendarRole,
  changeKind: str,
  reason: str,
  receipt: GraceReceipt
}

type SharedCalendar = {
  phase: EventPhase,
  author: CalendarRole,
  kind: EventKind,
  title: str,
  notes: str,
  photoRef: str,
  place: str,
  gettingThere: CAL::GettingThere,
  repeats: CAL::Recurrence,
  days: List[int],
  tellFamily: bool,
  reminderOutcome: CAL::OutcomeState,
  reminderSnoozes: int,
  graceTells: bool,
  graceReceipt: GraceReceipt,
  receiptAtMin: int,
  deletedBy: CalendarRole,
  deleteReason: str,
  history: List[HistoryRecord],
  nextSeq: int,
  syncConnected: bool,
  syncProvider: ExternalProvider,
  syncDirection: SyncDirection,
  externalItems: List[ExternalItem]
}

pure val initial: SharedCalendar = {
  phase: NoEvent,
  author: SeniorOwner,
  kind: Appointment,
  title: "",
  notes: "",
  photoRef: "",
  place: "",
  gettingThere: CAL::NotChosen,
  repeats: CAL::Once,
  days: List(),
  tellFamily: false,
  reminderOutcome: CAL::Upcoming,
  reminderSnoozes: 0,
  graceTells: false,
  graceReceipt: ReceiptNone,
  receiptAtMin: 0,
  deletedBy: SeniorOwner,
  deleteReason: "",
  history: List(),
  nextSeq: 1,
  syncConnected: false,
  syncProvider: GoogleCal,
  syncDirection: BothWays,
  externalItems: List()
}

pure def mayEdit(by: CalendarRole): bool = by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def mayManageReminder(by: CalendarRole): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor or by == CareHelper

pure def receiptFor(graceTells: bool): GraceReceipt = if (graceTells) GraceWillTell else ReceiptNone

pure def created(by: CalendarRole, c: SharedCalendar, graceTells: bool): SharedCalendar =
  { ...c,
    phase: ActiveEvent,
    author: by,
    graceTells: graceTells,
    graceReceipt: receiptFor(graceTells),
    receiptAtMin: 0,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "created", reason: "", receipt: receiptFor(graceTells) }),
    nextSeq: c.nextSeq + 1 }

pure def canCreateSharedEvent(c: SharedCalendar, kind: EventKind, title: str, place: str, way: CAL::GettingThere, graceTells: bool, by: CalendarRole): bool =
  mayEdit(by) and c.phase == NoEvent and title != "" and kind != Reminder

pure def createSharedEvent(c: SharedCalendar, kind: EventKind, title: str, place: str, way: CAL::GettingThere, graceTells: bool, by: CalendarRole): SharedCalendar =
  { ...created(by, c, graceTells), kind: kind, title: title, notes: "", photoRef: "", place: place, gettingThere: way,
    repeats: CAL::Once, days: List(), tellFamily: false, reminderOutcome: CAL::Upcoming, reminderSnoozes: 0 }

pure def canEditAppointment(c: SharedCalendar, title: str, place: str, way: CAL::GettingThere, by: CalendarRole): bool =
  mayEdit(by) and c.phase == ActiveEvent and c.kind != Reminder and title != ""

pure def editAppointment(c: SharedCalendar, title: str, place: str, way: CAL::GettingThere, by: CalendarRole): SharedCalendar =
  { ...c,
    title: title,
    place: place,
    gettingThere: way,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "edited", reason: "", receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def canSetGraceTells(c: SharedCalendar, graceTells: bool, by: CalendarRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and
  c.phase == ActiveEvent and (c.graceReceipt == ReceiptNone or c.graceReceipt == GraceWillTell) and graceTells != c.graceTells

pure def setGraceTells(c: SharedCalendar, graceTells: bool, by: CalendarRole): SharedCalendar =
  { ...c, graceTells: graceTells, graceReceipt: receiptFor(graceTells) }

pure def canSheSawIt(c: SharedCalendar, atMin: int, by: CalendarRole): bool =
  by == SeniorOwner and c.phase == ActiveEvent and c.graceReceipt == GraceWillTell and atMin >= 0

pure def sheSawIt(c: SharedCalendar, atMin: int, by: CalendarRole): SharedCalendar =
  { ...c,
    graceReceipt: SheSawIt,
    receiptAtMin: atMin,
    history: c.history.append({ seqNum: c.nextSeq, actor: SeniorOwner, changeKind: "she_saw_it", reason: "", receipt: SheSawIt }),
    nextSeq: c.nextSeq + 1 }

pure def alwaysReceiptRequiresTellSenior(c: SharedCalendar): bool =
  (c.graceReceipt == GraceWillTell or c.graceReceipt == SheSawIt) implies c.graceTells

pure def stepSeniorSawItOnlyFromHerTablet(before: SharedCalendar, via: str, after: SharedCalendar): bool =
  (after.graceReceipt == SheSawIt and before.graceReceipt != SheSawIt) implies via == "sheSawIt"

pure def alwaysCalendarMetadataValid(c: SharedCalendar): bool =
  c.nextSeq >= 1 and (c.phase != NoEvent implies c.title != "") and c.receiptAtMin >= 0
```

### A generic reminder uses the calendar's repeats, has no way of getting there, and works symmetrically from tablet and Companion

A reminder is a plain free-text reminder (title, optional note and photo, `tellFamily` defaulting to `false`) that repeats Every day, on Some days (one or more of Sunday to Saturday) or Once, the same choices her tablet's form offers. As there, telling the family is offered only while an alert can reach them (see [Calendar](../app/calendar.md)). Some days needs at least one day, and the other choices carry none. A reminder has no place and no Getting there. Both the senior on her tablet (`SeniorOwner`) and permitted companions (`PrimaryCaregiver`, `CaregiverEditor`, `CareHelper`) can symmetrically create, edit, delete, mark done, skip, and snooze a reminder; `FamilyMember` is read-only.

```quint
pure def canCreateReminder(c: SharedCalendar, title: str, notes: str, photoRef: str, repeats: CAL::Recurrence, days: List[int], tellFamily: bool, graceTells: bool, by: CalendarRole): bool =
  mayManageReminder(by) and c.phase == NoEvent and title != "" and CAL::reminderRepeats(repeats) and
  CAL::validDays(days) and ((repeats == CAL::OnDays) iff (days.length() > 0))

pure def createReminder(c: SharedCalendar, title: str, notes: str, photoRef: str, repeats: CAL::Recurrence, days: List[int], tellFamily: bool, graceTells: bool, by: CalendarRole): SharedCalendar =
  { ...created(by, c, graceTells), kind: Reminder, title: title, notes: notes, photoRef: photoRef, place: "",
    gettingThere: CAL::NotChosen, repeats: repeats, days: days, tellFamily: tellFamily,
    reminderOutcome: CAL::Upcoming, reminderSnoozes: 0 }

pure def canEditReminder(c: SharedCalendar, title: str, notes: str, photoRef: str, repeats: CAL::Recurrence, days: List[int], tellFamily: bool, by: CalendarRole): bool =
  mayManageReminder(by) and c.phase == ActiveEvent and c.kind == Reminder and title != "" and
  CAL::reminderRepeats(repeats) and CAL::validDays(days) and ((repeats == CAL::OnDays) iff (days.length() > 0))

pure def editReminder(c: SharedCalendar, title: str, notes: str, photoRef: str, repeats: CAL::Recurrence, days: List[int], tellFamily: bool, by: CalendarRole): SharedCalendar =
  { ...c,
    title: title,
    notes: notes,
    photoRef: photoRef,
    repeats: repeats,
    days: days,
    tellFamily: tellFamily,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "edited", reason: "", receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def canDeleteReminder(c: SharedCalendar, reason: str, by: CalendarRole): bool =
  c.phase == ActiveEvent and c.kind == Reminder and mayManageReminder(by) and (by == c.author or reason != "")

pure def deleteReminder(c: SharedCalendar, reason: str, by: CalendarRole): SharedCalendar =
  { ...c,
    phase: DeletedEvent,
    deletedBy: by,
    deleteReason: reason,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "deleted", reason: reason, receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def canMarkReminderDone(c: SharedCalendar, by: CalendarRole): bool =
  mayManageReminder(by) and c.phase == ActiveEvent and c.kind == Reminder and c.reminderOutcome != CAL::Done

pure def markReminderDone(c: SharedCalendar, by: CalendarRole): SharedCalendar =
  { ...c,
    reminderOutcome: CAL::Done,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "reminder_done", reason: "", receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def canSkipReminder(c: SharedCalendar, by: CalendarRole): bool =
  mayManageReminder(by) and c.phase == ActiveEvent and c.kind == Reminder and
  c.reminderOutcome != CAL::Done and c.reminderOutcome != CAL::Skipped

pure def skipReminder(c: SharedCalendar, by: CalendarRole): SharedCalendar =
  { ...c,
    reminderOutcome: CAL::Skipped,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "reminder_skipped", reason: "", receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def canSnoozeReminder(c: SharedCalendar, by: CalendarRole): bool =
  mayManageReminder(by) and c.phase == ActiveEvent and c.kind == Reminder and
  c.reminderOutcome != CAL::Done and c.reminderOutcome != CAL::Skipped and c.reminderSnoozes < CAL::maxSnoozes

pure def snoozeReminder(c: SharedCalendar, by: CalendarRole): SharedCalendar =
  { ...c,
    reminderOutcome: CAL::Snoozed,
    reminderSnoozes: c.reminderSnoozes + 1,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "reminder_snoozed", reason: "", receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def alwaysReminderUsesTheCalendarsChoices(c: SharedCalendar): bool =
  (c.kind == Reminder implies
    (CAL::reminderRepeats(c.repeats) and c.place == "" and c.gettingThere == CAL::NotChosen and
      ((c.repeats == CAL::OnDays) iff (c.days.length() > 0)))) and
  (c.kind != Reminder implies
    (c.repeats == CAL::Once and c.days == List() and c.reminderOutcome == CAL::Upcoming and c.reminderSnoozes == 0)) and
  c.reminderSnoozes >= 0 and c.reminderSnoozes <= CAL::maxSnoozes

pure def lawSymmetricReminderAccess(role: CalendarRole): bool =
  mayManageReminder(role) iff
    (role == SeniorOwner or role == PrimaryCaregiver or role == CaregiverEditor or role == CareHelper)
```

### Each day shows one Reminders row, however many reminders it has

The day list sums up all of a day's reminders in one Reminders row, which opens them; a day without reminders has no such row. Appointments keep a row each.

```quint
pure def reminderRowsForDay(reminders: int): int = if (reminders > 0) 1 else 0

pure def dayRows(reminders: int, appointments: int): int = reminderRowsForDay(reminders) + appointments

pure def lawOneRemindersRowPerDay(reminders: int, appointments: int): bool =
  (reminders >= 0 and appointments >= 0) implies
    (dayRows(reminders, appointments) == appointments + (if (reminders > 0) 1 else 0))

pure val remindersValues = Set(0, 1, 4)
pure val appointmentsValues = Set(0, 2)
```

## Story: See how Margaret gets to an appointment

> As Susan, I want each appointment to say how Margaret gets there, offer me Book a
> ride when a car is needed and a ride service is set up, say Not set up when
> none is, and show the ride only once the ride company accepted it.

### Getting there reads from her choice and the ride records, and says a ride is booked only with the ride company's reference

An appointment's Getting there row reads "Someone's driving" when family drives and "Not needed" when she gets there herself. While a car may be needed (Car service, or not chosen): with no ride service set up it says "Not set up" and offers nothing; with one set up and no ride for this appointment it offers **Book a ride**; once a ride for it exists it says "Booking…" until the ride company's reference arrives, and then "Ride at 9:20 am", with the date when that is not today. The ride is the one the ride records link to this appointment by its id, so a renamed appointment keeps its ride; a ride an earlier version linked by the appointment's title still shows. When Susan moves an appointment that has a ride, the row keeps the ride's own pickup time, because the ride does not move with it. Nothing is guessed from the place's name.

```quint
type GettingThereShown = SomeonesDriving | NotNeeded | NotSetUp | BookARide | RideBooking | RideBooked

pure def gettingThereShown(way: CAL::GettingThere, ridesSetUp: bool, rideId: str, rideVendorRef: str): GettingThereShown =
  if (way == CAL::FamilyDrives) SomeonesDriving
  else if (way == CAL::OnMyOwn) NotNeeded
  else if (rideId != "" and rideVendorRef != "") RideBooked
  else if (rideId != "") RideBooking
  else if (not(ridesSetUp)) NotSetUp
  else BookARide

pure def vendorRefOf(rs: RP::Rides, rideId: str): str =
  rs.rides.foldl("", (found, r) => if (rideId != "" and r.id == rideId) r.vendorRef else found)

pure def gettingThereFor(way: CAL::GettingThere, rs: RP::Rides, eventRef: str): GettingThereShown = {
  val rideId = RP::rideForEvent(rs, eventRef)
  gettingThereShown(way, RP::ridesSetUp(rs), rideId, vendorRefOf(rs, rideId))
}

pure def rideRefFor(rs: RP::Rides, eventId: str, title: str): str =
  if (RP::rideForEvent(rs, eventId) == "" and RP::rideForEvent(rs, title) != "") title else eventId

pure def lawRideBookedOnlyWithTheCompanysReference(way: CAL::GettingThere, ridesSetUp: bool, rideId: str, rideVendorRef: str): bool =
  (gettingThereShown(way, ridesSetUp, rideId, rideVendorRef) == RideBooked) implies (rideId != "" and rideVendorRef != "")

pure def lawBookARideOnlyWhenSetUpAndNeeded(way: CAL::GettingThere, ridesSetUp: bool, rideId: str, rideVendorRef: str): bool =
  (gettingThereShown(way, ridesSetUp, rideId, rideVendorRef) == BookARide) implies
    (ridesSetUp and rideId == "" and (way == CAL::CarService or way == CAL::NotChosen))

pure def lawNotSetUpOffersNothing(way: CAL::GettingThere, rideId: str, rideVendorRef: str): bool =
  ((way == CAL::CarService or way == CAL::NotChosen) and rideId == "") implies
    gettingThereShown(way, false, rideId, rideVendorRef) == NotSetUp

pure val rideIdValues = Set("", "ride-1")
pure val rideVendorRefValues = Set("", "uh-trip-9")
```

### Only an appointment says how she gets there, and it changes only while no ride is linked

The caregiver or she may change how she gets there for an appointment while the ride records link no ride to it. A reminder never says how she gets there.

```quint
pure def canSetGettingThere(c: SharedCalendar, way: CAL::GettingThere, rideLinked: bool, by: CalendarRole): bool =
  mayEdit(by) and c.phase == ActiveEvent and c.kind != Reminder and not(rideLinked) and way != c.gettingThere

pure def setGettingThere(c: SharedCalendar, way: CAL::GettingThere, rideLinked: bool, by: CalendarRole): SharedCalendar =
  { ...c, gettingThere: way }

pure def lawReminderHasNoGettingThere(c: SharedCalendar, way: CAL::GettingThere, rideLinked: bool, by: CalendarRole): bool =
  c.kind == Reminder implies not(canSetGettingThere(c, way, rideLinked, by))
```

## Story: Let Margaret take anything off, and give a reason when deleting someone else's entry

> As Margaret, I want to take any entry off my calendar right away; and as
> Susan, I want a reason kept in the history whenever someone deletes an entry
> another person added.

### Deleting another author's entry needs a reason and keeps history, while she can always take an entry off

An author may delete their own entry with or without a reason, while deleting another author's entry needs one. Her Take it off on the tablet removes any active entry at once, records that she took it off ("Took it off") with the time, sets the receipt to it, and adds it to the history.

```quint
pure def canSeniorTakeItOff(c: SharedCalendar, atMin: int, by: CalendarRole): bool =
  by == SeniorOwner and c.phase == ActiveEvent and atMin >= 0

pure def seniorTakeItOff(c: SharedCalendar, atMin: int, by: CalendarRole): SharedCalendar = {
  val vetoReason = "Took it off"
  { ...c,
    phase: DeletedEvent,
    deletedBy: SeniorOwner,
    deleteReason: vetoReason,
    graceReceipt: SheTookItOff,
    receiptAtMin: atMin,
    history: c.history.append({ seqNum: c.nextSeq, actor: SeniorOwner, changeKind: "senior_veto", reason: vetoReason, receipt: SheTookItOff }),
    nextSeq: c.nextSeq + 1 }
}

pure def canDeleteSharedEvent(c: SharedCalendar, reason: str, by: CalendarRole): bool =
  c.phase == ActiveEvent and mayEdit(by) and (by == c.author or reason != "")

pure def deleteSharedEvent(c: SharedCalendar, reason: str, by: CalendarRole): SharedCalendar =
  { ...c,
    phase: DeletedEvent,
    deletedBy: by,
    deleteReason: reason,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "deleted", reason: reason, receipt: c.graceReceipt }),
    nextSeq: c.nextSeq + 1 }

pure def alwaysDeleteOtherAuthorRequiresReason(c: SharedCalendar): bool =
  (c.phase == DeletedEvent and c.deletedBy != c.author) implies c.deleteReason != ""

pure def alwaysDeletedEventRemainsInHistoryWithReason(c: SharedCalendar): bool =
  c.phase == DeletedEvent implies
    c.history.some(h => (h.changeKind == "deleted" or h.changeKind == "senior_veto") and h.actor == c.deletedBy and h.reason == c.deleteReason)

pure def stepHistoryNeverShrinks(before: SharedCalendar, after: SharedCalendar): bool =
  after.history.length() >= before.history.length()

pure def lawDeletingOtherAuthorWithoutReasonRefused(c: SharedCalendar, by: CalendarRole): bool =
  (c.phase == ActiveEvent and by != c.author) implies not(canDeleteSharedEvent(c, "", by))
```

## Story: Sync my calendars while keeping my personal events private

> As Susan with my own Google Calendar, Apple iCloud, Outlook/M365 or ICS feed,
> I want to be told a calendar is connected only when it really is, only events I
> share to come into Margaret's day, and my personal events to stay mine.

This is not offered yet: no provider connection or import exists. My page has no calendar sync section, no Connect button and no field for an item's id, and shows no calendar as connected. A provider and direction stored by an earlier version count as not connected; they hold no events and are left alone, and a caregiver who could have connected one is told once that it never was. Appointments and reminders made in the Companion do not depend on any of this.

### A calendar is connected only by its provider's answer, never by a tap

Only the calendar provider's own answer (`CalendarProvider`) makes a calendar connected. No person's tap does, whatever their role, and until a provider connection exists the Companion offers no calendar sync.

```quint
pure def stepSyncConnectedOnlyOnAProvidersAnswer(before: SharedCalendar, via: str, after: SharedCalendar): bool =
  (after.syncConnected and not(before.syncConnected)) implies via == "connectExternalSync"

pure def lawNoTapConnectsACalendar(c: SharedCalendar, provider: ExternalProvider, direction: SyncDirection, by: CalendarRole): bool =
  by != CalendarProvider implies not(canConnectExternalSync(c, provider, direction, by))
```

### A calendar an earlier version called connected is corrected once

An earlier version said a calendar was connected although nothing was ever copied. Where the household still stores that provider, the Calendar tab of a primary caregiver or caregiver editor says so, "Google Calendar was never connected. Nothing was copied between it and Margaret's calendar.", until they tap OK on that phone, and not again while the phone stays in the circle.

```quint
pure def tellsNeverConnected(providerStored: bool, alreadyTold: bool, by: CalendarRole): bool =
  providerStored and not(alreadyTold) and (by == PrimaryCaregiver or by == CaregiverEditor)

pure def lawNeverConnectedIsToldOnce(providerStored: bool, by: CalendarRole): bool =
  not(tellsNeverConnected(providerStored, true, by)) and not(tellsNeverConnected(false, false, by))
```

### Personal caregiver events from other calendars are never copied into hers

Once an import exists, the provider's answer records the provider and direction (`BothWays`, `IntoDayOnly`, or `OutToProviderOnly`), and items come only from that provider. An item marked personal is never copied into her calendar, and an `OutToProviderOnly` connection copies nothing in.

```quint
pure def canConnectExternalSync(c: SharedCalendar, provider: ExternalProvider, direction: SyncDirection, by: CalendarRole): bool =
  by == CalendarProvider and not(c.syncConnected)

pure def connectExternalSync(c: SharedCalendar, provider: ExternalProvider, direction: SyncDirection, by: CalendarRole): SharedCalendar =
  { ...c, syncConnected: true, syncProvider: provider, syncDirection: direction }

pure def canSyncExternalItem(c: SharedCalendar, extId: str, visibility: ExternalVisibility, by: CalendarRole): bool =
  c.syncConnected and by == CalendarProvider and extId != ""

pure def syncExternalItem(c: SharedCalendar, extId: str, visibility: ExternalVisibility, by: CalendarRole): SharedCalendar = {
  val mayImport = visibility == SharedWithSenior and c.syncDirection != OutToProviderOnly
  { ...c,
    externalItems: c.externalItems.append({ extId: extId, provider: c.syncProvider, visibility: visibility, importedToShared: mayImport }) }
}

pure def alwaysExternalPersonalEventsStayPrivate(c: SharedCalendar): bool =
  c.externalItems.every(extItem => extItem.visibility == CaregiverPersonal implies not(extItem.importedToShared))
```

### A notice she saw, an entry she took off, a reasoned deletion, a Some days reminder and private sync are reachable

```quint
pure val titleValues = Set("", "Dr. Patel", "Water the plants")
pure val notesValues = Set("", "By the kitchen window")
pure val photoRefValues = Set("", "photo-1")
pure val placeValues = Set("", "Main St Clinic")
pure val reasonValues = Set("", "Rescheduled with clinic")
pure val extIdValues = Set("", "ext-1", "ext-personal")
pure val daysValues = Set(List(), List(0, 2, 4), List(3, 1))
pure val atMinValues = Set(-1, 610)
pure val cValues = Set(initial, createSharedEvent(initial, Appointment, "Dr. Patel", "Main St Clinic", CAL::CarService, true, PrimaryCaregiver))

pure def sometimesGraceDeliveryReceiptRecorded(c: SharedCalendar): bool =
  c.graceReceipt == SheSawIt and c.receiptAtMin > 0

pure def sometimesSeniorVetoedEvent(c: SharedCalendar): bool =
  c.phase == DeletedEvent and c.graceReceipt == SheTookItOff

pure def sometimesOtherAuthorDeletedWithReason(c: SharedCalendar): bool =
  c.phase == DeletedEvent and c.deletedBy != c.author and c.deleteReason != ""

pure def sometimesSomeDaysReminder(c: SharedCalendar): bool =
  c.phase == ActiveEvent and c.kind == Reminder and c.repeats == CAL::OnDays and not(c.tellFamily)

pure def sometimesPersonalExternalEventKeptPrivate(c: SharedCalendar): bool =
  c.externalItems.some(extItem => extItem.visibility == CaregiverPersonal and not(extItem.importedToShared))

pure def sometimesSharedExternalEventImported(c: SharedCalendar): bool =
  c.externalItems.some(extItem => extItem.visibility == SharedWithSenior and extItem.importedToShared)

pure def sometimesCompanionManagesReminderLifecycle(c: SharedCalendar): bool =
  c.phase == ActiveEvent and c.kind == Reminder and c.reminderOutcome == CAL::Done and c.reminderSnoozes >= 1

pure val eval_witness_sometimesGraceDeliveryReceiptRecorded = (
  ("createReminder", "Water the plants", "", "", CAL::Daily, List(), false, true, PrimaryCaregiver),
  ("sheSawIt", 610, SeniorOwner))

pure val eval_witness_sometimesSeniorVetoedEvent = (
  ("createReminder", "Water the plants", "", "", CAL::Daily, List(), false, true, PrimaryCaregiver),
  ("seniorTakeItOff", 610, SeniorOwner))

pure val eval_witness_sometimesOtherAuthorDeletedWithReason = (
  ("createSharedEvent", FamilyVisit, "Dr. Patel", "", CAL::FamilyDrives, false, PrimaryCaregiver),
  ("deleteSharedEvent", "Rescheduled with clinic", CaregiverEditor))

pure val eval_witness_sometimesSomeDaysReminder =
  ("createReminder", "Water the plants", "By the kitchen window", "", CAL::OnDays, List(0, 2, 4), false, false, CareHelper)

pure val eval_witness_sometimesCompanionManagesReminderLifecycle = (
  ("createReminder", "Water the plants", "", "", CAL::Daily, List(), false, false, CareHelper),
  ("editReminder", "Water the plants", "By the kitchen window", "photo-1", CAL::Daily, List(), true, CaregiverEditor),
  ("snoozeReminder", CareHelper),
  ("markReminderDone", PrimaryCaregiver))

pure val eval_witness_canSkipReminder = (
  ("createReminder", "Water the plants", "", "", CAL::Daily, List(), false, false, SeniorOwner),
  ("skipReminder", CareHelper))

pure val eval_witness_canDeleteReminder = (
  ("createReminder", "Water the plants", "", "", CAL::Daily, List(), false, false, PrimaryCaregiver),
  ("deleteReminder", "Rescheduled with clinic", CareHelper))

pure val eval_witness_canEditAppointment = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Main St Clinic", CAL::CarService, false, PrimaryCaregiver),
  ("editAppointment", "Dr. Patel", "Main St Clinic", CAL::FamilyDrives, CaregiverEditor))

pure val eval_witness_sometimesPersonalExternalEventKeptPrivate = (
  ("connectExternalSync", AppleIcloud, BothWays, CalendarProvider),
  ("syncExternalItem", "ext-personal", CaregiverPersonal, CalendarProvider))

pure val eval_witness_sometimesSharedExternalEventImported = (
  ("connectExternalSync", GoogleCal, BothWays, CalendarProvider),
  ("syncExternalItem", "ext-1", SharedWithSenior, CalendarProvider))

pure val eval_witness_canSetGraceTells = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Main St Clinic", CAL::CarService, false, PrimaryCaregiver),
  ("setGraceTells", true, PrimaryCaregiver))

pure val eval_witness_canSetGettingThere = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Main St Clinic", CAL::CarService, true, PrimaryCaregiver),
  ("setGettingThere", CAL::FamilyDrives, false, PrimaryCaregiver))
```
