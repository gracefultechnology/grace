# Companion shared calendar and external sync

The Calendar tab of the Caregiver Companion App (`apps/companion`) is the senior's calendar shared with her circle, backed by an immutable per-event audit history: a month title, a week strip and the day's list, where reminder rows carry the outcome glyphs Home records and rides and visits are ordinary rows with a car or wrench icon. The **+** sheet adds an event (when, where, **Getting there**) or a reminder (an icon, a time and a repeat). Caregivers can create appointments, family visits, and reminders with location-inferred transport suggestions and a `"Tell [Senior]"` toggle that triggers proactive voice announcements and records info-blue Grace delivery receipts. The senior retains an immediate `"Take it off"` veto from the tablet, deleting another author's event always requires an explicit reason preserved in history, and connecting Google Calendar, Apple iCloud, Outlook/M365, or an `.ics` feed never leaks personal caregiver events into the shared household calendar.

## Story: Share events with Tell Senior announcements, transport inference and delivery receipts

> As a caregiver adding an appointment on the Calendar tab, I want Grace to infer the usual transport for known locations, let me choose whether Grace announces the event to the senior, and record a blue delivery receipt once Grace tells them.

### Creating an event infers transport for known locations and arms Grace delivery when enabled

Creating an event records its author, kind, title, known place, inferred transport (`FamilyDriver` for Riverside Clinic, `TaxiRide` for Downtown Lab, `BusRoute` for Community Center, or `NoTransport` otherwise), and whether Grace should proactively tell the senior. Enabling `"Tell [Senior]"` sets the delivery receipt to `ReceiptPending`; disabling it before delivery returns the receipt to `ReceiptNone`. Once Grace delivers the announcement, the receipt becomes `ReceiptToldConfirmed` and is appended to the event's history. An event other than a reminder whose transport is a taxi or ride starts with its ride not booked, and its Getting there row says so in the warn tone until the ride is booked.

```quint
type CalendarRole = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | GraceAssistant | RideVendorRelay
type EventPhase = NoEvent | ActiveEvent | DeletedEvent
type EventKind = Appointment | FamilyVisit | Reminder | OtherEvent
type TransportKind = NoTransport | FamilyDriver | TaxiRide | BusRoute | Walks
type GraceReceipt = ReceiptNone | ReceiptPending | ReceiptToldConfirmed | ReceiptVetoedBySenior
type ExternalProvider = GoogleCal | AppleIcloud | OutlookM365 | IcsFeed
type SyncDirection = BothWays | IntoDayOnly | OutToProviderOnly
type ExternalVisibility = CaregiverPersonal | SharedWithSenior
type ReminderIcon = PillIcon | WaterIcon | WalkIcon | MealIcon | PhoneIcon | OtherIcon
type Repeat = Once | EveryDay | Weekdays | EveryFewHours
type RideLink = NoRideNeeded | RideNotBooked | RideBooked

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
  knownPlace: str,
  inferredTransport: TransportKind,
  reminderIcon: ReminderIcon,
  repeat: Repeat,
  rideLink: RideLink,
  rideRef: str,
  tellSenior: bool,
  graceReceipt: GraceReceipt,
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
  knownPlace: "",
  inferredTransport: NoTransport,
  reminderIcon: OtherIcon,
  repeat: Once,
  rideLink: NoRideNeeded,
  rideRef: "",
  tellSenior: false,
  graceReceipt: ReceiptNone,
  deletedBy: SeniorOwner,
  deleteReason: "",
  history: List(),
  nextSeq: 1,
  syncConnected: false,
  syncProvider: GoogleCal,
  syncDirection: BothWays,
  externalItems: List()
}

pure def suggestedTransportFor(place: str): TransportKind =
  if (place == "Riverside Clinic") FamilyDriver
  else if (place == "Downtown Lab") TaxiRide
  else if (place == "Community Center") BusRoute
  else NoTransport

pure def canCreateSharedEvent(c: SharedCalendar, kind: EventKind, title: str, knownPlace: str, tellSenior: bool, by: CalendarRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and
  c.phase == NoEvent and title != ""

pure def rideLinkFor(kind: EventKind, transport: TransportKind): RideLink =
  if (kind != Reminder and transport == TaxiRide) RideNotBooked else NoRideNeeded

pure def createSharedEvent(c: SharedCalendar, kind: EventKind, title: str, knownPlace: str, tellSenior: bool, by: CalendarRole): SharedCalendar = {
  val initialReceipt = if (tellSenior) ReceiptPending else ReceiptNone
  { ...c,
    reminderIcon: OtherIcon,
    repeat: Once,
    rideLink: rideLinkFor(kind, suggestedTransportFor(knownPlace)),
    rideRef: "",
    phase: ActiveEvent,
    author: by,
    kind: kind,
    title: title,
    knownPlace: knownPlace,
    inferredTransport: suggestedTransportFor(knownPlace),
    tellSenior: tellSenior,
    graceReceipt: initialReceipt,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "created", reason: "", receipt: initialReceipt }),
    nextSeq: c.nextSeq + 1 }
}

pure def canSetTellSenior(c: SharedCalendar, tellSenior: bool, by: CalendarRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and
  c.phase == ActiveEvent and c.graceReceipt != ReceiptToldConfirmed and tellSenior != c.tellSenior

pure def setTellSenior(c: SharedCalendar, tellSenior: bool, by: CalendarRole): SharedCalendar =
  { ...c,
    tellSenior: tellSenior,
    graceReceipt: if (tellSenior) ReceiptPending else ReceiptNone }

pure def canSetTransport(c: SharedCalendar, transport: TransportKind, by: CalendarRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and
  c.phase == ActiveEvent and transport != c.inferredTransport and c.kind != Reminder and c.rideLink != RideBooked

pure def setTransport(c: SharedCalendar, transport: TransportKind, by: CalendarRole): SharedCalendar =
  { ...c, inferredTransport: transport, rideLink: rideLinkFor(c.kind, transport) }

pure def canRecordGraceDelivery(c: SharedCalendar, by: CalendarRole): bool =
  by == GraceAssistant and c.phase == ActiveEvent and c.tellSenior and c.graceReceipt == ReceiptPending

pure def recordGraceDelivery(c: SharedCalendar, by: CalendarRole): SharedCalendar =
  { ...c,
    graceReceipt: ReceiptToldConfirmed,
    history: c.history.append({ seqNum: c.nextSeq, actor: GraceAssistant, changeKind: "grace_told_senior", reason: "she said fine", receipt: ReceiptToldConfirmed }),
    nextSeq: c.nextSeq + 1 }

pure def alwaysReceiptRequiresTellSenior(c: SharedCalendar): bool =
  (c.graceReceipt == ReceiptPending or c.graceReceipt == ReceiptToldConfirmed) implies c.tellSenior

pure def alwaysCalendarMetadataValid(c: SharedCalendar): bool =
  c.nextSeq >= 1 and (c.phase != NoEvent implies c.title != "")

pure def lawKnownPlacesInferTransport(place: str): bool =
  (place == "Riverside Clinic" implies suggestedTransportFor(place) == FamilyDriver) and
  (place == "Downtown Lab" implies suggestedTransportFor(place) == TaxiRide) and
  (place == "Community Center" implies suggestedTransportFor(place) == BusRoute)
```

## Story: Honor senior Take it off veto and require reasons when deleting another author's event

> As an older adult or family member sharing a calendar, I want the senior to be able to take any event off their schedule immediately, and I want any caregiver removing someone else's event to provide a reason that stays visible in the audit history.

### Deleting another author's event requires a reason and preserves history, while the senior can always veto

An author may delete their own event with an optional reason, whereas deleting another author's event is refused when `reason` is blank. The senior's `"Take it off"` veto removes any active event immediately, records `"Took it off, by telling Grace"`, sets the receipt to `ReceiptVetoedBySenior`, and appends the veto to the immutable audit history.

```quint
pure def canSeniorTakeItOff(c: SharedCalendar, by: CalendarRole): bool =
  by == SeniorOwner and c.phase == ActiveEvent

pure def seniorTakeItOff(c: SharedCalendar, by: CalendarRole): SharedCalendar = {
  val vetoReason = "Took it off, by telling Grace"
  { ...c,
    phase: DeletedEvent,
    deletedBy: SeniorOwner,
    deleteReason: vetoReason,
    graceReceipt: ReceiptVetoedBySenior,
    history: c.history.append({ seqNum: c.nextSeq, actor: SeniorOwner, changeKind: "senior_veto", reason: vetoReason, receipt: ReceiptVetoedBySenior }),
    nextSeq: c.nextSeq + 1 }
}

pure def canDeleteSharedEvent(c: SharedCalendar, reason: str, by: CalendarRole): bool =
  c.phase == ActiveEvent and
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and
  (by == c.author or reason != "")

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

## Story: Add reminders and book the ride to an appointment

> As a caregiver, I want to add a reminder with a picture and a repeat that Mom
> will hear, and to see an appointment's ride as booked only once the ride
> service has confirmed it.
>
> When I add a reminder for Mom, its row on my phone reads “Grace will tell
> Mom”, then “Asking Mom to keep it” while her tablet shows my reminder with
> Keep it and Take it off, then “Mom kept it · 7:40 am” or “Mom took it off ·
> 7:42 am”.

### A reminder carries an icon and a repeat and never a ride

A reminder made from the + sheet picks an icon (pill, water, walk, meal, phone or other), a repeat (once, every day, weekdays or every few hours) and whether Grace tells the senior. A reminder needs no ride and no transport.

```quint
pure def canCreateReminder(c: SharedCalendar, title: str, icon: ReminderIcon, repeat: Repeat, tellSenior: bool, by: CalendarRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and c.phase == NoEvent and title != ""

pure def createReminder(c: SharedCalendar, title: str, icon: ReminderIcon, repeat: Repeat, tellSenior: bool, by: CalendarRole): SharedCalendar = {
  val initialReceipt = if (tellSenior) ReceiptPending else ReceiptNone
  { ...c,
    phase: ActiveEvent,
    author: by,
    kind: Reminder,
    title: title,
    knownPlace: "",
    inferredTransport: NoTransport,
    reminderIcon: icon,
    repeat: repeat,
    rideLink: NoRideNeeded,
    rideRef: "",
    tellSenior: tellSenior,
    graceReceipt: initialReceipt,
    history: c.history.append({ seqNum: c.nextSeq, actor: by, changeKind: "created", reason: "", receipt: initialReceipt }),
    nextSeq: c.nextSeq + 1 }
}

pure def alwaysReminderNeedsNoRide(c: SharedCalendar): bool =
  c.kind == Reminder implies c.rideLink == NoRideNeeded
```

### An appointment's ride shows as booked only once the ride service confirmed it

Booking from the Getting there row is the caregiver's own tap on the Co-sign sheet. The calendar marks the ride booked, with the car icon, only when the ride service's confirmation with its reference arrives; until then the row keeps saying the ride is not booked.

```quint
pure def canRideConfirmed(c: SharedCalendar, ref: str, by: CalendarRole): bool =
  by == RideVendorRelay and c.phase == ActiveEvent and c.rideLink == RideNotBooked and ref != ""

pure def rideConfirmed(c: SharedCalendar, ref: str, by: CalendarRole): SharedCalendar =
  { ...c, rideLink: RideBooked, rideRef: ref }

pure def alwaysRideBookedOnlyWithVendorReference(c: SharedCalendar): bool =
  (c.rideLink == RideBooked) iff (c.rideRef != "")

pure def stepRideBookedOnlyFromVendor(before: SharedCalendar, via: str, after: SharedCalendar): bool =
  (after.rideLink == RideBooked and before.rideLink != RideBooked) implies via == "rideConfirmed"

pure def lawCaregiverCannotMarkRideBooked(c: SharedCalendar, ref: str): bool =
  not(canRideConfirmed(c, ref, PrimaryCaregiver)) and not(canRideConfirmed(c, ref, GraceAssistant))

pure val refValues = Set("", "UB-88213")

pure def sometimesReminderWithRepeat(c: SharedCalendar): bool =
  c.phase == ActiveEvent and c.kind == Reminder and c.repeat == EveryDay and c.reminderIcon == PillIcon

pure def sometimesAppointmentRideBooked(c: SharedCalendar): bool =
  c.phase == ActiveEvent and c.rideLink == RideBooked

pure val eval_witness_sometimesReminderWithRepeat =
  ("createReminder", "Dr. Patel", PillIcon, EveryDay, true, PrimaryCaregiver)

pure val eval_witness_sometimesAppointmentRideBooked = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Downtown Lab", true, PrimaryCaregiver),
  ("rideConfirmed", "UB-88213", RideVendorRelay))
```

## Story: Sync external calendars while keeping personal caregiver events private

> As a caregiver connecting Google Calendar, Apple iCloud, Outlook/M365, or an ICS feed, I want only explicitly shared events to sync into the senior's day while my personal caregiver events remain strictly private.

### Personal caregiver events from external providers are never imported into the shared calendar

Connecting an external calendar records the provider and direction (`BothWays`, `IntoDayOnly`, or `OutToProviderOnly`). When syncing external items, any item marked `CaregiverPersonal` is never imported to the shared calendar (`importedToShared == false`), and `OutToProviderOnly` connections never import inbound items.

```quint
pure def canConnectExternalSync(c: SharedCalendar, provider: ExternalProvider, direction: SyncDirection, by: CalendarRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and not(c.syncConnected)

pure def connectExternalSync(c: SharedCalendar, provider: ExternalProvider, direction: SyncDirection, by: CalendarRole): SharedCalendar =
  { ...c, syncConnected: true, syncProvider: provider, syncDirection: direction }

pure def canSyncExternalItem(c: SharedCalendar, extId: str, visibility: ExternalVisibility, by: CalendarRole): bool =
  c.syncConnected and (by == PrimaryCaregiver or by == CaregiverEditor) and extId != ""

pure def syncExternalItem(c: SharedCalendar, extId: str, visibility: ExternalVisibility, by: CalendarRole): SharedCalendar = {
  val mayImport = visibility == SharedWithSenior and c.syncDirection != OutToProviderOnly
  { ...c,
    externalItems: c.externalItems.append({ extId: extId, provider: c.syncProvider, visibility: visibility, importedToShared: mayImport }) }
}

pure def alwaysExternalPersonalEventsStayPrivate(c: SharedCalendar): bool =
  c.externalItems.every(extItem => extItem.visibility == CaregiverPersonal implies not(extItem.importedToShared))
```

### Delivery receipts, senior vetoes, reasoned deletions and private external sync are reachable

```quint
pure val titleValues = Set("", "Dr. Patel", "Family Lunch")
pure val knownPlaceValues = Set("", "Riverside Clinic", "Downtown Lab", "Community Center")
pure val placeValues = knownPlaceValues
pure val reasonValues = Set("", "Rescheduled with clinic")
pure val extIdValues = Set("", "ext-1", "ext-personal")
pure val cValues = Set(initial, createSharedEvent(initial, Appointment, "Dr. Patel", "Riverside Clinic", true, PrimaryCaregiver))

pure def sometimesGraceDeliveryReceiptRecorded(c: SharedCalendar): bool =
  c.graceReceipt == ReceiptToldConfirmed

pure def sometimesSeniorVetoedEvent(c: SharedCalendar): bool =
  c.phase == DeletedEvent and c.graceReceipt == ReceiptVetoedBySenior

pure def sometimesOtherAuthorDeletedWithReason(c: SharedCalendar): bool =
  c.phase == DeletedEvent and c.deletedBy != c.author and c.deleteReason != ""

pure def sometimesPersonalExternalEventKeptPrivate(c: SharedCalendar): bool =
  c.externalItems.some(extItem => extItem.visibility == CaregiverPersonal and not(extItem.importedToShared))

pure def sometimesSharedExternalEventImported(c: SharedCalendar): bool =
  c.externalItems.some(extItem => extItem.visibility == SharedWithSenior and extItem.importedToShared)

pure val eval_witness_sometimesGraceDeliveryReceiptRecorded = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Riverside Clinic", true, PrimaryCaregiver),
  ("recordGraceDelivery", GraceAssistant))

pure val eval_witness_sometimesSeniorVetoedEvent = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Riverside Clinic", true, PrimaryCaregiver),
  ("seniorTakeItOff", SeniorOwner))

pure val eval_witness_sometimesOtherAuthorDeletedWithReason = (
  ("createSharedEvent", FamilyVisit, "Family Lunch", "", false, PrimaryCaregiver),
  ("deleteSharedEvent", "Rescheduled with clinic", CaregiverEditor))

pure val eval_witness_sometimesPersonalExternalEventKeptPrivate = (
  ("connectExternalSync", AppleIcloud, BothWays, PrimaryCaregiver),
  ("syncExternalItem", "ext-personal", CaregiverPersonal, PrimaryCaregiver))

pure val eval_witness_sometimesSharedExternalEventImported = (
  ("connectExternalSync", GoogleCal, BothWays, PrimaryCaregiver),
  ("syncExternalItem", "ext-1", SharedWithSenior, PrimaryCaregiver))

pure val eval_witness_canSetTellSenior = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Riverside Clinic", false, PrimaryCaregiver),
  ("setTellSenior", true, PrimaryCaregiver))

pure val eval_witness_canSetTransport = (
  ("createSharedEvent", Appointment, "Dr. Patel", "Riverside Clinic", true, PrimaryCaregiver),
  ("setTransport", TaxiRide, PrimaryCaregiver))
```
