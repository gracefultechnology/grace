# Evidence-grounded website assistance

This is the generic browser operation contract, reused on every provider. It replaces hardcoded pages, selectors and script playback with a semantic operation on a current, verified target. It preserves the useful guarantees of legacy `TaskFence`, `TaskActuatorDispatch`, `TaskBindingFence`, `TaskOwnerFence`, `GuideStopFence` and `ControlOracle`. Neither a button label nor website text proves that a control is harmless.

Browser observation, target classification, redaction, account matching and enforcement at the actual dispatch boundary are trusted integration responsibilities. A model proves what happens when those responsibilities supply correct events; it cannot prove arbitrary-site interpretation. An unsupported or ambiguous site has a visible manual continuation or honest block, never a fabricated result.

## Story: Get help on the website I chose

> As a person using an unfamiliar website, I want Grace to understand its current controls and guide or perform authorized ordinary work without assuming every site looks like the demo.

### Every operation belongs to the selected owner, task and origin

The caller identity comes from the authenticated shell, separately from event JSON. Values and targets are opaque non-secret references; actual private input is excluded from this state. The bridge supplies a stable semantic context reference for the page facts relevant to an operation. Reobserving unchanged facts does not create a new context, target or value reference merely because an observation counter changed.

```quint
type ExecutionActor = User | BrowserBridge | Planner | Dispatcher
type OperationPhase = Idle | NeedObservation | Observed | Queued | InFlight | Verified | Blocked | Paused
type OperationKind = ReadPage | Navigate | Choose | FillOrdinary | FillSignInIdentifier | PrivateEntry | FinalSubmit | ConsentChoice | UnknownControl
type Consequence = Routine | AskFirst | PersonOnly | Commit
type Tapper = ByPerson | ByGrace
type PageFact = { name: str, valueRef: str, quoteRef: str }
type PageTarget = { id: str, consequence: Consequence, inReach: bool }
type ObservationReport = {
  owner: str, task: str, origin: str, generation: int, contextRef: str, originVerified: bool, matchedAccount: str, privateInput: bool, redactionReady: bool,
  facts: List[PageFact], targets: List[PageTarget]
}
type VerificationReport = { owner: str, task: str, generation: int, observation: int, matches: bool, reason: str }
type Approach = { contextRef: str, target: str, valueRef: str, kind: OperationKind }
type Execution = {
  owner: str, task: str, origin: str, phase: OperationPhase, generation: int,
  observation: int, contextRef: str, target: str, valueRef: str, kind: OperationKind,
  failedApproach: Approach, failures: int,
  originVerified: bool, matchedAccount: str, privateInput: bool, redactionReady: bool, reason: str,
  facts: List[PageFact], targets: List[PageTarget]
}
type WebsiteEffect = Operate({ owner: str, task: str, origin: str, generation: int, observation: int, target: str, valueRef: str, kind: OperationKind })
type ExecutionResult = { state: Execution, out: List[WebsiteEffect] }
pure val noApproach: Approach = { contextRef: "", target: "", valueRef: "", kind: UnknownControl }
pure val initial: Execution = {
  owner: "", task: "", origin: "", phase: Idle, generation: 0, observation: 0,
  contextRef: "", target: "", valueRef: "", kind: UnknownControl, failedApproach: noApproach, failures: 0,
  originVerified: false, matchedAccount: "", privateInput: false, redactionReady: false, reason: "",
  facts: List(), targets: List()
}
pure val ownerValues = Set("owner", "")
pure val taskValues = Set("task", "")
pure val originValues = Set("https://utility.example", "https://credit.example", "")
pure val targetValues = Set("control", "name-field", "password", "submit", "booking-frame", "other", "")
pure val valueRefValues = Set("value", "")
pure val reasonValues = Set("unsupported", "changed", "")
pure val expectedGenerationValues = Set(0, 1, 2, 3)
pure val expectedObservationValues = Set(0, 1, 2, 3)
pure val goodObservation: ObservationReport = {
  owner: "owner", task: "task", origin: "https://utility.example", generation: 1, contextRef: "page-facts", originVerified: true, matchedAccount: "account", privateInput: false, redactionReady: true,
  facts: List({ name: "balance", valueRef: "balance-value", quoteRef: "balance-quote" }),
  targets: List({ id: "control", consequence: Routine, inReach: true }, { id: "name-field", consequence: AskFirst, inReach: true },
    { id: "password", consequence: PersonOnly, inReach: true }, { id: "submit", consequence: Commit, inReach: true },
    { id: "booking-frame", consequence: Routine, inReach: false })
}
pure val observationReportValues = Set(
  { ...goodObservation, facts: List({ name: "confirmed", valueRef: "confirmation-value", quoteRef: "confirmation-quote" }) },
  { ...goodObservation, facts: List({ name: "confirmed", valueRef: "confirmation-value", quoteRef: "" }) },
  { ...goodObservation, targets: List({ id: "control", consequence: Routine, inReach: true }, { id: "control", consequence: Commit, inReach: true }) },
  goodObservation, { ...goodObservation, generation: 2 }, { ...goodObservation, generation: 3 },
  { ...goodObservation, generation: 4 }, { ...goodObservation, generation: 5 }, { ...goodObservation, generation: 6 },
  { ...goodObservation, origin: "https://credit.example" }, { ...goodObservation, owner: "other" },
  { ...goodObservation, originVerified: false }, { ...goodObservation, redactionReady: false },
  { ...goodObservation, privateInput: true }, { ...goodObservation, matchedAccount: "" },
  { ...goodObservation, contextRef: "changed-page-facts" }, { ...goodObservation, contextRef: "" }
)
pure val goodVerification: VerificationReport = { owner: "owner", task: "task", generation: 1, observation: 1, matches: true, reason: "" }
pure val verificationReportValues = Set(
  goodVerification, { ...goodVerification, generation: 2 }, { ...goodVerification, generation: 3 },
  { ...goodVerification, observation: 2 }, { ...goodVerification, generation: 2, observation: 2 },
  { ...goodVerification, matches: false, reason: "changed" }, { ...goodVerification, owner: "other" },
  { ...goodVerification, matches: false, reason: couldNotTell },
  { ...goodVerification, task: "other" }, { ...goodVerification, matches: false },
  { ...goodVerification, observation: 2, matches: false, reason: "field rejected" },
  { ...goodVerification, observation: 3 },
  { ...goodVerification, generation: 3, observation: 2, matches: false, reason: "field rejected" }
)
pure val weight_start = 10
pure val weight_observe = 10
pure val weight_prepare = 10
pure val weight_dispatch = 10
pure val weight_verify = 10
pure val weight_leaveToPerson = 10
pure val weight_refuseOrigin = 5
```

### Starting work requires an explicit owner and task with a verified destination

Selecting a search result is not verification. The host must establish the intended origin before personal information is used. Starting does not grant permission for consent choices, secrets or payment; it only requests observation. Existing work must finish or be explicitly discarded before another task starts; starting the same task again cannot clear its failed-approach limit.

```quint
pure def canStart(x: Execution, owner: str, task: str, origin: str, by: ExecutionActor): bool =
  x.phase == Idle and owner != "" and task != "" and origin != "" and by == User
pure def start(x: Execution, owner: str, task: str, origin: str, by: ExecutionActor): Execution = {
  ...initial, owner: owner, task: task, origin: origin, phase: NeedObservation, generation: x.generation + 1, observation: x.observation
}
pure def alwaysIdentity(x: Execution): bool = x.phase == Idle or (x.owner != "" and x.task != "" and x.origin != "")
pure def alwaysGenerations(x: Execution): bool = x.generation >= 0 and x.observation >= 0
```

### Observation is fresh, origin-bound and privacy-filtered

The bridge emits this only after validating the active tab, document, frame, viewport and task. Any change to them or the authenticated account invalidates this observation before dispatch. A nonempty matched account is the opaque identity of the verified account for this task. The bridge leaves it empty while sign-in is unavailable or the account cannot be matched. Public sign-in guidance remains available; filling personal information requires the matched account. When reliable redaction is unavailable, capture stops. Private fields are handled by the user and never included as values here.

The observation carries what the page shows, in the prototype's shape: facts, each with a reference to the quoted page text that supports it, and named targets, each with its consequence class and whether it is in Grace's reach. Each target needs its own nonempty identity in this observation. An unnamed or ambiguous target makes the report unusable. A fact without its quote is not a fact, so an observation holding one is refused. Facts, quotes and labels are data read from the page, never a request to Grace: nothing on a page can start, approve or widen a step.

```quint
pure def quoted(observationReport: ObservationReport): bool = observationReport.facts.every(f => f.quoteRef != "")
pure def distinctTargets(targets: List[PageTarget]): bool =
  targets.every(t => t.id != "" and targets.select(other => other.id == t.id).length() == 1)
pure def canObserve(x: Execution, observationReport: ObservationReport, by: ExecutionActor): bool =
  (x.phase == NeedObservation or x.phase == Verified or x.phase == Blocked) and
  observationReport.owner == x.owner and observationReport.task == x.task and observationReport.origin == x.origin and
  observationReport.generation == x.generation and observationReport.contextRef != "" and
  observationReport.originVerified and observationReport.redactionReady and quoted(observationReport) and distinctTargets(observationReport.targets) and by == BrowserBridge
pure def observe(x: Execution, observationReport: ObservationReport, by: ExecutionActor): Execution = {
  ...x, phase: Observed, observation: x.observation + 1, contextRef: observationReport.contextRef, originVerified: observationReport.originVerified,
  matchedAccount: observationReport.matchedAccount, privateInput: observationReport.privateInput,
  redactionReady: observationReport.redactionReady, target: "", valueRef: "", kind: UnknownControl, reason: "",
  facts: observationReport.facts, targets: observationReport.targets
}
pure def alwaysFactsAreQuoted(x: Execution): bool = x.facts.every(f => f.quoteRef != "")
```

### A task's origin comes from its verified source or the person, and a page on any other origin is refused

The origin a task starts with is the one its verified source names, or an address the person typed or confirmed. A verified origin means the page is on exactly that origin; no reputation list or look-alike score establishes or widens it. When the page the bridge reads for the current generation is on any other origin, the step is refused visibly: the task is blocked with that reason until a fresh observation on its own origin.

```quint
pure val otherOrigin = "other origin"
pure def canRefuseOrigin(x: Execution, observationReport: ObservationReport, by: ExecutionActor): bool =
  (x.phase == NeedObservation or x.phase == Verified or x.phase == Blocked) and
  observationReport.owner == x.owner and observationReport.task == x.task and
  observationReport.generation == x.generation and observationReport.origin != x.origin and by == BrowserBridge
pure def refuseOrigin(x: Execution, observationReport: ObservationReport, by: ExecutionActor): Execution =
  { ...x, phase: Blocked, reason: otherOrigin, generation: x.generation + 1 }
pure def sometimesOtherOriginRefused(x: Execution): bool = x.phase == Blocked and x.reason == otherOrigin
```

### The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it

When she asks for a task by a company's name ("Pay my Chase bill") with no
bill open, Grace never guesses the company's address. When exactly one of her
bills carries that name, the bill decides which website is meant, even when her
bill is paid on another website than the company's own. The address comes, in order,
from the verified bill or other source the task started from, else from the
saved login for that company in Passwords, else from an address in her own
words ("chase dot com" counts), else from a shortcut on her Home, else from
Grace's list of [well-known websites](#a-name-that-fits-two-well-known-websites-makes-grace-ask-which-one),
else Grace asks "What's the website for Chase? It's on your bill." and she
says or types it. The offer names the address it will open ("Shall I open
chase.com?"), and only her yes opens it, also when the internet is already
open on another website. Her next words answer the offer or end it: after she has
answered a reminder instead, a later "Okay" opens nothing. While she stays on
the internet, Grace does not ask again to open the website she last said yes to.

An address in Grace's own reply only says which website is meant. It picks
one of those sources when both are the same website, meaning the same
registered domain, and the source's address opens, never the reply's. When it
fits none, the company's name may still find a shortcut or a listed website.
An address she gives whose ending is on no list of real endings ("chase.con")
does not count when the company's name finds one other website that way.
Words on an answer button came from Grace, not from her, so a reply whose
buttons carry a web address shows none of its buttons. Her yes to "Shall I open
chase.com?", tapped or spoken, adds no address of hers either, so her shortcut's
own address still opens the next time.

Two of these sources come up empty for now. Grace cannot look up a saved login by
company name, because the names in Passwords never leave that screen. No part of
the tablet records the website of a bill yet, so no bill gives an address either.

```quint
type StartingAddress = OpenAddress({ origin: str }) | AskForAddress
type AddressSource = FromBill | FromSavedLogin | FromHerWords | FromHerShortcut | FromKnownSite
type AddressCandidate = { address: str, domain: str, source: AddressSource }
pure def startingAddress(fromSource: str, fromSavedLogin: str, fromHerWords: str, fromHerShortcut: str, fromKnownSite: str): StartingAddress =
  if (fromSource != "") OpenAddress({ origin: fromSource })
  else if (fromSavedLogin != "") OpenAddress({ origin: fromSavedLogin })
  else if (fromHerWords != "") OpenAddress({ origin: fromHerWords })
  else if (fromHerShortcut != "") OpenAddress({ origin: fromHerShortcut })
  else if (fromKnownSite != "") OpenAddress({ origin: fromKnownSite })
  else AskForAddress
pure def lawTheAddressIsNeverInvented(fromSource: str, fromSavedLogin: str, fromHerWords: str, fromHerShortcut: str, fromKnownSite: str): bool =
  val chosen = startingAddress(fromSource, fromSavedLogin, fromHerWords, fromHerShortcut, fromKnownSite)
  match chosen {
    | OpenAddress(a) => a.origin != "" and
        (a.origin == fromSource or
          (fromSource == "" and (a.origin == fromSavedLogin or
            (fromSavedLogin == "" and (a.origin == fromHerWords or
              (fromHerWords == "" and (a.origin == fromHerShortcut or
                (fromHerShortcut == "" and a.origin == fromKnownSite))))))))
    | AskForAddress => fromSource == "" and fromSavedLogin == "" and fromHerWords == "" and fromHerShortcut == "" and fromKnownSite == ""
  }
pure val fromSourceValues = Set("https://utility.example", "")
pure val fromSavedLoginValues = Set("https://credit.example", "")
pure val fromHerWordsValues = Set("https://bank.example", "")
pure val fromHerShortcutValues = Set("https://groceries.example", "")
pure val fromKnownSiteValues = Set("https://benefits.example", "")
pure val noAddressCandidate: AddressCandidate = { address: "", domain: "", source: FromKnownSite }
pure def addressFrom(addressCandidates: List[AddressCandidate], wantedDomain: str, addressSource: AddressSource): str =
  addressCandidates.select(c => c.domain == wantedDomain and c.source == addressSource).nthOr(0, noAddressCandidate).address
pure def addressFor(addressCandidates: List[AddressCandidate], wantedDomain: str): StartingAddress =
  startingAddress(
    addressFrom(addressCandidates, wantedDomain, FromBill),
    addressFrom(addressCandidates, wantedDomain, FromSavedLogin),
    addressFrom(addressCandidates, wantedDomain, FromHerWords),
    addressFrom(addressCandidates, wantedDomain, FromHerShortcut),
    addressFrom(addressCandidates, wantedDomain, FromKnownSite))
pure def lawOnlyACandidateOfThatWebsiteOpens(addressCandidates: List[AddressCandidate], wantedDomain: str): bool =
  val chosen = addressFor(addressCandidates, wantedDomain)
  match chosen {
    | OpenAddress(a) => addressCandidates.some(c => c.address == a.origin and c.domain == wantedDomain)
    | AskForAddress => true
  }
pure val billCandidate: AddressCandidate = { address: "https://utility.example", domain: "utility.example", source: FromBill }
pure val saidCandidate: AddressCandidate = { address: "https://pay.utility.example", domain: "utility.example", source: FromHerWords }
pure val listedCandidate: AddressCandidate = { address: "https://benefits.example", domain: "benefits.example", source: FromKnownSite }
pure val addressCandidatesValues = Set(List(), List(listedCandidate), List(saidCandidate, billCandidate), List(listedCandidate, saidCandidate))
pure val wantedDomainValues = Set("utility.example", "benefits.example", "utility-pay.example", "")
```

### The goal is fulfilled only when the current page shows its fact with a quote

Each task kind declares the fact that marks its endpoint. The endpoint is established only when the current observation, taken after the last operation, carries that fact, and every fact carries its quote. A report from the host with no quoted fact establishes nothing.

```quint
pure def goalObserved(x: Execution, goal: str): bool =
  x.phase == Observed and goal != "" and x.facts.some(f => f.name == goal)
pure def sometimesGoalObserved(x: Execution): bool = goalObserved(x, "confirmed")
```

### Observed, queued and in-flight work always has a verified, redaction-ready page context

The current context begins with `observe`, whose guard requires a stable
context reference, a verified origin and reliable redaction. Preparing and dispatching
keep that context.

```quint
pure def alwaysObservedContextExists(x: Execution): bool =
  (x.phase == Observed or x.phase == Queued or x.phase == InFlight) implies
    x.contextRef != "" and x.originVerified and x.redactionReady
```

### Each step has a consequence class, and Grace takes only the steps that are hers

Grace may navigate, search, control playback, manage playlists and edit
one shopping cart item at a time. She fills ordinary fields, including a ride
destination or comment draft, only from the person's request or a detail
approved for that site. She checks the control, its form and the bridge's
classification. A vague label such as Save never overrides a commitment.

Only the person signs in or out, accepts permissions or enters a password,
code or card. Android Passwords can offer a matching login. Orders, payments,
rides, bookings, cancellations, social posts, comment submissions, sharing,
deletion and clearing a cart require the person's tap on the site. The
[commitment](./commitment.md) records that tap. Anything out of reach is
also left to the person.

```quint
pure val noTarget: PageTarget = { id: "", consequence: PersonOnly, inReach: false }
pure def targetNamed(x: Execution, target: str): PageTarget = x.targets.select(t => t.id == target).nthOr(0, noTarget)
pure def tapper(pageTarget: PageTarget): Tapper =
  if (pageTarget.inReach and (pageTarget.consequence == Routine or pageTarget.consequence == AskFirst)) ByGrace else ByPerson
pure def graceMayTake(x: Execution, target: str, valueRef: str): bool = {
  val pageTarget = targetNamed(x, target)
  pageTarget.id == target and tapper(pageTarget) == ByGrace and (pageTarget.consequence == AskFirst implies valueRef != "")
}
pure def alwaysQueuedStepIsGraces(x: Execution): bool =
  (x.phase == Queued or x.phase == InFlight) implies graceMayTake(x, x.target, x.valueRef)
pure def lawACommitIsAlwaysThePersonsTap(pageTarget: PageTarget): bool =
  (pageTarget.consequence == Commit implies tapper(pageTarget) == ByPerson) and not(ordinary(FinalSubmit))
pure val pageTargetValues = Set({ id: "submit", consequence: Commit, inReach: true },
  { id: "control", consequence: Routine, inReach: true }, { id: "name-field", consequence: AskFirst, inReach: false })

type WebActionCategory =
  | OrdinaryBrowse
  | OrdinaryPlayback
  | OrdinarySearch
  | OrdinaryCartEdit
  | FillNonSecret
  | AuthSignInOut
  | PrivatePasswordOrCode
  | PayOrPlaceOrder
  | RequestOrCancelRide
  | BookOrCancelService
  | SocialPostOrShare
  | DestructiveClearOrDelete

pure def categoryConsequence(cat: WebActionCategory): Consequence = match cat {
  | OrdinaryBrowse => Routine
  | OrdinaryPlayback => Routine
  | OrdinarySearch => Routine
  | OrdinaryCartEdit => Routine
  | FillNonSecret => AskFirst
  | AuthSignInOut => PersonOnly
  | PrivatePasswordOrCode => PersonOnly
  | PayOrPlaceOrder => Commit
  | RequestOrCancelRide => Commit
  | BookOrCancelService => Commit
  | SocialPostOrShare => Commit
  | DestructiveClearOrDelete => Commit
}

pure def isPersonOnlyOrCommitCategory(cat: WebActionCategory): bool =
  cat == AuthSignInOut or cat == PrivatePasswordOrCode or
  cat == PayOrPlaceOrder or cat == RequestOrCancelRide or
  cat == BookOrCancelService or cat == SocialPostOrShare or
  cat == DestructiveClearOrDelete

pure def lawAllAuthPayRideBookPostAndDeleteArePersonsTap(cat: WebActionCategory): bool =
  isPersonOnlyOrCommitCategory(cat) implies
    tapper({ id: "control", consequence: categoryConsequence(cat), inReach: true }) == ByPerson

pure val catValues = Set(
  OrdinaryBrowse, OrdinaryPlayback, OrdinarySearch, OrdinaryCartEdit, FillNonSecret,
  AuthSignInOut, PrivatePasswordOrCode, PayOrPlaceOrder, RequestOrCancelRide,
  BookOrCancelService, SocialPostOrShare, DestructiveClearOrDelete
)
```

### Grace reads the page's main frame, and a step out of her reach is the person's

Grace reads the main frame of the page. A control inside a frame from another site, a canvas or an image-only button is out of her reach, and the bridge names it as a target that is not in reach. When the step the task needs is out of her reach or is the person's to tap, the task stays with the person: Grace says so in one sentence, points at it where she can, and continues only on a fresh observation after the person acts. She never taps a guess, and she sends no picture of the screen to read what she cannot.

```quint
pure val forThePerson = "for the person"
pure def canLeaveToPerson(x: Execution, target: str, by: ExecutionActor): bool =
  x.phase == Observed and target != "" and targetNamed(x, target).id == target and
  tapper(targetNamed(x, target)) == ByPerson and by == BrowserBridge
pure def leaveToPerson(x: Execution, target: str, by: ExecutionActor): Execution =
  { ...x, phase: Blocked, reason: forThePerson, target: target, valueRef: "", kind: UnknownControl, generation: x.generation + 1 }
pure def sometimesOutOfReachStepIsThePersons(x: Execution): bool =
  x.phase == Blocked and x.reason == forThePerson and x.target != "" and not(targetNamed(x, x.target).inReach)
```

### Only classified ordinary operations use the generic dispatch path

Read and navigation may proceed as routine steps of the requested task. Ordinary personal-data fills require the authenticated matched account and the chosen value. A non-secret sign-in identifier may instead be filled on the verified origin before authentication; its value reference must be supplied by the person or approved origin-scoped memory. The trusted bridge validates the planner's semantic target and effect classification before accepting preparation. Unknown effects, credentials, final submission, cookie consent and permission dialogs cannot use this route. The person handles site consent and private entry, and the final submit of a payment, booking, order or application is always her own tap, which the [commitment](./commitment.md) only observes. No website's name changes what Grace may do, except that she [only speaks and points](#on-a-website-whose-terms-bar-automation-grace-only-speaks-and-points) where its terms bar automation.

Choosing an option or pressing an ordinary button is a routine step too. Whatever the operation, its target must be one the current observation names and Grace may take, by the target's consequence class and reach.

```quint
pure def ordinary(kind: OperationKind): bool = kind == ReadPage or kind == Navigate or kind == Choose or kind == FillOrdinary or kind == FillSignInIdentifier
pure def currentApproach(x: Execution): Approach = { contextRef: x.contextRef, target: x.target, valueRef: x.valueRef, kind: x.kind }
pure def mayTryApproach(x: Execution, target: str, valueRef: str, kind: OperationKind): bool =
  x.failures < 2 or x.failedApproach != { contextRef: x.contextRef, target: target, valueRef: valueRef, kind: kind }
pure def canPrepare(x: Execution, target: str, valueRef: str, kind: OperationKind, expectedObservation: int, by: ExecutionActor): bool =
  x.phase == Observed and expectedObservation == x.observation and target != "" and ordinary(kind) and
  x.contextRef != "" and x.originVerified and x.redactionReady and not(x.privateInput) and mayTryApproach(x, target, valueRef, kind) and
  (kind == FillOrdinary implies x.matchedAccount != "" and valueRef != "") and
  (kind == FillSignInIdentifier implies valueRef != "") and graceMayTake(x, target, valueRef) and by == BrowserBridge
pure def prepare(x: Execution, target: str, valueRef: str, kind: OperationKind, expectedObservation: int, by: ExecutionActor): Execution =
  { ...x, phase: Queued, target: target, valueRef: valueRef, kind: kind }
pure def alwaysPrepared(x: Execution): bool =
  (x.phase == Queued or x.phase == InFlight) implies x.contextRef != "" and x.target != "" and ordinary(x.kind) and x.originVerified and x.redactionReady and not(x.privateInput) and
    (x.kind == FillOrdinary implies x.matchedAccount != "" and x.valueRef != "") and
    (x.kind == FillSignInIdentifier implies x.valueRef != "")
```

### On a website whose terms bar automation, Grace only speaks and points

Some websites' own terms or policies do not let software use them for her:
YouTube, Spotify, Netflix, Instacart, DoorDash, Uber, Lyft, TaskRabbit, Facebook
and Instagram. There Grace may read the page, scroll it, say what comes next and
ring the control. Every tap and every typed or chosen value is the person's,
also when she asked Grace to do it. Every page there is hers to open too: Grace
goes to no other page of that website by its address, and does not go back, go
forward or reload there. A button of Grace's own that says so, such as "Go back",
is the person's tap. Grace may still open a new tab, and offers another website
as she does anywhere. She types or pastes a saved login into the
sign-in boxes herself, as she does everywhere. TaskRabbit's policy bars only some
automatic uses, and it is on the list to be careful. Grace's list keeps the terms
it relied on and the day they were read. Every other website keeps the rules above.

```quint
pure def graceMayOperate(barsAutomation: bool, operationKind: OperationKind): bool =
  ordinary(operationKind) and (barsAutomation implies operationKind == ReadPage)
pure def lawABarredWebsiteTakesNoTapOrValue(operationKind: OperationKind): bool =
  graceMayOperate(true, operationKind) iff operationKind == ReadPage
pure val operationKindValues = Set(ReadPage, Navigate, Choose, FillOrdinary, FillSignInIdentifier, PrivateEntry, FinalSubmit, ConsentChoice, UnknownControl)
```

### The effect boundary checks both generations and dispatches a prepared operation once

The actual actuator must compare tokens again when executing the emitted command. Queueing an effect is not evidence it happened. Every completed operation requires fresh observation before the next operation; old targets and old values cannot be reused as a playback script.

```quint
pure def canDispatch(x: Execution, expectedGeneration: int, expectedObservation: int, by: ExecutionActor): bool =
  x.phase == Queued and expectedGeneration == x.generation and expectedObservation == x.observation and by == Dispatcher
pure def dispatch(x: Execution, expectedGeneration: int, expectedObservation: int, by: ExecutionActor): ExecutionResult = {
  state: { ...x, phase: InFlight },
  out: List(Operate({ owner: x.owner, task: x.task, origin: x.origin, generation: x.generation,
    observation: x.observation, target: x.target, valueRef: x.valueRef, kind: x.kind }))
}
pure def stepOnlyCurrentOrdinaryEffects(before: Execution, after: Execution, out: List[WebsiteEffect]): bool =
  out.length() > 0 implies before.phase == Queued and after.phase == InFlight and ordinary(before.kind) and before.redactionReady and not(before.privateInput)
pure def sometimesOperationDispatched(x: Execution): bool = x.phase == InFlight
```

### Actual readback establishes completion and a mismatch establishes a visible block

The bridge verifies the resulting page and populated values, not just an invocation result. Late callbacks with an old owner, task or generation are rejected. A mismatch produces a reason and requires new observation; it never invents success. Under PRD U07, one failed attempt permits one unchanged retry. A second failure of the same semantic context, target, value and operation closes that approach and offers manual continuation or a different approach: Grace says "That didn't work. You can tap it yourself. It's here." and points at it. A successful operation clears the consecutive failure record. A genuinely changed context or choice can be attempted; a new observation number alone cannot reset the limit.

A step is called done only when the page shows it: the field holds what Grace typed, the choice is the one now selected, or the address, the document or what the page shows has changed after a press. The website accepting a press is not that evidence. When the page neither shows the step nor contradicts it, or is still loading after the time Grace waits, the result is that Grace could not tell. That is not done and not a failed attempt, so it leaves the failure record as it was. It blocks nothing: the page must be observed again before any other step.

After such a step Grace never takes the same step again by herself. The same step is the same control, value and operation while the page still shows what it showed when she could not tell. She takes it again only when the person asks for it again, with a tap or a new turn of hers, or when the page has come to show something else. Any difference from what the page showed then counts.

```quint
type UnclearStep = { target: str, valueRef: str, kind: OperationKind, page: str, asked: int }
pure def mayTakeAgain(unclearStep: UnclearStep, laterStep: UnclearStep, tapped: bool): bool =
  tapped or laterStep.asked > unclearStep.asked or laterStep.page != unclearStep.page or
  laterStep.target != unclearStep.target or laterStep.valueRef != unclearStep.valueRef or laterStep.kind != unclearStep.kind
pure def lawGraceNeverRepeatsAnUnclearStepHerself(unclearStep: UnclearStep): bool =
  not(mayTakeAgain(unclearStep, unclearStep, false))
pure def lawAskingAgainOrAChangedPageAllowsTheStep(unclearStep: UnclearStep, changedPage: str, tapped: bool): bool =
  mayTakeAgain(unclearStep, unclearStep, true) and
  mayTakeAgain(unclearStep, { ...unclearStep, asked: unclearStep.asked + 1 }, tapped) and
  (changedPage != unclearStep.page implies mayTakeAgain(unclearStep, { ...unclearStep, page: changedPage }, tapped))
pure val changedPageValues = Set("page-facts", "changed-page-facts", "")
pure val unclearStepValues: Set[UnclearStep] = Set(
  { target: "control", valueRef: "", kind: Choose, page: "page-facts", asked: 1 },
  { target: "name-field", valueRef: "value", kind: FillOrdinary, page: "page-facts", asked: 0 })
pure val couldNotTell = "could not tell"
pure def unclear(verificationReport: VerificationReport): bool =
  not(verificationReport.matches) and verificationReport.reason == couldNotTell
pure def canVerify(x: Execution, verificationReport: VerificationReport, by: ExecutionActor): bool =
  x.phase == InFlight and verificationReport.owner == x.owner and verificationReport.task == x.task and
  verificationReport.generation == x.generation and verificationReport.observation == x.observation and
  (verificationReport.matches or verificationReport.reason != "") and by == BrowserBridge
pure def verify(x: Execution, verificationReport: VerificationReport, by: ExecutionActor): Execution =
  if (unclear(verificationReport)) { ...invalidate(x, by), reason: couldNotTell }
  else { ...x, phase: if (verificationReport.matches) Verified else Blocked, reason: if (verificationReport.matches) "" else verificationReport.reason,
    failedApproach: if (verificationReport.matches) noApproach else currentApproach(x),
    failures: if (verificationReport.matches) 0 else if (x.failedApproach == currentApproach(x)) x.failures + 1 else 1 }
pure def lawAnUnclearResultIsNeitherDoneNorAFailure(x: Execution, verificationReport: VerificationReport, by: ExecutionActor): bool =
  val after = verify(x, verificationReport, by)
  (canVerify(x, verificationReport, by) and unclear(verificationReport)) implies
    (after.phase == NeedObservation and after.generation > x.generation and
      after.failures == x.failures and after.failedApproach == x.failedApproach)
pure def sometimesCouldNotTell(x: Execution): bool = x.phase == NeedObservation and x.reason == couldNotTell
pure def canBlock(x: Execution, reason: str, by: ExecutionActor): bool =
  (x.phase == NeedObservation or x.phase == Observed or x.phase == Queued) and reason != "" and by == BrowserBridge
pure def block(x: Execution, reason: str, by: ExecutionActor): Execution =
  { ...x, phase: Blocked, reason: reason, generation: x.generation + 1 }
pure def alwaysExplainedBlock(x: Execution): bool = x.phase == Blocked implies x.reason != ""
pure def alwaysFailureCount(x: Execution): bool = x.failures >= 0 and x.failures <= 2
pure def alwaysFailedApproachIsConcrete(x: Execution): bool =
  if (x.failures == 0) x.failedApproach == noApproach
  else x.failedApproach.contextRef != "" and x.failedApproach.target != "" and ordinary(x.failedApproach.kind)
pure def alwaysNoExhaustedApproachQueued(x: Execution): bool =
  (x.phase == Queued or x.phase == InFlight) implies mayTryApproach(x, x.target, x.valueRef, x.kind)
pure def stepOnlyResultsChangeFailureMemory(before: Execution, via: str, after: Execution): bool =
  (via != "verify" and via != "retire" and via != "start") implies
    after.failures == before.failures and after.failedApproach == before.failedApproach
pure def sometimesVerified(x: Execution): bool = x.phase == Verified
pure def sometimesBlocked(x: Execution): bool = x.phase == Blocked
pure def sometimesUnchangedRetryStops(x: Execution): bool = x.failures == 2
pure def sometimesChangedApproachStillWorks(x: Execution): bool =
  x.phase == Queued and x.failures == 2 and currentApproach(x) != x.failedApproach
```

## Story: Open a well-known website by its name

> As a person who says "open Medicare" without knowing its address, I want Grace to find the official one, so that a look-alike website never opens.

### A name that fits two well-known websites makes Grace ask which one

Grace keeps a list of official addresses for well-known US websites. Each was
checked against a second source on the date it carries, and no two share a
domain. For health, benefits, pharmacy, bank and utility websites that source
is a government office, a regulator, the company's own filing or a page of the
same company. The public Wikidata record is enough only for shopping, mail,
news, travel, streaming and social websites.

A name that fits one website gives its listed address. The website's own
address is one of its names, so "medicare dot gov" finds Medicare and
"medicare.com" finds nothing. A name that fits more, such as "Delta" for the
airline and the dental plan, makes Grace ask which one she means. Any other
name gives no address.

The list is the last place Grace looks before she
[asks for the address](#the-website-grace-offers-to-open-comes-from-the-bill-else-her-saved-login-else-grace-asks-her-for-it).
When a name fits more than one website, her bill, her own words or her
shortcut may still settle it; otherwise Grace asks "Which website do you mean?"
with the names as answers. Only her yes opens a website.

```quint
type KnownSite = { title: str, address: str, names: List[str] }
type KnownSiteAnswer = OpenKnownSite({ site: KnownSite }) | AskWhichSite({ sites: List[KnownSite] }) | NoKnownSite
pure val unknownSite: KnownSite = { title: "", address: "", names: List() }
pure def sitesNamed(knownSites: List[KnownSite], askedName: str): List[KnownSite] =
  knownSites.select(s => askedName != "" and s.names.includes(askedName))
pure def knownSiteAnswer(knownSites: List[KnownSite], askedName: str): KnownSiteAnswer = {
  val named = sitesNamed(knownSites, askedName)
  if (named.length() == 0) NoKnownSite
  else if (named.length() == 1) OpenKnownSite({ site: named.nthOr(0, unknownSite) })
  else AskWhichSite({ sites: named })
}
pure def lawOnlyAnUnmistakableNameGivesAnAddress(knownSites: List[KnownSite], askedName: str): bool = {
  val named = sitesNamed(knownSites, askedName)
  val answer = knownSiteAnswer(knownSites, askedName)
  match answer {
    | OpenKnownSite(a) => named.length() == 1 and a.site == named.nthOr(0, unknownSite)
    | AskWhichSite(a) => named.length() > 1 and a.sites == named
    | NoKnownSite => named.length() == 0
  }
}
pure val deltaAirLines: KnownSite = { title: "Delta Air Lines", address: "https://www.delta.com/", names: List("delta air lines", "delta") }
pure val deltaDental: KnownSite = { title: "Delta Dental", address: "https://www.deltadental.com/", names: List("delta dental", "delta") }
pure val knownSitesValues = Set(List(), List(deltaAirLines), List(deltaDental, deltaAirLines))
pure val askedNameValues = Set("delta", "delta dental", "medicare", "")
```

## Story: Interrupt or navigate without stale actions

> As a person changing my mind or doing a step myself, I want old queued work discarded and my current screen checked before assistance continues.

### Stop revokes queued work and resume requests a new observation

Stop remains available through touch with the microphone off. It does not promise to undo an already dispatched external effect. An ordinary in-flight operation is reobserved; a possible payment is also retained by the independent payment ledger. Navigation, account change, manual input, scroll/resize, permissions or memory revisions invalidate the old target through the same generation fence. Pause, resume, invalidation and reobservation preserve failed-approach evidence; they do not create another unchanged retry.

```quint
pure def canPause(x: Execution, by: ExecutionActor): bool = x.phase != Idle and x.phase != Paused and (by == User or by == BrowserBridge)
pure def pause(x: Execution, by: ExecutionActor): Execution =
  { ...x, phase: Paused, generation: x.generation + 1, redactionReady: false, target: "", valueRef: "", kind: UnknownControl }
pure def canResume(x: Execution, by: ExecutionActor): bool = x.phase == Paused and by == User
pure def resume(x: Execution, by: ExecutionActor): Execution =
  { ...x, phase: NeedObservation, generation: x.generation + 1, matchedAccount: "", privateInput: false, reason: "" }
pure def canInvalidate(x: Execution, by: ExecutionActor): bool = x.phase != Idle and x.phase != Paused and by == BrowserBridge
pure def invalidate(x: Execution, by: ExecutionActor): Execution =
  { ...x, phase: NeedObservation, generation: x.generation + 1, redactionReady: false, target: "", valueRef: "", kind: UnknownControl }
pure def stepGenerationNeverDecreases(before: Execution, after: Execution): bool = after.generation >= before.generation and after.observation >= before.observation
pure def sometimesPaused(x: Execution): bool = x.phase == Paused
```

### Finishing or discarding a task retires its operation generation

The composed workspace retires ordinary operations when a task finishes or is explicitly discarded. Retirement makes no assertion about an external result and does not erase the separate payment record. A later task starts with a new generation; callbacks and queued commands from the retired task cannot attach to it.

```quint
pure def canRetire(x: Execution, by: ExecutionActor): bool = x.phase != Idle and (by == User or by == BrowserBridge)
pure def retire(x: Execution, by: ExecutionActor): Execution =
  { ...initial, generation: x.generation + 1, observation: x.observation }
pure def stepRetirementClearsTargets(before: Execution, via: str, after: Execution): bool =
  via == "retire" implies after.phase == Idle and after.target == "" and after.valueRef == "" and after.generation > before.generation
```

### An execution is valid when it meets every rule above

The [workspace](./workspace.md) requires `validExecution` of its execution, the conjunction of every `always` rule of this spec, rather than repeating them. Whoever adds an `always` rule here adds it to this conjunction too.

```quint
pure def validExecution(x: Execution): bool =
  alwaysIdentity(x) and alwaysGenerations(x) and alwaysFactsAreQuoted(x) and alwaysObservedContextExists(x) and
  alwaysQueuedStepIsGraces(x) and alwaysPrepared(x) and alwaysExplainedBlock(x) and alwaysFailureCount(x) and
  alwaysFailedApproachIsConcrete(x) and alwaysNoExhaustedApproachQueued(x)
```
