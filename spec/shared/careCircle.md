# Care Circle: people, access, care plans and a problem at home

Every Grace household revolves around one senior, Margaret, supported by an invitation-only Care Circle: her daughter Susan, the primary caregiver (Admin), and the other people Margaret lets in. Each person's role, photo, independent screen viewing (`canViewScreen`) and screen control (`canControlScreen`) permissions and Companion pairing, the household's care plan, vault mode and two independent default-OFF feature flags — `videoCallingEnabled` (default `false`) and `remoteControlEnabled` (default `false`, requiring `videoCallingEnabled`) — the problems at home that Margaret reported and the alerts sent to Susan's phone live here, and every device reads them from here: the tablet, the Companion and the cloud concierge. Margaret on the tablet (`SeniorOwner`) and the Admin on the Companion (`PrimaryCaregiver`) both invite and remove people, OK spending and read the activity log. Only Margaret moves the household out of `Independent` or raises its care plan. The Companion shows the documents she shared, not her photos, and Grace on the tablet does not use the saved details kept there. Passwords belong to those two only, and the Companion does not offer them yet. This model anchors who may do what for [audit logging](./auditLog.md), [the shared vault](./vaultCrypto.md), [documents](./documentVault.md) and [video calls with screen help](./calling.md). There is no emergency responder and no emergency, 911 or SOS path: when something is wrong at home, Margaret tells Grace and Grace tells Susan.

## Story: Invite and verify members of the senior's care circle

> As a primary caregiver or older adult, I want to invite trusted family members,
> care helpers, and authorized support roles into our private circle, require them
> to accept before gaining access, and revoke anyone cleanly without ever removing
> the senior owner.

### The senior owner always exists and only the senior or primary caregiver may invite

A household starts with an active `SeniorOwner` and an active `PrimaryCaregiver` in `Independent` care mode and `SeniorFull` vault mode, with no problem at home open and no alert sent to Susan. Only `SeniorOwner` or `PrimaryCaregiver` may issue invitations, and no invitation may ever assign a second `SeniorOwner`. An invited member remains pending until accepting under their assigned role. Accepting is not enough to come in: the member then waits for the senior's own yes on her tablet, and only that yes makes them active. Until then, and after a Not now, they hold no permission at all. A member still waiting may withdraw, which marks them revoked. Revoking a member marks them revoked without deleting their historical identity and never removes the `SeniorOwner`.

```quint
type ActorRole = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | CareHelper | ConciergeAgent
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type VaultMode = SeniorFull | SeniorAutofillOnly
type MemberStatus = InvitedMember | WaitingForHerYes | ActiveMember | RevokedMember
type CareAction = ViewDigest | EditCalendar | ManageDocuments | ManagePasswords | ApproveSpend | ViewAuditLog
type Photo = NoPhoto | PhotoRef({ hash: str })
type ScreenPermissionKind = ScreenViewPermission | ScreenControlPermission
type Person = { name: str, photo: Photo, hasCompanion: bool, canViewScreen: bool, canControlScreen: bool, callsHer: str }
type AccessChange = NoAccessChange | AccessChanged({ memberId: str, permission: ScreenPermissionKind, allowed: bool, changedBy: ActorRole, atRevision: int })
type HazardKind = GasSmell | WaterWontStop | SmokeOrSparks
type AlertConcern = HomeProblem | HelpAsked
type Delivery = AlertSending | AlertDelivered | AlertNotDelivered | AlertNoInternet
type SusanAlert = NoAlert | AlertSent({ delivery: Delivery, number: int })
type CareCircle = {
  carePlan: CarePlanMode,
  vaultMode: VaultMode,
  videoCallingEnabled: bool,
  remoteControlEnabled: bool,
  knownIds: Set[str],
  roles: str -> ActorRole,
  statuses: str -> MemberStatus,
  people: str -> Person,
  pendingCaregiverAction: bool,
  managedPlanRequested: bool,
  lastAccessChange: AccessChange,
  seniorVetoCount: int,
  proposedSeniorPhoto: str,
  openProblems: Set[HazardKind],
  alerts: AlertConcern -> SusanAlert,
  alertsSent: int,
  revision: int
}

pure val noPerson: Person = { name: "", photo: NoPhoto, hasCompanion: false, canViewScreen: false, canControlScreen: false, callsHer: "" }

pure val initial: CareCircle = {
  carePlan: Independent,
  vaultMode: SeniorFull,
  videoCallingEnabled: false,
  remoteControlEnabled: false,
  knownIds: Set("senior", "primary"),
  roles: Map().put("senior", SeniorOwner).put("primary", PrimaryCaregiver),
  statuses: Map().put("senior", ActiveMember).put("primary", ActiveMember),
  people: Map()
    .put("senior", { name: "Margaret", photo: NoPhoto, hasCompanion: false, canViewScreen: false, canControlScreen: false, callsHer: "" })
    .put("primary", { name: "Susan", photo: NoPhoto, hasCompanion: false, canViewScreen: false, canControlScreen: false, callsHer: "" }),
  pendingCaregiverAction: false,
  managedPlanRequested: false,
  lastAccessChange: NoAccessChange,
  seniorVetoCount: 0,
  proposedSeniorPhoto: "",
  openProblems: Set(),
  alerts: Map().put(HomeProblem, NoAlert).put(HelpAsked, NoAlert),
  alertsSent: 0,
  revision: 0
}

pure def roleOf(c: CareCircle, memberId: str): ActorRole = c.roles.getOr(memberId, FamilyMember)
pure def statusOf(c: CareCircle, memberId: str): MemberStatus = c.statuses.getOr(memberId, RevokedMember)
pure def personOf(c: CareCircle, memberId: str): Person = c.people.getOr(memberId, noPerson)
pure def isActiveMember(c: CareCircle, memberId: str): bool =
  c.knownIds.contains(memberId) and statusOf(c, memberId) == ActiveMember
pure def mayInviteRole(inviter: ActorRole, targetRole: ActorRole): bool =
  (inviter == SeniorOwner or inviter == PrimaryCaregiver) and targetRole != SeniorOwner

pure def canInviteMember(c: CareCircle, memberId: str, name: str, role: ActorRole, by: ActorRole): bool =
  mayInviteRole(by, role) and memberId != "" and memberId != "senior" and name != "" and not(c.knownIds.contains(memberId))

pure def inviteMember(c: CareCircle, memberId: str, name: str, role: ActorRole, by: ActorRole): CareCircle = {
  ...c,
  knownIds: c.knownIds.union(Set(memberId)),
  roles: c.roles.put(memberId, role),
  statuses: c.statuses.put(memberId, InvitedMember),
  people: c.people.put(memberId, {
    name: name,
    photo: NoPhoto,
    hasCompanion: false,
    canViewScreen: false,
    canControlScreen: false,
    callsHer: ""
  }),
  revision: c.revision + 1
}

pure def canAcceptInvite(c: CareCircle, memberId: str, by: ActorRole): bool =
  c.knownIds.contains(memberId) and statusOf(c, memberId) == InvitedMember and by == roleOf(c, memberId)

pure def acceptInvite(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  statuses: c.statuses.put(memberId, WaitingForHerYes),
  revision: c.revision + 1
}

pure def canAdmitMember(c: CareCircle, memberId: str, by: ActorRole): bool =
  by == SeniorOwner and c.knownIds.contains(memberId) and statusOf(c, memberId) == WaitingForHerYes

pure def admitMember(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  statuses: c.statuses.put(memberId, ActiveMember),
  revision: c.revision + 1
}

pure def canWithdrawJoin(c: CareCircle, memberId: str, by: ActorRole): bool =
  memberId != "senior" and c.knownIds.contains(memberId) and statusOf(c, memberId) == WaitingForHerYes and by == roleOf(c, memberId)

pure def withdrawJoin(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  statuses: c.statuses.put(memberId, RevokedMember),
  revision: c.revision + 1
}

pure def canRevokeMember(c: CareCircle, memberId: str, by: ActorRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and memberId != "senior" and
    c.knownIds.contains(memberId) and roleOf(c, memberId) != SeniorOwner and statusOf(c, memberId) != RevokedMember

pure def revokeMember(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  statuses: c.statuses.put(memberId, RevokedMember),
  revision: c.revision + 1
}

pure def alwaysSeniorOwnerAlwaysExists(c: CareCircle): bool =
  c.knownIds.contains("senior") and roleOf(c, "senior") == SeniorOwner and statusOf(c, "senior") == ActiveMember

pure def alwaysOnlySeniorHoldsOwnerRole(c: CareCircle): bool =
  c.knownIds.forall(id => roleOf(c, id) == SeniorOwner implies id == "senior")

pure def alwaysCountersNonNegative(c: CareCircle): bool =
  c.revision >= 0 and c.seniorVetoCount >= 0 and c.alertsSent >= 0 and
    (c.remoteControlEnabled implies c.videoCallingEnabled)

pure def stepKnownMembersNeverDisappear(before: CareCircle, after: CareCircle): bool =
  before.knownIds.subseteq(after.knownIds) and after.revision >= before.revision

pure def lawOnlyPrimaryOrSeniorInvites(inviter: ActorRole, targetRole: ActorRole): bool =
  mayInviteRole(inviter, targetRole) implies (inviter == SeniorOwner or inviter == PrimaryCaregiver) and targetRole != SeniorOwner

pure def lawOnlyHerYesLetsAMemberIn(c: CareCircle, memberId: str, by: ActorRole): bool =
  not(isActiveMember(acceptInvite(c, memberId, by), memberId)) and
    (canAdmitMember(c, memberId, by) implies by == SeniorOwner and not(isActiveMember(c, memberId)))

pure def sometimesMemberInvitedAndAccepted(c: CareCircle): bool = isActiveMember(c, "editor1")
pure def sometimesMemberRevoked(c: CareCircle): bool =
  c.knownIds.contains("editor1") and statusOf(c, "editor1") == RevokedMember
```

## Story: Enforce role permissions and senior autonomy veto

> As an older adult, I want every circle role limited to its proper permissions,
> revoked members immediately stripped of access, and my own veto to override
> pending caregiver actions.

### Role permissions exclude revoked members, restrict passwords strictly to senior and Admin, and bar the concierge from documents, passwords or spend control

Active members hold only the permissions granted to their `ActorRole`. `SeniorOwner` and Admin (`PrimaryCaregiver`) may perform all household coordination actions, including managing documents (`ManageDocuments`), managing household passwords (`ManagePasswords`), approving spending limits (`ApproveSpend`), and viewing the activity/audit log (`ViewAuditLog`). `CaregiverEditor` may view the digest, edit the calendar and manage documents (`ManageDocuments`), and may never access passwords (`ManagePasswords`), approve spending limits, or export the full audit log. `CareHelper` (nurse caregiver) may view scoped digests and manage reminders/calendar (`EditCalendar`), and is strictly barred from `ManageDocuments`, `ManagePasswords`, `ApproveSpend`, and `ViewAuditLog`. `FamilyMember` may view scoped digests only. `ConciergeAgent` holds no standing circle permission and is strictly barred from documents, passwords and spend approval. A member who is revoked, merely invited or still waiting for the senior's yes holds zero permissions. Screen viewing and screen control are independent per-member booleans, not circle role permissions.

```quint
pure def roleAllowsAction(role: ActorRole, careAction: CareAction): bool =
  match role {
    | SeniorOwner => true
    | PrimaryCaregiver => true
    | CaregiverEditor =>
      careAction == ViewDigest or careAction == EditCalendar or careAction == ManageDocuments
    | FamilyMember => careAction == ViewDigest
    | CareHelper => careAction == ViewDigest or careAction == EditCalendar
    | ConciergeAgent => false
  }

pure def hasPermission(c: CareCircle, memberId: str, careAction: CareAction): bool =
  isActiveMember(c, memberId) and roleAllowsAction(roleOf(c, memberId), careAction)

pure def alwaysRevokedMemberHoldsNoPermissions(c: CareCircle): bool =
  c.knownIds.forall(id =>
    statusOf(c, id) == RevokedMember implies
      not(hasPermission(c, id, ViewDigest)) and
      not(hasPermission(c, id, EditCalendar)) and
      not(hasPermission(c, id, ManageDocuments)) and
      not(hasPermission(c, id, ManagePasswords)) and
      not(hasPermission(c, id, ApproveSpend)) and
      not(hasPermission(c, id, ViewAuditLog)))

pure def lawConciergeNeverManagesVaultOrSpend(c: CareCircle, memberId: str): bool =
  roleOf(c, memberId) == ConciergeAgent implies
    not(hasPermission(c, memberId, ManageDocuments)) and
    not(hasPermission(c, memberId, ManagePasswords)) and
    not(hasPermission(c, memberId, ApproveSpend))

pure def lawOnlyAdminCompanionAccessesPasswords(c: CareCircle, memberId: str): bool =
  hasPermission(c, memberId, ManagePasswords) implies
    (roleOf(c, memberId) == SeniorOwner or roleOf(c, memberId) == PrimaryCaregiver)
```

### The senior owner can always veto a pending caregiver action

When a `PrimaryCaregiver` or `CaregiverEditor` stages a household schedule or routine change for the senior, the `SeniorOwner` may veto it immediately, clearing the pending action and recording the veto in the circle history.

```quint
pure def canProposeCaregiverAction(c: CareCircle, by: ActorRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and not(c.pendingCaregiverAction)

pure def proposeCaregiverAction(c: CareCircle, by: ActorRole): CareCircle = {
  ...c,
  pendingCaregiverAction: true,
  revision: c.revision + 1
}

pure def canSeniorVetoAction(c: CareCircle, by: ActorRole): bool =
  by == SeniorOwner and c.pendingCaregiverAction

pure def seniorVetoAction(c: CareCircle, by: ActorRole): CareCircle = {
  ...c,
  pendingCaregiverAction: false,
  seniorVetoCount: c.seniorVetoCount + 1,
  revision: c.revision + 1
}

pure def stepSeniorVetoOverridesCaregiverAction(before: CareCircle, via: str, after: CareCircle): bool =
  via == "seniorVetoAction" implies not(after.pendingCaregiverAction) and after.seniorVetoCount == before.seniorVetoCount + 1

pure def sometimesSeniorVetoedCaregiver(c: CareCircle): bool = c.seniorVetoCount > 0
```

## Story: Change care plan mode and vault protection mode with proper authority

> As an older adult and primary caregiver, we want to adjust between Independent,
> Collaborative, and ManagedMemorySupport care modes and enable anti-scam
> SeniorAutofillOnly vault mode only with proper authority.

### Moving out of Independent mode requires the senior owner while Collaborative or ManagedMemorySupport allows primary caregiver adjustments

While a household is in `Independent` mode, only the `SeniorOwner` may transition the `CarePlanMode` or change the `VaultMode`. Once the senior has moved the household into `Collaborative` or `ManagedMemorySupport`, the `PrimaryCaregiver` may lower the care plan mode at once or toggle between `SeniorFull` and `SeniorAutofillOnly` anti-scam vault custody, but only the `SeniorOwner` raises it. No other role may alter household care or vault modes.

```quint
pure def planRank(plan: CarePlanMode): int =
  match plan {
    | Independent => 0
    | Collaborative => 1
    | ManagedMemorySupport => 2
  }

pure def canChangeCarePlanMode(c: CareCircle, targetPlan: CarePlanMode, by: ActorRole): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan != Independent and planRank(targetPlan) < planRank(c.carePlan))) and
    targetPlan != c.carePlan

pure def changeCarePlanMode(c: CareCircle, targetPlan: CarePlanMode, by: ActorRole): CareCircle = {
  ...c,
  carePlan: targetPlan,
  managedPlanRequested: false,
  revision: c.revision + 1
}

pure def canSetVaultMode(c: CareCircle, targetVaultMode: VaultMode, by: ActorRole): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan != Independent)) and targetVaultMode != c.vaultMode

pure def setVaultMode(c: CareCircle, targetVaultMode: VaultMode, by: ActorRole): CareCircle = {
  ...c,
  vaultMode: targetVaultMode,
  revision: c.revision + 1
}

pure def lawModeTransitionsRequireAuthority(c: CareCircle, targetPlan: CarePlanMode, by: ActorRole): bool =
  canChangeCarePlanMode(c, targetPlan, by) implies
    (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan != Independent))

pure def sometimesManagedMemoryAndAutofillOnly(c: CareCircle): bool =
  c.carePlan == ManagedMemorySupport and c.vaultMode == SeniorAutofillOnly

pure val memberIdValues = Set("", "senior", "primary", "editor1", "family1", "helper1")
pure val cValues = Set(
  initial,
  changeCarePlanMode(initial, Collaborative, SeniorOwner),
  inviteMember(initial, "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  acceptInvite(inviteMember(initial, "editor1", "Ed", CaregiverEditor, PrimaryCaregiver), "editor1", CaregiverEditor),
  inviteMember(initial, "helper1", "Desk", ConciergeAgent, PrimaryCaregiver)
)
pure val eval_witness_sometimesMemberInvitedAndAccepted = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("admitMember", "editor1", SeniorOwner)
)
pure val eval_witness_canWithdrawJoin = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("withdrawJoin", "editor1", CaregiverEditor)
)
pure val eval_witness_sometimesMemberRevoked = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("revokeMember", "editor1", PrimaryCaregiver)
)
pure val eval_witness_sometimesManagedMemoryAndAutofillOnly = (
  ("changeCarePlanMode", ManagedMemorySupport, SeniorOwner),
  ("setVaultMode", SeniorAutofillOnly, PrimaryCaregiver)
)
pure val eval_witness_sometimesSeniorVetoedCaregiver = (
  ("proposeCaregiverAction", PrimaryCaregiver),
  ("seniorVetoAction", SeniorOwner)
)
```

### Raising the care plan to Managed needs the senior's own yes

The primary caregiver may ask, while the household is `Collaborative`, to raise the plan to `ManagedMemorySupport`; the request waits for the senior, who raises the plan herself or says "Not now". No one but the senior can move the household into `ManagedMemorySupport`.

```quint
pure def canRequestManagedPlan(c: CareCircle, by: ActorRole): bool =
  by == PrimaryCaregiver and c.carePlan == Collaborative and not(c.managedPlanRequested)

pure def requestManagedPlan(c: CareCircle, by: ActorRole): CareCircle = {
  ...c,
  managedPlanRequested: true,
  revision: c.revision + 1
}

pure def canDeclineManagedPlan(c: CareCircle, by: ActorRole): bool =
  by == SeniorOwner and c.managedPlanRequested

pure def declineManagedPlan(c: CareCircle, by: ActorRole): CareCircle = {
  ...c,
  managedPlanRequested: false,
  revision: c.revision + 1
}

pure def lawManagedPlanOnlyAfterSeniorYes(c: CareCircle, by: ActorRole): bool =
  canChangeCarePlanMode(c, ManagedMemorySupport, by) implies by == SeniorOwner

pure def sometimesManagedPlanRequested(c: CareCircle): bool = c.managedPlanRequested

pure val eval_witness_sometimesManagedPlanRequested = (
  ("changeCarePlanMode", Collaborative, SeniorOwner),
  ("requestManagedPlan", PrimaryCaregiver)
)
pure val eval_witness_canDeclineManagedPlan = (
  ("changeCarePlanMode", Collaborative, SeniorOwner),
  ("requestManagedPlan", PrimaryCaregiver),
  ("declineManagedPlan", SeniorOwner)
)
```

### Each care plan has one short name

People see the care plans in the prototype's plain labels — **"On her own"** (`Independent`), **"With her OK"** (`Collaborative`), and **"Without waiting"** (`ManagedMemorySupport`) — shown with their meaning only on Margaret's page in the Companion.

```quint
pure def carePlanName(plan: CarePlanMode): str =
  match plan {
    | Independent => "On her own"
    | Collaborative => "With her OK"
    | ManagedMemorySupport => "Without waiting"
  }
```

## Story: Choose who can call me, view my screen, and control my screen independently

> As an older adult, I want each person in my circle shown with their name and
> photo, callable only when video calling is enabled and they have the Companion,
> and governed by two separate switches — "Can see my screen" and "Can control
> my screen" (both off by default) — so granting screen viewing never grants
> screen control, and both video calling and screen control stay hidden and
> disabled whenever `videoCallingEnabled` is off.

### Every person starts with both screen viewing and screen control off, and the feature flag defaults to off

Every invited person gets a name, no photo yet, no Companion yet, `canViewScreen: false`, and `canControlScreen: false`. Both `videoCallingEnabled` and `remoteControlEnabled` default to `false`, with `remoteControlEnabled implies videoCallingEnabled` (`effectiveRemoteControl = videoCallingEnabled and remoteControlEnabled`). While `videoCallingEnabled` is `false`, video calling and remote screen control are hidden and disabled on both tablet and Companion. While `remoteControlEnabled` is `false` (even when `videoCallingEnabled` is `true`), both `Can see my/her screen` and `Can control my/her screen` switches stay hidden and disabled.

```quint
pure def effectiveRemoteControl(c: CareCircle): bool =
  c.videoCallingEnabled and c.remoteControlEnabled

pure def canSetVideoCallingEnabled(c: CareCircle, on: bool, by: ActorRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and on != c.videoCallingEnabled

pure def setVideoCallingEnabled(c: CareCircle, on: bool, by: ActorRole): CareCircle = {
  ...c,
  videoCallingEnabled: on,
  remoteControlEnabled: if (on) c.remoteControlEnabled else false,
  revision: c.revision + 1
}

pure def canSetRemoteControlEnabled(c: CareCircle, on: bool, by: ActorRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and on != c.remoteControlEnabled and
    (on implies c.videoCallingEnabled)

pure def setRemoteControlEnabled(c: CareCircle, on: bool, by: ActorRole): CareCircle = {
  ...c,
  remoteControlEnabled: on,
  revision: c.revision + 1
}

pure def effectiveCanViewScreen(c: CareCircle, memberId: str): bool =
  effectiveRemoteControl(c) and memberId != "senior" and isActiveMember(c, memberId) and
    roleOf(c, memberId) != ConciergeAgent and personOf(c, memberId).canViewScreen

pure def effectiveCanControlScreen(c: CareCircle, memberId: str): bool =
  effectiveRemoteControl(c) and memberId != "senior" and isActiveMember(c, memberId) and
    roleOf(c, memberId) != ConciergeAgent and personOf(c, memberId).canControlScreen

pure def lawInvitedAccessDefaultsOff(c: CareCircle, memberId: str, name: str, role: ActorRole, by: ActorRole): bool =
  canInviteMember(c, memberId, name, role, by) implies
    not(personOf(inviteMember(c, memberId, name, role, by), memberId).canViewScreen) and
      not(personOf(inviteMember(c, memberId, name, role, by), memberId).canControlScreen) and
      personOf(inviteMember(c, memberId, name, role, by), memberId).photo == NoPhoto and
      not(personOf(inviteMember(c, memberId, name, role, by), memberId).hasCompanion)
```

### A person is callable only when video calling is enabled, active, paired with the Companion, and not the concierge

A person pairs their own Companion once they are an active member. Only when `videoCallingEnabled` is `true` can an active member other than the senior who has paired the Companion, and who is not the concierge, be called or call the tablet.

```quint
pure def callable(c: CareCircle, memberId: str): bool =
  c.videoCallingEnabled and memberId != "senior" and isActiveMember(c, memberId) and
    personOf(c, memberId).hasCompanion and roleOf(c, memberId) != ConciergeAgent

pure def canPairCompanion(c: CareCircle, memberId: str, by: ActorRole): bool =
  memberId != "senior" and isActiveMember(c, memberId) and by == roleOf(c, memberId) and
    not(personOf(c, memberId).hasCompanion)

pure def pairCompanion(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), hasCompanion: true }),
  revision: c.revision + 1
}

pure def lawRevokedMemberIsNeverCallable(c: CareCircle, memberId: str): bool =
  statusOf(c, memberId) != ActiveMember implies not(callable(c, memberId))

pure def lawVideoCallingDisabledBlocksCallingAndControl(c: CareCircle, memberId: str, by: ActorRole): bool =
  not(c.videoCallingEnabled) implies
    not(callable(c, memberId)) and
      not(effectiveRemoteControl(c)) and
      not(canSetRemoteControlEnabled(c, true, by)) and
      not(effectiveCanViewScreen(c, memberId)) and
      not(effectiveCanControlScreen(c, memberId)) and
      not(canSetScreenView(c, memberId, true, by)) and
      not(canSetScreenControl(c, memberId, true, by))

pure def lawRemoteControlDisabledBlocksScreenAccess(c: CareCircle, memberId: str, by: ActorRole): bool =
  not(effectiveRemoteControl(c)) implies
    not(effectiveCanViewScreen(c, memberId)) and
      not(effectiveCanControlScreen(c, memberId)) and
      not(canSetScreenView(c, memberId, true, by)) and
      not(canSetScreenControl(c, memberId, true, by))

pure def sometimesSomeoneCallable(c: CareCircle): bool = callable(c, "editor1")

pure val eval_witness_sometimesSomeoneCallable = (
  ("setVideoCallingEnabled", true, PrimaryCaregiver),
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("admitMember", "editor1", SeniorOwner),
  ("pairCompanion", "editor1", CaregiverEditor)
)
```

### Only the senior, or the primary caregiver under the Managed care plan, toggles screen viewing or screen control independently, and every change is announced

The senior toggles anyone's `canViewScreen` or `canControlScreen` independently; under `ManagedMemorySupport` the primary caregiver may too. Nobody else can, nobody can change the senior's own entry, and the concierge never holds either permission. Enabling either `canViewScreen` or `canControlScreen` is additionally blocked while `effectiveRemoteControl(c)` (`videoCallingEnabled and remoteControlEnabled`) is `false`. Granting or revoking `canViewScreen` never changes `canControlScreen`, and granting or revoking `canControlScreen` never changes `canViewScreen`. Every change records which permission changed and to what, at that revision, so the senior and the other helpers are told.

```quint
pure def maySetAccess(c: CareCircle, by: ActorRole): bool =
  by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan == ManagedMemorySupport)

pure def canSetScreenView(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): bool =
  maySetAccess(c, by) and memberId != "senior" and c.knownIds.contains(memberId) and
    statusOf(c, memberId) != RevokedMember and
    roleOf(c, memberId) != ConciergeAgent and
    (allowed implies effectiveRemoteControl(c)) and
    personOf(c, memberId).canViewScreen != allowed

pure def setScreenView(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), canViewScreen: allowed }),
  lastAccessChange: AccessChanged({
    memberId: memberId, permission: ScreenViewPermission, allowed: allowed, changedBy: by, atRevision: c.revision + 1
  }),
  revision: c.revision + 1
}

pure def canSetScreenControl(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): bool =
  maySetAccess(c, by) and memberId != "senior" and c.knownIds.contains(memberId) and
    statusOf(c, memberId) != RevokedMember and
    roleOf(c, memberId) != ConciergeAgent and
    (allowed implies effectiveRemoteControl(c)) and
    personOf(c, memberId).canControlScreen != allowed

pure def setScreenControl(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), canControlScreen: allowed }),
  lastAccessChange: AccessChanged({
    memberId: memberId, permission: ScreenControlPermission, allowed: allowed, changedBy: by, atRevision: c.revision + 1
  }),
  revision: c.revision + 1
}

pure def alwaysConciergeHasNoScreenPermissions(c: CareCircle): bool =
  c.knownIds.forall(id =>
    roleOf(c, id) == ConciergeAgent implies
      not(personOf(c, id).canViewScreen) and not(personOf(c, id).canControlScreen))

pure def lawAccessChangeBySeniorOrManagedPrimary(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): bool =
  (canSetScreenView(c, memberId, allowed, by) or canSetScreenControl(c, memberId, allowed, by)) implies
    (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan == ManagedMemorySupport))

pure def lawScreenViewNeverImpliesControl(c: CareCircle, memberId: str, allowed: bool, by: ActorRole): bool =
  (canSetScreenView(c, memberId, allowed, by) implies
    personOf(setScreenView(c, memberId, allowed, by), memberId).canControlScreen == personOf(c, memberId).canControlScreen) and
  (canSetScreenControl(c, memberId, allowed, by) implies
    personOf(setScreenControl(c, memberId, allowed, by), memberId).canViewScreen == personOf(c, memberId).canViewScreen)

pure def stepAccessChangeAnnounced(before: CareCircle, via: str, after: CareCircle): bool = {
  val change = after.lastAccessChange
  val isAccessStep = via == "setScreenView" or via == "setScreenControl"
  isAccessStep implies
    (match change {
      | AccessChanged(x) =>
        x.atRevision == after.revision and
          (if (x.permission == ScreenViewPermission)
            personOf(after, x.memberId).canViewScreen == x.allowed
          else
            personOf(after, x.memberId).canControlScreen == x.allowed)
      | NoAccessChange => false
    })
}

pure def sometimesScreenViewWithoutControl(c: CareCircle): bool =
  personOf(c, "editor1").canViewScreen and not(personOf(c, "editor1").canControlScreen)

pure def sometimesAccessRaisedBySenior(c: CareCircle): bool =
  personOf(c, "editor1").canControlScreen

pure val eval_witness_sometimesScreenViewWithoutControl = (
  ("setVideoCallingEnabled", true, SeniorOwner),
  ("setRemoteControlEnabled", true, SeniorOwner),
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("setScreenView", "editor1", true, SeniorOwner)
)

pure val eval_witness_sometimesAccessRaisedBySenior = (
  ("setVideoCallingEnabled", true, SeniorOwner),
  ("setRemoteControlEnabled", true, SeniorOwner),
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("setScreenControl", "editor1", true, SeniorOwner)
)
```

## Story: Set my calling photo

> As a caregiver, I want to take the photo my mother sees when I call, and see
> it saved only once Grace has really stored it. As Susan, I want to offer a
> good photo of my mother for her calling photo, which she uses only if she says yes
> on her tablet.

Adding a photo from the Companion, one's own or one offered for the senior, is not offered yet: the phone does not send the picture itself.

### A calling photo changes only from that person's own confirmed upload

Each active member sets only their own photo, and only after the enclave has stored it and returned its hash; the circle then holds that hash, which every device shows by.

```quint
pure def canSetPhoto(c: CareCircle, memberId: str, hash: str, by: ActorRole): bool =
  isActiveMember(c, memberId) and by == roleOf(c, memberId) and hash != "" and
    personOf(c, memberId).photo != PhotoRef({ hash: hash })

pure def setPhoto(c: CareCircle, memberId: str, hash: str, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), photo: PhotoRef({ hash: hash }) }),
  revision: c.revision + 1
}

pure def lawPhotoOnlyByItsOwner(c: CareCircle, memberId: str, hash: str, by: ActorRole): bool =
  canSetPhoto(c, memberId, hash, by) implies by == roleOf(c, memberId) and isActiveMember(c, memberId)

pure def sometimesPhotoSaved(c: CareCircle): bool = personOf(c, "primary").photo != NoPhoto

pure val hashValues = Set("", "a1b2", "c3d4")
pure val nameValues = Set("", "Ed", "David")
pure val eval_witness_sometimesPhotoSaved = ("setPhoto", "primary", "a1b2", PrimaryCaregiver)
```

### Margaret's photo changes only by her own upload or her yes to the photo Susan offered

The primary caregiver may offer a stored photo of the senior. It waits on the tablet, "Use this photo of you?", until the senior taps Use, which makes it her photo, or Not now, which drops it. Nothing else changes her photo but her own upload.

```quint
pure def photoOf(c: CareCircle, memberId: str): Photo = personOf(c, memberId).photo

pure def canOfferSeniorPhoto(c: CareCircle, hash: str, by: ActorRole): bool =
  by == PrimaryCaregiver and isActiveMember(c, "primary") and hash != "" and hash != c.proposedSeniorPhoto

pure def offerSeniorPhoto(c: CareCircle, hash: str, by: ActorRole): CareCircle =
  { ...c, proposedSeniorPhoto: hash, revision: c.revision + 1 }

pure def canAnswerSeniorPhoto(c: CareCircle, use: bool, by: ActorRole): bool =
  by == SeniorOwner and c.proposedSeniorPhoto != ""

pure def answerSeniorPhoto(c: CareCircle, use: bool, by: ActorRole): CareCircle = {
  ...c,
  people: if (use) c.people.put("senior", { ...personOf(c, "senior"), photo: PhotoRef({ hash: c.proposedSeniorPhoto }) }) else c.people,
  proposedSeniorPhoto: "",
  revision: c.revision + 1
}

pure def stepSeniorPhotoOnlyByHerOrHerYes(before: CareCircle, via: str, after: CareCircle): bool =
  photoOf(after, "senior") != photoOf(before, "senior") implies
    (via == "setPhoto" or (via == "answerSeniorPhoto" and photoOf(after, "senior") == PhotoRef({ hash: before.proposedSeniorPhoto })))

pure def sometimesSeniorUsedOfferedPhoto(c: CareCircle): bool =
  photoOf(c, "senior") == PhotoRef({ hash: "c3d4" })

pure val eval_witness_sometimesSeniorUsedOfferedPhoto = (
  ("offerSeniorPhoto", "c3d4", PrimaryCaregiver),
  ("answerSeniorPhoto", true, SeniorOwner)
)
```

## Story: Choose what my phone calls her

> As a caregiver, I want my Companion to call my mother what I call her, Mom,
> Margaret, Grandma or my own word, chosen once when I pair, and her first name
> until I choose.

### Each helper's phone calls her by the word that helper chose, or by her first name

Each active member who is not the senior chooses their own word for her. Until they do, their phone uses her name as the circle holds it, which is her first name: every person's name in the circle is the first name they go by, the name under their face. Her full name appears only on her page.

```quint
pure def callsHerFor(c: CareCircle, memberId: str): str =
  if (personOf(c, memberId).callsHer == "") personOf(c, "senior").name else personOf(c, memberId).callsHer

pure def canChooseCallsHer(c: CareCircle, memberId: str, word: str, by: ActorRole): bool =
  memberId != "senior" and isActiveMember(c, memberId) and by == roleOf(c, memberId) and word != "" and
    word != personOf(c, memberId).callsHer

pure def chooseCallsHer(c: CareCircle, memberId: str, word: str, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), callsHer: word }),
  revision: c.revision + 1
}

pure def alwaysSeniorHasAName(c: CareCircle): bool = personOf(c, "senior").name != ""

pure def lawCallsHerIsNeverBlank(c: CareCircle, memberId: str): bool =
  personOf(c, "senior").name != "" implies callsHerFor(c, memberId) != ""

pure def sometimesHelperCallsHerMom(c: CareCircle): bool = callsHerFor(c, "primary") == "Mom"

pure val wordValues = Set("", "Mom", "Grandma")
pure val eval_witness_sometimesHelperCallsHerMom = ("chooseCallsHer", "primary", "Mom", PrimaryCaregiver)
```

## Story: Keep my phone quiet between the hours I choose

> As Susan, I want quiet hours to hold the smaller alerts from the time I choose
> to the time I choose, in the time zone I live in, and every alert to come as
> usual the rest of the day.

### Quiet hours run from the start time up to the end time, across midnight when they start later than they end

Quiet hours are quiet only while they are turned on and the clock is between the two times. The start minute is quiet and the end minute is not. When the start is later in the day than the end, they run through midnight. When both times are the same, the whole day is quiet. Until the caregiver chooses other times they run from 10 pm to 7 am.

```quint
pure val quietFromDefaultMin: int = 1320
pure val quietToDefaultMin: int = 420

pure def quietNow(on: bool, fromMin: int, toMin: int, nowMin: int): bool =
  on and
    (if (fromMin == toMin) true
    else if (fromMin < toMin) fromMin <= nowMin and nowMin < toMin
    else fromMin <= nowMin or nowMin < toMin)

pure def lawQuietHoursStartAndEndOnTime(fromMin: int, toMin: int): bool =
  fromMin != toMin implies (quietNow(true, fromMin, toMin, fromMin) and not(quietNow(true, fromMin, toMin, toMin)))

pure def lawTheRestOfTheDayIsNotQuiet(fromMin: int, toMin: int, nowMin: int): bool =
  not(quietNow(false, fromMin, toMin, nowMin)) and
    (fromMin != toMin implies (quietNow(true, fromMin, toMin, nowMin) iff not(quietNow(true, toMin, fromMin, nowMin))))

pure val fromMinValues = Set(0, 420, 1320)
pure val toMinValues = Set(0, 420, 1320)
pure val nowMinValues = Set(0, 419, 420, 540, 1319, 1320, 1380)
```

## Story: Tell Susan something is wrong at home

> As an older adult, when I smell gas, the water won't stop or I see smoke or
> sparks, I want to tell Grace on any screen, or tap "Report a problem at home"
> at the foot of Services and choose "Gas smell", "Water won't stop" or "Smoke
> or sparks", and have Susan told at once. Grace answers with one fixed line:
> "If you smell gas or smoke, leave the house now. I'm letting Susan know."
> Only when Susan's phone confirms it got the alert does Grace say "Susan has
> your message."; if it does not, Grace says "I couldn't reach Susan. Please
> call her from a phone." If the tablet has no internet, Grace says at once "I
> can't reach Susan without the internet. Please call her from a phone." and
> sends the alert again when the internet is back. When I tell Grace I fell or
> need help, Susan's phone is alerted the same way, after Grace's line "I can't
> call for help from this tablet. Please use your phone now. I'm letting Susan
> know.", and the same words follow. Nothing says anyone is coming, nothing
> dials a number, and Grace's words are her reply to me, shown in the notice
> slot when I am on another screen, never on a card. If I report a second
> problem while one is open, both stay open. While a problem is open, visits at
> home are paused, except the plumber's for water that won't stop and the
> electrician's for smoke or sparks, which go on because they fix it, as long
> as every open problem is one their trade fixes; a gas smell pauses every
> visit, and Services reads "home paused". On Susan's phone the row names me by
> the word she chose for me, as in "Mom reported a gas smell · 9:41 am" with
> "Video call Mom" when video calling is enabled (or calling her phone when
> video calling is off) when she calls me Mom. When it is dealt with, I tell Grace
> so, as in "Grace, the water's fixed", or Susan closes it from that row on
> her phone.

### Only the senior's tablet reports a problem at home, it is never refused to her, a second report keeps the first open, and each report alerts Susan's phone

A report comes only from the senior's own words or tap on the tablet, and it is never refused to her, whatever state the circle is in, a problem already open included. No one else's report is accepted. It adds its problem to the problems already open, so a second report never replaces the first, gets the next alert number, and starts an alert to the primary caregiver's phone that is sending until that phone confirms it. A problem is open exactly while its alert to Susan stands, and every alert sent carries a number between 1 and the number of alerts sent.

```quint
pure def alertOf(c: CareCircle, concern: AlertConcern): SusanAlert = c.alerts.getOr(concern, NoAlert)

pure def deliveryOf(a: SusanAlert): Delivery =
  match a {
    | AlertSent(x) => x.delivery
    | NoAlert => AlertNotDelivered
  }

pure def alertNumberOf(a: SusanAlert): int =
  match a {
    | AlertSent(x) => x.number
    | NoAlert => 0
  }

pure def homePaused(c: CareCircle): bool = c.openProblems.size() > 0

pure def sendAlert(concern: AlertConcern, c: CareCircle): CareCircle = {
  ...c,
  alerts: c.alerts.put(concern, AlertSent({ delivery: AlertSending, number: c.alertsSent + 1 })),
  alertsSent: c.alertsSent + 1,
  revision: c.revision + 1
}

pure def canReportHomeHazard(c: CareCircle, kind: HazardKind, by: ActorRole): bool = by == SeniorOwner

pure def reportHomeHazard(c: CareCircle, kind: HazardKind, by: ActorRole): CareCircle =
  { ...sendAlert(HomeProblem, c), openProblems: c.openProblems.union(Set(kind)) }

pure def alwaysAlertsNumbered(c: CareCircle): bool =
  Set(HomeProblem, HelpAsked).forall(concern =>
    alertOf(c, concern) == NoAlert or
      (alertNumberOf(alertOf(c, concern)) >= 1 and alertNumberOf(alertOf(c, concern)) <= c.alertsSent))

pure def alwaysOpenProblemHasItsAlert(c: CareCircle): bool =
  homePaused(c) iff alertOf(c, HomeProblem) != NoAlert

pure def stepReportStartsSusansAlert(before: CareCircle, via: str, after: CareCircle): bool =
  via == "reportHomeHazard" implies
    deliveryOf(alertOf(after, HomeProblem)) == AlertSending and
      alertNumberOf(alertOf(after, HomeProblem)) == before.alertsSent + 1 and
      before.openProblems.subseteq(after.openProblems) and homePaused(after)

pure def lawOnlyTheSeniorReportsAProblemAtHome(c: CareCircle, kind: HazardKind): bool =
  canReportHomeHazard(c, kind, SeniorOwner) and
    Set(PrimaryCaregiver, CaregiverEditor, FamilyMember, CareHelper, ConciergeAgent).forall(r => not(canReportHomeHazard(c, kind, r)))

pure def sometimesHomePaused(c: CareCircle): bool = homePaused(c) and deliveryOf(alertOf(c, HomeProblem)) == AlertSending

pure def sometimesTwoProblemsOpen(c: CareCircle): bool = c.openProblems.size() >= 2

pure val eval_witness_sometimesTwoProblemsOpen = (
  ("reportHomeHazard", GasSmell, SeniorOwner),
  ("reportHomeHazard", WaterWontStop, SeniorOwner)
)
```

### A fall or a call for help alerts Susan's phone the same way

When Margaret tells Grace she fell or needs help, the [guardrails](../platform/nonSamdGuardrails.md) answer with their fixed line and the tablet asks the care circle to alert the primary caregiver's phone. Only the senior's tablet asks, it is never refused to her, and the alert gets the next number and is sending until that phone confirms it, exactly as for a problem at home. It pauses no visit.

```quint
pure def canAskSusanForHelp(c: CareCircle, by: ActorRole): bool = by == SeniorOwner

pure def askSusanForHelp(c: CareCircle, by: ActorRole): CareCircle = sendAlert(HelpAsked, c)

pure def stepHelpStartsSusansAlert(before: CareCircle, via: str, after: CareCircle): bool =
  via == "askSusanForHelp" implies
    deliveryOf(alertOf(after, HelpAsked)) == AlertSending and
      alertNumberOf(alertOf(after, HelpAsked)) == before.alertsSent + 1 and
      after.openProblems.subseteq(before.openProblems) and before.openProblems.subseteq(after.openProblems)

pure def lawOnlyTheSeniorAsksSusanForHelp(c: CareCircle): bool =
  canAskSusanForHelp(c, SeniorOwner) and
    Set(PrimaryCaregiver, CaregiverEditor, FamilyMember, CareHelper, ConciergeAgent).forall(r => not(canAskSusanForHelp(c, r)))

pure def sometimesSusanHasTheHelpAlert(c: CareCircle): bool = deliveryOf(alertOf(c, HelpAsked)) == AlertDelivered and alertOf(c, HelpAsked) != NoAlert

pure val eval_witness_sometimesSusanHasTheHelpAlert = (
  ("askSusanForHelp", SeniorOwner),
  ("confirmSusanAlert", HelpAsked, 1, PrimaryCaregiver)
)
```

### Grace says Susan has the message only after Susan's phone confirms it, says she could not reach her otherwise, and says at once when there is no internet

What Grace says follows each alert. While it is sending, her first line: for a problem at home that she is letting Susan know and to leave if there is gas or smoke; for a fall or a call for help that the tablet can't call for help and to use the phone. Once the primary caregiver's phone confirms the alert with this very number, that Susan has the message: the Companion sends that confirmation as its delivery receipt, when the push reaches the phone, before she opens it; once the tablet's wait for that confirmation runs out, that she could not reach Susan; when the tablet finds it has no internet while the alert is sending, at once that she can't reach Susan without the internet, and when the internet is back the alert is sending again under the same number. The tablet waits 60 seconds for the confirmation. A late confirmation still counts. Nothing but that confirmation makes an alert delivered. These lines are Grace's reply to Margaret; on any other screen they show in the one [notice slot](../app/notices.md), never on a card.

```quint
type AlertLine = NoAlertLine | LeaveNowTellingSusan | UseYourPhoneTellingSusan | SusanHasYourMessage | CouldNotReachSusan | NoInternetCallSusan

pure val susanAlertWaitSec: int = 60

pure def alertLine(concern: AlertConcern, a: SusanAlert): AlertLine =
  match a {
    | NoAlert => NoAlertLine
    | AlertSent(x) =>
      if (x.delivery == AlertDelivered) SusanHasYourMessage
      else if (x.delivery == AlertNotDelivered) CouldNotReachSusan
      else if (x.delivery == AlertNoInternet) NoInternetCallSusan
      else if (concern == HomeProblem) LeaveNowTellingSusan
      else UseYourPhoneTellingSusan
  }

pure def withDelivery(a: SusanAlert, delivery: Delivery): SusanAlert =
  match a {
    | AlertSent(x) => AlertSent({ ...x, delivery: delivery })
    | NoAlert => NoAlert
  }

pure def deliver(concern: AlertConcern, c: CareCircle, delivery: Delivery): CareCircle =
  { ...c, alerts: c.alerts.put(concern, withDelivery(alertOf(c, concern), delivery)), revision: c.revision + 1 }

pure def canConfirmSusanAlert(c: CareCircle, concern: AlertConcern, number: int, by: ActorRole): bool =
  by == PrimaryCaregiver and alertOf(c, concern) != NoAlert and alertNumberOf(alertOf(c, concern)) == number and
    deliveryOf(alertOf(c, concern)) != AlertDelivered

pure def confirmSusanAlert(c: CareCircle, concern: AlertConcern, number: int, by: ActorRole): CareCircle =
  deliver(concern, c, AlertDelivered)

pure def canSusanAlertTimedOut(c: CareCircle, concern: AlertConcern, by: ActorRole): bool =
  by == SeniorOwner and alertOf(c, concern) != NoAlert and deliveryOf(alertOf(c, concern)) == AlertSending

pure def susanAlertTimedOut(c: CareCircle, concern: AlertConcern, by: ActorRole): CareCircle =
  deliver(concern, c, AlertNotDelivered)

pure def canSusanAlertOffline(c: CareCircle, concern: AlertConcern, by: ActorRole): bool =
  by == SeniorOwner and alertOf(c, concern) != NoAlert and deliveryOf(alertOf(c, concern)) == AlertSending

pure def susanAlertOffline(c: CareCircle, concern: AlertConcern, by: ActorRole): CareCircle =
  deliver(concern, c, AlertNoInternet)

pure def canSusanAlertBackOnline(c: CareCircle, concern: AlertConcern, by: ActorRole): bool =
  by == SeniorOwner and alertOf(c, concern) != NoAlert and deliveryOf(alertOf(c, concern)) == AlertNoInternet

pure def susanAlertBackOnline(c: CareCircle, concern: AlertConcern, by: ActorRole): CareCircle =
  deliver(concern, c, AlertSending)

pure def stepDeliveredOnlyFromSusansPhone(before: CareCircle, via: str, after: CareCircle): bool =
  Set(HomeProblem, HelpAsked).forall(concern =>
    (deliveryOf(alertOf(after, concern)) == AlertDelivered and alertOf(after, concern) != NoAlert and
      alertOf(after, concern) != alertOf(before, concern)) implies via == "confirmSusanAlert")

pure def lawSusanHasItOnlyWhenDelivered(concern: AlertConcern, a: SusanAlert): bool =
  (alertLine(concern, a) == SusanHasYourMessage) iff (a != NoAlert and deliveryOf(a) == AlertDelivered)

pure def lawNoInternetIsSaidAtOnce(concern: AlertConcern, a: SusanAlert): bool =
  (alertLine(concern, a) == NoInternetCallSusan) iff (a != NoAlert and deliveryOf(a) == AlertNoInternet)

pure def sometimesSusanHasTheMessage(c: CareCircle): bool = alertLine(HomeProblem, alertOf(c, HomeProblem)) == SusanHasYourMessage
pure def sometimesCouldNotReachSusan(c: CareCircle): bool = alertLine(HomeProblem, alertOf(c, HomeProblem)) == CouldNotReachSusan
pure def sometimesNoInternetToReachSusan(c: CareCircle): bool = alertLine(HomeProblem, alertOf(c, HomeProblem)) == NoInternetCallSusan

pure val concernValues = Set(HomeProblem, HelpAsked)
pure val numberValues = Set(0, 1, 2)
pure val aValues = Set(
  NoAlert,
  AlertSent({ delivery: AlertSending, number: 1 }),
  AlertSent({ delivery: AlertDelivered, number: 2 }),
  AlertSent({ delivery: AlertNotDelivered, number: 1 }),
  AlertSent({ delivery: AlertNoInternet, number: 1 })
)
pure val eval_witness_sometimesSusanHasTheMessage = (
  ("reportHomeHazard", GasSmell, SeniorOwner),
  ("confirmSusanAlert", HomeProblem, 1, PrimaryCaregiver)
)
pure val eval_witness_sometimesCouldNotReachSusan = (
  ("reportHomeHazard", WaterWontStop, SeniorOwner),
  ("susanAlertTimedOut", HomeProblem, SeniorOwner)
)
pure val eval_witness_sometimesNoInternetToReachSusan = (
  ("reportHomeHazard", GasSmell, SeniorOwner),
  ("susanAlertOffline", HomeProblem, SeniorOwner)
)
pure val eval_witness_canSusanAlertBackOnline = (
  ("reportHomeHazard", GasSmell, SeniorOwner),
  ("susanAlertOffline", HomeProblem, SeniorOwner),
  ("susanAlertBackOnline", HomeProblem, SeniorOwner)
)
```

### While a problem at home is open, a visit goes on only when its trade fixes every open problem, and a gas smell pauses every visit

This is the one model of a problem at home: the services the concierge books read it rather than keeping their own. Water that won't stop is fixed by a plumber and smoke or sparks by an electrician. A visit goes on only when its trade fixes every problem open, so the plumber keeps coming for water that won't stop alone, and pauses once smoke or sparks are reported too. A gas smell is fixed by the gas utility, not a visit, so while it is open every visit pauses. With no problem open, nothing is paused.

```quint
type VisitTrade = PlumberVisit | ElectricianVisit | OtherVisit

pure def tradeFixes(kind: HazardKind, trade: VisitTrade): bool =
  (kind == WaterWontStop and trade == PlumberVisit) or (kind == SmokeOrSparks and trade == ElectricianVisit)

pure def visitPaused(problems: Set[HazardKind], trade: VisitTrade): bool = problems.exists(kind => not(tradeFixes(kind, trade)))

pure def lawEachProblemKeepsOnlyItsFixer(problems: Set[HazardKind], trade: VisitTrade): bool =
  visitPaused(problems, trade) iff
    (problems.contains(GasSmell) or
      (problems.contains(WaterWontStop) and trade != PlumberVisit) or
      (problems.contains(SmokeOrSparks) and trade != ElectricianVisit))

pure def sometimesThePlumberKeepsGoing(c: CareCircle): bool = homePaused(c) and not(visitPaused(c.openProblems, PlumberVisit))

pure val problemsValues = Set(
  Set(GasSmell),
  Set(WaterWontStop),
  Set(SmokeOrSparks),
  Set(WaterWontStop, SmokeOrSparks),
  Set(GasSmell, WaterWontStop)
)
pure val eval_witness_sometimesThePlumberKeepsGoing = ("reportHomeHazard", WaterWontStop, SeniorOwner)
```

### A problem at home stays open until Margaret or Susan closes it, and so does a call for help

Only the senior or the primary caregiver closes the reported problems, all of them at once, and the alert about them; nothing else ends them, so visits stay paused until one of them does. The senior closes them by telling Grace it is dealt with, which is the tablet's own request, so Grace's reply keeps no button for it; the primary caregiver closes them from the alert's row in the Companion. The alert for a fall or a call for help stays on Susan's phone the same way until one of them closes it.

```quint
pure def canCloseHomeHazard(c: CareCircle, by: ActorRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and homePaused(c)

pure def closeHomeHazard(c: CareCircle, by: ActorRole): CareCircle =
  { ...c, openProblems: Set(), alerts: c.alerts.put(HomeProblem, NoAlert), revision: c.revision + 1 }

pure def canCloseHelpAlert(c: CareCircle, by: ActorRole): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and alertOf(c, HelpAsked) != NoAlert

pure def closeHelpAlert(c: CareCircle, by: ActorRole): CareCircle =
  { ...c, alerts: c.alerts.put(HelpAsked, NoAlert), revision: c.revision + 1 }

pure def stepProblemClosedOnlyBySeniorOrSusan(before: CareCircle, via: str, after: CareCircle): bool =
  (homePaused(before) and not(homePaused(after)) implies via == "closeHomeHazard") and
    ((alertOf(before, HelpAsked) != NoAlert and alertOf(after, HelpAsked) == NoAlert) implies via == "closeHelpAlert")

pure val eval_witness_canCloseHomeHazard = (
  ("reportHomeHazard", SmokeOrSparks, SeniorOwner),
  ("closeHomeHazard", PrimaryCaregiver)
)
pure val eval_witness_canCloseHelpAlert = (
  ("askSusanForHelp", SeniorOwner),
  ("closeHelpAlert", SeniorOwner)
)
```
