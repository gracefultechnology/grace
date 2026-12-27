# HIPAA human-in-the-loop concierge desk and JIT context revocation

When automated concierge flows escalate to a human specialist, the HIPAA Concierge Desk enforces hardware FIDO2 SSO and clean-desk VDI posture verification before an agent may claim an escalated ticket. Once claimed, the desk issues a just-in-time (JIT), task-scoped Context Vault slice strictly while that ticket remains assigned and open, revokes that slice immediately upon ticket close, reassignment or posture loss and enforces a permanent HARD DENY on Shared Password Vault access.

## Story: Verify FIDO2 and VDI posture and grant JIT task-scoped context

> As a household caregiver and HIPAA compliance officer, I want a human concierge specialist to claim an escalated ticket only after FIDO2 SSO and VDI posture verification, see only the minimum-necessary Context Vault slice for their assigned open ticket and lose that access the instant the ticket closes or is reassigned.

### Claiming a ticket requires verified FIDO2 and VDI posture, and JIT context exists only for an assigned open ticket

Every ticket claim, JIT context grant, denied password-vault attempt, reassignment, ticket close and posture revocation increments `auditEntryCount` monotonically.

```quint
type DeskActor = ConciergeAgent | IdentityProvider | TicketRouter
type AuthPosture = UnverifiedPosture | Fido2AndVdiVerified
type TicketPhase = DeskUnassigned | TicketClaimed | ContextActive | TicketClosed
type ContextScope = NoContext | TicketTaskSlice
type VaultTarget = TaskContextVault | SharedPasswordVault
type AccessDecision = AccessGranted | AccessDenied

type HumanConciergeSession = {
  agentId: str,
  fido2Verified: bool,
  vdiCleanDeskVerified: bool,
  authPosture: AuthPosture,
  ticketPhase: TicketPhase,
  assignedTicketId: str,
  assignedAgentId: str,
  contextScope: ContextScope,
  contextLeaseActive: bool,
  passwordVaultGranted: bool,
  passwordVaultDeniedCount: int,
  auditEntryCount: int
}

pure val initial: HumanConciergeSession = {
  agentId: "",
  fido2Verified: false,
  vdiCleanDeskVerified: false,
  authPosture: UnverifiedPosture,
  ticketPhase: DeskUnassigned,
  assignedTicketId: "",
  assignedAgentId: "",
  contextScope: NoContext,
  contextLeaseActive: false,
  passwordVaultGranted: false,
  passwordVaultDeniedCount: 0,
  auditEntryCount: 0
}

pure def evaluateDeskAccess(s: HumanConciergeSession, target: VaultTarget, reqAgent: str, reqTicket: str): AccessDecision =
  if (target == SharedPasswordVault) AccessDenied
  else if (
    s.authPosture == Fido2AndVdiVerified and
    s.ticketPhase == ContextActive and
    s.contextLeaseActive and
    s.contextScope == TicketTaskSlice and
    reqAgent != "" and reqTicket != "" and
    reqAgent == s.assignedAgentId and reqTicket == s.assignedTicketId
  ) AccessGranted
  else AccessDenied

pure def canVerifyAgentPosture(s: HumanConciergeSession, agentId: str, fido2Ok: bool, vdiOk: bool, by: DeskActor): bool =
  s.ticketPhase == DeskUnassigned and agentId != "" and by == IdentityProvider

pure def verifyAgentPosture(s: HumanConciergeSession, agentId: str, fido2Ok: bool, vdiOk: bool, by: DeskActor): HumanConciergeSession =
  { ...s,
    agentId: agentId,
    fido2Verified: fido2Ok,
    vdiCleanDeskVerified: vdiOk,
    authPosture: if (fido2Ok and vdiOk) Fido2AndVdiVerified else UnverifiedPosture }

pure def canClaimEscalatedTicket(s: HumanConciergeSession, ticketId: str, by: DeskActor): bool =
  s.ticketPhase == DeskUnassigned and
  s.authPosture == Fido2AndVdiVerified and s.fido2Verified and s.vdiCleanDeskVerified and
  s.agentId != "" and ticketId != "" and by == ConciergeAgent

pure def claimEscalatedTicket(s: HumanConciergeSession, ticketId: str, by: DeskActor): HumanConciergeSession =
  { ...s,
    ticketPhase: TicketClaimed,
    assignedTicketId: ticketId,
    assignedAgentId: s.agentId,
    contextScope: NoContext,
    contextLeaseActive: false,
    auditEntryCount: s.auditEntryCount + 1 }

pure def canGrantJitTaskContext(s: HumanConciergeSession, by: DeskActor): bool =
  s.ticketPhase == TicketClaimed and
  s.authPosture == Fido2AndVdiVerified and
  s.assignedTicketId != "" and s.assignedAgentId == s.agentId and
  by == TicketRouter

pure def grantJitTaskContext(s: HumanConciergeSession, by: DeskActor): HumanConciergeSession =
  { ...s,
    ticketPhase: ContextActive,
    contextScope: TicketTaskSlice,
    contextLeaseActive: true,
    auditEntryCount: s.auditEntryCount + 1 }

pure def alwaysPostureMatchesChecks(s: HumanConciergeSession): bool =
  (s.authPosture == Fido2AndVdiVerified iff (s.fido2Verified and s.vdiCleanDeskVerified and s.agentId != "")) and
  s.passwordVaultDeniedCount >= 0 and s.auditEntryCount >= 0

pure def alwaysHumanAccessRequiresAssignedOpenTicket(s: HumanConciergeSession): bool =
  ((s.ticketPhase == TicketClaimed or s.ticketPhase == ContextActive) implies
    s.authPosture == Fido2AndVdiVerified and s.assignedTicketId != "" and
    s.assignedAgentId != "" and s.assignedAgentId == s.agentId) and
  (s.contextLeaseActive iff (s.ticketPhase == ContextActive and s.contextScope == TicketTaskSlice)) and
  (s.ticketPhase != ContextActive implies not(s.contextLeaseActive) and s.contextScope == NoContext)
```

## Story: Revoke context immediately on close or reassignment and hard-deny Shared Password Vault

> As an older adult or caregiver, I want human concierge access to our household Context Vault slice revoked immediately when a ticket closes, is reassigned or loses VDI posture, and I want Shared Password Vault access permanently blocked for every concierge specialist.

### Ticket close, reassignment and posture loss revoke context immediately and Shared Password Vault is always hard-denied

Any concierge agent request for Shared Password Vault access is deterministically denied, leaves `passwordVaultGranted == false` and writes an audit record. `evaluateDeskAccess` returns `AccessDenied` for `SharedPasswordVault` in every state and for any mismatched agent or ticket identifier.

```quint
pure def canRequestPasswordVaultAccess(s: HumanConciergeSession, by: DeskActor): bool =
  (s.ticketPhase == TicketClaimed or s.ticketPhase == ContextActive) and by == ConciergeAgent

pure def requestPasswordVaultAccess(s: HumanConciergeSession, by: DeskActor): HumanConciergeSession =
  { ...s,
    passwordVaultGranted: false,
    passwordVaultDeniedCount: s.passwordVaultDeniedCount + 1,
    auditEntryCount: s.auditEntryCount + 1 }

pure def canReassignTicket(s: HumanConciergeSession, newAgentId: str, by: DeskActor): bool =
  (s.ticketPhase == TicketClaimed or s.ticketPhase == ContextActive) and
  newAgentId != "" and newAgentId != s.assignedAgentId and by == TicketRouter

pure def reassignTicket(s: HumanConciergeSession, newAgentId: str, by: DeskActor): HumanConciergeSession =
  { ...s,
    ticketPhase: DeskUnassigned,
    assignedTicketId: "",
    assignedAgentId: "",
    contextScope: NoContext,
    contextLeaseActive: false,
    auditEntryCount: s.auditEntryCount + 1 }

pure def canCloseTicket(s: HumanConciergeSession, by: DeskActor): bool =
  (s.ticketPhase == TicketClaimed or s.ticketPhase == ContextActive) and
  (by == ConciergeAgent or by == TicketRouter)

pure def closeTicket(s: HumanConciergeSession, by: DeskActor): HumanConciergeSession =
  { ...s,
    ticketPhase: TicketClosed,
    contextScope: NoContext,
    contextLeaseActive: false,
    auditEntryCount: s.auditEntryCount + 1 }

pure def canRevokePosture(s: HumanConciergeSession, by: DeskActor): bool =
  s.authPosture == Fido2AndVdiVerified and by == IdentityProvider

pure def revokePosture(s: HumanConciergeSession, by: DeskActor): HumanConciergeSession =
  { ...s,
    fido2Verified: false,
    vdiCleanDeskVerified: false,
    authPosture: UnverifiedPosture,
    ticketPhase: if (s.ticketPhase == TicketClosed) TicketClosed else DeskUnassigned,
    assignedTicketId: if (s.ticketPhase == TicketClosed) s.assignedTicketId else "",
    assignedAgentId: if (s.ticketPhase == TicketClosed) s.assignedAgentId else "",
    contextScope: NoContext,
    contextLeaseActive: false,
    auditEntryCount: s.auditEntryCount + 1 }

pure def canResetClosedSession(s: HumanConciergeSession, by: DeskActor): bool =
  s.ticketPhase == TicketClosed and by == TicketRouter

pure def resetClosedSession(s: HumanConciergeSession, by: DeskActor): HumanConciergeSession =
  { ...s, ticketPhase: DeskUnassigned, assignedTicketId: "", assignedAgentId: "" }

pure def alwaysHumanDeskHardDeniedOnPasswordVault(s: HumanConciergeSession): bool =
  not(s.passwordVaultGranted)

pure def alwaysTicketCloseRevokesContextImmediately(s: HumanConciergeSession): bool =
  (s.ticketPhase == TicketClosed or s.ticketPhase == DeskUnassigned) implies
    not(s.contextLeaseActive) and s.contextScope == NoContext

pure def lawPasswordVaultAlwaysHardDenied(s: HumanConciergeSession, reqAgent: str, reqTicket: str): bool =
  evaluateDeskAccess(s, SharedPasswordVault, reqAgent, reqTicket) == AccessDenied

pure def lawUnassignedAgentOrTicketDenied(s: HumanConciergeSession, reqAgent: str, reqTicket: str): bool =
  (reqAgent != s.assignedAgentId or reqTicket != s.assignedTicketId) implies
    evaluateDeskAccess(s, TaskContextVault, reqAgent, reqTicket) == AccessDenied

pure def stepCloseOrReassignRevokesContext(before: HumanConciergeSession, via: str, after: HumanConciergeSession): bool =
  ((via == "closeTicket" or via == "reassignTicket" or via == "revokePosture") implies
    not(after.contextLeaseActive) and after.contextScope == NoContext) and
  after.auditEntryCount >= before.auditEntryCount
```

### Verified claim, active JIT context, password-vault denial, reassignment and ticket close are reachable

```quint
pure val agentIdValues = Set("", "agent-maria")
pure val newAgentIdValues = Set("", "agent-david")
pure val ticketIdValues = Set("", "ticket-4821")
pure val reqAgentValues = Set("", "agent-maria", "agent-david")
pure val reqTicketValues = Set("", "ticket-4821", "ticket-9999")

pure def sometimesContextActive(s: HumanConciergeSession): bool =
  s.ticketPhase == ContextActive and s.contextLeaseActive and
  evaluateDeskAccess(s, TaskContextVault, s.assignedAgentId, s.assignedTicketId) == AccessGranted

pure def sometimesPasswordVaultHardDenied(s: HumanConciergeSession): bool =
  s.passwordVaultDeniedCount > 0 and not(s.passwordVaultGranted)

pure def sometimesTicketClosedAndRevoked(s: HumanConciergeSession): bool =
  s.ticketPhase == TicketClosed and not(s.contextLeaseActive)

pure def sometimesReassignedAndRevoked(s: HumanConciergeSession): bool =
  s.ticketPhase == DeskUnassigned and s.auditEntryCount >= 3 and not(s.contextLeaseActive)

pure val eval_witness_sometimesPasswordVaultHardDenied = (
  ("verifyAgentPosture", "agent-maria", true, true, IdentityProvider),
  ("claimEscalatedTicket", "ticket-4821", ConciergeAgent),
  ("grantJitTaskContext", TicketRouter),
  ("requestPasswordVaultAccess", ConciergeAgent)
)

pure val eval_witness_sometimesTicketClosedAndRevoked = (
  ("verifyAgentPosture", "agent-maria", true, true, IdentityProvider),
  ("claimEscalatedTicket", "ticket-4821", ConciergeAgent),
  ("grantJitTaskContext", TicketRouter),
  ("closeTicket", ConciergeAgent)
)

pure val eval_witness_sometimesReassignedAndRevoked = (
  ("verifyAgentPosture", "agent-maria", true, true, IdentityProvider),
  ("claimEscalatedTicket", "ticket-4821", ConciergeAgent),
  ("grantJitTaskContext", TicketRouter),
  ("reassignTicket", "agent-david", TicketRouter)
)

pure val eval_witness_canResetClosedSession = (
  ("verifyAgentPosture", "agent-maria", true, true, IdentityProvider),
  ("claimEscalatedTicket", "ticket-4821", ConciergeAgent),
  ("closeTicket", ConciergeAgent),
  ("resetClosedSession", TicketRouter)
)
```
