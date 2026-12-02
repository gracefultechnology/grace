# Companion screen help gates, calls and emergency response

The call and the screen help inside it are the shared [video call model](../shared/calling.md): who is in the call, whether the senior is sharing, who sees and who controls her screen, protected screens and her Stop all live there, and the Companion is one phone in it. What this spec adds is the Companion's own gate before it sends anything: the caregiver picks View, Point or Take control only as far as both their role and the access the senior gave them in the [Care Circle](../shared/careCircle.md) allow, and Take control needs a Face ID or fingerprint check from the last 120 seconds. The phone never binds an Android `AccessibilityService`. This spec also still holds the Companion's trusted-call and emergency response state, which the emergency work owns.

## Story: Help on her screen from my phone only as far as I am allowed

> As a caregiver in a call with screen sharing on, I want to view, point or take
> control of her screen only as far as my role and the access she gave me allow,
> and to prove it is me with Face ID before I take control.

### Taking control needs a fresh biometric check, and every help mode stays within both role and access

The Companion mirrors two things it does not decide: the access the senior gave the signed-in caregiver, from the Care Circle, and the sharing phase of the call (asked, the Managed 10-second countdown, or sharing). While sharing, the caregiver chooses View, Point or Take control. View and Point need See screen access, Take control needs Help on screen. On top of that the role caps the mode: a primary caregiver may use all three, a caregiver editor View and Point, a family member View only. Take control is offered only when a biometric check passed within the last 120 seconds (`clockSec - biometricVerifiedAt <= 120`). When sharing ends, or the access drops below the mode, the mode goes back to none. The phone never binds an `AccessibilityService`.

```quint
import careCircle as CC from "../shared/careCircle"

type HelpActor = PrimaryCaregiver | CaregiverEditor | FamilyMember | SeniorTablet | CompanionHost
type RemoteMode = NoRemoteMode | ViewOnly | CoPilotPointer | ActiveTakeover
type RemotePhase = IdleHelp | RequestedScreen | CountdownManaged | LiveScreenSession
type CallState = CallIdle | CallRinging | CallActive
type EmergencyState = SosIdle | SosTriggered | SosBreakGlassViewing

type CompanionRemoteHelp = {
  clockSec: int,
  biometricVerifiedAt: int,
  remotePhase: RemotePhase,
  managedCountdownSec: int,
  myRole: HelpActor,
  myAccess: CC::Access,
  helpMode: RemoteMode,
  controlStartedFresh: bool,
  callState: CallState,
  emergencyState: EmergencyState,
  emergencyBreakGlassRemainingMin: int,
  companionAccessibilityServiceBound: bool
}

pure val initial: CompanionRemoteHelp = {
  clockSec: 0,
  biometricVerifiedAt: -1,
  remotePhase: IdleHelp,
  managedCountdownSec: 0,
  myRole: PrimaryCaregiver,
  myAccess: CC::CallOnly,
  helpMode: NoRemoteMode,
  controlStartedFresh: false,
  callState: CallIdle,
  emergencyState: SosIdle,
  emergencyBreakGlassRemainingMin: 0,
  companionAccessibilityServiceBound: false
}

pure def biometricFresh(h: CompanionRemoteHelp): bool =
  h.biometricVerifiedAt >= 0 and h.clockSec >= h.biometricVerifiedAt and
  h.clockSec - h.biometricVerifiedAt <= 120

pure def isCaregiver(role: HelpActor): bool =
  role == PrimaryCaregiver or role == CaregiverEditor or role == FamilyMember

pure def roleMayUseMode(role: HelpActor, mode: RemoteMode): bool =
  (role == PrimaryCaregiver and mode != NoRemoteMode) or
  (role == CaregiverEditor and (mode == ViewOnly or mode == CoPilotPointer)) or
  (role == FamilyMember and mode == ViewOnly)

pure def accessAllowsMode(level: CC::Access, mode: RemoteMode): bool =
  match mode {
    | NoRemoteMode => true
    | ViewOnly => CC::accessRank(level) >= 1
    | CoPilotPointer => CC::accessRank(level) >= 1
    | ActiveTakeover => CC::accessRank(level) >= 2
  }

pure def modeAllowed(role: HelpActor, level: CC::Access, mode: RemoteMode): bool =
  roleMayUseMode(role, mode) and accessAllowsMode(level, mode)

pure def canAdvanceClock(h: CompanionRemoteHelp, deltaSec: int, by: HelpActor): bool =
  by == CompanionHost and deltaSec > 0

pure def advanceClock(h: CompanionRemoteHelp, deltaSec: int, by: HelpActor): CompanionRemoteHelp =
  { ...h, clockSec: h.clockSec + deltaSec }

pure def canCompleteBiometricStepUp(h: CompanionRemoteHelp, by: HelpActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor or by == FamilyMember

pure def completeBiometricStepUp(h: CompanionRemoteHelp, by: HelpActor): CompanionRemoteHelp =
  { ...h, biometricVerifiedAt: h.clockSec }

pure def canSyncMyAccess(h: CompanionRemoteHelp, role: HelpActor, level: CC::Access, by: HelpActor): bool =
  by == CompanionHost and isCaregiver(role) and (role != h.myRole or level != h.myAccess)

pure def syncMyAccess(h: CompanionRemoteHelp, role: HelpActor, level: CC::Access, by: HelpActor): CompanionRemoteHelp = {
  val keeps = h.helpMode == NoRemoteMode or modeAllowed(role, level, h.helpMode)
  { ...h,
    myRole: role,
    myAccess: level,
    helpMode: if (keeps) h.helpMode else NoRemoteMode,
    controlStartedFresh: if (keeps) h.controlStartedFresh else false }
}

pure def canObserveShare(h: CompanionRemoteHelp, phase: RemotePhase, by: HelpActor): bool =
  by == CompanionHost and phase != h.remotePhase

pure def observeShare(h: CompanionRemoteHelp, phase: RemotePhase, by: HelpActor): CompanionRemoteHelp = {
  val live = phase == LiveScreenSession
  { ...h,
    remotePhase: phase,
    managedCountdownSec: if (phase == CountdownManaged) 10 else 0,
    helpMode: if (live) h.helpMode else NoRemoteMode,
    controlStartedFresh: if (live) h.controlStartedFresh else false }
}

pure def canChooseHelpMode(h: CompanionRemoteHelp, mode: RemoteMode, by: HelpActor): bool =
  by == h.myRole and isCaregiver(by) and h.remotePhase == LiveScreenSession and mode != h.helpMode and
  (mode == NoRemoteMode or modeAllowed(h.myRole, h.myAccess, mode)) and
  (mode == ActiveTakeover implies biometricFresh(h))

pure def chooseHelpMode(h: CompanionRemoteHelp, mode: RemoteMode, by: HelpActor): CompanionRemoteHelp =
  { ...h, helpMode: mode, controlStartedFresh: mode == ActiveTakeover }

pure def alwaysRemoteControlRequiresFreshBiometricStepUp(h: CompanionRemoteHelp): bool =
  (h.helpMode == ActiveTakeover) iff h.controlStartedFresh

pure def alwaysCompanionUsesZeroAccessibilityService(h: CompanionRemoteHelp): bool =
  not(h.companionAccessibilityServiceBound)

pure def alwaysRemoteModesRespectRole(h: CompanionRemoteHelp): bool =
  isCaregiver(h.myRole) and
  (h.helpMode != NoRemoteMode implies
    (h.remotePhase == LiveScreenSession and modeAllowed(h.myRole, h.myAccess, h.helpMode)))

pure def stepLaunchAndUpgradeRequireFreshBiometric(before: CompanionRemoteHelp, via: str, after: CompanionRemoteHelp): bool =
  (after.helpMode == ActiveTakeover and before.helpMode != ActiveTakeover) implies
    (via == "chooseHelpMode" and biometricFresh(before))

pure def lawStaleBiometricCannotStartRemoteHelp(h: CompanionRemoteHelp, by: HelpActor): bool =
  not(biometricFresh(h)) implies not(canChooseHelpMode(h, ActiveTakeover, by))

pure def lawFamilyMemberOnlyViews(h: CompanionRemoteHelp, mode: RemoteMode): bool =
  (h.myRole == FamilyMember and mode != ViewOnly and mode != NoRemoteMode) implies
    not(canChooseHelpMode(h, mode, FamilyMember))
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

### Taking control after Face ID, a family member viewing, the Managed countdown, calls and SOS break-glass are reachable

```quint
pure val deltaSecValues = Set(0, 10, 121)
pure val verifiedHelp: CompanionRemoteHelp = completeBiometricStepUp(initial, PrimaryCaregiver)
pure val sharingWithHelp: CompanionRemoteHelp =
  observeShare(syncMyAccess(verifiedHelp, PrimaryCaregiver, CC::HelpOnScreen, CompanionHost), LiveScreenSession, CompanionHost)
pure val hValues = Set(initial, verifiedHelp, advanceClock(verifiedHelp, 121, CompanionHost),
  sharingWithHelp, advanceClock(sharingWithHelp, 121, CompanionHost),
  syncMyAccess(sharingWithHelp, FamilyMember, CC::HelpOnScreen, CompanionHost))

pure def sometimesHelperTookControlAfterFaceId(h: CompanionRemoteHelp): bool =
  h.remotePhase == LiveScreenSession and h.helpMode == ActiveTakeover and h.controlStartedFresh

pure def sometimesFamilyMemberViewing(h: CompanionRemoteHelp): bool =
  h.myRole == FamilyMember and h.helpMode == ViewOnly

pure def sometimesManagedCountdownStarted(h: CompanionRemoteHelp): bool =
  h.remotePhase == CountdownManaged and h.managedCountdownSec == 10

pure def sometimesFamilyCallActive(h: CompanionRemoteHelp): bool =
  h.callState == CallActive

pure def sometimesEmergencyBreakGlassOpen(h: CompanionRemoteHelp): bool =
  h.emergencyState == SosBreakGlassViewing

pure val eval_witness_sometimesHelperTookControlAfterFaceId = (
  ("syncMyAccess", PrimaryCaregiver, CC::HelpOnScreen, CompanionHost),
  ("observeShare", LiveScreenSession, CompanionHost),
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("chooseHelpMode", ActiveTakeover, PrimaryCaregiver))

pure val eval_witness_sometimesFamilyMemberViewing = (
  ("syncMyAccess", FamilyMember, CC::SeeScreen, CompanionHost),
  ("observeShare", LiveScreenSession, CompanionHost),
  ("chooseHelpMode", ViewOnly, FamilyMember))

pure val eval_witness_sometimesManagedCountdownStarted = ("observeShare", CountdownManaged, CompanionHost)

pure val eval_witness_sometimesEmergencyBreakGlassOpen = (
  ("completeBiometricStepUp", PrimaryCaregiver),
  ("triggerEmergencyResponse", SeniorTablet),
  ("openEmergencyMedicalProfile", PrimaryCaregiver))

pure val eval_witness_canEndFamilyCall = (
  ("startFamilyCall", FamilyMember),
  ("answerFamilyCall", SeniorTablet),
  ("endFamilyCall", SeniorTablet))

pure val eval_witness_canResolveEmergencyResponse = (
  ("triggerEmergencyResponse", SeniorTablet),
  ("resolveEmergencyResponse", PrimaryCaregiver))
```
