# Video Calls and Screen Help

One model holds a Grace call and the screen help inside it. Calls are video first, mostly one to one and never more than four people, between the senior's tablet and the phones of people in her Care Circle who have the Companion and her permission. Screen help exists only inside a connected call: the senior starts or approves sharing, each helper sees or helps only as far as their access allows, protected screens hide themselves and refuse remote input, and the senior's local Stop ends sharing in under 150 ms while the call goes on. The call is Live only after the media server reports that people joined, and each device acts only as itself: the tablet is the senior, a phone is the helper signed in on it, and the media server reports what it observed. Grace never places a ring, shares the screen or grants control on her own. There is no drop-in and no dedicated phone number for the agent.

Who is callable, and who may see or help on the screen, comes from the [Care Circle](./careCircle.md); a change there reaches the call between calls.

## Story: Call someone from the tablet

> As an older adult, I want to tap a face and video call that person, or up to
> three people at once, so that I can see my family without dialing anything.

### Only callable circle members ring or join a call, and the senior is in every call

The circle snapshot lists the callable people: active members with the Companion, never the concierge or an emergency responder, and never the senior herself. The tablet may place a call only to a callable person, a phone may ring the tablet only for a callable person, and everyone ringing or in a call is the senior or a callable person. Neither the caller nor anyone added is ever a stranger. `dedicatedAgentPhoneNumberAssigned` stays false: Grace has no phone number of her own.

```quint
type CallDevice = Tablet | Phone | CallServer | GraceAgent
type CallPhase = NoCall | Ringing | Live | Ended
type EndReason = NotEnded | HungUp | Declined | Missed | Dropped
type SharePhase = NotSharing | ShareAsked | ShareCountdown | Sharing
type KillTrigger = StopSafeZonePill | HardwareVolumeChord1s | LocalVoiceStopCommand
type ScreenKind = OrdinaryScreen | PasswordsScreen | PaymentScreen | ConsentDialog | StoreCheckout | HireDialog | RideRequest | DocumentsScreen
type ScreenMsgKind = Point | Tap | Scroll | TypeText
type ScreenMsg = { kind: ScreenMsgKind, targetViewportEpoch: int, hitsStopSafeZone: bool }
type CommandStatus =
  AcceptedCommand
  | PointedOnly
  | RejectedNotActive
  | RejectedUnauthorized
  | RejectedProtectedSurface
  | RejectedStaleViewport
  | RejectedSafeZonePill
type SecretCallContext = str
type CallEffect =
  RingPushSent({ callId: int, opaqueCategory: str })
  | MissedCallPushSent({ missedCallId: int })
  | InputDispatched({ epoch: int })
type Call = {
  callId: int,
  callable: Set[str],
  seeScreen: Set[str],
  helpOnScreen: Set[str],
  managedPrimary: str,
  phase: CallPhase,
  endReason: EndReason,
  caller: str,
  wantsScreen: bool,
  ringSec: int,
  people: Set[str],
  joined: Set[str],
  seniorAnswered: bool,
  micOff: Set[str],
  camOff: Set[str],
  reconnecting: Set[str],
  sharePhase: SharePhase,
  shareAskedBy: str,
  shareWaitSec: int,
  countdownLeft: int,
  viewers: Set[str],
  controller: str,
  viewportEpoch: int,
  screen: ScreenKind,
  videoRedacted: bool,
  steppedUp: Set[str],
  injectedCount: int,
  lastCommandStatus: CommandStatus,
  lastKillTeardownMs: int,
  killCount: int,
  missedNotified: bool,
  dedicatedAgentPhoneNumberAssigned: bool,
  sealedCallNote: SecretCallContext
}
type CallStepResult = { state: Call, out: List[CallEffect] }

pure val seniorId: str = "senior"
pure val maxPeople: int = 4
pure val ringTimeoutSec: int = 60
pure val shareAskTimeoutSec: int = 60
pure val managedCountdownSec: int = 10
pure val maxKillTeardownMs: int = 150

pure val initial: Call = {
  callId: 0,
  callable: Set("anna", "tom", "ben"),
  seeScreen: Set("anna", "tom"),
  helpOnScreen: Set("anna"),
  managedPrimary: "",
  phase: NoCall,
  endReason: NotEnded,
  caller: "",
  wantsScreen: false,
  ringSec: 0,
  people: Set(),
  joined: Set(),
  seniorAnswered: false,
  micOff: Set(),
  camOff: Set(),
  reconnecting: Set(),
  sharePhase: NotSharing,
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewers: Set(),
  controller: "senior",
  viewportEpoch: 1,
  screen: OrdinaryScreen,
  videoRedacted: false,
  steppedUp: Set(),
  injectedCount: 0,
  lastCommandStatus: AcceptedCommand,
  lastKillTeardownMs: 0,
  killCount: 0,
  missedNotified: false,
  dedicatedAgentPhoneNumberAssigned: false,
  sealedCallNote: ""
}

pure def actsAsItself(who: str, by: CallDevice): bool =
  (by == Tablet and who == seniorId) or (by == Phone and who != seniorId and who != "")

pure def noCallNow(c: Call): bool = c.phase == NoCall or c.phase == Ended

pure def isProtectedScreen(k: ScreenKind): bool = k != OrdinaryScreen

pure def endedCall(reason: EndReason, c: Call): Call = {
  ...c,
  phase: Ended,
  endReason: reason,
  ringSec: 0,
  people: Set(),
  joined: Set(),
  seniorAnswered: false,
  micOff: Set(),
  camOff: Set(),
  reconnecting: Set(),
  sharePhase: NotSharing,
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewers: Set(),
  controller: seniorId,
  videoRedacted: false,
  steppedUp: Set(),
  sealedCallNote: ""
}

pure def freshCall(caller: str, other: str, wantsScreen: bool, privateContext: SecretCallContext, c: Call): Call = {
  ...endedCall(NotEnded, c),
  phase: Ringing,
  callId: c.callId + 1,
  caller: caller,
  wantsScreen: wantsScreen,
  people: Set(seniorId).union(Set(other)),
  seniorAnswered: caller == seniorId,
  missedNotified: false,
  sealedCallNote: privateContext
}

pure def canSyncCircle(c: Call, callableIds: Set[str], seeIds: Set[str], helpIds: Set[str], primaryId: str, by: CallDevice): bool =
  by == CallServer and noCallNow(c) and not(callableIds.contains(seniorId)) and not(callableIds.contains("")) and
    seeIds.forall(p => callableIds.contains(p)) and helpIds.forall(p => seeIds.contains(p)) and
    (primaryId == "" or helpIds.contains(primaryId))

pure def syncCircle(c: Call, callableIds: Set[str], seeIds: Set[str], helpIds: Set[str], primaryId: str, by: CallDevice): Call = {
  ...c,
  callable: callableIds,
  seeScreen: seeIds,
  helpOnScreen: helpIds,
  managedPrimary: primaryId
}

pure def canPlaceCall(c: Call, callee: str, by: CallDevice): bool =
  by == Tablet and noCallNow(c) and c.callable.contains(callee)

pure def placeCall(c: Call, callee: str, wantsScreen: bool, privateContext: SecretCallContext, by: CallDevice): CallStepResult = {
  state: freshCall(seniorId, callee, wantsScreen, privateContext, c),
  out: List(RingPushSent({ callId: c.callId + 1, opaqueCategory: "incoming_call" }))
}

pure def canRingFromPhone(c: Call, who: str, wantsScreen: bool, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and noCallNow(c) and c.callable.contains(who) and
    (wantsScreen implies c.seeScreen.contains(who))

pure def ringFromPhone(c: Call, who: str, wantsScreen: bool, privateContext: SecretCallContext, by: CallDevice): CallStepResult = {
  state: freshCall(who, who, wantsScreen, privateContext, c),
  out: List(RingPushSent({ callId: c.callId + 1, opaqueCategory: "incoming_call" }))
}

pure def alwaysOnlyCircleMembersCanRingOrJoin(c: Call): bool =
  not(c.callable.contains(seniorId)) and not(c.callable.contains("")) and
    c.people.forall(p => p == seniorId or c.callable.contains(p)) and
    c.joined.forall(p => c.people.contains(p)) and
    (c.phase == Ringing or c.phase == Live implies
      c.people.contains(seniorId) and (c.caller == seniorId or c.callable.contains(c.caller)))

pure def alwaysNoDedicatedAgentPhoneNumber(c: Call): bool =
  not(c.dedicatedAgentPhoneNumberAssigned)

pure def stepCallIdMonotonic(before: Call, after: Call): bool =
  after.callId >= before.callId

pure def lawStrangersNeverRingTablet(c: Call, who: str, wantsScreen: bool): bool =
  not(c.callable.contains(who)) implies
    not(canRingFromPhone(c, who, wantsScreen, Phone)) and not(canPlaceCall(c, who, Tablet))

pure def sometimesSeniorPlacesCall(c: Call): bool =
  c.phase == Live and c.caller == seniorId
```

### A ring push carries only an opaque call number and category

Whatever the private reason for a call, the ring push sent to a phone or the tablet is the same opaque `{ callId, opaqueCategory }`: names, photos and topics are fetched over the authenticated channel, never pushed.

```quint
pure def lawVoipPushCarriesZeroPhi(
  c: Call,
  who: str,
  wantsScreen: bool,
  firstContext: SecretCallContext,
  secondContext: SecretCallContext
): bool =
  ringFromPhone(c, who, wantsScreen, firstContext, Phone).out ==
    ringFromPhone(c, who, wantsScreen, secondContext, Phone).out and
  placeCall(c, who, wantsScreen, firstContext, Tablet).out ==
    placeCall(c, who, wantsScreen, secondContext, Tablet).out
```

### A call is Live only after the media server reports the senior and someone else joined

Answering or placing a call never makes it Live by itself. Only the media server's report that a person joined the room moves a call to Live, and a Live call always has the senior's tablet and at least one other person joined. A phone may join only when it was rung; the tablet joins an incoming call only after the senior answered it.

```quint
pure def canSfuJoined(c: Call, who: str, by: CallDevice): bool =
  by == CallServer and (c.phase == Ringing or c.phase == Live) and
    c.people.contains(who) and not(c.joined.contains(who)) and
    (who == seniorId implies c.seniorAnswered)

pure def sfuJoined(c: Call, who: str, by: CallDevice): Call = {
  val joinedNow = c.joined.union(Set(who))
  val goesLive = c.phase == Ringing and joinedNow.contains(seniorId) and joinedNow.exists(p => p != seniorId)
  val asksForScreen = goesLive and c.wantsScreen and c.caller != seniorId and c.seeScreen.contains(c.caller) and
    joinedNow.contains(c.caller)
  val counts = asksForScreen and c.caller == c.managedPrimary
  {
    ...c,
    joined: joinedNow,
    phase: if (goesLive) Live else c.phase,
    ringSec: if (goesLive) 0 else c.ringSec,
    sharePhase: if (asksForScreen) (if (counts) ShareCountdown else ShareAsked) else c.sharePhase,
    shareAskedBy: if (asksForScreen) c.caller else c.shareAskedBy,
    shareWaitSec: if (asksForScreen) 0 else c.shareWaitSec,
    countdownLeft: if (counts) managedCountdownSec else c.countdownLeft
  }
}

pure def alwaysSeniorInEveryLiveCall(c: Call): bool =
  (c.phase == Live implies c.joined.contains(seniorId) and c.joined.exists(p => p != seniorId)) and
    (c.joined.contains(seniorId) implies c.seniorAnswered) and
    (c.phase == NoCall or c.phase == Ended implies
      c.people.size() == 0 and c.joined.size() == 0 and c.reconnecting.size() == 0 and c.ringSec == 0)

pure def stepLiveOnlyAfterObservedJoin(before: Call, via: str, after: Call): bool =
  (before.phase != Live and after.phase == Live) implies via == "sfuJoined"
```

### An unanswered ring ends as missed after 60 seconds, and Grace says she let them know only once the push is confirmed

A ring lasts at most 60 seconds of the server's clock; then the call ends as `Missed`. When the senior called, the server sends a missed-call push to the person she called, and Grace may say "I let her know" (`missedNotified`) only after the server confirms that push was delivered, for a missed or a declined call the senior placed.

```quint
pure def canTickRing(c: Call, elapsedSec: int, by: CallDevice): bool =
  by == CallServer and c.phase == Ringing and elapsedSec > 0

pure def tickRing(c: Call, elapsedSec: int, by: CallDevice): CallStepResult =
  if (c.ringSec + elapsedSec >= ringTimeoutSec) {
    state: endedCall(Missed, c),
    out: if (c.caller == seniorId) List(MissedCallPushSent({ missedCallId: c.callId })) else List()
  } else {
    state: { ...c, ringSec: c.ringSec + elapsedSec },
    out: List()
  }

pure def canConfirmMissedPush(c: Call, by: CallDevice): bool =
  by == CallServer and c.phase == Ended and (c.endReason == Missed or c.endReason == Declined) and
    c.caller == seniorId and not(c.missedNotified)

pure def confirmMissedPush(c: Call, by: CallDevice): Call = { ...c, missedNotified: true }

pure def alwaysRingStopsAt60s(c: Call): bool =
  c.ringSec >= 0 and c.ringSec < ringTimeoutSec and (c.phase != Ringing implies c.ringSec == 0)

pure def alwaysLetHerKnowOnlyAfterConfirmedPush(c: Call): bool =
  c.missedNotified implies
    c.phase == Ended and (c.endReason == Missed or c.endReason == Declined) and c.caller == seniorId

pure def sometimesMissed(c: Call): bool =
  c.phase == Ended and c.endReason == Missed and c.missedNotified
```

### At most four people are ever in or ringing on one call

Counting the senior, the people joined and the people still ringing never exceed four. During a Live call the senior's tablet or a joined helper's phone may add one more callable person while fewer than four are counted; that person's phone rings with the same opaque push.

```quint
pure def canInvitePerson(c: Call, who: str, person: str, by: CallDevice): bool =
  actsAsItself(who, by) and c.phase == Live and c.joined.contains(who) and
    c.callable.contains(person) and not(c.people.contains(person)) and c.people.size() < maxPeople

pure def invitePerson(c: Call, who: str, person: str, by: CallDevice): CallStepResult = {
  state: { ...c, people: c.people.union(Set(person)) },
  out: List(RingPushSent({ callId: c.callId, opaqueCategory: "incoming_call" }))
}

pure def alwaysAtMostFourPeople(c: Call): bool =
  c.people.size() <= maxPeople

pure def sometimesFourWayWhileSharing(c: Call): bool =
  c.phase == Live and c.joined.size() == maxPeople and c.sharePhase == Sharing
```

## Story: Answer a call

> As an older adult, I want an incoming call from my family to take over the
> screen with one big Answer and one Decline, and to leave a call without
> ending it for the others.

### The senior answers or declines on the tablet, each phone answers or declines for itself, and leaving keeps the call for the others

The tablet answers or declines an incoming call only for the senior; a phone declines only for the person signed in on it, and the caller may cancel a ring. When a helper leaves, the call goes on for the senior and anyone else still joined, and the person leaving stops seeing the screen and gives back control. When the senior ends the call, or only the senior is left, the call ends for everyone, and ending the call ends any sharing.

```quint
pure def canAnswerCall(c: Call, by: CallDevice): bool =
  by == Tablet and c.phase == Ringing and c.caller != seniorId and not(c.seniorAnswered)

pure def answerCall(c: Call, by: CallDevice): Call = { ...c, seniorAnswered: true }

pure def canDeclineCall(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and (c.phase == Ringing or c.phase == Live) and
    c.people.contains(who) and not(c.joined.contains(who)) and who != c.caller and
    (who == seniorId implies c.phase == Ringing)

pure def declineCall(c: Call, who: str, by: CallDevice): Call = {
  val remaining = c.people.exclude(Set(who))
  if (who == seniorId or not(remaining.exists(p => p != seniorId))) endedCall(Declined, c)
  else { ...c, people: remaining, micOff: c.micOff.exclude(Set(who)), camOff: c.camOff.exclude(Set(who)) }
}

pure def canCancelCall(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and c.phase == Ringing and who == c.caller

pure def cancelCall(c: Call, who: str, by: CallDevice): Call = endedCall(HungUp, c)

pure def withoutPerson(who: str, reason: EndReason, c: Call): Call = {
  val joinedNow = c.joined.exclude(Set(who))
  val viewersNow = c.viewers.exclude(Set(who))
  val shareGone = (c.sharePhase == Sharing and viewersNow.size() == 0) or
    ((c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown) and c.shareAskedBy == who)
  if (who == seniorId or not(joinedNow.exists(p => p != seniorId))) endedCall(reason, c)
  else {
    ...c,
    people: c.people.exclude(Set(who)),
    joined: joinedNow,
    micOff: c.micOff.exclude(Set(who)),
    camOff: c.camOff.exclude(Set(who)),
    reconnecting: c.reconnecting.exclude(Set(who)),
    viewers: if (shareGone) Set() else viewersNow,
    steppedUp: if (shareGone) Set() else c.steppedUp.exclude(Set(who)),
    controller: if (shareGone or c.controller == who) seniorId else c.controller,
    sharePhase: if (shareGone) NotSharing else c.sharePhase,
    shareAskedBy: if (shareGone) "" else c.shareAskedBy,
    shareWaitSec: if (shareGone) 0 else c.shareWaitSec,
    countdownLeft: if (shareGone) 0 else c.countdownLeft,
    videoRedacted: if (shareGone) false else c.videoRedacted
  }
}

pure def canLeaveCall(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and c.phase == Live and c.joined.contains(who)

pure def leaveCall(c: Call, who: str, by: CallDevice): Call = withoutPerson(who, HungUp, c)

pure def canExpireInvite(c: Call, person: str, by: CallDevice): bool =
  by == CallServer and c.phase == Live and c.people.contains(person) and not(c.joined.contains(person))

pure def expireInvite(c: Call, person: str, by: CallDevice): Call = {
  ...c,
  people: c.people.exclude(Set(person)),
  micOff: c.micOff.exclude(Set(person)),
  camOff: c.camOff.exclude(Set(person))
}

pure def stepEndingCallEndsShare(before: Call, after: Call): bool =
  (after.phase == Ended or after.phase == NoCall) implies
    after.sharePhase == NotSharing and after.viewers.size() == 0 and after.controller == seniorId
```

### Each person turns only their own microphone and camera on or off

The tablet mutes or turns off the camera only for the senior, and a phone only for the person signed in on it, while that person is in the call. The camera off shows their photo instead of video.

```quint
pure def canSetMic(c: Call, who: str, on: bool, by: CallDevice): bool =
  actsAsItself(who, by) and (c.phase == Ringing or c.phase == Live) and c.people.contains(who) and
    on == c.micOff.contains(who)

pure def setMic(c: Call, who: str, on: bool, by: CallDevice): Call = {
  ...c,
  micOff: if (on) c.micOff.exclude(Set(who)) else c.micOff.union(Set(who))
}

pure def canSetCamera(c: Call, who: str, on: bool, by: CallDevice): bool =
  actsAsItself(who, by) and (c.phase == Ringing or c.phase == Live) and c.people.contains(who) and
    on == c.camOff.contains(who)

pure def setCamera(c: Call, who: str, on: bool, by: CallDevice): Call = {
  ...c,
  camOff: if (on) c.camOff.exclude(Set(who)) else c.camOff.union(Set(who))
}

pure def alwaysMediaStateBelongsToPeopleInCall(c: Call): bool =
  c.micOff.forall(p => c.people.contains(p)) and c.camOff.forall(p => c.people.contains(p)) and
    c.reconnecting.forall(p => c.joined.contains(p))
```

### A dropped connection reconnects for up to 30 seconds before that person is dropped

The media server reports when a joined person's link is reconnecting or good again. If it stays down past the server's 30 seconds, that person is dropped from the call; if the senior is dropped, or only the senior is left, the call ends as `Dropped`.

```quint
pure def canLinkChanged(c: Call, who: str, good: bool, by: CallDevice): bool =
  by == CallServer and c.phase == Live and c.joined.contains(who) and good == c.reconnecting.contains(who)

pure def linkChanged(c: Call, who: str, good: bool, by: CallDevice): Call = {
  ...c,
  reconnecting: if (good) c.reconnecting.exclude(Set(who)) else c.reconnecting.union(Set(who))
}

pure def canReconnectExpired(c: Call, who: str, by: CallDevice): bool =
  by == CallServer and c.phase == Live and c.reconnecting.contains(who) and c.joined.contains(who)

pure def reconnectExpired(c: Call, who: str, by: CallDevice): Call = withoutPerson(who, Dropped, c)

pure def sometimesDropped(c: Call): bool =
  c.phase == Ended and c.endReason == Dropped
```

## Story: Help on the screen during a call

> As an older adult, I want someone I trust to see my screen, point and, if I
> allow it, tap for me during our call, while my private screens stay hidden
> and Stop is always mine.

### Sharing starts only from the senior's own tap, or after the Managed countdown for the primary caregiver

A helper whose access lets them see the screen may ask to see it during a Live call; asking alone shows nothing. The tablet starts sharing only from the senior's tap on Share, naming people who are in the call and may see the screen. The one exception is the primary caregiver under the Managed care plan, whose request starts a 10-second countdown that the senior can stop with "Not now"; sharing starts when it runs out. An unanswered request lapses after 60 seconds, and the helper may withdraw it.

```quint
pure def canAskScreen(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.phase == Live and c.joined.contains(who) and
    c.seeScreen.contains(who) and c.sharePhase == NotSharing

pure def askScreen(c: Call, who: str, by: CallDevice): Call = {
  val counts = who == c.managedPrimary
  {
    ...c,
    sharePhase: if (counts) ShareCountdown else ShareAsked,
    shareAskedBy: who,
    shareWaitSec: 0,
    countdownLeft: if (counts) managedCountdownSec else 0
  }
}

pure def canWithdrawAsk(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.shareAskedBy == who and
    (c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown)

pure def withdrawAsk(c: Call, who: str, by: CallDevice): Call =
  { ...c, sharePhase: NotSharing, shareAskedBy: "", shareWaitSec: 0, countdownLeft: 0 }

pure def sharingWith(viewerIds: Set[str], c: Call): Call = {
  ...c,
  sharePhase: Sharing,
  viewers: if (c.sharePhase == Sharing) c.viewers.union(viewerIds) else viewerIds,
  controller: if (c.sharePhase == Sharing) c.controller else seniorId,
  steppedUp: if (c.sharePhase == Sharing) c.steppedUp else Set(),
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewportEpoch: c.viewportEpoch + 1,
  videoRedacted: isProtectedScreen(c.screen)
}

pure def canStartSharing(c: Call, viewerIds: Set[str], by: CallDevice): bool =
  by == Tablet and c.phase == Live and c.sharePhase != ShareCountdown and viewerIds.size() > 0 and
    viewerIds.forall(p => c.joined.contains(p) and c.seeScreen.contains(p))

pure def startSharing(c: Call, viewerIds: Set[str], by: CallDevice): Call = sharingWith(viewerIds, c)

pure def canRefuseShare(c: Call, by: CallDevice): bool =
  by == Tablet and (c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown)

pure def refuseShare(c: Call, by: CallDevice): Call =
  { ...c, sharePhase: NotSharing, shareAskedBy: "", shareWaitSec: 0, countdownLeft: 0 }

pure def canTickShare(c: Call, elapsedSec: int, by: CallDevice): bool =
  by == Tablet and elapsedSec > 0 and (c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown)

pure def tickShare(c: Call, elapsedSec: int, by: CallDevice): Call =
  if (c.sharePhase == ShareCountdown) {
    if (elapsedSec >= c.countdownLeft) sharingWith(Set(c.shareAskedBy), c)
    else { ...c, countdownLeft: c.countdownLeft - elapsedSec }
  } else {
    if (c.shareWaitSec + elapsedSec >= shareAskTimeoutSec)
      { ...c, sharePhase: NotSharing, shareAskedBy: "", shareWaitSec: 0, countdownLeft: 0 }
    else { ...c, shareWaitSec: c.shareWaitSec + elapsedSec }
  }

pure def alwaysCountersAndCountdownValid(c: Call): bool =
  c.callId >= 0 and c.viewportEpoch >= 1 and c.injectedCount >= 0 and c.killCount >= 0 and
    c.shareWaitSec >= 0 and c.shareWaitSec < shareAskTimeoutSec and
    c.countdownLeft >= 0 and c.countdownLeft <= managedCountdownSec and
    (c.sharePhase == ShareCountdown implies
      c.countdownLeft > 0 and c.managedPrimary != "" and c.shareAskedBy == c.managedPrimary) and
    (c.sharePhase != ShareCountdown implies c.countdownLeft == 0) and
    (c.sharePhase != ShareAsked implies c.shareWaitSec == 0) and
    (c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown implies
      c.joined.contains(c.shareAskedBy) and c.seeScreen.contains(c.shareAskedBy) and c.shareAskedBy != seniorId)

pure def stepShareNeedsSeniorTapOrManagedCountdown(before: Call, via: str, after: Call): bool =
  (before.sharePhase != Sharing and after.sharePhase == Sharing) implies
    (via == "startSharing" or (via == "tickShare" and before.sharePhase == ShareCountdown))

pure def sometimesManagedMemoryCountdownActivates(c: Call): bool =
  c.sharePhase == Sharing and c.managedPrimary != "" and c.viewers.contains(c.managedPrimary) and
    c.joined.size() == 2
```

### Sharing exists only inside a Live call and only for people allowed to see the screen

While anyone sees the screen the call is Live, every viewer is joined and has at least See screen access, and nobody else sees it. A helper with Call only access never sees the screen. Sharing with no viewers left stops.

```quint
pure def alwaysViewersMaySee(c: Call): bool =
  c.seeScreen.forall(p => c.callable.contains(p)) and c.helpOnScreen.forall(p => c.seeScreen.contains(p)) and
    (c.managedPrimary != "" implies c.helpOnScreen.contains(c.managedPrimary)) and
    c.viewers.forall(p => c.joined.contains(p) and c.seeScreen.contains(p)) and
    (c.sharePhase == Sharing implies c.viewers.size() > 0) and
    (c.sharePhase != Sharing implies c.viewers.size() == 0)

pure def alwaysShareOnlyInLiveCall(c: Call): bool =
  c.sharePhase != NotSharing implies c.phase == Live
```

### Only a Help on screen viewer who just passed a biometric check controls the screen, one at a time, and the senior's touch takes it back

Control of the screen belongs to the senior unless one viewer with Help on screen access, who passed a fresh biometric check during this share, takes it while no protected screen is showing. Only one person controls at a time. The helper may give control back, the senior's own touch on the tablet takes it back at once, and opening a protected screen returns it to her.

```quint
pure def canConfirmBiometric(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.sharePhase == Sharing and c.viewers.contains(who) and
    c.helpOnScreen.contains(who) and not(c.steppedUp.contains(who))

pure def confirmBiometric(c: Call, who: str, by: CallDevice): Call = { ...c, steppedUp: c.steppedUp.union(Set(who)) }

pure def canTakeControl(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.sharePhase == Sharing and c.viewers.contains(who) and
    c.helpOnScreen.contains(who) and c.steppedUp.contains(who) and c.controller == seniorId and
    not(isProtectedScreen(c.screen))

pure def takeControl(c: Call, who: str, by: CallDevice): Call = { ...c, controller: who }

pure def canGiveBackControl(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.controller == who and who != seniorId

pure def giveBackControl(c: Call, who: str, by: CallDevice): Call = { ...c, controller: seniorId }

pure def canSeniorTouch(c: Call, by: CallDevice): bool =
  by == Tablet and c.sharePhase == Sharing and c.controller != seniorId

pure def seniorTouch(c: Call, by: CallDevice): Call = { ...c, controller: seniorId }

pure def alwaysActiveTakeoverRequiresExplicitAuthority(c: Call): bool =
  c.steppedUp.forall(p => c.viewers.contains(p) and c.helpOnScreen.contains(p)) and
    (c.controller != seniorId implies
      c.sharePhase == Sharing and c.viewers.contains(c.controller) and c.helpOnScreen.contains(c.controller) and
        c.steppedUp.contains(c.controller) and not(isProtectedScreen(c.screen)))

pure def stepSeniorTouchReturnsControl(before: Call, via: str, after: Call): bool =
  via == "seniorTouch" implies after.controller == seniorId
```

### A protected screen hides itself from viewers and refuses every remote tap and point

Passwords, payments, consent dialogs, a store checkout, the hire dialog, a ride request and documents are protected screens. While one shows during sharing, viewers get a lock slate instead of video, and every remote command is dropped, points included. Every screen change advances the viewport epoch.

```quint
pure def canShowScreen(c: Call, kind: ScreenKind, by: CallDevice): bool =
  by == Tablet and kind != c.screen

pure def showScreen(c: Call, kind: ScreenKind, by: CallDevice): Call = {
  ...c,
  screen: kind,
  viewportEpoch: c.viewportEpoch + 1,
  videoRedacted: c.sharePhase == Sharing and isProtectedScreen(kind),
  controller: if (isProtectedScreen(kind)) seniorId else c.controller
}

pure def canAdvanceViewport(c: Call, by: CallDevice): bool =
  by == Tablet and c.sharePhase == Sharing

pure def advanceViewport(c: Call, by: CallDevice): Call = { ...c, viewportEpoch: c.viewportEpoch + 1 }

pure def alwaysProtectedSurfaceRedactsVideo(c: Call): bool =
  (c.sharePhase == Sharing and isProtectedScreen(c.screen)) iff c.videoRedacted
```

### A remote command acts only when it is current, outside the Stop pill, off protected screens and from the controller

Every message from a viewer's phone passes through `evaluateRemoteCommand`, which drops it when no sharing is live, when the sender is not a viewer, when it lands on the Stop pill's safe zone, while a protected screen shows, or when its viewport epoch is stale. A point, and any tap from a viewer who does not control the screen, only shows a pointer. Only the controller's tap, scroll or typing is dispatched into Grace's window.

```quint
pure def evaluateRemoteCommand(c: Call, who: str, msg: ScreenMsg): CommandStatus =
  if (c.phase != Live or c.sharePhase != Sharing) RejectedNotActive
  else if (not(c.viewers.contains(who))) RejectedUnauthorized
  else if (msg.hitsStopSafeZone) RejectedSafeZonePill
  else if (isProtectedScreen(c.screen)) RejectedProtectedSurface
  else if (msg.targetViewportEpoch != c.viewportEpoch) RejectedStaleViewport
  else if (msg.kind == Point or c.controller != who or not(c.helpOnScreen.contains(who)) or not(c.steppedUp.contains(who))) PointedOnly
  else AcceptedCommand

pure def canSendScreenMsg(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.phase == Live and c.joined.contains(who)

pure def sendScreenMsg(c: Call, who: str, msg: ScreenMsg, by: CallDevice): CallStepResult = {
  val verdict = evaluateRemoteCommand(c, who, msg)
  {
    state: {
      ...c,
      injectedCount: if (verdict == AcceptedCommand) c.injectedCount + 1 else c.injectedCount,
      lastCommandStatus: verdict
    },
    out: if (verdict == AcceptedCommand) List(InputDispatched({ epoch: c.viewportEpoch })) else List()
  }
}

pure def stepProtectedSurfaceBlocksInputInjection(before: Call, via: str, after: Call): bool =
  after.viewportEpoch >= before.viewportEpoch and
    ((via == "sendScreenMsg" and isProtectedScreen(before.screen)) implies
      after.injectedCount == before.injectedCount and after.lastCommandStatus != AcceptedCommand and
        after.lastCommandStatus != PointedOnly)

pure def lawStaleViewportEpochDropsCommand(c: Call, who: str, msg: ScreenMsg): bool =
  msg.targetViewportEpoch != c.viewportEpoch implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def lawSafeZoneStopPillNeverInjectable(c: Call, who: str, msg: ScreenMsg): bool =
  msg.hitsStopSafeZone implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def lawProtectedSurfaceBlocksAllCommands(c: Call, who: str, msg: ScreenMsg): bool =
  isProtectedScreen(c.screen) implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def lawSeeOnlyTapPoints(c: Call, who: str, msg: ScreenMsg): bool =
  not(c.helpOnScreen.contains(who)) implies evaluateRemoteCommand(c, who, msg) != AcceptedCommand

pure def sometimesActiveTakeoverDispatched(c: Call): bool =
  c.sharePhase == Sharing and c.controller != seniorId and c.injectedCount >= 1

pure def sometimesProtectedSurfaceRedactedAndBlocked(c: Call): bool =
  c.videoRedacted and c.lastCommandStatus == RejectedProtectedSurface
```

### Grace never rings, shares the screen or grants control, and each device acts only as itself

Grace's agent can send no call event at all: she can only point the senior to the buttons, and the senior's spoken "answer", "stop sharing" or "end call" is the tablet's own event. Sharing, Stop, the kill switch, the senior's touch and protected screens are tablet events; screen commands, steps up and taking control come only from a phone; joins, drops and ring timeouts come only from the server.

```quint
pure def lawGraceNeverSharesOrGrantsControl(c: Call, who: str, viewerIds: Set[str], wantsScreen: bool): bool =
  not(canStartSharing(c, viewerIds, GraceAgent)) and not(canTakeControl(c, who, GraceAgent)) and
    not(canConfirmBiometric(c, who, GraceAgent)) and not(canPlaceCall(c, who, GraceAgent)) and
    not(canRingFromPhone(c, who, wantsScreen, GraceAgent)) and not(canAnswerCall(c, GraceAgent)) and
    not(canSendScreenMsg(c, who, GraceAgent))

pure def lawDeviceActsAsItself(c: Call, who: str, viewerIds: Set[str], kind: ScreenKind): bool =
  not(canStartSharing(c, viewerIds, Phone)) and not(canSeniorKillSwitch(c, 80, Phone)) and
    not(canShowScreen(c, kind, Phone)) and not(canSeniorTouch(c, Phone)) and
    not(canSendScreenMsg(c, who, Tablet)) and not(canTakeControl(c, who, Tablet)) and
    not(canSfuJoined(c, who, Phone)) and not(canSfuJoined(c, who, Tablet))
```

## Story: Stop sharing at once and keep talking

> As an older adult, I want to stop anyone seeing my screen instantly with the
> Stop pill, a one-second hold of both volume buttons, or by saying "Grace,
> stop sharing", without waiting on the network and without ending our call.

### Any local senior kill switch ends sharing in under 150 ms and keeps the call

While sharing is asked, counting down or live, the tablet can always fire the kill switch with any trigger, with local teardown strictly under 150 ms. It ends sharing, returns control to the senior, clears every viewer and biometric check, and leaves the call as it was. The tablet's Stop pill does the same, and a viewer may stop seeing the screen for themselves.

```quint
pure def canSeniorKillSwitch(c: Call, teardownMs: int, by: CallDevice): bool =
  by == Tablet and c.sharePhase != NotSharing and teardownMs > 0 and teardownMs < maxKillTeardownMs


pure def seniorKillSwitch(c: Call, trigger: KillTrigger, teardownMs: int, by: CallDevice): Call = {
  ...stopSharing(c, Tablet),
  lastKillTeardownMs: teardownMs,
  killCount: c.killCount + 1
}

pure def canStopSharing(c: Call, by: CallDevice): bool =
  by == Tablet and c.sharePhase != NotSharing

pure def stopSharing(c: Call, by: CallDevice): Call = {
  ...c,
  sharePhase: NotSharing,
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewers: Set(),
  controller: seniorId,
  steppedUp: Set(),
  videoRedacted: false
}

pure def canStopSeeing(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.viewers.contains(who)

pure def stopSeeing(c: Call, who: str, by: CallDevice): Call = {
  val viewersNow = c.viewers.exclude(Set(who))
  if (viewersNow.size() == 0) stopSharing(c, Tablet)
  else {
    ...c,
    viewers: viewersNow,
    steppedUp: c.steppedUp.exclude(Set(who)),
    controller: if (c.controller == who) seniorId else c.controller
  }
}

pure def alwaysKillTeardownUnder150Ms(c: Call): bool =
  c.killCount == 0 or (c.lastKillTeardownMs > 0 and c.lastKillTeardownMs < maxKillTeardownMs)

pure def stepSeniorKillSwitchEndsSessionImmediately(before: Call, via: str, after: Call): bool =
  (via == "seniorKillSwitch" or via == "stopSharing") implies
    after.sharePhase == NotSharing and after.controller == seniorId and not(after.videoRedacted) and
      after.phase == before.phase and after.joined.subseteq(before.joined) and before.joined.subseteq(after.joined)

pure def lawSeniorCanAlwaysTerminateSession(c: Call): bool =
  c.sharePhase != NotSharing implies canSeniorKillSwitch(c, 80, Tablet)

pure def sometimesSeniorKilledSession(c: Call): bool =
  c.killCount >= 1 and c.phase == Live and c.sharePhase == NotSharing

pure val whoValues = Set("senior", "anna", "tom", "ben", "eve", "")
pure val calleeValues = Set("anna", "tom", "ben", "eve", "senior")
pure val personValues = Set("anna", "tom", "ben", "eve")
pure val primaryIdValues = Set("", "anna", "tom")
pure val callableIdsValues = Set(Set("anna", "tom", "ben"), Set("anna", "tom"), Set("anna", "tom", "ben", "eve"))
pure val seeIdsValues = Set(Set("anna", "tom"), Set("anna"), Set())
pure val helpIdsValues = Set(Set("anna"), Set())
pure val viewerIdsValues = Set(Set("anna"), Set("anna", "tom"), Set("tom"), Set("ben"), Set())
pure val elapsedSecValues = Set(0, 5, 10, 60)
pure val teardownMsValues = Set(0, 45, 95, 149, 200)
pure val msgValues = Set(
  { kind: Tap, targetViewportEpoch: 3, hitsStopSafeZone: false },
  { kind: Tap, targetViewportEpoch: 4, hitsStopSafeZone: false },
  { kind: Point, targetViewportEpoch: 3, hitsStopSafeZone: false },
  { kind: Tap, targetViewportEpoch: 3, hitsStopSafeZone: true },
  { kind: TypeText, targetViewportEpoch: 2, hitsStopSafeZone: false }
)
pure val liveWithAnna: Call =
  sfuJoined(sfuJoined(placeCall(initial, "anna", false, "", Tablet).state, "senior", CallServer), "anna", CallServer)
pure val cValues = Set(
  initial,
  liveWithAnna,
  startSharing(liveWithAnna, Set("anna"), Tablet),
  showScreen(startSharing(liveWithAnna, Set("anna"), Tablet), PasswordsScreen, Tablet)
)
pure val eval_witness_sometimesSeniorPlacesCall = (
  ("placeCall", "anna", false, "check-in", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer)
)
pure val eval_witness_sometimesMissed = (
  ("placeCall", "anna", false, "check-in", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("tickRing", 60, CallServer),
  ("confirmMissedPush", CallServer)
)
pure val eval_witness_sometimesFourWayWhileSharing = (
  ("placeCall", "anna", false, "visit", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("invitePerson", "senior", "tom", Tablet),
  ("sfuJoined", "tom", CallServer),
  ("invitePerson", "anna", "ben", Phone),
  ("sfuJoined", "ben", CallServer),
  ("startSharing", Set("anna", "tom"), Tablet)
)
pure val eval_witness_sometimesManagedMemoryCountdownActivates = (
  ("syncCircle", Set("anna", "tom", "ben"), Set("anna", "tom"), Set("anna"), "anna", CallServer),
  ("ringFromPhone", "anna", true, "help", Phone),
  ("answerCall", Tablet),
  ("sfuJoined", "anna", CallServer),
  ("sfuJoined", "senior", CallServer),
  ("tickShare", 10, Tablet)
)
pure val eval_witness_sometimesActiveTakeoverDispatched = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("startSharing", Set("anna"), Tablet),
  ("confirmBiometric", "anna", Phone),
  ("takeControl", "anna", Phone),
  ("sendScreenMsg", "anna", { kind: Tap, targetViewportEpoch: 2, hitsStopSafeZone: false }, Phone)
)
pure val eval_witness_sometimesProtectedSurfaceRedactedAndBlocked = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("startSharing", Set("anna"), Tablet),
  ("showScreen", PasswordsScreen, Tablet),
  ("sendScreenMsg", "anna", { kind: Tap, targetViewportEpoch: 3, hitsStopSafeZone: false }, Phone)
)
pure val eval_witness_sometimesSeniorKilledSession = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("startSharing", Set("anna"), Tablet),
  ("seniorKillSwitch", HardwareVolumeChord1s, 80, Tablet)
)
pure val eval_witness_sometimesDropped = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("linkChanged", "anna", false, CallServer),
  ("reconnectExpired", "anna", CallServer)
)
pure val eval_witness_canSeniorTouch = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("startSharing", Set("anna"), Tablet),
  ("confirmBiometric", "anna", Phone),
  ("takeControl", "anna", Phone),
  ("seniorTouch", Tablet)
)
pure val eval_witness_canGiveBackControl = (
  ("placeCall", "anna", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "anna", CallServer),
  ("startSharing", Set("anna"), Tablet),
  ("confirmBiometric", "anna", Phone),
  ("takeControl", "anna", Phone),
  ("giveBackControl", "anna", Phone)
)
```

## Story: Keep the call while using the tablet

> As an older adult, I want to keep talking while I read my email or open other
> apps, with a small call window, and keep sharing if I am sharing.

### Moving between tablet screens never ends the call or the sharing

Opening another screen on the tablet changes only which screen shows and its viewport epoch; it never changes who is in the call or who sees the screen. The minimised call window is the tablet's view of a Live call away from the Video calling surface, not a state of its own. A protected screen still hides itself and takes control back.

```quint
pure def stepScreenChangeKeepsCall(before: Call, via: str, after: Call): bool =
  (via == "showScreen" or via == "advanceViewport") implies
    after.phase == before.phase and after.sharePhase == before.sharePhase and
      after.joined.subseteq(before.joined) and before.joined.subseteq(after.joined) and
      after.viewers.subseteq(before.viewers) and before.viewers.subseteq(after.viewers)

pure def sometimesSharingOnAnotherScreen(c: Call): bool =
  c.sharePhase == Sharing and c.screen == PasswordsScreen and c.videoRedacted and c.phase == Live
```
