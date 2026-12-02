# Grace Caregiver Companion App

The Caregiver Companion App (`apps/companion`) is the phone app of the people in the senior's Care Circle, on iOS and Android, built on Capacitor 8, React 19, Tailwind CSS v4, `@repo/ui`, VibeLang on Effect 4 and the Quint-generated state machines under `gen/`. It has three tabs, **Home**, **Calendar** and **People**, one full-screen call that the tabs can minimise to a call bar, and a pairing flow shown once. Calls, the people in them and the screen help inside them are the shared [video call model](../shared/calling.md); who each person is, their photo and their access are the shared [Care Circle](../shared/careCircle.md). The Companion adds what only the phone does: its pairing, its Home digest, its calendar view, its co-sign sheet and its own biometric gate.

Media is native: the `GraceCall` plugin uses the LiveKit Swift and Android SDKs with CallKit and Telecom, and the browser build uses `livekit-client` behind the same service. `GraceVault` keeps the Keychain or Keystore behind biometrics and device attestation. The Companion never captures the phone's screen and never binds an Android `AccessibilityService`: it only views the senior's shared screen and sends commands over the call's data channel. Every colour comes from `packages/design-system/tokens.json`, and the senior's chosen name, never a hard-coded "Mum", heads every screen.

- [Home: is she OK, what needs me, and today's outcomes](./todayDigest.md)
- [Calendar shared with the senior, with reminders and external sync](./sharedCalendar.md)
- [Co-sign and caregiver bookings for rides, orders, services and bills](./servicesHub.md)
- [Screen help gates on the phone, calls and emergency response](./remoteHelp.md)
- [Passwords, documents, scopes and the activity log](./vaultManager.md)
- [Push notifications, alert tiers and zero-PHI relay routing](./notifications.md)

## Story: Keep companion navigation, naming and semantic tokens consistent

> As a family caregiver or care helper on iOS or Android, I want three tabs I
> can't get lost in, the senior's real name in every header, and unambiguous
> Stop and Cancel colors matching the senior tablet so I never misread an
> urgent control.

### The companion app exposes three primary tabs on distinct routes

The bottom bar always exposes exactly three destinations: Home, Calendar and People. Every tab resolves to its own distinct route slug so deep links from push notifications and handoffs land unambiguously on the intended destination.

```quint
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

### Headers display the senior's chosen name and never hardcode Mum

Every caregiver header, notification preview template, and calendar announcement prompt reads the senior's configured display name dynamically. When a profile has not yet stored a display name, the companion falls back to a neutral generic label and never substitutes a hardcoded `"Mum"`.

```quint
pure val fallbackSeniorLabel: str = "Care recipient"

pure def resolvedSeniorLabel(chosenName: str): str =
  if (chosenName != "") chosenName else fallbackSeniorLabel

pure def lawFallbackNeverHardcodesMum(chosenName: str): bool =
  (chosenName == "" implies resolvedSeniorLabel(chosenName) != "Mum") and
  (chosenName != "" implies resolvedSeniorLabel(chosenName) == chosenName)

pure val chosenNameValues = Set("", "Margaret", "Arthur", "Mum")
```

### Ink black #141414 is reserved exclusively for Stop and Emergency Cancel

All companion styles come from `packages/design-system/tokens.json`. Because `#141414` Ink carries Stop Sharing and Emergency Cancel meaning on the senior tablet, no routine primary CTA, receipt, visit card, or signal badge in the companion app may use `#141414`.

```quint
type SemanticTokenRole = PrimaryActionToken | GraceReceiptToken | LiveSignalToken
  | VisitAccentToken | SecondaryKeylineToken | StopCancelToken

pure val inkStopHex: str = "#141414"

pure def semanticTokenHex(role: SemanticTokenRole): str =
  match role {
    | PrimaryActionToken => "#9D8BF0"
    | GraceReceiptToken => "#3266AD"
    | LiveSignalToken => "#E9F47C"
    | VisitAccentToken => "#5E9E4B"
    | SecondaryKeylineToken => "#4A3428"
    | StopCancelToken => "#141414"
  }

pure def lawInkReservedForStopOnly(role: SemanticTokenRole): bool =
  (semanticTokenHex(role) == inkStopHex) iff (role == StopCancelToken)
```

### The Companion never captures the phone's screen and never binds an accessibility service

The native projects declare only what calling, photos, push, biometrics and the vault need. Screen capture (Android `MediaProjection`, an iOS ReplayKit extension), an `AccessibilityService` and drawing over other apps are never declared, so the phone can only view the senior's shared screen, never share its own. `pnpm cli companion native doctor` checks the merged manifests against this table.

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

## Story: Join the senior's circle

> As a family member Margaret invited, I want to open her invite, see in plain
> words what she is letting me do, wait for her own yes, take the photo she will
> see when I call, and turn on notifications, without any password.

### The join page lists, in words, exactly the access the senior chose

Opening an invite link or scanning the tablet's code fetches the invite: who invited, and which of four grants the senior chose. The join page lists one line for each grant she chose and no other: "Call you", "See your screen when you share it", "See your calendar", and "Get your alerts (missed calls, reminders, offline)". It never says "when you need help". A device that has opened no invite is unpaired and shows nothing of hers.

```quint
type PairingActor = CaregiverTap | SeniorTablet | EnclaveRelay | PhoneOs
type PairingStep = Unpaired | InviteOpened | AwaitingSeniorYes | SeniorSaidNotNow | PhotoStep | NotificationsStep | Paired
type Grants = { call: bool, screen: bool, calendar: bool, alerts: bool }

type CompanionPairing = {
  stage: PairingStep,
  inviteCode: str,
  invitedGrants: Grants,
  shownGrants: Grants,
  joinedWithPasskey: bool,
  seniorSaidYes: bool,
  askAgainUsed: bool,
  hasPhoto: bool,
  photoNudgeCount: int,
  notificationsOn: bool
}

pure val noGrants: Grants = { call: false, screen: false, calendar: false, alerts: false }

pure val initial: CompanionPairing = {
  stage: Unpaired,
  inviteCode: "",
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
  (if (g.call) List("Call you") else List())
    .concat(if (g.screen) List("See your screen when you share it") else List())
    .concat(if (g.calendar) List("See your calendar") else List())
    .concat(if (g.alerts) List("Get your alerts (missed calls, reminders, offline)") else List())

pure def canOpenInvite(p: CompanionPairing, code: str, grants: Grants, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Unpaired and code != "" and grants.call

pure def openInvite(p: CompanionPairing, code: str, grants: Grants, by: PairingActor): CompanionPairing =
  { ...initial, stage: InviteOpened, inviteCode: code, invitedGrants: grants, shownGrants: grants }

pure def alwaysJoinPageShowsTheInvitedGrants(p: CompanionPairing): bool =
  p.shownGrants == p.invitedGrants and
  (p.stage == Unpaired implies (p.inviteCode == "" and p.invitedGrants == noGrants)) and
  (p.stage != Unpaired implies (p.inviteCode != "" and p.invitedGrants.call))

pure def lawGrantLinesMatchGrants(g: Grants): bool =
  (g.call iff grantLines(g).includes("Call you")) and
  (g.screen iff grantLines(g).includes("See your screen when you share it")) and
  (g.calendar iff grantLines(g).includes("See your calendar")) and
  (g.alerts iff grantLines(g).includes("Get your alerts (missed calls, reminders, offline)")) and
  not(grantLines(g).includes("when you need help"))
```

### The Companion is paired only after the senior's own yes on her tablet

Join creates a passkey bound to the invite and then waits for the senior. Only her answer on her own tablet moves the phone on: yes to the photo page, Not now to a page that offers Call and one more ask. The caregiver may ask again once; after that the page only offers to ask tomorrow. Waiting can be cancelled, which forgets the invite.

```quint
pure def canJoinCircle(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == InviteOpened

pure def joinCircle(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: AwaitingSeniorYes, joinedWithPasskey: true }

pure def canSeniorAnswerJoin(p: CompanionPairing, yes: bool, by: PairingActor): bool =
  by == SeniorTablet and p.stage == AwaitingSeniorYes

pure def seniorAnswerJoin(p: CompanionPairing, yes: bool, by: PairingActor): CompanionPairing =
  if (yes) { ...p, stage: PhotoStep, seniorSaidYes: true } else { ...p, stage: SeniorSaidNotNow }

pure def canAskAgain(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == SeniorSaidNotNow and not(p.askAgainUsed)

pure def askAgain(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: AwaitingSeniorYes, askAgainUsed: true }

pure def canCancelPairing(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and (p.stage == InviteOpened or p.stage == AwaitingSeniorYes or p.stage == SeniorSaidNotNow)

pure def cancelPairing(p: CompanionPairing, by: PairingActor): CompanionPairing = initial

pure def canRevokeSession(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and p.stage == Paired

pure def revokeSession(p: CompanionPairing, by: PairingActor): CompanionPairing = initial

pure def isPastSeniorYes(stage: PairingStep): bool =
  stage == PhotoStep or stage == NotificationsStep or stage == Paired

pure def alwaysPairedOnlyAfterSeniorYes(p: CompanionPairing): bool =
  (isPastSeniorYes(p.stage) implies (p.seniorSaidYes and p.joinedWithPasskey)) and
  (p.stage == AwaitingSeniorYes or p.stage == SeniorSaidNotNow implies p.joinedWithPasskey) and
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

On the photo page the caregiver takes or chooses a photo, or picks Later. The photo counts as saved only when the enclave reports it stored, never when the camera returns. After pairing, a call that ends while the caregiver has no photo shows one "saw your initials · Add photo" line, once and never again.

```quint
pure def canPhotoStored(p: CompanionPairing, by: PairingActor): bool =
  by == EnclaveRelay and (p.stage == PhotoStep or p.stage == Paired) and not(p.hasPhoto)

pure def photoStored(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, hasPhoto: true, stage: if (p.stage == PhotoStep) NotificationsStep else p.stage }

pure def canSkipPhoto(p: CompanionPairing, by: PairingActor): bool =
  by == CaregiverTap and p.stage == PhotoStep

pure def skipPhoto(p: CompanionPairing, by: PairingActor): CompanionPairing =
  { ...p, stage: NotificationsStep }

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

### Joining, a second ask, a photo, the one-time add-photo line and notifications are reachable

```quint
pure val codeValues = Set("", "JOIN42")
pure val grantsValues = Set(
  noGrants,
  { call: true, screen: false, calendar: false, alerts: false },
  { call: true, screen: true, calendar: true, alerts: true })
pure val gValues = grantsValues

pure def sometimesPairedWithPhotoAndNotifications(p: CompanionPairing): bool =
  p.stage == Paired and p.hasPhoto and p.notificationsOn and p.invitedGrants.screen

pure def sometimesPairedAfterAskingAgain(p: CompanionPairing): bool =
  p.stage == Paired and p.askAgainUsed

pure def sometimesAddPhotoLineShown(p: CompanionPairing): bool =
  p.stage == Paired and not(p.hasPhoto) and p.photoNudgeCount == 1

pure val eval_witness_sometimesPairedWithPhotoAndNotifications = (
  ("openInvite", "JOIN42", { call: true, screen: true, calendar: true, alerts: true }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("photoStored", EnclaveRelay),
  ("notificationsAnswered", true, PhoneOs))

pure val eval_witness_sometimesPairedAfterAskingAgain = (
  ("openInvite", "JOIN42", { call: true, screen: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("seniorAnswerJoin", false, SeniorTablet),
  ("askAgain", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipPhoto", CaregiverTap),
  ("skipNotifications", CaregiverTap))

pure val eval_witness_sometimesAddPhotoLineShown = (
  ("openInvite", "JOIN42", { call: true, screen: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipPhoto", CaregiverTap),
  ("skipNotifications", CaregiverTap),
  ("callEndedWithoutPhoto", EnclaveRelay))

pure val eval_witness_canRevokeSession = (
  ("openInvite", "JOIN42", { call: true, screen: false, calendar: false, alerts: false }, EnclaveRelay),
  ("joinCircle", CaregiverTap),
  ("seniorAnswerJoin", true, SeniorTablet),
  ("skipPhoto", CaregiverTap),
  ("skipNotifications", CaregiverTap),
  ("revokeSession", EnclaveRelay))
```
