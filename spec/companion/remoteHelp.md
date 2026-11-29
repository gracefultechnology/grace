# Companion Help and Screen remote assistance

The Help & Screen tab of the Caregiver Companion App (`apps/companion`) launches live remote screen sharing and control sessions (`ViewOnly`, `CoPilotPointer`, or `ActiveTakeover`) rendered natively by `GraceRtc`, displays a sanitized live task-state sideband showing ongoing senior tasks and where the senior is stuck, places trusted-circle voice and video calls via `GraceVoip`, and coordinates emergency SOS response with a 15-minute read-only Emergency Medical Break-Glass view. Every remote session launch or privilege upgrade requires a fresh biometric step-up (`<= 120` seconds), the senior tablet can terminate any session unconditionally, and the caregiver companion app uses zero Android `AccessibilityService` permissions.

## Story: Launch biometric-gated remote screen sharing with live task-state sideband

> As a caregiver on the Help & Screen tab, I want to verify with biometrics before viewing or helping on the senior's screen, see what task the senior is stuck on through a privacy-safe sideband, and let the senior end the session at any moment.

### Launching or upgrading remote screen help requires a fresh biometric step-up and authorized role

`PrimaryCaregiver` may request `ViewOnly`, `CoPilotPointer`, or `ActiveTakeover`; `CaregiverEditor` may request `ViewOnly` or `CoPilotPointer`; `FamilyMember` may request `ViewOnly` only. Every session launch or mode upgrade requires a biometric step-up completed within the last `120` seconds (`clockSec - biometricVerifiedAt <= 120`). Pre-authorized `ManagedMemorySupport` sessions enter a mandatory `10`-second countdown (`CountdownManaged`) before frames stream; standard sessions wait in `RequestedScreen` for explicit senior tap approval. Throughout every state, `companionAccessibilityServiceBound` stays `false` because the companion app is strictly a viewer and WebRTC DataChannel sender.

```quint
type HelpActor = PrimaryCaregiver | CaregiverEditor | FamilyMember | SeniorTablet | CompanionHost
type RemoteMode = NoRemoteMode | ViewOnly | CoPilotPointer | ActiveTakeover
type RemotePhase = IdleHelp | RequestedScreen | CountdownManaged | LiveScreenSession
type CallState = CallIdle | CallRinging | CallActive
type EmergencyState = SosIdle | SosTriggered | SosBreakGlassViewing
type SidebandTask = SidebandIdle | SidebandViewingHome | SidebandStuckOnForm
  | SidebandStuckOnSignIn | SidebandProtectedRedacted

type CompanionRemoteHelp = {
  clockSec: int,
  biometricVerifiedAt: int,
  remotePhase: RemotePhase,
  requestedMode: RemoteMode,
  activeMode: RemoteMode,
  activeCaregiverRole: HelpActor,
  managedCountdownSec: int,
  sidebandTask: SidebandTask,
  sidebandProtectedRedacted: bool,
  callState: CallState,
  emergencyState: EmergencyState,
  emergencyBreakGlassRemainingMin: int,
  companionAccessibilityServiceBound: bool,
  sessionStartedWithFreshBiometric: bool
}

pure val initial: CompanionRemoteHelp = {
  clockSec: 0,
  biometricVerifiedAt: -1,
  remotePhase: IdleHelp,
  requestedMode: NoRemoteMode,
  activeMode: NoRemoteMode,
  activeCaregiverRole: PrimaryCaregiver,
  managedCountdownSec: 0,
  sidebandTask: SidebandIdle,
  sidebandProtectedRedacted: false,
  callState: CallIdle,
  emergencyState: SosIdle,
  emergencyBreakGlassRemainingMin: 0,
  companionAccessibilityServiceBound: false,
  sessionStartedWithFreshBiometric: false
}

pure def biometricFresh(h: CompanionRemoteHelp): bool =
  h.biometricVerifiedAt >= 0 and h.clockSec >= h.biometricVerifiedAt and
  h.clockSec - h.biometricVerifiedAt <= 120

pure def roleMayUseMode(role: HelpActor, mode: RemoteMode): bool =
  (role == PrimaryCaregiver and mode != NoRemoteMode) or
  (role == CaregiverEditor and (mode == ViewOnly or mode == CoPilotPointer)) or
  (role == FamilyMember and mode == ViewOnly)

pure def canAdvanceClock(h: CompanionRemoteHelp, deltaSec: int, by: HelpActor): bool =
  by == CompanionHost and deltaSec > 0

pure def advanceClock(h: CompanionRemoteHelp, deltaSec: int, by: HelpActor): CompanionRemoteHelp =
  { ...h, clockSec: h.clockSec + deltaSec }

pure def canCompleteBiometricStepUp(h: CompanionRemoteHelp, by: HelpActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor or by == FamilyMember

pure def completeBiometricStepUp(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, biometricVerifiedAt: h.clockSec }

pure def canRequestScreenSession(h: CompanionRemoteHelp, mode: RemoteMode, preAuthorizedManaged: bool, by: HelpActor): bool =
  h.remotePhase == IdleHelp and mode != NoRemoteMode and roleMayUseMode(by, mode) and biometricFresh(h)

pure def requestScreenSession(h: CompanionRemoteHelp, mode: RemoteMode, preAuthorizedManaged: bool, by: HelpActor): CompanionRemoteHelp =
  { ...h,
    remotePhase: if (preAuthorizedManaged) CountdownManaged else RequestedScreen,
    requestedMode: mode,
    activeMode: NoRemoteMode,
    activeCaregiverRole: by,
    managedCountdownSec: if (preAuthorizedManaged) 10 else 0,
    sessionStartedWithFreshBiometric: true }

pure def canAcceptScreenSession(h: CompanionRemoteHelp, by: HelpActor): bool =
  by == SeniorTablet and (h.remotePhase == RequestedScreen or h.remotePhase == CountdownManaged)

pure def acceptScreenSession(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h,
    remotePhase: LiveScreenSession,
    activeMode: h.requestedMode,
    managedCountdownSec: 0,
    sidebandTask: SidebandViewingHome,
    sidebandProtectedRedacted: false }

pure def canUpgradeRemoteMode(h: CompanionRemoteHelp, mode: RemoteMode, by: HelpActor): bool =
  h.remotePhase == LiveScreenSession and by == h.activeCaregiverRole and
  mode != NoRemoteMode and mode != h.activeMode and roleMayUseMode(by, mode) and biometricFresh(h)

pure def upgradeRemoteMode(h: CompanionRemoteHelp, mode: RemoteMode, by: HelpActor): CompanionRemoteHelp =
  { ...h, requestedMode: mode, activeMode: mode }

pure def canReceiveSidebandUpdate(h: CompanionRemoteHelp, taskStatus: SidebandTask, by: HelpActor): bool =
  by == SeniorTablet and h.remotePhase == LiveScreenSession and taskStatus != SidebandIdle

pure def receiveSidebandUpdate(h: CompanionRemoteHelp, taskStatus: SidebandTask, by: HelpActor): CompanionRemoteHelp =
  { ...h,
    sidebandTask: taskStatus,
    sidebandProtectedRedacted: taskStatus == SidebandProtectedRedacted }

pure def canStopScreenSession(h: CompanionRemoteHelp, by: HelpActor): bool =
  (by == SeniorTablet or by == PrimaryCaregiver or by == CaregiverEditor or by == FamilyMember) and
  h.remotePhase != IdleHelp

pure def stopScreenSession(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h,
    remotePhase: IdleHelp,
    requestedMode: NoRemoteMode,
    activeMode: NoRemoteMode,
    managedCountdownSec: 0,
    sidebandTask: SidebandIdle,
    sidebandProtectedRedacted: false,
    sessionStartedWithFreshBiometric: false }

pure def alwaysRemoteControlRequiresFreshBiometricStepUp(h: CompanionRemoteHelp): bool =
  (h.remotePhase != IdleHelp implies h.sessionStartedWithFreshBiometric) and
  (h.activeMode != NoRemoteMode implies (h.remotePhase == LiveScreenSession and h.sessionStartedWithFreshBiometric))

pure def alwaysCompanionUsesZeroAccessibilityService(h: CompanionRemoteHelp): bool =
  not(h.companionAccessibilityServiceBound)

pure def alwaysRemoteModesRespectRole(h: CompanionRemoteHelp): bool =
  (h.remotePhase != IdleHelp implies (h.requestedMode != NoRemoteMode and roleMayUseMode(h.activeCaregiverRole, h.requestedMode))) and
  (h.activeMode != NoRemoteMode implies (h.remotePhase == LiveScreenSession and roleMayUseMode(h.activeCaregiverRole, h.activeMode)))

pure def alwaysSidebandOnlyWhileLive(h: CompanionRemoteHelp): bool =
  (h.remotePhase != LiveScreenSession implies (h.sidebandTask == SidebandIdle and not(h.sidebandProtectedRedacted))) and
  (h.sidebandProtectedRedacted iff h.sidebandTask == SidebandProtectedRedacted)

pure def stepLaunchAndUpgradeRequireFreshBiometric(before: CompanionRemoteHelp, via: str, after: CompanionRemoteHelp): bool =
  (via == "requestScreenSession" or via == "upgradeRemoteMode") implies biometricFresh(before)

pure def lawStaleBiometricCannotStartRemoteHelp(h: CompanionRemoteHelp, mode: RemoteMode, preAuthorizedManaged: bool, by: HelpActor): bool =
  not(biometricFresh(h)) implies not(canRequestScreenSession(h, mode, preAuthorizedManaged, by))

pure def lawSeniorCanAlwaysStopActiveRemoteHelp(h: CompanionRemoteHelp): bool =
  h.remotePhase != IdleHelp implies canStopScreenSession(h, SeniorTablet)
```

## Story: Place trusted family calls and coordinate emergency response

> As a caregiver on the Help & Screen tab, I want to start a trusted-circle voice or video call without a public phone number and respond to an active SOS with a bounded 15-minute read-only emergency medical profile.

### Trusted calls connect circle members and emergency break-glass stays bounded to 15 minutes during SOS

Circle members initiate and end LiveKit WebRTC calls with the senior tablet directly. Emergency response enters `SosTriggered` on an active SOS; only a biometric-verified `PrimaryCaregiver` may open the 15-minute read-only `SosBreakGlassViewing` medical profile (which never unlocks the Shared Password Vault or Bill Pay). Resolving the emergency immediately closes the break-glass window and zeroes remaining minutes.

```quint
pure def canStartFamilyCall(h: CompanionRemoteHelp, by: HelpActor): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor or by == FamilyMember) and h.callState == CallIdle

pure def startFamilyCall(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, callState: CallRinging }

pure def canAnswerFamilyCall(h: CompanionRemoteHelp, by: HelpActor): bool =
  by == SeniorTablet and h.callState == CallRinging

pure def answerFamilyCall(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, callState: CallActive }

pure def canEndFamilyCall(h: CompanionRemoteHelp, by: HelpActor): bool =
  (by == SeniorTablet or by == PrimaryCaregiver or by == CaregiverEditor or by == FamilyMember) and
  h.callState != CallIdle

pure def endFamilyCall(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, callState: CallIdle }

pure def canTriggerEmergencyResponse(h: CompanionRemoteHelp, by: HelpActor): bool =
  (by == SeniorTablet or by == PrimaryCaregiver) and h.emergencyState == SosIdle

pure def triggerEmergencyResponse(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, emergencyState: SosTriggered, emergencyBreakGlassRemainingMin: 0 }

pure def canOpenEmergencyMedicalProfile(h: CompanionRemoteHelp, by: HelpActor): bool =
  by == PrimaryCaregiver and h.emergencyState == SosTriggered and biometricFresh(h)

pure def openEmergencyMedicalProfile(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, emergencyState: SosBreakGlassViewing, emergencyBreakGlassRemainingMin: 15 }

pure def canResolveEmergencyResponse(h: CompanionRemoteHelp, by: HelpActor): bool =
  (by == PrimaryCaregiver or by == SeniorTablet) and h.emergencyState != SosIdle

pure def resolveEmergencyResponse(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, emergencyState: SosIdle, emergencyBreakGlassRemainingMin: 0 }

pure def alwaysEmergencyBreakGlassBoundedAndScoped(h: CompanionRemoteHelp): bool =
  (h.emergencyState == SosBreakGlassViewing implies (h.emergencyBreakGlassRemainingMin > 0 and h.emergencyBreakGlassRemainingMin <= 15)) and
  (h.emergencyState != SosBreakGlassViewing implies h.emergencyBreakGlassRemainingMin == 0)

pure def alwaysClockAndCountdownValid(h: CompanionRemoteHelp): bool =
  h.clockSec >= 0 and h.biometricVerifiedAt >= -1 and h.biometricVerifiedAt <= h.clockSec and
  (h.remotePhase == CountdownManaged implies h.managedCountdownSec == 10) and
  (h.remotePhase != CountdownManaged implies h.managedCountdownSec == 0)
```

### Remote takeover, redaction sideband, managed countdown, calls and SOS break-glass are reachable

```quint
pure val deltaSecValues = Set(0, 10, 121)
pure val verifiedHelp: CompanionRemoteHelp = completeBiometricStepUp(initial, PrimaryCaregiver)
pure val hValues = Set(initial, verifiedHelp, advanceClock(verifiedHelp, 121, CompanionHost),
  requestScreenSession(verifiedHelp, ViewOnly, false, PrimaryCaregiver))

pure def sometimesLiveTakeoverWithStuckSideband(h: CompanionRemoteHelp): bool =
  h.remotePhase == LiveScreenSession and h.activeMode == ActiveTakeover and h.sidebandTask == SidebandStuckOnForm

pure def sometimesProtectedSurfaceRedactedInSideband(h: CompanionRemoteHelp): bool =
  h.remotePhase == LiveScreenSession and h.sidebandProtectedRedacted

pure def sometimesManagedCountdownStarted(h: CompanionRemoteHelp): bool =
  h.remotePhase == CountdownManaged and h.managedCountdownSec == 10

pure def sometimesFamilyCallActive(h: CompanionRemoteHelp): bool =
  h.callState == CallActive

pure def sometimesEmergencyBreakGlassOpen(h: CompanionRemoteHelp): bool =
  h.emergencyState == SosBreakGlassViewing

pure val eval_witness_sometimesLiveTakeoverWithStuckSideband = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("requestScreenSession", ActiveTakeover, false, PrimaryCaregiver),
  ("acceptScreenSession", SeniorTablet),
  ("receiveSidebandUpdate", SidebandStuckOnForm, SeniorTablet))

pure val eval_witness_sometimesProtectedSurfaceRedactedInSideband = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("requestScreenSession", CoPilotPointer, false, PrimaryCaregiver),
  ("acceptScreenSession", SeniorTablet),
  ("receiveSidebandUpdate", SidebandProtectedRedacted, SeniorTablet))

pure val eval_witness_sometimesManagedCountdownStarted = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("requestScreenSession", ViewOnly, true, PrimaryCaregiver))

pure val eval_witness_sometimesEmergencyBreakGlassOpen = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("triggerEmergencyResponse", SeniorTablet),
  ("openEmergencyMedicalProfile", PrimaryCaregiver))

pure val eval_witness_canUpgradeRemoteMode = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("requestScreenSession", ViewOnly, false, PrimaryCaregiver),
  ("acceptScreenSession", SeniorTablet),
  ("upgradeRemoteMode", CoPilotPointer, PrimaryCaregiver))

pure val eval_witness_canEndFamilyCall = (
  ("startFamilyCall", FamilyMember),
  ("answerFamilyCall", SeniorTablet),
  ("endFamilyCall", SeniorTablet))

pure val eval_witness_canResolveEmergencyResponse = (
  ("triggerEmergencyResponse", SeniorTablet),
  ("resolveEmergencyResponse", PrimaryCaregiver))
```
