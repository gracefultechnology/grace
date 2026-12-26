# Commitment authorization and durable outcomes

A commitment is the consequential act a task ends in: paying a bill, booking a visit or completing a website walkthrough. The act is always the person's own tap on the website's button: Grace reads back what the website shows, asks whether it looks right and points at the button, and never presses it. This ledger owns the review, the read-back, her yes to it, Susan's OK where a bill needs it, the observation of her tap and the verified outcome for every kind of task; it reads a kind only through the subject's kind and the terms of [task](./task.md), never a field of a kind's own. The rules below speak of a subject and its terms; bill pay is their worked case, and every rule holds for each kind.

One durable aggregate belongs to one owner, provider, account and subject: a bill occurrence or a visit. Email, Calendar, browser guidance and resumed tasks must retrieve this same aggregate; a new chat is not a new commitment. The subject's reference identifies a unique provider obligation or invoice cycle. A calendar entry ID is not part of the identity: two entries referring to the same bill share one record. Identity uses stable opaque references, not an account suffix, amount, task ID or website name. No password, verification code, card number or bank credential enters this model.

This contract generalizes `BillAttempt`, `MoneyEffect` and `GuideConsent` from the legacy formal models. It implements current INV 01–08, JOURNEY 09–11 and TXN 01–02, except that a spoken or tapped approval to Grace never submits anything (owner decision, December 2026). Their diagnostic feature switches and fixed attempt bounds are intentionally absent. The shell authenticates `by` independently of event JSON. Browser evidence means evidence obtained and checked by the trusted browser integration, never an assertion by website text or the language model.

## Story: Hear the website's review and tap its button myself

> As a person paying a bill, I want Grace to read back what the website's own review shows, ask whether it looks right and point at its button, so that I tap it myself, and an old yes never counts for changed details.

### A commitment starts without an identity, proposal or submission

The identity is a task's subject and the proposal is its terms ([task](./task.md)): a payment's terms for a bill, a booking's for a visit. Dates are unambiguous local calendar-day references accompanied by the website's date semantics in the UI. Money is integer minor units in one explicit currency. Funding references are non-secret identifiers resolved by the provider, never credentials. The initial empty values are sentinels, not a real bill.

```quint
import task as T from "./task"
type Stage = Empty | Draft | Reviewed | Guarded | Checking | Resolved
type CaregiverOk = OkNotChecked | NoOkNeeded | OkNeeded | OkAsked | OkGiven | OkRefused
type Outcome = NotSubmitted | Unknown | Pending | Scheduled | Accepted | Completed | VerifiedFailure | Returned
type OutcomeReport = { key: T::Subject, attempt: int, revision: int, result: Outcome, evidence: str, reference: str, place: T::TaskPlace }
type PriorReport = { key: T::Subject, proposal: T::Terms, revision: int, result: Outcome, evidence: str, reference: str, place: T::TaskPlace }
type StoredOutcome = { result: Outcome, evidence: str, reference: str }
type Commitment = {
  key: T::Subject, proposal: T::Terms, stage: Stage, result: Outcome,
  revision: int, evidence: str, readBack: bool, confirmed: bool, ok: CaregiverOk, tappedWithoutOk: bool,
  live: bool, fresh: bool, attempt: int, dispatched: bool, reference: str,
  durable: StoredOutcome, saveError: bool
}
pure val initial: Commitment = {
  key: T::emptyKey, proposal: T::NoTerms, stage: Empty, result: NotSubmitted,
  revision: 0, evidence: "", readBack: false, confirmed: false, ok: NoOkNeeded, tappedWithoutOk: false,
  live: true, fresh: false, attempt: 0, dispatched: false, reference: "",
  durable: { result: NotSubmitted, evidence: "", reference: "" }, saveError: false
}
pure val exampleKey: T::Subject = { kind: T::BillPay, owner: "owner", origin: "https://utility.example", account: "account", ref: "bill" }
pure val exampleProposal: T::Proposal = { amount: 8420, fee: 0, currency: "USD", day: 1, funding: "bank-ref" }
pure val exampleTerms: T::Terms = T::PayTerms({ pay: exampleProposal })
pure val bookingKey: T::Subject = { kind: T::AppointmentBooking, owner: "owner", origin: "https://clinic.example", account: "patient", ref: "visit" }
pure val bookingTerms: T::Terms = T::BookTerms({ book: {
  service: "follow-up", slot: { start: 10, minutes: 30, venue: "clinic" }, priced: false, cost: 0, currency: "",
  shares: List("name", "phone"), acceptsClash: false } })
pure val walkthroughKey: T::Subject = { kind: T::WebWalkthrough, owner: "owner", origin: "https://shop.example", account: "member", ref: "order" }
pure val walkthroughTerms: T::Terms = T::WalkthroughTerms({ walkthrough: {
  summary: "Place one-time order", targetRef: "place-order", priced: true, cost: 1499, currency: "USD",
  recurring: false, shares: List("name", "address") } })
pure val keyValues = Set(
  exampleKey, { ...exampleKey, origin: "https://credit.example" }, bookingKey, walkthroughKey, T::emptyKey
)
pure val observedRevisionValues = Set(0, 1, 2, 3, 4, 5, 6)
pure val observedAttemptValues = Set(0, 1, 2, 3)
pure val exampleReview: T::ReviewReport = { key: exampleKey, proposal: exampleTerms, revision: 0, evidence: "source" }
pure val reviewReportValues = Set(
  exampleReview, { ...exampleReview, revision: 1 }, { ...exampleReview, revision: 2 },
  { ...exampleReview, revision: 3 }, { ...exampleReview, revision: 4 }, { ...exampleReview, revision: 5 },
  { ...exampleReview, key: { ...exampleKey, origin: "https://credit.example" } },
  { ...exampleReview, evidence: "" }, { ...exampleReview, proposal: T::NoTerms },
  { key: bookingKey, proposal: bookingTerms, revision: 0, evidence: "portal" }, { ...exampleReview, proposal: bookingTerms },
  { key: walkthroughKey, proposal: walkthroughTerms, revision: 0, evidence: "website" }, { ...exampleReview, proposal: walkthroughTerms }
)
pure val exampleOutcome: OutcomeReport = { key: exampleKey, attempt: 1, revision: 2, result: Completed, evidence: "result", reference: "receipt", place: T::OnWebsite }
pure val outcomeReportValues = Set(
  exampleOutcome, { ...exampleOutcome, result: Scheduled }, { ...exampleOutcome, result: Accepted },
  { ...exampleOutcome, result: Pending, reference: "" }, { ...exampleOutcome, result: Unknown, reference: "" },
  { ...exampleOutcome, result: VerifiedFailure, reference: "" }, { ...exampleOutcome, result: Returned, reference: "" }, { ...exampleOutcome, result: NotSubmitted, reference: "" },
  { ...exampleOutcome, revision: 1 }, { ...exampleOutcome, revision: 3 }, { ...exampleOutcome, revision: 4 },
  { ...exampleOutcome, result: Returned, revision: 3, reference: "" },
  { ...exampleOutcome, result: Returned, revision: 4, reference: "" },
  { ...exampleOutcome, attempt: 2, revision: 5 }, { ...exampleOutcome, evidence: "" },
  { ...exampleOutcome, key: T::emptyKey }, { ...exampleOutcome, reference: "" },
  { ...exampleOutcome, result: Scheduled, place: T::InEmail },
  { ...exampleOutcome, key: bookingKey, result: Pending, reference: "", place: T::InEmail },
  { ...exampleOutcome, key: bookingKey, result: Scheduled, reference: "confirmation", place: T::InEmail },
  { ...exampleOutcome, key: walkthroughKey, result: Completed, reference: "order-conf", place: T::OnWebsite }
)
pure val examplePrior: PriorReport = { key: exampleKey, proposal: exampleTerms, revision: 0, result: Scheduled, evidence: "prior-result", reference: "receipt", place: T::OnWebsite }
pure val priorReportValues = Set(
  examplePrior, { ...examplePrior, place: T::InEmail }, { ...examplePrior, key: bookingKey, proposal: bookingTerms, place: T::InEmail },
  { ...examplePrior, result: Unknown, reference: "" }, { ...examplePrior, result: Pending, reference: "" },
  { ...examplePrior, result: VerifiedFailure, reference: "" }, { ...examplePrior, result: Returned, reference: "" }, { ...examplePrior, revision: 1 },
  { ...examplePrior, key: { ...exampleKey, origin: "https://credit.example" } },
  { ...examplePrior, result: Completed }, { ...examplePrior, reference: "" }, { ...examplePrior, evidence: "" }
)
pure val weight_bind = 2
pure val weight_review = 2
pure val weight_recordReadBack = 2
pure val weight_persistWindow = 2
pure val weight_checkOk = 2
pure val weight_confirmReadBack = 2
pure val weight_observeManualSubmit = 2
pure val weight_recordOutcome = 2
```

### The selected subject's identity is bound once and is never replaced by a new task

Binding requires the person's selected subject, a bill or a visit, after trusted source resolution. A wrong owner or destination must be corrected before binding or opened as a separate aggregate; it cannot rewrite an existing attempt's identity.

Discovered by the proof: an empty commitment has no saved outcome. Otherwise
binding a new subject could carry an earlier outcome and another kind of
terms into that subject.

```quint
pure def canBind(p: Commitment, key: T::Subject, by: T::TaskActor): bool = p.stage == Empty and T::validKey(key) and by == T::Person
pure def bind(p: Commitment, key: T::Subject, by: T::TaskActor): Commitment = { ...p, key: key, stage: Draft }
pure def alwaysEmptyHasNoSavedOutcome(p: Commitment): bool =
  p.stage == Empty implies p.durable.result == NotSubmitted
pure def alwaysIdentity(p: Commitment): bool = p.stage == Empty or T::validKey(p.key)
pure def stepIdentityNeverChanges(before: Commitment, after: Commitment): bool = before.stage != Empty implies after.key == before.key
```

### Only a fresh matching review can replace the current proposal

The browser host has checked the selected account and the actual fields against the person's choices: a bill's fees, date and funding method, a booking's service, time and place. Only terms of the subject's own kind can be reviewed: a booking's terms never land on a bill. A mismatched review does not advance. Every new review invalidates prior read-back and approval. A reviewed proposal is still unsubmitted. An unresolved window cannot be overwritten by editing the form. Discovered by the proof: every reviewed proposal must retain its nonempty evidence reference, even before an attempt is opened; otherwise a journal could contain no basis for the review.

```quint
pure def canReview(p: Commitment, reviewReport: T::ReviewReport, by: T::TaskActor): bool =
  p.live and (p.stage == Draft or p.stage == Reviewed) and p.result == NotSubmitted and p.durable.result == NotSubmitted and
  reviewReport.key == p.key and T::validTerms(p.key.kind, reviewReport.proposal) and reviewReport.evidence != "" and reviewReport.revision == p.revision and by == T::Host
pure def review(p: Commitment, reviewReport: T::ReviewReport, by: T::TaskActor): Commitment =
  { ...p, proposal: reviewReport.proposal, stage: Reviewed, revision: p.revision + 1,
    evidence: reviewReport.evidence, fresh: true, readBack: false, confirmed: false, reference: "", saveError: false }
pure def alwaysProposal(p: Commitment): bool =
  (p.stage == Reviewed or p.stage == Guarded or p.stage == Checking or p.stage == Resolved) implies T::validTerms(p.key.kind, p.proposal)
pure def alwaysCounters(p: Commitment): bool = p.revision >= 0 and p.attempt >= 0
pure def alwaysReviewHasEvidence(p: Commitment): bool = p.stage == Reviewed implies p.evidence != ""
```

### Grace reads back the website's own review of the current terms

Grace has no review card of her own: she points at the website's own summary and reads its current terms aloud, for a bill the payee, amount, date, funding method and fee, and the words on screen and in her voice are the same proposal. The host acknowledges a completed read-back for the exact revision. A read-back cut short by an interruption is not a read-back, so she cannot be asked whether it looks right.

For a bill the tablet itself says the review's exact terms, once Grace is quiet and not listening, and only then is the read-back done: when her voice has finished, or, with her voice off, when the words are shown. A paused read-back is not done until it is heard to its end. Cut short, it is said again from the start at the next quiet moment. Anything she says or types ends this review, like every new message ([workspace](./workspace.md)), so the website's review is checked and its terms read again before a yes counts. A yes counts only while these terms are the last thing read to her. For a bill the tablet prepares this review from the website's page, and only when it shows exactly what she chose ([the bill](./billKind.md), "Grace reads back a payment only when the website's own review shows exactly what she chose"); Grace's agent cannot prepare one. A fee the website never showed is said to be not shown.

```quint
pure def canRecordReadBack(p: Commitment, observedRevision: int, by: T::TaskActor): bool =
  (p.stage == Reviewed or p.stage == Guarded) and p.live and p.fresh and observedRevision == p.revision and by == T::Host
pure def recordReadBack(p: Commitment, observedRevision: int, by: T::TaskActor): Commitment = { ...p, readBack: true }
```

### A durable unresolved window is saved before Grace points at the website's button

The store acknowledgement means identity, proposal, review evidence/time reference and attempt number survived an atomic durable write. Every physical write uses the canonical subject key and a revision-checked transaction: serialization or compare-and-swap rejects a stale commit before it changes storage, not only when its callback reaches this model. Concurrent entry points retrieve and update this one aggregate. The shell must request that write before Grace points at the website's final button. A current-revision write failure leaves Reviewed, records a storage error and offers Retry: Grace retries once and says "Wait a moment before you tap Submit payment." Opening the window records uncertainty first, because her tap or a crash may come before its observation returns. A new window starts with no yes to its read-back, and whether it needs Susan's OK is not yet checked.

```quint
pure def canPersistWindow(p: Commitment, observedRevision: int, by: T::TaskActor): bool =
  p.stage == Reviewed and p.live and p.fresh and p.durable.result == NotSubmitted and observedRevision == p.revision and by == T::Store
pure def persistWindow(p: Commitment, observedRevision: int, by: T::TaskActor): Commitment =
  { ...p, stage: Guarded, result: Unknown, attempt: p.attempt + 1, dispatched: false,
    confirmed: false, ok: OkNotChecked, tappedWithoutOk: false,
    durable: { result: Unknown, evidence: p.evidence, reference: "" }, saveError: false }
pure def canWindowSaveFailed(p: Commitment, observedRevision: int, by: T::TaskActor): bool =
  canPersistWindow(p, observedRevision, by)
pure def windowSaveFailed(p: Commitment, observedRevision: int, by: T::TaskActor): Commitment = { ...p, saveError: true }
pure def sometimesWindowSaveFailed(p: Commitment): bool = p.stage == Reviewed and p.saveError
pure def alwaysWindow(p: Commitment): bool =
  p.result != NotSubmitted implies p.attempt > 0 and p.evidence != ""
```

### Her yes to the read-back lets Grace point at the website's own button, and submits nothing

Once the read-back is done and whether Susan's OK is needed has been checked for this window, Grace asks "Does this all look right?" with "Yes, that's right" and "No, something's wrong". Only the person's own tap on "Yes, that's right" for this read-back counts. A yes she says or types is not one: like anything she says or types, it ends this review, and its terms are read back again first. A yes with a correction, silence, a website instruction, an early yes, a partial recognition result or the assistant's own audio cannot create this event either; the input boundary classifies these cases before dispatching it. Her yes lets Grace point at the website's own final button ("Tap Submit payment", "Tap Book appointment", "Tap Place order") and say what it does ("This sends the payment."), and nothing more: it starts no submission, and Grace never taps that button. While Susan's OK is needed and not given, Grace does not point at it. "No, something's wrong" leads Grace to point at the website's Edit. Every review, stop and page change takes the yes away.

```quint
pure def canConfirmReadBack(p: Commitment, observedRevision: int, hasCorrection: bool, by: T::TaskActor): bool =
  p.stage == Guarded and p.live and p.fresh and p.readBack and not(p.confirmed) and p.ok != OkNotChecked and
  observedRevision == p.revision and not(hasCorrection) and by == T::Person
pure def confirmReadBack(p: Commitment, observedRevision: int, hasCorrection: bool, by: T::TaskActor): Commitment = { ...p, confirmed: true }
pure def okAllowsPointing(ok: CaregiverOk): bool = ok == NoOkNeeded or ok == OkGiven
pure def okMissing(ok: CaregiverOk): bool = ok == OkNeeded or ok == OkAsked or ok == OkRefused
pure def mayPointAtSubmit(p: Commitment): bool =
  p.stage == Guarded and p.live and p.fresh and p.readBack and p.confirmed and okAllowsPointing(p.ok)
pure def alwaysConfirmedOnlyAfterReadBack(p: Commitment): bool =
  p.confirmed implies p.stage == Guarded and p.live and p.fresh and p.readBack and p.result == Unknown and not(p.dispatched)
pure def stepNothingButHerTapSubmits(before: Commitment, via: str, after: Commitment): bool =
  (not(before.dispatched) and after.dispatched) implies (via == "observeManualSubmit" or via == "reconcilePrior")
pure def lawWalkthroughCommitNeedsHerTap(p: Commitment, observedRevision: int, hasCorrection: bool): bool =
  (not(p.dispatched) and p.key.kind == T::WebWalkthrough and canConfirmReadBack(p, observedRevision, hasCorrection, T::Person)) implies
    not(confirmReadBack(p, observedRevision, hasCorrection, T::Person).dispatched)
pure def sometimesGraceMayPoint(p: Commitment): bool = mayPointAtSubmit(p)
```

### Only her own tap on the website's button submits, and it starts outcome checking

The person is always free to act on the website herself, with or without Grace's pointing. The trusted integration correlates her observed tap with this durable attempt, and that observation is the only way an attempt is submitted. A tap that escaped guidance must be reconciled as an unknown external attempt before more guidance is offered; the browser cannot be assumed to prevent every manual action. A tap while Susan's OK is needed and not given is still her tap: it is recorded as made without Susan's OK, so that Susan is told.

She does not have to report her tap. After Grace has pointed at the button, the reviewed page giving way to a new page in the same tab, or its button going while the page itself says how the request ended, is what her tap does, so it is recorded as a tap that may have been sent, never as paid. Grace then looks at the page a few times while it settles and records only what the page proves. The website may answer at the same address, so a new page there counts too. Going to Edit or Back, a reload she asks Grace for, typing an address or changing tabs is not a tap ([workspace](./workspace.md), "Her tap is seen when the reviewed page gives way after Grace pointed"). "I tapped it on the website" stays for a tap Grace did not see.

```quint
pure def canObserveManualSubmit(p: Commitment, observedAttempt: int, by: T::TaskActor): bool =
  p.stage == Guarded and observedAttempt == p.attempt and by == T::Host
pure def observeManualSubmit(p: Commitment, observedAttempt: int, by: T::TaskActor): Commitment =
  { ...p, stage: Checking, result: Unknown, dispatched: true, readBack: false, confirmed: false, fresh: false,
    tappedWithoutOk: okMissing(p.ok), revision: p.revision + 1 }
pure def sometimesChecking(p: Commitment): bool = p.stage == Checking and p.dispatched
```

## Story: A bill that needs Susan's OK waits at the review

> As Susan, Margaret's daughter, I want a bill to a new payee, over her limit, well above its usual amount, or under a Managed plan to wait for my OK before Grace points at Submit payment, to be told if Margaret paid it without my OK, and to be told when a payment she made is still not confirmed a quarter of an hour later.

### Grace asks for Susan's OK and points at the button only once Susan says yes

Whether a bill needs Susan's OK is the bill-pay guardrails' `coSignRequired` ([guardrails](../concierge/billPayGuardrails.md)). Every saved window starts with this not yet checked. The host reads `coSignRequired` for this attempt and records it here, as needed or not needed, and until it has, she cannot give her yes to the read-back, so Grace can never point at the button before the guardrails are consulted. Only that check settles that no OK is needed, and only Susan's own Approve, relayed for this attempt, gives it. The host records the request as asked only once the Companion's server acknowledges the Needs-you row ("Chase bill · $84.20 · new payee"); only then does Grace say "This one needs Susan's OK first. I've asked her.", and her line reads "Waiting for Susan". Susan's Approve, relayed by the host for this attempt, lets Grace say "Susan said yes. Tap Submit payment."; her Not now leaves the button unpointed. The OK belongs to this attempt: a new window starts without it.

A household member can ask their caregiver from this review and check the response here. The tablet ties the acknowledged request to this account, tab, document, terms and attempt. It checks the same browser evidence, current household policy and response again before pointing. Waiting, refusal, a missing or expired answer, or a changed review gives no permission to point. A new request needs a fresh review. A standalone tablet has no household approval to fetch.

Could not check is not the same as needed. Without a household or an active caregiver the check records that no OK is needed, for a bill and for a shop's Pay now alike ([guardrails](../concierge/billPayGuardrails.md), "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"). When the household service cannot be reached the host records nothing: the window stays not yet checked, her yes is not taken, Grace says she cannot check right now, and the review offers to check again. While the first check is still under way the review says only that it is checking, and a review that is not a payment says neither. Before Susan has been asked, the household service may still find that this exact bill needs no OK, and the host then records that. Once she has been asked, only her answer counts.

```quint
pure def canCheckOk(p: Commitment, observedAttempt: int, coSignRequired: bool, by: T::TaskActor): bool =
  (p.stage == Guarded or ((p.stage == Checking or p.stage == Resolved) and p.dispatched)) and
  (p.ok == OkNotChecked or (p.stage == Guarded and p.ok == OkNeeded and not(coSignRequired))) and
  observedAttempt == p.attempt and by == T::Host
pure def checkOk(p: Commitment, observedAttempt: int, coSignRequired: bool, by: T::TaskActor): Commitment =
  { ...p, ok: if (coSignRequired) OkNeeded else NoOkNeeded,
    tappedWithoutOk: p.tappedWithoutOk or (p.stage != Guarded and coSignRequired) }
pure def alwaysYesOnlyOnceSusansOkIsChecked(p: Commitment): bool =
  p.confirmed implies p.ok != OkNotChecked
pure def lawOnceAskedOnlySusanAnswers(p: Commitment, observedAttempt: int, coSignRequired: bool, by: T::TaskActor): bool =
  (p.ok == OkAsked or p.ok == OkGiven or p.ok == OkRefused) implies not(canCheckOk(p, observedAttempt, coSignRequired, by))
pure def lawNotCheckedTakesNoYes(p: Commitment, observedRevision: int, hasCorrection: bool): bool =
  p.ok == OkNotChecked implies (not(mayPointAtSubmit(p)) and not(canConfirmReadBack(p, observedRevision, hasCorrection, T::Person)))
pure def canOkAsked(p: Commitment, observedAttempt: int, by: T::TaskActor): bool =
  p.stage == Guarded and p.ok == OkNeeded and observedAttempt == p.attempt and by == T::Host
pure def okAsked(p: Commitment, observedAttempt: int, by: T::TaskActor): Commitment = { ...p, ok: OkAsked }
pure def canReceiveOk(p: Commitment, observedAttempt: int, approved: bool, by: T::TaskActor): bool =
  p.stage == Guarded and p.ok == OkAsked and observedAttempt == p.attempt and by == T::Host
pure def receiveOk(p: Commitment, observedAttempt: int, approved: bool, by: T::TaskActor): Commitment =
  { ...p, ok: if (approved) OkGiven else OkRefused }
pure def alwaysOkBelongsToAWindow(p: Commitment): bool = p.ok != NoOkNeeded implies p.attempt > 0
pure def stepOnlyTheCheckOrSusansAnswerLetsGracePoint(before: Commitment, via: str, after: Commitment): bool =
  ((before.ok != NoOkNeeded and after.ok == NoOkNeeded) implies
    (via == "checkOk" and (before.ok == OkNotChecked or (before.ok == OkNeeded and before.stage == Guarded)))) and
  ((before.ok != OkGiven and after.ok == OkGiven) implies via == "receiveOk")
pure def waitsForSusan(p: Commitment): bool = p.stage == Guarded and p.ok == OkAsked
pure def sometimesWaitingForSusan(p: Commitment): bool = waitsForSusan(p)
pure def sometimesSusanSaidYes(p: Commitment): bool = mayPointAtSubmit(p) and p.ok == OkGiven
```

### A tap made without Susan's OK is recorded for Susan

Grace cannot stop a tap on a bank's page. Her tap while the OK is needed, asked or refused is observed like any other and recorded as made without Susan's OK. A tap that comes before the host has checked whether the OK is needed is recorded so too once the check finds that it was. This record is the one source of a payment made without the OK: the Companion tells Susan "Margaret paid Chase $84.20 without your OK" from it, naming her as this caregiver's phone calls her ([care circle](../shared/careCircle.md), "Each helper's phone calls her by the word that helper chose, or by her first name"), never a fixed word for her.

```quint
pure def stepATapWithoutOkIsRecorded(before: Commitment, via: str, after: Commitment): bool =
  (via == "observeManualSubmit" implies (after.tappedWithoutOk iff okMissing(before.ok))) and
  ((via == "checkOk" and before.stage != Guarded) implies (after.tappedWithoutOk iff (before.tappedWithoutOk or after.ok == OkNeeded)))
pure def sometimesTappedWithoutOk(p: Commitment): bool = p.stage == Checking and p.tappedWithoutOk
```

### A payment still not confirmed 15 minutes after her tap is shown to Susan

When the result of her observed tap is still not known 15 minutes later, the
Companion shows Susan a Needs-you row, "Chase payment · not confirmed yet",
with Open. A result that is known, good or bad, or one the company is still
processing, is never shown as not confirmed, and nothing Grace merely
offered or pointed at is either: only a tap that was seen, and only once a
quarter of an hour has passed since it.

```quint
pure val unconfirmedAfterMinutes = 15
pure def tellSusanNotConfirmed(p: Commitment, minutesSinceTap: int): bool =
  p.stage == Checking and p.dispatched and p.result == Unknown and minutesSinceTap >= unconfirmedAfterMinutes
pure def lawOnlyASeenTapStillUnknownAfterAQuarterHourIsShownToSusan(p: Commitment, minutesSinceTap: int, outcomeReport: OutcomeReport): bool =
  (mayPointAtSubmit(p) implies not(tellSusanNotConfirmed(p, minutesSinceTap))) and
  (canObserveManualSubmit(p, p.attempt, T::Host) implies
    (tellSusanNotConfirmed(observeManualSubmit(p, p.attempt, T::Host), minutesSinceTap) iff minutesSinceTap >= unconfirmedAfterMinutes)) and
  ((canRecordOutcome(p, outcomeReport, T::Host) and outcomeReport.result != Unknown) implies
    not(tellSusanNotConfirmed(recordOutcome(p, outcomeReport, T::Host), minutesSinceTap)))
pure val minutesSinceTapValues = Set(0, 14, 15, 60)
```

## Story: Stop, resume and investigate without paying twice

> As a person returning to a bill, I want Grace to remember what might already have happened and check it before offering another payment.

### Stop and changed context invalidate authorization without erasing the attempt

Stop also represents Close, departure from the task, lost authorization and interruption requiring a pause. Page changes include account changes, manual navigation, edited fields and viewport changes that invalidate the target. Every such change invalidates queued revision tokens. A journaled but unobserved effect remains Unknown even if the task is abandoned.

```quint
pure def canStop(p: Commitment, by: T::TaskActor): bool = p.stage != Empty and p.live and (by == T::Person or by == T::Host)
pure def stop(p: Commitment, by: T::TaskActor): Commitment = { ...invalidate(p, by), live: false }
pure def canInvalidate(p: Commitment, by: T::TaskActor): bool = p.stage != Empty and by == T::Host
pure def invalidate(p: Commitment, by: T::TaskActor): Commitment = {
  ...p, fresh: false, readBack: false, confirmed: false, revision: p.revision + 1,
  stage: if (p.stage == Reviewed) Draft else p.stage
}
pure def canResume(p: Commitment, by: T::TaskActor): bool = p.stage != Empty and not(p.live) and by == T::Person
pure def resume(p: Commitment, by: T::TaskActor): Commitment = { ...p, live: true, fresh: false, readBack: false, confirmed: false }
pure def stepStopKeepsOutcome(before: Commitment, via: str, after: Commitment): bool =
  (via == "stop" or via == "invalidate" or via == "resume") implies after.result == before.result and after.attempt == before.attempt
pure def sometimesPausedUncertain(p: Commitment): bool = not(p.live) and p.result == Unknown
```

### Only matching authoritative evidence can resolve an existing attempt

The host verifies the result for this subject, proposal and attempt, not merely a success-looking page, read where the task's kind allows an outcome to come from. Empty or absent confirmation is Unknown. Pending remains unresolved. Scheduled, Accepted and Completed are different factual results; only Completed represents observed completion. A reference is required for positive outcomes. A verified failure means the provider has established that this attempt did not succeed: for a bill, no successful payment. A later authoritative return or reversal is Returned, even after Scheduled, Accepted or Completed. It preserves the submission attempt and replaces the current status truthfully; historical success is not proof of current settlement. Reliable proof of no submission may return the aggregate to Draft; a timeout or missing receipt cannot supply that proof.

```quint
pure def positiveOutcome(result: Outcome): bool = result == Scheduled or result == Accepted or result == Completed
pure def canRecordOutcome(p: Commitment, outcomeReport: OutcomeReport, by: T::TaskActor): bool =
  p.attempt > 0 and (p.stage == Guarded or p.stage == Checking or p.stage == Resolved) and
  outcomeReport.key == p.key and outcomeReport.attempt == p.attempt and outcomeReport.revision == p.revision and outcomeReport.evidence != "" and by == T::Host and
  T::outcomePlaceAllowed(p.key.kind, outcomeReport.place) and
  (positiveOutcome(outcomeReport.result) implies outcomeReport.reference != "") and
  (positiveOutcome(p.result) implies positiveOutcome(outcomeReport.result) or outcomeReport.result == Returned) and
  (p.result == Completed implies outcomeReport.result == Completed or outcomeReport.result == Returned) and
  (p.result == Returned implies outcomeReport.result == Returned)
pure def recordOutcome(p: Commitment, outcomeReport: OutcomeReport, by: T::TaskActor): Commitment = {
  ...p, result: outcomeReport.result, evidence: outcomeReport.evidence,
  reference: if (positiveOutcome(outcomeReport.result)) outcomeReport.reference else "",
  stage: if (outcomeReport.result == NotSubmitted) Draft else if (outcomeReport.result == Unknown or outcomeReport.result == Pending) Checking else Resolved,
  fresh: false, readBack: false, confirmed: false, revision: p.revision + 1, saveError: false
}
pure def alwaysResult(p: Commitment): bool =
  positiveOutcome(p.result) implies p.stage == Resolved and p.reference != ""
pure def alwaysSubmissionStage(p: Commitment): bool =
  p.stage == Guarded implies p.result == Unknown and not(p.dispatched)
pure def alwaysResolved(p: Commitment): bool =
  p.stage == Resolved implies positiveOutcome(p.result) or p.result == VerifiedFailure or p.result == Returned
pure def sometimesScheduled(p: Commitment): bool = p.result == Scheduled
pure def sometimesCompleted(p: Commitment): bool = p.result == Completed
pure def sometimesPending(p: Commitment): bool = p.result == Pending
pure def sometimesFailed(p: Commitment): bool = p.result == VerifiedFailure
pure def sometimesReturned(p: Commitment): bool = p.result == Returned
```

### An outcome read anywhere its kind does not allow is refused

A bill's outcome is read on the website it was paid on; a booking may also be confirmed by the provider's email. A report of an outcome from any other place cannot record a result.

```quint
pure def lawOutcomeFromAnotherPlaceIsRejected(p: Commitment, outcomeReport: OutcomeReport, by: T::TaskActor): bool =
  not(T::outcomePlaceAllowed(p.key.kind, outcomeReport.place)) implies not(canRecordOutcome(p, outcomeReport, by))
```

### A commitment that moves no money or completes a website walkthrough reaches its verified outcome

A booking goes through the same review, durable window, read-back, her own tap and outcome check as a bill, and ends scheduled with the provider's reference. A website walkthrough goes through the same steps, her tap on the website's own button ("Tap Place order"), and ends completed with the website's reference.

```quint
pure def sometimesNonMoneyCommitmentIsScheduled(p: Commitment): bool =
  p.key.kind == T::AppointmentBooking and p.result == Scheduled and p.reference != ""
pure def sometimesWalkthroughCommitmentCompleted(p: Commitment): bool =
  p.key.kind == T::WebWalkthrough and p.result == Completed and p.reference != ""
pure val eval_witness_sometimesWalkthroughCommitmentCompleted = (
  ("bind", walkthroughKey, T::Person),
  ("review", { key: walkthroughKey, proposal: walkthroughTerms, revision: 0, evidence: "website" }, T::Host),
  ("persistWindow", 1, T::Store),
  ("checkOk", 1, false, T::Host),
  ("recordReadBack", 1, T::Host),
  ("confirmReadBack", 1, false, T::Person),
  ("observeManualSubmit", 1, T::Host),
  ("recordOutcome", { key: walkthroughKey, attempt: 1, revision: 2, result: Completed, evidence: "result", reference: "order-conf", place: T::OnWebsite }, T::Host))
```

### Leaving the review through Edit before any submit tap returns the commitment to a draft

A bill website's review page offers Edit beside Submit payment, and Edit goes back to the payment form (`prototype/grace.js` Chase review page); her "No, something's wrong" to the read-back leads Grace to point at it. The unresolved window is already saved by then, so the attempt is Unknown. The trusted host's verified observation that the person left this attempt's review page through Edit, with no submit tap seen, is evidence that nothing was submitted: it reports that as a NotSubmitted outcome for the current attempt and revision. That outcome returns the commitment to Draft and keeps the attempt count, and the durable store records it before a new review can replace the proposal. Her Cancel before she has said yes to the read-back, while the reviewed page is still in view, unchanged and with its button on it, is the same evidence and is reported the same way. So is a corrected review she asks for before she has said yes, on that same page with the same button still on it and nothing said about a result. Without that observation, for example after a page change with no Edit tap seen or once she has said yes, the attempt stays Unknown, its saved record stays, and Grace replaces it with no other review. The review then offers "Check again": Grace reads the page in view, and a page of the website that still has a step to send shows that nothing was sent. A bill that is a draft again is read again from its page and checked with her, and she chooses again before another review.

```quint
pure def editReport(p: Commitment, evidence: str): OutcomeReport =
  { key: p.key, attempt: p.attempt, revision: p.revision, result: NotSubmitted, evidence: evidence, reference: "", place: T::OnWebsite }
pure def lawEditBeforeSubmitReturnsToDraft(p: Commitment, evidence: str): bool =
  (p.attempt > 0 and p.stage == Guarded and p.result == Unknown and evidence != "") implies
    canRecordOutcome(p, editReport(p, evidence), T::Host) and
    recordOutcome(p, editReport(p, evidence), T::Host).stage == Draft and
    recordOutcome(p, editReport(p, evidence), T::Host).result == NotSubmitted and
    recordOutcome(p, editReport(p, evidence), T::Host).attempt == p.attempt and
    recordOutcome(p, editReport(p, evidence), T::Host).key == p.key
pure def sometimesEditedBeforeSubmit(p: Commitment): bool = p.stage == Draft and p.attempt > 0 and p.durable.result == Unknown
```

### An attempt made outside Grace is reconciled before new guidance

Discovered by review of the manual-navigation journey: requiring every observed attempt to begin with Grace's own review would omit payments or bookings made while Grace was closed. The durable store acknowledges a freshly verified prior attempt for this exact subject before it is adopted. The report identifies its source, which must be allowed for this kind of commitment just as for a live outcome. Its outcome may remain Unknown. A missing or ambiguous subject identity blocks assistance at the account boundary; it must not be assigned an invented identity or ignored. This is reconciliation of evidence, not permission to commit.

```quint
pure def canReconcilePrior(p: Commitment, priorReport: PriorReport, by: T::TaskActor): bool =
  (p.stage == Draft or p.stage == Reviewed) and p.live and p.result == NotSubmitted and p.durable.result == NotSubmitted and
  priorReport.key == p.key and T::validTerms(p.key.kind, priorReport.proposal) and priorReport.revision == p.revision and priorReport.result != NotSubmitted and
  T::outcomePlaceAllowed(p.key.kind, priorReport.place) and priorReport.evidence != "" and
  (positiveOutcome(priorReport.result) implies priorReport.reference != "") and by == T::Store
pure def lawPriorOutcomeFromAnotherPlaceIsRejected(p: Commitment, priorReport: PriorReport, by: T::TaskActor): bool =
  not(T::outcomePlaceAllowed(p.key.kind, priorReport.place)) implies not(canReconcilePrior(p, priorReport, by))
pure def reconcilePrior(p: Commitment, priorReport: PriorReport, by: T::TaskActor): Commitment = {
  ...p, proposal: priorReport.proposal, result: priorReport.result, evidence: priorReport.evidence,
  reference: if (positiveOutcome(priorReport.result)) priorReport.reference else "",
  stage: if (priorReport.result == Unknown or priorReport.result == Pending) Checking else Resolved,
  attempt: p.attempt + 1, revision: p.revision + 1, fresh: false, readBack: false, confirmed: false, dispatched: true,
  durable: { result: priorReport.result, evidence: priorReport.evidence, reference: if (positiveOutcome(priorReport.result)) priorReport.reference else "" }, saveError: false
}
pure def sometimesPriorAttemptReconciled(p: Commitment): bool = p.stage == Resolved and p.attempt > 0 and p.dispatched
```

### A new attempt requires a person's retry after verified failure or return and a new review

There is no retry transition for Pending, Unknown or a positive result. Returned means the trusted integration has established a final return or reversal, not a speculative missing credit. Retrying a returned commitment requires saving that evidence and a new explicit decision by the person; a status callback cannot start another attempt, for a bill a repayment. A new bill occurrence or visit is a different durable aggregate. The previous attempt count remains, making stale outcome callbacks distinguishable from a later attempt. Retrying never reuses read-back or approval.

```quint
pure def canRetry(p: Commitment, by: T::TaskActor): bool = p.stage == Resolved and (p.result == VerifiedFailure or p.result == Returned) and p.durable.result == p.result and p.live and by == T::Person
pure def retry(p: Commitment, by: T::TaskActor): Commitment = {
  ...p, stage: Draft, result: NotSubmitted, fresh: false, readBack: false, confirmed: false, dispatched: false,
  revision: p.revision + 1, reference: "", durable: { result: NotSubmitted, evidence: p.evidence, reference: "" }, saveError: false
}
pure def alwaysUnsubmittedStage(p: Commitment): bool =
  (p.stage == Empty or p.stage == Draft or p.stage == Reviewed) implies p.result == NotSubmitted
pure def stepNoDuplicate(before: Commitment, via: str, after: Commitment): bool =
  after.attempt > before.attempt implies (via == "persistWindow" or via == "reconcilePrior") and before.result == NotSubmitted
pure def stepConfirmationChangesOnlyWithEvidence(before: Commitment, via: str, after: Commitment): bool =
  positiveOutcome(before.result) and not(positiveOutcome(after.result)) implies
    (via == "recordOutcome" and after.result == Returned and after.attempt == before.attempt) or via == "restart"
pure def stepDurableReturnRequiresSavedEvidence(before: Commitment, via: str, after: Commitment): bool =
  positiveOutcome(before.durable.result) and not(positiveOutcome(after.durable.result)) implies
    via == "saveOutcome" and before.result == Returned and after.durable.result == Returned and after.attempt == before.attempt
pure def sometimesRetry(p: Commitment): bool = p.stage == Draft and p.attempt > 0
```

### A failed outcome save does not undo the observed result

Discovered by review of the legacy receipt-save failure: a provider result and a durable local receipt are separate facts. The running session keeps the observed result when saving fails and offers a storage retry, never a submission retry. A store acknowledgement copies only the current revision. Positive durable results are not retryable; a later return must first be observed and durably recorded. Discovered by the proof: all attempts retain a current evidence reference, including verified no-submission results, and every stored nonempty outcome belongs to an existing attempt with a valid proposal. These facts make outcome saving and restart safe for every admitted state.

```quint
pure def outcomeNeedsSave(p: Commitment): bool =
  p.result != p.durable.result or p.evidence != p.durable.evidence or p.reference != p.durable.reference
pure def canSaveOutcome(p: Commitment, observedRevision: int, by: T::TaskActor): bool =
  p.attempt > 0 and (p.stage == Draft or p.stage == Checking or p.stage == Resolved) and
  observedRevision == p.revision and outcomeNeedsSave(p) and by == T::Store
pure def saveOutcome(p: Commitment, observedRevision: int, succeeded: bool, by: T::TaskActor): Commitment = {
  ...p, durable: if (succeeded) { result: p.result, evidence: p.evidence, reference: p.reference } else p.durable,
  saveError: not(succeeded)
}
pure def alwaysAttemptHasEvidence(p: Commitment): bool = p.attempt > 0 implies p.evidence != ""
pure def alwaysDurableOutcomeHasAttempt(p: Commitment): bool =
  p.durable.result != NotSubmitted implies p.attempt > 0 and T::validTerms(p.key.kind, p.proposal) and p.durable.evidence != ""
pure def alwaysDurableWindow(p: Commitment): bool =
  p.attempt > 0 implies p.durable.evidence != ""
pure def alwaysDurableConfirmation(p: Commitment): bool =
  positiveOutcome(p.durable.result) implies p.durable.reference != "" and (positiveOutcome(p.result) or p.result == Returned)
pure def sometimesOutcomeSaveFailed(p: Commitment): bool = p.saveError
```

### Restart restores the last durable result and revokes transient permission

The shell restores this aggregate through generated state decoding and a durable store, never from chat memory. Before a window exists, transient review is discarded. After a window exists its durable outcome and identity survive. If an observed result was not saved, restart restores the unresolved window and investigates; it cannot assume either success or failure. This qualifies the running-session rule that an observed confirmation is retained: a lost volatile confirmation is not a returned result.

```quint
pure def canRestart(p: Commitment, by: T::TaskActor): bool = p.stage != Empty and by == T::Store
pure def restart(p: Commitment, by: T::TaskActor): Commitment = {
  ...p, live: false, fresh: false, readBack: false, confirmed: false, revision: p.revision + 1,
  result: p.durable.result, evidence: if (p.attempt > 0) p.durable.evidence else p.evidence,
  reference: p.durable.reference, saveError: false,
  stage: if (p.durable.result == NotSubmitted) Draft
    else if (p.durable.result == Unknown or p.durable.result == Pending) Checking else Resolved
}
pure def stepRestartKeepsRecord(before: Commitment, via: str, after: Commitment): bool =
  via == "restart" implies after.key == before.key and after.durable == before.durable and
    after.result == before.durable.result and after.attempt == before.attempt and not(after.fresh) and not(after.readBack) and not(after.confirmed)
```

### An owner that keeps commitments keeps every commitment rule

The workspace keeps the current commitment and earlier ones and requires `validCommitment` of each ([workspace](./workspace.md)). `validCommitment` is the conjunction of every `always` rule of this spec, kept here beside the rules so that the owner calls this one definition and holds no copy of its own. Whoever adds an `always` rule here adds it to `validCommitment` too.

```quint
pure def validCommitment(p: Commitment): bool =
  alwaysEmptyHasNoSavedOutcome(p) and alwaysIdentity(p) and alwaysProposal(p) and alwaysCounters(p) and
  alwaysWindow(p) and alwaysConfirmedOnlyAfterReadBack(p) and alwaysYesOnlyOnceSusansOkIsChecked(p) and alwaysOkBelongsToAWindow(p) and alwaysResult(p) and
  alwaysSubmissionStage(p) and alwaysResolved(p) and alwaysUnsubmittedStage(p) and
  alwaysDurableWindow(p) and alwaysDurableConfirmation(p) and
  alwaysReviewHasEvidence(p) and alwaysAttemptHasEvidence(p) and alwaysDurableOutcomeHasAttempt(p)
```
