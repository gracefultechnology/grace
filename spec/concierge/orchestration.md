# Concierge task orchestration and commitment guardrails

Every cloud concierge request follows one deterministic task lifecycle from intake to observed provider confirmation. Evidence gathered from websites, phone calls or documents never authorizes expenditure on its own: the concierge scopes a minimal Context Vault slice, obtains explicit approval bound to the current quoted revision, locks uncertain submissions against duplicate execution and records completion only when an authoritative provider outcome is observed.

## Story: Scope and execute a concierge request with explicit approval

> As an older adult or caregiver, I want every concierge task to stay within my chosen budget cap and minimal context slice, never spend money without approval of the exact quoted terms and allow safe human escalation or cancellation before submission.

### A concierge task starts at intake with no context slice, quote or submission

Intake binds the household's `CarePlanMode`, a single task-scoped Context Vault slice and a non-negative budget cap in integer minor units. Requests that ask for Shared Password Vault access are refused at intake.

```quint
type ConciergeActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeAi | ConciergeHuman | ProviderObserver
type TaskPhase = Intake | Scoping | AIExecuting | AwaitingApproval | HumanEscalated | UncertainPending | ObservedComplete | Cancelled
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type ContextSlice = NoSlice | AppointmentSlice | RideSlice | GrocerySlice | MedicationSlice | BillSlice | HomeServiceSlice
type ConciergeTask = {
  phase: TaskPhase,
  carePlan: CarePlanMode,
  contextSlice: ContextSlice,
  budgetCapCents: int,
  quotedAmountCents: int,
  quotePresent: bool,
  quoteRevision: int,
  approvedBySenior: bool,
  approvedByCaregiver: bool,
  caregiverRequired: bool,
  submitted: bool,
  submissionCount: int,
  uncertainLocked: bool,
  providerConfirmationRef: str,
  evidenceRef: str
}
type OrchestrationEffect = SubmitConciergeOrder({
  vaultSlice: ContextSlice,
  amountCents: int,
  revision: int,
  attemptNumber: int
})
type OrchestrationStep = { state: ConciergeTask, out: List[OrchestrationEffect] }

pure val initial: ConciergeTask = {
  phase: Intake,
  carePlan: Independent,
  contextSlice: NoSlice,
  budgetCapCents: 0,
  quotedAmountCents: 0,
  quotePresent: false,
  quoteRevision: 0,
  approvedBySenior: false,
  approvedByCaregiver: false,
  caregiverRequired: false,
  submitted: false,
  submissionCount: 0,
  uncertainLocked: false,
  providerConfirmationRef: "",
  evidenceRef: ""
}

pure def isHouseholdAuthor(by: ConciergeActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def isCaregiverApprover(by: ConciergeActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def needsCaregiverApproval(plan: CarePlanMode, capCents: int, amountCents: int): bool =
  amountCents > capCents or plan == ManagedMemorySupport or (plan == Collaborative and amountCents > 0)

pure def approvalSatisfied(t: ConciergeTask): bool =
  if (t.caregiverRequired) t.approvedByCaregiver else (t.approvedBySenior or t.approvedByCaregiver)

pure def canIntakeTask(t: ConciergeTask, carePlan: CarePlanMode, vaultSlice: ContextSlice, budgetCapCents: int, requestsVault: bool, by: ConciergeActor): bool =
  t.phase == Intake and isHouseholdAuthor(by) and vaultSlice != NoSlice and budgetCapCents >= 0 and not(requestsVault)

pure def intakeTask(t: ConciergeTask, carePlan: CarePlanMode, vaultSlice: ContextSlice, budgetCapCents: int, requestsVault: bool, by: ConciergeActor): ConciergeTask =
  { ...t, phase: Scoping, carePlan: carePlan, contextSlice: vaultSlice, budgetCapCents: budgetCapCents }

pure def canBeginAiExecution(t: ConciergeTask, by: ConciergeActor): bool =
  t.phase == Scoping and by == ConciergeAi

pure def beginAiExecution(t: ConciergeTask, by: ConciergeActor): ConciergeTask =
  { ...t, phase: AIExecuting }

pure def alwaysCountersNonNegative(t: ConciergeTask): bool =
  t.budgetCapCents >= 0 and t.quotedAmountCents >= 0 and t.quoteRevision >= 0 and t.submissionCount >= 0

pure def alwaysScopedAfterIntake(t: ConciergeTask): bool =
  (t.phase != Intake implies t.contextSlice != NoSlice) and
  (t.phase == Intake implies t.contextSlice == NoSlice and not(t.quotePresent) and not(t.submitted) and not(t.uncertainLocked))
```

### Quotes require observed evidence and reset prior approvals

Only the AI or human concierge may present a quote from `AIExecuting` or `HumanEscalated`, and never while an uncertain submission lock is active. Every new quote advances `quoteRevision`, clears prior approvals and recalculates whether caregiver co-sign is mandatory from the care plan and budget cap.

```quint
pure def canPresentQuote(t: ConciergeTask, amountCents: int, evidenceRef: str, by: ConciergeActor): bool =
  (t.phase == AIExecuting or t.phase == HumanEscalated) and
  (by == ConciergeAi or by == ConciergeHuman) and
  amountCents >= 0 and evidenceRef != "" and not(t.uncertainLocked) and not(t.submitted)

pure def presentQuote(t: ConciergeTask, amountCents: int, evidenceRef: str, by: ConciergeActor): ConciergeTask =
  { ...t,
    phase: AwaitingApproval,
    quotedAmountCents: amountCents,
    quotePresent: true,
    quoteRevision: t.quoteRevision + 1,
    approvedBySenior: false,
    approvedByCaregiver: false,
    caregiverRequired: needsCaregiverApproval(t.carePlan, t.budgetCapCents, amountCents),
    evidenceRef: evidenceRef }

pure def canApproveQuote(t: ConciergeTask, rev: int, by: ConciergeActor): bool =
  t.phase == AwaitingApproval and t.quotePresent and rev == t.quoteRevision and isHouseholdAuthor(by)

pure def approveQuote(t: ConciergeTask, rev: int, by: ConciergeActor): ConciergeTask =
  { ...t,
    approvedBySenior: t.approvedBySenior or by == SeniorOwner,
    approvedByCaregiver: t.approvedByCaregiver or isCaregiverApprover(by) }

pure def alwaysQuoteConsistency(t: ConciergeTask): bool =
  ((t.phase == AwaitingApproval or t.phase == UncertainPending or t.phase == ObservedComplete) implies
    t.quotePresent and t.evidenceRef != "" and t.quoteRevision > 0) and
  (t.quotePresent implies t.caregiverRequired == needsCaregiverApproval(t.carePlan, t.budgetCapCents, t.quotedAmountCents))
```

### No spend or submission occurs without approval of the current quote

Submission is enabled only in `AwaitingApproval` for the exact current `quoteRevision` when the required actor has approved, and only when no prior submission is active or uncertain. Only the person's own tap, or a caregiver's in the Companion, submits: the AI and human concierge prepare the quote and point, and never submit. Submitting immediately enters `UncertainPending` and raises the duplicate-submission lock. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, the AI or human concierge submitted once the quote was approved.

```quint
pure def canSubmitApprovedTask(t: ConciergeTask, rev: int, by: ConciergeActor): bool =
  t.phase == AwaitingApproval and t.quotePresent and rev == t.quoteRevision and
  approvalSatisfied(t) and not(t.uncertainLocked) and not(t.submitted) and
  isHouseholdAuthor(by)

pure def submitApprovedTask(t: ConciergeTask, rev: int, by: ConciergeActor): OrchestrationStep = {
  state: { ...t,
    phase: UncertainPending,
    submitted: true,
    submissionCount: t.submissionCount + 1,
    uncertainLocked: true },
  out: List(SubmitConciergeOrder({
    vaultSlice: t.contextSlice,
    amountCents: t.quotedAmountCents,
    revision: t.quoteRevision,
    attemptNumber: t.submissionCount + 1
  }))
}

pure def alwaysNoSpendWithoutQuotedApproval(t: ConciergeTask): bool =
  (t.submitted implies t.quotePresent and t.submissionCount > 0 and approvalSatisfied(t)) and
  ((t.submitted and t.quotedAmountCents > t.budgetCapCents) implies t.caregiverRequired and t.approvedByCaregiver)

pure def stepNoUnapprovedSubmissionEmitted(before: ConciergeTask, after: ConciergeTask, out: List[OrchestrationEffect]): bool =
  out.length() > 0 implies
    before.phase == AwaitingApproval and before.quotePresent and approvalSatisfied(before) and
    not(before.uncertainLocked) and after.phase == UncertainPending and after.uncertainLocked
```

## Story: Lock uncertain outcomes and complete only on observed confirmation

> As an older adult or caregiver, I want an in-flight or uncertain provider submission locked against duplicate ordering, escalated cleanly to a human specialist when needed and marked complete only when the provider's confirmation is observed.

### Uncertain submissions block duplicate execution until an authoritative outcome is observed

While a task is in `UncertainPending`, `uncertainLocked` stays true: neither a new quote nor a second submission nor a cancellation can fire. An authoritative confirmation with a non-empty reference moves the task to `ObservedComplete`. A verified provider failure clears the lock and routes the task to `HumanEscalated` with approvals cleared so a human specialist can verify before any new quote.

```quint
pure def canEscalateToHuman(t: ConciergeTask, by: ConciergeActor): bool =
  (t.phase == Scoping or t.phase == AIExecuting or t.phase == AwaitingApproval) and
  not(t.uncertainLocked) and not(t.submitted) and
  (by == ConciergeAi or isHouseholdAuthor(by))

pure def escalateToHuman(t: ConciergeTask, by: ConciergeActor): ConciergeTask =
  { ...t,
    phase: HumanEscalated,
    quotePresent: false,
    approvedBySenior: false,
    approvedByCaregiver: false,
    caregiverRequired: false }

pure def canObserveProviderOutcome(t: ConciergeTask, confirmed: bool, confirmationRef: str, by: ConciergeActor): bool =
  t.phase == UncertainPending and t.uncertainLocked and t.submitted and by == ProviderObserver and
  (confirmed implies confirmationRef != "")

pure def observeProviderOutcome(t: ConciergeTask, confirmed: bool, confirmationRef: str, by: ConciergeActor): ConciergeTask =
  if (confirmed)
    { ...t, phase: ObservedComplete, uncertainLocked: false, providerConfirmationRef: confirmationRef }
  else
    { ...t,
      phase: HumanEscalated,
      uncertainLocked: false,
      submitted: false,
      quotePresent: false,
      approvedBySenior: false,
      approvedByCaregiver: false,
      caregiverRequired: false,
      providerConfirmationRef: "" }

pure def canCancelTask(t: ConciergeTask, by: ConciergeActor): bool =
  (t.phase == Scoping or t.phase == AIExecuting or t.phase == AwaitingApproval or t.phase == HumanEscalated) and
  not(t.uncertainLocked) and not(t.submitted) and isHouseholdAuthor(by)

pure def cancelTask(t: ConciergeTask, by: ConciergeActor): ConciergeTask =
  { ...t,
    phase: Cancelled,
    quotePresent: false,
    approvedBySenior: false,
    approvedByCaregiver: false,
    caregiverRequired: false }

pure def alwaysUncertainOutcomeBlocksDuplicateSubmit(t: ConciergeTask): bool =
  (t.phase == UncertainPending iff t.uncertainLocked) and
  (t.uncertainLocked implies t.submitted and t.submissionCount > 0) and
  ((t.phase == Scoping or t.phase == AIExecuting or t.phase == AwaitingApproval or t.phase == HumanEscalated or t.phase == Cancelled) implies
    not(t.submitted) and not(t.uncertainLocked))

pure def alwaysOnlyObservedConfirmationMarksComplete(t: ConciergeTask): bool =
  (t.phase == ObservedComplete implies t.providerConfirmationRef != "" and t.submitted and not(t.uncertainLocked)) and
  (t.phase != ObservedComplete implies t.providerConfirmationRef == "")

pure def stepUncertainOutcomePreventsDuplicateSubmit(before: ConciergeTask, after: ConciergeTask, out: List[OrchestrationEffect]): bool =
  before.uncertainLocked implies after.submissionCount == before.submissionCount and out.length() == 0
```

### Every lifecycle branch is reachable in simulation

Routine under-cap execution, caregiver co-sign above cap, human escalation, verified failure recovery and cancellation are all reachable from intake.

```quint
pure val budgetCapCentsValues = Set(0, 5000, 10000)
pure val amountCentsValues = Set(0, 3500, 12000)
pure val revValues = Set(0, 1, 2, 3)
pure val evidenceRefValues = Set("", "quote-ev-1")
pure val confirmationRefValues = Set("", "conf-9001")

pure def sometimesObservedComplete(t: ConciergeTask): bool =
  t.phase == ObservedComplete and t.providerConfirmationRef != ""

pure def sometimesCaregiverCoSignedOverCap(t: ConciergeTask): bool =
  t.phase == ObservedComplete and t.quotedAmountCents > t.budgetCapCents and t.approvedByCaregiver

pure def sometimesHumanEscalatedAfterFailure(t: ConciergeTask): bool =
  t.phase == HumanEscalated and t.submissionCount > 0

pure def sometimesUncertainPending(t: ConciergeTask): bool =
  t.phase == UncertainPending and t.uncertainLocked

pure def sometimesCancelled(t: ConciergeTask): bool =
  t.phase == Cancelled

pure val eval_witness_sometimesObservedComplete = (
  ("intakeTask", Independent, RideSlice, 5000, false, SeniorOwner),
  ("beginAiExecution", ConciergeAi),
  ("presentQuote", 3500, "quote-ev-1", ConciergeAi),
  ("approveQuote", 1, SeniorOwner),
  ("submitApprovedTask", 1, SeniorOwner),
  ("observeProviderOutcome", true, "conf-9001", ProviderObserver)
)

pure val eval_witness_sometimesCaregiverCoSignedOverCap = (
  ("intakeTask", Collaborative, GrocerySlice, 5000, false, SeniorOwner),
  ("beginAiExecution", ConciergeAi),
  ("presentQuote", 12000, "quote-ev-1", ConciergeAi),
  ("approveQuote", 1, PrimaryCaregiver),
  ("submitApprovedTask", 1, SeniorOwner),
  ("observeProviderOutcome", true, "conf-9001", ProviderObserver)
)

pure val eval_witness_sometimesHumanEscalatedAfterFailure = (
  ("intakeTask", Independent, AppointmentSlice, 5000, false, SeniorOwner),
  ("beginAiExecution", ConciergeAi),
  ("presentQuote", 0, "quote-ev-1", ConciergeAi),
  ("approveQuote", 1, SeniorOwner),
  ("submitApprovedTask", 1, SeniorOwner),
  ("observeProviderOutcome", false, "", ProviderObserver)
)
```
