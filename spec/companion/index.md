# Grace Caregiver Companion App

The Caregiver Companion App (`apps/companion`) is the phone app of the people in Margaret's Care Circle, on iOS and Android, built on Capacitor 8, React 19, Tailwind CSS v4, `@repo/ui`, VibeLang on Effect 4 and the Quint-generated state machines under `gen/`. Susan, her daughter, is its main user. It has three tabs, **Home**, **Calendar** and **People**, one full-screen call that the tabs can shrink to a call bar, a **My page** behind the "You" tile, and a pairing flow shown once. Calls, the people in them and the screen help inside them are the shared [video call model](../shared/calling.md): sharing, who sees and who controls her screen, Face ID before taking control, protected screens and her Stop all live there, and the Companion is one phone in it. Video calling and remote screen control are gated behind two independent default-OFF household flags — `videoCallingEnabled` (default `false`) and `remoteControlEnabled` (default `false`, requiring `videoCallingEnabled`) — so while `videoCallingEnabled` is `false`, calling and screen-control surfaces are hidden and disabled, and while `remoteControlEnabled` is `false` (even when `videoCallingEnabled` is `true`), `Can see her screen`, `Can help on her screen (after Face ID)`, and all screen-mirror/remote-control controls remain hidden and disabled on the Companion. Who each person is, their photo and their independent screen viewing and screen control permissions are the shared [Care Circle](../shared/careCircle.md). The Companion shares generic reminders and appointments, documents and saved details about her with the household. Household passwords, which only an Admin (`PrimaryCaregiver`) could manage, the tablet's settings, sending photos and clips, and adding a calling photo are not offered in the Companion yet. The Companion adds what only the phone does: its pairing, its Home digest, its calendar view, its co-sign sheet, its pushes and what it sends to her tablet.

The Companion has no Grace entry: nobody talks to Grace from the phone, and Companion words name Grace only for what she observed or prepared. Media is native: the `GraceCall` plugin uses the LiveKit Swift and Android SDKs with CallKit and Telecom, and the browser build uses `livekit-client` behind the same service. `GraceVault` keeps the Keychain or Keystore behind biometrics and device attestation. The Companion never captures the phone's screen and never binds an Android `AccessibilityService`: it only views her shared screen and sends commands over the call's data channel. Every colour is a token role from `packages/design-system/tokens.json`, and her name, as this caregiver calls her, heads every screen.

- [Home: is she OK, what needs me, what is happening now, and today](./todayDigest.md)
- [Calendar shared with her, with reminders and Getting there](./sharedCalendar.md)
- [Co-sign sheet, Getting there rides and her services, over the concierge models](./servicesHub.md)
- [Her documents, the activity log and what she lets each person do](./vaultManager.md)
- [Push notifications and the missed-reminder watcher](./notifications.md)

## Story: Keep companion navigation, naming and semantic tokens consistent

> As Susan on iOS or Android, I want three tabs I can't get lost in, Margaret named
> the way I call her on every screen, and a Stop sharing control that looks
> like nothing else so I never misread it.

### The companion app exposes three primary tabs on distinct routes

The bottom bar always exposes exactly three destinations: Home, Calendar and People. Every tab resolves to its own distinct route slug so deep links from push notifications and handoffs land unambiguously on the intended destination.

```quint
import calling as CL from "../shared/calling"
import careCircle as CC from "../shared/careCircle"

type CompanionTab = HomeTab | CalendarTab | PeopleTab

pure def tabRoute(tab: CompanionTab): str =
  match tab {
    | HomeTab => "home"
    | CalendarTab => "calendar"
    | PeopleTab => "people"
  }

pure def lawEachTabHasDistinctRoute(leftTab: CompanionTab, rightTab: CompanionTab): bool =
  (tabRoute(leftTab) == tabRoute(rightTab)) iff (leftTab == rightTab)
```

### Every screen names her as this caregiver calls her, or by her first name, and never by a fixed word

During pairing, right after her yes, the caregiver answers "What do you call her?" with Mom, Margaret, Grandma or a word of their own. Every header, button ("Send to Mom", "Video call Mom") and push names her with that word. Until a word is chosen, she is named by her first name from the invite; the Companion never puts a fixed "Mum" or "Care recipient" in her place.

```quint
pure def resolvedSeniorLabel(callsHer: str, firstName: str): str =
  if (callsHer != "") callsHer else firstName

pure def lawFallbackNeverHardcodesMum(callsHer: str, firstName: str): bool =
  (callsHer != "" implies resolvedSeniorLabel(callsHer, firstName) == callsHer) and
  (callsHer == "" implies resolvedSeniorLabel(callsHer, firstName) == firstName)

pure val callsHerValues = Set("", "Mom", "Grandma")
pure val firstNameValues = Set("", "Margaret")
```

### Stop ink colours only the Stop sharing pill, and every control colours itself by a named token role

Each control takes its colour from a token role in `tokens.json`, never from a hex value: buttons from `primary`, what Grace prepared from `info`, live status from `signal`, a visit from `visit`, keylines from `espresso`. `stop-ink` is reserved for the Stop sharing pill and colours nothing else; `pnpm lint` checks it.

```quint
type CompanionControl = PrimaryButton | GracePrepared | LiveStatus | VisitCard | Keyline | StopSharingPill
type TokenRole = PrimaryRole | InfoRole | SignalRole | VisitRole | EspressoRole | StopInkRole

pure def tokenRoleName(role: TokenRole): str =
  match role {
    | PrimaryRole => "primary"
    | InfoRole => "info"
    | SignalRole => "signal"
    | VisitRole => "visit"
    | EspressoRole => "espresso"
    | StopInkRole => "stop-ink"
  }

pure def roleFor(control: CompanionControl): TokenRole =
  match control {
    | PrimaryButton => PrimaryRole
    | GracePrepared => InfoRole
    | LiveStatus => SignalRole
    | VisitCard => VisitRole
    | Keyline => EspressoRole
    | StopSharingPill => StopInkRole
  }

pure def lawInkReservedForStopOnly(control: CompanionControl): bool =
  (roleFor(control) == StopInkRole) iff (control == StopSharingPill)

pure def lawEachRoleHasDistinctToken(left: TokenRole, right: TokenRole): bool =
  (tokenRoleName(left) == tokenRoleName(right)) iff (left == right)
```

### The Companion never captures the phone's screen and never binds an accessibility service

The native projects declare only what calling, photos, push, biometrics and the vault need. Screen capture (Android `MediaProjection`, an iOS ReplayKit extension), an `AccessibilityService` and drawing over other apps are never declared, so the phone can only view her shared screen, never share its own. `pnpm cli companion native doctor` checks the merged manifests against this table.

```quint
type NativeCapability = CameraCapture | Microphone | PushAlerts | VoipCalls | Biometrics | SecureKeystore
  | ScreenCapture | AccessibilityService | DrawOverApps

pure def declaredByCompanion(capability: NativeCapability): bool =
  match capability {
    | CameraCapture => true
    | Microphone => true
    | PushAlerts => true
    | VoipCalls => true
    | Biometrics => true
    | SecureKeystore => true
    | ScreenCapture => false
    | AccessibilityService => false
    | DrawOverApps => false
  }

pure def lawCompanionNeverCaptures(capability: NativeCapability): bool =
  (capability == ScreenCapture or capability == AccessibilityService or capability == DrawOverApps) implies
    not(declaredByCompanion(capability))
```

### Enclave session tokens stay secret behind the Companion's egress sink

The Companion holds its Zone-1 enclave session token as a `SecretEnclaveSessionToken` and any one-time email sign-in code as a `SecretCompanionSignInCode`. Only its egress modules (`enclave.egress.vibe` and `identity.egress.vibe`) may pass them into an `Authorization` header, platform secure storage, or the identity provider's verification endpoint.

```quint
type SecretEnclaveSessionToken = str

pure def declassifyToEnclaveBearerHeader(token: SecretEnclaveSessionToken): str = token

pure def declassifyEnclaveSessionTokenPresent(token: SecretEnclaveSessionToken): bool = token != ""

pure def declassifyToSecureSessionStorage(token: SecretEnclaveSessionToken): str = token

type SecretCompanionSignInCode = str

pure def declassifyCompanionSignInCodeEntered(code: SecretCompanionSignInCode): bool = code != ""

pure def declassifyToCompanionAuthVerify(code: SecretCompanionSignInCode): str = code
```

### Calling, photo and notification permission bridge calls are declared as checked NativeCall instances

The Companion's `GraceCall`, `Camera`, and `GraceAlerts` permission entry points are declared once as `NativeCall` instances so every plugin method's platforms, permissions, and admitted pairing step are checked at generation time.

```quint
import nativeBridge as NB from "../kinds/nativeBridge"

pure val graceCallStart: NB::NativeCall = {
  plugin: "GraceCall",
  method: "startTrustedCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Camera, NB::Network),
  machine: reflected
}

pure val graceCallEnd: NB::NativeCall = {
  plugin: "GraceCall",
  method: "endCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceCallSetMic: NB::NativeCall = {
  plugin: "GraceCall",
  method: "setMic",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceCallSetCamera: NB::NativeCall = {
  plugin: "GraceCall",
  method: "setCamera",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Camera),
  machine: reflected
}

pure val graceCallCapabilities: NB::NativeCall = {
  plugin: "GraceCall",
  method: "getCapabilities",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::None),
  machine: reflected
}

pure val graceCallOpenViewer: NB::NativeCall = {
  plugin: "GraceCall",
  method: "openViewerSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceCallStopViewer: NB::NativeCall = {
  plugin: "GraceCall",
  method: "stopViewerSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val cameraGetPhoto: NB::NativeCall = {
  plugin: "Camera",
  method: "getPhoto",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Camera),
  machine: reflected
}

pure val alertsRequestPermission: NB::NativeCall = {
  plugin: "GraceAlerts",
  method: "requestPermission",
  does: "notificationsAnswered",
  as: senderName(PhoneOs),
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Push),
  machine: reflected
}

pure val vaultStoreSession: NB::NativeCall = {
  plugin: "GraceVault",
  method: "storeSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Keychain),
  machine: reflected
}

pure val vaultLoadSession: NB::NativeCall = {
  plugin: "GraceVault",
  method: "loadSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Keychain),
  machine: reflected
}

pure val vaultClearSession: NB::NativeCall = {
  plugin: "GraceVault",
  method: "clearSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Keychain),
  machine: reflected
}

pure val vaultSealSecretPayload: NB::NativeCall = {
  plugin: "GraceVault",
  method: "sealSecretPayload",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Keychain),
  machine: reflected
}

pure val graceCallAnswer: NB::NativeCall = {
  plugin: "GraceCall",
  method: "answerCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Camera, NB::Network),
  machine: reflected
}

pure val graceCallSendRtt: NB::NativeCall = {
  plugin: "GraceCall",
  method: "sendRttMessage",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android, NB::Web),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceVoipStartTrustedCall: NB::NativeCall = {
  plugin: "GraceVoip",
  method: "startTrustedCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Camera, NB::Network),
  machine: reflected
}

pure val graceVoipAnswerCall: NB::NativeCall = {
  plugin: "GraceVoip",
  method: "answerCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Camera, NB::Network),
  machine: reflected
}

pure val graceVoipSendRtt: NB::NativeCall = {
  plugin: "GraceVoip",
  method: "sendRttMessage",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceVoipEndCall: NB::NativeCall = {
  plugin: "GraceVoip",
  method: "endCall",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceRtcCapabilities: NB::NativeCall = {
  plugin: "GraceRtc",
  method: "getCapabilities",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::None),
  machine: reflected
}

pure val graceRtcOpenViewer: NB::NativeCall = {
  plugin: "GraceRtc",
  method: "openViewerSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceRtcStopViewer: NB::NativeCall = {
  plugin: "GraceRtc",
  method: "stopViewerSession",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Network),
  machine: reflected
}

pure val graceScannerCapturePhoto: NB::NativeCall = {
  plugin: "GraceScanner",
  method: "capturePhoto",
  does: "",
  as: "",
  platforms: Set(NB::Ios, NB::Android),
  permissions: Set(NB::Camera),
  machine: reflected
}
```

## Story: Join Margaret's circle

> As someone Susan or Margaret invited, I want to open the invite, see in plain
> words what Margaret is letting me do, add the photo she will see, wait for
> her own yes on her tablet, and turn on notifications, without any password.

Adding a photo is not offered yet: nothing on the phone sends the picture to her tablet, so one chosen here would never be seen. The photo step says she sees the caregiver's initials and goes on, and no line offers to add a photo after a call. The photo rules below hold for the day it is offered.

### The join page names who invited and lists, in words, exactly the access she chose

Opening an invite link or scanning the tablet's code fetches the invite: who invited, her first name, and which of five grants she chose. The page names who invited and says "Susan invited you to Margaret's circle" and "Margaret says yes on her tablet", then one line for each grant she chose and no other: "Can call her", "Can see her screen", "Can help on her screen (after Face ID)", "Can see her calendar" and "Gets her alerts", the Companion's access words, where "her" reads as the name she is called by ("Can see Margaret's screen" on the join page, "Can see Mom's screen" once Susan chose Mom). Helping on her screen comes only with seeing it, and every invite includes video calls. It never says "when you need help". A device that has opened no invite is unpaired and shows nothing of hers.

```quint
type PairingActor = CaregiverTap | SeniorTablet | EnclaveRelay | PhoneOs
type PairingStep = Unpaired | InviteOpened | PhotoStep | AwaitingSeniorYes | SeniorSaidNotNow | NotificationsStep | Paired
type Grants = { call: bool, screen: bool, help: bool, calendar: bool, alerts: bool }

type CompanionPairing = {
  stage: PairingStep,
  videoCallingEnabled: bool,
  remoteControlEnabled: bool,
  inviteCode: str,
  invitedBy: str,
  firstName: str,
  invitedGrants: Grants,
  shownGrants: Grants,
  joinedWithPasskey: bool,
  seniorSaidYes: bool,
  askAgainUsed: bool,
  hasPhoto: bool,
  photoNudgeCount: int,
  notificationsOn: bool
}

pure val noGrants: Grants = { call: false, screen: false, help: false, calendar: false, alerts: false }

pure val initial: CompanionPairing = {
  stage: Unpaired,
  videoCallingEnabled: false,
  remoteControlEnabled: false,
  inviteCode: "",
  invitedBy: "",
  firstName: "",
  invitedGrants: noGrants,
  shownGrants: noGrants,
  joinedWithPasskey: false,
  seniorSaidYes: false,
  askAgainUsed: false,
  hasPhoto: false,
  photoNudgeCount: 0,
  notificationsOn: false
}

pure def canSyncCompanionVideoCalling(p: CompanionPairing, on: bool, by: PairingActor): bool =
  by == EnclaveRelay and on != p.videoCallingEnabled

pure def syncCompanionVideoCalling(p: CompanionPairing, on: bool, by: PairingActor): CompanionPairing =
  { ...p, videoCallingEnabled: on, remoteControlEnabled: if (on) p.remoteControlEnabled else false }

pure def canSyncCompanionRemoteControl(p: CompanionPairing, on: bool, by: PairingActor): bool =
  by == EnclaveRelay and on != p.remoteControlEnabled and (on implies p.videoCallingEnabled)

pure def syncCompanionRemoteControl(p: CompanionPairing, on: bool, by: PairingActor): CompanionPairing =
  { ...p, remoteControlEnabled: on }

pure def grantLines(g: Grants): List[str] =
  (if (g.call) List("Can call her") else List())
    .concat(if (g.screen) List("Can see her screen") else List())
    .concat(if (g.help) List("Can help on her screen (after Face ID)") else List())
    .concat(if (g.calendar) List("Can see her calendar") else List())
    .concat(if (g.alerts) List("Gets her alerts") else List())

pure def visibleGrantLines(g: Grants, videoCallingEnabled: bool, remoteControlEnabled: bool): List[str] =
  (if (videoCallingEnabled and g.call) List("Can call her") else List())
    .concat(if (videoCallingEnabled and remoteControlEnabled and g.screen) List("Can see her screen") else List())
    .concat(if (videoCallingEnabled and remoteControlEnabled and g.help) List("Can help on her screen (after Face ID)") else List())
    .concat(if (g.calendar) List("Can see her calendar") else List())
    .concat(if (g.alerts) List("Gets her alerts") else List())

pure def validGrants(g: Grants): bool = g.call and (g.help implies g.screen)

pure def canOpenInvite(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Unpaired and code != "" and inviter != "" and name != "" and validGrants(grants)

pure def openInvite(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): CompanionPairing =
  { ...initial, videoCallingEnabled: p.videoCallingEnabled, remoteControlEnabled: p.remoteControlEnabled, stage: InviteOpened, inviteCode: code, invitedBy: inviter, firstName: name, invitedGrants: grants, shownGrants: grants }

pure def alwaysJoinPageShowsTheInvitedGrants(p: CompanionPairing): bool =
  (p.remoteControlEnabled implies p.videoCallingEnabled) and
  p.shownGrants == p.invitedGrants and
  (p.stage == Unpaired implies (p.inviteCode == "" and p.invitedBy == "" and p.firstName == "" and p.invitedGrants == noGrants)) and
  (p.stage != Unpaired implies (p.inviteCode != "" and p.invitedBy != "" and p.firstName != "" and validGrants(p.invitedGrants)))

pure def lawGrantLinesMatchGrants(g: Grants): bool =
  (g.call iff grantLines(g).includes("Can call her")) and
  (g.screen iff grantLines(g).includes("Can see her screen")) and
  (g.help iff grantLines(g).includes("Can help on her screen (after Face ID)")) and
  (g.calendar iff grantLines(g).includes("Can see her calendar")) and
  (g.alerts iff grantLines(g).includes("Gets her alerts")) and
  not(grantLines(g).includes("when you need help"))
```

### The Companion reads the word for her from the Care Circle, and pairing keeps no copy of its own

The question "What do you call her?" comes only after her yes on her tablet has made the caregiver a member of her circle, on the notifications page, so the answer always has a member to belong to: the Companion saves it at once as this caregiver's word in the [Care Circle](../shared/careCircle.md), where it is never blank, and every screen reads it back from there; until a word is saved there, the Companion names her by her first name. Pairing keeps no word of its own, so the phone and the circle never name her differently.

```quint
pure def companionNameFor(circle: CC::CareCircle, memberId: str): str =
  resolvedSeniorLabel(CC::personOf(circle, memberId).callsHer, CC::personOf(circle, "senior").name)

pure def lawCompanionNamesHerByTheCirclesWord(circle: CC::CareCircle, memberId: str): bool =
  companionNameFor(circle, memberId) == CC::callsHerFor(circle, memberId)

pure def asksWhatYouCallHer(stage: PairingStep): bool = stage == NotificationsStep

pure def alwaysCallsHerAskedOnlyAfterHerYes(p: CompanionPairing): bool =
  asksWhatYouCallHer(p.stage) implies (p.seniorSaidYes and p.joinedWithPasskey)
pure val circleValues = Set(CC::initial, CC::chooseCallsHer(CC::initial, "primary", "Mom", CC::PrimaryCaregiver))
pure val memberIdValues = Set("", "senior", "primary", "editor1")
```

### The Companion is paired only after her own yes on her tablet, after the photo step

Join creates a passkey bound to the invite and goes to the photo step, so that her tablet shows a face she knows when it asks her. Taking a photo or choosing Later then waits for her. Only her answer on her own tablet moves the phone on: yes to notifications, Not now to a page with **Ask again** and **Close**, and **Call her phone** when her number is known. Ask again works once. Close, or cancelling while waiting, forgets the invite and withdraws from the circle. Until her yes the household shows and tells this phone nothing of hers. An app opened again while she has not said yes goes back to waiting for her. An app opened again, or signed in to again, after her yes is paired at once: the household confirms the membership she said yes to, and nobody is asked again.

```quint
pure def canJoinCircle(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == InviteOpened

pure def joinCircle(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: PhotoStep, joinedWithPasskey: true }

pure def canSeniorAnswerJoin(p: CompanionPairing, yes: bool, by: PairingActor): bool =
  by == SeniorTablet and p.stage == AwaitingSeniorYes

pure def seniorAnswerJoin(p: CompanionPairing, yes: bool, by: PairingActor): CompanionPairing =
  if (yes) { ...p, stage: NotificationsStep, seniorSaidYes: true } else { ...p, stage: SeniorSaidNotNow }

pure def canAskAgain(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == SeniorSaidNotNow and not(p.askAgainUsed)

pure def askAgain(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: AwaitingSeniorYes, askAgainUsed: true }

pure def canCancelPairing(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and
  (p.stage == InviteOpened or p.stage == PhotoStep or p.stage == AwaitingSeniorYes or p.stage == SeniorSaidNotNow)

pure def cancelPairing(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...initial, videoCallingEnabled: p.videoCallingEnabled, remoteControlEnabled: p.remoteControlEnabled }

pure def canResumeWaiting(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): bool =
  canOpenInvite(p, code, inviter, name, grants, by)

pure def resumeWaiting(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): CompanionPairing =
  { ...openInvite(p, code, inviter, name, grants, by), stage: AwaitingSeniorYes, joinedWithPasskey: true }

pure def canRestorePairing(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): bool =
  canOpenInvite(p, code, inviter, name, grants, by)

pure def restorePairing(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): CompanionPairing =
  { ...openInvite(p, code, inviter, name, grants, by), stage: Paired, joinedWithPasskey: true, seniorSaidYes: true }

pure def isPastSeniorYes(stage: PairingStep): bool =
  stage == NotificationsStep or stage == Paired

pure def alwaysPairedOnlyAfterSeniorYes(p: CompanionPairing): bool =
  (isPastSeniorYes(p.stage) implies (p.seniorSaidYes and p.joinedWithPasskey)) and
  ((p.stage == PhotoStep or p.stage == AwaitingSeniorYes or p.stage == SeniorSaidNotNow) implies p.joinedWithPasskey) and
  (not(isPastSeniorYes(p.stage)) implies not(p.seniorSaidYes))

pure def stepSeniorYesOnlyFromHerTablet(before: CompanionPairing, via: str, after: CompanionPairing): bool =
  (not(isPastSeniorYes(before.stage)) and isPastSeniorYes(after.stage)) implies
    (via == "seniorAnswerJoin" or via == "restorePairing")

pure def lawCaregiverCannotApproveOwnJoin(p: CompanionPairing, yes: bool): bool =
  not(canSeniorAnswerJoin(p, yes, CaregiverTap)) and not(canSeniorAnswerJoin(p, yes, EnclaveRelay)) and
  not(canSeniorAnswerJoin(p, yes, PhoneOs))

pure def lawOnlyTheHouseholdRestoresAPairing(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants): bool =
  not(canRestorePairing(p, code, inviter, name, grants, CaregiverTap)) and
  not(canRestorePairing(p, code, inviter, name, grants, PhoneOs))

pure def lawAskAgainOnlyOnce(p: CompanionPairing): bool =
  p.askAgainUsed implies not(canAskAgain(p, CaregiverTap))
```

### A calling photo shows as saved only once the enclave stored it, and the add-photo line after a call appears at most once

On the photo step the caregiver takes or chooses a photo, or picks Later. The photo counts as saved only when the enclave reports it stored, never when the camera returns. After pairing, a call that ends while the caregiver has no photo shows one line, that she "saw your initials on this call.", named as this caregiver calls her ("Mom saw your initials on this call." for Susan), with Add photo, once and never again.

```quint
pure def canPhotoStored(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and (p.stage == PhotoStep or p.stage == Paired) and not(p.hasPhoto)

pure def photoStored(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, hasPhoto: true, stage: if (p.stage == PhotoStep) AwaitingSeniorYes else p.stage }

pure def canSkipPhoto(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == PhotoStep

pure def skipPhoto(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: AwaitingSeniorYes }

pure def canCallEndedWithoutPhoto(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Paired and not(p.hasPhoto) and p.photoNudgeCount == 0

pure def callEndedWithoutPhoto(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, photoNudgeCount: p.photoNudgeCount + 1 }

pure def alwaysPhotoNudgeAtMostOnce(p: CompanionPairing): bool =
  p.photoNudgeCount >= 0 and p.photoNudgeCount <= 1 and
  (p.photoNudgeCount == 1 implies p.stage == Paired)

pure def stepPhotoSavedOnlyWhenStored(before: CompanionPairing, via: str, after: CompanionPairing): bool =
  (after.hasPhoto and not(before.hasPhoto)) implies via == "photoStored"
```

### Notifications are on only when the phone's own system granted them

The notifications page asks the phone's system. The Companion says notifications are on only when the system reports the permission granted; Not now, or a refusal, still finishes pairing with them off. While the system allows them, the app gives the household this phone's current alert address each time it is opened or signed in to, and tries again until the household has it. While the household does not have it, My page says this phone isn't getting alerts and offers **Turn on notifications**.

```quint
pure def canNotificationsAnswered(p: CompanionPairing, granted: bool, by: PairingActor): bool =
  by == PhoneOs and p.stage == NotificationsStep

pure def notificationsAnswered(p: CompanionPairing, granted: bool, by: PairingActor): CompanionPairing =
  { ...p, stage: Paired, notificationsOn: granted }

pure def canSkipNotifications(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == NotificationsStep

pure def skipNotifications(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: Paired, notificationsOn: false }

pure def alwaysNotificationsOnOnlyWhenPaired(p: CompanionPairing): bool =
  p.notificationsOn implies p.stage == Paired

pure def stepNotificationsOnOnlyFromTheSystem(before: CompanionPairing, via: str, after: CompanionPairing): bool =
  (after.notificationsOn and not(before.notificationsOn)) implies via == "notificationsAnswered"
```

### Remove this phone forgets the circle, and the household can end the session

My page ends with **Remove this phone** ("You'll need a new invite to come back"). It, or the household revoking this phone, returns the Companion to unpaired, with nothing of hers kept. Signing out also stops her alerts on this phone.

```quint
pure def canRemoveThisPhone(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == Paired

pure def removeThisPhone(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...initial, videoCallingEnabled: p.videoCallingEnabled, remoteControlEnabled: p.remoteControlEnabled }

pure def canRevokeSession(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Paired

pure def revokeSession(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...initial, videoCallingEnabled: p.videoCallingEnabled, remoteControlEnabled: p.remoteControlEnabled }
```

### Joining, a second ask, a photo, the one-time add-photo line, notifications and removing the phone are reachable

```quint
pure val codeValues = Set("", "JOIN42")
pure val nameValues = Set("", "Margaret")
pure val inviterValues = Set("", "Susan")
pure val grantsValues = Set(
  noGrants,
  { call: true, screen: false, help: false, calendar: false, alerts: false },
  { call: true, screen: false, help: true, calendar: false, alerts: false },
  { call: true, screen: true, help: true, calendar: true, alerts: true })
pure val gValues = grantsValues

pure def sometimesPairedWithPhotoAndNotifications(p: CompanionPairing): bool =
  p.stage == Paired and p.hasPhoto and p.notificationsOn and p.invitedGrants.help

pure def sometimesPairedAfterAskingAgain(p: CompanionPairing): bool =
  p.stage == Paired and p.askAgainUsed

pure def sometimesAddPhotoLineShown(p: CompanionPairing): bool =
  p.stage == Paired and not(p.hasPhoto) and p.photoNudgeCount == 1

pure val eval_witness_sometimesPairedWithPhotoAndNotifications = (
  ("openInvite", "JOIN42", "Susan", "Margaret", { call: true, screen: true, help: true, calendar: true, alerts: true }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("photoStored", EnclaveRelay),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("notificationsAnswered", true, PhoneOs))

pure val eval_witness_sometimesPairedAfterAskingAgain = (
  ("openInvite", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("skipPhoto", CaregiverTap),
  ("seniorAnswerJoin", false, SeniorTablet),
  ("askAgain", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipNotifications", CaregiverTap))

pure val eval_witness_sometimesAddPhotoLineShown = (
  ("openInvite", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("skipPhoto", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipNotifications", CaregiverTap),
  ("callEndedWithoutPhoto", EnclaveRelay))

pure val eval_witness_canRemoveThisPhone = (
  ("openInvite", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("skipPhoto", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipNotifications", CaregiverTap),
  ("removeThisPhone", CaregiverTap))

pure val eval_witness_canResumeWaiting =
  ("resumeWaiting", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay)

pure val eval_witness_canRestorePairing =
  ("restorePairing", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay)

pure val eval_witness_canSyncCompanionVideoCalling = ("syncCompanionVideoCalling", true, EnclaveRelay)

pure val eval_witness_canSyncCompanionRemoteControl = (
  ("syncCompanionVideoCalling", true, EnclaveRelay),
  ("syncCompanionRemoteControl", true, EnclaveRelay))

pure val eval_witness_canRevokeSession = (
  ("openInvite", "JOIN42", "Susan", "Margaret", { call: true, screen: false, help: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("skipPhoto", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipNotifications", CaregiverTap),
  ("revokeSession", EnclaveRelay))
```

## Story: Be in a call with Margaret from my phone

> As Susan in a video call with Margaret, I want one round button that says what it
> will do, to switch between faces and her screen only while she shares it, to
> point by tapping and to take control only with the one pill she allowed me,
> and to see plainly when she is on a private screen.

### The round button reads Leave while two or more others remain, and End otherwise

In the call view the one round button ends the call for everyone in a call of two, and reads **End**. With two or more other people still in the call it only takes this phone out, and reads **Leave**.

```quint
pure def othersInCall(c: CL::Call, me: str): int = c.joined.exclude(Set(me)).size()

pure def callButtonWords(c: CL::Call, me: str): str =
  if (othersInCall(c, me) >= 2) "Leave" else "End"

pure def lawLeaveOnlyWhenOthersRemain(c: CL::Call, me: str): bool =
  (callButtonWords(c, me) == "Leave") iff (othersInCall(c, me) >= 2)
```

### The Faces and Screen switch shows only while video calling is enabled and she shares her screen with this phone

When `videoCallingEnabled` is `false` (default), both video calling and remote screen control UI are hidden and disabled on the Companion. When `videoCallingEnabled` is `true` and `remoteControlEnabled` is `false` (default), video calling works normally while all screen-sharing and remote-control controls remain hidden and disabled. Only when both `videoCallingEnabled` and `remoteControlEnabled` are `true`, while she is sharing her screen and this phone is one of its viewers, does a **Faces | Screen** switch appear; when sharing ends, it goes and the faces come back.

```quint
pure def showsCallAndScreenControlUi(c: CL::Call): bool = c.videoCallingEnabled

pure def showsRemoteControlUi(c: CL::Call): bool = CL::effectiveRemoteControl(c)

pure def showsFacesScreenSwitch(c: CL::Call, me: str): bool =
  CL::effectiveRemoteControl(c) and c.sharePhase == CL::Sharing and c.viewers.contains(me)

pure def lawSwitchOnlyWhileSharingWithMe(c: CL::Call, me: str): bool =
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::NotSharing }, me)) and
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::ShareAsked }, me)) and
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::ShareCountdown }, me)) and
  not(showsFacesScreenSwitch({ ...c, viewers: c.viewers.exclude(Set(me)) }, me)) and
  not(showsFacesScreenSwitch({ ...c, remoteControlEnabled: false, sharePhase: CL::Sharing, viewers: c.viewers.union(Set(me)) }, me)) and
  showsFacesScreenSwitch({ ...c, videoCallingEnabled: true, remoteControlEnabled: true, sharePhase: CL::Sharing, viewers: c.viewers.union(Set(me)) }, me)
```

### Taps point; the one Take control pill shows only when video calling is enabled, to a helper she allowed, on an ordinary screen, and reads Give back control while held

On her shared screen a tap always points. **Take control** shows only while both `videoCallingEnabled` and `remoteControlEnabled` are `true` (`CL::effectiveRemoteControl(c)`) to a viewer with screen control permission while she holds control and her screen is not a private one; tapping it asks Face ID before control moves. While this phone holds control the pill reads **Give back control** and exposes full remote-control actions (`Point`, `Tap`, `LongPress`, `Drag`, `Scroll`, `TypeText`, `PressKey`, `Navigate`) plus the instant Stop sharing kill switch. On a private screen the mirror says she "is on a private screen", named as this caregiver calls her, and offers no pill. While `remoteControlEnabled` is `false`, `Can see her screen`, `Can help on her screen (after Face ID)`, and all screen-mirror/control UI stay hidden.

```quint
pure def mayOfferTakeControl(c: CL::Call, me: str): bool =
  showsFacesScreenSwitch(c, me) and c.helpOnScreen.contains(me) and c.controller == CL::seniorId and
  not(CL::isProtectedScreen(c.screen))

pure def controlPillWords(c: CL::Call, me: str): str =
  if (not(CL::effectiveRemoteControl(c))) ""
  else if (c.controller == me and me != CL::seniorId) "Give back control"
  else if (mayOfferTakeControl(c, me)) "Take control"
  else ""

pure def mirrorSaysPrivate(c: CL::Call): bool = CL::isProtectedScreen(c.screen)

pure def lawVideoCallingDisabledHidesCompanionCallingAndControl(c: CL::Call, me: str, g: Grants): bool =
  (not(c.videoCallingEnabled) implies
    not(showsCallAndScreenControlUi(c)) and
    not(showsRemoteControlUi(c)) and
    not(showsFacesScreenSwitch(c, me)) and
    not(mayOfferTakeControl(c, me)) and
    controlPillWords(c, me) == "") and
  not(visibleGrantLines(g, false, false).includes("Can call her")) and
  not(visibleGrantLines(g, false, false).includes("Can see her screen")) and
  not(visibleGrantLines(g, false, false).includes("Can help on her screen (after Face ID)"))

pure def lawRemoteControlDisabledHidesCompanionScreenHelp(c: CL::Call, me: str, g: Grants): bool =
  (not(CL::effectiveRemoteControl(c)) implies
    not(showsRemoteControlUi(c)) and
    not(showsFacesScreenSwitch(c, me)) and
    not(mayOfferTakeControl(c, me)) and
    controlPillWords(c, me) == "") and
  not(visibleGrantLines(g, true, false).includes("Can see her screen")) and
  not(visibleGrantLines(g, true, false).includes("Can help on her screen (after Face ID)"))

pure def lawNoControlPillOnAPrivateScreen(c: CL::Call, me: str): bool =
  (mirrorSaysPrivate(c) and c.controller != me) implies controlPillWords(c, me) == ""

pure def lawTakeControlOnlyForHelpers(c: CL::Call, me: str): bool =
  controlPillWords(c, me) == "Take control" implies (CL::effectiveRemoteControl(c) and c.helpOnScreen.contains(me))

pure val liveCall: CL::Call = { ...CL::initial, videoCallingEnabled: true, remoteControlEnabled: true, phase: CL::Live, people: Set("senior", "susan"), joined: Set("senior", "susan") }
pure val callOnlyLiveCall: CL::Call = { ...CL::initial, videoCallingEnabled: true, remoteControlEnabled: false, phase: CL::Live, people: Set("senior", "susan"), joined: Set("senior", "susan") }
pure val sharingCall: CL::Call = { ...liveCall, sharePhase: CL::Sharing, viewers: Set("susan") }
pure val cValues = Set(CL::initial, callOnlyLiveCall, liveCall, { ...liveCall, joined: Set("senior", "susan", "david") }, sharingCall,
  { ...sharingCall, controller: "susan" }, { ...sharingCall, screen: CL::PasswordsScreen })
pure val meValues = Set("susan", "david", "senior")
```

## Story: Send photos, stations and shows to Margaret

> As Susan, I want to send Margaret photos and short clips, suggest up to six radio
> stations for her Music, and send her shows by a YouTube link, with "Sent"
> shown only once her tablet has them.

Photos and clips are not offered yet: the phone does not send the file itself, so one sent from here would never reach her. **Send to** her offers radio stations and shows. The three-minute rule below holds for the day clips are offered.

### A clip is at most three minutes, at most six stations are kept, and "Sent" shows only on the tablet's report

The **Send to** her button, named as this caregiver calls her (**Send to Mom** for Susan), sends stations to her Music and shows to her Videos; a clip, once offered, longer than three minutes is refused. Her stations are hers: the Companion shows her station list as saved for her household, a caregiver may add a station to it, named with who added it, or remove one (a station sent from here must name who added it, and no later write changes a station already on her list), and her list keeps up to six stations added from the Companion. Shows arrive by a YouTube link, named with who added them, and stay on her list when another is sent; Watch on her tablet opens the link in Internet. Each item reads "Sending…" until her tablet reports it has it, and only then "Sent", also after the Companion is closed and opened again; a station reads "Sent" once her tablet reports it has her list with that station on it.

```quint
pure val maxClipSeconds: int = 180
pure val maxStations: int = 6

pure def clipFits(seconds: int): bool = seconds > 0 and seconds <= maxClipSeconds

pure def roomForStation(kept: int): bool = kept >= 0 and kept < maxStations

pure def sendWords(tabletReported: bool): str = if (tabletReported) "Sent" else "Sending…"

pure def lawClipsCapAtThreeMinutes(seconds: int): bool =
  clipFits(seconds) iff (seconds > 0 and seconds <= 180)

pure def lawAtMostSixStations(kept: int): bool =
  (kept >= 0 implies (roomForStation(kept) iff kept + 1 <= 6))

pure def lawSentOnlyOnTheTabletsReport(tabletReported: bool): bool =
  (sendWords(tabletReported) == "Sent") iff tabletReported

pure val secondsValues = Set(0, 60, 180, 181)
pure val keptValues = Set(0, 5, 6)
```

## Story: Sign Companion in before accepting a household invite

> As a caregiver invited to Margaret's circle, I want to sign in with my Grace
> account before accepting the invite, keep my session in secure storage or my
> authenticated browser session, and have expired, replayed, wrong-account and
> revoked invites refused on the server.

### Accepting a household invite requires a signed-in Grace account and clears incompatible persisted sessions

Before Companion consumes a household invite on the server, the caregiver must be signed in to their own Grace account (via email verification code or Google through the staged identity provider). Unauthenticated invite acceptance is refused. Any persisted session written by an older build without an account binding or schema version, or belonging to a different signed-in account, is migrated or invalidated so a stale local session can never stand in for an authenticated account.

```quint
type IdentityAuthState = IdentitySignedOut | IdentitySignedIn({ accountId: str })

type PersistedSessionState = {
  schemaVersion: int,
  accountId: str,
  householdId: str,
  memberId: str
}

pure val currentSessionSchemaVersion: int = 2

pure def mayAcceptInviteWithAccount(auth: IdentityAuthState, inviteCode: str, memberId: str): bool =
  match auth {
    | IdentitySignedOut => false
    | IdentitySignedIn(signed) => signed.accountId != "" and inviteCode != "" and memberId != ""
  }

pure def persistedSessionCompatible(saved: PersistedSessionState, auth: IdentityAuthState): bool =
  match auth {
    | IdentitySignedOut => false
    | IdentitySignedIn(signed) =>
      saved.schemaVersion == currentSessionSchemaVersion and
      signed.accountId != "" and
      saved.accountId == signed.accountId and
      saved.householdId != "" and
      saved.memberId != ""
  }

pure def lawInviteAcceptRequiresSignedInAccount(auth: IdentityAuthState, inviteCode: str, memberId: str): bool =
  mayAcceptInviteWithAccount(auth, inviteCode, memberId) implies (auth != IdentitySignedOut and inviteCode != "" and memberId != "")

pure def lawIncompatiblePersistedSessionInvalidated(saved: PersistedSessionState, auth: IdentityAuthState): bool =
  (saved.schemaVersion != currentSessionSchemaVersion implies not(persistedSessionCompatible(saved, auth))) and
  (auth == IdentitySignedOut implies not(persistedSessionCompatible(saved, auth)))

pure val authValues = Set(IdentitySignedOut, IdentitySignedIn({ accountId: "" }), IdentitySignedIn({ accountId: "acc-susan" }), IdentitySignedIn({ accountId: "acc-other" }))
pure val inviteCodeValues = Set("", "JOIN42")
pure val savedValues = Set(
  { schemaVersion: 1, accountId: "", householdId: "hh-1", memberId: "primary" },
  { schemaVersion: 2, accountId: "acc-susan", householdId: "hh-1", memberId: "primary" },
  { schemaVersion: 2, accountId: "acc-other", householdId: "hh-1", memberId: "primary" },
  { schemaVersion: 2, accountId: "acc-susan", householdId: "", memberId: "primary" }
)
```
