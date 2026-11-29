# Live Remote Screen Sharing and Device Control

Grace supports live, consent-gated remote assistance between the Caregiver Companion App (WebRTC viewer/controller with zero `AccessibilityService`) and the Senior Tablet (Stock Android `MediaProjection` + gesture-only actuator or Grace AOSP `/product/priv-app/GraceRemoteAgent`). Sessions progress through three graduated control modes—`ViewOnly`, `CoPilotPointer`, and `ActiveTakeover`—while honoring the household's `CarePlanMode`, hardware `FLAG_SECURE` redaction, stale-tap `viewportEpoch` protection, non-injectable Stop Sharing safe-zone exclusion, and unstoppable local kill switches executing in under 150 milliseconds.

## Story: Request consent-gated remote screen sharing by care plan mode

> As an older adult and primary caregiver, I want remote viewing or control to
> require my explicit approval in Independent and Collaborative modes, or a clear
> 10-second audible chime and cancelable countdown when pre-authorized in
> ManagedMemorySupport mode.

### Consent follows the care plan mode and ActiveTakeover is restricted to primary caregivers

In `Independent` and `Collaborative` care modes, every remote session request enters `AwaitingSeniorApproval` until the senior explicitly approves the session and its granted mode. In `ManagedMemorySupport`, a pre-authorized `RemotePrimaryCaregiver` enters a mandatory 10-second `Countdown10s` with an audible chime and full-screen cancel affordance before frame zero streams. `RemoteCaregiverEditor` and `RemoteConcierge` are strictly capped at `ViewOnly` or `CoPilotPointer` and always require live senior approval—never unattended countdown and never `ActiveTakeover`.

```quint
type RemoteControlMode = ViewOnly | CoPilotPointer | ActiveTakeover
type RemoteCarePlan = Independent | Collaborative | ManagedMemorySupport
type RemoteSessionPhase = RemoteIdle | AwaitingSeniorApproval | Countdown10s | RemoteActive | RemoteEnded
type KillTrigger = StopSafeZonePill | HardwareVolumeChord1s | LocalVoiceStopCommand
type RemoteActor = RemoteSenior | RemotePrimaryCaregiver | RemoteCaregiverEditor | RemoteConcierge | RemoteTabletHost
type CommandStatus =
  AcceptedCommand
  | RejectedNotActive
  | RejectedUnauthorized
  | RejectedNotTakeover
  | RejectedProtectedSurface
  | RejectedStaleViewport
  | RejectedSafeZonePill
type RemoteCommand = {
  targetViewportEpoch: int,
  hitsStopSafeZone: bool,
  requestsInputInjection: bool
}
type RemoteSession = {
  carePlan: RemoteCarePlan,
  phase: RemoteSessionPhase,
  requestedMode: RemoteControlMode,
  grantedMode: RemoteControlMode,
  requester: RemoteActor,
  countdownRemainingSec: int,
  viewportEpoch: int,
  protectedSurfaceCount: int,
  videoRedacted: bool,
  injectedCount: int,
  rejectedCount: int,
  lastCommandStatus: CommandStatus,
  lastKillTeardownMs: int,
  killCount: int
}

pure val assistedCountdownSec: int = 10
pure val maxKillTeardownMs: int = 150
pure val initial: RemoteSession = {
  carePlan: Collaborative,
  phase: RemoteIdle,
  requestedMode: ViewOnly,
  grantedMode: ViewOnly,
  requester: RemotePrimaryCaregiver,
  countdownRemainingSec: 0,
  viewportEpoch: 1,
  protectedSurfaceCount: 0,
  videoRedacted: false,
  injectedCount: 0,
  rejectedCount: 0,
  lastCommandStatus: AcceptedCommand,
  lastKillTeardownMs: 0,
  killCount: 0
}

pure def canConfigureCarePlan(s: RemoteSession, plan: RemoteCarePlan, by: RemoteActor): bool =
  by == RemoteSenior and (s.phase == RemoteIdle or s.phase == RemoteEnded) and plan != s.carePlan

pure def configureCarePlan(s: RemoteSession, plan: RemoteCarePlan, by: RemoteActor): RemoteSession = {
  ...s,
  carePlan: plan
}

pure def canRequestSession(s: RemoteSession, mode: RemoteControlMode, by: RemoteActor): bool =
  (s.phase == RemoteIdle or s.phase == RemoteEnded) and
    (by == RemotePrimaryCaregiver or
      (by == RemoteCaregiverEditor and mode != ActiveTakeover) or
      (by == RemoteConcierge and mode != ActiveTakeover))

pure def requestSession(s: RemoteSession, mode: RemoteControlMode, by: RemoteActor): RemoteSession =
  if (s.carePlan == ManagedMemorySupport and by == RemotePrimaryCaregiver) {
    ...s,
    phase: Countdown10s,
    requestedMode: mode,
    grantedMode: ViewOnly,
    requester: by,
    countdownRemainingSec: assistedCountdownSec,
    videoRedacted: false
  } else {
    ...s,
    phase: AwaitingSeniorApproval,
    requestedMode: mode,
    grantedMode: ViewOnly,
    requester: by,
    countdownRemainingSec: 0,
    videoRedacted: false
  }

pure def canSeniorApproveSession(s: RemoteSession, approvedMode: RemoteControlMode, by: RemoteActor): bool =
  by == RemoteSenior and s.phase == AwaitingSeniorApproval and
    (approvedMode != ActiveTakeover or (s.requestedMode == ActiveTakeover and s.requester == RemotePrimaryCaregiver))

pure def seniorApproveSession(s: RemoteSession, approvedMode: RemoteControlMode, by: RemoteActor): RemoteSession = {
  ...s,
  phase: RemoteActive,
  grantedMode: approvedMode,
  countdownRemainingSec: 0,
  viewportEpoch: s.viewportEpoch + 1,
  videoRedacted: s.protectedSurfaceCount > 0
}

pure def canTickCountdown(s: RemoteSession, elapsedSec: int, by: RemoteActor): bool =
  by == RemoteTabletHost and s.phase == Countdown10s and elapsedSec > 0

pure def tickCountdown(s: RemoteSession, elapsedSec: int, by: RemoteActor): RemoteSession = {
  val remaining = if (elapsedSec >= s.countdownRemainingSec) 0 else s.countdownRemainingSec - elapsedSec
  if (remaining == 0) {
    ...s,
    phase: RemoteActive,
    grantedMode: s.requestedMode,
    countdownRemainingSec: 0,
    viewportEpoch: s.viewportEpoch + 1,
    videoRedacted: s.protectedSurfaceCount > 0
  } else {
    ...s,
    countdownRemainingSec: remaining
  }
}

pure def alwaysCountersAndCountdownValid(s: RemoteSession): bool =
  s.viewportEpoch >= 1 and s.protectedSurfaceCount >= 0 and s.injectedCount >= 0 and
    s.rejectedCount >= 0 and s.killCount >= 0 and s.countdownRemainingSec >= 0 and
    s.countdownRemainingSec <= assistedCountdownSec and
    (s.phase == Countdown10s implies
      s.countdownRemainingSec > 0 and s.carePlan == ManagedMemorySupport and s.requester == RemotePrimaryCaregiver) and
    (s.phase != Countdown10s implies s.countdownRemainingSec == 0)

pure def alwaysActiveTakeoverRequiresExplicitAuthority(s: RemoteSession): bool =
  (s.requestedMode == ActiveTakeover implies s.requester == RemotePrimaryCaregiver) and
    (s.grantedMode == ActiveTakeover implies s.phase == RemoteActive and s.requester == RemotePrimaryCaregiver) and
    (s.requester == RemoteConcierge implies s.requestedMode != ActiveTakeover and s.grantedMode != ActiveTakeover)

pure def sometimesManagedMemoryCountdownActivates(s: RemoteSession): bool =
  s.carePlan == ManagedMemorySupport and s.phase == RemoteActive
```

## Story: Enforce hardware FLAG_SECURE redaction, stale-tap rejection, and safe-zone exclusion

> As an older adult, when a password, private sign-in, OTP, or payment view opens
> during a remote help session, I want the video feed redacted immediately, remote
> taps blocked, stale clicks dropped after screen shifts, and my Stop Sharing pill
> impossible to tap remotely.

### Protected surfaces redact video and reject remote commands alongside stale epochs and safe-zone hits

Entering any `FLAG_SECURE` or accessibility-sensitive surface increments `protectedSurfaceCount`, advances `viewportEpoch`, and forces `videoRedacted` to true while `RemoteActive`; leaving the last protected surface restores unredacted video and advances `viewportEpoch`. Every remote command passes through `evaluateRemoteCommand`, which rejects commands targeting the non-injectable Stop Sharing safe-zone pill, injection attempts outside `ActiveTakeover`, any command while `protectedSurfaceCount > 0`, and any command whose `targetViewportEpoch` does not match `viewportEpoch`.

```quint
pure def evaluateRemoteCommand(s: RemoteSession, cmd: RemoteCommand, by: RemoteActor): CommandStatus =
  if (s.phase != RemoteActive) RejectedNotActive
  else if (by != s.requester) RejectedUnauthorized
  else if (cmd.hitsStopSafeZone) RejectedSafeZonePill
  else if (cmd.requestsInputInjection and s.grantedMode != ActiveTakeover) RejectedNotTakeover
  else if (s.protectedSurfaceCount > 0) RejectedProtectedSurface
  else if (cmd.targetViewportEpoch != s.viewportEpoch) RejectedStaleViewport
  else AcceptedCommand

pure def canEnterProtectedSurface(s: RemoteSession, by: RemoteActor): bool =
  by == RemoteTabletHost

pure def enterProtectedSurface(s: RemoteSession, by: RemoteActor): RemoteSession = {
  ...s,
  protectedSurfaceCount: s.protectedSurfaceCount + 1,
  viewportEpoch: s.viewportEpoch + 1,
  videoRedacted: s.phase == RemoteActive
}

pure def canLeaveProtectedSurface(s: RemoteSession, by: RemoteActor): bool =
  by == RemoteTabletHost and s.protectedSurfaceCount > 0

pure def leaveProtectedSurface(s: RemoteSession, by: RemoteActor): RemoteSession = {
  val remainingProtected = s.protectedSurfaceCount - 1
  {
    ...s,
    protectedSurfaceCount: remainingProtected,
    viewportEpoch: s.viewportEpoch + 1,
    videoRedacted: s.phase == RemoteActive and remainingProtected > 0
  }
}

pure def canAdvanceViewport(s: RemoteSession, by: RemoteActor): bool =
  by == RemoteTabletHost and s.phase == RemoteActive

pure def advanceViewport(s: RemoteSession, by: RemoteActor): RemoteSession = {
  ...s,
  viewportEpoch: s.viewportEpoch + 1
}

pure def canDispatchRemoteCommand(s: RemoteSession, by: RemoteActor): bool =
  s.phase == RemoteActive and by == s.requester

pure def dispatchRemoteCommand(s: RemoteSession, cmd: RemoteCommand, by: RemoteActor): RemoteSession = {
  val verdict = evaluateRemoteCommand(s, cmd, by)
  {
    ...s,
    injectedCount: if (verdict == AcceptedCommand) s.injectedCount + 1 else s.injectedCount,
    rejectedCount: if (verdict == AcceptedCommand) s.rejectedCount else s.rejectedCount + 1,
    lastCommandStatus: verdict
  }
}

pure def alwaysProtectedSurfaceRedactsVideo(s: RemoteSession): bool =
  (s.phase == RemoteActive and s.protectedSurfaceCount > 0) iff s.videoRedacted

pure def stepProtectedSurfaceBlocksInputInjection(before: RemoteSession, via: str, after: RemoteSession): bool =
  after.viewportEpoch >= before.viewportEpoch and
    ((via == "dispatchRemoteCommand" and before.protectedSurfaceCount > 0) implies
      after.injectedCount == before.injectedCount and after.lastCommandStatus != AcceptedCommand)

pure def lawStaleViewportEpochDropsCommand(s: RemoteSession, cmd: RemoteCommand, by: RemoteActor): bool =
  cmd.targetViewportEpoch != s.viewportEpoch implies evaluateRemoteCommand(s, cmd, by) != AcceptedCommand

pure def lawSafeZoneStopPillNeverInjectable(s: RemoteSession, cmd: RemoteCommand, by: RemoteActor): bool =
  cmd.hitsStopSafeZone implies evaluateRemoteCommand(s, cmd, by) != AcceptedCommand

pure def lawProtectedSurfaceBlocksAllCommands(s: RemoteSession, cmd: RemoteCommand, by: RemoteActor): bool =
  s.protectedSurfaceCount > 0 implies evaluateRemoteCommand(s, cmd, by) != AcceptedCommand

pure def sometimesActiveTakeoverDispatched(s: RemoteSession): bool =
  s.phase == RemoteActive and s.grantedMode == ActiveTakeover and s.injectedCount >= 1

pure def sometimesProtectedSurfaceRedactedAndBlocked(s: RemoteSession): bool =
  s.videoRedacted and s.lastCommandStatus == RejectedProtectedSurface
```

## Story: Guarantee unstoppable sub-150ms local senior kill switches

> As an older adult, I want to stop any pending, counting-down, or active remote
> session instantaneously via the Stop Sharing pill, a 1-second Volume Up+Down
> hold, or saying "Hey Grace, stop sharing" locally without waiting on the network.

### Any local senior kill switch terminates the session immediately in under 150ms

While a session is awaiting approval, counting down, or active, `RemoteSenior` can always fire `seniorLocalKillSwitch` with any `KillTrigger` (`StopSafeZonePill`, `HardwareVolumeChord1s`, `LocalVoiceStopCommand`) and local teardown latency strictly under `150` ms, ending the session immediately, dropping `grantedMode` back to `ViewOnly`, clearing countdowns, and turning off capture. The requesting caregiver may also disconnect cleanly at any time.

```quint
pure def canSeniorLocalKillSwitch(s: RemoteSession, teardownMs: int, by: RemoteActor): bool =
  by == RemoteSenior and
    (s.phase == AwaitingSeniorApproval or s.phase == Countdown10s or s.phase == RemoteActive) and
    teardownMs > 0 and teardownMs < maxKillTeardownMs

pure def seniorLocalKillSwitch(s: RemoteSession, trigger: KillTrigger, teardownMs: int, by: RemoteActor): RemoteSession = {
  ...s,
  phase: RemoteEnded,
  grantedMode: ViewOnly,
  countdownRemainingSec: 0,
  videoRedacted: false,
  lastKillTeardownMs: teardownMs,
  killCount: s.killCount + 1
}

pure def canCaregiverDisconnect(s: RemoteSession, by: RemoteActor): bool =
  by == s.requester and
    (s.phase == AwaitingSeniorApproval or s.phase == Countdown10s or s.phase == RemoteActive)

pure def caregiverDisconnect(s: RemoteSession, by: RemoteActor): RemoteSession = {
  ...s,
  phase: RemoteEnded,
  grantedMode: ViewOnly,
  countdownRemainingSec: 0,
  videoRedacted: false
}

pure def alwaysKillTeardownUnder150Ms(s: RemoteSession): bool =
  s.killCount == 0 or (s.lastKillTeardownMs > 0 and s.lastKillTeardownMs < maxKillTeardownMs)

pure def stepSeniorKillSwitchEndsSessionImmediately(before: RemoteSession, via: str, after: RemoteSession): bool =
  via == "seniorLocalKillSwitch" implies
    after.phase == RemoteEnded and after.grantedMode == ViewOnly and not(after.videoRedacted)

pure def lawSeniorCanAlwaysTerminateSession(s: RemoteSession): bool =
  (s.phase == AwaitingSeniorApproval or s.phase == Countdown10s or s.phase == RemoteActive) implies
    canSeniorLocalKillSwitch(s, 80, RemoteSenior)

pure def sometimesSeniorKilledSession(s: RemoteSession): bool =
  s.phase == RemoteEnded and s.killCount >= 1

pure val elapsedSecValues = Set(0, 5, 10)
pure val teardownMsValues = Set(0, 45, 95, 149, 200)
pure val cmdValues = Set(
  { targetViewportEpoch: 1, hitsStopSafeZone: false, requestsInputInjection: true },
  { targetViewportEpoch: 2, hitsStopSafeZone: false, requestsInputInjection: true },
  { targetViewportEpoch: 3, hitsStopSafeZone: false, requestsInputInjection: true },
  { targetViewportEpoch: 2, hitsStopSafeZone: true, requestsInputInjection: true },
  { targetViewportEpoch: 2, hitsStopSafeZone: false, requestsInputInjection: false }
)
pure val sValues = Set(
  initial,
  requestSession(initial, ActiveTakeover, RemotePrimaryCaregiver),
  seniorApproveSession(requestSession(initial, ActiveTakeover, RemotePrimaryCaregiver), ActiveTakeover, RemoteSenior)
)
pure val eval_witness_sometimesActiveTakeoverDispatched = (
  ("requestSession", ActiveTakeover, RemotePrimaryCaregiver),
  ("seniorApproveSession", ActiveTakeover, RemoteSenior),
  ("dispatchRemoteCommand", { targetViewportEpoch: 2, hitsStopSafeZone: false, requestsInputInjection: true }, RemotePrimaryCaregiver)
)
pure val eval_witness_sometimesManagedMemoryCountdownActivates = (
  ("configureCarePlan", ManagedMemorySupport, RemoteSenior),
  ("requestSession", CoPilotPointer, RemotePrimaryCaregiver),
  ("tickCountdown", 10, RemoteTabletHost)
)
pure val eval_witness_sometimesProtectedSurfaceRedactedAndBlocked = (
  ("requestSession", ActiveTakeover, RemotePrimaryCaregiver),
  ("seniorApproveSession", ActiveTakeover, RemoteSenior),
  ("enterProtectedSurface", RemoteTabletHost),
  ("dispatchRemoteCommand", { targetViewportEpoch: 3, hitsStopSafeZone: false, requestsInputInjection: true }, RemotePrimaryCaregiver)
)
pure val eval_witness_sometimesSeniorKilledSession = (
  ("requestSession", ViewOnly, RemotePrimaryCaregiver),
  ("seniorLocalKillSwitch", HardwareVolumeChord1s, 80, RemoteSenior)
)
pure val eval_witness_canCaregiverDisconnect = (
  ("requestSession", ViewOnly, RemotePrimaryCaregiver),
  ("caregiverDisconnect", RemotePrimaryCaregiver)
)
pure val eval_witness_canAdvanceViewport = (
  ("requestSession", ViewOnly, RemotePrimaryCaregiver),
  ("seniorApproveSession", ViewOnly, RemoteSenior),
  ("advanceViewport", RemoteTabletHost)
)
```
