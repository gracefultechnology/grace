# Companion push notifications

The Companion's phone gets a push only for what needs the caregiver. Four kinds of push exist, and marketing gets none: **Incoming call** (a VoIP wake for her call), **Needs you now** (a problem at home, her asking for help, a call of hers that went unanswered), which comes through even in quiet hours, **Needs you** (a reminder she has not answered, a co-sign, her being stuck on a task), which waits until quiet hours end, and **Join approved** (she said yes to a new phone). Ride and delivery updates show on Home's Now card and push only when the caregiver turned them on. APNs and FCM are relays outside the health enclave and a lock screen is seen by anyone nearby, so a push carries only an opaque event, its kind, a category, a time and, for an alert to Susan, the alert's number: never a medicine, a place, an amount or anything she said. The detail stays in the enclave until the phone is unlocked: a problem at home reads only "Grace: something at home needs you" on the lock screen. Every push goes on the standard channel or, for her call, the VoIP channel; none uses Apple's Critical Alerts. When an alert about a problem at home or her ask for help reaches the phone, the phone's receipt is what tells her tablet that Susan has the message.

A server-side watcher stands in for a tablet that cannot speak for itself. For each reminder whose plan says "Tell Susan if it's not done", it waits an hour and two minutes past the time: the hour after which her tablet records the reminder missed, and two minutes for that record to arrive. If the tablet was heard from after the reminder came due and nobody answered it, the caregiver hears that she "hasn't answered her 8 am reminder", and if the tablet has not been heard from since before then, "Can't reach" her "tablet since 7:40 am", each naming her as this caregiver calls her ("Mom hasn't answered her 8 am reminder" for Susan). The phone writes those words from the push's kind and time; the push itself carries no name. An offline tablet is never reported as a missed reminder, and a late "I did it" stops the watch. An alert held by quiet hours, or with no phone to reach, waits until that changes. One the relay refused is tried again after longer and longer gaps, five times in all. Neither is sent later than twelve hours after the reminder's time. After that nothing is sent, and what happened stays on Today.

## Story: Get a push only when something needs me, and never her private details

> As Susan, I want my phone to wake me for a problem at home, for Margaret asking
> for me or for her call I missed, to hold the smaller things until my quiet
> hours end, never to show her medicines or places on my lock screen, and
> never to send me marketing. When her alert reaches my phone, I want her
> tablet to know I have it, so Grace can tell her "Susan has your message."

### Each source has one push kind, and only a problem at home, her ask and her missed call come through in quiet hours

A problem at home, her asking for help and a call of hers that went unanswered are **Needs you now**. A reminder she has not answered, a tablet that cannot be reached, a co-sign, being stuck on a task and a ride or delivery update are **Needs you**. Her yes to a new phone is **Join approved**. Marketing has no kind and is never sent. Quiet hours run only [between the times the caregiver chose](../shared/careCircle.md), on the clock of the time zone where they turned them on or saved the times; the switch turns that daily window on or off. During quiet hours a **Needs you** push is held and goes out when they end, except that a reminder's watch is not turned into a push until they end, so an answer in the meantime still stops it; every other kind goes out at once on the standard channel.

```quint
import careCircle as CC from "../shared/careCircle"

type NotifyActor = EnclaveNotifier | ServerClock | TabletReporter | CallSignaler | CompanionUser | DeviceLockHost | PushArrival
type AlertSource = HomeHazard | SheAsked | MissedCall | MissedReminder | TabletUnreachable | CoSignWaiting | StuckOnTask
  | RideOrDeliveryUpdate | JoinAnswered | MarketingPromo
type PushKind = NeedsYouNow | NeedsYou | JoinApproved | IncomingCall | NoPush
type PushChannel = ApnsFcmStandard | VoipPushKit
type SecretPhiSnippet = str

type LockScreenPayload = {
  eventId: str,
  kind: PushKind,
  channel: PushChannel,
  category: str,
  atMin: int,
  pairedCallId: str,
  alertNumber: int,
  containsPhi: bool
}

type PushEffect = DispatchRelayPush({ eventId: str, channel: PushChannel, category: str, atMin: int, pairedCallId: str })
  | HoldEnclaveDetail({ eventId: str, secretDetail: SecretPhiSnippet })
  | ConfirmToCircle({ concern: CC::AlertConcern, number: int })

type ReminderWatch = { occurrenceId: str, dueMin: int, answered: bool, fired: bool }

type CompanionNotifications = {
  nowMin: int,
  tabletLastContactMin: int,
  deviceUnlocked: bool,
  quietHoursActive: bool,
  missedRemindersOn: bool,
  rideUpdatesOn: bool,
  activeIncomingCallId: str,
  queuedPushes: List[LockScreenPayload],
  heldPushes: List[LockScreenPayload],
  watches: List[ReminderWatch],
  alertReceipts: List[str],
  enclaveSecretCount: int,
  lastEnclaveSecret: SecretPhiSnippet,
  unlockedDetailCount: int
}

type NotifyStep = {
  state: CompanionNotifications,
  out: List[PushEffect]
}

pure val initial: CompanionNotifications = {
  nowMin: 0,
  tabletLastContactMin: 0,
  deviceUnlocked: false,
  quietHoursActive: false,
  missedRemindersOn: true,
  rideUpdatesOn: false,
  activeIncomingCallId: "",
  queuedPushes: List(),
  heldPushes: List(),
  watches: List(),
  alertReceipts: List(),
  enclaveSecretCount: 0,
  lastEnclaveSecret: "",
  unlockedDetailCount: 0
}

pure def pushKindFor(source: AlertSource): PushKind =
  match source {
    | HomeHazard => NeedsYouNow
    | SheAsked => NeedsYouNow
    | MissedCall => NeedsYouNow
    | MissedReminder => NeedsYou
    | TabletUnreachable => NeedsYou
    | CoSignWaiting => NeedsYou
    | StuckOnTask => NeedsYou
    | RideOrDeliveryUpdate => NeedsYou
    | JoinAnswered => JoinApproved
    | MarketingPromo => NoPush
  }

pure def categoryFor(source: AlertSource): str =
  match source {
    | HomeHazard => "home_problem"
    | SheAsked => "she_asked"
    | MissedCall => "missed_call"
    | MissedReminder => "missed_reminder"
    | TabletUnreachable => "tablet_unreachable"
    | CoSignWaiting => "needs_ok"
    | StuckOnTask => "stuck"
    | RideOrDeliveryUpdate => "ride_update"
    | JoinAnswered => "join_answered"
    | MarketingPromo => ""
  }

pure def isKnownCategory(category: str): bool =
  category == "home_problem" or category == "she_asked" or category == "missed_call" or
  category == "missed_reminder" or category == "tablet_unreachable" or category == "needs_ok" or
  category == "stuck" or category == "ride_update" or category == "join_answered" or category == "incoming_call"

pure def isAlertToSusan(source: AlertSource): bool = source == HomeHazard or source == SheAsked

pure def payloadFor(eventId: str, source: AlertSource, atMin: int, alertNumber: int): LockScreenPayload =
  { eventId: eventId, kind: pushKindFor(source), channel: ApnsFcmStandard, category: categoryFor(source),
    atMin: atMin, pairedCallId: "", alertNumber: alertNumber, containsPhi: false }

pure def dispatchOf(p: LockScreenPayload): PushEffect =
  DispatchRelayPush({ eventId: p.eventId, channel: p.channel, category: p.category, atMin: p.atMin, pairedCallId: p.pairedCallId })

pure def deliverOrHold(p: LockScreenPayload, n: CompanionNotifications, phiSnippet: SecretPhiSnippet): NotifyStep = {
  val held = p.kind == NeedsYou and n.quietHoursActive
  { state: { ...n,
      queuedPushes: if (held) n.queuedPushes else n.queuedPushes.append(p),
      heldPushes: if (held) n.heldPushes.append(p) else n.heldPushes,
      enclaveSecretCount: n.enclaveSecretCount + 1,
      lastEnclaveSecret: phiSnippet },
    out: if (held) List(HoldEnclaveDetail({ eventId: p.eventId, secretDetail: phiSnippet }))
      else List(dispatchOf(p), HoldEnclaveDetail({ eventId: p.eventId, secretDetail: phiSnippet })) }
}

pure def canSendAlertPush(n: CompanionNotifications, eventId: str, source: AlertSource, atMin: int, alertNumber: int, by: NotifyActor): bool =
  by == EnclaveNotifier and eventId != "" and atMin >= 0 and pushKindFor(source) != NoPush and
  source != MissedReminder and source != TabletUnreachable and
  (source == RideOrDeliveryUpdate implies n.rideUpdatesOn) and
  (isAlertToSusan(source) iff alertNumber >= 1) and alertNumber >= 0

pure def sendAlertPush(n: CompanionNotifications, eventId: str, source: AlertSource, atMin: int, alertNumber: int, phiSnippet: SecretPhiSnippet, by: NotifyActor): NotifyStep =
  deliverOrHold(payloadFor(eventId, source, atMin, alertNumber), n, phiSnippet)

pure def canSetQuietHours(n: CompanionNotifications, quiet: bool, by: NotifyActor): bool =
  by == CompanionUser and quiet != n.quietHoursActive

pure def setQuietHours(n: CompanionNotifications, quiet: bool, by: NotifyActor): NotifyStep =
  if (quiet) { state: { ...n, quietHoursActive: true }, out: List() }
  else { state: { ...n, quietHoursActive: false, queuedPushes: n.queuedPushes.concat(n.heldPushes), heldPushes: List() },
    out: n.heldPushes.listMap(p => dispatchOf(p)) }

pure def canSetDeviceUnlocked(n: CompanionNotifications, unlocked: bool, by: NotifyActor): bool =
  by == DeviceLockHost and unlocked != n.deviceUnlocked

pure def setDeviceUnlocked(n: CompanionNotifications, unlocked: bool, by: NotifyActor): CompanionNotifications =
  { ...n, deviceUnlocked: unlocked }

pure def canFetchUnlockedDetail(n: CompanionNotifications, by: NotifyActor): bool =
  by == CompanionUser and n.deviceUnlocked and n.enclaveSecretCount > 0

pure def fetchUnlockedDetail(n: CompanionNotifications, by: NotifyActor): CompanionNotifications =
  { ...n, unlockedDetailCount: n.unlockedDetailCount + 1 }

pure def alwaysPushPayloadContainsZeroPhi(n: CompanionNotifications): bool =
  n.queuedPushes.concat(n.heldPushes).every(p => not(p.containsPhi) and isKnownCategory(p.category) and p.kind != NoPush)

pure def alwaysOnlyNeedsYouWaitsForQuietHours(n: CompanionNotifications): bool =
  n.heldPushes.every(p => p.kind == NeedsYou) and (n.heldPushes.length() > 0 implies n.quietHoursActive)

pure def alwaysNotificationCountersNonNegative(n: CompanionNotifications): bool =
  n.enclaveSecretCount >= 0 and n.unlockedDetailCount >= 0 and n.nowMin >= 0 and
  n.tabletLastContactMin >= 0 and n.tabletLastContactMin <= n.nowMin

pure def lawUrgentKindsAreNeverHeld(source: AlertSource): bool =
  (source == HomeHazard or source == SheAsked or source == MissedCall) implies pushKindFor(source) == NeedsYouNow

pure def lawMarketingSpamAlwaysRefused(n: CompanionNotifications, eventId: str, atMin: int, alertNumber: int, by: NotifyActor): bool =
  not(canSendAlertPush(n, eventId, MarketingPromo, atMin, alertNumber, by))
```

### Quiet hours updates run through a checked GraceAlerts native call

Turning quiet hours on or off invokes the checked `GraceAlerts.setQuietHours` bridge call and drives `setQuietHours` as `CompanionUser` whenever that starts or ends quiet time at that moment.

```quint
import nativeBridge.* from "../kinds/nativeBridge"

pure val alertsSetQuietHours: NativeCall = {
  plugin: "GraceAlerts",
  method: "setQuietHours",
  does: "setQuietHours",
  as: senderName(CompanionUser),
  platforms: Set(Ios, Android, Web),
  permissions: Set(Push),
  machine: reflected
}
```

### Ride and delivery updates push only when the caregiver turned them on, and missed-reminder pushes only while they are on

My page's Notifications list has two switches: **Missed reminders**, on at first, and **Ride and delivery updates**, off at first. With ride and delivery updates off, those updates show only on Home's Now card. Problems at home, her calls and her asks always come through and have no switch.

```quint
pure def canSetMissedReminders(n: CompanionNotifications, on: bool, by: NotifyActor): bool =
  by == CompanionUser and on != n.missedRemindersOn

pure def setMissedReminders(n: CompanionNotifications, on: bool, by: NotifyActor): CompanionNotifications =
  { ...n, missedRemindersOn: on }

pure def canSetRideUpdates(n: CompanionNotifications, on: bool, by: NotifyActor): bool =
  by == CompanionUser and on != n.rideUpdatesOn

pure def setRideUpdates(n: CompanionNotifications, on: bool, by: NotifyActor): CompanionNotifications =
  { ...n, rideUpdatesOn: on }

pure def lawRideUpdatesNeverPushedWhileOff(n: CompanionNotifications, eventId: str, atMin: int, alertNumber: int, by: NotifyActor): bool =
  not(n.rideUpdatesOn) implies not(canSendAlertPush(n, eventId, RideOrDeliveryUpdate, atMin, alertNumber, by))

pure def lawAlwaysThroughHaveNoSwitch(n: CompanionNotifications, eventId: str, source: AlertSource): bool =
  ((source == HomeHazard or source == SheAsked or source == MissedCall) and eventId != "") implies
    canSendAlertPush({ ...n, rideUpdatesOn: false, missedRemindersOn: false }, eventId, source, 0,
      if (isAlertToSusan(source)) 1 else 0, EnclaveNotifier)
```

### Susan's phone confirms an alert by its number as soon as the push arrives, and nothing else confirms it

A push about a problem at home or her ask for help carries the number of the [Care Circle's](../shared/careCircle.md) alert, and no other push carries one. When such a push arrives on the phone, the phone sends one receipt for it: the care circle's confirmation of that alert under that number. Arrival sends it, so Susan need not unlock or open anything. The care circle takes the receipt only from Susan's phone and only for the alert that still stands under that number, and that is what lets her tablet say "Susan has your message."; a receipt for an alert already closed or replaced changes nothing. Nothing but an arrived alert push sends a receipt, and each push sends at most one.

```quint
pure def isAlertCategory(category: str): bool = category == "home_problem" or category == "she_asked"

pure def concernOfCategory(category: str): CC::AlertConcern =
  if (category == "home_problem") CC::HomeProblem else CC::HelpAsked

pure def isArrivingAlert(eventId: str, p: LockScreenPayload): bool =
  p.eventId == eventId and isAlertCategory(p.category) and p.alertNumber >= 1

pure def canAlertPushArrived(n: CompanionNotifications, eventId: str, by: NotifyActor): bool =
  by == PushArrival and not(n.alertReceipts.includes(eventId)) and n.queuedPushes.some(p => isArrivingAlert(eventId, p))

pure def alertPushArrived(n: CompanionNotifications, eventId: str, by: NotifyActor): NotifyStep =
  { state: { ...n, alertReceipts: n.alertReceipts.append(eventId) },
    out: n.queuedPushes.select(p => isArrivingAlert(eventId, p))
      .listMap(p => ConfirmToCircle({ concern: concernOfCategory(p.category), number: p.alertNumber })) }

pure def alwaysAlertNumberOnlyOnAnAlert(n: CompanionNotifications): bool =
  n.queuedPushes.concat(n.heldPushes).every(p => p.alertNumber >= 0 and (isAlertCategory(p.category) iff p.alertNumber >= 1))

pure def alwaysReceiptsOnlyForArrivedAlerts(n: CompanionNotifications): bool =
  n.alertReceipts.every(id => n.queuedPushes.some(p => isArrivingAlert(id, p)))

pure def stepCircleConfirmedOnlyOnArrival(before: CompanionNotifications, via: str, after: CompanionNotifications, out: List[PushEffect]): bool =
  out.every(eff => match eff {
    | ConfirmToCircle(r) =>
      via == "alertPushArrived" and r.number >= 1 and
        before.queuedPushes.some(p => isAlertCategory(p.category) and p.alertNumber == r.number and concernOfCategory(p.category) == r.concern)
    | DispatchRelayPush(_) => true
    | HoldEnclaveDetail(_) => true
  })

pure def receiptInCircle(circle: CC::CareCircle, concern: CC::AlertConcern, number: int): CC::CareCircle =
  if (CC::canConfirmSusanAlert(circle, concern, number, CC::PrimaryCaregiver)) CC::confirmSusanAlert(circle, concern, number, CC::PrimaryCaregiver)
  else circle

pure def alertStands(circle: CC::CareCircle, concern: CC::AlertConcern, number: int): bool =
  CC::alertOf(circle, concern) != CC::NoAlert and CC::alertNumberOf(CC::alertOf(circle, concern)) == number

pure def lawSusansReceiptDeliversOnlyThatAlert(circle: CC::CareCircle, concern: CC::AlertConcern, number: int): bool =
  (alertStands(circle, concern, number) implies
    CC::alertLine(concern, CC::alertOf(receiptInCircle(circle, concern, number), concern)) == CC::SusanHasYourMessage) and
    (not(alertStands(circle, concern, number)) implies
      Set(CC::HomeProblem, CC::HelpAsked).forall(k => CC::alertOf(receiptInCircle(circle, concern, number), k) == CC::alertOf(circle, k)))

pure def lawOnlySusansPhoneConfirms(circle: CC::CareCircle, concern: CC::AlertConcern, number: int): bool =
  Set(CC::SeniorOwner, CC::CaregiverEditor, CC::FamilyMember, CC::CareHelper, CC::ConciergeAgent)
    .forall(r => not(CC::canConfirmSusanAlert(circle, concern, number, r)))

pure val alertNumberValues = Set(-1, 0, 1, 2)
pure val concernValues = Set(CC::HomeProblem, CC::HelpAsked)
pure val numberValues = Set(0, 1, 2)
pure val circleValues = Set(
  CC::initial,
  CC::reportHomeHazard(CC::initial, CC::GasSmell, CC::SeniorOwner),
  CC::askSusanForHelp(CC::reportHomeHazard(CC::initial, CC::WaterWontStop, CC::SeniorOwner), CC::SeniorOwner))
```

## Story: Tell Susan when a reminder isn't answered

> As Susan, I want to hear when Margaret hasn't answered a reminder I asked to be
> told about, even when her tablet is off, and to be told it is her tablet I
> can't reach rather than that she missed it when nobody can know.

### A watched reminder pushes only an hour and two minutes after its time, only if unanswered, and an unreachable tablet is never called a missed reminder

The enclave watches each occurrence of a reminder whose plan says to tell the caregiver. The tablet reports when it was last heard from and when a reminder was answered, late or not. An hour and two minutes after the reminder's time (the calendar's hour before Missed, and two minutes for the tablet's record of it to arrive), a watch still unanswered fires once, while Missed reminders is on: as a missed reminder at its time if the tablet was heard from at or after that time, or else as a tablet that can't be reached since its last contact. An answered watch never fires. A time that had already passed when the reminder was added or changed is not watched, as [the calendar](../app/calendar.md) does not count it.

A watch waits during quiet hours, and is looked at again when they end. It never fires twelve hours or more after the reminder's time, so quiet hours that end late, a phone set up late or a relay that comes back late never bring an old alert: Today shows what happened instead.

A watch fires once, and its push is sent again only if the relay refused it: after 2 minutes, then 8, 30 and 120, five sends in all, so a relay that always refuses is left alone. A phone the relay says no longer has the app is taken off the household's list, so both apps then say no phone is set up, until that phone registers again.

```quint
pure val reminderAlertLimit: int = 720

pure val maxAlertSends: int = 5

pure def alertRetryAfter(sends: int): int =
  if (sends <= 1) 2 else if (sends == 2) 8 else if (sends == 3) 30 else 120

pure def maySendAlertAgain(sends: int, sinceLastMin: int, sinceDueMin: int): bool =
  sends < maxAlertSends and sinceLastMin >= alertRetryAfter(sends) and sinceDueMin < reminderAlertLimit

pure def watchSource(lastContactMin: int, dueMin: int): AlertSource =
  if (lastContactMin >= dueMin) MissedReminder else TabletUnreachable

pure def watchAt(lastContactMin: int, dueMin: int): int =
  if (lastContactMin >= dueMin) dueMin else lastContactMin

pure def hasWatch(n: CompanionNotifications, occurrenceId: str): bool =
  n.watches.some(w => w.occurrenceId == occurrenceId)

pure def canWatchReminder(n: CompanionNotifications, occurrenceId: str, dueMin: int, by: NotifyActor): bool =
  by == EnclaveNotifier and occurrenceId != "" and dueMin >= 0 and not(hasWatch(n, occurrenceId))

pure def watchReminder(n: CompanionNotifications, occurrenceId: str, dueMin: int, by: NotifyActor): CompanionNotifications =
  { ...n, watches: n.watches.append({ occurrenceId: occurrenceId, dueMin: dueMin, answered: false, fired: false }) }

pure def canReportTabletContact(n: CompanionNotifications, atMin: int, by: NotifyActor): bool =
  by == TabletReporter and atMin > n.tabletLastContactMin and atMin <= n.nowMin

pure def reportTabletContact(n: CompanionNotifications, atMin: int, by: NotifyActor): CompanionNotifications =
  { ...n, tabletLastContactMin: atMin }

pure def canReminderAnswered(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): bool =
  by == TabletReporter and n.watches.some(w => w.occurrenceId == occurrenceId and not(w.answered))

pure def reminderAnswered(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): CompanionNotifications =
  { ...n, watches: n.watches.listMap(w => if (w.occurrenceId == occurrenceId) { ...w, answered: true } else w) }

pure def canAdvanceServerClock(n: CompanionNotifications, toMin: int, by: NotifyActor): bool =
  by == ServerClock and toMin > n.nowMin

pure def advanceServerClock(n: CompanionNotifications, toMin: int, by: NotifyActor): CompanionNotifications =
  { ...n, nowMin: toMin }

pure def watchIsDue(n: CompanionNotifications, w: ReminderWatch): bool =
  not(w.answered) and not(w.fired) and n.nowMin >= w.dueMin + 62 and n.nowMin < w.dueMin + reminderAlertLimit

pure def canFireReminderWatch(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): bool =
  by == ServerClock and n.missedRemindersOn and not(n.quietHoursActive) and
    n.watches.some(w => w.occurrenceId == occurrenceId and watchIsDue(n, w))

pure def fireReminderWatch(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): NotifyStep = {
  val due = n.watches.select(w => w.occurrenceId == occurrenceId).foldl(0, (acc, w) => w.dueMin)
  val marked = { ...n, watches: n.watches.listMap(w => if (w.occurrenceId == occurrenceId and watchIsDue(n, w)) { ...w, fired: true } else w) }
  val source = watchSource(n.tabletLastContactMin, due)
  deliverOrHold(payloadFor(occurrenceId, source, watchAt(n.tabletLastContactMin, due), 0), marked, "")
}

pure def alwaysFiredWatchWasDueAnHourAgo(n: CompanionNotifications): bool =
  n.watches.every(w => w.fired implies n.nowMin >= w.dueMin + 62)

pure def lawUnreachableTabletIsNeverMissed(lastContactMin: int, dueMin: int): bool =
  (lastContactMin < dueMin implies watchSource(lastContactMin, dueMin) == TabletUnreachable) and
  (lastContactMin >= dueMin implies watchSource(lastContactMin, dueMin) == MissedReminder)

pure def lawAnsweredWatchNeverFires(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): bool =
  n.watches.every(w => w.occurrenceId == occurrenceId implies w.answered) implies not(canFireReminderWatch(n, occurrenceId, by))

pure def lawQuietHoursHoldTheWatch(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): bool =
  n.quietHoursActive implies not(canFireReminderWatch(n, occurrenceId, by))

pure def lawOldReminderIsNeverPushed(n: CompanionNotifications, occurrenceId: str, by: NotifyActor): bool =
  n.watches.every(w => w.occurrenceId == occurrenceId implies n.nowMin >= w.dueMin + reminderAlertLimit) implies
    not(canFireReminderWatch(n, occurrenceId, by))

pure def lawRefusedAlertGapsGrow(sends: int): bool =
  alertRetryAfter(sends) >= 2 and alertRetryAfter(sends) <= alertRetryAfter(sends + 1)

pure def lawARefusedAlertStops(sends: int, sinceLastMin: int, sinceDueMin: int): bool =
  (sends >= maxAlertSends or sinceDueMin >= reminderAlertLimit) implies not(maySendAlertAgain(sends, sinceLastMin, sinceDueMin))

pure val sendsValues = Set(0, 1, 2, 3, 4, 5, 6)
pure val sinceLastMinValues = Set(0, 2, 8, 30, 120, 720)
pure val sinceDueMinValues = Set(62, 719, 720, 900)

pure def stepWatcherPushesOnlyWhenDue(before: CompanionNotifications, via: str, after: CompanionNotifications): bool =
  after.watches.every(w => w.fired implies
    before.watches.some(b => b.occurrenceId == w.occurrenceId and (b.fired or (via == "fireReminderWatch" and watchIsDue(before, b)))))
```

## Story: Pair VoIP wakes with Margaret's incoming call

> As Susan, I want my phone to ring for Margaret's call through the system's call
> screen, and never to be woken that way for anything that is not a call.

### A VoIP wake needs a live incoming call with the same id and carries no private detail

Starting an incoming call records its id. A VoIP push is sent only while that call is the incoming one and carries only the event, the channel, the "incoming_call" category and the call's id. Ending the call clears it, so a stale wake is refused.

```quint
pure def canStartIncomingCall(n: CompanionNotifications, callId: str, by: NotifyActor): bool =
  by == CallSignaler and callId != "" and n.activeIncomingCallId == ""

pure def startIncomingCall(n: CompanionNotifications, callId: str, by: NotifyActor): CompanionNotifications =
  { ...n, activeIncomingCallId: callId }

pure def canSendVoipCallPush(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): bool =
  by == CallSignaler and eventId != "" and callId != "" and n.activeIncomingCallId == callId

pure def sendVoipCallPush(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): NotifyStep = {
  val payload = {
    eventId: eventId,
    kind: IncomingCall,
    channel: VoipPushKit,
    category: "incoming_call",
    atMin: n.nowMin,
    pairedCallId: callId,
    alertNumber: 0,
    containsPhi: false
  }
  { state: { ...n, queuedPushes: n.queuedPushes.append(payload) },
    out: List(dispatchOf(payload)) }
}

pure def canEndIncomingCall(n: CompanionNotifications, by: NotifyActor): bool =
  by == CallSignaler and n.activeIncomingCallId != ""

pure def endIncomingCall(n: CompanionNotifications, by: NotifyActor): CompanionNotifications =
  { ...n, activeIncomingCallId: "" }

pure def alwaysVoipPushStrictlyPairedWithIncomingCall(n: CompanionNotifications): bool =
  n.queuedPushes.concat(n.heldPushes).every(p =>
    ((p.channel == VoipPushKit) iff (p.pairedCallId != "")) and ((p.channel == VoipPushKit) iff (p.kind == IncomingCall)))

pure def stepVoipEffectsMatchPolicy(before: CompanionNotifications, via: str, after: CompanionNotifications, out: List[PushEffect]): bool =
  (via == "fetchUnlockedDetail" implies before.deviceUnlocked) and
  out.every(eff => match eff {
    | DispatchRelayPush(d) =>
      d.channel == VoipPushKit implies (d.pairedCallId != "" and d.pairedCallId == before.activeIncomingCallId)
    | HoldEnclaveDetail(_) => true
    | ConfirmToCircle(_) => true
  })

pure def lawVoipPushRefusedWithoutActiveCall(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): bool =
  n.activeIncomingCallId == "" implies not(canSendVoipCallPush(n, eventId, callId, by))
```

### A problem at home in quiet hours, a held push released, a ride update pushed, a missed reminder, an unreachable tablet, a paired call, an unlocked detail and Susan's receipt are reachable

```quint
pure val eventIdValues = Set("", "ev-home", "ev-ok", "ev-call", "ev-ride")
pure val callIdValues = Set("", "call-1")
pure val occurrenceIdValues = Set("", "occ-8am", "occ-8pm")
pure val dueMinValues = Set(-1, 480, 1200)
pure val atMinValues = Set(-1, 0, 460, 545)
pure val toMinValues = Set(0, 470, 545, 1300)
pure val nValues = Set(initial, startIncomingCall(initial, "call-1", CallSignaler))

pure def sometimesHomeProblemPushedDuringQuietHours(n: CompanionNotifications): bool =
  n.quietHoursActive and n.queuedPushes.some(p => p.kind == NeedsYouNow and p.category == "home_problem")

pure def sometimesHeldPushReleasedAfterQuietHours(n: CompanionNotifications): bool =
  not(n.quietHoursActive) and n.queuedPushes.some(p => p.kind == NeedsYou and p.category == "needs_ok")

pure def sometimesLogisticsPushSent(n: CompanionNotifications): bool =
  n.rideUpdatesOn and n.queuedPushes.some(p => p.category == "ride_update")

pure def sometimesMissedReminderPushed(n: CompanionNotifications): bool =
  n.queuedPushes.some(p => p.category == "missed_reminder")

pure def sometimesUnreachableTabletPushed(n: CompanionNotifications): bool =
  n.queuedPushes.some(p => p.category == "tablet_unreachable")

pure def sometimesVoipPushPairedWithActiveCall(n: CompanionNotifications): bool =
  n.queuedPushes.some(p => p.channel == VoipPushKit and p.pairedCallId != "")

pure def sometimesUnlockedDetailFetched(n: CompanionNotifications): bool =
  n.unlockedDetailCount > 0

pure def sometimesSusansPhoneConfirmedAnAlert(n: CompanionNotifications): bool =
  n.alertReceipts.length() > 0

pure val eval_witness_sometimesHomeProblemPushedDuringQuietHours = (
  ("setQuietHours", true, CompanionUser),
  ("sendAlertPush", "ev-home", HomeHazard, 0, 1, "phi-gas", EnclaveNotifier))

pure val eval_witness_sometimesHeldPushReleasedAfterQuietHours = (
  ("setQuietHours", true, CompanionUser),
  ("sendAlertPush", "ev-ok", CoSignWaiting, 0, 0, "phi-order", EnclaveNotifier),
  ("setQuietHours", false, CompanionUser))

pure val eval_witness_sometimesLogisticsPushSent = (
  ("setRideUpdates", true, CompanionUser),
  ("sendAlertPush", "ev-ride", RideOrDeliveryUpdate, 0, 0, "phi-ride", EnclaveNotifier))

pure val eval_witness_sometimesMissedReminderPushed = (
  ("watchReminder", "occ-8am", 480, EnclaveNotifier),
  ("advanceServerClock", 545, ServerClock),
  ("reportTabletContact", 545, TabletReporter),
  ("fireReminderWatch", "occ-8am", ServerClock))

pure val eval_witness_sometimesUnreachableTabletPushed = (
  ("advanceServerClock", 470, ServerClock),
  ("reportTabletContact", 460, TabletReporter),
  ("watchReminder", "occ-8am", 480, EnclaveNotifier),
  ("advanceServerClock", 545, ServerClock),
  ("fireReminderWatch", "occ-8am", ServerClock))

pure val eval_witness_sometimesVoipPushPairedWithActiveCall = (
  ("startIncomingCall", "call-1", CallSignaler),
  ("sendVoipCallPush", "ev-call", "call-1", CallSignaler))

pure val eval_witness_sometimesUnlockedDetailFetched = (
  ("sendAlertPush", "ev-home", HomeHazard, 0, 1, "phi-gas", EnclaveNotifier),
  ("setDeviceUnlocked", true, DeviceLockHost),
  ("fetchUnlockedDetail", CompanionUser))

pure val eval_witness_sometimesSusansPhoneConfirmedAnAlert = (
  ("sendAlertPush", "ev-home", HomeHazard, 0, 1, "phi-gas", EnclaveNotifier),
  ("alertPushArrived", "ev-home", PushArrival))

pure val eval_witness_canEndIncomingCall = (
  ("startIncomingCall", "call-1", CallSignaler),
  ("endIncomingCall", CallSignaler))

pure val eval_witness_canReminderAnswered = (
  ("watchReminder", "occ-8am", 480, EnclaveNotifier),
  ("reminderAnswered", "occ-8am", TabletReporter))
```
