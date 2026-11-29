# Trusted-Circle Video and Voice Calling

Grace connects older adults and their invited Care Circle through encrypted LiveKit WebRTC 1:1 and multi-party video and voice calls—with zero dedicated agent phone number and zero public PSTN robocall surface. Calls ring exclusively for authenticated members of the household's trusted circle, support live ASR captions alongside GrandPad-style caregiver Real-Time-Text (RTT) for hearing accessibility, enforce consented Drop-In with a 10-second audible cancel countdown, and emit strictly opaque zero-PHI VoIP push payloads to iOS PushKit/CallKit and Android FCM/ConnectionService.

## Story: Place trusted-circle 1:1 and group calls without a dedicated agent phone number

> As an older adult and family member, I want scam-proof 1:1 and up-to-4-person
> video and voice calls with live captions and caregiver RTT text, without ever
> exposing a public phone number for spammers or leaking PHI in VoIP pushes.

### Only trusted circle members may ring or join a call and VoIP pushes carry zero PHI

Only `CallTrustedMember` identities present in `trustedIds` may ring the senior tablet or join an active call up to the 4-participant group ceiling; `CallStranger` is unconditionally blocked. Once `CallSenior` answers, either the senior or a trusted member may switch live captions between `CaptionsOff`, `AsrAuto`, and `CaregiverRtt`, and either side may reject or end the call. Incoming private call context is typed `SecretCallContext` so static secrecy checking and `lawVoipPushCarriesZeroPhi` prove that `VoipPushSent` notifications carry only opaque `{ callId, opaqueCategory }` metadata and zero PHI. `dedicatedAgentPhoneNumberAssigned` stays permanently false.

```quint
type CallMedia = VoiceOnly | VideoCall
type CallPhase = CallIdle | Ringing | DropInCountdown | CallConnected | CallEnded
type CaptionMode = CaptionsOff | AsrAuto | CaregiverRtt
type CallActor = CallSenior | CallTrustedMember | CallStranger | CallSignalingHost
type SecretCallContext = str
type VoipEffect =
  VoipPushSent({ callId: int, opaqueCategory: str })
  | CaptionModeChanged({ captionKind: CaptionMode })
type FamilyCall = {
  phase: CallPhase,
  callId: int,
  media: CallMedia,
  captionMode: CaptionMode,
  trustedIds: Set[str],
  dropInConsentedIds: Set[str],
  activeParticipants: Set[str],
  callerId: str,
  countdownSec: int,
  rttActive: bool,
  dedicatedAgentPhoneNumberAssigned: bool,
  sealedCallNote: SecretCallContext
}
type CallStepResult = { state: FamilyCall, out: List[VoipEffect] }

pure val maxCallParticipants: int = 4
pure val dropInCountdownSec: int = 10
pure val initial: FamilyCall = {
  phase: CallIdle,
  callId: 0,
  media: VideoCall,
  captionMode: AsrAuto,
  trustedIds: Set("senior", "primary", "family1", "family2"),
  dropInConsentedIds: Set("primary"),
  activeParticipants: Set(),
  callerId: "",
  countdownSec: 0,
  rttActive: false,
  dedicatedAgentPhoneNumberAssigned: false,
  sealedCallNote: ""
}

pure def canRingTrustedCall(c: FamilyCall, callerId: str, by: CallActor): bool =
  by == CallTrustedMember and (c.phase == CallIdle or c.phase == CallEnded) and
    callerId != "senior" and c.trustedIds.contains(callerId)

pure def ringTrustedCall(
  c: FamilyCall,
  callerId: str,
  media: CallMedia,
  privateContext: SecretCallContext,
  by: CallActor
): CallStepResult = {
  val nextCallId = c.callId + 1
  {
    state: {
      ...c,
      phase: Ringing,
      callId: nextCallId,
      media: media,
      callerId: callerId,
      activeParticipants: Set(callerId),
      countdownSec: 0,
      rttActive: false,
      sealedCallNote: privateContext
    },
    out: List(VoipPushSent({ callId: nextCallId, opaqueCategory: "incoming_call" }))
  }
}

pure def canAnswerCall(c: FamilyCall, by: CallActor): bool =
  by == CallSenior and (c.phase == Ringing or c.phase == DropInCountdown)

pure def answerCall(c: FamilyCall, by: CallActor): CallStepResult = {
  state: {
    ...c,
    phase: CallConnected,
    activeParticipants: c.activeParticipants.union(Set("senior")),
    countdownSec: 0
  },
  out: List()
}

pure def canJoinGroupCall(c: FamilyCall, memberId: str, by: CallActor): bool =
  by == CallTrustedMember and c.phase == CallConnected and
    c.trustedIds.contains(memberId) and not(c.activeParticipants.contains(memberId)) and
    c.activeParticipants.size() < maxCallParticipants

pure def joinGroupCall(c: FamilyCall, memberId: str, by: CallActor): CallStepResult = {
  state: {
    ...c,
    activeParticipants: c.activeParticipants.union(Set(memberId))
  },
  out: List()
}

pure def canSetCaptionMode(c: FamilyCall, mode: CaptionMode, by: CallActor): bool =
  (by == CallSenior or by == CallTrustedMember) and c.phase == CallConnected and mode != c.captionMode

pure def setCaptionMode(c: FamilyCall, mode: CaptionMode, by: CallActor): CallStepResult = {
  state: {
    ...c,
    captionMode: mode,
    rttActive: mode == CaregiverRtt
  },
  out: List(CaptionModeChanged({ captionKind: mode }))
}

pure def canRejectOrEndCall(c: FamilyCall, by: CallActor): bool =
  (by == CallSenior or by == CallTrustedMember) and
    (c.phase == Ringing or c.phase == DropInCountdown or c.phase == CallConnected)

pure def rejectOrEndCall(c: FamilyCall, by: CallActor): CallStepResult = {
  state: {
    ...c,
    phase: CallEnded,
    activeParticipants: Set(),
    countdownSec: 0,
    rttActive: false,
    sealedCallNote: ""
  },
  out: List()
}

pure def alwaysOnlyCircleMembersCanRingOrJoin(c: FamilyCall): bool =
  c.trustedIds.contains("senior") and
    c.activeParticipants.subseteq(c.trustedIds) and
    c.dropInConsentedIds.subseteq(c.trustedIds) and
    c.activeParticipants.size() <= maxCallParticipants

pure def alwaysNoDedicatedAgentPhoneNumber(c: FamilyCall): bool =
  not(c.dedicatedAgentPhoneNumberAssigned)

pure def alwaysCallIdAndCaptionsConsistent(c: FamilyCall): bool =
  c.callId >= 0 and
    (c.phase == CallIdle implies c.callId == 0 and c.activeParticipants.size() == 0) and
    (c.phase == CallEnded implies c.activeParticipants.size() == 0) and
    (c.phase == Ringing implies c.activeParticipants.size() <= 1) and
    (c.rttActive implies c.phase == CallConnected and c.captionMode == CaregiverRtt)

pure def stepCallIdMonotonic(before: FamilyCall, after: FamilyCall): bool =
  after.callId >= before.callId

pure def lawStrangersNeverRingTablet(c: FamilyCall, callerId: str): bool =
  not(canRingTrustedCall(c, callerId, CallStranger))

pure def lawVoipPushCarriesZeroPhi(
  c: FamilyCall,
  callerId: str,
  media: CallMedia,
  firstContext: SecretCallContext,
  secondContext: SecretCallContext
): bool =
  ringTrustedCall(c, callerId, media, firstContext, CallTrustedMember).out ==
    ringTrustedCall(c, callerId, media, secondContext, CallTrustedMember).out

pure def sometimesGroupVideoCallWithRtt(c: FamilyCall): bool =
  c.phase == CallConnected and c.activeParticipants.size() >= 3 and c.rttActive
```

## Story: Enforce consented trusted Drop-In with audible countdown and senior reject

> As an older adult, I want only specific trusted family members I have
> pre-authorized to initiate a Drop-In call, always announced by a 10-second
> audible countdown that I can reject or revoke at any moment.

### Drop-In requires prior senior consent, runs a 10-second cancelable countdown, and stops if revoked

Only `CallSenior` may add or revoke members in `dropInConsentedIds`. Starting a Drop-In requires the caller to be in both `trustedIds` and `dropInConsentedIds` and always enters `DropInCountdown` with `countdownSec = 10` rather than connecting silently. Once the countdown ticks down to zero, the call connects with the senior joined. Revoking consent for a caller currently in `DropInCountdown`, or rejecting/ending the call, immediately ends the call and clears participants and countdown state.

```quint
pure def canGrantDropInConsent(c: FamilyCall, memberId: str, by: CallActor): bool =
  by == CallSenior and memberId != "senior" and
    c.trustedIds.contains(memberId) and not(c.dropInConsentedIds.contains(memberId))

pure def grantDropInConsent(c: FamilyCall, memberId: str, by: CallActor): CallStepResult = {
  state: {
    ...c,
    dropInConsentedIds: c.dropInConsentedIds.union(Set(memberId))
  },
  out: List()
}

pure def canRevokeDropInConsent(c: FamilyCall, memberId: str, by: CallActor): bool =
  by == CallSenior and c.dropInConsentedIds.contains(memberId)

pure def revokeDropInConsent(c: FamilyCall, memberId: str, by: CallActor): CallStepResult = {
  val remainingConsented = c.dropInConsentedIds.exclude(Set(memberId))
  if (c.phase == DropInCountdown and c.callerId == memberId) {
    state: {
      ...c,
      dropInConsentedIds: remainingConsented,
      phase: CallEnded,
      activeParticipants: Set(),
      countdownSec: 0,
      rttActive: false,
      sealedCallNote: ""
    },
    out: List()
  } else {
    state: {
      ...c,
      dropInConsentedIds: remainingConsented
    },
    out: List()
  }
}

pure def canStartConsentedDropIn(c: FamilyCall, callerId: str, by: CallActor): bool =
  by == CallTrustedMember and (c.phase == CallIdle or c.phase == CallEnded) and
    callerId != "senior" and c.trustedIds.contains(callerId) and c.dropInConsentedIds.contains(callerId)

pure def startConsentedDropIn(
  c: FamilyCall,
  callerId: str,
  media: CallMedia,
  privateContext: SecretCallContext,
  by: CallActor
): CallStepResult = {
  val nextCallId = c.callId + 1
  {
    state: {
      ...c,
      phase: DropInCountdown,
      callId: nextCallId,
      media: media,
      callerId: callerId,
      activeParticipants: Set(callerId),
      countdownSec: dropInCountdownSec,
      rttActive: false,
      sealedCallNote: privateContext
    },
    out: List(VoipPushSent({ callId: nextCallId, opaqueCategory: "drop_in_countdown" }))
  }
}

pure def canTickDropInCountdown(c: FamilyCall, elapsedSec: int, by: CallActor): bool =
  by == CallSignalingHost and c.phase == DropInCountdown and elapsedSec > 0

pure def tickDropInCountdown(c: FamilyCall, elapsedSec: int, by: CallActor): CallStepResult = {
  val remaining = if (elapsedSec >= c.countdownSec) 0 else c.countdownSec - elapsedSec
  if (remaining == 0) {
    state: {
      ...c,
      phase: CallConnected,
      activeParticipants: c.activeParticipants.union(Set("senior")),
      countdownSec: 0
    },
    out: List()
  } else {
    state: {
      ...c,
      countdownSec: remaining
    },
    out: List()
  }
}

pure def alwaysDropInRequiresPriorConsentAndCountdown(c: FamilyCall): bool =
  (c.phase == DropInCountdown implies
    c.dropInConsentedIds.contains(c.callerId) and
      c.countdownSec > 0 and c.countdownSec <= dropInCountdownSec and
      c.activeParticipants.size() <= 1) and
  (c.phase != DropInCountdown implies c.countdownSec == 0)

pure def stepSeniorRejectEndsCallCleanly(before: FamilyCall, via: str, after: FamilyCall): bool =
  via == "rejectOrEndCall" implies
    after.phase == CallEnded and after.countdownSec == 0 and not(after.rttActive)

pure def lawUnconsentedCallerCannotDropIn(c: FamilyCall, callerId: str): bool =
  not(c.dropInConsentedIds.contains(callerId)) implies
    not(canStartConsentedDropIn(c, callerId, CallTrustedMember)) and
      not(canStartConsentedDropIn(c, callerId, CallStranger))

pure def sometimesConsentedDropInConnects(c: FamilyCall): bool =
  c.phase == CallConnected and c.dropInConsentedIds.contains(c.callerId)

pure def sometimesSeniorRejectsDropIn(c: FamilyCall): bool =
  c.phase == CallEnded and c.callId >= 1

pure val callerIdValues = Set("", "senior", "primary", "family1", "stranger1")
pure val memberIdValues = Set("", "senior", "primary", "family1", "family2", "stranger1")
pure val elapsedSecValues = Set(0, 5, 10)
pure val cValues = Set(initial)
pure val eval_witness_sometimesGroupVideoCallWithRtt = (
  ("ringTrustedCall", "primary", VideoCall, "check-in", CallTrustedMember),
  ("answerCall", CallSenior),
  ("joinGroupCall", "family1", CallTrustedMember),
  ("setCaptionMode", CaregiverRtt, CallTrustedMember)
)
pure val eval_witness_sometimesConsentedDropInConnects = (
  ("startConsentedDropIn", "primary", VideoCall, "morning-check", CallTrustedMember),
  ("tickDropInCountdown", 10, CallSignalingHost)
)
pure val eval_witness_sometimesSeniorRejectsDropIn = (
  ("startConsentedDropIn", "primary", VideoCall, "check", CallTrustedMember),
  ("rejectOrEndCall", CallSenior)
)
pure val eval_witness_canGrantDropInConsent =
  ("grantDropInConsent", "family1", CallSenior)
pure val eval_witness_canRevokeDropInConsent =
  ("revokeDropInConsent", "primary", CallSenior)
```
