# Care Circle, Roles, Care Modes and Senior Autonomy

Every Grace household revolves around one active `SeniorOwner` supported by an invitation-only Care Circle. Canonical `ActorRole`, `CarePlanMode`, and `VaultMode` values govern what each participant can view, edit, or approve across the Senior Tablet, the Caregiver Companion App, and the Cloud Concierge. This model anchors role authorization for [audit logging](./auditLog.md), [shared password custody](./vaultCrypto.md), [document scoping](./documentVault.md), [live remote screen help](./remoteSession.md), [trusted-circle calling](./calling.md), and [emergency response](./emergencyResponse.md).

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
type CareAction = ViewDigest | EditCalendar | ManageVault | RequestRemoteHelp | ApproveSpend | ViewAuditLog
type CareCircle = {
  carePlan: CarePlanMode,
  vaultMode: VaultMode,
  knownIds: Set[str],
  roles: str -> ActorRole,
  statuses: str -> MemberStatus,
  pendingCaregiverAction: bool,
  seniorVetoCount: int,
  revision: int
}

pure val initial: CareCircle = {
  carePlan: Independent,
  vaultMode: SeniorFull,
  knownIds: Set("senior", "primary"),
  roles: Map().put("senior", SeniorOwner).put("primary", PrimaryCaregiver),
  statuses: Map().put("senior", ActiveMember).put("primary", ActiveMember),
  pendingCaregiverAction: false,
  seniorVetoCount: 0,
  revision: 0
}

pure def roleOf(c: CareCircle, memberId: str): ActorRole = c.roles.getOr(memberId, FamilyMember)
pure def statusOf(c: CareCircle, memberId: str): MemberStatus = c.statuses.getOr(memberId, RevokedMember)
pure def isActiveMember(c: CareCircle, memberId: str): bool =
  c.knownIds.contains(memberId) and statusOf(c, memberId) == ActiveMember
pure def mayInviteRole(inviter: ActorRole, targetRole: ActorRole): bool =
  (inviter == SeniorOwner or inviter == PrimaryCaregiver) and targetRole != SeniorOwner

pure def canInviteMember(c: CareCircle, memberId: str, role: ActorRole, by: ActorRole): bool =
  mayInviteRole(by, role) and memberId != "" and memberId != "senior" and not(c.knownIds.contains(memberId))

pure def inviteMember(c: CareCircle, memberId: str, role: ActorRole, by: ActorRole): CareCircle = {
  ...c,
  knownIds: c.knownIds.union(Set(memberId)),
  roles: c.roles.put(memberId, role),
  statuses: c.statuses.put(memberId, InvitedMember),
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

Active members hold only the permissions granted to their `ActorRole`. `SeniorOwner` and `PrimaryCaregiver` may perform all household coordination actions. `CaregiverEditor` may view the digest, edit the calendar, manage non-financial vault scopes, and request remote help, but may not approve spend thresholds or export the full audit log. `FamilyMember` and `CareHelper` may view scoped digests. `ConciergeAgent` may only request live senior-consented remote help on an active ticket and is strictly barred from Password Vault management and spend approval. `EmergencyResponder` holds zero standing circle permissions outside active SOS medical break-glass. A revoked or merely invited member holds zero permissions.

```quint
pure def roleAllowsAction(role: ActorRole, careAction: CareAction): bool =
  match role {
    | SeniorOwner => true
    | PrimaryCaregiver => true
    | CaregiverEditor =>
      careAction == ViewDigest or careAction == EditCalendar or careAction == ManageVault or careAction == RequestRemoteHelp
    | FamilyMember => careAction == ViewDigest
    | CareHelper => careAction == ViewDigest
    | ConciergeAgent => careAction == RequestRemoteHelp
    | EmergencyResponder => false
  }

pure def hasPermission(c: CareCircle, memberId: str, careAction: CareAction): bool =
  isActiveMember(c, memberId) and roleAllowsAction(roleOf(c, memberId), careAction)

pure def alwaysRevokedMemberHoldsNoPermissions(c: CareCircle): bool =
  c.knownIds.forall(id =>
    statusOf(c, id) == RevokedMember implies
      not(hasPermission(c, id, ViewDigest)) and
      not(hasPermission(c, id, EditCalendar)) and
      not(hasPermission(c, id, ManageVault)) and
      not(hasPermission(c, id, RequestRemoteHelp)) and
      not(hasPermission(c, id, ApproveSpend)) and
      not(hasPermission(c, id, ViewAuditLog)))

pure def lawConciergeAndResponderNeverManageVaultOrSpend(c: CareCircle, memberId: str): bool =
  (roleOf(c, memberId) == ConciergeAgent or roleOf(c, memberId) == EmergencyResponder) implies
    not(hasPermission(c, memberId, ManageVault)) and not(hasPermission(c, memberId, ApproveSpend))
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

While a household is in `Independent` mode, only the `SeniorOwner` may transition the `CarePlanMode` or change the `VaultMode`. Once the senior has moved the household into `Collaborative` or `ManagedMemorySupport`, either the `SeniorOwner` or `PrimaryCaregiver` may adjust the care plan mode or toggle between `SeniorFull` and `SeniorAutofillOnly` anti-scam vault custody. No other role may alter household care or vault modes.

```quint
pure def canChangeCarePlanMode(c: CareCircle, targetPlan: CarePlanMode, by: ActorRole): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and c.carePlan != Independent)) and targetPlan != c.carePlan

pure def changeCarePlanMode(c: CareCircle, targetPlan: CarePlanMode, by: ActorRole): CareCircle = {
  ...c,
  carePlan: targetPlan,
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
  inviteMember(initial, "editor1", CaregiverEditor, PrimaryCaregiver),
  inviteMember(initial, "helper1", ConciergeAgent, PrimaryCaregiver)
)
pure val eval_witness_sometimesMemberInvitedAndAccepted = (
  ("inviteMember", "editor1", CaregiverEditor, PrimaryCaregiver),
  ("acceptInvite", "editor1", CaregiverEditor)
)
pure val eval_witness_sometimesMemberRevoked = (
  ("inviteMember", "editor1", CaregiverEditor, PrimaryCaregiver),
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
