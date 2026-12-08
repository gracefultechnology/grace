# Grace Caregiver Companion App

The Caregiver Companion App (`apps/companion`) is the phone app of the people in Margaret's Care Circle, on iOS and Android, built on Capacitor 8, React 19, Tailwind CSS v4, `@repo/ui`, VibeLang on Effect 4 and the Quint-generated state machines under `gen/`. Susan, her daughter, is its main user. It has three tabs, **Home**, **Calendar** and **People**, one full-screen call that the tabs can shrink to a call bar, a **My page** behind the "You" tile, and a pairing flow shown once. Calls, the people in them and the screen help inside them are the shared [video call model](../shared/calling.md): sharing, who sees and who controls her screen, Face ID before taking control, protected screens and her Stop all live there, and the Companion is one phone in it. Who each person is, their photo and their access are the shared [Care Circle](../shared/careCircle.md). The Companion adds what only the phone does: its pairing, its Home digest, its calendar view, its co-sign sheet, its pushes and what it sends to her tablet.

The Companion has no Grace entry: nobody talks to Grace from the phone, and Companion words name Grace only for what she observed or prepared. Media is native: the `GraceCall` plugin uses the LiveKit Swift and Android SDKs with CallKit and Telecom, and the browser build uses `livekit-client` behind the same service. `GraceVault` keeps the Keychain or Keystore behind biometrics and device attestation. The Companion never captures the phone's screen and never binds an Android `AccessibilityService`: it only views her shared screen and sends commands over the call's data channel. Every colour is a token role from `packages/design-system/tokens.json`, and her name, as this caregiver calls her, heads every screen.

- [Home: is she OK, what needs me, what is happening now, and today](./todayDigest.md)
- [Calendar shared with her, with reminders, Getting there and calendar sync](./sharedCalendar.md)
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
```

## Story: Join Margaret's circle

> As someone Susan or Margaret invited, I want to open the invite, see in plain
> words what Margaret is letting me do, add the photo she will see, wait for
> her own yes on her tablet, and turn on notifications, without any password.

### The join page names who invited and lists, in words, exactly the access she chose

Opening an invite link or scanning the tablet's code fetches the invite: who invited, her first name, and which of five grants she chose. The page names who invited and says "Susan invited you to Margaret's circle" and "Margaret says yes on her tablet", then one line for each grant she chose and no other: "Can call her", "Can see her screen", "Can help on her screen (after Face ID)", "Can see her calendar" and "Gets her alerts", the Companion's access words, where "her" reads as the name she is called by ("Can see Margaret's screen" on the join page, "Can see Mom's screen" once Susan chose Mom). Helping on her screen comes only with seeing it, and every invite includes video calls. It never says "when you need help". A device that has opened no invite is unpaired and shows nothing of hers.

```quint
type PairingActor = CaregiverTap | SeniorTablet | EnclaveRelay | PhoneOs
type PairingStep = Unpaired | InviteOpened | PhotoStep | AwaitingSeniorYes | SeniorSaidNotNow | NotificationsStep | Paired
type Grants = { call: bool, screen: bool, help: bool, calendar: bool, alerts: bool }

type CompanionPairing = {
  stage: PairingStep,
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

pure def grantLines(g: Grants): List[str] =
  (if (g.call) List("Can call her") else List())
    .concat(if (g.screen) List("Can see her screen") else List())
    .concat(if (g.help) List("Can help on her screen (after Face ID)") else List())
    .concat(if (g.calendar) List("Can see her calendar") else List())
    .concat(if (g.alerts) List("Gets her alerts") else List())

pure def validGrants(g: Grants): bool = g.call and (g.help implies g.screen)

pure def canOpenInvite(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Unpaired and code != "" and inviter != "" and name != "" and validGrants(grants)

pure def openInvite(p: CompanionPairing, code: str, inviter: str, name: str, grants: Grants, by: PairingActor): CompanionPairing =
  { ...initial, stage: InviteOpened, inviteCode: code, invitedBy: inviter, firstName: name, invitedGrants: grants, shownGrants: grants }

pure def alwaysJoinPageShowsTheInvitedGrants(p: CompanionPairing): bool =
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

Join creates a passkey bound to the invite and goes to the photo step, so that her tablet shows a face she knows when it asks her. Taking a photo or choosing Later then waits for her. Only her answer on her own tablet moves the phone on: yes to notifications, Not now to a page with **Call her phone**, **Ask again** and **Close**. Ask again works once. Close, or cancelling while waiting, forgets the invite.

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

pure def cancelPairing(p: CompanionPairing, by: PairingActor): CompanionPairing = initial

pure def isPastSeniorYes(stage: PairingStep): bool =
  stage == NotificationsStep or stage == Paired

pure def alwaysPairedOnlyAfterSeniorYes(p: CompanionPairing): bool =
  (isPastSeniorYes(p.stage) implies (p.seniorSaidYes and p.joinedWithPasskey)) and
  ((p.stage == PhotoStep or p.stage == AwaitingSeniorYes or p.stage == SeniorSaidNotNow) implies p.joinedWithPasskey) and
  (not(isPastSeniorYes(p.stage)) implies not(p.seniorSaidYes))

pure def stepSeniorYesOnlyFromHerTablet(before: CompanionPairing, via: str, after: CompanionPairing): bool =
  (not(isPastSeniorYes(before.stage)) and isPastSeniorYes(after.stage)) implies via == "seniorAnswerJoin"

pure def lawCaregiverCannotApproveOwnJoin(p: CompanionPairing, yes: bool): bool =
  not(canSeniorAnswerJoin(p, yes, CaregiverTap)) and not(canSeniorAnswerJoin(p, yes, EnclaveRelay)) and
  not(canSeniorAnswerJoin(p, yes, PhoneOs))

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

The notifications page asks the phone's system. The Companion says notifications are on only when the system reports the permission granted; Not now, or a refusal, still finishes pairing with them off.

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

My page ends with **Remove this phone** ("You'll need a new invite to come back"). It, or the household revoking this phone, returns the Companion to unpaired, with nothing of hers kept.

```quint
pure def canRemoveThisPhone(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == Paired

pure def removeThisPhone(p: CompanionPairing, by: PairingActor): CompanionPairing = initial

pure def canRevokeSession(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Paired

pure def revokeSession(p: CompanionPairing, by: PairingActor): CompanionPairing = initial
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

### The Faces and Screen switch shows only while she shares her screen with this phone

The call view shows faces. Only while she is sharing her screen and this phone is one of its viewers does a **Faces | Screen** switch appear; when sharing ends, it goes and the faces come back.

```quint
pure def showsFacesScreenSwitch(c: CL::Call, me: str): bool =
  c.sharePhase == CL::Sharing and c.viewers.contains(me)

pure def lawSwitchOnlyWhileSharingWithMe(c: CL::Call, me: str): bool =
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::NotSharing }, me)) and
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::ShareAsked }, me)) and
  not(showsFacesScreenSwitch({ ...c, sharePhase: CL::ShareCountdown }, me)) and
  not(showsFacesScreenSwitch({ ...c, viewers: c.viewers.exclude(Set(me)) }, me)) and
  showsFacesScreenSwitch({ ...c, sharePhase: CL::Sharing, viewers: c.viewers.union(Set(me)) }, me)
```

### Taps point; the one Take control pill shows only to a helper she allowed, on an ordinary screen, and reads Give back control while held

On her shared screen a tap always points. **Take control** shows only to a viewer with Help on her screen access while she holds control and her screen is not a private one; tapping it asks Face ID before control moves. While this phone holds control the pill reads **Give back control**. On a private screen the mirror says she "is on a private screen", named as this caregiver calls her, and offers no pill.

```quint
pure def mayOfferTakeControl(c: CL::Call, me: str): bool =
  showsFacesScreenSwitch(c, me) and c.helpOnScreen.contains(me) and c.controller == CL::seniorId and
  not(CL::isProtectedScreen(c.screen))

pure def controlPillWords(c: CL::Call, me: str): str =
  if (c.controller == me and me != CL::seniorId) "Give back control"
  else if (mayOfferTakeControl(c, me)) "Take control"
  else ""

pure def mirrorSaysPrivate(c: CL::Call): bool = CL::isProtectedScreen(c.screen)

pure def lawNoControlPillOnAPrivateScreen(c: CL::Call, me: str): bool =
  (mirrorSaysPrivate(c) and c.controller != me) implies controlPillWords(c, me) == ""

pure def lawTakeControlOnlyForHelpers(c: CL::Call, me: str): bool =
  controlPillWords(c, me) == "Take control" implies c.helpOnScreen.contains(me)

pure val liveCall: CL::Call = { ...CL::initial, phase: CL::Live, people: Set("senior", "susan"), joined: Set("senior", "susan") }
pure val sharingCall: CL::Call = { ...liveCall, sharePhase: CL::Sharing, viewers: Set("susan") }
pure val cValues = Set(CL::initial, liveCall, { ...liveCall, joined: Set("senior", "susan", "david") }, sharingCall,
  { ...sharingCall, controller: "susan" }, { ...sharingCall, screen: CL::PasswordsScreen })
pure val meValues = Set("susan", "david", "senior")
```

## Story: Send photos, stations and shows to Margaret

> As Susan, I want to send Margaret photos and short clips, choose up to six radio
> stations for her Music, and send her shows by a YouTube link, with "Sent"
> shown only once her tablet has them.

### A clip is at most three minutes, at most six stations are kept, and "Sent" shows only on the tablet's report

The **Send to** her button, named as this caregiver calls her (**Send to Mom** for Susan), sends photos and clips to her Photos; a clip longer than three minutes is refused. Her Music keeps up to six favourite stations chosen here. Shows arrive by a YouTube link. Each item reads "Sending…" until her tablet reports it in its catalogue, and only then "Sent".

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

## Story: Sign Companion in before accepting a household invite and expose only ready pilot features

> As a caregiver invited to Margaret's circle, I want to sign in with my Grace
> account before accepting the invite, keep my session in secure storage or my
> authenticated browser session, have expired, replayed, wrong-account and
> revoked invites refused on the server, and see only the features this pilot
> deployment and its connected providers actually support.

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

### Feature availability derives from allowed deployment routes and provider readiness

In a synthetic pilot deployment, Companion derives which areas and concierge verticals are available from the server's reported allowed enclave routes and ready providers. Vault, documents, benefits, calling, media, notifications and medical flows stay gated when their routes are not served, and concierge services (rides, grocery, bill pay, home services) are enabled only when both their route is served and their provider is ready. A full Zone-1 deployment without pilot restrictions enables all areas.

The synthetic pilot offers a read-only list of Benefits drafts when authenticated
health reports `availability.benefitsDrafts`. The Companion shows the household's
persisted program names and draft statuses, with no approval or agency action.

```quint
type CompanionFeature =
  | FeatureCircle
  | FeaturePairing
  | FeatureAuditLog
  | FeatureVaultDocuments
  | FeatureBenefits
  | FeatureCalling
  | FeatureCalendar
  | FeatureMedia
  | FeatureNotifications
  | FeatureMedical
  | FeatureRides
  | FeatureGrocery
  | FeatureBillPay
  | FeatureHomeServices

type FeatureGateStatus = FeatureAvailable | FeatureRouteUnavailable | FeatureProviderUnavailable

pure def featureRoutePath(feature: CompanionFeature): str =
  match feature {
    | FeatureCircle => "/api/product/enclave/circle"
    | FeaturePairing => "/api/product/enclave/companion/pairing"
    | FeatureAuditLog => "/api/product/enclave/audit/chain"
    | FeatureVaultDocuments => "/api/product/enclave/documents"
    | FeatureBenefits => "/api/product/enclave/benefits"
    | FeatureCalling => "/api/product/enclave/calling"
    | FeatureCalendar => "/api/product/enclave/companion/calendar"
    | FeatureMedia => "/api/product/enclave/companion/media"
    | FeatureNotifications => "/api/product/enclave/companion/notifications"
    | FeatureMedical => "/api/product/enclave/concierge/medications"
    | FeatureRides => "/api/product/enclave/concierge/rides"
    | FeatureGrocery => "/api/product/enclave/concierge/grocery"
    | FeatureBillPay => "/api/product/enclave/concierge/bill-pay"
    | FeatureHomeServices => "/api/product/enclave/concierge/home-services"
  }

pure def featureProviderKey(feature: CompanionFeature): str =
  match feature {
    | FeatureRides => "rides"
    | FeatureGrocery => "grocery"
    | FeatureBillPay => "bill-pay"
    | FeatureHomeServices => "home-services"
    | FeatureMedical => "medications"
    | _ => ""
  }

pure def companionFeatureGate(
  feature: CompanionFeature,
  restricted: bool,
  allowedRoutes: Set[str],
  readyProviders: Set[str]
): FeatureGateStatus =
  if (not(restricted)) FeatureAvailable
  else if (not(allowedRoutes.contains(featureRoutePath(feature)))) FeatureRouteUnavailable
  else if (featureProviderKey(feature) != "" and not(readyProviders.contains(featureProviderKey(feature)))) FeatureProviderUnavailable
  else FeatureAvailable

pure def isCompanionFeatureAvailable(
  feature: CompanionFeature,
  restricted: bool,
  allowedRoutes: Set[str],
  readyProviders: Set[str]
): bool =
  companionFeatureGate(feature, restricted, allowedRoutes, readyProviders) == FeatureAvailable

pure def lawPilotGatesUnallowedRoutesAndUnreadyProviders(
  feature: CompanionFeature,
  allowedRoutes: Set[str],
  readyProviders: Set[str]
): bool =
  (not(allowedRoutes.contains(featureRoutePath(feature))) implies
    companionFeatureGate(feature, true, allowedRoutes, readyProviders) == FeatureRouteUnavailable) and
  (allowedRoutes.contains(featureRoutePath(feature)) and featureProviderKey(feature) != "" and
    not(readyProviders.contains(featureProviderKey(feature))) implies
    companionFeatureGate(feature, true, allowedRoutes, readyProviders) == FeatureProviderUnavailable)

pure val featureValues = Set(
  FeatureCircle, FeaturePairing, FeatureAuditLog, FeatureVaultDocuments, FeatureBenefits,
  FeatureCalling, FeatureCalendar, FeatureMedia, FeatureNotifications, FeatureMedical,
  FeatureRides, FeatureGrocery, FeatureBillPay, FeatureHomeServices
)
pure val restrictedValues = Set(false, true)
pure val allowedRoutesValues = Set(
  Set(),
  Set("/api/product/enclave/circle", "/api/product/enclave/companion/pairing", "/api/product/enclave/audit/chain", "/api/product/enclave/concierge/rides"),
  Set("/api/product/enclave/circle", "/api/product/enclave/companion/pairing", "/api/product/enclave/audit/chain", "/api/product/enclave/documents", "/api/product/enclave/concierge/medications")
)
pure val readyProvidersValues = Set(Set(), Set("rides"), Set("rides", "grocery", "bill-pay", "home-services"))
```
