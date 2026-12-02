# Care Circle, Roles, Care Modes and Senior Autonomy

Every Grace household revolves around one active `SeniorOwner` supported by an invitation-only Care Circle. Canonical `ActorRole`, `CarePlanMode`, and `VaultMode` values govern what each participant can view, edit, or approve across the Senior Tablet, the Caregiver Companion App, and the Cloud Concierge. This model anchors role authorization for [audit logging](./auditLog.md), [shared password custody](./vaultCrypto.md), [document scoping](./documentVault.md), [video calls with screen help](./calling.md), [benefits](./benefits.md), and [emergency response](./emergencyResponse.md).

## Story: Invite and verify members of the senior's care circle

> As a primary caregiver or older adult, I want to invite trusted family members,
> care helpers, and authorized support roles into our private circle, require them
> to accept before gaining access, and revoke anyone cleanly without ever removing
> the senior owner.

### The senior owner always exists and only the senior or primary caregiver may invite

A household starts with an active `SeniorOwner` and an active `PrimaryCaregiver` in `Independent` care mode and `SeniorFull` vault mode. Only `SeniorOwner` or `PrimaryCaregiver` may issue invitations, and no invitation may ever assign a second `SeniorOwner`. An invited member remains pending until accepting under their assigned role. Revoking a member marks them revoked without deleting their historical identity and never removes the `SeniorOwner`.

```quint
type ActorRole = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | CareHelper | ConciergeAgent | EmergencyResponder
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type VaultMode = SeniorFull | SeniorAutofillOnly
type MemberStatus = InvitedMember | ActiveMember | RevokedMember
type CareAction = ViewDigest | EditCalendar | ManageVault | ManageBenefits | ApproveSpend | ViewAuditLog
type Photo = NoPhoto | PhotoRef({ hash: str })
type Access = CallOnly | SeeScreen | HelpOnScreen
type Person = { name: str, photo: Photo, hasCompanion: bool, access: Access, benefitsAccess: bool }
type AccessChange = NoAccessChange | AccessChanged({ memberId: str, level: Access, changedBy: ActorRole, atRevision: int })
type CareCircle = {
  carePlan: CarePlanMode,
  vaultMode: VaultMode,
  knownIds: Set[str],
  roles: str -> ActorRole,
  statuses: str -> MemberStatus,
  people: str -> Person,
  pendingCaregiverAction: bool,
  managedPlanRequested: bool,
  lastAccessChange: AccessChange,
  seniorVetoCount: int,
  revision: int
}

pure val noPerson: Person = { name: "", photo: NoPhoto, hasCompanion: false, access: CallOnly, benefitsAccess: false }

pure val initial: CareCircle = {
  carePlan: Independent,
  vaultMode: SeniorFull,
  knownIds: Set("senior", "primary"),
  roles: Map().put("senior", SeniorOwner).put("primary", PrimaryCaregiver),
  statuses: Map().put("senior", ActiveMember).put("primary", ActiveMember),
  people: Map()
    .put("senior", { name: "Me", photo: NoPhoto, hasCompanion: false, access: CallOnly, benefitsAccess: true })
    .put("primary", { name: "Primary caregiver", photo: NoPhoto, hasCompanion: false, access: HelpOnScreen, benefitsAccess: true }),
  pendingCaregiverAction: false,
  managedPlanRequested: false,
  lastAccessChange: NoAccessChange,
  seniorVetoCount: 0,
  revision: 0
}

pure def roleOf(c: CareCircle, memberId: str): ActorRole = c.roles.getOr(memberId, FamilyMember)
pure def statusOf(c: CareCircle, memberId: str): MemberStatus = c.statuses.getOr(memberId, RevokedMember)
pure def personOf(c: CareCircle, memberId: str): Person = c.people.getOr(memberId, noPerson)
pure def defaultAccess(role: ActorRole): Access =
  match role {
    | PrimaryCaregiver => HelpOnScreen
    | CaregiverEditor => SeeScreen
    | _ => CallOnly
  }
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
    access: defaultAccess(role),
    benefitsAccess: role == PrimaryCaregiver
  }),
  revision: c.revision + 1
}

pure def canAcceptInvite(c: CareCircle, memberId: str, by: ActorRole): bool =
  c.knownIds.contains(memberId) and statusOf(c, memberId) == InvitedMember and by == roleOf(c, memberId)

pure def acceptInvite(c: CareCircle, memberId: str, by: ActorRole): CareCircle = {
  ...c,
  statuses: c.statuses.put(memberId, ActiveMember),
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
  c.revision >= 0 and c.seniorVetoCount >= 0

pure def stepKnownMembersNeverDisappear(before: CareCircle, after: CareCircle): bool =
  before.knownIds.subseteq(after.knownIds) and after.revision >= before.revision

pure def lawOnlyPrimaryOrSeniorInvites(inviter: ActorRole, targetRole: ActorRole): bool =
  mayInviteRole(inviter, targetRole) implies (inviter == SeniorOwner or inviter == PrimaryCaregiver) and targetRole != SeniorOwner

pure def sometimesMemberInvitedAndAccepted(c: CareCircle): bool = isActiveMember(c, "editor1")
pure def sometimesMemberRevoked(c: CareCircle): bool =
  c.knownIds.contains("editor1") and statusOf(c, "editor1") == RevokedMember
```

## Story: Enforce role permissions and senior autonomy veto

> As an older adult, I want every circle role limited to its proper permissions,
> revoked members immediately stripped of access, and my own veto to override
> pending caregiver actions.

### Role permissions exclude revoked members and bar concierge or emergency roles from vault or spend control

Active members hold only the permissions granted to their `ActorRole`. `SeniorOwner` and `PrimaryCaregiver` may perform all household coordination actions, managing benefits included. `CaregiverEditor` may view the digest, edit the calendar and manage non-financial vault scopes, and manages benefits only while the senior has given that person benefits access; an editor may not approve spend thresholds or export the full audit log. `FamilyMember` and `CareHelper` may view scoped digests. `ConciergeAgent` holds no standing circle permission: help from the concierge on the screen belongs to the services area, not the circle, and it is strictly barred from Password Vault management, benefits and spend approval. `EmergencyResponder` holds zero standing circle permissions outside active SOS medical break-glass. A revoked or merely invited member holds zero permissions. Screen help is not a circle permission: it follows each person's access level.

```quint
pure def roleAllowsAction(role: ActorRole, careAction: CareAction): bool =
  match role {
    | SeniorOwner => true
    | PrimaryCaregiver => true
    | CaregiverEditor =>
      careAction == ViewDigest or careAction == EditCalendar or careAction == ManageVault
    | FamilyMember => careAction == ViewDigest
    | CareHelper => careAction == ViewDigest
    | ConciergeAgent => false
    | EmergencyResponder => false
  }

pure def hasPermission(c: CareCircle, memberId: str, careAction: CareAction): bool =
  isActiveMember(c, memberId) and
    (roleAllowsAction(roleOf(c, memberId), careAction) or
      (careAction == ManageBenefits and roleOf(c, memberId) == CaregiverEditor and personOf(c, memberId).benefitsAccess))

pure def alwaysRevokedMemberHoldsNoPermissions(c: CareCircle): bool =
  c.knownIds.forall(id =>
    statusOf(c, id) == RevokedMember implies
      not(hasPermission(c, id, ViewDigest)) and
      not(hasPermission(c, id, EditCalendar)) and
      not(hasPermission(c, id, ManageVault)) and
      not(hasPermission(c, id, ManageBenefits)) and
      not(hasPermission(c, id, ApproveSpend)) and
      not(hasPermission(c, id, ViewAuditLog)))

pure def lawConciergeAndResponderNeverManageVaultOrSpend(c: CareCircle, memberId: str): bool =
  (roleOf(c, memberId) == ConciergeAgent or roleOf(c, memberId) == EmergencyResponder) implies
    not(hasPermission(c, memberId, ManageVault)) and not(hasPermission(c, memberId, ApproveSpend)) and
      not(hasPermission(c, memberId, ManageBenefits))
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
  inviteMember(initial, "helper1", "Desk", ConciergeAgent, PrimaryCaregiver)
)
pure val eval_witness_sometimesMemberInvitedAndAccepted = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor)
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

## Story: Choose who can call me and see my screen

> As an older adult, I want each person in my circle shown with their name and
> photo, callable when they have the Companion, and allowed to only call me, see
> my screen, or help on my screen as I decide, and I want to know whenever that
> changes.

### Each person has a name, a photo or none, and an access level that starts from their role

Every invited person gets a name, no photo yet, no Companion yet, and a starting access level from their role: Help on screen for the primary caregiver, See screen for an editor, Call only for everyone else. Access is ordered Call only, then See screen, then Help on screen. The concierge and an emergency responder never rise above Call only.

```quint
pure def accessRank(level: Access): int =
  match level {
    | CallOnly => 0
    | SeeScreen => 1
    | HelpOnScreen => 2
  }

pure def alwaysConciergeAndResponderOnlyCall(c: CareCircle): bool =
  c.knownIds.forall(id =>
    (roleOf(c, id) == ConciergeAgent or roleOf(c, id) == EmergencyResponder) implies personOf(c, id).access == CallOnly)
```

### A person is callable only when active, paired with the Companion, and not the concierge or an emergency responder

A person pairs their own Companion once they are an active member. Only an active member other than the senior who has paired the Companion, and who is neither the concierge nor an emergency responder, can be called or call the tablet.

```quint
pure def callable(c: CareCircle, memberId: str): bool =
  memberId != "senior" and isActiveMember(c, memberId) and personOf(c, memberId).hasCompanion and
    roleOf(c, memberId) != ConciergeAgent and roleOf(c, memberId) != EmergencyResponder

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

pure def sometimesSomeoneCallable(c: CareCircle): bool = callable(c, "editor1")

pure val eval_witness_sometimesSomeoneCallable = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("pairCompanion", "editor1", CaregiverEditor)
)
```

### Only the senior, or the primary caregiver under the Managed care plan, changes a person's access, and every change is announced

The senior changes anyone's access level; under `ManagedMemorySupport` the primary caregiver may too. Nobody else can, nobody can change the senior's own entry, and the concierge and emergency responders stay at Call only. Every change records who changed whose access to what, at that revision, so the senior and the other helpers are told.

```quint
pure def maySetAccess(c: CareCircle, by: ActorRole): bool =
  by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan == ManagedMemorySupport)

pure def canSetAccess(c: CareCircle, memberId: str, level: Access, by: ActorRole): bool =
  maySetAccess(c, by) and memberId != "senior" and c.knownIds.contains(memberId) and
    statusOf(c, memberId) != RevokedMember and
    roleOf(c, memberId) != ConciergeAgent and roleOf(c, memberId) != EmergencyResponder and
    personOf(c, memberId).access != level

pure def setAccess(c: CareCircle, memberId: str, level: Access, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), access: level }),
  lastAccessChange: AccessChanged({ memberId: memberId, level: level, changedBy: by, atRevision: c.revision + 1 }),
  revision: c.revision + 1
}

pure def lawAccessChangeBySeniorOrManagedPrimary(c: CareCircle, memberId: str, level: Access, by: ActorRole): bool =
  canSetAccess(c, memberId, level, by) implies
    (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan == ManagedMemorySupport))

pure def stepAccessChangeAnnounced(before: CareCircle, via: str, after: CareCircle): bool = {
  val change = after.lastAccessChange
  via == "setAccess" implies
    (match change {
      | AccessChanged(x) => x.atRevision == after.revision and personOf(after, x.memberId).access == x.level
      | NoAccessChange => false
    })
}

pure def sometimesAccessRaisedBySenior(c: CareCircle): bool =
  personOf(c, "editor1").access == HelpOnScreen

pure val eval_witness_sometimesAccessRaisedBySenior = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("setAccess", "editor1", HelpOnScreen, SeniorOwner)
)
```

### Only the senior gives an editor benefits access

Income, savings and disability answers are as private as the vault. The senior alone turns benefits access on or off for a caregiver editor; the primary caregiver holds it by role, and nobody else can hold it.

```quint
pure def canSetBenefitsAccess(c: CareCircle, memberId: str, on: bool, by: ActorRole): bool =
  by == SeniorOwner and c.knownIds.contains(memberId) and roleOf(c, memberId) == CaregiverEditor and
    personOf(c, memberId).benefitsAccess != on

pure def setBenefitsAccess(c: CareCircle, memberId: str, on: bool, by: ActorRole): CareCircle = {
  ...c,
  people: c.people.put(memberId, { ...personOf(c, memberId), benefitsAccess: on }),
  revision: c.revision + 1
}

pure def lawOnlyGrantedEditorsManageBenefits(c: CareCircle, memberId: str): bool =
  hasPermission(c, memberId, ManageBenefits) implies
    (roleOf(c, memberId) == SeniorOwner or roleOf(c, memberId) == PrimaryCaregiver or
      (roleOf(c, memberId) == CaregiverEditor and personOf(c, memberId).benefitsAccess))

pure def sometimesEditorManagesBenefits(c: CareCircle): bool = hasPermission(c, "editor1", ManageBenefits)

pure val eval_witness_sometimesEditorManagesBenefits = (
  ("inviteMember", "editor1", "Ed", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor),
  ("setBenefitsAccess", "editor1", true, SeniorOwner)
)
```

## Story: Set my calling photo

> As a caregiver, I want to take the photo my mother sees when I call, and see
> it saved only once Grace has really stored it.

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
pure val nameValues = Set("", "Ed", "Anna")
pure val eval_witness_sometimesPhotoSaved = ("setPhoto", "primary", "a1b2", PrimaryCaregiver)
```
