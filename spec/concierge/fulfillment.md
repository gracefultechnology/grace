# Provider operations: approval, dispatch, uncertain outcome and confirmed outcome

Every provider write that Grace sends for a household (a ride booking or
cancellation, a Checkbook check, a shopping-list handoff) is one durable
provider operation. The operation is created in the same household transaction
that reads the current approval, anchored to that approval's revision and the
approved amount or provider quote, and given one stable idempotency key before
anything leaves Grace. Dispatch, acknowledgment, timeouts, provider callbacks,
status polling and manual recovery all move the same operation through the
same transitions, so a repeated tap, a retry, a restart or a replayed callback
can never cause a second transaction, and only an observed provider outcome
marks the operation confirmed.

## Story: Dispatch an approved provider write exactly once

> As Margaret or Susan, I want one tap on an approved ride, check or shopping
> list to reach the provider exactly once, even if I tap twice, the network
> drops or Grace restarts, so that I am never charged or booked twice.

### An operation is admitted once for the current approval, anchored to its revision, amount and idempotency key

Only the household tap that satisfies the current approval admits an
operation. Admission records the approval revision, the approved amount in
integer minor units and the idempotency key derived from the household,
vertical, subject and that anchor. A second tap on the same anchor finds the
admitted operation and admits nothing new. The anchor and the key never change
afterwards.

```quint
type FulfillmentActor = HouseholdTap | DispatchWorker | ProviderAdapter | ReconcileWorker | OperationsDesk
type OperationPhase = OpNone | OpAdmitted | OpDispatching | OpAccepted | OpUncertain | OpConfirmed | OpCompleted | OpFailed | OpCancelled
type ObservedStatus = SawAccepted | SawConfirmed | SawCompleted | SawFailed | SawCancelled
type ProviderOperation = {
  phase: OperationPhase,
  approvalRevision: int,
  amountCents: int,
  idempotencyKey: str,
  providerRef: str,
  attempts: int,
  evidenceRef: str,
  statusRank: int,
  appliedEvents: int,
  ignoredEvents: int,
  manuallyResolved: bool
}

pure val initial: ProviderOperation = {
  phase: OpNone,
  approvalRevision: 0,
  amountCents: 0,
  idempotencyKey: "",
  providerRef: "",
  attempts: 0,
  evidenceRef: "",
  statusRank: 0,
  appliedEvents: 0,
  ignoredEvents: 0,
  manuallyResolved: false
}

pure def isTerminalPhase(p: OperationPhase): bool =
  p == OpCompleted or p == OpFailed or p == OpCancelled

pure def isOpenPhase(p: OperationPhase): bool =
  p == OpAdmitted or p == OpDispatching or p == OpAccepted or p == OpUncertain or p == OpConfirmed

pure def statusRankOf(s: ObservedStatus): int =
  if (s == SawAccepted) 1 else if (s == SawConfirmed) 2 else 3

pure def phaseForStatus(s: ObservedStatus): OperationPhase =
  if (s == SawAccepted) OpAccepted
  else if (s == SawConfirmed) OpConfirmed
  else if (s == SawCompleted) OpCompleted
  else if (s == SawFailed) OpFailed
  else OpCancelled

pure def needsEvidence(s: ObservedStatus): bool =
  s == SawConfirmed or s == SawCompleted

pure def canAdmitOperation(o: ProviderOperation, revision: int, amountCents: int, key: str, by: FulfillmentActor): bool =
  o.phase == OpNone and revision > 0 and amountCents >= 0 and key != "" and by == HouseholdTap

pure def admitOperation(o: ProviderOperation, revision: int, amountCents: int, key: str, by: FulfillmentActor): ProviderOperation =
  { ...o, phase: OpAdmitted, approvalRevision: revision, amountCents: amountCents, idempotencyKey: key }

pure def alwaysAnchoredWhenAdmitted(o: ProviderOperation): bool =
  (o.phase != OpNone implies o.approvalRevision > 0 and o.amountCents >= 0 and o.idempotencyKey != "") and
  (o.phase == OpNone implies o.attempts == 0 and o.providerRef == "" and o.idempotencyKey == "")

pure def stepAnchorNeverChanges(before: ProviderOperation, via: str, after: ProviderOperation): bool =
  before.phase != OpNone implies
    after.approvalRevision == before.approvalRevision and
    after.amountCents == before.amountCents and
    after.idempotencyKey == before.idempotencyKey
```

### Dispatch sends the stable key once per attempt, and an uncertain attempt is never resent blind

The dispatch worker begins an attempt only from `OpAdmitted`. A provider
acknowledgment with a reference moves the operation to `OpAccepted`, a definite
rejection to `OpFailed`, and a timeout or lost response, which may have had a
side effect, to `OpUncertain`. A restarted worker that finds a stale
`OpDispatching` attempt treats it the same way. From `OpUncertain` only
reconciliation by the same key or reference may proceed: a provider that has
no record of the key returns the operation to `OpAdmitted`, and the next
attempt reuses the same key.

```quint
pure def canBeginDispatch(o: ProviderOperation, by: FulfillmentActor): bool =
  o.phase == OpAdmitted and by == DispatchWorker

pure def beginDispatch(o: ProviderOperation, by: FulfillmentActor): ProviderOperation =
  { ...o, phase: OpDispatching, attempts: o.attempts + 1 }

pure def canRecordProviderAck(o: ProviderOperation, ref: str, by: FulfillmentActor): bool =
  by == DispatchWorker and ref != "" and
  (o.phase == OpDispatching or
    ((o.phase == OpAccepted or o.phase == OpConfirmed or isTerminalPhase(o.phase)) and o.providerRef == ref))

pure def recordProviderAck(o: ProviderOperation, ref: str, by: FulfillmentActor): ProviderOperation =
  if (o.phase == OpDispatching)
    { ...o, phase: OpAccepted, providerRef: ref, statusRank: if (o.statusRank > 1) o.statusRank else 1 }
  else
    { ...o, ignoredEvents: o.ignoredEvents + 1 }

pure def canRecordDefiniteRejection(o: ProviderOperation, by: FulfillmentActor): bool =
  o.phase == OpDispatching and by == DispatchWorker

pure def recordDefiniteRejection(o: ProviderOperation, by: FulfillmentActor): ProviderOperation =
  { ...o, phase: OpFailed }

pure def canRecordDispatchTimeout(o: ProviderOperation, by: FulfillmentActor): bool =
  o.phase == OpDispatching and (by == DispatchWorker or by == ReconcileWorker)

pure def recordDispatchTimeout(o: ProviderOperation, by: FulfillmentActor): ProviderOperation =
  { ...o, phase: OpUncertain }

pure def canReconcileNotFound(o: ProviderOperation, by: FulfillmentActor): bool =
  o.phase == OpUncertain and o.providerRef == "" and by == ReconcileWorker

pure def reconcileNotFound(o: ProviderOperation, by: FulfillmentActor): ProviderOperation =
  { ...o, phase: OpAdmitted }

pure def alwaysAttemptedBeforeOutcome(o: ProviderOperation): bool =
  (o.phase == OpDispatching or o.phase == OpAccepted or o.phase == OpUncertain or o.phase == OpConfirmed or o.phase == OpCompleted or o.phase == OpCancelled) implies
    o.attempts > 0 or o.manuallyResolved

pure def stepDispatchOnlyFromAdmitted(before: ProviderOperation, via: str, after: ProviderOperation): bool =
  (after.attempts > before.attempts implies before.phase == OpAdmitted and after.attempts == before.attempts + 1) and
  (before.phase == OpUncertain implies after.attempts == before.attempts)
```

## Story: Settle uncertain and confirmed outcomes only from observed provider evidence

> As Margaret or Susan, I want Grace to say a ride, check or list is done only
> when the provider says so, to keep a lost or late answer locked until it is
> resolved, and to ignore repeated or out-of-order provider news.

### Callbacks and polling apply the same status transitions, ignore duplicates and never regress

A verified provider callback and a status poll are the same observation: a
status (`SawAccepted`, `SawConfirmed`, `SawCompleted`, `SawFailed`,
`SawCancelled`) for the operation's provider reference, admitted from the
provider adapter or the reconcile worker. A status that arrives before the
dispatch acknowledgment is applied and the later acknowledgment is ignored. A
status ranked at or below the operation's current status, or arriving after a
terminal outcome, is counted as ignored and changes nothing else on the
operation, though one of the same rank for a booked ride still brings that ride
its news: the driver and car, or the pickup. Confirmed and
completed statuses carry evidence. Open phases before acceptance carry no
provider reference and rank `0`, while `OpAccepted` stays at rank `1` and
`OpConfirmed` at rank `2`. The provider reference, once known, never changes.
A settled ride booking is written onto its ride, even when the first reply was
lost: the ride takes the provider's reference, and the ride home, which is a
booking of its own, takes its own.

```quint
pure def canObserveProviderStatus(o: ProviderOperation, status: ObservedStatus, ref: str, evidenceRef: str, by: FulfillmentActor): bool =
  (by == ProviderAdapter or by == ReconcileWorker) and ref != "" and
  o.phase != OpNone and o.phase != OpAdmitted and
  (o.providerRef == "" or o.providerRef == ref) and
  (needsEvidence(status) implies evidenceRef != "")

pure def observeProviderStatus(o: ProviderOperation, status: ObservedStatus, ref: str, evidenceRef: str, by: FulfillmentActor): ProviderOperation =
  if (isTerminalPhase(o.phase) or statusRankOf(status) <= o.statusRank)
    { ...o, ignoredEvents: o.ignoredEvents + 1 }
  else
    { ...o,
      phase: phaseForStatus(status),
      providerRef: ref,
      statusRank: statusRankOf(status),
      evidenceRef: if (evidenceRef != "") evidenceRef else o.evidenceRef,
      appliedEvents: o.appliedEvents + 1 }

pure def alwaysConfirmedOnlyWithEvidence(o: ProviderOperation): bool =
  ((o.phase == OpConfirmed or o.phase == OpCompleted) implies o.providerRef != "" and o.evidenceRef != "") and
  (o.phase == OpAccepted implies o.providerRef != "")

pure def alwaysOpenPhaseMatchesRankAndRef(o: ProviderOperation): bool =
  ((o.phase == OpNone or o.phase == OpAdmitted or o.phase == OpDispatching or o.phase == OpUncertain) implies o.providerRef == "" and o.statusRank == 0) and
  (o.phase == OpAccepted implies o.statusRank == 1) and
  (o.phase == OpConfirmed implies o.statusRank == 2)

pure def stepProviderRefNeverChanges(before: ProviderOperation, via: str, after: ProviderOperation): bool =
  before.providerRef != "" implies after.providerRef == before.providerRef

pure def stepStatusNeverRegresses(before: ProviderOperation, via: str, after: ProviderOperation): bool =
  after.statusRank >= before.statusRank and
  (isTerminalPhase(before.phase) implies after.phase == before.phase and after.evidenceRef == before.evidenceRef)
```

### An operations specialist resolves a stuck operation only with recorded evidence

When reconciliation cannot settle an uncertain, stale or long-accepted
operation, an operations specialist checks the provider directly and records
the outcome with evidence. A confirmed resolution names the provider reference.
A resolution never applies to a settled operation.

```quint
pure def canResolveManually(o: ProviderOperation, confirmed: bool, ref: str, evidenceRef: str, by: FulfillmentActor): bool =
  by == OperationsDesk and evidenceRef != "" and
  (o.phase == OpDispatching or o.phase == OpUncertain or o.phase == OpAccepted) and
  (confirmed implies ref != "" and (o.providerRef == "" or o.providerRef == ref))

pure def resolveManually(o: ProviderOperation, confirmed: bool, ref: str, evidenceRef: str, by: FulfillmentActor): ProviderOperation =
  if (confirmed)
    { ...o, phase: OpConfirmed, providerRef: ref, statusRank: 2, evidenceRef: evidenceRef, manuallyResolved: true }
  else
    { ...o, phase: OpFailed, statusRank: 3, evidenceRef: evidenceRef, manuallyResolved: true }

pure def alwaysCountersNonNegative(o: ProviderOperation): bool =
  o.attempts >= 0 and o.statusRank >= 0 and o.statusRank <= 3 and o.appliedEvents >= 0 and o.ignoredEvents >= 0
```

### Single dispatch, timeout reconciliation, callback before acknowledgment, duplicate events and manual recovery are reachable

```quint
pure val revisionValues = Set(0, 1)
pure val amountCentsValues = Set(0, 4200)
pure val keyValues = Set("", "op-key-1")
pure val refValues = Set("", "trip-1", "trip-2")
pure val evidenceRefValues = Set("", "evt-1")

pure def sometimesCompletedOnce(o: ProviderOperation): bool =
  o.phase == OpCompleted and o.attempts == 1 and o.evidenceRef != ""

pure def sometimesUncertainReconciled(o: ProviderOperation): bool =
  o.phase == OpConfirmed and o.attempts == 1 and o.appliedEvents > 0 and o.statusRank == 2 and not(o.manuallyResolved)

pure def sometimesRedispatchedWithSameKey(o: ProviderOperation): bool =
  o.phase == OpAccepted and o.attempts == 2

pure def sometimesDuplicateIgnored(o: ProviderOperation): bool =
  o.phase == OpCompleted and o.ignoredEvents > 0

pure def sometimesManuallyResolved(o: ProviderOperation): bool =
  o.manuallyResolved and o.phase == OpConfirmed

pure val eval_witness_sometimesCompletedOnce = (
  ("admitOperation", 1, 4200, "op-key-1", HouseholdTap),
  ("beginDispatch", DispatchWorker),
  ("recordProviderAck", "trip-1", DispatchWorker),
  ("observeProviderStatus", SawCompleted, "trip-1", "evt-1", ProviderAdapter)
)

pure val eval_witness_sometimesUncertainReconciled = (
  ("admitOperation", 1, 4200, "op-key-1", HouseholdTap),
  ("beginDispatch", DispatchWorker),
  ("recordDispatchTimeout", DispatchWorker),
  ("observeProviderStatus", SawConfirmed, "trip-1", "evt-1", ReconcileWorker)
)

pure val eval_witness_sometimesRedispatchedWithSameKey = (
  ("admitOperation", 1, 4200, "op-key-1", HouseholdTap),
  ("beginDispatch", DispatchWorker),
  ("recordDispatchTimeout", ReconcileWorker),
  ("reconcileNotFound", ReconcileWorker),
  ("beginDispatch", DispatchWorker),
  ("recordProviderAck", "trip-2", DispatchWorker)
)

pure val eval_witness_sometimesDuplicateIgnored = (
  ("admitOperation", 1, 4200, "op-key-1", HouseholdTap),
  ("beginDispatch", DispatchWorker),
  ("observeProviderStatus", SawCompleted, "trip-1", "evt-1", ProviderAdapter),
  ("recordProviderAck", "trip-1", DispatchWorker),
  ("observeProviderStatus", SawAccepted, "trip-1", "", ProviderAdapter)
)

pure val eval_witness_sometimesManuallyResolved = (
  ("admitOperation", 1, 4200, "op-key-1", HouseholdTap),
  ("beginDispatch", DispatchWorker),
  ("recordDispatchTimeout", DispatchWorker),
  ("resolveManually", true, "trip-1", "evt-1", OperationsDesk)
)
```
