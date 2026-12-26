# Video Calls and Screen Help

One model holds a Grace call and the screen help inside it, on both devices. Video calling and remote screen control are gated behind two independent household feature flags that both default to `false` (OFF): `videoCallingEnabled` (default `false`) and `remoteControlEnabled` (default `false`), with the invariant `remoteControlEnabled implies videoCallingEnabled` (`effectiveRemoteControl = videoCallingEnabled and remoteControlEnabled`). While `videoCallingEnabled` is `false`, both video calling and remote screen control are hidden and disabled on tablet and Companion. While `remoteControlEnabled` is `false` (even when `videoCallingEnabled` is `true`), all screen-share and remote-control grants, requests, and remote commands stay hidden and disabled. When enabled, calls are video first, mostly one to one and never more than four people, between Margaret's tablet and the phones of the people in her Care Circle who have the Companion and her permission, plus Grace Help, the support desk she can call. Screen help exists only inside a connected call when both `videoCallingEnabled` and `remoteControlEnabled` are `true`: Margaret starts or approves sharing, each helper sees or helps only as far as the permissions she gave them, her Passwords, Documents, access settings, the tablet's file picker and any other app that opens over Grace hide themselves, and her own Stop ends sharing in under 150 ms while the call goes on. The call is Live only after the media server reports that people joined, and each device acts only as itself: the tablet is Margaret, a phone is the helper signed in on it, the support desk is Grace Help, and the media server reports what it observed. Grace never places a ring, shares the screen or grants control on her own. There is no drop-in, no emergency calling and no phone number for the agent.

Who is callable, and who may see or help on the screen, comes from the [Care Circle](./careCircle.md); a change there reaches the call between calls. On the tablet the call shrinks to the rail's call tile when Margaret opens anything else; on the Companion it is one full-screen call that the tabs can shrink to a call bar.

## Story: Call someone from the tablet

> As an older adult, I want to open Video calling, tap a face and video call
> that person, or say "Grace, call Susan", so that I can see my family without
> dialing anything. While it rings I see "Calling Susan…" until her phone has
> really been reached, then "Ringing". If she does not answer in a minute the
> call ends, and Grace tells me she let Susan know only once Susan's phone got
> the missed-call message.

### Only callable circle members ring or join a call, and the senior is in every call

The circle snapshot lists the callable people: active members with the Companion, never the concierge, never Grace Help and never the senior herself. The tablet may place a call only to a callable person, or to Grace Help while the desk is staffed; a phone may ring the tablet only for a callable person; and everyone ringing or in a call is the senior, a callable person or Grace Help. Nothing rings while calling is not set up. Neither the caller nor anyone added is ever a stranger. `dedicatedAgentPhoneNumberAssigned` stays false: Grace has no phone number of her own.

```quint
type CallDevice = Tablet | Phone | SupportDesk | CallServer | GraceAgent
type CallPhase = NoCall | Ringing | Live | Ended
type EndReason = NotEnded | HungUp | Declined | Missed | Dropped
type SharePhase = NotSharing | ShareAsked | ShareCountdown | Sharing
type KillTrigger = StopSafeZonePill | HardwareVolumeChord1s | LocalVoiceStopCommand
type ScreenKind = OrdinaryScreen | PasswordsScreen | DocumentsScreen | AccessSettings | FilePickerScreen | OtherAppScreen
type ScreenMsgKind = Point | Tap | LongPress | Drag | Scroll | TypeText | PressKey | Navigate
type ScreenTarget = PlainTarget | StopPillZone | TabletOnlyControl | SecretField
type ScreenMsg = { kind: ScreenMsgKind, targetViewportEpoch: int, target: ScreenTarget }
type CommandStatus =
  AcceptedCommand
  | PointedOnly
  | RejectedNotActive
  | RejectedUnauthorized
  | RejectedProtectedSurface
  | RejectedSecretField
  | RejectedStaleViewport
  | RejectedSafeZonePill
type GraceSteps = NoSteps | StepsRunning | PausedForHelper | AskToResume
type SecretCallContext = str
type CallEffect =
  RingPushSent({ callId: int, opaqueCategory: str })
  | MissedCallPushSent({ missedCallId: int })
  | InputDispatched({ epoch: int })
type Call = {
  callId: int,
  videoCallingEnabled: bool,
  remoteControlEnabled: bool,
  configured: bool,
  supportStaffed: bool,
  callable: Set[str],
  seeScreen: Set[str],
  helpOnScreen: Set[str],
  managedPrimary: str,
  primaryCaregiver: str,
  quietHours: bool,
  ringSilent: bool,
  phase: CallPhase,
  endReason: EndReason,
  caller: str,
  withWhom: str,
  wantsScreen: bool,
  ringSec: int,
  ringDelivered: bool,
  people: Set[str],
  joined: Set[str],
  seniorAnswered: bool,
  micOff: Set[str],
  camOff: Set[str],
  reconnecting: Set[str],
  joinAsked: Set[str],
  lastAddedBy: str,
  lastAdded: str,
  sharePhase: SharePhase,
  shareAskedBy: str,
  shareWaitSec: int,
  countdownLeft: int,
  viewers: Set[str],
  controller: str,
  graceHelpMayTap: bool,
  graceSteps: GraceSteps,
  viewportEpoch: int,
  screen: ScreenKind,
  videoRedacted: bool,
  steppedUp: Set[str],
  injectedCount: int,
  lastCommandStatus: CommandStatus,
  lastKillTeardownMs: int,
  killCount: int,
  missedNotified: bool,
  missedFrom: str,
  dedicatedAgentPhoneNumberAssigned: bool,
  sealedCallNote: SecretCallContext
}
type CallStepResult = { state: Call, out: List[CallEffect] }

pure val seniorId: str = "senior"
pure val graceHelpId: str = "graceHelp"
pure val maxPeople: int = 4
pure val ringTimeoutSec: int = 60
pure val shareAskTimeoutSec: int = 60
pure val managedCountdownSec: int = 6
pure val maxKillTeardownMs: int = 150

pure val initial: Call = {
  callId: 0,
  videoCallingEnabled: false,
  remoteControlEnabled: false,
  configured: true,
  supportStaffed: false,
  callable: Set("susan", "david", "lily"),
  seeScreen: Set("susan", "david"),
  helpOnScreen: Set("susan"),
  managedPrimary: "",
  primaryCaregiver: "susan",
  quietHours: false,
  ringSilent: false,
  phase: NoCall,
  endReason: NotEnded,
  caller: "",
  withWhom: "",
  wantsScreen: false,
  ringSec: 0,
  ringDelivered: false,
  people: Set(),
  joined: Set(),
  seniorAnswered: false,
  micOff: Set(),
  camOff: Set(),
  reconnecting: Set(),
  joinAsked: Set(),
  lastAddedBy: "",
  lastAdded: "",
  sharePhase: NotSharing,
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewers: Set(),
  controller: "senior",
  graceHelpMayTap: false,
  graceSteps: NoSteps,
  viewportEpoch: 1,
  screen: OrdinaryScreen,
  videoRedacted: false,
  steppedUp: Set(),
  injectedCount: 0,
  lastCommandStatus: AcceptedCommand,
  lastKillTeardownMs: 0,
  killCount: 0,
  missedNotified: false,
  missedFrom: "",
  dedicatedAgentPhoneNumberAssigned: false,
  sealedCallNote: ""
}

pure def isHelperDevice(by: CallDevice): bool = by == Phone or by == SupportDesk

pure def actsAsItself(who: str, by: CallDevice): bool =
  (by == Tablet and who == seniorId) or
    (by == Phone and who != seniorId and who != graceHelpId and who != "") or
    (by == SupportDesk and who == graceHelpId)

pure def effectiveRemoteControl(c: Call): bool = c.videoCallingEnabled and c.remoteControlEnabled

pure def noCallNow(c: Call): bool = c.phase == NoCall or c.phase == Ended

pure def isProtectedScreen(k: ScreenKind): bool = k != OrdinaryScreen

pure def mayBeInCall(c: Call, p: str): bool =
  c.callable.contains(p) or (p == graceHelpId and c.supportStaffed)

pure def maySee(c: Call, p: str): bool =
  c.seeScreen.contains(p) or (p == graceHelpId and c.supportStaffed)

pure def mayHelp(c: Call, p: str): bool =
  c.helpOnScreen.contains(p) or (p == graceHelpId and c.graceHelpMayTap)

pure def handBack(c: Call): GraceSteps =
  if (c.graceSteps == PausedForHelper) AskToResume else c.graceSteps

pure def endedCall(reason: EndReason, c: Call): Call = {
  ...c,
  phase: Ended,
  endReason: reason,
  ringSec: 0,
  ringDelivered: false,
  ringSilent: false,
  people: Set(),
  joined: Set(),
  seniorAnswered: false,
  micOff: Set(),
  camOff: Set(),
  reconnecting: Set(),
  joinAsked: Set(),
  lastAddedBy: "",
  lastAdded: "",
  sharePhase: NotSharing,
  shareAskedBy: "",
  shareWaitSec: 0,
  countdownLeft: 0,
  viewers: Set(),
  controller: seniorId,
  graceHelpMayTap: false,
  graceSteps: handBack(c),
  videoRedacted: false,
  steppedUp: Set(),
  sealedCallNote: ""
}

pure def freshCall(caller: str, other: str, wantsScreen: bool, privateContext: SecretCallContext, c: Call): Call = {
  ...endedCall(NotEnded, c),
  phase: Ringing,
  callId: c.callId + 1,
  caller: caller,
  withWhom: other,
  wantsScreen: wantsScreen and effectiveRemoteControl(c),
  people: Set(seniorId).union(Set(other)),
  seniorAnswered: caller == seniorId,
  ringSilent: c.quietHours and caller != seniorId,
  missedNotified: false,
  missedFrom: if (caller == seniorId and c.missedFrom == other) "" else c.missedFrom,
  sealedCallNote: privateContext
}

pure def canSyncCircle(c: Call, callableIds: Set[str], seeIds: Set[str], helpIds: Set[str], primaryId: str, primaryCaregiverId: str, by: CallDevice): bool =
  by == CallServer and noCallNow(c) and not(callableIds.contains(seniorId)) and not(callableIds.contains("")) and
    not(callableIds.contains(graceHelpId)) and
    seeIds.forall(p => callableIds.contains(p)) and helpIds.forall(p => seeIds.contains(p)) and
    (primaryId == "" or helpIds.contains(primaryId))

pure def syncCircle(c: Call, callableIds: Set[str], seeIds: Set[str], helpIds: Set[str], primaryId: str, primaryCaregiverId: str, by: CallDevice): Call = {
  ...c,
  callable: callableIds,
  seeScreen: seeIds,
  helpOnScreen: helpIds,
  managedPrimary: primaryId,
  primaryCaregiver: primaryCaregiverId,
  missedFrom: if (callableIds.contains(c.missedFrom)) c.missedFrom else ""
}

pure def canSyncVideoCallingEnabled(c: Call, on: bool, by: CallDevice): bool =
  by == CallServer and noCallNow(c) and on != c.videoCallingEnabled

pure def syncVideoCallingEnabled(c: Call, on: bool, by: CallDevice): Call =
  { ...c, videoCallingEnabled: on, remoteControlEnabled: if (on) c.remoteControlEnabled else false }

pure def canSyncRemoteControlEnabled(c: Call, on: bool, by: CallDevice): bool =
  by == CallServer and noCallNow(c) and on != c.remoteControlEnabled and (on implies c.videoCallingEnabled)

pure def syncRemoteControlEnabled(c: Call, on: bool, by: CallDevice): Call =
  { ...c, remoteControlEnabled: on }

pure def canSyncSetUp(c: Call, ready: bool, staffed: bool, by: CallDevice): bool =
  by == CallServer and noCallNow(c) and (ready != c.configured or staffed != c.supportStaffed)

pure def syncSetUp(c: Call, ready: bool, staffed: bool, by: CallDevice): Call =
  { ...c, configured: ready, supportStaffed: staffed }

pure def canPlaceCall(c: Call, callee: str, by: CallDevice): bool =
  by == Tablet and noCallNow(c) and c.videoCallingEnabled and c.configured and mayBeInCall(c, callee) and
    (callee == graceHelpId implies c.supportStaffed)

pure def placeCall(c: Call, callee: str, wantsScreen: bool, privateContext: SecretCallContext, by: CallDevice): CallStepResult = {
  state: freshCall(seniorId, callee, wantsScreen, privateContext, c),
  out: List(RingPushSent({ callId: c.callId + 1, opaqueCategory: "incoming_call" }))
}

pure def canRingFromPhone(c: Call, who: str, wantsScreen: bool, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and noCallNow(c) and c.videoCallingEnabled and c.configured and c.callable.contains(who) and
    (wantsScreen implies (effectiveRemoteControl(c) and c.seeScreen.contains(who)))

pure def ringFromPhone(c: Call, who: str, wantsScreen: bool, privateContext: SecretCallContext, by: CallDevice): CallStepResult = {
  state: freshCall(who, who, wantsScreen, privateContext, c),
  out: List(RingPushSent({ callId: c.callId + 1, opaqueCategory: "incoming_call" }))
}

pure def alwaysOnlyCircleMembersCanRingOrJoin(c: Call): bool =
  not(c.callable.contains(seniorId)) and not(c.callable.contains("")) and not(c.callable.contains(graceHelpId)) and
    c.people.forall(p => p == seniorId or mayBeInCall(c, p)) and
    c.joined.forall(p => c.people.contains(p)) and
    (c.phase == Ringing or c.phase == Live implies
      c.videoCallingEnabled and c.people.contains(seniorId) and (c.caller == seniorId or c.callable.contains(c.caller)))

pure def alwaysNoDedicatedAgentPhoneNumber(c: Call): bool =
  not(c.dedicatedAgentPhoneNumberAssigned)

pure def stepCallIdMonotonic(before: Call, after: Call): bool =
  after.callId >= before.callId

pure def lawStrangersNeverRingTablet(c: Call, who: str, wantsScreen: bool): bool =
  not(mayBeInCall(c, who)) implies
    not(canRingFromPhone(c, who, wantsScreen, Phone)) and not(canPlaceCall(c, who, Tablet))

pure def lawNothingRingsUntilSetUp(c: Call, who: str, wantsScreen: bool): bool =
  not(c.configured) implies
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

### The caller sees "Calling…" until the server confirms the ring reached the other device, then "Ringing"

A ring counts as delivered only when the server reports that the push or socket message reached the device being called; until then the caller's screen says "Calling…", and after it "Ringing". Nothing else marks a ring delivered, and a call that is over has no delivered ring.

```quint
pure def canConfirmRingDelivered(c: Call, by: CallDevice): bool =
  by == CallServer and c.phase == Ringing and not(c.ringDelivered)

pure def confirmRingDelivered(c: Call, by: CallDevice): Call = { ...c, ringDelivered: true }

pure def outgoingRingWords(c: Call): str = if (c.ringDelivered) "Ringing" else "Calling…"

pure def alwaysDeliveredRingBelongsToACall(c: Call): bool =
  c.ringDelivered implies (c.phase == Ringing or c.phase == Live)

pure def stepRingDeliveredOnlyByServer(before: Call, via: str, after: Call): bool =
  (not(before.ringDelivered) and after.ringDelivered) implies via == "confirmRingDelivered"

pure def sometimesRingDelivered(c: Call): bool = c.phase == Ringing and c.ringDelivered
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
  val asksForScreen = goesLive and effectiveRemoteControl(c) and c.wantsScreen and c.caller != seniorId and c.seeScreen.contains(c.caller) and
    joinedNow.contains(c.caller)
  val counts = asksForScreen and c.caller == c.managedPrimary
  val reached = (goesLive or c.phase == Live) and joinedNow.contains(c.missedFrom) and joinedNow.contains(seniorId)
  {
    ...c,
    joined: joinedNow,
    phase: if (goesLive) Live else c.phase,
    ringSec: if (goesLive) 0 else c.ringSec,
    ringSilent: if (goesLive) false else c.ringSilent,
    missedFrom: if (reached) "" else c.missedFrom,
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
pure def missedIncoming(c: Call): str =
  if (c.caller != seniorId and not(c.seniorAnswered)) c.caller else c.missedFrom

pure def canTickRing(c: Call, elapsedSec: int, by: CallDevice): bool =
  by == CallServer and c.phase == Ringing and elapsedSec > 0

pure def tickRing(c: Call, elapsedSec: int, by: CallDevice): CallStepResult =
  if (c.ringSec + elapsedSec >= ringTimeoutSec) {
    state: { ...endedCall(Missed, c), missedFrom: missedIncoming(c) },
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

### Saying "call" and a name rings only when exactly one callable person has that name

The senior's spoken "Grace, call Susan" or "add Susan" is the tablet's own request, the same as tapping that face. When the name she said matches exactly one person she may call, that person rings; when it matches nobody nothing rings, and when it matches more than one nothing rings and Grace asks "Which Susan?" with their faces. Grace never rings anyone on her own.

```quint
type SpokenCall = RingTheOneMatch | AskWhichOne | NoOneByThatName

pure def spokenCallOutcome(c: Call, matches: Set[str]): SpokenCall = {
  val reachable = matches.filter(p => mayBeInCall(c, p))
  if (reachable.size() == 1) RingTheOneMatch
  else if (reachable.size() == 0) NoOneByThatName
  else AskWhichOne
}

pure def lawSpokenCallRingsOnlyOneMatch(c: Call, matches: Set[str]): bool =
  (spokenCallOutcome(c, matches) == RingTheOneMatch) iff (matches.filter(p => mayBeInCall(c, p)).size() == 1)

pure val matchesValues = Set(Set(), Set("susan"), Set("susan", "david"), Set("eve"), Set("eve", "lily"))
```

### At most four people are ever in or ringing on one call

Counting the senior, the people joined and the people still ringing never exceed four. During a Live call the senior's tablet or a joined helper's phone may add one more callable person while fewer than four are counted, and only the tablet adds Grace Help; that person's phone rings with the same opaque push. Each add records who added whom, so the tablet can say "Susan added David". The Add button shows only while fewer than four are counted and someone callable is left.

```quint
pure def addButtonShows(c: Call): bool =
  c.phase == Live and c.people.size() < maxPeople and c.callable.exists(p => not(c.people.contains(p)))

pure def canInvitePerson(c: Call, who: str, person: str, by: CallDevice): bool =
  actsAsItself(who, by) and who != graceHelpId and c.videoCallingEnabled and c.phase == Live and c.joined.contains(who) and
    mayBeInCall(c, person) and (person == graceHelpId implies by == Tablet) and
    not(c.people.contains(person)) and c.people.size() < maxPeople

pure def invitePerson(c: Call, who: str, person: str, by: CallDevice): CallStepResult = {
  state: {
    ...c,
    people: c.people.union(Set(person)),
    joinAsked: c.joinAsked.exclude(Set(person)),
    lastAddedBy: who,
    lastAdded: person
  },
  out: List(RingPushSent({ callId: c.callId, opaqueCategory: "incoming_call" }))
}

pure def alwaysAtMostFourPeople(c: Call): bool =
  c.people.size() <= maxPeople

pure def stepAddRecordsWhoAddedWhom(before: Call, via: str, after: Call): bool =
  via == "invitePerson" implies after.people.contains(after.lastAdded) and after.joined.contains(after.lastAddedBy)

pure def sometimesFourWayWhileSharing(c: Call): bool =
  c.phase == Live and c.joined.size() == maxPeople and c.sharePhase == Sharing
```

## Story: See video calling on Home

> As an older adult, I want the Video calling card to show the faces of the
> people I can call, "On a call with Susan" while I am, "Calling Susan…" while
> it rings, "Missed call from David · 9:41 am" until I call him back or he
> reaches me, and "Video visit with Susan at 2 pm" when one is planned, and to
> say "Not set up" with no faces when calling is not set up.

### The Video calling card shows one state, the most pressing first, and is hidden while `videoCallingEnabled` is off

When `videoCallingEnabled` is `false` (default), both video calling and remote screen control are disabled and hidden (`CallingDisabled`). When `videoCallingEnabled` is `true`, the card's state is, in order: not set up when calling is not set up; on a call while the call is Live, naming everyone else who has joined, so someone who left is no longer named; calling that person while her own call rings; the missed call while one is waiting; the planned video visit, which the calendar names; her callable people; and "No one can video call yet" when nobody is callable. Grace Help is never on the card. "On a call" needs the media server's Live, so the card never claims a call that did not connect.

```quint
type CallingGlance =
  CallingDisabled
  | CallingNotSetUp
  | NoOneToCall
  | CallableFaces
  | VisitPlanned({ visitWith: str })
  | MissedCallFrom({ missedWho: str })
  | CallingOut({ callingWho: str })
  | OnCallWith

pure def othersOnCall(c: Call): Set[str] = c.joined.exclude(Set(seniorId))

pure def callingGlance(c: Call, visitWith: str): CallingGlance =
  if (not(c.videoCallingEnabled)) CallingDisabled
  else if (not(c.configured)) CallingNotSetUp
  else if (c.phase == Live) OnCallWith
  else if (c.phase == Ringing and c.caller == seniorId) CallingOut({ callingWho: c.withWhom })
  else if (c.missedFrom != "") MissedCallFrom({ missedWho: c.missedFrom })
  else if (visitWith != "") VisitPlanned({ visitWith: visitWith })
  else if (c.callable.size() == 0) NoOneToCall
  else CallableFaces

pure def lawOnCallOnlyWhenLive(c: Call, visitWith: str): bool =
  callingGlance(c, visitWith) == OnCallWith implies c.phase == Live and c.configured and c.videoCallingEnabled

pure def lawSomeoneWhoLeftIsNotNamed(c: Call, who: str): bool =
  not(othersOnCall(leaveCall(c, who, Phone)).contains(who))

pure def lawNotSetUpShowsNoFaces(c: Call, visitWith: str): bool =
  (callingGlance(c, visitWith) == CallingNotSetUp) iff (c.videoCallingEnabled and not(c.configured))

pure def lawVideoCallingDisabledBlocksCallingAndScreenControl(
  c: Call, who: str, viewerIds: Set[str], wantsScreen: bool, msg: ScreenMsg
): bool =
  not(c.videoCallingEnabled) implies
    not(effectiveRemoteControl(c)) and
    not(canSyncRemoteControlEnabled(c, true, CallServer)) and
    not(canPlaceCall(c, who, Tablet)) and
    not(canRingFromPhone(c, who, wantsScreen, Phone)) and
    not(canAskScreen(c, who, Phone)) and
    not(canStartSharing(c, viewerIds, Tablet)) and
    not(canTakeControl(c, who, Phone)) and
    evaluateRemoteCommand(c, who, msg) == RejectedNotActive and
    callingGlance(c, who) == CallingDisabled

pure def lawRemoteControlDisabledBlocksScreenHelpAndControl(
  c: Call, who: str, viewerIds: Set[str], msg: ScreenMsg
): bool =
  not(effectiveRemoteControl(c)) implies
    not(canRingFromPhone(c, who, true, Phone)) and
    not(canAskScreen(c, who, Phone)) and
    not(canStartSharing(c, viewerIds, Tablet)) and
    not(canConfirmBiometric(c, who, Phone)) and
    not(canTakeControl(c, who, Phone)) and
    not(canLetGraceHelpTap(c, Tablet)) and
    evaluateRemoteCommand(c, who, msg) == RejectedNotActive

pure val visitWithValues = Set("", "susan")
```

### A missed call from someone stays until she calls them back or they reach her

When someone's call to the tablet ends unanswered, because it rang out or they hung up before she answered, the card and that person's face show the missed call. It clears only when she calls that person, when a call with that person connects, or when that person is no longer callable; a newer missed call takes its place.

```quint
pure def canCancelCall(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and c.phase == Ringing and who == c.caller

pure def cancelCall(c: Call, who: str, by: CallDevice): Call =
  { ...endedCall(HungUp, c), missedFrom: missedIncoming(c) }

pure def alwaysMissedCallFromSomeoneCallable(c: Call): bool =
  c.missedFrom == "" or c.callable.contains(c.missedFrom)

pure def stepMissedCallStaysUntilTheyTalk(before: Call, via: str, after: Call): bool =
  (before.missedFrom != "" and after.missedFrom != before.missedFrom) implies
    (after.missedFrom != "" and (via == "tickRing" or via == "cancelCall")) or
      (via == "placeCall" and after.withWhom == before.missedFrom) or
      (via == "sfuJoined" and after.joined.contains(before.missedFrom) and after.phase == Live) or
      (via == "syncCircle" and not(after.callable.contains(before.missedFrom)))

pure def sometimesMissedIncomingWaits(c: Call): bool =
  c.missedFrom == "david" and noCallNow(c)
```

## Story: Answer a call

> As an older adult, I want an incoming call from my family to wake the screen
> with their name and "Video call" under it, my own picture already showing,
> one big Answer and a Decline far from it, and to leave a call without ending
> it for the others.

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

pure def withoutPerson(who: str, reason: EndReason, c: Call): Call = {
  val joinedNow = c.joined.exclude(Set(who))
  val viewersNow = c.viewers.exclude(Set(who))
  val shareGone = (c.sharePhase == Sharing and viewersNow.size() == 0) or
    ((c.sharePhase == ShareAsked or c.sharePhase == ShareCountdown) and c.shareAskedBy == who)
  val controlBack = shareGone or c.controller == who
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
    controller: if (controlBack) seniorId else c.controller,
    graceSteps: if (controlBack) handBack(c) else c.graceSteps,
    graceHelpMayTap: c.graceHelpMayTap and who != graceHelpId,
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

### Each person turns only their own microphone and camera on or off, and Mute is only what others hear

The tablet mutes or turns off the camera only for the senior, and a phone only for the person signed in on it, while that person is in the call. The camera off shows their photo instead of video. The call's Mute, which reads "Mute" and "Unmute" with "Susan can't hear you" while muted, silences only what the others hear: her "Grace, stop sharing" still works while she is muted.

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

pure def lawCallMuteKeepsStopByVoice(c: Call, teardownMs: int): bool =
  canSeniorKillSwitch(c, teardownMs, Tablet) == canSeniorKillSwitch({ ...c, micOff: c.micOff.union(Set(seniorId)) }, teardownMs, Tablet)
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

## Story: Keep calls quiet at night

> As an older adult, I want calls during my quiet hours to show as a quiet
> banner instead of a full-screen ring, so they don't wake me, unless Susan
> chooses "Ring anyway" because it can't wait.

### During quiet hours a call to the tablet rings quietly, and only the primary caregiver's "Ring anyway" makes it ring out loud

The senior turns quiet hours on and off on her tablet. A call that reaches the tablet while quiet hours are on rings quietly, as a banner; a call she places herself is never quiet. Only the primary caregiver who placed that call can make it ring out loud with "Ring anyway", and a quiet ring ends with the ring.

```quint
pure def canSetQuietHours(c: Call, on: bool, by: CallDevice): bool = by == Tablet and on != c.quietHours

pure def setQuietHours(c: Call, on: bool, by: CallDevice): Call = { ...c, quietHours: on }

pure def canRingAnyway(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.phase == Ringing and c.ringSilent and who == c.caller and
    who == c.primaryCaregiver

pure def ringAnyway(c: Call, who: str, by: CallDevice): Call = { ...c, ringSilent: false }

pure def alwaysQuietRingIsAnIncomingRing(c: Call): bool =
  c.ringSilent implies c.phase == Ringing and c.caller != seniorId

pure def stepQuietHoursRingQuietly(before: Call, via: str, after: Call): bool =
  (via == "ringFromPhone" and before.quietHours) implies after.ringSilent

pure def stepOnlyThePrimaryRingsOutLoud(before: Call, via: str, after: Call): bool =
  (before.ringSilent and not(after.ringSilent) and after.phase == Ringing) implies
    via == "ringAnyway" and before.caller == before.primaryCaregiver

pure def lawRingAnywayOnlyForThePrimaryCaregiver(c: Call, who: str): bool =
  canRingAnyway(c, who, Phone) implies who == c.primaryCaregiver and who == c.caller

pure def sometimesQuietRing(c: Call): bool = c.phase == Ringing and c.ringSilent

pure val eval_witness_sometimesQuietRing = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("setQuietHours", true, Tablet),
  ("ringFromPhone", "susan", false, "night", Phone)
)
pure val eval_witness_canRingAnyway = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("setQuietHours", true, Tablet),
  ("ringFromPhone", "susan", false, "night", Phone),
  ("ringAnyway", "susan", Phone)
)
```

## Story: Someone asks to join

> As a helper, when she is already on a call with Susan, I want to see that she
> is on a call with Susan, named by the word I chose for her (as in "Mom is on a
> call with Susan" when I call her Mom), and "Ask to join" instead of ringing
> her, and as an older adult I want "David wants to join" inside my call with
> Add and Not now.

### A helper asks to join a live call, and only an Add rings them in

During a Live call, a callable person who is not in it may ask to join from their own phone while fewer than four are counted. Asking rings nobody: the tablet shows the request until the senior taps Add, which rings them as any add does, or Not now, which drops it. Requests end with the call.

```quint
pure def canAskToJoin(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and by == Phone and c.videoCallingEnabled and c.phase == Live and c.callable.contains(who) and
    not(c.people.contains(who)) and not(c.joinAsked.contains(who)) and c.people.size() < maxPeople

pure def askToJoin(c: Call, who: str, by: CallDevice): Call = { ...c, joinAsked: c.joinAsked.union(Set(who)) }

pure def canTurnDownJoin(c: Call, person: str, by: CallDevice): bool =
  by == Tablet and c.joinAsked.contains(person)

pure def turnDownJoin(c: Call, person: str, by: CallDevice): Call = { ...c, joinAsked: c.joinAsked.exclude(Set(person)) }

pure def alwaysJoinRequestsWaitOutsideTheCall(c: Call): bool =
  c.joinAsked.forall(p => c.callable.contains(p) and not(c.people.contains(p))) and
    (c.joinAsked.size() > 0 implies c.phase == Live)

pure def stepAskingToJoinRingsNobody(before: Call, via: str, after: Call): bool =
  via == "askToJoin" implies after.people.subseteq(before.people) and before.people.subseteq(after.people)

pure def sometimesAskedThenAdded(c: Call): bool =
  c.phase == Live and c.lastAdded == "david" and c.lastAddedBy == seniorId and c.joined.contains("david")
```

## Story: Help on the screen during a call

> As an older adult, I want someone I trust to see my screen when I tap "Share
> my screen", with "Susan wants to see your screen" and "Not now" when she asks,
> and to point and, if I allow it, tap for me during our call, while my
> Passwords, Documents and access settings stay hidden, the secret
> boxes on websites stay masked, my own buttons stay mine, and Stop is always
> mine. As a helper, my taps point; to tap for her I press "Take control" and
> pass Face ID each time.

### Sharing starts only from the senior's own tap, or after the Managed countdown for the primary caregiver

A helper whose access lets them see the screen may ask to see it during a Live call; asking alone shows nothing. The tablet starts sharing only from the senior's tap on "Share my screen", naming people who are in the call and may see the screen. The one exception is the primary caregiver under the Managed care plan, whose request starts a 6-second countdown that the senior can stop with "Not now"; sharing starts when it runs out. An unanswered request lapses after 60 seconds, and the helper may withdraw it.

```quint
pure def canAskScreen(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and effectiveRemoteControl(c) and c.phase == Live and c.joined.contains(who) and
    maySee(c, who) and c.sharePhase == NotSharing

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
  actsAsItself(who, by) and isHelperDevice(by) and c.shareAskedBy == who and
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
  by == Tablet and effectiveRemoteControl(c) and c.phase == Live and c.sharePhase != ShareCountdown and viewerIds.size() > 0 and
    viewerIds.forall(p => c.joined.contains(p) and maySee(c, p))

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
      c.joined.contains(c.shareAskedBy) and maySee(c, c.shareAskedBy) and c.shareAskedBy != seniorId)

pure def stepShareNeedsSeniorTapOrManagedCountdown(before: Call, via: str, after: Call): bool =
  (before.sharePhase != Sharing and after.sharePhase == Sharing) implies
    (via == "startSharing" or (via == "tickShare" and before.sharePhase == ShareCountdown))

pure def sometimesManagedMemoryCountdownActivates(c: Call): bool =
  c.sharePhase == Sharing and c.managedPrimary != "" and c.viewers.contains(c.managedPrimary) and
    c.joined.size() == 2
```

### Sharing exists only inside a Live call and only for people allowed to see the screen

While anyone sees the screen the call is Live, every viewer is joined and may see the screen, and nobody else sees it. A helper with Call only access never sees the screen. Sharing with no viewers left stops.

```quint
pure def alwaysViewersMaySee(c: Call): bool =
  c.seeScreen.forall(p => c.callable.contains(p)) and c.helpOnScreen.forall(p => c.seeScreen.contains(p)) and
    (c.managedPrimary != "" implies c.helpOnScreen.contains(c.managedPrimary)) and
    c.viewers.forall(p => c.joined.contains(p) and maySee(c, p)) and
    (c.sharePhase == Sharing implies c.viewers.size() > 0) and
    (c.sharePhase != Sharing implies c.viewers.size() == 0)

pure def alwaysShareOnlyInLiveCall(c: Call): bool =
  (c.remoteControlEnabled implies c.videoCallingEnabled) and
    (c.sharePhase != NotSharing implies (c.phase == Live and effectiveRemoteControl(c)))
```

### A helper taps for her only after Take control and a Face ID check, one at a time, and the check ends when control does

A helper's taps point unless they control the screen. Control belongs to the senior unless one viewer whose access lets them help on the screen taps "Take control" after passing a biometric check, while no protected screen is showing. Only one person controls at a time, and each Take control needs its own check: the check lasts until the helper gives control back, the senior's touch takes it back, a protected screen opens, or sharing ends.

```quint
pure def canConfirmBiometric(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and effectiveRemoteControl(c) and c.sharePhase == Sharing and c.viewers.contains(who) and
    mayHelp(c, who) and not(c.steppedUp.contains(who))

pure def confirmBiometric(c: Call, who: str, by: CallDevice): Call = { ...c, steppedUp: c.steppedUp.union(Set(who)) }

pure def canTakeControl(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and effectiveRemoteControl(c) and c.sharePhase == Sharing and c.viewers.contains(who) and
    mayHelp(c, who) and c.steppedUp.contains(who) and c.controller == seniorId and
    not(isProtectedScreen(c.screen))

pure def takeControl(c: Call, who: str, by: CallDevice): Call = {
  ...c,
  controller: who,
  graceSteps: if (c.graceSteps == StepsRunning) PausedForHelper else c.graceSteps
}

pure def canGiveBackControl(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and c.controller == who and who != seniorId

pure def giveBackControl(c: Call, who: str, by: CallDevice): Call =
  { ...c, controller: seniorId, steppedUp: c.steppedUp.exclude(Set(who)), graceSteps: handBack(c) }

pure def canSeniorTouch(c: Call, by: CallDevice): bool =
  by == Tablet and c.sharePhase == Sharing and c.controller != seniorId

pure def seniorTouch(c: Call, by: CallDevice): Call =
  { ...c, controller: seniorId, steppedUp: Set(), graceSteps: handBack(c) }

pure def alwaysActiveTakeoverRequiresExplicitAuthority(c: Call): bool =
  c.steppedUp.forall(p => c.viewers.contains(p) and mayHelp(c, p)) and
    (c.controller != seniorId implies
      c.sharePhase == Sharing and c.viewers.contains(c.controller) and mayHelp(c, c.controller) and
        c.steppedUp.contains(c.controller) and not(isProtectedScreen(c.screen)))

pure def stepSeniorTouchReturnsControl(before: Call, via: str, after: Call): bool =
  via == "seniorTouch" implies after.controller == seniorId

pure def stepControlBackEndsTheCheck(before: Call, after: Call): bool =
  (before.controller != seniorId and after.controller == seniorId) implies not(after.steppedUp.contains(before.controller))
```

### While a helper controls the screen, Grace's steps wait, and she asks before going on

The tablet tells the call when Grace's guided steps start and stop. When a helper takes control, running steps pause and Grace's pointer shows "Paused while Susan helps"; nothing of Grace's moves while a helper controls. When control comes back to the senior, Grace asks before going on, and her steps run again only on the senior's yes.

```quint
pure def canStartGraceSteps(c: Call, by: CallDevice): bool =
  by == Tablet and c.graceSteps == NoSteps and c.controller == seniorId

pure def startGraceSteps(c: Call, by: CallDevice): Call = { ...c, graceSteps: StepsRunning }

pure def canResumeGraceSteps(c: Call, by: CallDevice): bool =
  by == Tablet and c.graceSteps == AskToResume and c.controller == seniorId

pure def resumeGraceSteps(c: Call, by: CallDevice): Call = { ...c, graceSteps: StepsRunning }

pure def canEndGraceSteps(c: Call, by: CallDevice): bool =
  by == Tablet and c.graceSteps != NoSteps

pure def endGraceSteps(c: Call, by: CallDevice): Call = { ...c, graceSteps: NoSteps }

pure def alwaysOneHandOnTheScreen(c: Call): bool =
  (c.controller != seniorId implies c.graceSteps != StepsRunning) and
    (c.graceSteps == PausedForHelper implies c.controller != seniorId)

pure def stepGraceAsksBeforeGoingOn(before: Call, via: str, after: Call): bool =
  (before.graceSteps != StepsRunning and after.graceSteps == StepsRunning) implies
    (via == "startGraceSteps" or (via == "resumeGraceSteps" and before.graceSteps == AskToResume))

pure def sometimesGraceAsksAfterHelp(c: Call): bool =
  c.graceSteps == AskToResume and c.sharePhase == Sharing
```

### A protected screen hides itself from viewers and refuses every remote tap and point

Passwords, Documents, the access settings, the tablet's file picker and any other app in front of Grace are protected screens. The picker lists her photos and papers and hands the file picked to whatever asked for it, so it is protected from the moment Grace asks Android to open it until it has closed, whichever screen she opened it from. Another app, such as the tablet's browser on an email company's sign-in page or on a payment page, is protected from the moment Grace leaves the front until she is back, because Grace can judge a tap only on her own screen. While one shows during sharing, viewers get a lock slate instead of video and the Stop pill reads "Susan can't see this screen", and every remote command is dropped, points included. Every screen change advances the viewport epoch.

```quint
pure def canShowScreen(c: Call, kind: ScreenKind, by: CallDevice): bool =
  by == Tablet and kind != c.screen

pure def showScreen(c: Call, kind: ScreenKind, by: CallDevice): Call = {
  ...c,
  screen: kind,
  viewportEpoch: c.viewportEpoch + 1,
  videoRedacted: c.sharePhase == Sharing and isProtectedScreen(kind),
  controller: if (isProtectedScreen(kind)) seniorId else c.controller,
  steppedUp: if (isProtectedScreen(kind)) Set() else c.steppedUp,
  graceSteps: if (isProtectedScreen(kind)) handBack(c) else c.graceSteps
}

pure def canAdvanceViewport(c: Call, by: CallDevice): bool =
  by == Tablet and c.sharePhase == Sharing

pure def advanceViewport(c: Call, by: CallDevice): Call = { ...c, viewportEpoch: c.viewportEpoch + 1 }

pure def alwaysProtectedSurfaceRedactsVideo(c: Call): bool =
  (c.sharePhase == Sharing and isProtectedScreen(c.screen)) iff c.videoRedacted
```

### A remote command acts only when it is current, outside the Stop pill, off protected screens and from the controller

Every message from a viewer's phone passes through `evaluateRemoteCommand`, which drops it when remote control is disabled (`not(effectiveRemoteControl(c))`), when no sharing is live, when the sender is not a viewer, when it lands on the Stop pill's safe zone, while a protected screen shows, or when its viewport epoch is stale. A point, and any tap from a viewer who does not control the screen, only shows a pointer. Only the controller's main-tablet actions (`Tap`, `LongPress`, `Drag`, `Scroll`, `TypeText`, `PressKey`, `Navigate`) are dispatched into Grace's window or Android remote agent, with viewport-epoch synchronization and command acknowledgments.

```quint
pure def evaluateRemoteCommand(c: Call, who: str, msg: ScreenMsg): CommandStatus =
  if (not(effectiveRemoteControl(c)) or c.phase != Live or c.sharePhase != Sharing) RejectedNotActive
  else if (not(c.viewers.contains(who))) RejectedUnauthorized
  else if (msg.target == StopPillZone) RejectedSafeZonePill
  else if (isProtectedScreen(c.screen)) RejectedProtectedSurface
  else if (msg.targetViewportEpoch != c.viewportEpoch) RejectedStaleViewport
  else if (msg.target == SecretField) RejectedSecretField
  else if (msg.kind == Point or msg.target == TabletOnlyControl or c.controller != who or not(mayHelp(c, who)) or
    not(c.steppedUp.contains(who))) PointedOnly
  else AcceptedCommand

pure def canSendScreenMsg(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and c.phase == Live and c.joined.contains(who)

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
  msg.target == StopPillZone implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def lawProtectedSurfaceBlocksAllCommands(c: Call, who: str, msg: ScreenMsg): bool =
  isProtectedScreen(c.screen) implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def lawSeeOnlyTapPoints(c: Call, who: str, msg: ScreenMsg): bool =
  not(mayHelp(c, who)) implies evaluateRemoteCommand(c, who, msg) != AcceptedCommand

pure def lawAllMainTabletActionsAcceptedForController(c: Call, who: str, kind: ScreenMsgKind): bool =
  (effectiveRemoteControl(c) and c.phase == Live and c.sharePhase == Sharing and
    c.viewers.contains(who) and c.controller == who and mayHelp(c, who) and c.steppedUp.contains(who) and
    not(isProtectedScreen(c.screen))) implies
    (evaluateRemoteCommand(c, who, { kind: kind, targetViewportEpoch: c.viewportEpoch, target: PlainTarget }) ==
      (if (kind == Point) PointedOnly else AcceptedCommand))

pure def sometimesActiveTakeoverDispatched(c: Call): bool =
  c.sharePhase == Sharing and c.controller != seniorId and c.injectedCount >= 1

pure def sometimesProtectedSurfaceRedactedAndBlocked(c: Call): bool =
  c.videoRedacted and c.lastCommandStatus == RejectedProtectedSurface
```

### A helper's tap on a button only Margaret may press shows as a point and is never dispatched

The share sheet, the call bar, the Add picker, the access control, every one of Grace's consent sheets, and every final button that submits, places an order, hires, books a ride or goes to an agency's site are hers alone. A remote tap that lands on one only points at it, even from the person in control. The same holds for typing or a key that would press one, for Enter where Grace cannot tell that it would not, and for a touch on the tablet's on-screen keyboard, whose own keys can send what is typed.

```quint
pure def lawTabletOnlyControlsOnlyPoint(c: Call, who: str, msg: ScreenMsg): bool =
  msg.target == TabletOnlyControl implies evaluateRemoteCommand(c, who, msg) != AcceptedCommand

pure def sometimesTabletOnlyTapPointed(c: Call): bool =
  c.controller != seniorId and c.lastCommandStatus == PointedOnly
```

### Remote input into a password, card-number or security-code field on a website is always dropped

On a website the page stays visible and pointable for the helper, the secret fields are masked in the helper's view, and any remote tap, scroll, typing or point aimed at one of those fields is dropped, even from the person in control.

```quint
pure def lawSecretFieldsTakeNoRemoteInput(c: Call, who: str, msg: ScreenMsg): bool =
  msg.target == SecretField implies
    evaluateRemoteCommand(c, who, msg) != AcceptedCommand and evaluateRemoteCommand(c, who, msg) != PointedOnly

pure def sometimesSecretFieldDropped(c: Call): bool = c.lastCommandStatus == RejectedSecretField
```

### Grace never rings, shares the screen or grants control, and each device acts only as itself

Grace's agent can send no call event at all: she can only point the senior to the buttons, and the senior's spoken "call", "answer", "stop sharing" or "end call" is the tablet's own event. Sharing, Stop, the kill switch, the senior's touch, protected screens and Grace's steps are tablet events; screen commands, Face ID checks and taking control come only from a helper's phone or the support desk; joins, drops, ring deliveries and ring timeouts come only from the server.

```quint
pure def lawGraceNeverSharesOrGrantsControl(c: Call, who: str, viewerIds: Set[str], wantsScreen: bool): bool =
  not(canStartSharing(c, viewerIds, GraceAgent)) and not(canTakeControl(c, who, GraceAgent)) and
    not(canConfirmBiometric(c, who, GraceAgent)) and not(canPlaceCall(c, who, GraceAgent)) and
    not(canRingFromPhone(c, who, wantsScreen, GraceAgent)) and not(canAnswerCall(c, GraceAgent)) and
    not(canSendScreenMsg(c, who, GraceAgent)) and not(canInvitePerson(c, who, who, GraceAgent))

pure def lawDeviceActsAsItself(c: Call, who: str, viewerIds: Set[str], kind: ScreenKind): bool =
  not(canStartSharing(c, viewerIds, Phone)) and not(canSeniorKillSwitch(c, 80, Phone)) and
    not(canShowScreen(c, kind, Phone)) and not(canSeniorTouch(c, Phone)) and
    not(canStartSharing(c, viewerIds, SupportDesk)) and not(canSeniorKillSwitch(c, 80, SupportDesk)) and
    not(canSendScreenMsg(c, who, Tablet)) and not(canTakeControl(c, who, Tablet)) and
    not(canSfuJoined(c, who, Phone)) and not(canSfuJoined(c, who, Tablet)) and
    not(canConfirmRingDelivered(c, Phone)) and not(canConfirmRingDelivered(c, Tablet))
```

## Story: Stop sharing at once and keep talking

> As an older adult, I want to stop anyone seeing my screen instantly with the
> Stop pill at the top of the screen, a one-second hold of both volume buttons,
> or by saying "Grace, stop sharing", without waiting on the network and
> without ending our call. The pill says "Susan sees your screen · Stop
> sharing", "Susan is tapping · Stop sharing", or "Susan in 6 s · Not now"
> while the Managed countdown runs.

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
  graceSteps: handBack(c),
  steppedUp: Set(),
  videoRedacted: false
}

pure def canStopSeeing(c: Call, who: str, by: CallDevice): bool =
  actsAsItself(who, by) and isHelperDevice(by) and c.viewers.contains(who)

pure def stopSeeing(c: Call, who: str, by: CallDevice): Call = {
  val viewersNow = c.viewers.exclude(Set(who))
  if (viewersNow.size() == 0) stopSharing(c, Tablet)
  else {
    ...c,
    viewers: viewersNow,
    steppedUp: c.steppedUp.exclude(Set(who)),
    controller: if (c.controller == who) seniorId else c.controller,
    graceSteps: if (c.controller == who) handBack(c) else c.graceSteps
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
```

## Story: Keep the call while using the tablet

> As an older adult, I want to keep talking while I read my email or open other
> apps: Home or any rail button shrinks the call into the rail's call tile, with
> the speaker's face, their name, the time, Mute and End, and tapping the tile
> takes me back to the call. When the call ends I stay where I was, and if I am
> sharing, sharing goes on.

### Moving between tablet screens never ends the call or the sharing, and the call tile shows only while the call is out of sight

Opening another screen on the tablet changes only which screen shows and its viewport epoch; it never changes who is in the call or who sees the screen. The rail's call tile is the tablet's view of a Live call while the Video calling screen is not showing, not a state of its own. A protected screen still hides itself and takes control back.

```quint
pure def showsRailTile(c: Call, callScreenShowing: bool): bool = c.phase == Live and not(callScreenShowing)

pure def lawRailTileOnlyForALiveCallOutOfSight(c: Call, callScreenShowing: bool): bool =
  showsRailTile(c, callScreenShowing) implies c.phase == Live and not(callScreenShowing)

pure def stepScreenChangeKeepsCall(before: Call, via: str, after: Call): bool =
  (via == "showScreen" or via == "advanceViewport") implies
    after.phase == before.phase and after.sharePhase == before.sharePhase and
      after.joined.subseteq(before.joined) and before.joined.subseteq(after.joined) and
      after.viewers.subseteq(before.viewers) and before.viewers.subseteq(after.viewers)

pure def sometimesSharingOnAnotherScreen(c: Call): bool =
  c.sharePhase == Sharing and c.screen == PasswordsScreen and c.videoRedacted and c.phase == Live
```

## Story: Get help from Grace Help

> As an older adult, when the Wi-Fi sign-in or an email account has me stuck, I
> want to tap "Grace Help", the last face in Video calling, or say "Grace, call
> Grace Help", and have a person from Grace's support team see my screen and
> point, tapping for me only if I tap "Let Grace Help tap". Grace Help never
> calls me, is never on my Home card, never sees my Passwords or
> Documents, and says "Not set up" when nobody is on duty.

### Grace Help joins only when the senior calls or adds it, sees and points, and taps only after her own yes for that call

Grace Help is not a member of the circle and never rings the tablet. Only the tablet calls it, or adds it to a call, and only while the desk is staffed. In a call it may see the screen she shares, and its taps only point until the senior taps "Let Grace Help tap", which lasts until Grace Help leaves or the call ends; control still needs Take control and a fresh check from the desk.

```quint
pure def canLetGraceHelpTap(c: Call, by: CallDevice): bool =
  by == Tablet and effectiveRemoteControl(c) and c.phase == Live and c.joined.contains(graceHelpId) and not(c.graceHelpMayTap)

pure def letGraceHelpTap(c: Call, by: CallDevice): Call = { ...c, graceHelpMayTap: true }

pure def alwaysGraceHelpTapsOnlyAfterHerYes(c: Call): bool =
  not(c.helpOnScreen.contains(graceHelpId)) and not(c.seeScreen.contains(graceHelpId)) and
    (c.graceHelpMayTap implies c.phase == Live and c.joined.contains(graceHelpId))

pure def stepGraceHelpTapsOnlyByHerTap(before: Call, via: str, after: Call): bool =
  (not(before.graceHelpMayTap) and after.graceHelpMayTap) implies via == "letGraceHelpTap"

pure def lawGraceHelpNeverRingsTheTablet(c: Call, wantsScreen: bool): bool =
  not(canRingFromPhone(c, graceHelpId, wantsScreen, Phone)) and not(canRingFromPhone(c, graceHelpId, wantsScreen, SupportDesk))

pure def lawGraceHelpNotSetUpWhenUnstaffed(c: Call): bool =
  not(c.supportStaffed) implies not(canPlaceCall(c, graceHelpId, Tablet))

pure def sometimesGraceHelpSeesScreen(c: Call): bool =
  c.viewers.contains(graceHelpId) and c.sharePhase == Sharing

pure val whoValues = Set("senior", "susan", "david", "lily", "eve", "graceHelp", "")
pure val calleeValues = Set("susan", "david", "lily", "eve", "senior", "graceHelp")
pure val personValues = Set("susan", "david", "lily", "eve", "graceHelp")
pure val primaryIdValues = Set("", "susan", "david")
pure val primaryCaregiverIdValues = Set("", "susan", "david")
pure val callableIdsValues = Set(Set("susan", "david", "lily"), Set("susan", "david"), Set("susan", "david", "lily", "eve"))
pure val seeIdsValues = Set(Set("susan", "david"), Set("susan"), Set())
pure val helpIdsValues = Set(Set("susan"), Set())
pure val viewerIdsValues = Set(Set("susan"), Set("susan", "david"), Set("david"), Set("lily"), Set("graceHelp"), Set())
pure val elapsedSecValues = Set(0, 5, 10, 60)
pure val teardownMsValues = Set(0, 45, 95, 149, 200)
pure val msgValues = Set(
  { kind: Tap, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Tap, targetViewportEpoch: 4, target: PlainTarget },
  { kind: LongPress, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Drag, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Scroll, targetViewportEpoch: 3, target: PlainTarget },
  { kind: PressKey, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Navigate, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Point, targetViewportEpoch: 3, target: PlainTarget },
  { kind: Tap, targetViewportEpoch: 3, target: StopPillZone },
  { kind: Tap, targetViewportEpoch: 3, target: TabletOnlyControl },
  { kind: TypeText, targetViewportEpoch: 3, target: SecretField },
  { kind: TypeText, targetViewportEpoch: 2, target: PlainTarget }
)
pure val enabledInitial: Call = syncVideoCallingEnabled(initial, true, CallServer)
pure val remoteEnabledInitial: Call = syncRemoteControlEnabled(enabledInitial, true, CallServer)
pure val liveWithSusan: Call =
  sfuJoined(sfuJoined(placeCall(remoteEnabledInitial, "susan", false, "", Tablet).state, "senior", CallServer), "susan", CallServer)
pure val cValues = Set(
  initial,
  enabledInitial,
  remoteEnabledInitial,
  liveWithSusan,
  startSharing(liveWithSusan, Set("susan"), Tablet),
  showScreen(startSharing(liveWithSusan, Set("susan"), Tablet), PasswordsScreen, Tablet),
  sfuJoined(invitePerson(liveWithSusan, "senior", "david", Tablet).state, "david", CallServer),
  { ...enabledInitial, configured: false }
)
pure val eval_witness_canSyncRemoteControlEnabled = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer)
)
pure val eval_witness_sometimesSeniorPlacesCall = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "check-in", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer)
)
pure val eval_witness_sometimesRingDelivered = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "check-in", Tablet),
  ("confirmRingDelivered", CallServer)
)
pure val eval_witness_sometimesMissed = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "check-in", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("tickRing", 60, CallServer),
  ("confirmMissedPush", CallServer)
)
pure val eval_witness_sometimesMissedIncomingWaits = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("ringFromPhone", "david", false, "hello", Phone),
  ("tickRing", 60, CallServer)
)
pure val eval_witness_sometimesFourWayWhileSharing = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "visit", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("invitePerson", "senior", "david", Tablet),
  ("sfuJoined", "david", CallServer),
  ("invitePerson", "susan", "lily", Phone),
  ("sfuJoined", "lily", CallServer),
  ("startSharing", Set("susan", "david"), Tablet)
)
pure val eval_witness_sometimesAskedThenAdded = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "visit", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("askToJoin", "david", Phone),
  ("invitePerson", "senior", "david", Tablet),
  ("sfuJoined", "david", CallServer)
)
pure val eval_witness_canTurnDownJoin = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "visit", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("askToJoin", "david", Phone),
  ("turnDownJoin", "david", Tablet)
)
pure val eval_witness_sometimesManagedMemoryCountdownActivates = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("syncCircle", Set("susan", "david", "lily"), Set("susan", "david"), Set("susan"), "susan", "susan", CallServer),
  ("ringFromPhone", "susan", true, "help", Phone),
  ("answerCall", Tablet),
  ("sfuJoined", "susan", CallServer),
  ("sfuJoined", "senior", CallServer),
  ("tickShare", 10, Tablet)
)
pure val eval_witness_sometimesActiveTakeoverDispatched = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("sendScreenMsg", "susan", { kind: Tap, targetViewportEpoch: 2, target: PlainTarget }, Phone)
)
pure val eval_witness_sometimesTabletOnlyTapPointed = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("sendScreenMsg", "susan", { kind: Tap, targetViewportEpoch: 2, target: TabletOnlyControl }, Phone)
)
pure val eval_witness_sometimesSecretFieldDropped = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("sendScreenMsg", "susan", { kind: TypeText, targetViewportEpoch: 2, target: SecretField }, Phone)
)
pure val eval_witness_sometimesGraceAsksAfterHelp = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("startGraceSteps", Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("giveBackControl", "susan", Phone)
)
pure val eval_witness_canResumeGraceSteps = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("startGraceSteps", Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("seniorTouch", Tablet),
  ("resumeGraceSteps", Tablet)
)
pure val eval_witness_sometimesProtectedSurfaceRedactedAndBlocked = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("showScreen", PasswordsScreen, Tablet),
  ("sendScreenMsg", "susan", { kind: Tap, targetViewportEpoch: 3, target: PlainTarget }, Phone)
)
pure val eval_witness_sometimesSeniorKilledSession = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("seniorKillSwitch", HardwareVolumeChord1s, 80, Tablet)
)
pure val eval_witness_sometimesDropped = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("linkChanged", "susan", false, CallServer),
  ("reconnectExpired", "susan", CallServer)
)
pure val eval_witness_canSeniorTouch = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("seniorTouch", Tablet)
)
pure val eval_witness_canGiveBackControl = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("placeCall", "susan", false, "help", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "susan", CallServer),
  ("startSharing", Set("susan"), Tablet),
  ("confirmBiometric", "susan", Phone),
  ("takeControl", "susan", Phone),
  ("giveBackControl", "susan", Phone)
)
pure val eval_witness_sometimesGraceHelpSeesScreen = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("syncSetUp", true, true, CallServer),
  ("placeCall", "graceHelp", false, "wifi", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "graceHelp", CallServer),
  ("startSharing", Set("graceHelp"), Tablet)
)
pure val eval_witness_canLetGraceHelpTap = (
  ("syncVideoCallingEnabled", true, CallServer),
  ("syncRemoteControlEnabled", true, CallServer),
  ("syncSetUp", true, true, CallServer),
  ("placeCall", "graceHelp", false, "wifi", Tablet),
  ("sfuJoined", "senior", CallServer),
  ("sfuJoined", "graceHelp", CallServer),
  ("letGraceHelpTap", Tablet)
)
```

### Tablet screen capture and remote input bridge calls use only GraceScreenCapture

```quint
import nativeBridge as NB from "../kinds/nativeBridge"

pure val graceScreenCaptureStartCall: NB::NativeCall = { plugin: "GraceScreenCapture", method: "startRemoteSession", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Network), machine: reflected }
pure val graceScreenCaptureStopCall: NB::NativeCall = { plugin: "GraceScreenCapture", method: "stopRemoteSession", does: "stopSharing", as: senderName(Tablet), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceScreenCaptureInjectCall: NB::NativeCall = { plugin: "GraceScreenCapture", method: "injectRemoteAction", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceScreenCaptureStatusCall: NB::NativeCall = { plugin: "GraceScreenCapture", method: "getRemoteSessionStatus", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceScreenCapturePauseCall: NB::NativeCall = { plugin: "GraceScreenCapture", method: "pauseForProtectedScreen", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
```
