# The active Grace workspace

This composition makes the [device](./shell.md), [browser](./browser.md),
[assistant](./assistant.md) and [ordinary website controller](./execution.md)
obey one interruption boundary. The actual states live here, rather than a
second set of readiness or task flags. The assistant owns the task identity;
the controller carries the same identity only to reject stale operations.

The canonical [payment aggregates](./commitment.md) are held directly, one
instance per owner, provider, account and bill, with one active record and
retained inactive records. Every entry point retrieves the same aggregate;
neither a new task nor a duplicate calendar entry creates another attempt
record. Closing a page, losing service or restarting fences authorization
while retaining durable evidence. This module proves
coordination; it does not prove a browser
adapter correctly recognized a website or that an external effect succeeded.

## Story: Leave and return without hidden work

> As a person using Grace, I can leave a task, close Grace, lose permissions
> or put the device to sleep without old clicks or recording continuing.
> When I choose Wi-Fi, Home or Settings during a full-screen conversation,
> Grace moves into the lower pane so I can see the control I chose.

### The workspace contains the actual device, page, conversation and operation

The two observed versions are evidence references, not alternate page state.
There is no provider name, domain allowlist or fixed sequence of website steps.
Caller identities are supplied by the authenticated host, not website content.
Discovered by the proof: every retained plan step has a named subject and
nonempty outcome, so the next instruction still exists after a receipt.
The workspace also retains the component rules for a loaded page's security,
the assistant's visible work, guidance and conversation offers, and the
execution's verified observation context, including its quoted page facts
and that a queued step is one Grace may take herself. The workspace keeps every
always rule of the execution it holds.

```quint
import shell as S from "./shell"
import browser as B from "./browser"
import assistant as A from "./assistant"
import conversation as C from "./conversation"
import execution as X from "./execution"
import commitment as CM from "./commitment"
import task as T from "./task"
import preferences as R from "./preferences"
import wake as W from "./wake"
import interaction as I from "./interaction"
import browserControls as BC from "./browserControls"
import handoffs as H from "./handoffs"
import websiteRequests as WR from "./websiteRequests"
import billKind as BK from "./billKind"

type WorkspaceActor = Person | Host | Store | Actuator
type StepDetails = { surface: S::Surface, subject: str, outcome: str }
type PriceDirection = PriceAscending | PriceDescending
type GuidedStep = ReadMail | ReadBrowser | ReadChangedBrowser | ReadStatement | ReadCalendar | SaveMailAppointment
  | SortPublicListing({ subject: str, origin: str, tabId: int, direction: PriceDirection })
  | ReachNamedPage({ subject: str }) | ReadLatestRecord({ collection: str, status: str }) | SearchPublicSite({ query: str, origin: str, tabId: int })
  | SurfaceOutcome({ surface: S::Surface, subject: str, outcome: str })
type GuidedMail = { account: int, owner: str, address: str, ref: str, generation: int, revision: int, version: str }
type GuidedCalendarApproval = {
  task: str, account: int, owner: str, calendar: str, sourceRef: str, provisional: str, proposal: int,
  title: str, starts: int, ends: int, timezone: str, location: str, notes: str, detailsDigest: str
}
type GuidedReceipt = { sourceKey: str, evidence: str }
type GuidedNameWitness = PublicLinkName | LocatedSortCategory({ domRevision: int, origin: str, direction: PriceDirection })
type GuidedNameCorrection = {
  owner: str, task: str, version: int, generation: int, deviceVersion: int, browserRevision: int,
  stepIndex: int, loadVersion: int, documentId: str, url: str, href: str, original: str, label: str, witness: GuidedNameWitness
}
type GuidedNameCorrectionState = NoGuidedNameCorrection | PendingGuidedNameCorrection({ value: GuidedNameCorrection })
type GuidedNameOverride = { stepIndex: int, label: str }
type GuidedCheckpointCorrection = NoGuidedCheckpointCorrection | GuidedCheckpointCorrectionBound({ label: str, url: str })
type GuidedSaveReference = { occurrence: str, owner: str, calendar: str, mailDigest: str, detailsDigest: str }
type GuidedCheckpointSave = GuidedSaveUntouched | GuidedSaveReconcile({ occurrence: str, owner: str, calendar: str, mailDigest: str, detailsDigest: str })
type GuidedCheckpoint = {
  request: GuidedRequest, receipts: List[GuidedReceipt], workVersion: int,
  correction: GuidedCheckpointCorrection, save: GuidedCheckpointSave
}
type GuidedRecovery = { owner: str, checkpoint: GuidedCheckpoint }
type GuidedFence = { task: str, version: int }
type RecordCoverage = { observed: int, total: int }
type GuidedRecordSelection = {
  owner: str, task: str, version: int, generation: int, deviceVersion: int, browserRevision: int,
  stepIndex: int, tabId: int, loadVersion: int, documentId: str, domRevision: int,
  key: str, coverage: RecordCoverage, matches: int
}
type GuidedRecordState = NoGuidedRecordSelection | StagedGuidedRecord({ selection: GuidedRecordSelection })
type GuidedTabSession = ReviewedTabs | RestoredTabs | RestoredPublicTab({ stepIndex: int, tabId: int, loadVersion: int, documentId: str })
type GuidedTabRecovery = {
  owner: str, task: str, version: int, stepIndex: int, deviceVersion: int, browserRevision: int,
  tabId: int, loadVersion: int, documentId: str, url: str, origin: str
}
type GuidedPlan = {
  owner: str, steps: List[GuidedStep], receipts: List[GuidedReceipt], openingBrowser: int, originalAsk: str, linkStep: int, linkUrl: str,
  mail: GuidedMail, calendarApproval: GuidedCalendarApproval, savedOccurrence: str, savedEvidence: str,
  nameCorrection: GuidedNameCorrectionState, nameOverride: GuidedNameOverride, saveRecovery: GuidedCheckpointSave,
  recordSelection: GuidedRecordState, tabSession: GuidedTabSession
}
type GuidedRequest = { owner: str, task: str, goal: str, steps: List[GuidedStep] }
type GuidedObservation = {
  owner: str, task: str, version: int, deviceVersion: int, browserRevision: int,
  step: GuidedStep, sourceKey: str, evidence: str
}
type GuidedRecordCheck = { report: GuidedObservation, key: str, tabId: int, documentId: str, loadVersion: int }
type GuidedSortCheck = { report: GuidedObservation, documentId: str, loadVersion: int, url: str, origin: str, tabId: int, category: str, direction: PriceDirection }
type GuidedNamedPageCheck = { report: GuidedObservation, documentId: str, loadVersion: int, url: str, heading: str }
type GuidedSearchCheck = { report: GuidedObservation, documentId: str, loadVersion: int, url: str, origin: str, query: str }
type GuidedMailCheck = { report: GuidedObservation, mail: GuidedMail }
type GuidedMailSelection = DeviceGuidedMail({ mail: GuidedMail }) | ManagedGuidedMail({ owner: str, ref: str, version: str })
type GuidedMailConfirmation = { report: GuidedObservation, selection: GuidedMailSelection }
type GuidedSaveRecoveryCheck = { report: GuidedObservation, saved: GuidedSaveReference }
type GuidedCalendarReadback = { approval: GuidedCalendarApproval, occurrence: str, evidence: str }
type GuidedReview = { revision: int, generation: int, workVersion: int, request: GuidedRequest }
type GuidedLink = {
  task: str, version: int, generation: int, deviceVersion: int, browserRevision: int,
  stepIndex: int, url: str
}
type ReviewOffer = { owner: str, task: str, generation: int, workVersion: int, steps: List[GuidedStep] }
pure def emptyReview(revision: int): GuidedReview = {
  revision: revision, generation: -1, workVersion: -1, request: { owner: "", task: "", goal: "", steps: List() }
}
pure val noGuidedMail: GuidedMail = { account: 0, owner: "", address: "", ref: "", generation: 0, revision: 0, version: "" }
pure val noGuidedApproval: GuidedCalendarApproval = {
  task: "", account: 0, owner: "", calendar: "", sourceRef: "", provisional: "", proposal: -1,
  title: "", starts: 0, ends: 0, timezone: "", location: "", notes: "", detailsDigest: ""
}
pure val noGuidedNameOverride: GuidedNameOverride = { stepIndex: -1, label: "" }
pure val emptyPlan: GuidedPlan = {
  owner: "", steps: List(), receipts: List(), openingBrowser: 0, originalAsk: "", linkStep: -1, linkUrl: "",
  mail: noGuidedMail, calendarApproval: noGuidedApproval, savedOccurrence: "", savedEvidence: "",
  nameCorrection: NoGuidedNameCorrection, nameOverride: noGuidedNameOverride, saveRecovery: GuidedSaveUntouched,
  recordSelection: NoGuidedRecordSelection, tabSession: ReviewedTabs
}
pure def guidedDetails(guidedStep: GuidedStep): StepDetails = match guidedStep {
  | ReadMail => { surface: S::Email, subject: "Open email", outcome: "Open the email you want me to read." }
  | ReadBrowser => { surface: S::Browser, subject: "Open website", outcome: "Open the page you want me to check." }
  | ReadStatement => { surface: S::Browser, subject: "Current statement", outcome: "Check the statement amount due and its due date." }
  | ReadChangedBrowser => { surface: S::Browser, subject: "Next website page", outcome: "Open the next page you want me to check." }
  | ReadCalendar => { surface: S::Calendar, subject: "Saved appointment", outcome: "Open the saved appointment you want me to read." }
  | SaveMailAppointment => { surface: S::Calendar, subject: "Appointment from the email", outcome: "Ask me to prepare the appointment from the email. Approve its details separately." }
  | ReachNamedPage(target) => { surface: S::Browser, subject: target.subject, outcome: "Find and check the named page." }
  | SortPublicListing(target) => { surface: S::Browser, subject: target.subject, outcome: "Check the requested category and price order." }
  | SearchPublicSite(target) => { surface: S::Browser, subject: target.query, outcome: "Search on the website, then check the results." }
  | ReadLatestRecord(intent) => { surface: S::Browser, subject: intent.collection, outcome: "Check the latest record matching the reviewed status." }
  | SurfaceOutcome(details) => { surface: details.surface, subject: details.subject, outcome: details.outcome }
}
pure val noGuidedStep: GuidedStep = SurfaceOutcome({ surface: S::Home, subject: "", outcome: "" })
pure def hasNext(plan: GuidedPlan): bool = plan.receipts.length() < plan.steps.length()
pure def publicStepOrigin(guidedStep: GuidedStep): str = match guidedStep {
  | SearchPublicSite(target) => target.origin
  | SortPublicListing(target) => target.origin
  | _ => ""
}
pure def needsRecoveredPublicTab(plan: GuidedPlan): bool =
  val index = plan.receipts.length()
  val session = plan.tabSession
  publicStepOrigin(plan.steps.nthOr(index, noGuidedStep)) != "" and (match session {
    | ReviewedTabs => false
    | RestoredTabs => true
    | RestoredPublicTab(binding) => binding.stepIndex != index
  })
pure def publicResultLoad(plan: GuidedPlan, loadVersion: int, documentId: str): bool =
  val session = plan.tabSession
  match session {
    | RestoredPublicTab(binding) => if (binding.stepIndex == plan.receipts.length())
      loadVersion > binding.loadVersion or (loadVersion == binding.loadVersion and documentId == binding.documentId)
      else loadVersion > plan.openingBrowser
    | _ => loadVersion > plan.openingBrowser
  }
pure def nextOutcome(plan: GuidedPlan): GuidedStep = {
  val index = plan.receipts.length()
  val plannedOutcome = plan.steps.nthOr(index, noGuidedStep)
  val session = plan.tabSession
  val boundOutcome = match session {
    | RestoredPublicTab(binding) => if (binding.stepIndex == index) match plannedOutcome {
      | SearchPublicSite(target) => SearchPublicSite({ query: target.query, origin: target.origin, tabId: binding.tabId })
      | SortPublicListing(target) => SortPublicListing({ subject: target.subject, origin: target.origin, direction: target.direction, tabId: binding.tabId })
      | _ => plannedOutcome
    } else plannedOutcome
    | _ => plannedOutcome
  }
  if (plan.nameOverride.stepIndex == index and plan.nameOverride.label != "") match boundOutcome {
    | ReachNamedPage(_) => ReachNamedPage({ subject: plan.nameOverride.label })
    | SortPublicListing(sort) => SortPublicListing({ subject: plan.nameOverride.label, origin: sort.origin, tabId: sort.tabId, direction: sort.direction })
    | _ => boundOutcome
  } else boundOutcome
}
type Workspace = {
  device: S::Shell, browser: B::Browser, assistant: A::Assistant,
  execution: X::Execution, commitment: CM::Commitment, otherCommitments: List[CM::Commitment],
  preferences: R::Preferences, wake: W::Wake,
  plan: GuidedPlan, review: GuidedReview, commitmentTask: str, observedDevice: int, observedBrowser: int,
  website: WR::WebsiteRequests, lastWebsiteAnswer: WebsiteAnswer, taskReading: str, microphoneReports: int
}
type WebsiteAnswer = NoWebsiteAnswer | WebsiteAnswered({ task: str, workVersion: int, observation: int })
type WorkspaceEffect = Execute({ deviceVersion: int, browserRevision: int, effect: X::WebsiteEffect })
  | WakeFeedback({ signal: W::WakeSignal })
  | PreferenceFeedback({ revision: int, effect: R::PreferenceEffect })
type WorkspaceResult = { state: Workspace, out: List[WorkspaceEffect] }
type PageQuestion = { deviceVersion: int, browserRevision: int }
type Availability = {
  connection: S::Connectivity, reasoning: bool, microphone: bool, observation: bool
}
type Lifecycle = StartupSucceeded | StartupFailed | RetryStartup | SleepDevice | WakeDevice | RestartDevice
type TaskRequest = { owner: str, task: str, goal: str, origin: str }
type LoadReport = { id: int, version: int, result: B::Load, secure: bool, endedAt: str }
type StayedLoad = { id: int, version: int }
type UnexpectedNavigation = { id: int, revision: int, loadVersion: int, destination: str }
type CurrentObservation = {
  deviceVersion: int, browserRevision: int, taskVersion: int,
  website: X::ObservationReport, checkpoint: str
}
type OperationRequest = {
  deviceVersion: int, browserRevision: int, taskVersion: int,
  generation: int, observation: int, target: str, valueRef: str, kind: X::OperationKind
}
type OperationTokens = {
  deviceVersion: int, browserRevision: int, taskVersion: int,
  generation: int, observation: int
}
type CurrentVerification = {
  deviceVersion: int, browserRevision: int, taskVersion: int,
  website: X::VerificationReport, checkpoint: str, needsUser: bool
}
type GoalCompletion = {
  owner: str, task: str, goal: str, evidence: str,
  deviceVersion: int, browserRevision: int, taskVersion: int,
  generation: int, observation: int
}
type CommitmentTokens = {
  deviceVersion: int, browserRevision: int, taskVersion: int,
  revision: int, attempt: int
}
type CurrentReview = { deviceVersion: int, browserRevision: int, taskVersion: int, review: T::ReviewReport }
type CurrentOutcome = { deviceVersion: int, browserRevision: int, taskVersion: int, report: CM::OutcomeReport }
type CurrentPrior = { deviceVersion: int, browserRevision: int, taskVersion: int, report: CM::PriorReport }
type SaveReport = { key: T::Subject, revision: int, succeeded: bool }
type ProgressKind = OrdinaryProgress | CommitmentProgress
type ProgressReport = {
  owner: str, task: str, deviceVersion: int, browserRevision: int, taskVersion: int,
  generation: int, observation: int, commitmentRevision: int, attempt: int,
  kind: ProgressKind, destination: str
}
pure val initial: Workspace = {
  device: S::initial, browser: B::initial, assistant: A::initial,
  execution: X::initial, commitment: CM::initial, otherCommitments: List(),
  preferences: R::initial, wake: W::initial,
  plan: emptyPlan, review: emptyReview(0), commitmentTask: "", observedDevice: 0, observedBrowser: 0,
  website: WR::initial, lastWebsiteAnswer: NoWebsiteAnswer, taskReading: "", microphoneReports: 0
}
pure def privateFieldActive(w: Workspace): bool =
  w.device.surface == S::Browser and B::privateFieldFocused(w.browser)
pure def privateSurfaceActive(w: Workspace): bool =
  w.device.surface == S::Passwords or privateFieldActive(w)
pure def localPasswordCommands(device: S::Shell): bool = device.surface == S::Passwords
pure def withoutPageReading(device: S::Shell): S::Shell = { ...device, observationAllowed: false }
pure def readsForTask(w: Workspace): bool =
  w.taskReading != "" and w.taskReading == w.assistant.taskId and A::unfinished(w.assistant) and
  A::isVisible(w.assistant) and w.device.readiness == S::Ready and w.device.surface == S::Browser and
  w.device.railPopover == S::NoPopover
pure def mayReadBrowser(w: Workspace): bool = S::mayObserveBrowser(w.device) or readsForTask(w)
pure def mayAssist(w: Workspace): bool =
  not(privateFieldActive(w)) and w.device.connectivity == S::Online and S::mayRequestReasoning(w.device) and
  mayReadBrowser(w) and A::isVisible(w.assistant)
pure def observationIsCurrent(w: Workspace): bool =
  w.observedDevice == w.device.contextVersion and w.observedBrowser == w.browser.revision
pure def quietAssistant(a: A::Assistant): A::Assistant =
  if (A::unfinished(a)) A::pause(a, C::ConversationRuntime)
  else if (A::canQuiet(a, C::ConversationRuntime)) A::quiet(a, C::ConversationRuntime) else a
pure def quietExecution(x: X::Execution): X::Execution =
  if (X::canPause(x, X::BrowserBridge)) X::pause(x, X::BrowserBridge) else x
pure def quietCommitment(p: CM::Commitment): CM::Commitment =
  if (CM::canStop(p, T::Host)) CM::stop(p, T::Host)
  else if (CM::canInvalidate(p, T::Host)) CM::invalidate(p, T::Host) else p
pure def interrupted(device: S::Shell, browser: B::Browser, w: Workspace): Workspace =
  val leavesSurface = device.surface != w.device.surface or device.readiness != S::Ready
  val quiet = quietAssistant(w.assistant)
  val crossesPasswordCommands = localPasswordCommands(device) != localPasswordCommands(w.device)
  val assistant = if (crossesPasswordCommands) {
    ...quiet, conversation: C::editDraft(quiet.conversation, "", C::ConversationUser), keyboard: A::NoKeyboard
  } else quiet
  {
    ...w, device: if (device.surface != S::Browser or device.readiness != S::Ready) withoutPageReading(device) else device,
    browser: if (leavesSurface and browser.editingAddress) B::dismissAddress(browser) else browser,
    assistant: if (leavesSurface and A::canDismissKeyboard(assistant, C::ConversationUser))
      A::dismissKeyboard(assistant, C::ConversationUser) else assistant,
    execution: quietExecution(w.execution), commitment: quietCommitment(w.commitment),
    wake: W::cancel(w.wake, W::WakeHost)
  }
pure def alwaysDeviceRules(w: Workspace): bool = S::validShell(w.device)
pure def alwaysBrowserRules(w: Workspace): bool =
  B::alwaysTabsAreWellFormed(w.browser) and B::alwaysTabIdentifiersAreUnique(w.browser) and
  B::alwaysSelectedTabExists(w.browser) and B::alwaysBrowserCountersAreValid(w.browser) and
  B::alwaysOnlyALoadedPageIsSecure(w.browser) and B::alwaysRecentDestinationsAreDistinct(w.browser)
pure def alwaysAssistantRules(w: Workspace): bool = A::validAssistant(w.assistant)
pure def alwaysExecutionRules(w: Workspace): bool = X::validExecution(w.execution)
pure def alwaysCommitmentRules(w: Workspace): bool =
  CM::validCommitment(w.commitment) and w.otherCommitments.every(p => CM::validCommitment(p))
pure def alwaysCommitmentRegistryIsCanonical(w: Workspace): bool =
  w.otherCommitments.every(p => p.stage != CM::Empty and not(p.live) and not(p.fresh) and not(p.readBack) and
    (w.commitment.stage == CM::Empty or p.key != w.commitment.key) and
    w.otherCommitments.select(other => other.key == p.key).length() == 1)
pure def commitmentRecords(w: Workspace): List[CM::Commitment] =
  if (w.commitment.stage == CM::Empty) w.otherCommitments else w.otherCommitments.append(w.commitment)
pure def storedCommitment(key: T::Subject, records: List[CM::Commitment]): CM::Commitment =
  records.foldl(CM::initial, (found, record) => if (record.key == key) record else found)
pure def commitmentByKey(w: Workspace, key: T::Subject): CM::Commitment =
  if (w.commitment.stage != CM::Empty and w.commitment.key == key) w.commitment else storedCommitment(key, w.otherCommitments)
pure def matchingCommitment(w: Workspace): bool =
  w.commitment.key.owner == w.execution.owner and w.commitment.key.origin == w.execution.origin
pure def currentCommitmentContext(w: Workspace): bool =
  mayAssist(w) and observationIsCurrent(w) and w.execution.phase == X::Observed and
  w.execution.originVerified and w.execution.redactionReady and not(w.execution.privateInput) and
  matchingCommitment(w) and w.execution.matchedAccount == w.commitment.key.account and
  w.execution.matchedAccount != "" and w.commitmentTask == w.assistant.taskId
pure def alwaysCommitmentAssociation(w: Workspace): bool =
  w.commitmentTask != "" implies w.commitment.stage != CM::Empty and w.commitmentTask == w.assistant.taskId
pure def alwaysCommitmentUsesCanonicalIdentity(w: Workspace): bool =
  (w.commitmentTask != "" and w.execution.phase != X::Idle) implies matchingCommitment(w)
pure def alwaysCommitmentReviewUsesCurrentContext(w: Workspace): bool =
  w.commitment.fresh implies currentCommitmentContext(w)
pure def alwaysPausedCommitmentCannotSubmit(w: Workspace): bool =
  w.assistant.activity == A::Paused implies not(w.commitment.fresh) and
    (w.commitment.stage == CM::Empty or not(w.commitment.live))
pure def alwaysOneTask(w: Workspace): bool =
  (A::unfinished(w.assistant) iff (w.execution.phase != X::Idle or hasNext(w.plan))) and
  (w.plan.owner != "" implies w.execution.phase == X::Idle and w.commitmentTask == "") and
  ((w.plan.owner == "") iff w.plan.steps.length() == 0) and
  w.plan.receipts.length() <= w.plan.steps.length() and
  w.plan.steps.every(s => guidedDetails(s).subject != "" and guidedDetails(s).outcome != "") and
  (w.execution.phase != X::Idle implies w.execution.task == w.assistant.taskId)
pure def alwaysPausedTogether(w: Workspace): bool =
  (w.assistant.activity == A::Paused) iff (w.execution.phase == X::Paused or (hasNext(w.plan) and w.assistant.activity == A::Paused))
pure def alwaysCurrentBeforeAction(w: Workspace): bool =
  (w.execution.phase == X::Observed or w.execution.phase == X::Queued or w.execution.phase == X::InFlight)
  implies mayAssist(w) and observationIsCurrent(w) and B::activeTab(w.browser).load == B::Loaded
pure def alwaysRecordingHasPermission(w: Workspace): bool =
  w.assistant.conversation.voice implies w.device.readiness == S::Ready and
    w.device.microphoneAllowed and S::mayRequestReasoning(w.device) and A::isVisible(w.assistant)
pure def alwaysOperationHasVisibleTask(w: Workspace): bool =
  (w.execution.phase == X::Queued or w.execution.phase == X::InFlight)
  iff w.assistant.activity == A::DoingWork
pure def alwaysEvidenceVersionsAreNonnegative(w: Workspace): bool =
  w.observedDevice >= 0 and w.observedBrowser >= 0
pure def alwaysWakeRules(w: Workspace): bool = W::validWake(w.wake)
pure def alwaysActiveWakePausesWebsiteWork(w: Workspace): bool =
  w.wake.phase != W::Dormant implies w.execution.phase == X::Idle or w.execution.phase == X::Paused
pure def alwaysPreferencesRules(w: Workspace): bool =
  R::alwaysSettingsAreValid(w.preferences) and R::alwaysVersionsAreOrdered(w.preferences) and
  R::alwaysPendingSaveHasAVersion(w.preferences)
```

### Device changes and permission changes stop work before the new context is used

This includes restoration: reconnecting, touch waking and granting a permission
cannot silently restart work or a microphone. The host reports the operating
system's current access, not an optimistic result before a permission prompt.
Startup failure and retry stay distinct from a usable device.
The person can put Grace to sleep. Sleep hides Grace after pausing it, preserving
the task, transcript and draft.
Touch waking restores the application surface without reopening Grace; an
enabled wake phrase can explicitly open a new exchange. Native lock blocks
application access until OS authentication permits it. The model relies on the
host supplying `WakeDevice` or an admitted `WakeDetection.context.ready` only
after Grace may be shown. Unlocking alone does not resume the task.

Opening Grace requests the embedded agent even if it is currently stopped.
An ongoing exchange, a live commitment or an operation still running keeps
that request. A paused task or a saved receipt alone does not.
If a tap asks for help with the current screen while the battery has paused
the agent, the request can wait up to 20 seconds for that agent to start.
Only the change from unavailable to ready may intervene. Closing Grace,
leaving the screen, editing the draft, changing accounts or losing the
connection cancels the request. Grace never turns on the microphone to
complete a waiting request.

Discovered by requirements review: applying the same pause to Restart retained
an executable pre-crash task, contrary to ANDROID 09. Restart clears the active
task, conversation, unsent chat draft and guidance, any question a website was
asking her and her last answer to one, and retires website work.
The prototype's Restart also returns Home with a fresh blank browser tab
(1765–1767). Recent destinations remain; native cookie/session restoration is
not evidence of authentication and must be reobserved. Callback generations
advance rather than returning to initial zeroes. Confirmed preferences and
every canonical payment record survive; a volatile payment observation restores
from its durable outcome, including Unknown. Restart never reports a completed
task or retries a payment. A separately authenticated recovery can restore a
reviewed guided checkpoint after startup.

```quint
pure def canChangeLifecycle(w: Workspace, lifecycle: Lifecycle, by: WorkspaceActor): bool =
  (by == Host or (by == Person and lifecycle == SleepDevice)) and match lifecycle {
    | StartupSucceeded => S::canFinishStartup(w.device)
    | StartupFailed => S::canFinishStartup(w.device)
    | RetryStartup => S::canRetryStartup(w.device)
    | SleepDevice => S::canSleep(w.device)
    | WakeDevice => S::canWake(w.device)
    | RestartDevice => true
  }
pure def restartedAssistant(a: A::Assistant): A::Assistant = {
  ...A::initial, workVersion: a.workVersion + 1,
  guidance: { ...A::noGuidance, revision: a.guidance.revision + 1 },
  conversation: { ...C::initial, generation: a.conversation.generation + 1,
    draftRevision: a.conversation.draftRevision + 1,
    exchange: a.conversation.exchange + 1, subject: a.conversation.subject + 1 }
}
pure def pausedLifecycle(device: S::Shell, closeAfterPause: bool, w: Workspace): Workspace =
  val stopped = interrupted(device, w.browser, w)
  if (closeAfterPause and A::isVisible(stopped.assistant))
    { ...stopped, device: withoutPageReading(stopped.device), assistant: A::close(stopped.assistant, C::ConversationUser), taskReading: "" } else stopped
pure def changeLifecycle(w: Workspace, lifecycle: Lifecycle, by: WorkspaceActor): Workspace =
  val device = match lifecycle {
    | StartupSucceeded => S::finishStartup(w.device, true)
    | StartupFailed => S::finishStartup(w.device, false)
    | RetryStartup => S::retryStartup(w.device)
    | SleepDevice => S::sleep(w.device)
    | WakeDevice => S::wake(w.device)
    | RestartDevice => S::restart(w.device)
  }
  if (lifecycle == RestartDevice)
    { ...w, device: device, browser: B::closeBrowser(w.browser),
      assistant: restartedAssistant(w.assistant), review: emptyReview(w.review.revision + 1), plan: emptyPlan,
      execution: if (X::canRetire(w.execution, X::BrowserBridge)) X::retire(w.execution, X::BrowserBridge) else w.execution,
      commitmentTask: "", preferences: R::restart(w.preferences, R::PreferenceStore),
      wake: W::cancel(w.wake, W::WakeHost),
      commitment: if (CM::canRestart(w.commitment, T::Store)) CM::restart(w.commitment, T::Store) else w.commitment,
      otherCommitments: w.otherCommitments.listMap(p => CM::restart(p, T::Store)),
      website: WR::closeBrowser(w.website, WR::WebsiteHost).state, lastWebsiteAnswer: NoWebsiteAnswer }
  else pausedLifecycle(device, lifecycle == SleepDevice, w)
pure def lawNonRestartKeepsSession(w: Workspace, lifecycle: Lifecycle, by: WorkspaceActor): bool =
  val after = changeLifecycle(w, lifecycle, by)
  (alwaysAssistantRules(w) and canChangeLifecycle(w, lifecycle, by) and lifecycle != RestartDevice) implies
    after.assistant.taskId == w.assistant.taskId and after.assistant.goal == w.assistant.goal and
    after.assistant.checkpoint == w.assistant.checkpoint and
    after.assistant.conversation.messages == w.assistant.conversation.messages and
    after.assistant.conversation.draft == w.assistant.conversation.draft and
    not(after.assistant.conversation.voice) and
    (lifecycle == SleepDevice implies after.assistant.presentation == A::Closed and
      (A::unfinished(w.assistant) implies after.assistant.activity == A::Paused))
pure def lawRestartClearsSession(w: Workspace, by: WorkspaceActor): bool =
  val after = changeLifecycle(w, RestartDevice, by)
  canChangeLifecycle(w, RestartDevice, by) implies
    after.device.readiness == S::Starting and after.device.surface == S::Home and
    after.assistant.activity == A::NoTask and after.assistant.taskId == "" and
    after.assistant.goal == "" and after.assistant.checkpoint == "" and after.assistant.operation == "" and
    after.assistant.replacementId == "" and after.assistant.replacementGoal == "" and
    after.assistant.outcome == A::Unfinished and after.assistant.evidence == "" and
    after.assistant.presentation == A::Closed and after.assistant.keyboard == A::NoKeyboard and
    after.assistant.guidance.target == "" and not(after.assistant.guidance.shown) and
    after.assistant.workVersion > w.assistant.workVersion and
    after.assistant.guidance.revision > w.assistant.guidance.revision and
    after.assistant.conversation.messages == List() and after.assistant.conversation.draft == "" and
    after.assistant.conversation.turn == C::Ready and not(after.assistant.conversation.voice) and
    after.assistant.conversation.generation > w.assistant.conversation.generation and
    after.assistant.conversation.draftRevision > w.assistant.conversation.draftRevision and
    after.execution.phase == X::Idle and after.commitmentTask == "" and after.wake.phase == W::Dormant and
    after.device.contextVersion > w.device.contextVersion and after.wake.generation > w.wake.generation and
    after.execution.generation >= w.execution.generation and
    (w.execution.phase != X::Idle implies after.execution.generation > w.execution.generation) and
    after.browser.tabs == List(B::blankTab(w.browser.nextId, w.browser.serial + 1)) and
    after.browser.revision > w.browser.revision and after.browser.recent == w.browser.recent and
    not(after.browser.editingAddress) and not(after.browser.clearRequested) and
    not(heldByWebsite(after)) and after.lastWebsiteAnswer == NoWebsiteAnswer
pure def sameDurableCommitmentRecord(priorCommitment: CM::Commitment, restoredCommitment: CM::Commitment): bool =
  priorCommitment.key == restoredCommitment.key and priorCommitment.attempt == restoredCommitment.attempt and
    priorCommitment.durable == restoredCommitment.durable
pure def lawRestartKeepsCommitmentRecords(w: Workspace, by: WorkspaceActor): bool =
  val after = changeLifecycle(w, RestartDevice, by)
  canChangeLifecycle(w, RestartDevice, by) implies
    sameDurableCommitmentRecord(w.commitment, after.commitment) and
    (w.commitment.stage != CM::Empty implies after.commitment.result == w.commitment.durable.result) and
    after.otherCommitments.length() == w.otherCommitments.length() and
    w.otherCommitments.every(prior => after.otherCommitments.some(restored => sameDurableCommitmentRecord(prior, restored))) and
    after.otherCommitments.every(p => p.result == p.durable.result and not(p.live) and not(p.fresh))
pure def needsAgent(w: Workspace): bool =
  val c = w.assistant.conversation
  A::isVisible(w.assistant) or c.voice or c.turn == C::Listening or c.turn == C::Thinking or
    c.turn == C::Speaking or w.wake.phase != W::Dormant or X::canPause(w.execution, X::BrowserBridge) or
    CM::canStop(w.commitment, T::Host)
pure def canSetAvailability(w: Workspace, availability: Availability, by: WorkspaceActor): bool =
  by == Host and (availability.observation implies w.device.observationAllowed) and
  (availability.connection != w.device.connectivity or
    availability.reasoning != w.device.reasoningAvailable or
    availability.microphone != w.device.microphoneAllowed or
    availability.observation != w.device.observationAllowed)
pure def setAvailability(w: Workspace, availability: Availability, by: WorkspaceActor): Workspace =
  val connected = S::setConnectivity(w.device, availability.connection)
  val reasoning = S::setReasoningAvailability(connected, availability.reasoning)
  val microphone = S::setMicrophonePermission(reasoning, availability.microphone)
  val device = S::setObservationPermission(microphone, availability.observation)
  val microphoneOnly = availability.connection == w.device.connectivity and
    availability.reasoning == w.device.reasoningAvailable and availability.observation == w.device.observationAllowed
  { ...interrupted(device, w.browser, w), microphoneReports:
    if (microphoneOnly) w.microphoneReports + device.contextVersion - w.device.contextVersion else w.microphoneReports }
pure val batteryHelpWaitMs: int = 20000
pure def batteryHelpCurrent(opened: Workspace, after: Workspace): bool =
  val d = opened.device
  val expected = if (after.device.reasoningAvailable) setAvailability(opened, {
    connection: d.connectivity, reasoning: true, microphone: d.microphoneAllowed, observation: d.observationAllowed
  }, Host) else opened
  not(d.reasoningAvailable) and d.connectivity == S::Online and d.readiness == S::Ready and
    A::isVisible(opened.assistant) and C::canHostTurn(opened.assistant.conversation, C::AskedForHelp, C::ConversationUser) and
    not(privateSurfaceActive(after)) and not(localPasswordCommands(d)) and
    after.device == expected.device and after.assistant == expected.assistant and
    after.browser.revision == opened.browser.revision
```

### Her question about the page lets Grace read it until she leaves the browser or closes Grace

There is no browser-reading switch, chip or pill. When Margaret asks Grace
about the page in front of her, on the Browser surface with Grace's window
open, her question is her permission for Grace to read that page for it.
The question is bound to the current device and browser revision. The
reading ends when she leaves the browser, the tablet sleeps or restarts, or
Grace's window closes, whether she closes it, a wake ends in silence or a
recovered plan is discarded, and reopening Grace does not bring it back. Asking
interrupts outstanding browser work and advances the device context. The
host cannot grant reading. Native surface refusals still apply.

```quint
pure def canAskAboutPage(w: Workspace, pageQuestion: PageQuestion, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and A::isVisible(w.assistant) and
  w.device.surface == S::Browser and not(privateFieldActive(w)) and not(w.device.observationAllowed) and
  pageQuestion.deviceVersion == w.device.contextVersion and pageQuestion.browserRevision == w.browser.revision
pure def askAboutPage(w: Workspace, pageQuestion: PageQuestion, by: WorkspaceActor): Workspace =
  interrupted(S::setObservationPermission(w.device, true), w.browser, w)
pure def lawOnlyPersonCanAllowBrowserObservation(w: Workspace, availability: Availability, by: WorkspaceActor): bool =
  not(w.device.observationAllowed) and availability.observation implies not(canSetAvailability(w, availability, by))
pure def alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(w: Workspace): bool =
  w.device.observationAllowed implies
    (w.device.surface == S::Browser and w.device.readiness == S::Ready and A::isVisible(w.assistant))
pure def lawClosingGraceEndsPageReading(w: Workspace, by: WorkspaceActor): bool =
  canCloseGrace(w, by) implies not(closeGrace(w, by).device.observationAllowed)
pure def sometimesGraceReadsThePageSheAskedAbout(w: Workspace): bool = w.device.observationAllowed
pure val pageQuestionValues = Set(
  { deviceVersion: 2, browserRevision: 0 },
  { deviceVersion: 6, browserRevision: 0 },
  { deviceVersion: 7, browserRevision: 0 },
  { deviceVersion: 6, browserRevision: 1 },
  { deviceVersion: 7, browserRevision: 1 },
  { deviceVersion: 8, browserRevision: 1 },
  { deviceVersion: 7, browserRevision: 3 })
```

### Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace

When Grace offers to open a company's website and help her there, such as to
pay her Chase bill, her yes is her permission for Grace to read that website:
no separate choice appears. Grace starts the task on the internet with the
company's own address, which opens it. That reading lasts while the task is
unfinished and Grace's window is open, on the internet, with nothing covering
it. It ends when the task is finished or abandoned, or when she closes Grace,
and reopening Grace does not bring it back. It is not the reading her question
about a page gives.

```quint
pure def canBeginOpening(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  by == Person and not(privateFieldActive(w)) and w.device.connectivity == S::Online and
  S::mayRequestReasoning(w.device) and w.device.readiness == S::Ready and w.device.surface == S::Browser and
  w.device.railPopover == S::NoPopover and taskRequest.origin != "" and
  A::canBeginTask(w.assistant, taskRequest.task, taskRequest.goal, C::ConversationUser) and
  X::canStart(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, X::User)
pure def beginOpening(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): Workspace =
  { ...begin(w, taskRequest, by), taskReading: taskRequest.task }
pure def lawHerYesLetsGraceReadOnlyThatTask(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  canBeginOpening(w, taskRequest, by) implies
    (readsForTask(beginOpening(w, taskRequest, by)) and
     beginOpening(w, taskRequest, by).device.observationAllowed == w.device.observationAllowed)
pure def lawClosingGraceEndsTaskReading(w: Workspace, by: WorkspaceActor): bool =
  canCloseGrace(w, by) implies closeGrace(w, by).taskReading == ""
pure def sometimesGraceReadsForHerTask(w: Workspace): bool = readsForTask(w) and not(w.device.observationAllowed)
pure val eval_witness_canBeginOpening = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("visit", S::Browser, Person),
  ("beginOpening", { owner: "owner", task: "task", goal: "Pay my bill", origin: "https://utility.example" }, Person)
)
```

### Home, native controls and Close have explicit interruption semantics

Home retains all browser tabs. Close browser resets the tabs and returns Home.
Close Grace hides its window and retains the website. All three preserve the
task and transcript while pausing unfinished work and stopping speech.
Returning to an application or reopening Grace reveals that same paused task.
Leaving the surface or sleeping dismisses keyboard focus. The draft survives
these interruptions unless the person enters or leaves Passwords.
Opening Grace ends an active address-editor focus. Browser address entry
still works independently while Grace is closed.
Choosing Home or Settings moves expanded chat into the lower pane, including
when the selected surface is already open. Compact chat stays compact and
closed chat stays closed.

The Mic switch is on by default ([conversation](./conversation.md)): once per
opening, the tablet writes her greeting immediately. When voice output and the
cloud are available it can also speak. Capture may join that greeting after
the microphone is ready, under the same checks as Talk, only while the
opening is current, she is not typing and no wake exchange is open. The host does so only
when the person has already agreed to the voice notice; otherwise the switch
waits for Talk.

```quint
pure def makeRoomForRail(revealControls: bool, w: Workspace): Workspace =
  if (revealControls and w.assistant.presentation == A::Expanded)
    { ...w, assistant: A::resize(w.assistant, false, C::ConversationUser) } else w
pure def canVisit(w: Workspace, destination: S::Surface, by: WorkspaceActor): bool =
  by == Person and (S::canOpenSurface(w.device, destination) or S::canOpenNative(w.device, destination))
pure def visit(w: Workspace, destination: S::Surface, by: WorkspaceActor): Workspace =
  val device = if (S::isTaskSurface(destination)) S::openSurface(w.device, destination) else S::openNative(w.device, destination)
  makeRoomForRail(destination == S::Home or destination == S::DeviceSettings, interrupted(device, w.browser, w))
pure def canReturnToApplication(w: Workspace, by: WorkspaceActor): bool =
  by == Person and S::canReturnFromNative(w.device)
pure def returnToApplication(w: Workspace, by: WorkspaceActor): Workspace =
  interrupted(S::returnFromNative(w.device), w.browser, w)
pure def canCloseBrowser(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready
pure def closeBrowser(w: Workspace, by: WorkspaceActor): Workspace =
  interrupted(S::openSurface(w.device, S::Home), B::closeBrowser(w.browser), w)
pure def canOpenGrace(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and not(privateSurfaceActive(w)) and A::canOpen(w.assistant, C::ConversationUser)
pure def openGrace(w: Workspace, by: WorkspaceActor): Workspace =
  afterInteraction(A::open(w.assistant, C::ConversationUser), w.browser.editingAddress, false, w)
pure def canCloseGrace(w: Workspace, by: WorkspaceActor): bool =
  by == Person and A::canClose(w.assistant, C::ConversationUser)
pure def closedByHer(a: A::Assistant): A::Assistant =
  val closed = A::close(a, C::ConversationUser)
  { ...closed, conversation: { ...closed.conversation,
    exchange: closed.conversation.exchange + 1, subject: closed.conversation.subject + 1 } }
pure def closeGrace(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, device: withoutPageReading(w.device),
  assistant: closedByHer(w.assistant), review: emptyReview(w.review.revision + 1), execution: quietExecution(w.execution),
  commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeUser), taskReading: ""
}
pure def canStop(w: Workspace, by: WorkspaceActor): bool = by == Person and A::unfinished(w.assistant)
pure def stop(w: Workspace, by: WorkspaceActor): Workspace = interrupted(w.device, w.browser, w)
pure def canAbandonTask(w: Workspace, by: WorkspaceActor): bool =
  by == Person and A::canAbandon(w.assistant, C::ConversationUser) and
  (hasNext(w.plan) or X::canRetire(w.execution, X::User))
pure def abandonTask(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::abandon(w.assistant, C::ConversationUser),
  execution: if (hasNext(w.plan)) w.execution else X::retire(w.execution, X::User), plan: emptyPlan, commitment: quietCommitment(w.commitment),
  wake: W::cancel(w.wake, W::WakeUser)
}
pure def canTalk(w: Workspace, by: WorkspaceActor): bool =
  by == Person and not(privateSurfaceActive(w)) and S::mayRequestReasoning(w.device) and w.device.microphoneAllowed and
  A::canTalk(w.assistant, C::ConversationUser)
pure def talk(w: Workspace, by: WorkspaceActor): Workspace =
  afterInteraction(A::talk(w.assistant, C::ConversationUser), w.assistant.keyboard != A::NoKeyboard or w.browser.editingAddress, false, w)
pure def canGreetOnOpen(w: Workspace, token: int, hour: int, by: WorkspaceActor): bool =
  by == Host and w.device.readiness == S::Ready and not(privateSurfaceActive(w)) and not(localPasswordCommands(w.device)) and
  A::isVisible(w.assistant) and w.wake.phase == W::Dormant and
  C::canGreet(w.assistant.conversation, token, hour, false, C::ConversationRuntime)
pure def greetOnOpen(w: Workspace, token: int, hour: int, by: WorkspaceActor): Workspace =
  val speak = R::audible(w.preferences.session) and w.device.connectivity == S::Online and
    S::mayRequestReasoning(w.device)
  { ...w, assistant: { ...w.assistant, conversation: C::greet(w.assistant.conversation, token, hour, speak, C::ConversationRuntime) } }
pure def canListenOnOpen(w: Workspace, token: int, by: WorkspaceActor): bool =
  val c = w.assistant.conversation
  by == Host and token == c.generation and c.origin == C::OpeningLine and
  (c.turn == C::Ready or c.turn == C::Speaking) and not(c.voice) and w.assistant.keyboard == A::NoKeyboard and
  w.wake.phase == W::Dormant and canTalk(w, Person)
pure def listenOnOpen(w: Workspace, token: int, by: WorkspaceActor): Workspace =
  val c = w.assistant.conversation
  if (c.turn == C::Speaking)
    { ...w, assistant: { ...w.assistant, conversation: { ...c, voice: true, unusable: 0 } } }
  else talk(w, Person)
pure val eval_witness_canListenOnOpen = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("greetOnOpen", 0, 9, Host),
  ("listenOnOpen", 1, Host)
)
pure def canPurgePrivate(w: Workspace, token: int, messageIndex: int, purgeDraft: bool, by: WorkspaceActor): bool =
  by == Host and A::canPurgePrivate(w.assistant, token, messageIndex, purgeDraft, C::ConversationRuntime)
pure def purgePrivate(w: Workspace, token: int, messageIndex: int, purgeDraft: bool, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::purgePrivate(w.assistant, token, messageIndex, purgeDraft, C::ConversationRuntime),
  execution: quietExecution(w.execution), commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeHost)
}
```

### Opening Grace while her agent starts says she is getting ready, then listens

On a low battery her agent runs only while Grace is needed, so opening her can
start it. Its start takes a while on this tablet. Meanwhile her window says
"One moment, I’m getting ready." and the mic says it is getting ready. Words
that need urgent advice still get that advice at once. She can type, and Send
appears when the agent is ready.

A stopped agent counts as getting ready only for the first five seconds of an
opening, while Android starts it. An agent that failed, that is missing or
that stops later shows the message that Grace cannot answer.

Once the agent is ready Grace listens, as she does on any opening, if that is
still the same opening: Grace never closed, her opening line is still the
last turn and she has not typed, chosen Type or turned the mic off. If the
display is off or another app is in front when the agent is ready, Grace
listens when she comes back to that opening. Otherwise the mic waits for Talk.

```quint
pure val agentStartNoticeMs: int = 5000
pure def gettingReady(agent: S::AgentRun, justOpened: bool): bool =
  agent == S::AgentStarting or (agent == S::AgentStopped and justOpened)
pure def lawOnlyAStartingAgentIsGettingReady(agent: S::AgentRun, justOpened: bool): bool =
  ((agent == S::AgentFailed or agent == S::AgentRunning) implies not(gettingReady(agent, justOpened))) and
  ((agent == S::AgentStopped and not(justOpened)) implies not(gettingReady(agent, justOpened)))
pure def waitsToListen(w: Workspace): bool =
  val c = w.assistant.conversation
  A::isVisible(w.assistant) and c.origin == C::OpeningLine and c.turn == C::Ready and not(c.voice) and
    c.draft == "" and w.assistant.keyboard == A::NoKeyboard and w.wake.phase == W::Dormant
pure def lawOnlyAnUntouchedOpeningWaitsToListen(w: Workspace): bool =
  (waitsToListen(w) and canTalk(w, Person)) implies canListenOnOpen(w, w.assistant.conversation.generation, Host)
```

### A turn whose words hold a secret is answered in the step that removes it

The host recognizes a secret in her words before they are submitted and passes
only which input they came from, never the words. The turn enters the
transcript as the private notice, under a new generation, and is answered in
the same step with the host's written reply, spoken when her voice output is
on. It is never Thinking, so neither turn path sends it to a model and no
earlier callback can change it. The answer keeps the microphone as it was and
belongs to the turn like any reply. If a secret is found in a turn that is
already Thinking, its words are replaced and the turn answered in one step in
the same way, so a secret is never removed in silence. A card number or password
said in pieces is one secret: when the pieces of a request hold it together,
every piece becomes the notice.

```quint
type PrivateTurn = WithheldDraft({ revision: int }) | WithheldSpeech({ token: int })
pure val privateTurnValues = Set(WithheldDraft({ revision: 1 }), WithheldDraft({ revision: 0 }),
  WithheldSpeech({ token: 1 }), WithheldSpeech({ token: 2 }), WithheldSpeech({ token: 0 }))
pure val privateReplyValues = Set("Please say it again without it.", "")
pure def privateAnswer(privateReply: str, w: Workspace): I::Interaction =
  I::Respond({ token: w.assistant.conversation.generation, text: privateReply, isQuestion: false, answers: List(),
    audible: R::audible(w.preferences.session) })
pure def privateInput(privateTurn: PrivateTurn): I::Interaction = match privateTurn {
  | WithheldDraft(held) => I::SendDraft({ revision: held.revision })
  | WithheldSpeech(held) => I::Hear({ token: held.token, text: C::privateNotice, owner: C::HumanAudio })
}
pure def withDraftWithheld(privateTurn: PrivateTurn, w: Workspace): Workspace = match privateTurn {
  | WithheldDraft(_) => { ...w, assistant: { ...w.assistant, conversation: { ...w.assistant.conversation, draft: C::privateNotice } } }
  | WithheldSpeech(_) => if (C::joinsRequest(w.assistant.conversation)) wordsWithheld(C::requestPieces(w.assistant.conversation), w) else w
}
pure def submittedPrivately(privateTurn: PrivateTurn, by: WorkspaceActor, w: Workspace): Workspace =
  interact(withDraftWithheld(privateTurn, w), privateInput(privateTurn), by)
pure def canSubmitPrivate(w: Workspace, privateTurn: PrivateTurn, privateReply: str, by: WorkspaceActor): bool =
  privateReply != "" and canInteract(w, privateInput(privateTurn), by) and
  canInteract(submittedPrivately(privateTurn, by, w), privateAnswer(privateReply, submittedPrivately(privateTurn, by, w)), Host)
pure def submitPrivate(w: Workspace, privateTurn: PrivateTurn, privateReply: str, by: WorkspaceActor): Workspace =
  val sent = submittedPrivately(privateTurn, by, w)
  interact(sent, privateAnswer(privateReply, sent), Host)
pure def lawAPrivateTurnIsAnsweredAtOnce(w: Workspace, privateTurn: PrivateTurn, privateReply: str, by: WorkspaceActor): bool =
  val before = w.assistant.conversation
  val after = submitPrivate(w, privateTurn, privateReply, by).assistant.conversation
  canSubmitPrivate(w, privateTurn, privateReply, by) implies
    after.messages == withDraftWithheld(privateTurn, w).assistant.conversation.messages.append({ author: C::HumanMessage, text: C::privateNotice })
      .append({ author: C::GraceMessage, text: privateReply }) and
    after.turn != C::Thinking and after.voice == before.voice and
    after.generation == before.generation + 1 and after.subject == before.subject

pure def wordsWithheld(texts: List[str], w: Workspace): Workspace =
  { ...w, assistant: { ...w.assistant, conversation: { ...w.assistant.conversation,
    messages: w.assistant.conversation.messages.listMap(m => if (texts.includes(m.text)) { author: m.author, text: C::privateNotice } else m) } } }
pure def lastWords(w: Workspace): str =
  w.assistant.conversation.messages.nthOr(w.assistant.conversation.messages.length() - 1, C::emptyHumanMessage).text
pure def lastRequest(w: Workspace): List[str] = C::requestPieces(w.assistant.conversation).append(lastWords(w))
pure def canAnswerPrivate(w: Workspace, token: int, privateReply: str, by: WorkspaceActor): bool =
  by == Host and token == w.assistant.conversation.generation and lastWords(w) != "" and
  canInteract(w, privateAnswer(privateReply, w), Host)
pure def answerPrivate(w: Workspace, token: int, privateReply: str, by: WorkspaceActor): Workspace =
  interact(wordsWithheld(lastRequest(w), w), privateAnswer(privateReply, w), Host)
pure def lawASecretIsNeverRemovedInSilence(w: Workspace, token: int, privateReply: str, by: WorkspaceActor): bool =
  val after = answerPrivate(w, token, privateReply, by).assistant.conversation
  canAnswerPrivate(w, token, privateReply, by) implies
    after.turn != C::Thinking and C::latestGraceText(after) == privateReply and
    after.messages.length() == w.assistant.conversation.messages.length() + 1 and
    (lastWords(w) != C::privateNotice and lastWords(w) != privateReply implies after.messages.every(m => m.text != lastWords(w)))
pure def sometimesASecretSaidInPiecesIsRemoved(w: Workspace): bool =
  val c = w.assistant.conversation
  c.pieces >= 2 and c.turn != C::Thinking and C::requestPieces(c).every(said => said == C::privateNotice)
pure val eval_witness_sometimesASecretSaidInPiecesIsRemoved = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("talk", Person),
  ("interact", I::Hear({ token: 1, text: "Hello", owner: C::HumanAudio }), Host),
  ("submitPrivate", WithheldSpeech({ token: 2 }), "Please say it again without it.", Host)
)

pure val eval_witness_canSubmitPrivate = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::TypeIntoChat, Person),
  ("interact", I::EditDraft({ text: "Hello" }), Person),
  ("submitPrivate", WithheldDraft({ revision: 1 }), "Please say it again without it.", Person)
)
pure val eval_witness_canAnswerPrivate = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::TypeIntoChat, Person),
  ("interact", I::EditDraft({ text: "Hello" }), Person),
  ("interact", I::SendDraft({ revision: 1 }), Person),
  ("answerPrivate", 2, "Please say it again without it.", Host)
)
```

### A released email link opens Browser and its fresh tab together

After Email releases the selected message's link, the host opens Browser with
that link already loading in its own new tab. The existing tabs retain their
pages, including one she is signed in on. A change of surface or
browser revision since the person chose the link withdraws the handoff.

```quint
type ReleasedEmailLink = { link: str, deviceVersion: int, browserRevision: int }
pure val releaseValues = Set(
  { link: "https://mail.example/bill", deviceVersion: 2, browserRevision: 0 },
  { link: "https://mail.example/bill", deviceVersion: 3, browserRevision: 0 },
  { link: "", deviceVersion: 2, browserRevision: 0 })
pure def canOpenReleasedEmailLink(w: Workspace, release: ReleasedEmailLink, by: WorkspaceActor): bool =
  by == Host and release.deviceVersion == w.device.contextVersion and release.browserRevision == w.browser.revision and
  H::mayShowEmailDestination(w.device, w.browser, release.link)
pure def openReleasedEmailLink(w: Workspace, release: ReleasedEmailLink, by: WorkspaceActor): Workspace =
  val target = H::showEmailDestination(w.device, w.browser, release.link)
  interrupted(target.device, target.browser, w)

pure val eval_witness_canOpenReleasedEmailLink = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Email, Person),
  ("openReleasedEmailLink", { link: "https://mail.example/bill", deviceVersion: 2, browserRevision: 0 }, Host)
)
```

### Conversation input and geometry use the same owned assistant state

The pure interaction dispatcher calls existing assistant operations. User
controls are authenticated as user input and service callbacks as runtime
input. Typing, answer chips, speech, replies, failures, reading, Repeat and
keyboard/window controls all update this workspace's actual conversation.
Every accepted interaction cancels obsolete wake timers. While Passwords is on
the screen nothing reaches the general reasoning interaction: free text,
transcribed words and conversation replies stay on the tablet. On the last Home
page, beside the Passwords card, Grace answers as on every other page; a
recognized password phrase, said or typed anywhere, goes to password guidance
on the tablet ([Passwords](./index.md)) and never to the reasoning agent.

Newly submitted content and geometry changes invalidate browser targets and
payment review. Active work rechecks; already paused work stays paused. A
geometry change alone preserves a wait for the person's Continue or answer.
Changing Type or keyboard presentation preserves the dispatcher result,
including an already submitted response and its generation. Generic task
observation, preparation and completion wait while the conversation is
Thinking or has an unanswered question, so an old task cannot act before a
correction has been interpreted and any needed clarification answered.
Her yes to a payment read-back is its own event below, and it submits nothing.

```quint

pure def canInteract(w: Workspace, input: I::Interaction, by: WorkspaceActor): bool =
  (by == Person or by == Host) and w.device.readiness == S::Ready and not(privateSurfaceActive(w)) and
  (I::needsReasoning(input) implies (not(localPasswordCommands(w.device)) and S::mayRequestReasoning(w.device))) and
  (I::targetsWebsite(input) implies w.device.surface == S::Browser) and
  (I::needsCurrentGuidance(input) implies guidanceIsCurrent(w)) and
  I::canInteract(w.assistant, input, if (by == Person) C::ConversationUser else C::ConversationRuntime)
pure def afterInteraction(changed: A::Assistant, geometry: bool, content: bool, w: Workspace): Workspace = {
  val fencesTask = content or geometry
  val browser = if (geometry and w.browser.editingAddress and changed.keyboard != A::WebsiteKeyboard)
    B::dismissAddress(w.browser) else w.browser
  {
    ...w,
    assistant: if (fencesTask) A::supersede(not(content), changed) else changed,
    execution: if (fencesTask and X::canInvalidate(w.execution, X::BrowserBridge))
      X::invalidate(w.execution, X::BrowserBridge) else w.execution,
    commitment: if (fencesTask and CM::canInvalidate(w.commitment, T::Host))
      CM::invalidate(w.commitment, T::Host) else w.commitment,
    browser: if (geometry) B::pageChanged(browser) else browser,
    wake: W::cancel(w.wake, W::WakeHost)
  }
}
pure def interact(w: Workspace, input: I::Interaction, by: WorkspaceActor): Workspace =
  afterInteraction(I::interact(w.assistant, input, if (by == Person) C::ConversationUser else C::ConversationRuntime),
    I::changesGeometry(input), I::submitsContent(input), w)
pure def lawGeometryDoesNotAnswerForThePerson(w: Workspace, input: I::Interaction, by: WorkspaceActor): bool =
  w.assistant.activity == A::UserWait and canInteract(w, input, by) and
  I::changesGeometry(input) and not(I::submitsContent(input))
  implies interact(w, input, by).assistant.activity == A::UserWait
pure def canMoveOn(w: Workspace, token: int, by: WorkspaceActor): bool =
  by == Host and C::canMoveOn(w.assistant.conversation, token, C::ConversationRuntime)
pure def moveOn(w: Workspace, token: int, by: WorkspaceActor): Workspace =
  { ...w, assistant: { ...w.assistant, conversation: C::moveOn(w.assistant.conversation, token, C::ConversationRuntime) } }
pure def canNewConversation(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and w.execution.phase == X::Idle and
  A::canNewConversation(w.assistant, C::ConversationUser)
pure def newConversation(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::newConversation(w.assistant, C::ConversationUser), review: emptyReview(w.review.revision + 1), plan: emptyPlan, commitmentTask: "",
  wake: W::cancel(w.wake, W::WakeUser)
}
pure def canRequestReplacement(w: Workspace, requestedTask: str, requestedGoal: str, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and
  A::canRequestReplacement(w.assistant, requestedTask, requestedGoal, C::ConversationUser)
pure def requestReplacement(w: Workspace, requestedTask: str, requestedGoal: str, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::requestReplacement(w.assistant, requestedTask, requestedGoal, C::ConversationUser),
  execution: quietExecution(w.execution), commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeUser)
}
pure def canKeepTask(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and A::canChooseReplacement(w.assistant, C::ConversationUser)
pure def keepTask(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::chooseReplacement(w.assistant, false, C::ConversationUser), wake: W::cancel(w.wake, W::WakeUser)
}
pure def canReplaceTask(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  by == Person and mayAssist(w) and taskRequest.owner != "" and taskRequest.origin != "" and
  taskRequest.task == w.assistant.replacementId and taskRequest.goal == w.assistant.replacementGoal and
  A::canChooseReplacement(w.assistant, C::ConversationUser) and (hasNext(w.plan) or X::canRetire(w.execution, X::User))
pure def replaceTask(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::chooseReplacement(w.assistant, true, C::ConversationUser),
  plan: emptyPlan, execution: X::start(if (hasNext(w.plan)) w.execution else X::retire(w.execution, X::User), taskRequest.owner, taskRequest.task, taskRequest.origin, X::User),
  browser: B::navigate(w.browser, taskRequest.origin), commitment: quietCommitment(w.commitment), commitmentTask: "",
  wake: W::cancel(w.wake, W::WakeUser)
}
pure def canContinueTask(w: Workspace, by: WorkspaceActor): bool =
  by == Person and mayAssist(w) and A::canContinueTask(w.assistant, C::ConversationUser) and
  X::canInvalidate(w.execution, X::BrowserBridge)
pure def continueTask(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::continueTask(w.assistant, C::ConversationUser),
  execution: X::invalidate(w.execution, X::BrowserBridge),
  commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment,
  wake: W::cancel(w.wake, W::WakeUser)
}
pure def sometimesTypedRequestIsPending(w: Workspace): bool =
  not(w.assistant.conversation.voice) and w.assistant.conversation.turn == C::Thinking
pure def sometimesReplacementIsPending(w: Workspace): bool = w.assistant.replacementId != ""

pure val eval_witness_canMoveOn = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::TypeIntoChat, Person),
  ("interact", I::EditDraft({ text: "Hello" }), Person),
  ("interact", I::SendDraft({ revision: 1 }), Person),
  ("interact", I::Respond({ token: 2, text: "Here is the explanation.", isQuestion: false, answers: List(), audible: true }), Host),
  ("moveOn", 2, Host)
)
pure val eval_witness_canContinueTask = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("leaveToPerson", { ...operation, target: "booking-frame", kind: X::Choose }, Host),
  ("continueTask", Person)
)
pure val eval_witness_canReplaceTask = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("requestReplacement", "other", "Read another account", Person),
  ("keepTask", Person),
  ("requestReplacement", "other", "Read another account", Person),
  ("replaceTask", { owner: "owner", task: "other", goal: "Read another account", origin: "https://credit.example" }, Person)
)
```

Replacement first pauses the old task and asks one question. Keeping it does
not resume it. Confirming the named new task supplies its selected verified
source route, retires the old operation generation and starts observation
without changing any old payment record. A new conversation is available
only after the task is finished or explicitly abandoned; it clears the old
conversation link, never the payment ledger.

### Guidance is visible only on its current surface and target

The assistant owns one target and its visibility; the instruction comes from
its existing checkpoint or response. Publication is authenticated host evidence,
not a planner assertion. It names the current device, browser, task, conversation
and guidance revisions. Dismiss and Show use the shared interaction route and
never execute, pause or complete the task. Native app layout changes retire the
target through `invalidateGuidance` before the changed controls can be shown.
Page, keyboard, surface and task changes make old guidance unavailable immediately.
Publication names the kind of ring, Look, Tap or Done, and the few words of
its label. The UI renders the ring and label only through `guidanceVisible`.
No guidance is published while a website's question holds the person.

```quint
pure def guidanceIsCurrent(w: Workspace): bool =
  w.device.readiness == S::Ready and A::guidanceIsCurrent(w.assistant) and
  w.assistant.guidance.deviceVersion == w.device.contextVersion and
  w.assistant.guidance.browserRevision == w.browser.revision
pure def guidanceVisible(w: Workspace): bool = guidanceIsCurrent(w) and w.assistant.guidance.shown
pure def canPublishGuidance(w: Workspace, guidanceReport: A::GuidanceReport, guidanceKind: A::GuidanceKind, guidanceTitle: str, by: WorkspaceActor): bool =
  by == Host and w.device.readiness == S::Ready and
  guidanceReport.deviceVersion == w.device.contextVersion and guidanceReport.browserRevision == w.browser.revision and
  A::canPublishGuidanceAs(w.assistant, guidanceReport, guidanceKind, guidanceTitle, C::ConversationRuntime) and not(heldByWebsite(w))
pure def publishGuidance(w: Workspace, guidanceReport: A::GuidanceReport, guidanceKind: A::GuidanceKind, guidanceTitle: str, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::publishGuidanceAs(w.assistant, guidanceReport, guidanceKind, guidanceTitle, C::ConversationRuntime)
}
pure def canInvalidateGuidance(w: Workspace, guidanceRevision: int, by: WorkspaceActor): bool =
  by == Host and A::canInvalidateGuidance(w.assistant, guidanceRevision, C::ConversationRuntime)
pure def invalidateGuidance(w: Workspace, guidanceRevision: int, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::invalidateGuidance(w.assistant, guidanceRevision, C::ConversationRuntime)
}
pure def lawStaleGuidanceIsHidden(w: Workspace): bool =
  (w.assistant.guidance.deviceVersion != w.device.contextVersion or
    w.assistant.guidance.browserRevision != w.browser.revision) implies not(guidanceVisible(w))
pure def lawGuidanceControlsKeepExecution(w: Workspace, input: I::Interaction, by: WorkspaceActor): bool =
  I::needsCurrentGuidance(input) and canInteract(w, input, by) implies
    (interact(w, input, by).execution == w.execution and interact(w, input, by).commitment == w.commitment and
      interact(w, input, by).assistant.checkpoint == w.assistant.checkpoint and
      interact(w, input, by).assistant.conversation == w.assistant.conversation)
pure def sometimesGuidanceShown(w: Workspace): bool = guidanceVisible(w)
pure def sometimesGuidanceDismissed(w: Workspace): bool = guidanceIsCurrent(w) and not(w.assistant.guidance.shown)
pure val eval_witness_sometimesGuidanceDismissed = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("visit", S::Browser, Person),
  ("openGrace", Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 0 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("publishGuidance", { target: "control", revision: 0, workVersion: 1, conversationVersion: 2,
    deviceVersion: 7, browserRevision: 1, verified: true }, A::Tap, "Read the account", Host),
  ("interact", I::DismissGuidance({ revision: 1 }), Person))
pure val guidanceRevisionValues = Set(0, 1, 2)
pure val guidanceTitleValues = Set("", "Tap Send")
pure val guidanceReportValues = Set(
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 2, deviceVersion: 7, browserRevision: 2, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 4, deviceVersion: 8, browserRevision: 2, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 2, deviceVersion: 7, browserRevision: 3, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 1, deviceVersion: 6, browserRevision: 2, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 2, deviceVersion: 6, browserRevision: 2, verified: true },
  { target: "control", revision: 0, workVersion: 0, conversationVersion: 2, deviceVersion: 2, browserRevision: 0, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 2, deviceVersion: 5, browserRevision: 2, verified: true },
  { target: "control", revision: 0, workVersion: 1, conversationVersion: 2, deviceVersion: 6, browserRevision: 2, verified: false })

pure val eval_witness_canInvalidateGuidance = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("visit", S::Browser, Person),
  ("openGrace", Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 0 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("publishGuidance", { target: "control", revision: 0, workVersion: 1, conversationVersion: 2,
    deviceVersion: 7, browserRevision: 1, verified: true }, A::Tap, "Read the account", Host),
  ("invalidateGuidance", 1, Host)
)
```

### Home pages and rail overlays invalidate the covered page

Choosing Wi-Fi on the rail moves expanded chat into the lower pane, just as
Home and Settings do. The Wi-Fi popover still toggles on each tap.
An interruption keeps the task, checkpoint, goal and transcript and stops the
current voice turn. Entering or leaving Passwords clears the draft.
Other interruptions preserve it.

```quint
pure def canChooseHomePage(w: Workspace, page: S::HomePage, by: WorkspaceActor): bool =
  by == Person and S::canChooseHomePage(w.device, page)
pure def chooseHomePage(w: Workspace, page: S::HomePage, by: WorkspaceActor): Workspace =
  interrupted(S::chooseHomePage(w.device, page), w.browser, w)
pure def canChooseSettingsPage(w: Workspace, page: S::SettingsPage, by: WorkspaceActor): bool =
  by == Person and S::canChooseSettingsPage(w.device, page)
pure def chooseSettingsPage(w: Workspace, page: S::SettingsPage, by: WorkspaceActor): Workspace =
  interrupted(S::chooseSettingsPage(w.device, page), w.browser, w)
pure def canTogglePopover(w: Workspace, popover: S::RailPopover, by: WorkspaceActor): bool =
  by == Person and S::canTogglePopover(w.device, popover)
pure def togglePopover(w: Workspace, popover: S::RailPopover, by: WorkspaceActor): Workspace =
  makeRoomForRail(popover == S::WifiPopover, interrupted(S::togglePopover(w.device, popover), w.browser, w))
pure def lawRailChoicesRevealTheirControls(w: Workspace): bool =
  val expected = if (w.assistant.presentation == A::Expanded) A::Compact else w.assistant.presentation
  w.device.readiness == S::Ready implies
    visit(w, S::Home, Person).assistant.presentation == expected and
    visit(w, S::DeviceSettings, Person).assistant.presentation == expected and
    togglePopover(w, S::WifiPopover, Person).assistant.presentation == expected
pure def canDismissPopover(w: Workspace, by: WorkspaceActor): bool = by == Person and S::canDismissPopover(w.device)
pure def dismissPopover(w: Workspace, by: WorkspaceActor): Workspace =
  interrupted(S::dismissPopover(w.device), w.browser, w)
pure def stepInterruptionsKeepTask(before: Workspace, via: str, after: Workspace): bool =
  (via == "setAvailability" or via == "visit" or via == "openReleasedEmailLink" or
   via == "returnToApplication" or via == "closeBrowser" or via == "closeGrace" or via == "stop" or
   (via == "changePage" and after.browser.revision != before.browser.revision) or
   via == "chooseHomePage" or via == "chooseSettingsPage" or via == "togglePopover" or via == "dismissPopover")
  implies after.assistant.taskId == before.assistant.taskId and
    after.assistant.goal == before.assistant.goal and after.assistant.checkpoint == before.assistant.checkpoint and
    after.assistant.conversation.messages == before.assistant.conversation.messages and
    after.assistant.conversation.draft ==
      (if (localPasswordCommands(before.device) != localPasswordCommands(after.device)) ""
       else before.assistant.conversation.draft) and
    not(after.assistant.conversation.voice)

pure val eval_witness_canDismissPopover = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("togglePopover", S::WifiPopover, Person),
  ("dismissPopover", Person)
)
```

### Opening or closing Grace keeps the Home page in view

With Grace open at the bottom, each Home page shows the same cards in
narrower columns, so opening, resizing or closing Grace never changes which
Home page is in view.

```quint
pure def lawGraceNeverChangesTheHomePageInView(w: Workspace, input: I::Interaction, by: WorkspaceActor): bool =
  openGrace(w, by).device.homePage == w.device.homePage and closeGrace(w, by).device.homePage == w.device.homePage and
    interact(w, input, by).device.homePage == w.device.homePage
```

### Opening Grace during a call moves the call to the rail and keeps her quiet

Opening Ask Grace while a call is live shrinks the call into the rail's call
tile ([calling](../shared/calling.md)), so Grace's window never covers End.
During the call Grace's voice stays silent and her words show as text, and
her microphone stays off until Margaret taps it, so neither talks over the
call nor hears it.

```quint
type CallBesideGrace = NoCallBeside | CallInTheRailTile
type GraceDuringCall = { call: CallBesideGrace, speaksAloud: bool, listens: bool }
pure def graceOpenedDuring(callLive: bool, micTapped: bool, voiceOn: bool): GraceDuringCall =
  if (callLive) { call: CallInTheRailTile, speaksAloud: false, listens: micTapped }
  else { call: NoCallBeside, speaksAloud: voiceOn, listens: micTapped }
pure def lawGraceNeverTalksOverACall(callLive: bool, micTapped: bool, voiceOn: bool): bool =
  val g = graceOpenedDuring(callLive, micTapped, voiceOn)
  callLive implies (g.call == CallInTheRailTile and not(g.speaksAloud) and (g.listens iff micTapped))
```

### An enabled wake phrase listens without resuming a website task

The actual preference, device permission and current conversation fence the
native detector. Detection never uses planner-supplied authority. A human wake
phrase is explicit voice intent even while the device sleeps. It pauses the
old task and invalidates payment approval before opening a fresh exchange.
Existing open chat keeps its size; Home opens expanded and other apps compact.
The wake chime obeys actual volume/mute. Pre-trigger audio stays local to the
native detector. Capture after detection requires microphone permission, an
online connection and an available reasoning route. From Browser, Grace opens with a written
notice and leaves the microphone available to the website. When voice is
unavailable, Grace opens with a written notice and keeps Type available.
Detection availability is distinct from reasoning availability. If the
microphone or speech service fails after detection, the current listening
exchange ends with an explanation and the window remains available for typing.
While a wake exchange or its silence notice is active, website execution is
idle or paused. Starting or resuming website work
cancels that wake exchange before its timer can hide Grace.

When the silence notice restores a closed Grace window, it also quiets any
retained payment. A proof witness showed that a live retained record could
otherwise remain active after the window paused an unfinished task.

```quint
pure def priorWindow(a: A::Assistant): W::PriorWindow =
  if (a.presentation == A::Closed) W::WasClosed else if (a.presentation == A::Compact) W::WasCompact else W::WasExpanded
pure def wakeWindow(a: A::Assistant, presentation: A::Presentation): A::Assistant =
  { ...a, keyboard: A::NoKeyboard, presentation: presentation }
pure def wakeSpeechAvailable(w: Workspace): bool =
  w.device.reasoningAvailable and w.device.connectivity == S::Online and w.device.surface != S::Browser
pure def wakeAvailabilityNotice(c: C::Conversation): C::Conversation =
  C::appended(C::GraceMessage, "I can’t listen here right now. You can still type.", c)
pure def listeningAfterWake(w: Workspace): A::Assistant =
  val paused = quietAssistant(w.assistant)
  val presentation = if (A::isVisible(paused)) paused.presentation else if (w.device.surface == S::Home) A::Expanded else A::Compact
  val opened = wakeWindow(paused, presentation)
  if (wakeSpeechAvailable(w)) A::talk(opened, C::ConversationUser)
  else { ...opened, conversation: wakeAvailabilityNotice(opened.conversation) }
pure def canDetectWake(w: Workspace, detection: W::WakeDetection, by: WorkspaceActor): bool =
  not(privateSurfaceActive(w)) and
  by == Host and W::canDetect(w.wake, detection, W::WakeHost) and
  w.preferences.session.wakeEnabled and w.device.microphoneAllowed and
  (w.device.readiness == S::Ready or w.device.readiness == S::Sleeping) and
  detection.prior == priorWindow(w.assistant) and
  detection.conversationVersion == listeningAfterWake(w).conversation.generation
pure def detectWake(w: Workspace, detection: W::WakeDetection, by: WorkspaceActor): WorkspaceResult = {
  state: { ...w, device: if (w.device.readiness == S::Sleeping) S::wake(w.device) else w.device,
    browser: if (w.browser.editingAddress or w.assistant.keyboard != A::NoKeyboard)
      B::pageChanged(B::dismissAddress(w.browser)) else w.browser,
    assistant: listeningAfterWake(w), execution: quietExecution(w.execution), commitment: quietCommitment(w.commitment),
    wake: if (wakeSpeechAvailable(w)) W::detect(w.wake, detection, W::WakeHost).state
      else W::cancel(w.wake, W::WakeHost) },
  out: List(WakeFeedback({ signal: if (wakeSpeechAvailable(w)) W::WakeChime else W::ExplainUnavailable }))
}
pure def canWakeNoSpeech(w: Workspace, timer: W::WakeTimer, by: WorkspaceActor): bool =
  by == Host and W::canNoSpeech(w.wake, timer, W::WakeHost) and A::isVisible(w.assistant) and
  C::canWakeSilence(w.assistant.conversation, timer.conversationVersion, C::ConversationRuntime)
pure def wakeNoSpeech(w: Workspace, timer: W::WakeTimer, by: WorkspaceActor): WorkspaceResult = {
  state: { ...w, wake: W::noSpeech(w.wake, timer, W::WakeHost).state,
    assistant: { ...w.assistant, conversation: C::wakeSilence(w.assistant.conversation, timer.conversationVersion, C::ConversationRuntime) } },
  out: List(WakeFeedback({ signal: W::ExplainSilence }))
}
pure def canWakeReturn(w: Workspace, timer: W::WakeTimer, by: WorkspaceActor): bool =
  by == Host and W::canReturnAfterSilence(w.wake, timer, W::WakeHost) and
  timer.conversationVersion == w.assistant.conversation.generation and A::isVisible(w.assistant)
pure def wakeReturn(w: Workspace, timer: W::WakeTimer, by: WorkspaceActor): Workspace = {
  ...w, wake: W::returnAfterSilence(w.wake, timer, W::WakeHost).state,
  device: if (w.wake.prior == W::WasClosed) withoutPageReading(w.device) else w.device,
  assistant: if (w.wake.prior == W::WasClosed) A::close(w.assistant, C::ConversationUser)
    else A::resize(w.assistant, w.wake.prior == W::WasExpanded, C::ConversationUser),
  commitment: if (w.wake.prior == W::WasClosed) quietCommitment(w.commitment) else w.commitment,
  taskReading: if (w.wake.prior == W::WasClosed) "" else w.taskReading
}
pure def canCancelWake(w: Workspace, by: WorkspaceActor): bool =
  (by == Person or by == Host) and w.wake.phase != W::Dormant
pure def cancelWake(w: Workspace, by: WorkspaceActor): Workspace =
  interrupted(w.device, w.browser, w)
pure def stepWakeNeverDispatchesWebsite(before: Workspace, via: str, after: Workspace, out: List[WorkspaceEffect]): bool =
  via == "detectWake" implies
    out.length() == 1 and out.every(effect => match effect {
      | WakeFeedback(feedback) => feedback.signal == (if (wakeSpeechAvailable(before)) W::WakeChime else W::ExplainUnavailable)
      | _ => false
    }) and
    after.commitment.result == before.commitment.result and not(after.commitment.fresh)
pure def sometimesWakeListens(w: Workspace): bool =
  w.wake.phase == W::AwaitingSpeech and w.assistant.conversation.turn == C::Listening
pure def sometimesWakeExplainsSilence(w: Workspace): bool =
  w.wake.phase == W::SilenceNotice and not(w.assistant.conversation.voice)

pure val eval_witness_canWakeReturn = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("detectWake", { ...W::exampleDetection, generation: 2 }, Host),
  ("wakeNoSpeech", { generation: 3, conversationVersion: 1, startedAt: 0, now: 8000 }, Host),
  ("wakeReturn", { generation: 3, conversationVersion: 2, startedAt: 8000, now: 16000 }, Host)
)

pure val eval_witness_sometimesWakeExplainsSilence = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("detectWake", { ...W::exampleDetection, generation: 2 }, Host),
  ("wakeNoSpeech", { generation: 3, conversationVersion: 1, startedAt: 0, now: 8000 }, Host)
)

pure val eval_witness_canCancelWake = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("detectWake", { ...W::exampleDetection, generation: 2 }, Host),
  ("cancelWake", Person)
)
```

### Preference changes invalidate wake timers and use the same durable settings

The workspace contains the actual settings aggregate, including the wake
choice. Changing settings cancels a pending silence-return timer so it cannot
close a newly opened Settings explanation. Disabling wake immediately stops
its detector; it does not grant or remove OS microphone permission. Save and
acknowledgment use the existing versioned preference storage contract. Preview,
Undo and settings read back late recheck browser geometry when text size changes, while sound-only
changes preserve current targets. The brightness and volume buttons apply their
steps to the session when the workspace handles each press. Both Sample voice and Test sound use the
same guarded sample action. Its audio effect carries the preference revision;
the actuator checks it and the current device mute setting before playback.

```quint
pure def canChangePreferences(w: Workspace, settings: R::DisplayPreferences, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and R::canPreview(w.preferences, settings, R::PreferenceUser)
pure def withPreferences(preferences: R::Preferences, w: Workspace): Workspace =
  val updated = afterInteraction(w.assistant, preferences.session.textSize != w.preferences.session.textSize, false, w)
  { ...updated, preferences: preferences }
pure def changePreferences(w: Workspace, settings: R::DisplayPreferences, by: WorkspaceActor): Workspace =
  withPreferences(R::preview(w.preferences, settings, R::PreferenceUser), w)
pure def canAdjustPreferenceLevel(w: Workspace, levelStep: R::LevelStep, by: WorkspaceActor): bool =
  canChangePreferences(w, R::adjustedLevel(w.preferences.session, levelStep), by)
pure def adjustPreferenceLevel(w: Workspace, levelStep: R::LevelStep, by: WorkspaceActor): Workspace =
  changePreferences(w, R::adjustedLevel(w.preferences.session, levelStep), by)
pure val levelStepValues = R::levelStepValues
pure def canUndoPreferences(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and R::canUndo(w.preferences, R::PreferenceUser)
pure def undoPreferences(w: Workspace, by: WorkspaceActor): Workspace =
  withPreferences(R::undo(w.preferences, R::PreferenceUser), w)
pure def canSamplePreferences(w: Workspace, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and R::canSample(w.preferences, R::PreferenceUser)
pure def samplePreferences(w: Workspace, by: WorkspaceActor): WorkspaceResult =
  val sample = R::sample(w.preferences, R::PreferenceUser)
  { state: { ...w, preferences: sample.state, wake: W::cancel(w.wake, W::WakeUser) },
    out: sample.out.listMap(effect => PreferenceFeedback({ revision: w.preferences.revision, effect: effect })) }
pure def lawSampleDoesNotStartCapture(w: Workspace, by: WorkspaceActor): bool =
  samplePreferences(w, by).state.assistant == w.assistant
pure def canSavePreferences(w: Workspace, by: WorkspaceActor): bool =
  by == Host and R::canSave(w.preferences, R::PreferenceUser)
pure def savePreferences(w: Workspace, by: WorkspaceActor): Workspace =
  { ...w, preferences: R::save(w.preferences, R::PreferenceUser) }
pure def canPreferencesSaved(w: Workspace, saveToken: int, by: WorkspaceActor): bool =
  by == Store and R::canSaved(w.preferences, saveToken, R::PreferenceStore)
pure def preferencesSaved(w: Workspace, saveToken: int, succeeded: bool, by: WorkspaceActor): Workspace =
  { ...w, preferences: if (succeeded) R::saved(w.preferences, saveToken, R::PreferenceStore)
    else R::saveFailed(w.preferences, saveToken, R::PreferenceStore) }
pure def canPreferencesRead(w: Workspace, settings: R::DisplayPreferences, by: WorkspaceActor): bool =
  by == Store and w.device.readiness == S::Ready and R::canReadStored(w.preferences, settings, R::PreferenceStore)
pure def preferencesRead(w: Workspace, settings: R::DisplayPreferences, by: WorkspaceActor): Workspace =
  withPreferences(R::readStored(w.preferences, settings, R::PreferenceStore), w)

pure val eval_witness_canPreferencesSaved = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("changePreferences", { ...R::defaults, muted: true }, Person),
  ("savePreferences", Host),
  ("preferencesSaved", 2, true, Store)
)
```

## Story: Resume against the current website

> As a person returning to a task, I choose Resume and Grace checks the page
> as it is now before preparing or dispatching another ordinary step.

### Starting and changing pages use the browser's real navigation state

Starting a task opens its supplied destination and waits for real loading
and observation. When she asks Grace for help on a company's website that is
not open, such as paying her Chase bill, Grace first asks whether to open it,
naming the [address she may offer](./execution.md#the-website-grace-offers-to-open-comes-from-the-bill-else-her-saved-login-else-grace-asks-her-for-it)
("Shall I open chase.com?"), and asks the same when the internet is already
open on another website, also while a task is under way there. Her yes starts the task with that HTTPS address,
which shows the internet and opens it, while a page already open at that
address stays open. An address Grace's reply asks to go to, outside a task, is
offered the same way. Manual tab changes, navigation and page interactions pause
the task; tapping into or out of a password or code box does not, while Grace only waits
([below](#her-own-tap-that-opens-the-next-page-of-the-tasks-website-keeps-the-task-going)).
One typed dispatcher covers address editing, empty Go, back/forward,
reload, tabs, layout capacity, scroll, zoom, page panels and recent shortcuts.
The resulting browser is stored here. Recent-list edits leave website work
alone; changes to the actual page or keyboard geometry interrupt it. Current
host reports cover form/account changes and measured layout; stale reports
cannot rewrite a newer page. A host's load report carries the address the
page ended at and whether its connection was secure, so a followed redirect
and the padlock reach the browser as it
[finishes a page load](./browser.md): a page that a website sent on while it
loaded, such as from its bare name to `www`, is named by where it really is.
A report that names no address is refused. When the person answers Stay to a
leave-page warning that her own navigation raised, the host reports that
load as stayed, and the tab returns to the page she stayed on. A background
load can complete without disturbing the selected page. A selected-page
change invalidates prior observations.
An address keyboard hides the visible Grace window using its existing website
keyboard presentation. Dismissal, navigation, Talk, Type and Show chat synchronize
that presentation with the actual address focus without opening hidden Grace.

```quint
pure def canBegin(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  by == Person and mayAssist(w) and taskRequest.origin != "" and
  A::canBeginTask(w.assistant, taskRequest.task, taskRequest.goal, C::ConversationUser) and
  X::canStart(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, X::User)
pure def begin(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): Workspace = {
  ...w, browser: B::navigate(w.browser, taskRequest.origin),
  plan: emptyPlan, assistant: A::beginTask(w.assistant, taskRequest.task, taskRequest.goal, C::ConversationUser),
  execution: X::start(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, X::User),
  commitment: quietCommitment(w.commitment), commitmentTask: "", wake: W::cancel(w.wake, W::WakeUser)
}
pure def canChangePage(w: Workspace, browserInput: BC::BrowserInput, by: WorkspaceActor): bool =
  (by == Person or by == Host) and w.device.readiness == S::Ready and w.device.surface == S::Browser and
  BC::canControl(w.browser, browserInput, if (by == Person) BC::BrowserControlUser else BC::BrowserControlHost)
pure def changePage(w: Workspace, browserInput: BC::BrowserInput, by: WorkspaceActor): Workspace =
  val browser = BC::control(w.browser, browserInput, if (by == Person) BC::BrowserControlUser else BC::BrowserControlHost)
  val updated = if (browser.revision == w.browser.revision) { ...w, browser: browser, wake: W::cancel(w.wake, W::WakeHost) }
    else if (reportsFieldFocus(browserInput) and followsHerOnThePage(w)) aroundHerPrivateBox(browser, w)
    else interrupted(w.device, browser, w)
  val assistant = if (browser.editingAddress and A::canFocusWebsite(updated.assistant, C::ConversationUser))
      A::focusWebsite(updated.assistant, C::ConversationUser)
    else if (w.browser.editingAddress and not(browser.editingAddress) and updated.assistant.keyboard == A::WebsiteKeyboard)
      A::dismissKeyboard(updated.assistant, C::ConversationUser)
    else updated.assistant
  { ...updated, assistant: assistant }
pure def canReceiveLoad(w: Workspace, loadReport: LoadReport, by: WorkspaceActor): bool =
  by == Host and B::canFinishPageLoad(w.browser, loadReport.id, loadReport.version, loadReport.result, loadReport.endedAt)
pure def receiveLoad(w: Workspace, loadReport: LoadReport, by: WorkspaceActor): Workspace =
  val browser = B::finishPageLoad(w.browser, loadReport.id, loadReport.version, loadReport.result,
    loadReport.secure, loadReport.endedAt)
  val received = if (loadReport.id == w.browser.selected and
      ((loadReport.result != B::Loaded and A::unfinished(w.assistant)) or
       w.execution.phase == X::Observed or w.execution.phase == X::Queued or w.execution.phase == X::InFlight))
    interrupted(w.device, browser, w)
  else { ...w, browser: browser }
  { ...received, plan: followedLink(w, loadReport) }
pure def lawATabIsWhereItsLoadEnded(w: Workspace, loadReport: LoadReport, by: WorkspaceActor): bool =
  B::alwaysTabsAreWellFormed(w.browser) and canReceiveLoad(w, loadReport, by) implies
    B::tabUrl(B::tabById(receiveLoad(w, loadReport, by).browser, loadReport.id)) == loadReport.endedAt
pure def canStayOnPage(w: Workspace, stayed: StayedLoad, by: WorkspaceActor): bool =
  by == Host and B::canStayOnPage(w.browser, stayed.id, stayed.version)
pure def stayOnPage(w: Workspace, stayed: StayedLoad, by: WorkspaceActor): Workspace =
  val browser = B::stayOnPage(w.browser, stayed.id, stayed.version)
  if (stayed.id == w.browser.selected) interrupted(w.device, browser, w) else { ...w, browser: browser }

pure val eval_witness_canStayOnPage = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Browser, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example" }), Person),
  ("receiveLoad", { id: 1, version: 1, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("stayOnPage", { id: 1, version: 3 }, Host)
)
```

### Starting a task on the already-loaded page keeps that page open

When the person asks Grace to help with a website already loaded in the selected
tab, Grace starts the task for that verified origin without reloading or leaving
the open page. Existing work must finish or be discarded first, and observation
proceeds on the current loaded page.

She may turn to another kind of task there while a review of the first is still
open. The unsent review is set aside and nothing is sent. Only a tap on the
website's button whose result is not known keeps her on its task until that
result is settled. A review is open while it belongs to the task in hand, or
while nobody knows whether it was sent. One left by an earlier task, either
unsent or settled, never holds back the task in hand.

While a review of the task in hand is open, Grace opens no other website for
her. When she asks for one, Grace says that it was not opened and why, and the
page stays as it is.

```quint
pure def canBeginOnCurrentPage(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  by == Person and mayAssist(w) and taskRequest.origin != "" and
  B::activeTab(w.browser).load == B::Loaded and B::tabUrl(B::activeTab(w.browser)) != "" and
  A::canBeginTask(w.assistant, taskRequest.task, taskRequest.goal, C::ConversationUser) and
  X::canStart(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, X::User)
pure def beginOnCurrentPage(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): Workspace = {
  ...w, plan: emptyPlan,
  assistant: A::beginTask(w.assistant, taskRequest.task, taskRequest.goal, C::ConversationUser),
  execution: X::start(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, X::User),
  commitment: quietCommitment(w.commitment), commitmentTask: "", wake: W::cancel(w.wake, W::WakeUser)
}
pure def mayLeaveForAnotherTask(w: Workspace): bool =
  not(w.commitment.dispatched and w.commitment.result == CM::Unknown)
pure def reviewIsOpen(w: Workspace): bool =
  w.commitment.stage != CM::Empty and
  (w.commitmentTask == w.assistant.taskId or w.commitment.result == CM::Unknown)
pure def lawAnUnsettledTapKeepsHerOnItsTask(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): bool =
  canObserveCommitmentTap(w, commitmentTokens, by) implies
    not(mayLeaveForAnotherTask(observeCommitmentTap(w, commitmentTokens, by)))
pure def lawBeginOnCurrentPageKeepsLoadedTab(w: Workspace, taskRequest: TaskRequest, by: WorkspaceActor): bool =
  canBeginOnCurrentPage(w, taskRequest, by) implies
    beginOnCurrentPage(w, taskRequest, by).browser == w.browser
pure val eval_witness_canBeginOnCurrentPage = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("beginOnCurrentPage", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person)
)
```

### Correlated website progress is observed without asking the person to resume

The host identifies a document change caused by the currently dispatched
ordinary operation or payment. It records that navigation in the actual
browser and invalidates the old target. Fresh observation follows within the
active task. A payment result page continues its existing outcome wait; it
never becomes another submit. A page the person opens with her own tap on the
task's own website is followed ("Her own tap that opens the next page of the
task's website keeps the task going"). Any other unexpected change pauses
instead. When the page in view starts again at the address it already shows, the host names the
load version it was running, and a report naming any other is refused. A
payment progress callback must belong to the attached task and an active
execution. A proof witness showed that an unrelated retained payment could
otherwise create ordinary website work inside an active guided plan.
No progress is received while a website's question holds the person.

```quint
pure def canReceiveProgress(w: Workspace, progress: ProgressReport, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and progress.owner == w.execution.owner and progress.task == w.assistant.taskId and
  progress.deviceVersion == w.device.contextVersion and progress.browserRevision == w.browser.revision and
  progress.taskVersion == w.assistant.workVersion and
  ((progress.kind == OrdinaryProgress and w.execution.phase == X::InFlight and
    progress.generation == w.execution.generation and progress.observation == w.execution.observation) or
   (progress.kind == CommitmentProgress and w.assistant.activity == A::WebsiteWait and
    w.commitmentTask != "" and w.commitmentTask == progress.task and X::canInvalidate(w.execution, X::BrowserBridge) and
    w.commitment.stage == CM::Checking and w.commitment.dispatched and
    progress.commitmentRevision == w.commitment.revision and progress.attempt == w.commitment.attempt)) and not(heldByWebsite(w))
pure def receiveProgress(w: Workspace, progress: ProgressReport, by: WorkspaceActor): Workspace = {
  ...w, browser: if (progress.destination == "") B::pageChanged(w.browser) else B::pageMoved(w.browser, progress.destination),
  execution: X::invalidate(w.execution, X::BrowserBridge),
  commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment,
  assistant: if (progress.kind == OrdinaryProgress)
    A::receiveStep(w.assistant, w.assistant.taskId, progress.taskVersion, w.assistant.operation,
      "Inspect the updated page", false, C::ConversationRuntime) else w.assistant
}
pure def canUnexpectedPage(w: Workspace, unexpected: UnexpectedNavigation, by: WorkspaceActor): bool =
  by == Host and w.device.readiness == S::Ready and w.device.surface == S::Browser and
  unexpected.id == w.browser.selected and unexpected.revision == w.browser.revision and
  B::canPageMoved(w.browser, unexpected.destination) and
  (unexpected.destination != "" or unexpected.loadVersion == B::activeTab(w.browser).loadVersion)
pure def unexpectedPage(w: Workspace, unexpected: UnexpectedNavigation, by: WorkspaceActor): Workspace =
  interrupted(w.device, B::pageMoved(w.browser, unexpected.destination), w)
pure def lawLateNavigationCannotReplaceCurrentTab(w: Workspace, unexpected: UnexpectedNavigation, by: WorkspaceActor): bool =
  (unexpected.id != w.browser.selected or unexpected.revision != w.browser.revision)
  implies not(canUnexpectedPage(w, unexpected, by))
pure def hasRecoveredSaveReference(save: GuidedCheckpointSave): bool = match save {
  | GuidedSaveUntouched => false
  | GuidedSaveReconcile(ref) => ref.occurrence != "" and ref.detailsDigest != ""
}
pure def resumeAvailable(w: Workspace, by: WorkspaceActor): bool =
  by == Person and A::canResume(w.assistant, C::ConversationUser) and
  (if (hasNext(w.plan)) w.device.readiness == S::Ready and w.assistant.replacementId == "" and
    (w.plan.saveRecovery == GuidedSaveUntouched or hasRecoveredSaveReference(w.plan.saveRecovery))
   else mayAssist(w) and X::canResume(w.execution, X::User))
pure def canResume(w: Workspace, by: WorkspaceActor): bool =
  resumeAvailable(w, by) and not(needsRecoveredPublicTab(w.plan))
pure def resume(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::resume(w.assistant, C::ConversationUser),
  execution: if (hasNext(w.plan)) w.execution else X::resume(w.execution, X::User),
  commitment: if (not(hasNext(w.plan)) and CM::canResume(w.commitment, T::Person)) CM::resume(w.commitment, T::Person) else w.commitment,
  wake: W::cancel(w.wake, W::WakeUser)
}

pure val eval_witness_canReceiveProgress = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("prepare", operation, Host),
  ("dispatch", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, generation: 1, observation: 1 }, Actuator),
  ("receiveProgress", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, owner: "owner", task: "task", generation: 1,
    observation: 1, commitmentRevision: 0, attempt: 0, kind: OrdinaryProgress, destination: "" }, Host)
)
```

### Her own tap that opens the next page of the task's website keeps the task going

While a task goes on, Margaret signs in, taps a link or taps a button on its
website herself, and the website opens another page of its own. That is the
next page of the same task, so nothing pauses and nothing asks her to
continue. The browser records the page, the old target and the old
observation end, and Grace looks at the new page before she says anything
about it. Any step she had prepared for the page before is not carried over.
The host sees that the page changed, not whose finger did it, so following a
page is never consent and never a step of the task: it sends nothing,
approves nothing and records no result.

Moving into or out of a password or code box does not pause her task either.
The old observation ends, whatever Grace was saying stops, a request that
waits for her stays waiting, and Grace looks at the page again only after she
leaves the box. Signing in with the keyboard's Enter key, while the box still
has focus, is followed like a tap: the page that opens has no box focused.

It holds only for the page in view, on the task's own website, while Grace
waits: with no step of hers queued or running, no guided plan, no website
question open and no payment, booking or order of this task under review. An
attempt an earlier task left unsettled does not pause this one: it still holds
back a final button and a new review on its website. A page of
another website pauses the task as before, and so does any page change while
one of those is open. A paused task stays paused until she resumes it. The
trusted host decides whether the new address belongs to the task's website.

```quint
type HerPageMove = { unexpected: UnexpectedNavigation, sameWebsite: bool }
pure def graceIsWaiting(w: Workspace): bool =
  (w.assistant.activity == A::ReadyForStep or w.assistant.activity == A::Rechecking or w.assistant.activity == A::UserWait) and
  X::canInvalidate(w.execution, X::BrowserBridge) and w.execution.phase != X::Queued and w.execution.phase != X::InFlight
pure def thisTaskHasAReview(w: Workspace): bool =
  w.commitment.stage != CM::Empty and w.commitmentTask == w.assistant.taskId
pure def followsHerOnThePage(w: Workspace): bool =
  graceIsWaiting(w) and not(hasNext(w.plan)) and not(thisTaskHasAReview(w)) and not(heldByWebsite(w))
pure def reportsFieldFocus(browserInput: BC::BrowserInput): bool = match browserInput {
  | FocusField(data) => true
  | _ => false
}
pure def aroundHerPrivateBox(browser: B::Browser, w: Workspace): Workspace = {
  ...w, browser: browser,
  assistant: A::supersede(true, A::quiet(w.assistant, C::ConversationRuntime)),
  execution: X::invalidate(w.execution, X::BrowserBridge),
  commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeHost)
}
pure def lawAPasswordBoxKeepsHerWaitingTask(w: Workspace, browserInput: BC::BrowserInput, by: WorkspaceActor): bool =
  val after = changePage(w, browserInput, by)
  (canChangePage(w, browserInput, by) and reportsFieldFocus(browserInput) and followsHerOnThePage(w)) implies
    (after.assistant.activity == (if (w.assistant.activity == A::UserWait) A::UserWait else A::Rechecking) and
      after.assistant.taskId == w.assistant.taskId and after.execution.phase == X::NeedObservation)
pure def canFollowHerPage(w: Workspace, herMove: HerPageMove, by: WorkspaceActor): bool =
  canUnexpectedPage(w, herMove.unexpected, by) and herMove.sameWebsite and
  mayAssist({ ...w, browser: B::pageMoved(w.browser, herMove.unexpected.destination) }) and followsHerOnThePage(w)
pure def followHerPage(w: Workspace, herMove: HerPageMove, by: WorkspaceActor): Workspace = {
  ...w, browser: B::pageMoved(w.browser, herMove.unexpected.destination),
  assistant: A::supersede(false, w.assistant),
  execution: X::invalidate(w.execution, X::BrowserBridge),
  commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment
}
pure def lawAnotherWebsiteIsNotFollowed(w: Workspace, herMove: HerPageMove, by: WorkspaceActor): bool =
  not(herMove.sameWebsite) implies not(canFollowHerPage(w, herMove, by))
pure def lawNoPageIsFollowedWhileSomethingIsOpen(w: Workspace, herMove: HerPageMove, by: WorkspaceActor): bool =
  (thisTaskHasAReview(w) or heldByWebsite(w) or w.assistant.activity == A::Paused or w.assistant.activity == A::DoingWork or
    w.execution.phase == X::Queued or w.execution.phase == X::InFlight)
  implies not(canFollowHerPage(w, herMove, by))
pure def stepFollowingHerPageSendsNothing(before: Workspace, via: str, after: Workspace, out: List[WorkspaceEffect]): bool =
  via == "followHerPage" implies
    (out.length() == 0 and after.assistant.activity == A::Rechecking and after.assistant.taskId == before.assistant.taskId and
      after.assistant.conversation == before.assistant.conversation and after.execution.phase == X::NeedObservation and
      after.commitment.attempt == before.commitment.attempt and after.commitment.result == before.commitment.result and
      after.commitment.dispatched == before.commitment.dispatched and not(after.commitment.confirmed))
pure val herSamePage: HerPageMove = {
  unexpected: { id: 1, revision: 3, loadVersion: 2, destination: "https://utility.example/updated" }, sameWebsite: true
}
pure val herMoveValues = Set(
  herSamePage, { ...herSamePage, unexpected: { ...herSamePage.unexpected, destination: "" } },
  { ...herSamePage, unexpected: { ...herSamePage.unexpected, revision: 2 } },
  { unexpected: { ...herSamePage.unexpected, destination: "https://credit.example" }, sameWebsite: false })
pure val weight_followHerPage = 16
pure val eval_witness_canFollowHerPage = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("followHerPage", herSamePage, Host)
)
```

### A page that moves by itself where the person is not looking only records where it went

A page in a tab that is not selected, or the selected one while the browser
is not the ready surface, keeps running and can move by itself. The host
reports it as for the page in view, and the browser records it on that tab.
Nothing is interrupted. Grace's website work needs the selected page in
view on the ready browser, so a task continues past a tab in the
background, whose move leaves the selected page and the revision as they
were; the selected page's own move, while hidden, changes the revision as
any page moving by itself does. The host names the load version of the
load the page was running when it moved, and a report is refused once that
tab has started another load; what happens in other tabs, or to the
browser's revision, never makes it late.

```quint
pure def canUnwatchedPage(w: Workspace, unexpected: UnexpectedNavigation, by: WorkspaceActor): bool =
  by == Host and unexpected.loadVersion == B::tabById(w.browser, unexpected.id).loadVersion and
  not(w.device.readiness == S::Ready and w.device.surface == S::Browser and unexpected.id == w.browser.selected) and
  B::canTabMoved(w.browser, unexpected.id, unexpected.destination)
pure def unwatchedPage(w: Workspace, unexpected: UnexpectedNavigation, by: WorkspaceActor): Workspace = {
  ...w, browser: B::tabMoved(w.browser, unexpected.id, unexpected.destination)
}
```

### Reconciliation binds the current page and device versions to the one task

A late observation is rejected even if its task name still matches. It must
match the current device context, current selected document revision, current
task generation and current controller generation. The trusted host checks
the actual origin, account and redaction before it supplies this evidence.
Ordinary observation, preparation and dispatch are blocked while a website's
question holds the person. A current wrong-origin report can still stop the
task and leave it waiting for the person.

While Grace is thinking, or a question of hers is open, no page is read for a
step. Reading the page for the result of a tap the person already made, while
that result is still unknown or pending, is different: it starts no step and
changes nothing Grace is saying, so it does not wait for her. A payment the page
proves is then recorded even if Grace is answering or has asked something else.

```quint
pure def awaitsTheResult(w: Workspace): bool =
  w.assistant.activity == A::WebsiteWait and w.commitment.stage == CM::Checking and w.commitment.dispatched and
  (w.commitment.result == CM::Unknown or w.commitment.result == CM::Pending)
pure def graceIsBetweenTurns(w: Workspace): bool =
  w.assistant.conversation.turn != C::Thinking and not(w.assistant.conversation.question)
pure def observationFits(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and
  currentObservation.deviceVersion == w.device.contextVersion and
  B::observationMatches(w.browser, w.browser.selected, currentObservation.browserRevision) and
  currentObservation.taskVersion == w.assistant.workVersion and currentObservation.checkpoint != "" and
  (w.assistant.activity == A::ReadyForStep or w.assistant.activity == A::Rechecking or awaitsTheResult(w))
pure def observationArrives(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): bool =
  observationFits(w, currentObservation, by) and graceIsBetweenTurns(w)
pure def canObserve(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): bool =
  observationFits(w, currentObservation, by) and (graceIsBetweenTurns(w) or awaitsTheResult(w)) and
  X::canObserve(w.execution, currentObservation.website, X::BrowserBridge) and not(heldByWebsite(w))
pure def observe(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): Workspace =
  val observedWorkspace = {
    ...w, execution: X::observe(w.execution, currentObservation.website, X::BrowserBridge),
    assistant: if (w.assistant.activity == A::Rechecking)
      A::reconcile(w.assistant, w.assistant.taskId, currentObservation.taskVersion, currentObservation.checkpoint, true, C::ConversationRuntime)
      else w.assistant,
    observedDevice: currentObservation.deviceVersion, observedBrowser: currentObservation.browserRevision
  }
  afterCommitmentEvidence(w.commitment, observedWorkspace)
pure def lawOnlyAResultIsReadDuringGracesTurn(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): bool =
  (canObserve(w, currentObservation, by) and not(graceIsBetweenTurns(w))) implies
    (awaitsTheResult(w) and observe(w, currentObservation, by).assistant == w.assistant)
pure def canPrepare(w: Workspace, operationRequest: OperationRequest, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and observationIsCurrent(w) and w.assistant.conversation.turn != C::Thinking and not(w.assistant.conversation.question) and
  operationRequest.deviceVersion == w.device.contextVersion and operationRequest.browserRevision == w.browser.revision and
  operationRequest.generation == w.execution.generation and operationRequest.taskVersion == w.assistant.workVersion and
  A::canStartStep(w.assistant, w.assistant.taskId, operationRequest.taskVersion, operationRequest.target, C::ConversationRuntime) and
  X::canPrepare(w.execution, operationRequest.target, operationRequest.valueRef, operationRequest.kind, operationRequest.observation, X::BrowserBridge) and not(heldByWebsite(w))
pure def prepare(w: Workspace, operationRequest: OperationRequest, by: WorkspaceActor): Workspace = {
  ...w, assistant: A::startStep(w.assistant, w.assistant.taskId, operationRequest.taskVersion, operationRequest.target, C::ConversationRuntime),
  execution: X::prepare(w.execution, operationRequest.target, operationRequest.valueRef, operationRequest.kind, operationRequest.observation, X::BrowserBridge),
  commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment
}
```

### A page on another origin, or a step that is the person's, blocks the task where she can see it

A current observation for the same owner and task can report a page on a
different origin. In that case Grace blocks the task, records the reason
and shows the checkpoint from the observation.

When the next step is out of Grace’s reach or belongs to the person, Grace
keeps the existing checkpoint visible and records which step the person must
take. This handoff invalidates an approved payment review, including when
the step is the payment’s own Pay button. In either case Grace waits for the
person to choose Continue and for a fresh observation on the task’s own
origin. Both paths preserve the conversation.

```quint
pure def canRefuseOrigin(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): bool =
  observationArrives(w, currentObservation, by) and X::canRefuseOrigin(w.execution, currentObservation.website, X::BrowserBridge)
pure def waitForPerson(a: A::Assistant, checkpoint: str): A::Assistant =
  { ...a, activity: A::UserWait, checkpoint: checkpoint, operation: "", workVersion: a.workVersion + 1 }
pure def refuseOrigin(w: Workspace, currentObservation: CurrentObservation, by: WorkspaceActor): Workspace = {
  ...w, execution: X::refuseOrigin(w.execution, currentObservation.website, X::BrowserBridge),
  assistant: waitForPerson(w.assistant, currentObservation.checkpoint),
  observedDevice: currentObservation.deviceVersion, observedBrowser: currentObservation.browserRevision
}
pure def canLeaveToPerson(w: Workspace, operationRequest: OperationRequest, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and observationIsCurrent(w) and w.assistant.conversation.turn != C::Thinking and not(w.assistant.conversation.question) and
  operationRequest.deviceVersion == w.device.contextVersion and operationRequest.browserRevision == w.browser.revision and
  operationRequest.generation == w.execution.generation and operationRequest.observation == w.execution.observation and
  operationRequest.taskVersion == w.assistant.workVersion and w.assistant.activity == A::ReadyForStep and
  X::canLeaveToPerson(w.execution, operationRequest.target, X::BrowserBridge)
pure def leaveToPerson(w: Workspace, operationRequest: OperationRequest, by: WorkspaceActor): Workspace = {
  ...w, execution: X::leaveToPerson(w.execution, operationRequest.target, X::BrowserBridge),
  assistant: waitForPerson(w.assistant, w.assistant.checkpoint),
  commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment
}
pure def sometimesOtherOriginBlocksTask(w: Workspace): bool =
  w.assistant.activity == A::UserWait and X::sometimesOtherOriginRefused(w.execution)
pure val eval_witness_sometimesOtherOriginBlocksTask = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "other", goal: "Read another account", origin: "https://credit.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://www.utility.example/home" }, Host),
  ("refuseOrigin", { ...observed, website: { ...X::goodObservation, task: "other", origin: "https://www.utility.example" },
    checkpoint: "The website changed" }, Host)
)
pure def sometimesStepLeftToPerson(w: Workspace): bool =
  w.assistant.activity == A::UserWait and X::sometimesOutOfReachStepIsThePersons(w.execution)
```

### Dispatch checks the context again and readback establishes the result

Only this transition emits an ordinary browser effect. The actuator rechecks
the envelope versions at the actual effect boundary, since an interruption
can happen after queuing. It cannot retract an already delivered action.
Readback reports success, a visible mismatch or that Grace could not tell; a
mismatch pauses for manual reconciliation. When she could not tell, the task
stays open and the page is observed again before any other step, as after a
page that moved on. No outcome by itself declares the whole task completed.
A successful readback may identify a manual step that needs the person. Grace
then waits for Continue and observes the current page again before another step.
Neither a dispatch nor a readback is accepted while a website's question holds the person.

```quint
pure def canDispatch(w: Workspace, tokens: OperationTokens, by: WorkspaceActor): bool =
  by == Actuator and mayAssist(w) and observationIsCurrent(w) and
  tokens.deviceVersion == w.device.contextVersion and tokens.browserRevision == w.browser.revision and
  tokens.taskVersion == w.assistant.workVersion and
  X::canDispatch(w.execution, tokens.generation, tokens.observation, X::Dispatcher) and not(heldByWebsite(w))
pure def dispatch(w: Workspace, tokens: OperationTokens, by: WorkspaceActor): WorkspaceResult =
  val result = X::dispatch(w.execution, tokens.generation, tokens.observation, X::Dispatcher)
  { state: { ...w, execution: result.state },
    out: result.out.listMap(effect => Execute({ deviceVersion: w.device.contextVersion,
      browserRevision: w.browser.revision, effect: effect })) }
pure def canVerifyStep(w: Workspace, currentVerification: CurrentVerification, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and observationIsCurrent(w) and currentVerification.deviceVersion == w.device.contextVersion and
  currentVerification.browserRevision == w.browser.revision and currentVerification.taskVersion == w.assistant.workVersion and
  A::canReceiveStep(w.assistant, w.assistant.taskId, currentVerification.taskVersion, w.assistant.operation, currentVerification.checkpoint, C::ConversationRuntime) and
  X::canVerify(w.execution, currentVerification.website, X::BrowserBridge) and not(heldByWebsite(w))
pure def verifyStep(w: Workspace, currentVerification: CurrentVerification, by: WorkspaceActor): Workspace =
  val execution = X::verify(w.execution, currentVerification.website, X::BrowserBridge)
  if (currentVerification.website.matches) {
    ...w, execution: execution,
    assistant: A::receiveStep(w.assistant, w.assistant.taskId, currentVerification.taskVersion,
      w.assistant.operation, currentVerification.checkpoint, currentVerification.needsUser, C::ConversationRuntime)
  } else if (X::unclear(currentVerification.website)) {
    ...w, execution: execution,
    commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment,
    assistant: A::receiveStep(w.assistant, w.assistant.taskId, currentVerification.taskVersion,
      w.assistant.operation, currentVerification.checkpoint, false, C::ConversationRuntime)
  } else { ...w, execution: quietExecution(execution), assistant: quietAssistant(w.assistant), commitment: quietCommitment(w.commitment) }
pure def lawAnUnclearStepKeepsTheTaskOpenAndLooksAgain(w: Workspace, currentVerification: CurrentVerification, by: WorkspaceActor): bool =
  val after = verifyStep(w, currentVerification, by)
  (canVerifyStep(w, currentVerification, by) and X::unclear(currentVerification.website)) implies
    (after.execution.phase == X::NeedObservation and after.assistant.activity == A::ReadyForStep and
      after.assistant.taskId == w.assistant.taskId)
pure def sampleMatchesPreferences(preferenceEffect: R::PreferenceEffect, settings: R::DisplayPreferences): bool =
  match preferenceEffect { | PlaySample(data) => data.pace == settings.pace and
    data.volume == settings.volume and data.muted == settings.muted }
pure def stepEffectsRequireCurrentContext(before: Workspace, after: Workspace, out: List[WorkspaceEffect]): bool =
  out.every(effect => match effect {
    | Execute(command) => mayAssist(before) and observationIsCurrent(before) and
        before.execution.phase == X::Queued and after.execution.phase == X::InFlight
    | PreferenceFeedback(feedback) => feedback.revision == before.preferences.revision and
        sampleMatchesPreferences(feedback.effect, before.preferences.session)
    | WakeFeedback(feedback) => if (feedback.signal == W::WakeChime)
        before.preferences.session.wakeEnabled and after.device.readiness == S::Ready and after.device.microphoneAllowed
      else if (feedback.signal == W::ExplainUnavailable) after.device.readiness == S::Ready and
        not(wakeSpeechAvailable(before)) and not(after.assistant.conversation.voice)
      else feedback.signal == W::ExplainSilence and before.wake.phase == W::AwaitingSpeech and not(after.assistant.conversation.voice)
  })
pure def lawStaleDeviceCannotDispatch(w: Workspace, tokens: OperationTokens, by: WorkspaceActor): bool =
  tokens.deviceVersion != w.device.contextVersion implies not(canDispatch(w, tokens, by))
pure def lawStalePageCannotDispatch(w: Workspace, tokens: OperationTokens, by: WorkspaceActor): bool =
  tokens.browserRevision != w.browser.revision implies not(canDispatch(w, tokens, by))
pure def sometimesPausedTaskIsRetained(w: Workspace): bool =
  w.assistant.activity == A::Paused and w.assistant.taskId != ""
pure def sometimesResumeRequiresObservation(w: Workspace): bool =
  w.assistant.activity == A::Rechecking and w.execution.phase == X::NeedObservation
pure def sometimesOperationDispatched(w: Workspace): bool = w.execution.phase == X::InFlight
pure def sometimesOperationVerified(w: Workspace): bool = w.execution.phase == X::Verified

pure val eval_witness_sometimesResumeRequiresObservation = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("stop", Person),
  ("resume", Person)
)
```

### An ordinary website goal finishes only on an observation quoting its fact

The person's goal is not complete because a step was verified.
The trusted domain integration separately reports that the requested goal
has been fulfilled, with nonempty endpoint evidence and the same owner,
task, goal, page, device and operation versions. The report counts only
when the current observation of the page carries the goal's own fact with
its quote; a report from the host with no quoted fact establishes nothing.
No step is required first: a goal that only reads the page finishes on the
observation that quotes it. That report retires the
ordinary controller and permits a later task without labelling this one
abandoned. An attached payment must use its durable payment-result path;
an ordinary completion report cannot bypass its unresolved ledger.
No goal finishes while a website's question holds the person.

```quint
pure def canCompleteOrdinary(w: Workspace, completion: GoalCompletion, by: WorkspaceActor): bool =
  by == Host and mayAssist(w) and observationIsCurrent(w) and w.commitmentTask == "" and
  w.assistant.conversation.turn != C::Thinking and not(w.assistant.conversation.question) and
  X::goalObserved(w.execution, completion.goal) and w.assistant.activity == A::ReadyForStep and w.assistant.replacementId == "" and
  completion.owner == w.execution.owner and completion.task == w.assistant.taskId and completion.goal == w.assistant.goal and
  completion.deviceVersion == w.device.contextVersion and
  B::observationMatches(w.browser, w.browser.selected, completion.browserRevision) and
  completion.generation == w.execution.generation and completion.observation == w.execution.observation and
  A::canFinishTask(w.assistant, completion.task, completion.taskVersion, A::Completed, completion.evidence, C::ConversationRuntime) and not(heldByWebsite(w))
pure def completeOrdinary(w: Workspace, completion: GoalCompletion, by: WorkspaceActor): Workspace = {
  ...w, execution: X::retire(w.execution, X::BrowserBridge),
  assistant: A::finishTask(w.assistant, completion.task, completion.taskVersion, A::Completed, completion.evidence, C::ConversationRuntime)
}
pure def lawCommitmentCannotUseOrdinaryCompletion(w: Workspace, completion: GoalCompletion, by: WorkspaceActor): bool =
  w.commitmentTask != "" implies not(canCompleteOrdinary(w, completion, by))
pure def sometimesOrdinaryGoalCompletes(w: Workspace): bool =
  w.plan.owner == "" and w.commitmentTask == "" and w.assistant.activity == A::Finished and w.assistant.outcome == A::Completed and w.execution.phase == X::Idle
```

## Story: Follow one reviewed plan across apps

> As a person asking Grace to read a message, check the details on a website and put the appointment in my calendar, I want to see what remains and keep my place when I change apps. When a website uses a different name for my next destination, I want to choose whether to use that name and continue the same plan.

### The person starts a sequence of outcomes without opening a website

Each step names an app, a subject and an expected outcome. The reviewed operation selects the evidence check. Its wording may change without authorizing another operation. A named browser destination carries the reviewed name. A custom outcome on another surface appears in the plan and needs its own evidence adapter before the conversation can offer it. Its instruction can guide several interactions. A plan records references to observations in order. The next instruction follows the most recent confirmed outcome. The person chooses the plan and the host supplies the authenticated account. Starting or resuming a plan grants no authority to write to an app. A payment continues to use the payment ledger.

```quint
pure def canBeginGuided(w: Workspace, request: GuidedRequest, by: WorkspaceActor): bool =
  by == Person and w.device.readiness == S::Ready and w.execution.phase == X::Idle and
  A::canBeginTask(w.assistant, request.task, request.goal, C::ConversationUser) and
  request.owner != "" and request.steps.length() > 0 and
  request.steps.every(s => guidedDetails(s).subject != "" and guidedDetails(s).outcome != "")
pure def beginGuided(w: Workspace, request: GuidedRequest, by: WorkspaceActor): Workspace =
  val assistant = A::beginTask(w.assistant, request.task, request.goal, C::ConversationUser)
  val plan: GuidedPlan = { ...emptyPlan, owner: request.owner, steps: request.steps,
    openingBrowser: w.browser.revision, originalAsk: request.goal }
  { ...w, plan: plan, review: emptyReview(w.review.revision + 1), assistant: { ...assistant, checkpoint: guidedDetails(nextOutcome(plan)).outcome },
    commitmentTask: "", commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeUser) }
```

### An authenticated restart restores the reviewed plan paused at its next outcome

For a plan bound to a verified owner, Start records the first checkpoint before guidance begins. If the device cannot store it, the reviewed plan stays available for the person to retry. If a delayed write arrives before the retry, Grace can use it only when the full checkpoint matches that same review and owner. When the person ends a saved task under that owner, Grace clears its checkpoint before closing the task. If the device cannot confirm the checkpoint or matching Calendar draft was cleared, the task stays open and the person can try again. An earlier delayed write cannot reopen a task after End succeeds. Until Grace confirms the checkpoint was cleared, End applies only to the task and work version the person chose. After that confirmation, an interruption can advance the work version and Grace still ends the same owner’s task.

A durable checkpoint keeps the reviewed owner, task and goal, the ordered
outcomes and the ordered prefix of confirmed receipts. Receipt identifiers
are opaque references. A confirmed correction keeps the exact replacement
name and the public link the person approved with it. The host stores the
checkpoint under the authenticated account that reviewed it. The authenticated
store may recover that checkpoint only into an empty workspace for the same
owner. An account change retires a guided task only when the host names its
current task and work version.

Grace restores the next instruction with a work version newer than the saved
one. Recovery starts closed and paused. For a public search or price sort,
the person opens the reviewed site in Internet and asks Grace about the page.
When the person chooses Resume, Grace observes the selected secure public
document on the reviewed origin and binds its tab to that step for this
session. A different site, a private form or a stale observation leaves it
paused. Binding preserves the reviewed query or category and price order and
all prior receipts. The person checks the result separately on that same
document or a later load in that tab. Each later
public search or sort in the recovered plan needs its own binding. Finishing
a step retires its binding. A pause before the next step also retires any
live payment approval while retaining its recorded outcome.
Opening Grace waits for an explicit
Resume with the current authority. An observation must use the new work
version and current app, page and permission. The checkpoint contains no
queued work, browser session, selected private source, page observation,
unapproved link or permission. A calendar save that had entered the approved
write flow keeps only a reconciliation marker and an adopted occurrence
reference under its original account and calendar when available. A known
occurrence can be checked against a fresh provider read under its matching
source identity. The checkpoint keeps a digest of the reviewed appointment details.
The provider must still report those details for Grace to confirm the save.
Without an occurrence reference or an original details digest, the save stays
paused for explicit replacement review. If Calendar still shows the draft fenced to that
task, it explains that the appointment may already be saved. The person can
return to the list to check the provider’s calendar, and the draft cannot
submit again. A future calendar save needs
fresh observation of the original mail receipt and its own separate approval.
Resume binds no recovered public tab while a website's question holds the person.

```quint
pure def guidedCheckpoint(w: Workspace): GuidedCheckpoint = {
  request: { owner: w.plan.owner, task: w.assistant.taskId, goal: w.plan.originalAsk, steps: w.plan.steps },
  receipts: w.plan.receipts, workVersion: w.assistant.workVersion,
  correction: if (isNamedDestination(nextOutcome(w.plan)) and w.plan.nameOverride.stepIndex == w.plan.receipts.length() and w.plan.nameOverride.label != "" and w.plan.linkUrl != "")
    GuidedCheckpointCorrectionBound({ label: w.plan.nameOverride.label, url: w.plan.linkUrl }) else NoGuidedCheckpointCorrection,
  save: if (w.plan.calendarApproval.proposal >= 0 and isAppointmentSave(nextOutcome(w.plan)))
    GuidedSaveReconcile({ occurrence: w.plan.savedOccurrence, owner: w.plan.calendarApproval.owner,
      calendar: w.plan.calendarApproval.calendar, mailDigest: priorGuidedMail(w.plan).digest, detailsDigest: w.plan.calendarApproval.detailsDigest }) else w.plan.saveRecovery
}
pure def validGuidedCheckpoint(checkpoint: GuidedCheckpoint): bool =
  val request = checkpoint.request
  val index = checkpoint.receipts.length()
  val pending = request.steps.nthOr(index, noGuidedStep)
  val correction = checkpoint.correction
  val savedMail = priorGuidedMail({ ...emptyPlan, steps: request.steps, receipts: checkpoint.receipts })
  val save = checkpoint.save
  request.owner != "" and request.task != "" and request.goal != "" and checkpoint.workVersion >= 0 and
  index < request.steps.length() and
  request.steps.every(checkpointStep => hasGuidedAdapter(checkpointStep) and guidedDetails(checkpointStep).subject != "" and guidedDetails(checkpointStep).outcome != "") and
  checkpoint.receipts.every(retained => retained.sourceKey != "" and retained.evidence != "" and
    checkpoint.receipts.select(prior => prior.sourceKey == retained.sourceKey).length() == 1) and
  (match correction {
    | NoGuidedCheckpointCorrection => true
    | GuidedCheckpointCorrectionBound(binding) => isNamedDestination(pending) and binding.label != "" and binding.url != ""
  }) and (match save {
    | GuidedSaveUntouched => true
    | GuidedSaveReconcile(ref) => isAppointmentSave(pending) and ref.owner != "" and ref.calendar != "" and
      ref.mailDigest != "" and ref.mailDigest == savedMail.digest and (ref.occurrence == "" or ref.detailsDigest != "")
  })
pure def canRestoreGuided(w: Workspace, recovery: GuidedRecovery, by: WorkspaceActor): bool =
  by == Store and w.device.readiness == S::Ready and not(privateSurfaceActive(w)) and
  w.assistant.activity == A::NoTask and w.assistant.presentation == A::Closed and
  w.execution.phase == X::Idle and w.commitmentTask == "" and w.plan.owner == "" and
  recovery.owner == recovery.checkpoint.request.owner and validGuidedCheckpoint(recovery.checkpoint)
pure def restoreGuided(w: Workspace, recovery: GuidedRecovery, by: WorkspaceActor): Workspace =
  val checkpoint = recovery.checkpoint
  val request = checkpoint.request
  val nextIndex = checkpoint.receipts.length()
  val recoveredPlan: GuidedPlan = { ...emptyPlan, owner: request.owner, steps: request.steps, receipts: checkpoint.receipts,
    openingBrowser: w.browser.revision, originalAsk: request.goal, saveRecovery: checkpoint.save, tabSession: RestoredTabs }
  val correction = checkpoint.correction
  val plan: GuidedPlan = match correction {
    | NoGuidedCheckpointCorrection => recoveredPlan
    | GuidedCheckpointCorrectionBound(binding) => { ...recoveredPlan,
      nameOverride: { stepIndex: nextIndex, label: binding.label }, linkStep: nextIndex, linkUrl: binding.url }
  }
  val earlier = restartedAssistant(w.assistant)
  val version = if (earlier.workVersion > checkpoint.workVersion) earlier.workVersion else checkpoint.workVersion + 1
  { ...w, plan: plan, review: emptyReview(w.review.revision + 1),
    assistant: { ...earlier, activity: A::Paused, taskId: request.task, goal: request.goal,
      checkpoint: if (checkpoint.save == GuidedSaveUntouched) guidedDetails(nextOutcome(plan)).outcome
        else if (hasRecoveredSaveReference(checkpoint.save)) "Open the saved appointment in Calendar to check it."
        else "Check whether the appointment was already saved before starting another plan.",
      workVersion: version },
    commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeHost) }
pure def canResumePublicTab(w: Workspace, tabRecovery: GuidedTabRecovery, by: WorkspaceActor): bool =
  val tab = B::activeTab(w.browser)
  resumeAvailable(w, by) and needsRecoveredPublicTab(w.plan) and not(heldByWebsite(w)) and
  not(privateSurfaceActive(w)) and w.device.surface == S::Browser and w.device.observationAllowed and
  w.execution.phase == X::Idle and w.commitmentTask == "" and
  tab.load == B::Loaded and tab.secure and tabRecovery.owner == w.plan.owner and
  tabRecovery.task == w.assistant.taskId and tabRecovery.version == w.assistant.workVersion and
  tabRecovery.stepIndex == w.plan.receipts.length() and tabRecovery.deviceVersion == w.device.contextVersion and
  tabRecovery.browserRevision == w.browser.revision and tabRecovery.tabId == tab.id and
  tabRecovery.loadVersion == tab.loadVersion and
  tabRecovery.documentId != "" and tabRecovery.url != "" and tabRecovery.url == B::tabUrl(tab) and
  tabRecovery.origin == publicStepOrigin(nextOutcome(w.plan))
pure def resumePublicTab(w: Workspace, tabRecovery: GuidedTabRecovery, by: WorkspaceActor): Workspace =
  val active = resume(w, by)
  { ...active, plan: { ...w.plan, tabSession: RestoredPublicTab({ stepIndex: tabRecovery.stepIndex, tabId: tabRecovery.tabId,
      loadVersion: tabRecovery.loadVersion, documentId: tabRecovery.documentId }) } }
pure def lawRestoredPublicTabPreservesReview(w: Workspace, tabRecovery: GuidedTabRecovery, by: WorkspaceActor): bool =
  val after = resumePublicTab(w, tabRecovery, by)
  canResumePublicTab(w, tabRecovery, by) implies (
    not(canResume(w, by)) and not(needsRecoveredPublicTab(after.plan)) and
    after.plan.steps == w.plan.steps and after.plan.receipts == w.plan.receipts and
    publicStepOrigin(nextOutcome(after.plan)) == tabRecovery.origin)
pure val sampleTabRecovery: GuidedTabRecovery = {
  owner: "owner", task: "task", version: 4, stepIndex: 0, deviceVersion: 3, browserRevision: 4,
  tabId: 1, loadVersion: 3, documentId: "public-document", url: "https://utility.example/", origin: "https://utility.example"
}
pure val tabRecoveryValues: Set[GuidedTabRecovery] = Set(sampleTabRecovery, { ...sampleTabRecovery, tabId: 2 })
pure def canDiscardGuidedRecovery(w: Workspace, fence: GuidedFence, by: WorkspaceActor): bool =
  by == Host and w.plan.owner != "" and fence.task == w.assistant.taskId and fence.version == w.assistant.workVersion
pure def discardGuidedRecovery(w: Workspace, fence: GuidedFence, by: WorkspaceActor): Workspace = {
  ...w, device: withoutPageReading(w.device), plan: emptyPlan, review: emptyReview(w.review.revision + 1),
  assistant: restartedAssistant(w.assistant), commitment: quietCommitment(w.commitment), wake: W::cancel(w.wake, W::WakeHost)
}
pure def lawOtherOwnersCannotRestoreGuided(w: Workspace, recovery: GuidedRecovery, by: WorkspaceActor): bool =
  recovery.owner != recovery.checkpoint.request.owner implies not(canRestoreGuided(w, recovery, by))
pure def lawRestoredGuidanceWaitsForACurrentRead(w: Workspace, recovery: GuidedRecovery, by: WorkspaceActor): bool =
  val after = restoreGuided(w, recovery, by)
  canRestoreGuided(w, recovery, by) implies (
    after.assistant.presentation == A::Closed and after.assistant.activity == A::Paused and
    after.assistant.workVersion > recovery.checkpoint.workVersion and after.assistant.operation == "" and
    after.plan.steps == recovery.checkpoint.request.steps and after.plan.receipts == recovery.checkpoint.receipts and
    after.plan.mail == noGuidedMail and after.plan.calendarApproval == noGuidedApproval and
    after.plan.recordSelection == NoGuidedRecordSelection and
    after.browser == w.browser and after.execution == w.execution and not(canRestoreGuided(after, recovery, by)))
pure def sometimesRecoveredGuidanceIsPaused(w: Workspace): bool =
  w.plan.owner != "" and w.plan.receipts.length() > 0 and w.assistant.activity == A::Paused and w.assistant.presentation == A::Closed
pure val guidedCheckpointSample: GuidedCheckpoint = {
  request: { owner: "tablet", task: "recovered", goal: "Read the message then check the website", steps: List(ReadMail, ReadBrowser) },
  receipts: List({ sourceKey: "prior-mail", evidence: "The appointment is Thursday." }), workVersion: 4,
  correction: NoGuidedCheckpointCorrection, save: GuidedSaveUntouched
}
pure val recoveryValues = Set(
  { owner: "tablet", checkpoint: guidedCheckpointSample },
  { owner: "other", checkpoint: guidedCheckpointSample },
  { owner: "tablet", checkpoint: { ...guidedCheckpointSample,
    request: { ...guidedCheckpointSample.request, steps: List(ReadMail, SaveMailAppointment) } } },
  { owner: "tablet", checkpoint: { ...guidedCheckpointSample,
    request: { ...guidedCheckpointSample.request, steps: List(ReadMail, SaveMailAppointment) },
    save: GuidedSaveReconcile({ occurrence: "prior-save", owner: "mail", calendar: "primary", mailDigest: "prior-mail", detailsDigest: "approved-details" }) } },
  { owner: "tablet", checkpoint: { ...guidedCheckpointSample,
    request: { ...guidedCheckpointSample.request, steps: List(ReadMail, SaveMailAppointment) },
    save: GuidedSaveReconcile({ occurrence: "", owner: "mail", calendar: "primary", mailDigest: "prior-mail", detailsDigest: "approved-details" }) } })
pure val fenceValues = Set({ task: "recovered", version: 5 }, { task: "recovered", version: 6 }, { task: "other", version: 5 })

pure val eval_witness_canResumePublicTab = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("closeGrace", Person),
  ("restoreGuided", { owner: "owner", checkpoint: { ...guidedCheckpointSample, request: { owner: "owner", task: "task",
    goal: "Read the account", steps: List(sampleSearchStep) }, receipts: List(), workVersion: 1 } }, Store),
  ("openGrace", Person),
  ("askAboutPage", { deviceVersion: 7, browserRevision: 3 }, Person),
  ("resumePublicTab", { ...sampleTabRecovery, version: 3, deviceVersion: 8, browserRevision: 3, loadVersion: 2,
    url: "https://utility.example/help" }, Person)
)
```

### Under Grace's words, a plan shows only which step she is on

While a plan has a next step, the one line under Grace's words says "Step 2
of 3": the step she is on, counted from one, and how many the plan has. It
never counts past the last step, and a plan with nothing left shows no step
line.

```quint
type PlanStepLine = NoStepLine | StepOf({ at: int, total: int })
pure def planStepLine(plan: GuidedPlan): PlanStepLine =
  if (hasNext(plan)) StepOf({ at: plan.receipts.length() + 1, total: plan.steps.length() }) else NoStepLine
pure def alwaysTheStepLineCountsWithinThePlan(w: Workspace): bool =
  val stepLine = planStepLine(w.plan)
  match stepLine {
    | StepOf(line) => 1 <= line.at and line.at <= line.total and line.total == w.plan.steps.length()
    | NoStepLine => not(hasNext(w.plan))
  }
```

### A read plan offered in chat waits for the person to start it

The conversation host validates the current human request before it offers
a nonempty ordered sequence of outcomes for the items the person opens. The reviewed plan retains every proposed step, including sequences longer than four. Each completed check keeps its local source identity and readable evidence. Different items may have the same displayed text. Reopening one unchanged item cannot satisfy a second check for another item. Each view of a page that routes by its address fragment, such as #/billing, is its own item; a fragment that only marks a place on the page is not. The workspace
checks its current conversation and work versions and takes the goal
directly from the current person’s words, including any restrictions.
Grace says the plan in one sentence and asks whether to go ahead; there is
no Start read plan, Check page, Show me the link or Try another menu button.
The host records the account and linked source that the offer uses. The person must still be under that same authority when accepting the review, resuming it or confirming a read. Reconnecting the same linked account can renew access without changing the owner. Reading the selected items does not establish other requested outcomes. Only the person's yes to the displayed revision may start
this plan. Grace asks only after the offer is recorded
for the current turn and authority. If the host refuses the offer, Grace says
she could not prepare the plan. Opening the app does not approve an external
change. The browser’s opening revision identifies a document loaded later in the plan.
With reading permission and an active compact Browser step, Grace herself
highlights the link for the step on each page that loads. The host binds the
highlighted destination to this step and its current page context. A
highlight does not record a read or navigate the page. Visiting a
different destination does not finish the pointed step. A highlighted link
whose page sends her on while it loads, such as from "Sign in" to the
website's sign-in address, is followed where that load ends: the step's
destination moves with the load that started at it. Links to the same destination share one candidate. Visible link names and section relationships can help distinguish a topic index from its articles. Grace asks its Cloud decision service under the signed-in Grace account. For a statement read it asks the service to prefer a different page showing a current bill or an account summary, and to avoid statement history, account switching and starting a payment. A guidance link never proves the new page has the requested values. The service receives the reviewed goal and bounded visible labels with temporary candidate identifiers. A signed-out session cannot ask for a choice. A choice can guide only while that account, task and document are current. The highlight uses an observation of that document taken after the choice, and one more if the page moved in between, so a clock the page counts by itself does not stop it. A temporary decision-service failure permits one fresh observation and retry while the same person and step are current.

When the person permits observation and a secure site is loaded, the chat planner can see that the current tab already has a website open and the public hostname. The browser keeps the full address and document contents local when reporting that context.

When the person names a browser destination, the reviewed step shows the
name quoted from the current request. The quoted name may differ from the person's words only by a typographic apostrophe inside a word, and the reviewed step keeps the person's spelling. Any other difference refuses the plan, and Grace says the plan could not be prepared. Checking a page opened along the way
does not finish that step. Grace highlights again from the new page with
the same step active.

For a requested statement read, the host reads the current visible document locally, whatever its title, unless the title names it a past, previous or prior bill, statement, invoice or premium. A heading on the page, the statement section, or an enclosing section that identifies a past, paid, archived or closed statement or premium keeps the check open. Conflicting structural labels leave the source ambiguous. An ordinary link to earlier statements has no bearing on which statement is open. A section headed as the current statement or identifying one numbered invoice may supply its own due date and one explicitly labeled amount-due total from its own noninteractive line-items table. The browser identifies the row and the owning section. The total must agree with any labeled amount elsewhere. Two sibling rows, an account overview outside the section, and a table of separate records cannot establish this association. The amount due and due date each need a single distinct labeled value on the same statement, written after its label or on the next line, including an amount the page splits across text fragments. An amount whose cents the page shows apart with no decimal mark supplies no value. A labeled remaining statement balance, or remaining balance due, replaces the statement or new balance when the statement shows one; an amount due labeled beside it must agree with it. An amount the page marks CR keeps that mark, and one the page calls a credit supplies no value. A date labeled Payment due or Due by is still a due date when the value is on its own or separated from another field by a visible delimiter, with or without its year. Payment due and Premium due can label a currency amount. Current premium without a payable label does not supply an amount due. The connective “by” may give the due date immediately after a labeled amount due on the same line. When the browser exposes it separately from that amount, the host cannot use it as the due date. The check remains open unless an independent due-date label gives the same value. A distinct competing date keeps the check open. An account or current balance labeled as the amount due counts as that amount. An unqualified account or current balance supplies a different fact, as do a previous or running balance, minimum payment, a loan's remaining balance, credit limit, pending charge and statement issue date. A label with no value beside it supplies none. The amount and date must also occur together in one visible statement section on that document. A date elsewhere on the page cannot supply a missing field. Grace requests section evidence locally for the reviewed statement. Missing or incomplete section evidence leaves the check open. Several independently complete sections leave it open even when their amounts and dates coincide. The host rereads the document identity, address, section and values before confirming the step. Only those values are compared, so a time the page counts by itself, or any other change elsewhere in the document, may occur between the two reads. The confirmation repeats the statement's own labels. An ambiguous or incomplete statement, one whose values change between the reads, and one that is covered, still loading or no longer at its address leave the step open, and Grace says which.
No plan is offered and no link is bound to a step while a website's question holds the person.

```quint
pure def statementAmounts(due: Set[str], balances: Set[str], remaining: Set[str]): Set[str] =
  due.union(if (remaining.size() > 0) remaining else balances)
pure def lawRemainingBalanceReplacesStatementBalance(due: Set[str], balances: Set[str], remaining: Set[str], value: str): bool =
  (remaining.size() > 0 and not(due.contains(value)) and not(remaining.contains(value))) implies
    not(statementAmounts(due, balances, remaining).contains(value))
pure def hasOneStatementAnswer(amounts: Set[str], dates: Set[str]): bool =
  amounts.size() == 1 and dates.size() == 1 and not(amounts.contains("")) and not(dates.contains(""))
type StatementAmountSource = SectionAmount | OwnedLineTotal({ rowKey: str, parentKey: str })
type StatementSection = { key: str, ordinary: bool, source: StatementAmountSource, amount: str, due: str }
pure val sectionsValues = Set(
  List(),
  List({ key: "first", ordinary: true, source: OwnedLineTotal({ rowKey: "row", parentKey: "first" }), amount: "a", due: "b" }),
  List({ key: "first", ordinary: true, source: OwnedLineTotal({ rowKey: "row", parentKey: "other" }), amount: "a", due: "b" }),
  List({ key: "first", ordinary: false, source: SectionAmount, amount: "a", due: "b" }),
  List({ key: "", ordinary: true, source: SectionAmount, amount: "a", due: "b" }),
  List({ key: "first", ordinary: true, source: SectionAmount, amount: "a", due: "b" }),
  List({ key: "first", ordinary: true, source: SectionAmount, amount: "a", due: "b" }, { key: "second", ordinary: true, source: SectionAmount, amount: "a", due: "b" }))
pure def statementAmountBelongsToSection(source: StatementAmountSource, sectionKey: str): bool = match source {
  | SectionAmount => true
  | OwnedLineTotal(row) => row.rowKey != "" and row.rowKey != sectionKey and row.parentKey == sectionKey
}
pure def provesStatementSection(complete: bool, sections: List[StatementSection], amount: str, due: str): bool =
  if (sections.length() != 1) false
  else complete and sections.head().ordinary and amount != "" and due != "" and sections.head().key != "" and
    sections.head().amount == amount and sections.head().due == due and
    statementAmountBelongsToSection(sections.head().source, sections.head().key)
pure def lawAStatementRequiresItsOwnCompleteSection(complete: bool, sections: List[StatementSection], amount: str, due: str): bool =
  provesStatementSection(complete, sections, amount, due) implies
    (complete and sections.length() == 1 and sections.head().ordinary and amount != "" and due != "")
pure def isNamedDestination(guidedStep: GuidedStep): bool = match guidedStep {
  | ReachNamedPage(_) => true
  | _ => false
}
pure def hasGuidedAdapter(guidedStep: GuidedStep): bool = match guidedStep {
  | SurfaceOutcome(_) => false
  | SortPublicListing(target) => target.subject != "" and target.origin != "" and target.tabId > 0
  | SearchPublicSite(target) => target.query != "" and target.origin != "" and target.tabId > 0
  | ReadLatestRecord(intent) => intent.collection != "" and intent.status != ""
  | _ => true
}
pure def isLinkGuidanceStep(guidedStep: GuidedStep): bool = match guidedStep {
  | ReadBrowser => true
  | ReadChangedBrowser => true
  | ReadStatement => true
  | ReachNamedPage(_) => true
  | ReadLatestRecord(_) => true
  | _ => false
}
pure def mayGuideReadLink(w: Workspace): bool =
  isLinkGuidanceStep(nextOutcome(w.plan)) and w.assistant.presentation == A::Compact and mayAssist(w) and mayReadGuidedBrowser(w)
pure def mayReadGuidedBrowser(w: Workspace): bool =
  hasNext(w.plan) and S::mayObserveBrowser(w.device) and A::isVisible(w.assistant) and
  B::activeTab(w.browser).load == B::Loaded and
  (w.assistant.activity == A::ReadyForStep or w.assistant.activity == A::Rechecking) and
  w.assistant.replacementId == "" and w.assistant.conversation.turn == C::Ready and not(w.assistant.conversation.question) and
  w.execution.phase == X::Idle and w.commitmentTask == ""
pure def canSetGuidedLink(w: Workspace, link: GuidedLink, by: WorkspaceActor): bool =
  by == Host and mayGuideReadLink(w) and not(isLatestRecord(nextOutcome(w.plan))) and
  link.url != "" and link.task == w.assistant.taskId and
  link.version == w.assistant.workVersion and link.generation == w.assistant.conversation.generation and
  link.deviceVersion == w.device.contextVersion and link.browserRevision == w.browser.revision and
  link.stepIndex == w.plan.receipts.length() and
  ((w.plan.nameOverride.stepIndex == link.stepIndex and w.plan.nameOverride.label != "") implies link.url == w.plan.linkUrl) and not(heldByWebsite(w))
pure def setGuidedLink(w: Workspace, link: GuidedLink, by: WorkspaceActor): Workspace =
  { ...w, plan: { ...w.plan, linkStep: link.stepIndex, linkUrl: link.url, nameCorrection: NoGuidedNameCorrection } }
pure def followedLink(w: Workspace, loadReport: LoadReport): GuidedPlan =
  if (w.plan.linkStep == w.plan.receipts.length() and w.plan.linkUrl != "" and loadReport.id == w.browser.selected and
      B::tabUrl(B::tabById(w.browser, loadReport.id)) == w.plan.linkUrl)
    { ...w.plan, linkUrl: loadReport.endedAt }
  else w.plan
pure def lawAHighlightedLinkFollowsItsLoad(w: Workspace, loadReport: LoadReport, by: WorkspaceActor): bool =
  (B::alwaysTabsAreWellFormed(w.browser) and canReceiveLoad(w, loadReport, by) and loadReport.id == w.browser.selected and
   w.plan.linkStep == w.plan.receipts.length() and w.plan.linkUrl != "" and
   B::tabUrl(B::activeTab(w.browser)) == w.plan.linkUrl) implies
    receiveLoad(w, loadReport, by).plan.linkUrl == B::tabUrl(B::activeTab(receiveLoad(w, loadReport, by).browser))
pure def guidedLinkObserved(w: Workspace): bool =
  (w.plan.linkStep == w.plan.receipts.length() and w.plan.linkUrl != "") implies
    (w.device.surface == S::Browser and B::activeTab(w.browser).load == B::Loaded and
      B::tabUrl(B::activeTab(w.browser)) == w.plan.linkUrl)
pure def reviewedRequest(w: Workspace, offer: ReviewOffer): GuidedRequest = {
  val ask = C::requestPieces(w.assistant.conversation).nthOr(0, "")
  { owner: offer.owner, task: offer.task, goal: ask, steps: offer.steps }
}
pure def canOfferReadReview(w: Workspace, offer: ReviewOffer, by: WorkspaceActor): bool =
  by == Host and
  offer.generation == w.assistant.conversation.generation and offer.workVersion == w.assistant.workVersion and
  offer.steps.length() > 0 and offer.steps.every(offeredOutcome => hasGuidedAdapter(offeredOutcome)) and
  canBeginGuided(w, reviewedRequest(w, offer), Person) and not(heldByWebsite(w))
pure def offerReadReview(w: Workspace, offer: ReviewOffer, by: WorkspaceActor): Workspace = {
  ...w, review: { revision: w.review.revision + 1, generation: offer.generation,
    workVersion: offer.workVersion, request: reviewedRequest(w, offer) }
}
pure def scopedReadRequest(review: GuidedReview): GuidedRequest =
  { ...review.request, goal: "Check the items I open" }
pure def canStartReadReview(w: Workspace, reviewRevision: int, by: WorkspaceActor): bool =
  by == Person and reviewRevision == w.review.revision and
  w.review.generation == w.assistant.conversation.generation and w.review.workVersion == w.assistant.workVersion and
  w.assistant.conversation.turn == C::Ready and not(w.assistant.conversation.question) and
  w.review.request.goal != "" and canBeginGuided(w, scopedReadRequest(w.review), Person)
pure def startReadReview(w: Workspace, reviewRevision: int, by: WorkspaceActor): Workspace =
  val started = beginGuided(w, scopedReadRequest(w.review), by)
  { ...started, plan: { ...started.plan, originalAsk: w.review.request.goal } }
pure def lawAnOldReadReviewCannotStart(w: Workspace, reviewRevision: int, by: WorkspaceActor): bool =
  reviewRevision != w.review.revision implies not(canStartReadReview(w, reviewRevision, by))
pure val offerValues = Set(
  { owner: "owner", task: "task", generation: 4, workVersion: 0, steps: List(ReadBrowser, ReadMail, SaveMailAppointment) },
  { owner: "tablet", task: "read", generation: 1, workVersion: 0, steps: List(ReadMail) },
  { owner: "tablet", task: "read", generation: 2, workVersion: 0, steps: List(ReadChangedBrowser) },
  { owner: "tablet", task: "read", generation: 2, workVersion: 0, steps: List(ReachNamedPage({ subject: "Support" })) })
pure val linkValues = Set({ task: "read", version: 1, generation: 2, deviceVersion: 2, browserRevision: 1,
  stepIndex: 0, url: "https://biller.example/help" },
  { task: "read", version: 1, generation: 3, deviceVersion: 7, browserRevision: 3, stepIndex: 0,
    url: "https://utility.example/help" })
pure val reviewRevisionValues = Set(0, 1, 2, 3, 4)

pure val eval_witness_canStartReadReview = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::TypeIntoChat, Person),
  ("interact", I::EditDraft({ text: "Read that page" }), Person),
  ("interact", I::SendDraft({ revision: 1 }), Person),
  ("interact", I::Respond({ token: 2, text: "Choose your page", isQuestion: false, answers: List(), audible: false }), Host),
  ("offerReadReview", { owner: "owner", task: "task", steps: List(ReachNamedPage({ subject: "Support" })), generation: 2,
    workVersion: 0 }, Host),
  ("startReadReview", 1, Person)
)
```

### Only the person can revise the next public page or category to its observed label

While a named page is the next check, Grace can offer the visible label of a different public link in the current loaded document, as a question in her own words: "The website calls it 'Billing & payments'. Is that what you want?"; her yes is the approval, and there is no Use button. The browser adapter witnesses one pointable same-site anchor outside every form. It checks the same document, address, link and label again when the person approves. A private page or a changed account, task, step, permission, browser or conversation makes the offer unavailable. The person can ignore it and keep asking for the original name. Approval replaces only the exact name to check for this step and binds the approved link. A later hint can use that approved link. Binding a different link needs another approval. The original request, plan owner, remaining steps and all receipts stay in place. Approval does not navigate, record a receipt or authorize a write. Grace checks that the active tab has reached the approved address before requesting an observation of the destination. It then verifies the exact approved heading.

When the person opens a navigation menu, Grace can point to a visible child of that menu and guide the person through further nested menus. Each choice stays in the observed branch of the current document. When the open branch has no matching link, the person can ask Grace to try another menu on the same document. If the destination uses a different label, Grace shows its parent menus and asks the person to approve that particular link. The final check requires the approved address and the visible primary heading.

On a reviewed public price sort, Grace can offer the exact visible category
name of the securely loaded page from the reviewed tab after observing its
price toolbar in the reviewed direction. The offer is available in the same
view as the price check, including when Grace reopens expanded. She checks the same document,
document revision, category and toolbar again when the person accepts. The
chosen label replaces only the category in that step. It keeps the reviewed
tab, origin and direction. Checking again still requires the full sort
observation and does not reuse this offer as the result. This correction
belongs to the current browser session. After restart, the original category
can be checked or corrected again on a freshly reviewed page.
No correction is offered or approved while a website's question holds the person.

```quint
pure def guidedNameCorrectionCurrent(w: Workspace, correction: GuidedNameCorrection): bool = {
  val tab = B::activeTab(w.browser)
  val witness = correction.witness
  val pendingStep = nextOutcome(w.plan)
  mayReadGuidedBrowser(w) and not(privateSurfaceActive(w)) and
  (match witness {
    | PublicLinkName => mayGuideReadLink(w) and isNamedDestination(pendingStep) and correction.href != correction.url
    | LocatedSortCategory(located) => match pendingStep {
      | SortPublicListing(sort) => sort.tabId == tab.id and tab.secure and not(needsRecoveredPublicTab(w.plan)) and
          publicResultLoad(w.plan, tab.loadVersion, correction.documentId) and located.domRevision >= 0 and located.origin == sort.origin and located.direction == sort.direction and
          correction.href == correction.url
      | _ => false
    }
  }) and correction.original == guidedDetails(pendingStep).subject and
  correction.owner != "" and correction.owner == w.plan.owner and correction.task == w.assistant.taskId and
  correction.version == w.assistant.workVersion and correction.generation == w.assistant.conversation.generation and
  correction.deviceVersion == w.device.contextVersion and correction.browserRevision == w.browser.revision and
  correction.stepIndex == w.plan.receipts.length() and correction.loadVersion == tab.loadVersion and
  correction.documentId != "" and correction.url != "" and correction.url == B::tabUrl(tab) and
  correction.href != "" and correction.label != "" and
  correction.label != correction.original
}
pure def currentGuidedNameCorrection(w: Workspace): GuidedNameCorrectionState = {
  val offeredCorrection = w.plan.nameCorrection
  match offeredCorrection {
    | PendingGuidedNameCorrection(pending) => if (guidedNameCorrectionCurrent(w, pending.value))
        offeredCorrection else NoGuidedNameCorrection
    | NoGuidedNameCorrection => NoGuidedNameCorrection
  }
}
pure def canOfferGuidedNameCorrection(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): bool =
  by == Host and guidedNameCorrectionCurrent(w, correction) and not(heldByWebsite(w))
pure def offerGuidedNameCorrection(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): Workspace = {
  ...w, plan: { ...w.plan, nameCorrection: PendingGuidedNameCorrection({ value: correction }) }
}
pure def canConfirmGuidedNameCorrection(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): bool =
  by == Person and not(heldByWebsite(w)) and currentGuidedNameCorrection(w) == PendingGuidedNameCorrection({ value: correction })
pure def confirmGuidedNameCorrection(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): Workspace = {
  ...w, plan: { ...w.plan, nameCorrection: NoGuidedNameCorrection,
    nameOverride: { stepIndex: correction.stepIndex, label: correction.label },
    linkStep: if (correction.witness == PublicLinkName) correction.stepIndex else w.plan.linkStep,
    linkUrl: if (correction.witness == PublicLinkName) correction.href else w.plan.linkUrl },
  assistant: { ...w.assistant, workVersion: w.assistant.workVersion + 1 }
}
pure def lawNameCorrectionRetainsTheReviewedPlan(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): bool = {
  val after = confirmGuidedNameCorrection(w, correction, by)
  canConfirmGuidedNameCorrection(w, correction, by) implies
    after.plan.owner == w.plan.owner and after.plan.originalAsk == w.plan.originalAsk and
    after.plan.steps == w.plan.steps and after.plan.receipts == w.plan.receipts and
    after.browser == w.browser and guidedDetails(nextOutcome(after.plan)).subject == correction.label and
    after.assistant.workVersion > correction.version
}
pure def lawNameCorrectionKeepsTheSortScope(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): bool = {
  val pendingStep = nextOutcome(w.plan)
  val after = confirmGuidedNameCorrection(w, correction, by)
  (canConfirmGuidedNameCorrection(w, correction, by) and isPublicSort(pendingStep)) implies (match pendingStep {
    | SortPublicListing(sort) => nextOutcome(after.plan) == SortPublicListing({
        subject: correction.label, origin: sort.origin, tabId: sort.tabId, direction: sort.direction }) and
        after.plan.linkUrl == w.plan.linkUrl and after.plan.linkStep == w.plan.linkStep
    | _ => false
  })
}
pure def lawANameCorrectionNeedsItsCurrentPersonOffer(w: Workspace, correction: GuidedNameCorrection, by: WorkspaceActor): bool =
  (by != Person or not(guidedNameCorrectionCurrent(w, correction))) implies not(canConfirmGuidedNameCorrection(w, correction, by))
pure def lawGuidanceKeepsTheApprovedLink(w: Workspace, link: GuidedLink, by: WorkspaceActor): bool =
  (w.plan.nameOverride.stepIndex == link.stepIndex and w.plan.nameOverride.label != "" and link.url != w.plan.linkUrl)
    implies not(canSetGuidedLink(w, link, by))
pure val correctionValues = Set(3, 4).map(generation =>
  { owner: "tablet", task: "read", version: 1, generation: generation, deviceVersion: 7, browserRevision: 3,
    stepIndex: 0, loadVersion: 1, documentId: "browser-document", url: "https://utility.example",
    href: "https://utility.example/help", original: "Support", label: "Help", witness: PublicLinkName })

pure val eval_witness_canConfirmGuidedNameCorrection = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the account", steps: List(sampleSortStep) }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("resume", Person),
  ("offerGuidedNameCorrection", { ...exampleSortName, version: 3, generation: 4, deviceVersion: 7, browserRevision: 3,
    loadVersion: 2, url: "https://utility.example/help", href: "https://utility.example/help" }, Host),
  ("confirmGuidedNameCorrection", { ...exampleSortName, version: 3, generation: 4, deviceVersion: 7, browserRevision: 3,
    loadVersion: 2, url: "https://utility.example/help", href: "https://utility.example/help" }, Person)
)
```

### Only a current observation of the next outcome advances the plan

The app adapter checks the actual outcome on the named subject under the authenticated account. It supplies an opaque receipt and the context captured with that observation. The host accepts it once, on the visible app, for the same task and revision. Every Browser check requires the current session’s reading permission on an ordinary tab, including checking a page the person opened manually. Two complete main-document observations must identify the same loaded document and URL before a browser receipt can be accepted. A covering blocker, a private field or an unrecognized text input prevents a receipt. For link guidance, a page may have a witnessed idle sign-in form beside public links. Grace can highlight only same-site links that the browser identifies as outside all forms and that carry no query, fragment or connection credentials. Active, filled or edited sign-in fields, a verification challenge, or an unclassified input prevent this exception. The ranking service receives only redacted public link labels. A search field identified as such by the page can remain available for ordinary navigation. An untouched newsletter opt-in with one clearly labeled blank email input and a Subscribe button allows Grace to point to an independently observed public link outside every form, or verify the public document identity or its main heading outside forms. The address used for that evidence must have no credentials, query or fragment. This permission supplies no statement or general page-content evidence. Missing field evidence, a focused or filled text input, and an additional unrecognized control keep the opt-in private. When an observed form prevents a check, Grace says to finish the form in the same tab and to ask her about the page again when it is done. If the page is still loading or Grace cannot obtain an observation, Grace offers a retry. Passwords and a page whose password or code box has focus never provide a plan receipt. An app switch pauses guidance. If a replacement decision is pending, the person must keep the old plan before resuming it. After an explicit Resume, a fresh observation may reconcile an outcome the person achieved manually. The final observed outcome completes the task. An attached payment cannot use a plan receipt to complete, and a paused plan cannot accept one. A missing or duplicate result leaves the instruction in place and gives the person a way to retry, and Grace says why the check did not count: what she could not find, that the page changed or is covered, or that the item already satisfied an earlier step. The feedback belongs to the current account and step. A named browser step only accepts a dedicated observation of the approved name in the active page loaded during this plan. The host reads the first level-one heading in the main content through the native visible-text reader, excluding navigation and sidebars. When the main content has no level-one heading, it reads the first one outside navigation, sidebars, the page banner and footers. It compares the heading with the reviewed name after normalizing Unicode, spacing, letter case and apostrophes inside a word. It verifies the visible heading again before accepting the result. The two heading readings must agree. Current main-document observations on either side of each reading must identify the same loaded document and URL and show no covering blocker. Changes elsewhere in that document can occur while the heading is being checked. A navigation label, a browser-tab title or a generic document receipt cannot finish the named step.


For a requested public category price order, the person reviews the category and direction, opens the category and sets the order using the website’s own controls. Grace checks the category independently of the sort state on the same ready, secure document in the reviewed tab and site. The browser observation has to identify Price as selected and the current direction unambiguously on the category’s own sort control. A control that offers to switch to descending identifies ascending only if it is the opposite action of this price sort. A wrong category, wrong direction, covering blocker, private form, stale document or missing evidence leaves the step open. A generic page check cannot finish it.
No check counts while a website's question holds the person.
```quint
type GuidedPageField = PrivatePageField | UnknownPageField | NavigationPageField | IdleOptInField | IdleLoginField
type GuidedEvidenceUse = GuidePublicLinks | CheckPublicDocument | CheckPublicSearchResult | CheckPublicSort | ReadGuidedContent
pure def allowsLimitedGuidedEvidence(use: GuidedEvidenceUse, controls: List[GuidedPageField]): bool =
  use != ReadGuidedContent and controls.every(controlKind =>
    controlKind == NavigationPageField or controlKind == IdleOptInField or (use == GuidePublicLinks and controlKind == IdleLoginField))
pure def lawLimitedEvidenceKeepsPrivateFormsOut(use: GuidedEvidenceUse, controls: List[GuidedPageField]): bool =
  allowsLimitedGuidedEvidence(use, controls) implies (
    use != ReadGuidedContent and controls.every(controlKind => controlKind != PrivatePageField and controlKind != UnknownPageField) and
    (use == GuidePublicLinks or controls.every(controlKind => controlKind != IdleLoginField)))
pure def ordinaryGuidedPage(loaded: bool, sameUrl: bool, coveringBlocker: bool, controls: List[GuidedPageField]): bool =
  loaded and sameUrl and not(coveringBlocker) and controls.every(controlKind => controlKind == NavigationPageField)
pure def publicGuidedLink(outsideForms: bool, hasPrivateAddressState: bool): bool =
  outsideForms and not(hasPrivateAddressState)
pure def lawBrowserReadingRequiresOrdinaryEvidence(loaded: bool, sameUrl: bool, coveringBlocker: bool, controls: List[GuidedPageField]): bool =
  ordinaryGuidedPage(loaded, sameUrl, coveringBlocker, controls) implies
    (loaded and sameUrl and not(coveringBlocker) and controls.every(controlKind => controlKind == NavigationPageField))
pure def isAppointmentSave(guidedStep: GuidedStep): bool = match guidedStep {
  | SaveMailAppointment => true
  | _ => false
}
pure def usedSource(plan: GuidedPlan, sourceKey: str): bool = plan.receipts.some(receipt => receipt.sourceKey == sourceKey)
pure def guidedReadContextCurrent(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  by == Host and not(heldByWebsite(w)) and not(privateSurfaceActive(w)) and hasNext(w.plan) and not(needsRecoveredPublicTab(w.plan)) and
  w.execution.phase == X::Idle and w.commitmentTask == "" and A::isVisible(w.assistant) and w.device.readiness == S::Ready and
  (w.assistant.activity == A::ReadyForStep or w.assistant.activity == A::Rechecking) and
  w.assistant.replacementId == "" and w.assistant.conversation.turn != C::Thinking and not(w.assistant.conversation.question) and
  report.owner == w.plan.owner and report.task == w.assistant.taskId and report.version == w.assistant.workVersion and
  report.deviceVersion == w.device.contextVersion and report.browserRevision == w.browser.revision and
  report.step == nextOutcome(w.plan) and guidedDetails(report.step).surface == w.device.surface and
  (guidedDetails(report.step).surface == S::Browser implies w.device.observationAllowed) and guidedLinkObserved(w) and
  report.sourceKey != "" and report.evidence != "" and not(usedSource(w.plan, report.sourceKey))
pure def guidedObservationCurrent(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  guidedReadContextCurrent(w, report, by) and w.plan.saveRecovery == GuidedSaveUntouched and
  (isAppointmentSave(report.step) implies
    (w.plan.savedOccurrence != "" and report.evidence == w.plan.savedEvidence))
pure def canConfirmGuided(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  report.step != ReadMail and not(isNamedDestination(report.step)) and not(isPublicSort(report.step)) and
  not(isLatestRecord(report.step)) and not(isPublicSearch(report.step)) and guidedObservationCurrent(w, report, by)
pure def confirmGuided(w: Workspace, report: GuidedObservation, by: WorkspaceActor): Workspace =
  val plan = { ...w.plan, receipts: w.plan.receipts.append({ sourceKey: report.sourceKey, evidence: report.evidence }),
    nameCorrection: NoGuidedNameCorrection, nameOverride: noGuidedNameOverride, saveRecovery: GuidedSaveUntouched,
    recordSelection: NoGuidedRecordSelection, tabSession: if (w.plan.tabSession == ReviewedTabs) ReviewedTabs else RestoredTabs }
  val assistant = w.assistant
  val pauses = needsRecoveredPublicTab(plan)
  { ...w, plan: plan, commitment: if (pauses) quietCommitment(w.commitment) else w.commitment, assistant:
    if (hasNext(plan)) { ...assistant, activity: if (pauses) A::Paused else A::ReadyForStep, checkpoint: guidedDetails(nextOutcome(plan)).outcome,
      workVersion: assistant.workVersion + 1 }
    else A::finishTask(assistant, report.task, report.version, A::Completed, report.evidence, C::ConversationRuntime) }
pure def canConfirmGuidedNamedPage(w: Workspace, pageCheck: GuidedNamedPageCheck, by: WorkspaceActor): bool =
  val tab = B::activeTab(w.browser)
  guidedObservationCurrent(w, pageCheck.report, by) and
  isNamedDestination(pageCheck.report.step) and pageCheck.documentId != "" and
  tab.load == B::Loaded and pageCheck.url != "" and pageCheck.url == B::tabUrl(tab) and
  pageCheck.loadVersion == tab.loadVersion and pageCheck.loadVersion > w.plan.openingBrowser and
  pageCheck.heading == guidedDetails(pageCheck.report.step).subject
pure def confirmGuidedNamedPage(w: Workspace, pageCheck: GuidedNamedPageCheck, by: WorkspaceActor): Workspace =
  confirmGuided(w, pageCheck.report, by)
pure def isPublicSort(guidedStep: GuidedStep): bool = match guidedStep {
  | SortPublicListing(_) => true
  | _ => false
}
pure def canConfirmGuidedPublicSort(w: Workspace, sortCheck: GuidedSortCheck, by: WorkspaceActor): bool =
  val tab = B::activeTab(w.browser)
  val observedStep = sortCheck.report.step
  guidedObservationCurrent(w, sortCheck.report, by) and sortCheck.documentId != "" and
  tab.load == B::Loaded and tab.secure and tab.id == sortCheck.tabId and
  sortCheck.url != "" and sortCheck.url == B::tabUrl(tab) and
  sortCheck.loadVersion == tab.loadVersion and publicResultLoad(w.plan, sortCheck.loadVersion, sortCheck.documentId) and
  (match observedStep {
    | SortPublicListing(target) => target.tabId == sortCheck.tabId and target.origin == sortCheck.origin and
      target.subject == sortCheck.category and target.direction == sortCheck.direction
    | _ => false
  })
pure def confirmGuidedPublicSort(w: Workspace, sortCheck: GuidedSortCheck, by: WorkspaceActor): Workspace =
  confirmGuided(w, sortCheck.report, by)
pure def lawPublicSortNeedsItsOwnObservation(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  isPublicSort(report.step) implies not(canConfirmGuided(w, report, by))
pure def lawNamedPageNeedsItsOwnObservation(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  isNamedDestination(report.step) implies not(canConfirmGuided(w, report, by))
pure def lawWrongNamedHeadingCannotFinish(w: Workspace, pageCheck: GuidedNamedPageCheck, by: WorkspaceActor): bool =
  pageCheck.heading != guidedDetails(pageCheck.report.step).subject implies not(canConfirmGuidedNamedPage(w, pageCheck, by))
pure def lawOtherOwnersCannotAdvanceAPlan(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  report.owner != w.plan.owner implies not(canConfirmGuided(w, report, by))
pure def lawOldCallbacksCannotAdvanceAPlan(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  report.version != w.assistant.workVersion implies not(canConfirmGuided(w, report, by))
pure def lawPausedPlanCannotAdvance(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  w.assistant.activity == A::Paused implies not(canConfirmGuided(w, report, by))
pure def lawCommitmentCannotUsePlanReceipt(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  w.commitmentTask != "" implies not(canConfirmGuided(w, report, by))
pure val sampleStep: GuidedStep = SurfaceOutcome({ surface: S::Home, subject: "appointment", outcome: "Read the appointment" })
pure val sampleSearchStep: GuidedStep = SearchPublicSite({ query: "green tea", origin: "https://utility.example", tabId: 1 })
pure val requestValues = Set(
  { owner: "owner", task: "task", goal: "Read my appointment", steps: List(sampleStep) },
  { owner: "tablet", task: "read", goal: "Find Support", steps: List(ReachNamedPage({ subject: "Support" })) },
  { owner: "owner", task: "task", goal: "Search for green tea", steps: List(sampleSearchStep) })
pure val sampleReport: GuidedObservation = {
  owner: "owner", task: "task", version: 1, deviceVersion: 1, browserRevision: 0,
  step: sampleStep, sourceKey: "appointment-id", evidence: "appointment-receipt"
}
pure val namedReport = { ...sampleReport, step: ReachNamedPage({ subject: "Support" }), sourceKey: "help-page", evidence: "Support" }
pure val samplePageCheck: GuidedNamedPageCheck = {
  report: namedReport, documentId: "help-document", loadVersion: 2, url: "https://example.org/help", heading: "Support"
}
pure val reportValues = Set(sampleReport, { ...sampleReport, deviceVersion: 2 }, { ...sampleReport, deviceVersion: 5 }, namedReport,
  { ...sampleReport, deviceVersion: 7, browserRevision: 5, step: ReadBrowser, sourceKey: "current-page", evidence: "Utility website" },
  { ...sampleReport, version: 9, deviceVersion: 11, browserRevision: 5, step: SaveMailAppointment, sourceKey: "saved", evidence: "Saved Visit" })
pure val pageCheckValues = Set(samplePageCheck, { ...samplePageCheck, heading: "Home" },
  { ...samplePageCheck, report: { ...namedReport, owner: "tablet", task: "read", version: 4, deviceVersion: 7,
      browserRevision: 5, step: ReachNamedPage({ subject: "Help" }), evidence: "Help" },
    loadVersion: 4, url: "https://utility.example/help", heading: "Help" })
pure val sampleSortUrl = "https://utility.example/coats"
pure val exampleSortLoading = B::navigate(initial.browser, sampleSortUrl)
pure val exampleSortBrowser =
  B::finishPageLoad(exampleSortLoading, 1, B::activeTab(exampleSortLoading).loadVersion, B::Loaded, true, sampleSortUrl)
pure val exampleSortDevice =
  S::setObservationPermission(S::openSurface(S::finishStartup(initial.device, true), S::Browser), true)
pure val exampleSortAssistant =
  A::beginTask(A::open(initial.assistant, C::ConversationUser), "task", "List products from Winter coats category by ascending price", C::ConversationUser)
pure val sampleSortStep: GuidedStep =
  SortPublicListing({ subject: "Winter coats", origin: "https://utility.example", tabId: 1, direction: PriceAscending })
pure val examplePublicSort: Workspace = {
  ...initial, assistant: exampleSortAssistant, browser: exampleSortBrowser, device: exampleSortDevice,
  plan: { ...emptyPlan, owner: "owner", steps: List(sampleSortStep), openingBrowser: 0, originalAsk: "List products from Winter coats category by ascending price" }
}
pure val sampleSortCheck: GuidedSortCheck = {
  report: { ...sampleReport, step: sampleSortStep, version: examplePublicSort.assistant.workVersion,
    deviceVersion: examplePublicSort.device.contextVersion, browserRevision: examplePublicSort.browser.revision,
    sourceKey: "sorted-document", evidence: "Winter coats sorted by ascending price." },
  documentId: "sorted-document", loadVersion: B::activeTab(examplePublicSort.browser).loadVersion,
  url: sampleSortUrl, origin: "https://utility.example", tabId: 1, category: "Winter coats", direction: PriceAscending
}
pure val sortCheckValues = Set(sampleSortCheck, { ...sampleSortCheck, category: "Rain coats" },
  { ...sampleSortCheck, direction: PriceDescending }, { ...sampleSortCheck, tabId: 2 })
pure def lawPublicSortExampleIsAdmitted(by: WorkspaceActor): bool =
  by == Host implies canConfirmGuidedPublicSort(examplePublicSort, sampleSortCheck, by)
pure val exampleSortNameDevice = S::setReasoningAvailability(S::setConnectivity(exampleSortDevice, S::Online), true)
pure val exampleSortName: GuidedNameCorrection = {
  owner: "owner", task: "task", version: exampleSortAssistant.workVersion, generation: exampleSortAssistant.conversation.generation,
  deviceVersion: exampleSortNameDevice.contextVersion, browserRevision: exampleSortBrowser.revision, stepIndex: 0,
  loadVersion: B::activeTab(exampleSortBrowser).loadVersion, documentId: "sorted-document", url: sampleSortUrl, href: sampleSortUrl,
  original: "Winter coats", label: "Winter jackets",
  witness: LocatedSortCategory({ domRevision: 1, origin: "https://utility.example", direction: PriceAscending })
}
pure def lawSortNameCorrectionExampleIsCurrent(by: WorkspaceActor): bool = {
  val ready: Workspace = { ...examplePublicSort, device: exampleSortNameDevice }
  val offered = offerGuidedNameCorrection(ready, exampleSortName, Host)
  by == Person implies canOfferGuidedNameCorrection(ready, exampleSortName, Host) and
    canConfirmGuidedNameCorrection(offered, exampleSortName, by) and
    not(canConfirmGuidedNameCorrection(offered, exampleSortName, Host)) and
    not(canConfirmGuidedNameCorrection(followWebsite(offered, aPermissionWaits, Host), exampleSortName, by)) and
    not(canConfirmGuidedNameCorrection(offered, { ...exampleSortName, owner: "another-owner" }, by)) and
    not(canOfferGuidedNameCorrection(ready, { ...exampleSortName, witness: LocatedSortCategory({
      domRevision: 1, origin: "https://other.example", direction: PriceAscending }) }, Host)) and
    not(canOfferGuidedNameCorrection(ready, { ...exampleSortName, witness: LocatedSortCategory({
      domRevision: 1, origin: "https://utility.example", direction: PriceDescending }) }, Host))
}
pure def sometimesGuidedGoalIsObserved(w: Workspace): bool =
  w.plan.owner != "" and w.plan.receipts.length() > 0 and w.assistant.outcome == A::Completed

pure val eval_witness_canConfirmGuidedNamedPage = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the account", steps: List(ReachNamedPage({ subject: "Support" })) },
    Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("resume", Person),
  ("setGuidedLink", { task: "task", version: 3, generation: 4, deviceVersion: 7, browserRevision: 3, stepIndex: 0,
    url: "https://utility.example/help" }, Host),
  ("confirmGuidedNamedPage", { ...samplePageCheck, report: { ...namedReport, deviceVersion: 7, browserRevision: 3, version: 3,
    sourceKey: "help" }, url: "https://utility.example/help" }, Host)
)
pure val eval_witness_canConfirmGuidedPublicSort = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the account", steps: List(sampleSortStep) }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("resume", Person),
  ("confirmGuidedPublicSort", { ...sampleSortCheck, report: { ...sampleSortCheck.report, deviceVersion: 7, browserRevision: 3,
    version: 3, evidence: "sorted" }, loadVersion: 2, url: "https://utility.example/help" }, Host)
)
```

### The person searches the reviewed site and Grace checks that exact query

When the person asks to search the secure site currently open, Grace can offer
the complete query from their words. The review shows the query and site.
Grace asks the person to use the site's own search and then choose Check search
results. Grace does not type, submit or rank links for this step. The check
needs a fresh loaded document in the reviewed tab on the reviewed origin. Two local readings,
bracketed by observations of that same document and address, must find the
same visible results heading outside forms, inputs and links. The heading must
name the exact query after its search-results label. A private form,
unrecognized input, covering blocker, wrong query or changed observation leaves
the step open. An untouched newsletter opt-in and an idle recognized search
box can remain beside the results. Grace uses only the heading as query evidence.
The result is accepted only through this search check for the active reviewed
step. The stored receipt describes the confirmed query and never stores the
results address or other page content.
No search check counts while a website's question holds the person.

```quint
pure def isPublicSearch(guidedStep: GuidedStep): bool = match guidedStep {
  | SearchPublicSite(_) => true
  | _ => false
}
pure def canConfirmGuidedSearch(w: Workspace, searchCheck: GuidedSearchCheck, by: WorkspaceActor): bool =
  val tab = B::activeTab(w.browser)
  val searchedStep = searchCheck.report.step
  guidedObservationCurrent(w, searchCheck.report, by) and searchCheck.documentId != "" and
  tab.load == B::Loaded and tab.secure and searchCheck.url != "" and searchCheck.url == B::tabUrl(tab) and
  searchCheck.loadVersion == tab.loadVersion and publicResultLoad(w.plan, searchCheck.loadVersion, searchCheck.documentId) and
  match searchedStep {
    | SearchPublicSite(target) => target.origin == searchCheck.origin and target.query == searchCheck.query and target.tabId == tab.id
    | _ => false
  }
pure def confirmGuidedSearch(w: Workspace, searchCheck: GuidedSearchCheck, by: WorkspaceActor): Workspace =
  confirmGuided(w, searchCheck.report, by)
pure def lawSearchNeedsItsOwnObservation(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  isPublicSearch(report.step) implies not(canConfirmGuided(w, report, by))
pure def lawWrongSearchCannotFinish(w: Workspace, searchCheck: GuidedSearchCheck, by: WorkspaceActor): bool =
  val searchedStep = searchCheck.report.step
  val mismatch = match searchedStep {
    | SearchPublicSite(target) => target.origin != searchCheck.origin or target.query != searchCheck.query or target.tabId != B::activeTab(w.browser).id
    | _ => true
  }
  mismatch implies not(canConfirmGuidedSearch(w, searchCheck, by))
pure val sampleSearchCheck: GuidedSearchCheck = {
  report: { ...sampleReport, step: sampleSearchStep, version: 3, deviceVersion: 3, browserRevision: 4,
    sourceKey: "search-document", evidence: "Search results for green tea." },
  documentId: "search-document", loadVersion: 3, url: "https://utility.example/search?q=green+tea", origin: "https://utility.example", query: "green tea"
}
pure val searchCheckValues = Set(sampleSearchCheck, { ...sampleSearchCheck, query: "black tea" },
  { ...sampleSearchCheck, origin: "https://other.example" })

pure val eval_witness_canConfirmGuidedSearch = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the account", steps: List(sampleSearchStep) }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("resume", Person),
  ("confirmGuidedSearch", { ...sampleSearchCheck, report: { ...sampleSearchCheck.report, deviceVersion: 7, browserRevision: 3,
    evidence: "searched" }, loadVersion: 2, url: "https://utility.example/help" }, Host)
)
```

### The latest matching record must be selected on its collection and verified on arrival

For a request such as opening the latest completed order or reading the latest
paid invoice, the reviewed Browser step shows the requested collection and
status. Both come from one ranked record phrase in the request. Grace selects
locally in the active tab and accounts for every distinct record in the
site’s reported total. A private collection and detail must identify the same
site account. A public collection and detail must both be visibly public.
Grace binds the unique latest match and the fresh collection to the active
step. The person follows the highlight, then chooses Resume. Only that
direct visit and its single pause and resume can carry the selection forward.
Grace checks the new document’s address and independently visible identity.
A regular browser check cannot confirm this step. When Grace identifies a
private form, a page that permits only public links, or a problem verifying
the account, dates or completeness, she explains that limitation and gives
the person a next step on the website. If she cannot verify the collection
itself, she says so. On a page that permits only public links, she tells the person
to look for the reviewed status on every page and compare the matching records’
full dates. These refusals leave the step unfinished.

The source and detail evidence stays local, including the link, dates and
provider identifiers. The reviewed checkpoint retains the collection and
status from the request and, after confirmation, a generic receipt with an
opaque reference. An interrupted selection needs a new collection observation
after resuming.
No record is selected or confirmed while a website's question holds the person.

```quint
type RecordDatePick = { seen: int, index: int, ties: int }
pure def pickLatestRecordDate(dates: List[int]): RecordDatePick =
  val latest = dates.foldl(dates.nthOr(0, 0), (top, date) => if (date > top) date else top)
  dates.foldl({ seen: 0, index: -1, ties: 0 }, (pick, date) => {
    seen: pick.seen + 1,
    index: if (date == latest) pick.seen else pick.index,
    ties: if (date == latest) pick.ties + 1 else pick.ties
  })
pure def uniqueLatestRecordIndex(dates: List[int]): int =
  val pick = pickLatestRecordDate(dates)
  if (pick.ties == 1) pick.index else -1
pure def lawTiedOrAbsentLatestDateCannotSelect(dates: List[int]): bool =
  pickLatestRecordDate(dates).ties != 1 implies uniqueLatestRecordIndex(dates) == -1
pure val recordReceiptText = "Checked the latest matching record."
pure def isLatestRecord(guidedStep: GuidedStep): bool = match guidedStep {
  | ReadLatestRecord(_) => true
  | _ => false
}
pure def canStageGuidedRecord(w: Workspace, selection: GuidedRecordSelection, by: WorkspaceActor): bool =
  val tab = B::activeTab(w.browser)
  val report = { owner: selection.owner, task: selection.task, version: selection.version,
    deviceVersion: selection.deviceVersion, browserRevision: selection.browserRevision, step: nextOutcome(w.plan),
    sourceKey: selection.key, evidence: recordReceiptText }
  isLatestRecord(report.step) and guidedObservationCurrent(w, report, by) and
  selection.generation == w.assistant.conversation.generation and selection.stepIndex == w.plan.receipts.length() and
  selection.tabId == tab.id and selection.loadVersion == tab.loadVersion and tab.load == B::Loaded and tab.secure and
  selection.documentId != "" and selection.domRevision >= 0 and selection.matches == 1 and
  selection.coverage.total > 0 and selection.coverage.observed == selection.coverage.total and not(heldByWebsite(w))
pure def stageGuidedRecord(w: Workspace, selection: GuidedRecordSelection, by: WorkspaceActor): Workspace =
  { ...w, plan: { ...w.plan, recordSelection: StagedGuidedRecord({ selection: selection }) } }
pure def guidedRecordReceipt(w: Workspace): GuidedReceipt =
  val recordSelection = w.plan.recordSelection
  val key = match recordSelection {
    | NoGuidedRecordSelection => ""
    | StagedGuidedRecord(bound) => bound.selection.key
  }
  { sourceKey: key, evidence: recordReceiptText }
pure def guidedRecordBindingMatches(w: Workspace, selection: GuidedRecordSelection, recordCheck: GuidedRecordCheck): bool =
  val tab = B::activeTab(w.browser)
  val report = recordCheck.report
  recordCheck.key == selection.key and recordCheck.tabId == selection.tabId and tab.id == selection.tabId and
  selection.owner == report.owner and selection.task == report.task and selection.version + 2 == report.version and
  w.assistant.activity == A::Rechecking and selection.generation + 1 == w.assistant.conversation.generation and
  selection.stepIndex == w.plan.receipts.length() and
  selection.deviceVersion == report.deviceVersion and report.browserRevision == selection.browserRevision + 2 and
  tab.load == B::Loaded and tab.secure and recordCheck.loadVersion == tab.loadVersion and
  recordCheck.loadVersion == selection.browserRevision + 1 and recordCheck.loadVersion > selection.loadVersion and
  recordCheck.documentId != "" and recordCheck.documentId != selection.documentId
pure def canConfirmGuidedRecord(w: Workspace, recordCheck: GuidedRecordCheck, by: WorkspaceActor): bool =
  val report = recordCheck.report
  val receipt = guidedRecordReceipt(w)
  val recordSelection = w.plan.recordSelection
  isLatestRecord(report.step) and guidedObservationCurrent(w, report, by) and
  report.sourceKey == receipt.sourceKey and report.evidence == receipt.evidence and
  match recordSelection {
    | NoGuidedRecordSelection => false
    | StagedGuidedRecord(bound) => guidedRecordBindingMatches(w, bound.selection, recordCheck)
  }
pure def confirmGuidedRecord(w: Workspace, recordCheck: GuidedRecordCheck, by: WorkspaceActor): Workspace =
  confirmGuided(w, recordCheck.report, by)
pure def lawARecordDoesNotBindAPublicLink(w: Workspace, link: GuidedLink, by: WorkspaceActor): bool =
  isLatestRecord(nextOutcome(w.plan)) implies not(canSetGuidedLink(w, link, by))
pure def lawARecordNeedsItsOwnObservation(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  isLatestRecord(report.step) implies not(canConfirmGuided(w, report, by))
pure def lawARecordCheckRequiresASelection(w: Workspace, recordCheck: GuidedRecordCheck, by: WorkspaceActor): bool =
  w.plan.recordSelection == NoGuidedRecordSelection implies not(canConfirmGuidedRecord(w, recordCheck, by))
pure def lawARecordCheckNeedsTheSelectedKey(w: Workspace, recordCheck: GuidedRecordCheck, by: WorkspaceActor): bool =
  recordCheck.key != guidedRecordReceipt(w).sourceKey implies not(canConfirmGuidedRecord(w, recordCheck, by))
pure def lawARecordCheckKeepsItsReceiptPrivate(w: Workspace, recordCheck: GuidedRecordCheck, by: WorkspaceActor): bool =
  recordCheck.report.evidence != recordReceiptText implies not(canConfirmGuidedRecord(w, recordCheck, by))
pure def lawAStagedRecordDoesNotChangeTheCheckpoint(w: Workspace, selection: GuidedRecordSelection, by: WorkspaceActor): bool =
  guidedCheckpoint(stageGuidedRecord(w, selection, by)) == guidedCheckpoint(w)
pure def lawIncompleteRecordCollectionsCannotBeStaged(w: Workspace, selection: GuidedRecordSelection, by: WorkspaceActor): bool =
  selection.coverage.observed != selection.coverage.total implies not(canStageGuidedRecord(w, selection, by))
pure def lawAmbiguousRecordsCannotBeStaged(w: Workspace, selection: GuidedRecordSelection, by: WorkspaceActor): bool =
  selection.matches != 1 implies not(canStageGuidedRecord(w, selection, by))
pure val sampleGuidedRecordSelection: GuidedRecordSelection = {
  owner: "tablet", task: "read", version: 1, generation: 2, deviceVersion: 2, browserRevision: 1,
  stepIndex: 0, tabId: 1, loadVersion: 1, documentId: "collection-document", domRevision: 0,
  key: "record-binding", coverage: { observed: 3, total: 3 }, matches: 1
}
pure val selectionValues = Set(sampleGuidedRecordSelection,
  { ...sampleGuidedRecordSelection, coverage: { observed: 2, total: 3 } },
  { ...sampleGuidedRecordSelection, matches: 2 })
pure val sampleGuidedRecordCheck: GuidedRecordCheck = {
  report: { ...sampleReport, owner: "tablet", task: "read", version: 3, deviceVersion: 2, browserRevision: 3,
    step: ReadLatestRecord({ collection: "order", status: "completed" }), sourceKey: "record-binding", evidence: recordReceiptText },
  key: "record-binding", tabId: 1, documentId: "detail-document", loadVersion: 2
}
pure val recordCheckValues = Set(sampleGuidedRecordCheck,
  { ...sampleGuidedRecordCheck, key: "stale-binding" },
  { ...sampleGuidedRecordCheck, documentId: "collection-document" })

pure val eval_witness_canConfirmGuidedRecord = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the account", steps: List(ReadLatestRecord({ collection: "order",
    status: "completed" })) }, Person),
  ("changePage", BC::Navigate({ url: "https://utility.example/help" }), Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example/help" }, Host),
  ("resume", Person),
  ("stageGuidedRecord", { ...sampleGuidedRecordSelection, owner: "owner", task: "task", version: 3, generation: 4, deviceVersion: 7,
    browserRevision: 3, loadVersion: 2 }, Host),
  ("changePage", BC::Navigate({ url: "https://utility.example/detail" }), Person),
  ("receiveLoad", { id: 1, version: 4, result: B::Loaded, secure: true, endedAt: "https://utility.example/detail" }, Host),
  ("resume", Person),
  ("confirmGuidedRecord", { ...sampleGuidedRecordCheck, report: { ...sampleGuidedRecordCheck.report, owner: "owner", task: "task",
    deviceVersion: 7, browserRevision: 5, version: 5 }, loadVersion: 4 }, Host)
)
```

### A calendar save must come from the selected email and a separately approved write

Checking a selected open email requires a current observation of that
message. A read-only plan can accept the current hosted Gmail selection
with its owner, message identity and version. A plan that saves an
appointment needs the device mail binding for its selected email and
account. A generic observation cannot finish either email step. Starting
the plan cannot write. The calendar's separate
approved proposal is still what authorizes saving the exact appointment.
The provider must return the saved occurrence and a fresh read must find
those exact approved details under the same account. The host may retain
the adopted occurrence during a surface switch. Checking the matching
saved occurrence can retry the read and advance the resumed plan. A calendar feed item,
wrong source, or unsaved appointment cannot count as a save.
No email is recorded or rebound and no calendar approval, save or reconciliation is taken while a website's question holds the person.

```quint
pure def allowsManagedGuidedReading(plan: GuidedPlan): bool =
  not(plan.steps.some(guidedStep => isAppointmentSave(guidedStep)))
pure def canConfirmGuidedMail(w: Workspace, mailConfirmation: GuidedMailConfirmation, by: WorkspaceActor): bool = {
  val selection = mailConfirmation.selection
  mailConfirmation.report.step == ReadMail and guidedObservationCurrent(w, mailConfirmation.report, by) and
  (match selection {
    | DeviceGuidedMail(x) => x.mail.account > 0 and x.mail.owner != "" and x.mail.address != "" and x.mail.ref != "" and
        x.mail.generation >= 0 and x.mail.revision >= 0
    | ManagedGuidedMail(x) => allowsManagedGuidedReading(w.plan) and
        x.owner == w.plan.owner and x.ref != "" and x.version != ""
  })
}
pure def lawMailNeedsItsOwnObservation(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  report.step == ReadMail implies not(canConfirmGuided(w, report, by))
pure def confirmGuidedMail(w: Workspace, mailConfirmation: GuidedMailConfirmation, by: WorkspaceActor): Workspace = {
  val after = confirmGuided(w, mailConfirmation.report, by)
  val selection = mailConfirmation.selection
  match selection {
    | DeviceGuidedMail(x) => { ...after, plan: { ...after.plan, mail: x.mail } }
    | ManagedGuidedMail(_) => after
  }
}
pure def lawManagedMailNeedsItsOwnerAndCannotAuthorizeCalendar(w: Workspace, mailConfirmation: GuidedMailConfirmation, by: WorkspaceActor): bool = {
  val selection = mailConfirmation.selection
  val after = confirmGuidedMail(w, mailConfirmation, by)
  match selection {
    | ManagedGuidedMail(x) => canConfirmGuidedMail(w, mailConfirmation, by) implies
        (x.owner == w.plan.owner and x.ref != "" and x.version != "" and allowsManagedGuidedReading(w.plan) and after.plan.mail == w.plan.mail)
    | DeviceGuidedMail(_) => true
  }
}
pure def guidedSavePending(w: Workspace): bool =
  hasNext(w.plan) and isAppointmentSave(nextOutcome(w.plan)) and
  w.execution.phase == X::Idle and w.commitmentTask == "" and w.plan.saveRecovery == GuidedSaveUntouched
type PriorGuidedMail = { index: int, digest: str }
pure def priorGuidedMail(plan: GuidedPlan): PriorGuidedMail =
  plan.receipts.foldl({ index: 0, digest: "" }, (prior, receipt) => {
    index: prior.index + 1,
    digest: if (plan.steps.nthOr(prior.index, noGuidedStep) == ReadMail) receipt.sourceKey else prior.digest
  })
pure def canRebindGuidedMail(w: Workspace, mailCheck: GuidedMailCheck, by: WorkspaceActor): bool =
  val report = mailCheck.report
  val mail = mailCheck.mail
  by == Host and guidedSavePending(w) and not(privateSurfaceActive(w)) and
  w.plan.mail == noGuidedMail and w.device.surface == S::Email and w.device.readiness == S::Ready and
  A::isVisible(w.assistant) and w.assistant.activity == A::Rechecking and w.assistant.replacementId == "" and
  w.assistant.conversation.turn == C::Ready and not(w.assistant.conversation.question) and
  report.owner == w.plan.owner and report.task == w.assistant.taskId and report.version == w.assistant.workVersion and
  report.deviceVersion == w.device.contextVersion and report.browserRevision == w.browser.revision and report.step == ReadMail and
  report.sourceKey != "" and report.sourceKey == priorGuidedMail(w.plan).digest and report.evidence != "" and
  mail.account > 0 and mail.owner != "" and mail.address != "" and mail.ref != "" and
  mail.generation >= 0 and mail.revision >= 0 and not(heldByWebsite(w))
pure def rebindGuidedMail(w: Workspace, mailCheck: GuidedMailCheck, by: WorkspaceActor): Workspace =
  { ...w, plan: { ...w.plan, mail: mailCheck.mail } }
pure def canReconcileGuidedSave(w: Workspace, recoveryCheck: GuidedSaveRecoveryCheck, by: WorkspaceActor): bool =
  val saved = recoveryCheck.saved
  guidedReadContextCurrent(w, recoveryCheck.report, by) and isAppointmentSave(recoveryCheck.report.step) and
  w.assistant.activity == A::Rechecking and saved.occurrence != "" and saved.detailsDigest != "" and
  w.plan.saveRecovery == GuidedSaveReconcile({ occurrence: saved.occurrence, owner: saved.owner, calendar: saved.calendar, mailDigest: saved.mailDigest, detailsDigest: saved.detailsDigest })
pure def reconcileGuidedSave(w: Workspace, recoveryCheck: GuidedSaveRecoveryCheck, by: WorkspaceActor): Workspace =
  confirmGuided(w, recoveryCheck.report, by)
pure def lawRecoveredSaveNeedsItsExactReadBack(w: Workspace, recoveryCheck: GuidedSaveRecoveryCheck, by: WorkspaceActor): bool =
  val saved = recoveryCheck.saved
  val sameSaved = w.plan.saveRecovery == GuidedSaveReconcile({
    occurrence: saved.occurrence, owner: saved.owner, calendar: saved.calendar, mailDigest: saved.mailDigest, detailsDigest: saved.detailsDigest
  })
  not(saved.occurrence != "" and saved.detailsDigest != "" and sameSaved) implies not(canReconcileGuidedSave(w, recoveryCheck, by))
pure def canExpectGuidedCalendar(w: Workspace, approval: GuidedCalendarApproval, by: WorkspaceActor): bool =
  by == Host and guidedSavePending(w) and w.plan.savedOccurrence == "" and
  approval.task == w.assistant.taskId and approval.account == w.plan.mail.account and approval.account > 0 and
  approval.owner == w.plan.mail.address and approval.sourceRef == w.plan.mail.ref and approval.sourceRef != "" and
  approval.calendar != "" and approval.provisional != "" and approval.proposal > w.plan.calendarApproval.proposal and
  approval.title != "" and approval.ends > approval.starts and approval.timezone != "" and approval.detailsDigest != "" and not(heldByWebsite(w))
pure def expectGuidedCalendar(w: Workspace, approval: GuidedCalendarApproval, by: WorkspaceActor): Workspace =
  { ...w, plan: { ...w.plan, calendarApproval: approval } }
pure def canObserveGuidedCalendar(w: Workspace, saved: GuidedCalendarReadback, by: WorkspaceActor): bool =
  by == Host and guidedSavePending(w) and
  saved.approval == w.plan.calendarApproval and saved.approval.proposal >= 0 and
  saved.approval.task == w.assistant.taskId and saved.occurrence != "" and
  ((w.plan.savedOccurrence == "" and saved.evidence == "") or
    (w.plan.savedOccurrence == saved.occurrence and w.plan.savedEvidence == "" and saved.evidence != "")) and not(heldByWebsite(w))
pure def observeGuidedCalendar(w: Workspace, saved: GuidedCalendarReadback, by: WorkspaceActor): Workspace =
  { ...w, plan: { ...w.plan, savedOccurrence: saved.occurrence, savedEvidence: saved.evidence } }
pure def lawUncertainGuidedSaveCannotAuthorizeAnotherWrite(w: Workspace, approval: GuidedCalendarApproval, by: WorkspaceActor): bool =
  (hasNext(w.plan) and w.plan.saveRecovery != GuidedSaveUntouched) implies
    not(canExpectGuidedCalendar(w, approval, by)) and
    (not(hasRecoveredSaveReference(w.plan.saveRecovery)) implies not(canResume(w, by)))
pure def lawOtherMailCannotBindAGuidedCalendar(w: Workspace, approval: GuidedCalendarApproval, by: WorkspaceActor): bool =
  (approval.sourceRef != w.plan.mail.ref or approval.account != w.plan.mail.account) implies
    not(canExpectGuidedCalendar(w, approval, by))
pure def lawMissingSaveCannotConfirmCalendar(w: Workspace, report: GuidedObservation, by: WorkspaceActor): bool =
  (isAppointmentSave(report.step) and (w.plan.savedOccurrence == "" or w.plan.savedEvidence == "")) implies not(canConfirmGuided(w, report, by))
pure val guidedMailSample: GuidedMail = { ...noGuidedMail, account: 1, owner: "tablet", address: "mail", ref: "invite", version: "test" }
pure val mailCheckValues = Set(
  { report: sampleReport, mail: guidedMailSample },
  { report: { ...sampleReport, version: 5, deviceVersion: 9, browserRevision: 5, step: ReadMail,
    sourceKey: "selected-mail", evidence: "Open message: Clinic appointment" }, mail: guidedMailSample },
  { report: { owner: "tablet", task: "recovered", version: 7, deviceVersion: 2, browserRevision: 0,
    step: ReadMail, sourceKey: "prior-mail", evidence: "The appointment is Thursday." }, mail: guidedMailSample },
  { report: { owner: "tablet", task: "recovered", version: 6, deviceVersion: 2, browserRevision: 0,
    step: ReadMail, sourceKey: "prior-mail", evidence: "The appointment is Thursday." }, mail: guidedMailSample })
pure val managedMailConfirmation: GuidedMailConfirmation = {
  report: { ...sampleReport, deviceVersion: 2, step: ReadMail, sourceKey: "managed-mail", evidence: "Open message: Clinic" },
  selection: ManagedGuidedMail({ owner: "owner", ref: "clinic-message", version: "current" })
}
pure val mailConfirmationValues = mailCheckValues.map(check => { report: check.report, selection: DeviceGuidedMail({ mail: check.mail }) })
  .union(Set(managedMailConfirmation, { ...managedMailConfirmation, selection: ManagedGuidedMail({ owner: "other", ref: "clinic-message", version: "current" }) }))
pure val eval_witness_canConfirmGuidedMail = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Email, Person),
  ("openGrace", Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read my email", steps: List(ReadMail) }, Person),
  ("confirmGuidedMail", managedMailConfirmation, Host)
)
pure val weight_restoreGuided = 6
pure val weight_rebindGuidedMail = 8
pure val weight_reconcileGuidedSave = 8
pure val recoveredSaveReport: GuidedObservation = { owner: "tablet", task: "recovered", version: 7, deviceVersion: 2,
  browserRevision: 0, step: SaveMailAppointment, sourceKey: "saved-appointment", evidence: "Saved appointment: Visit" }
pure val recoveredSaveRef: GuidedSaveReference = { occurrence: "prior-save", owner: "mail", calendar: "primary", mailDigest: "prior-mail", detailsDigest: "approved-details" }
pure val recoveryCheckValues = Set(
  { report: recoveredSaveReport, saved: recoveredSaveRef },
  { report: { ...recoveredSaveReport, version: 6 }, saved: recoveredSaveRef },
  { report: recoveredSaveReport, saved: { ...recoveredSaveRef, detailsDigest: "edited-details" } },
  { report: recoveredSaveReport, saved: { ...recoveredSaveRef, owner: "other" } })
pure val approvalValues = Set({ ...noGuidedApproval, task: "task", account: 1, owner: "mail", calendar: "primary",
  sourceRef: "invite", provisional: "draft", proposal: 1, title: "Visit", starts: 1, ends: 2, timezone: "UTC", detailsDigest: "approved-details" })
pure val savedValues = approvalValues.map(approval => { approval: approval, occurrence: "saved", evidence: "" })
  .union(approvalValues.map(approval => { approval: approval, occurrence: "saved", evidence: "Saved Visit" }))

pure val eval_witness_canObserveGuidedCalendar = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Email, Person),
  ("openGrace", Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the appointment", steps: List(ReadMail, SaveMailAppointment) }, Person),
  ("confirmGuidedMail", { report: { ...sampleReport, deviceVersion: 2, step: ReadMail, sourceKey: "prior-mail",
    evidence: "The appointment is Thursday." }, selection: DeviceGuidedMail({ mail: guidedMailSample }) }, Host),
  ("expectGuidedCalendar", { ...noGuidedApproval, task: "task", account: 1, owner: "mail", calendar: "primary", sourceRef: "invite",
    provisional: "draft", proposal: 1, title: "Visit", starts: 1, ends: 2, timezone: "UTC", detailsDigest: "approved-details" }, Host),
  ("observeGuidedCalendar", { approval: { ...noGuidedApproval, task: "task", account: 1, owner: "mail", calendar: "primary",
    sourceRef: "invite", provisional: "draft", proposal: 1, title: "Visit", starts: 1, ends: 2, timezone: "UTC",
    detailsDigest: "approved-details" }, occurrence: "saved", evidence: "" }, Host)
)
pure val eval_witness_canRebindGuidedMail = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Email, Person),
  ("restoreGuided", { owner: "tablet", checkpoint: { ...guidedCheckpointSample, request: { ...guidedCheckpointSample.request,
    steps: List(ReadMail, SaveMailAppointment) } } }, Store),
  ("openGrace", Person),
  ("resume", Person),
  ("rebindGuidedMail", { report: { ...recoveredSaveReport, version: 6, step: ReadMail, sourceKey: "prior-mail",
    evidence: "The appointment is Thursday." }, mail: guidedMailSample }, Host)
)
pure val eval_witness_canReconcileGuidedSave = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("visit", S::Calendar, Person),
  ("restoreGuided", { owner: "tablet", checkpoint: { ...guidedCheckpointSample, request: { ...guidedCheckpointSample.request,
    steps: List(ReadMail, SaveMailAppointment) }, save: GuidedSaveReconcile(recoveredSaveRef) } }, Store),
  ("openGrace", Person),
  ("resume", Person),
  ("reconcileGuidedSave", { report: { ...recoveredSaveReport, version: 6 }, saved: recoveredSaveRef }, Host)
)
```

## Story: Tap the website's button myself, and keep what may have happened

> As Margaret paying a bill, I want Grace to read back what the website's
> review shows, ask whether it looks right and point at its button, so that
> only my own tap sends it. Home, Close, Sleep and moving to another page take
> back her pointing, while what may already have happened is kept.

### The active bill is bound to the observed owner and origin once

Selecting a different bill retains the old aggregate in the inactive registry
and selects its existing record or creates a previously unseen identity.
Reopening the same bill retrieves its existing durable attempt. Browser tasks
on any provider remain available while previous uncertain attempts are retained.
Discovered by a guarded trace: a true account-match flag and verified origin
alone let two accounts at the same provider pass the same observation. The
opaque account in the bill key must match the verified account in current
browser evidence before attaching the bill or advancing its payment flow.
Leaving that account revokes readiness while the durable record remains.
An active bill never moves to another website: a page at any other origin
can neither attach the bill nor advance its payment flow.
`commitmentTask` is a link to the assistant-owned task, not another task state.
An explicit bill selection attaches the existing record to a new task; an
old payment result cannot silently finish an unrelated later conversation.
The future storage adapter validates and decodes that record before creating
its owning machine; event input cannot assign an arbitrary payment state.
No review is recorded while a website's question holds the person.

```quint
pure def canBindCommitment(w: Workspace, key: T::Subject, by: WorkspaceActor): bool =
  by == Person and mayAssist(w) and observationIsCurrent(w) and w.execution.phase == X::Observed and
  w.execution.originVerified and w.execution.redactionReady and not(w.execution.privateInput) and
  key.owner == w.execution.owner and key.origin == w.execution.origin and key.account == w.execution.matchedAccount and
  w.commitmentTask == "" and T::validKey(key)
pure def lawMismatchedAccountCannotBindCommitment(w: Workspace, key: T::Subject, by: WorkspaceActor): bool =
  key.account != w.execution.matchedAccount implies not(canBindCommitment(w, key, by))
pure def lawMismatchedAccountCannotAdvanceCommitment(w: Workspace): bool =
  (w.execution.matchedAccount == "" or w.execution.matchedAccount != w.commitment.key.account) implies
    not(currentCommitmentContext(w))
pure def lawAnActiveBillCannotMoveToAnotherOrigin(w: Workspace, key: T::Subject, by: WorkspaceActor): bool =
  (key.origin != w.execution.origin implies not(canBindCommitment(w, key, by))) and
  (w.commitment.key.origin != w.execution.origin implies not(currentCommitmentContext(w)))
pure def bindCommitment(w: Workspace, key: T::Subject, by: WorkspaceActor): Workspace =
  val existing = if (w.commitment.stage != CM::Empty and w.commitment.key == key) w.commitment
    else storedCommitment(key, w.otherCommitments)
  val others = w.otherCommitments.select(p => p.key != key)
  {
    ...w, commitmentTask: w.assistant.taskId,
    commitment: if (existing.stage == CM::Empty) CM::bind(CM::initial, key, T::Person)
      else if (CM::canResume(existing, T::Person)) CM::resume(existing, T::Person) else existing,
    otherCommitments: if (w.commitment.stage != CM::Empty and w.commitment.key != key)
      others.append(quietCommitment(w.commitment)) else others
  }
pure def canReviewCommitment(w: Workspace, currentReview: CurrentReview, by: WorkspaceActor): bool =
  by == Host and currentCommitmentContext(w) and currentReview.deviceVersion == w.device.contextVersion and
  currentReview.browserRevision == w.browser.revision and currentReview.taskVersion == w.assistant.workVersion and
  CM::canReview(w.commitment, currentReview.review, T::Host) and not(heldByWebsite(w))
pure def reviewCommitment(w: Workspace, currentReview: CurrentReview, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::review(w.commitment, currentReview.review, T::Host)
}
pure def commitmentTokensMatch(w: Workspace, commitmentTokens: CommitmentTokens): bool =
  currentCommitmentContext(w) and commitmentTokens.deviceVersion == w.device.contextVersion and
  commitmentTokens.browserRevision == w.browser.revision and commitmentTokens.taskVersion == w.assistant.workVersion and
  commitmentTokens.revision == w.commitment.revision and commitmentTokens.attempt == w.commitment.attempt
```

### Review readback and durable journaling precede her yes

The host acknowledges finished readback of the exact review. Only the durable
store can acknowledge the unresolved window or report a write failure. A
failed write leaves a visible retryable save error and never lets Grace point
at the website's button. No readback is acknowledged while a website's
question holds the person.

```quint
pure def canReadBackCommitment(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): bool =
  by == Host and commitmentTokensMatch(w, commitmentTokens) and
  CM::canRecordReadBack(w.commitment, commitmentTokens.revision, T::Host) and not(heldByWebsite(w))
pure def readBackCommitment(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::recordReadBack(w.commitment, commitmentTokens.revision, T::Host)
}
pure def canJournalCommitment(w: Workspace, commitmentTokens: CommitmentTokens, succeeded: bool, by: WorkspaceActor): bool =
  by == Store and commitmentTokensMatch(w, commitmentTokens) and
  CM::canPersistWindow(w.commitment, commitmentTokens.revision, T::Store)
pure def journalCommitment(w: Workspace, commitmentTokens: CommitmentTokens, succeeded: bool, by: WorkspaceActor): Workspace = {
  ...w, commitment: if (succeeded) CM::persistWindow(w.commitment, commitmentTokens.revision, T::Store)
    else CM::windowSaveFailed(w.commitment, commitmentTokens.revision, T::Store)
}
```

### Whether Susan's OK is needed is checked for the saved window, and her answer is relayed to it

Once the window is saved the host reads the bill-pay guardrails'
`coSignRequired` for this attempt and records it in the
[commitment](./commitment.md), as needed or not, and records nothing when it
cannot read them; until then Margaret's yes to the read-back is not taken. The host records the request to Susan as
asked once the Companion's server acknowledges her Needs-you row, and
relays her Approve or Not now for this attempt. Each is taken only for the
current page, task, revision and attempt.

```quint
pure def canCheckSusansOk(w: Workspace, commitmentTokens: CommitmentTokens, coSignRequired: bool, by: WorkspaceActor): bool =
  by == Host and commitmentTokensMatch(w, commitmentTokens) and
  CM::canCheckOk(w.commitment, commitmentTokens.attempt, coSignRequired, T::Host)
pure def checkSusansOk(w: Workspace, commitmentTokens: CommitmentTokens, coSignRequired: bool, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::checkOk(w.commitment, commitmentTokens.attempt, coSignRequired, T::Host)
}
pure def canAskSusan(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): bool =
  by == Host and commitmentTokensMatch(w, commitmentTokens) and
  CM::canOkAsked(w.commitment, commitmentTokens.attempt, T::Host)
pure def askSusan(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::okAsked(w.commitment, commitmentTokens.attempt, T::Host)
}
pure def canReceiveSusansAnswer(w: Workspace, commitmentTokens: CommitmentTokens, approved: bool, by: WorkspaceActor): bool =
  by == Host and commitmentTokensMatch(w, commitmentTokens) and
  CM::canReceiveOk(w.commitment, commitmentTokens.attempt, approved, T::Host)
pure def receiveSusansAnswer(w: Workspace, commitmentTokens: CommitmentTokens, approved: bool, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::receiveOk(w.commitment, commitmentTokens.attempt, approved, T::Host)
}
pure def sometimesWaitingForSusansOk(w: Workspace): bool = w.commitment.stage == CM::Guarded and w.commitment.ok == CM::OkAsked
pure val eval_witness_sometimesWaitingForSusansOk = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, true, Host),
  ("askSusan", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host)
)
pure val eval_witness_canAskAboutPage = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
)
pure val eval_witness_canCheckSusansOk = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, true, Host)
)
pure val eval_witness_canAskSusan = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, true, Host),
  ("askSusan", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host)
)
pure val eval_witness_canConfirmCommitment = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, false, Host),
  ("confirmCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, false, Person)
)
pure val eval_witness_canReceiveSusansAnswer = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, true, Host),
  ("askSusan", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host),
  ("receiveSusansAnswer", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, true, Host)
)
```

### Her yes to the read-back lets Grace point at the website's own button, and submits nothing

After the read-back Grace asks "Does this all look right?". Margaret's own
tap on "Yes, that's right" for the exact current read-back, with nothing
corrected, while her task waits for this step and no website question holds
her, is recorded once and lets Grace point at the website's own final button
and say what it does. A spoken or typed yes does not count: anything she says
or types ends the open review, like every new message, and its terms are read
back again first. Her tap on that answer starts no submission, sends nothing to the website
and leaves the commitment where it was. While Susan's OK is needed and not
given, her yes still leaves the button unpointed
([commitment](./commitment.md)). Any correction, a late or partial answer,
or Grace's own voice cannot give it. Nothing Grace does submits a payment, a
booking, an order, a hire or an application.

```quint
pure def canConfirmCommitment(w: Workspace, commitmentTokens: CommitmentTokens, hasCorrection: bool, by: WorkspaceActor): bool =
  by == Person and w.assistant.activity == A::ReadyForStep and w.assistant.replacementId == "" and
  commitmentTokensMatch(w, commitmentTokens) and
  CM::canConfirmReadBack(w.commitment, commitmentTokens.revision, hasCorrection, T::Person) and not(heldByWebsite(w))
pure def confirmCommitment(w: Workspace, commitmentTokens: CommitmentTokens, hasCorrection: bool, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::confirmReadBack(w.commitment, commitmentTokens.revision, hasCorrection, T::Person),
  wake: W::cancel(w.wake, W::WakeUser)
}
pure def lawHerYesOnlyLetsGracePoint(w: Workspace, commitmentTokens: CommitmentTokens, hasCorrection: bool, by: WorkspaceActor): bool =
  val confirmed = confirmCommitment(w, commitmentTokens, hasCorrection, by)
  canConfirmCommitment(w, commitmentTokens, hasCorrection, by) implies
    (confirmed.commitment.stage == w.commitment.stage and confirmed.commitment.attempt == w.commitment.attempt and
     confirmed.commitment.dispatched == w.commitment.dispatched and not(hasCorrection) and
     not(canConfirmCommitment(confirmed, commitmentTokens, hasCorrection, by)))
pure def lawStopTakesHerYesAway(w: Workspace): bool =
  canStop(w, Person) implies not(CM::mayPointAtSubmit(stop(w, Person).commitment))
pure def sometimesGraceMayPointAtTheButton(w: Workspace): bool = CM::mayPointAtSubmit(w.commitment)
pure val eval_witness_sometimesGraceMayPointAtTheButton = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("checkSusansOk", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, false, Host),
  ("confirmCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, false, Person)
)
```

### Only her observed tap on the website's button submits, checked against the current workspace

The trusted integration observes her tap on the website's own final button
for the current device, page, task, revision and attempt, with or without
Grace's pointing, and only that starts outcome checking. Every departure
calls the commitment's Stop, taking her yes away. An interrupted journaled
window stays Unknown; Resume cannot submit it again. It must be
investigated. No tap is recorded while a website's question holds the person.
While Grace is hidden, or the page, task or bill has moved on from the one
read back, neither her yes nor a tap is recorded.

```quint
pure def canObserveCommitmentTap(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): bool =
  by == Host and commitmentTokensMatch(w, commitmentTokens) and
  A::canStartStep(w.assistant, w.assistant.taskId, commitmentTokens.taskVersion, "commitment", C::ConversationRuntime) and
  CM::canObserveManualSubmit(w.commitment, commitmentTokens.attempt, T::Host) and not(heldByWebsite(w))
pure def observeCommitmentTap(w: Workspace, commitmentTokens: CommitmentTokens, by: WorkspaceActor): Workspace =
  val working = A::startStep(w.assistant, w.assistant.taskId, commitmentTokens.taskVersion, "commitment", C::ConversationRuntime)
  { ...w, commitment: CM::observeManualSubmit(w.commitment, commitmentTokens.attempt, T::Host),
    assistant: A::waitForWebsite(working, working.taskId, working.workVersion, C::ConversationRuntime) }
pure def lawAStaleOrHiddenContextRecordsNoYesAndNoTap(w: Workspace, commitmentTokens: CommitmentTokens, hasCorrection: bool, by: WorkspaceActor): bool =
  not(commitmentTokensMatch(w, commitmentTokens)) implies
    (not(canObserveCommitmentTap(w, commitmentTokens, by)) and not(canConfirmCommitment(w, commitmentTokens, hasCorrection, by)))
pure val eval_witness_canObserveCommitmentTap = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("observeCommitmentTap", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host)
)
```

### Her tap is seen when the reviewed page gives way after Grace pointed

Once Margaret has said yes to the read-back and Grace has pointed at the
button, a new page opening in the same tab is recorded as her tap on it, for
the page, task, revision and attempt in view, and the new page then belongs
to checking the result. It records a request that may have been sent, never
one that was paid. The website may open that page at the reviewed page's own
address, as many checkouts do when the form is sent. A page this tab showed
before the review, a page whose address ends in the step that edits or changes
the request, the cart or signing out, a reload she asks Grace for, an address
she typed and a page in another tab are not her tap: they take her yes away as
any other page change does. Only the last part of the address is read for
that, so a result page that mentions the cart in its address still counts.
While she decides, Grace looks now and then, for a minute and a half, for a
result shown on the same page with the button gone, and records that the same
way. If the page that followed the review was not taken for her tap and it
says itself how the request ended, that is recorded as her tap once she
continues.

After a tap Grace looks at the page five times while it settles, and then
stops. If nothing on it proves the result, the result stays not known, and
Grace offers no second payment. A page that looks as if nothing was sent is
not recorded as such unless she asks Grace to check again.

```quint
type ReviewReplaced = { unexpected: UnexpectedNavigation, leadsBack: bool }
pure def commitmentTokensNow(w: Workspace): CommitmentTokens = {
  deviceVersion: w.device.contextVersion, browserRevision: w.browser.revision, taskVersion: w.assistant.workVersion,
  revision: w.commitment.revision, attempt: w.commitment.attempt
}
pure def opensAnEarlierPage(w: Workspace, address: str): bool =
  address != "" and B::activeTab(w.browser).history.includes(address)
pure def replacesReviewedPage(w: Workspace, reviewReplaced: ReviewReplaced, by: WorkspaceActor): bool =
  canUnexpectedPage(w, reviewReplaced.unexpected, by) and CM::mayPointAtSubmit(w.commitment) and not(reviewReplaced.leadsBack) and
  not(opensAnEarlierPage(w, reviewReplaced.unexpected.destination)) and
  canObserveCommitmentTap(w, commitmentTokensNow(w), by)
pure def lawAReplacedReviewMayHaveBeenSentAndIsNeverPaid(w: Workspace, reviewReplaced: ReviewReplaced, by: WorkspaceActor): bool =
  val tapped = observeCommitmentTap(w, commitmentTokensNow(w), by)
  replacesReviewedPage(w, reviewReplaced, by) implies
    (tapped.commitment.result == CM::Unknown and tapped.commitment.stage == CM::Checking and tapped.commitment.dispatched and
     tapped.commitment.attempt == w.commitment.attempt and tapped.commitment.durable == w.commitment.durable)
pure def lawNoTapIsSeenBeforeHerYesOrOnTheWayBack(w: Workspace, reviewReplaced: ReviewReplaced, by: WorkspaceActor): bool =
  (not(w.commitment.confirmed) or reviewReplaced.leadsBack or reviewReplaced.unexpected.id != w.browser.selected or
    opensAnEarlierPage(w, reviewReplaced.unexpected.destination))
  implies not(replacesReviewedPage(w, reviewReplaced, by))
pure val reviewReplacedValues = Set(true, false).map(leadsBack => { unexpected: herSamePage.unexpected, leadsBack: leadsBack })
  .union(Set("", "https://utility.example").map(destination => { unexpected: { ...herSamePage.unexpected, destination: destination }, leadsBack: false }))
```

### Verified provider outcomes finish the task while storage retains the payment record

Scheduled, Accepted and Completed finish the requested submission task but
remain distinct payment facts; only Completed claims settlement. Verified
failure or a provider-evidenced return is a failed endpoint. Pending and
Unknown keep the task unresolved. The ordinary controller is retired only
when verified endpoint evidence has been saved durably and finishes the task.
Saving a result can fail without undoing the observed payment or offering
another submission. Grace shows the observed result and a receipt-save retry
while retaining this unfinished bookkeeping, so restart cannot retain a
completed task beside a lost receipt.

Discovered by the proof review: editing recent history is not a departure from
the current page. Every browser-control edit preserves the payment attempt and
durable record. Only a changed page or geometry revision revokes readiness;
history-only edits retain the current readiness.
While a website's question holds the person, an outcome, prior result or save is kept only where it leaves the task's activity and work version as they were.

```quint
pure def terminalCommitment(result: CM::Outcome): bool =
  CM::positiveOutcome(result) or result == CM::VerifiedFailure or result == CM::Returned
pure def afterCommitmentEvidence(commitment: CM::Commitment, w: Workspace): Workspace =
  if (terminalCommitment(commitment.result) and not(CM::outcomeNeedsSave(commitment)) and
      w.commitmentTask == w.assistant.taskId and A::unfinished(w.assistant) and w.assistant.activity != A::Paused) {
    ...w, commitment: quietCommitment(commitment), execution: X::retire(w.execution, X::BrowserBridge),
    assistant: A::finishTask(w.assistant, w.assistant.taskId, w.assistant.workVersion,
      if (CM::positiveOutcome(commitment.result)) A::Completed else A::VerifiedFailure,
      commitment.evidence, C::ConversationRuntime)
  } else if (commitment.result == CM::NotSubmitted and w.assistant.activity == A::WebsiteWait) {
    ...w, commitment: commitment,
    assistant: A::receiveStep(w.assistant, w.assistant.taskId, w.assistant.workVersion,
      w.assistant.operation, "No submission was established; review before continuing", false, C::ConversationRuntime)
  } else { ...w, commitment: commitment }
pure def canRecordCommitment(w: Workspace, currentOutcome: CurrentOutcome, by: WorkspaceActor): bool =
  by == Host and currentCommitmentContext(w) and currentOutcome.deviceVersion == w.device.contextVersion and
  currentOutcome.browserRevision == w.browser.revision and currentOutcome.taskVersion == w.assistant.workVersion and
  CM::canRecordOutcome(w.commitment, currentOutcome.report, T::Host) and
  (not(heldByWebsite(w)) or taskStandsStill(w, recordCommitment(w, currentOutcome, by)))
pure def recordCommitment(w: Workspace, currentOutcome: CurrentOutcome, by: WorkspaceActor): Workspace =
  afterCommitmentEvidence(CM::recordOutcome(w.commitment, currentOutcome.report, T::Host), w)
pure def canReconcilePriorCommitment(w: Workspace, currentPrior: CurrentPrior, by: WorkspaceActor): bool =
  by == Store and currentCommitmentContext(w) and currentPrior.deviceVersion == w.device.contextVersion and
  currentPrior.browserRevision == w.browser.revision and currentPrior.taskVersion == w.assistant.workVersion and
  CM::canReconcilePrior(w.commitment, currentPrior.report, T::Store) and
  (not(heldByWebsite(w)) or taskStandsStill(w, reconcilePriorCommitment(w, currentPrior, by)))
pure def reconcilePriorCommitment(w: Workspace, currentPrior: CurrentPrior, by: WorkspaceActor): Workspace =
  afterCommitmentEvidence(CM::reconcilePrior(w.commitment, currentPrior.report, T::Store), w)
pure def canSaveCommitment(w: Workspace, saveReport: SaveReport, by: WorkspaceActor): bool =
  by == Store and T::validKey(saveReport.key) and
  CM::canSaveOutcome(commitmentByKey(w, saveReport.key), saveReport.revision, T::Store) and
  (not(heldByWebsite(w)) or taskStandsStill(w, saveCommitment(w, saveReport, by)))
pure def saveCommitment(w: Workspace, saveReport: SaveReport, by: WorkspaceActor): Workspace =
  if (w.commitment.stage != CM::Empty and saveReport.key == w.commitment.key)
    afterCommitmentEvidence(CM::saveOutcome(w.commitment, saveReport.revision, saveReport.succeeded, T::Store), w)
  else { ...w, otherCommitments: w.otherCommitments.listMap(p => if (p.key == saveReport.key)
    CM::saveOutcome(p, saveReport.revision, saveReport.succeeded, T::Store) else p) }
pure def canRetryCommitment(w: Workspace, by: WorkspaceActor): bool =
  by == Person and currentCommitmentContext(w) and CM::canRetry(w.commitment, T::Person)
pure def retryCommitment(w: Workspace, by: WorkspaceActor): Workspace = {
  ...w, commitment: CM::retry(w.commitment, T::Person)
}
pure def stepCommitmentSwitchRetainsRecords(before: Workspace, via: str, after: Workspace): bool =
  via == "bindCommitment" implies commitmentRecords(before).every(prior =>
    commitmentRecords(after).some(record => record.key == prior.key and
      record.attempt == prior.attempt and record.durable == prior.durable and record.result == prior.result))
pure def stepDepartureKeepsCommitmentAttempt(before: Workspace, via: str, after: Workspace): bool =
  (via == "changePage" implies after.commitment.attempt == before.commitment.attempt and
    after.commitment.durable == before.commitment.durable) and
  ((via == "changeLifecycle" or via == "setAvailability" or via == "visit" or via == "openReleasedEmailLink" or
    via == "returnToApplication" or via == "closeBrowser" or via == "closeGrace" or via == "stop" or
    (via == "changePage" and before.browser.revision != after.browser.revision) or
    via == "unexpectedPage" or via == "purgePrivate" or via == "abandonTask" or
    via == "chooseHomePage" or via == "chooseSettingsPage" or via == "togglePopover" or via == "dismissPopover")
  implies after.commitment.attempt == before.commitment.attempt and after.commitment.durable == before.commitment.durable and
    not(after.commitment.fresh) and (after.commitment.stage == CM::Empty or not(after.commitment.live)))
pure def sometimesCommitmentDispatched(w: Workspace): bool = w.commitment.stage == CM::Checking and w.commitment.dispatched
pure def sometimesInterruptedCommitmentIsUncertain(w: Workspace): bool =
  w.assistant.activity == A::Paused and w.commitment.result == CM::Unknown and not(w.commitment.live)
pure def sometimesCommitmentResultFinishesTask(w: Workspace): bool =
  w.assistant.activity == A::Finished and CM::positiveOutcome(w.commitment.result) and w.execution.phase == X::Idle

pure val eval_witness_canRetryCommitment = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reconcilePriorCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: { ...CM::examplePrior,
    result: CM::VerifiedFailure, reference: "" } }, Store),
  ("begin", { owner: "owner", task: "again", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 4, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", { ...observed, browserRevision: 5, taskVersion: 3, website: { ...X::goodObservation, task: "again", generation: 3 } },
    Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("retryCommitment", Person)
)
```

The samples exercise the first operation and a stale context alongside a
different website. They are only simulation inputs; generated APIs accept
arbitrary request identifiers, nonempty destinations and integer generations.
Walks include an ordinary task and payments at two different origins. Host availability includes an online connection before the person grants browser observation.
A read can finish from the first observation that quotes its goal. Starting an actuator
operation requires compact chat. Both a resize and choosing Home in the rail can make
chat compact. The first load, guidance, observations and payment receipts carry the
device, browser and conversation revisions from these paths. Guided walks follow the
approved link label to its named page and a separately approved appointment from
the selected email to the saved occurrence and its readback. Walks also go offline, lose the
microphone, sleep, wake, restart, fail to start and retry, and open every
application. The laws are checked on the states the walks reach.

```quint
pure val availabilityValues = Set(
  { connection: S::Online, reasoning: true, microphone: true, observation: false },
  { connection: S::Online, reasoning: true, microphone: true, observation: true },
  { connection: S::Offline, reasoning: true, microphone: true, observation: true },
  { connection: S::Online, reasoning: true, microphone: false, observation: true })
pure val aValues = Set(A::initial,
  A::pause(A::beginTask(A::open(A::initial, C::ConversationUser),
    "task", "Read the account", C::ConversationUser), C::ConversationUser))
pure val changedValues = aValues
pure val preferencesValues = Set(R::initial)
pure val preferenceEffectValues = Set(R::PlaySample({ pace: R::Normal, volume: 60, muted: false }))
pure val xValues = Set(X::initial,
  X::pause(X::start(X::initial, "owner", "task", "https://utility.example", X::User), X::User))
pure val pValues = Set(CM::initial, CM::bind(CM::initial, CM::exampleKey, T::Person))
pure val commitmentValues = pValues
pure val priorCommitmentValues = pValues
pure val restoredCommitmentValues = pValues
pure val recordsValues = Set(List(), List(CM::bind(CM::initial, CM::exampleKey, T::Person)))
pure val deviceValues = Set(S::initial, S::finishStartup(S::initial, true))
pure val browserValues = Set(B::initial, B::navigate(B::initial, "https://utility.example"))
pure val detectionValues = Set(
  { ...W::exampleDetection, generation: 2, conversationVersion: 1 },
  { ...W::exampleDetection, generation: 3, conversationVersion: 1 },
  { ...W::exampleDetection, generation: 2, conversationVersion: 0 },
  { ...W::exampleDetection, generation: 2, conversationVersion: 4 },
  { ...W::exampleDetection, generation: 3, conversationVersion: 5 },
  { ...W::exampleDetection, generation: 2, conversationVersion: 4, prior: W::WasExpanded },
  { ...W::exampleDetection, generation: 0, context: { ...W::availableContext, enabled: false } })
pure val timerValues = Set(
  { generation: 3, conversationVersion: 1, startedAt: 0, now: 8000 }, { generation: 3, conversationVersion: 2, startedAt: 8000, now: 16000 },
  { generation: 4, conversationVersion: 1, startedAt: 0, now: 8000 }, { generation: 4, conversationVersion: 2, startedAt: 8000, now: 16000 },
  { generation: 3, conversationVersion: 4, startedAt: 0, now: 8000 }, { generation: 3, conversationVersion: 5, startedAt: 8000, now: 16000 },
  { generation: 4, conversationVersion: 5, startedAt: 0, now: 8000 }, { generation: 4, conversationVersion: 6, startedAt: 8000, now: 16000 })
pure val settingsValues = R::settingsValues
pure val inputValues = I::inputValues.union(Set(
  I::EditDraft({ text: "Check this open website, read the clinic email I open, and guide me through adding its appointment to my calendar." }),
  I::Respond({ token: 4, text: "Review the selected-item checks before starting.", isQuestion: false, answers: List(), audible: false })))
pure val requestedTaskValues = Set("other", "")
pure val requestedGoalValues = Set("Read another account", "")
pure val taskRequestValues = Set(
  { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" },
  { owner: "owner", task: "other", goal: "Read another account", origin: "https://credit.example" })
pure val browserInputValues = BC::browserInputValues.union(Set(
  BC::Navigate({ url: "https://utility.example/help" }), BC::Navigate({ url: sampleSearchCheck.url })))
pure val unexpectedValues = Set(
  { id: 1, revision: 2, loadVersion: 1, destination: "" },
  { id: 1, revision: 2, loadVersion: 1, destination: "https://utility.example/updated" },
  { id: 2, revision: 2, loadVersion: 0, destination: "https://credit.example" },
  { id: 1, revision: 0, loadVersion: 0, destination: "https://utility.example/updated" })
pure val stayedValues = Set({ id: 1, version: 1 }, { id: 1, version: 2 }, { id: 2, version: 1 })
pure val loadReportValues = Set(
  { id: 1, version: 1, result: B::Loaded, secure: true, endedAt: "https://utility.example" },
  { id: 1, version: 1, result: B::Loaded, secure: false, endedAt: B::redirectedTo },
  { id: 1, version: 1, result: B::Loaded, secure: false, endedAt: "https://utility.example/updated" },
  { id: 1, version: 1, result: B::LoadFailed, secure: false, endedAt: "https://utility.example" },
  { id: 1, version: 1, result: B::SecurityBlocked, secure: true, endedAt: "https://utility.example" },
  { id: 1, version: 1, result: B::Loaded, secure: true, endedAt: "" },
  { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" },
  { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: B::redirectedTo },
  { id: 1, version: 3, result: B::Loaded, secure: true, endedAt: "https://utility.example" },
  { id: 1, version: 3, result: B::Loaded, secure: true, endedAt: sampleSearchCheck.url },
  { id: 1, version: 4, result: B::Loaded, secure: false, endedAt: "https://utility.example" },
  { id: 1, version: 4, result: B::Loaded, secure: false, endedAt: "https://utility.example/help" })
pure val observed: CurrentObservation = {
  deviceVersion: 7, browserRevision: 3, taskVersion: 1, website: X::goodObservation, checkpoint: "Read the current account"
}
pure val currentObservationValues = {
  val quoted = { ...observed, checkpoint: "Account read",
    website: { ...X::goodObservation, facts: List({ name: "Read the account", valueRef: "account-value", quoteRef: "account-quote" }) } }
  val elsewhere = { ...observed, website: { ...X::goodObservation, origin: "https://credit.example" } }
  Set(observed, quoted,
  { ...observed, website: { ...X::goodObservation, task: "other", origin: "https://credit.example" } },
  { ...observed, website: { ...X::goodObservation, generation: 2, task: "other", origin: "https://credit.example" } },
  { ...observed, browserRevision: 4, website: { ...X::goodObservation, generation: 2 } },
  { ...observed, browserRevision: 4, taskVersion: 2, website: { ...X::goodObservation, generation: 2 } },
  { ...observed, browserRevision: 5, taskVersion: 3,
    website: { ...X::goodObservation, generation: 3, task: "other", origin: "https://credit.example" } },
  { ...observed, taskVersion: 3, checkpoint: "Back on the account page", website: { ...X::goodObservation, generation: 3 } },
  elsewhere, { ...quoted, taskVersion: 2 },
  { ...observed, browserRevision: 5, taskVersion: 3, website: { ...X::goodObservation, generation: 3 } },
  { ...observed, browserRevision: 5, taskVersion: 4, website: { ...X::goodObservation, generation: 3 } })
    .union(Set(7, 8).map(deviceVersion => { ...observed, deviceVersion: deviceVersion, browserRevision: 2 }))
    .union(Set(7, 8).map(deviceVersion => { ...quoted, deviceVersion: deviceVersion, browserRevision: 2 }))
    .union(Set(7, 8).map(deviceVersion => { ...elsewhere, deviceVersion: deviceVersion, browserRevision: 2 }))
}
pure val operation: OperationRequest = {
  deviceVersion: 7, browserRevision: 3, taskVersion: 1,
  generation: 1, observation: 1, target: "control", valueRef: "", kind: X::ReadPage
}
pure val operationRequestValues = Set(operation, { ...operation, deviceVersion: 0 }, { ...operation, kind: X::FinalSubmit },
  { ...operation, target: "booking-frame", kind: X::Choose }, { ...operation, deviceVersion: 8, browserRevision: 2 })
  .union(Set(7, 8).map(deviceVersion => { ...operation, deviceVersion: deviceVersion,
    browserRevision: 2, target: "booking-frame", kind: X::Choose }))
pure val tokensValues = Set(
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, generation: 1, observation: 1 },
  { deviceVersion: 0, browserRevision: 3, taskVersion: 1, generation: 1, observation: 1 },
  { deviceVersion: 8, browserRevision: 2, taskVersion: 1, generation: 1, observation: 1 })
pure val currentVerificationValues = Set({ deviceVersion: 8, browserRevision: 2, taskVersion: 1,
  website: X::goodVerification, checkpoint: "Current account read", needsUser: false },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
  website: X::goodVerification, checkpoint: "Current account read", needsUser: false },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    website: { ...X::goodVerification, task: "other" }, checkpoint: "Current account read", needsUser: false },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    website: X::goodVerification, checkpoint: "Please check the account details", needsUser: true },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    website: { ...X::goodVerification, matches: false, reason: X::couldNotTell }, checkpoint: "Look at the page again", needsUser: false },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    website: { ...X::goodVerification, task: "other" }, checkpoint: "Please check the account details", needsUser: true })
pure val completedGoal: GoalCompletion = {
  owner: "owner", task: "task", goal: "Read the account", evidence: "goal-endpoint",
  deviceVersion: 7, browserRevision: 3, taskVersion: 2, generation: 1, observation: 2
}
pure val completionValues = Set(completedGoal, { ...completedGoal, taskVersion: 1, observation: 1 },
  { ...completedGoal, task: "other", goal: "Read another account" },
  { ...completedGoal, evidence: "" },
  { ...completedGoal, taskVersion: 1 }, { ...completedGoal, goal: "Another goal" })
  .union(Set(7, 8).map(deviceVersion => { ...completedGoal, deviceVersion: deviceVersion,
    browserRevision: 2, taskVersion: 1, observation: 1 }))
pure val commitmentTokensValues = Set(
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 2, revision: 1, attempt: 1 },
  { deviceVersion: 0, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 })
  .union(Set(7, 8).map(deviceVersion => { deviceVersion: deviceVersion, browserRevision: 2, taskVersion: 1, revision: 1, attempt: 0 }))
  .union(Set(7, 8).map(deviceVersion => { deviceVersion: deviceVersion, browserRevision: 2, taskVersion: 1, revision: 1, attempt: 1 }))
pure val currentReviewValues = Set(
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    review: { ...CM::exampleReview, key: { ...CM::exampleKey, origin: "https://credit.example" } } })
  .union(Set(7, 8).map(deviceVersion => { deviceVersion: deviceVersion, browserRevision: 2, taskVersion: 1, review: CM::exampleReview }))
pure val currentOutcomeValues = Set({ deviceVersion: 8, browserRevision: 2, taskVersion: 1, report: CM::exampleOutcome },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: CM::exampleOutcome },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 2, report: CM::exampleOutcome },
  { deviceVersion: 7, browserRevision: 4, taskVersion: 1, report: { ...CM::exampleOutcome, revision: 3 } },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: { ...CM::exampleOutcome, result: CM::Pending, reference: "" } },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 2, report: { ...CM::exampleOutcome, result: CM::VerifiedFailure, reference: "" } },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 2, report: { ...CM::exampleOutcome, result: CM::Returned, reference: "" } },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 2,
    report: { ...CM::exampleOutcome, key: { ...CM::exampleKey, origin: "https://credit.example" } } })
pure val currentPriorValues = Set(
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: CM::examplePrior },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: { ...CM::examplePrior, result: CM::VerifiedFailure, reference: "" } },
  { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: { ...CM::examplePrior, result: CM::Returned, reference: "" } })
pure val saveReportValues = Set(
  { key: CM::exampleKey, revision: 3, succeeded: true },
  { key: CM::exampleKey, revision: 4, succeeded: true },
  { key: CM::exampleKey, revision: 3, succeeded: false },
  { key: { ...CM::exampleKey, origin: "https://credit.example" }, revision: 3, succeeded: true })
pure val progressValues = Set(
  { owner: "owner", task: "other", deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    generation: 1, observation: 1, commitmentRevision: 2, attempt: 1, kind: OrdinaryProgress, destination: "" },
  { owner: "owner", task: "task", deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    generation: 1, observation: 1, commitmentRevision: 2, attempt: 1, kind: OrdinaryProgress, destination: "" },
  { owner: "owner", task: "task", deviceVersion: 7, browserRevision: 3, taskVersion: 1,
    generation: 1, observation: 1, commitmentRevision: 2, attempt: 1, kind: CommitmentProgress, destination: "" })
pure val weight_changeLifecycle = 4
pure val eval_witness_sometimesOperationDispatched = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("prepare", operation, Host),
  ("dispatch", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, generation: 1, observation: 1 }, Actuator)
)
pure val eval_witness_sometimesOperationVerified = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("prepare", operation, Host),
  ("dispatch", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, generation: 1, observation: 1 }, Actuator),
  ("verifyStep", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, website: X::goodVerification, checkpoint: "Current account read", needsUser: false }, Host)
)
pure val eval_witness_sometimesGuidedGoalIsObserved = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("beginGuided", { owner: "owner", task: "task", goal: "Read the appointment", steps: List(sampleStep) }, Person),
  ("confirmGuided", { ...sampleReport, deviceVersion: 5 }, Host)
)
pure val eval_witness_sometimesCommitmentDispatched = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("observeCommitmentTap", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host)
)
pure val eval_witness_sometimesCommitmentResultFinishesTask = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("observeCommitmentTap", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host),
  ("recordCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: CM::exampleOutcome }, Host),
  ("saveCommitment", { key: CM::exampleKey, revision: 3, succeeded: true }, Store)
)
pure val eval_witness_sometimesInterruptedCommitmentIsUncertain = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("observeCommitmentTap", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host),
  ("changeLifecycle", SleepDevice, Host)
)
pure val eval_witness_sometimesStepLeftToPerson = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("leaveToPerson", { ...operation, target: "booking-frame", kind: X::Choose }, Host)
)
pure val eval_witness_sometimesOrdinaryGoalCompletes = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", { ...observed, checkpoint: "Account read",
    website: { ...X::goodObservation, facts: List({ name: "Read the account", valueRef: "account-value", quoteRef: "account-quote" }) } }, Host),
  ("completeOrdinary", { ...completedGoal, taskVersion: 1, observation: 1 }, Host)
)
pure val eval_witness_sometimesGuidanceShown = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("visit", S::Browser, Person),
  ("openGrace", Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 0 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("publishGuidance", { target: "control", revision: 0, workVersion: 1, conversationVersion: 2,
    deviceVersion: 7, browserRevision: 1, verified: true }, A::Tap, "Read the account", Host)
)
pure val weight_setAvailability = 4
pure val weight_visit = 16
pure val weight_askAboutPage = 100
pure val weight_openGrace = 20
pure val weight_publishGuidance = 12
pure val weight_begin = 24
pure val weight_beginOnCurrentPage = 16
pure val weight_receiveLoad = 24
pure val weight_observe = 64
pure val weight_prepare = 24
pure val weight_dispatch = 24
pure val weight_verifyStep = 24
pure val weight_bindCommitment = 24
pure val weight_reviewCommitment = 24
pure val weight_readBackCommitment = 4
pure val weight_observeCommitmentTap = 16
pure val weight_talk = 4
pure val weight_journalCommitment = 24
pure val weight_confirmCommitment = 32
pure val weight_checkSusansOk = 24
pure val weight_recordCommitment = 24
pure val weight_completeOrdinary = 24
pure val weight_refuseOrigin = 8
pure val weight_leaveToPerson = 8
pure val weight_saveCommitment = 24
pure val weight_interact = 8
pure val weight_detectWake = 8
pure val weight_wakeNoSpeech = 8
pure val weight_wakeReturn = 8
pure val tokenValues = Set(-1, 2)
pure val destinationValues = Set(S::Browser, S::Home, S::DeviceSettings, S::Calendar, S::Email, S::Documents)
pure val lifecycleValues = Set(StartupSucceeded, StartupFailed, RetryStartup, SleepDevice, WakeDevice, RestartDevice)
```

### After a restart her saved attempts come back, and one that may have been sent is looked at before another

Every attempt whose window opened is kept on the tablet by its subject, one
record each, saved before Grace points at the website's button and again on
her tap and on the outcome. A record holds the subject, the reviewed terms,
the counts, whether her tap was seen, the last durable result with its
evidence and the website's confirmation number, and whether she has said she
looked. It holds no password and no card number, a longer number in its words
keeps only its last four digits, and a page's address keeps only its website.
A payment begun from a bill's email or calendar entry also keeps which bill
that was, whole, so the bill still shows its result after a restart
([handoffs](./handoffs.md)). A review that was never sent leaves no record. Every record whose result is
not known is kept, and the twenty newest of the others. If the record
cannot be saved, or there is nowhere to save it, Grace does not point at the
button, says so and offers to try again.

When Grace starts, or an account becomes known, the store returns the records
of that person only. They come back as restarted records: inactive, with no
yes and no read-back, and with the durable result they had. A record already
held is never replaced, and bringing records back starts no task, moves no
page and sends nothing. Another person's records are neither returned nor
shown.

An attempt that may have been sent, and whose result is not known, is said to
her in Grace's window: "I'm not sure your last payment went through. Let's
look before paying again." For a booking, or a request with no amount, she says
that instead of a payment. Each such attempt is told on its own. Until she
says she has looked at it, Grace prepares no new review on that website, and
points at no final button there but the one of a review already confirmed.
A website is one site whichever of its addresses is in view, so an attempt
begun at www.shop.example also holds back secure.shop.example; the trusted
host decides which saved addresses belong to it. Her word that she looked
counts for the attempt she was told about and for no other, and is no result:
the record stays as uncertain as it was, and only the website's own page can
settle it. The attempt of the task in hand is held the same way: once she has
said yes, or its page has gone, Grace replaces it with no other review until
the website shows how it ended or she asks Grace to check again. She can always act on the website
herself.

```quint
type SavedCommitments = { owner: str, records: List[CM::Commitment] }
pure def mayHaveBeenSent(p: CM::Commitment): bool = p.result == CM::Unknown or p.result == CM::Pending
pure def canRestoreCommitments(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor): bool =
  by == Store and savedCommitments.owner != "" and savedCommitments.records.length() > 0 and
  savedCommitments.records.every(p => p.key.owner == savedCommitments.owner and CM::canRestart(p, T::Store) and
    CM::validCommitment(p) and p.durable.result != CM::NotSubmitted and commitmentByKey(w, p.key).stage == CM::Empty and
    savedCommitments.records.select(other => other.key == p.key).length() == 1)
pure def restoreCommitments(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor): Workspace = {
  ...w, otherCommitments: w.otherCommitments.concat(savedCommitments.records.listMap(p => CM::restart(p, T::Store)))
}
pure def attemptsToLookAt(w: Workspace, owner: str, lookedAt: List[T::Subject]): List[CM::Commitment] =
  commitmentRecords(w).select(p => mayHaveBeenSent(p) and p.key.owner == owner and not(lookedAt.includes(p.key)) and
    (p.key != w.commitment.key or w.commitmentTask == "" or not(A::unfinished(w.assistant))))
pure def mayOpenAnotherReview(w: Workspace, key: T::Subject, lookedAt: List[T::Subject], sameSite: List[str]): bool =
  commitmentRecords(w).every(p => p.key == key or p.key.owner != key.owner or
    (p.key.origin != key.origin and not(sameSite.includes(p.key.origin))) or
    not(mayHaveBeenSent(p)) or lookedAt.includes(p.key))
pure def lookFirstWords(p: CM::Commitment): str =
  val asked = p.proposal
  if (p.key.kind == T::AppointmentBooking) "I'm not sure your last booking went through. Let's look before booking again."
  else match asked {
    | WalkthroughTerms(x) => if (x.walkthrough.priced) "I'm not sure your last payment went through. Let's look before paying again."
      else "I'm not sure your last request went through. Let's look before sending it again."
    | _ => "I'm not sure your last payment went through. Let's look before paying again."
  }
pure def lawRestoringRecordsSendsNothing(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor): bool =
  val restored = restoreCommitments(w, savedCommitments, by)
  canRestoreCommitments(w, savedCommitments, by) implies
    (restored.commitment == w.commitment and restored.commitmentTask == w.commitmentTask and
     restored.assistant == w.assistant and restored.execution == w.execution and restored.browser == w.browser and
     savedCommitments.records.every(prior => restored.otherCommitments.some(p =>
       sameDurableCommitmentRecord(prior, p) and p.result == prior.durable.result and not(p.live) and not(p.confirmed))))
pure def lawAnotherPersonsRecordsAreNotReturned(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor): bool =
  savedCommitments.records.some(p => p.key.owner != savedCommitments.owner) implies
    not(canRestoreCommitments(w, savedCommitments, by))
pure def lawAnAttemptThatMayHaveBeenSentHoldsBackAnother(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor, key: T::Subject): bool =
  canRestoreCommitments(w, savedCommitments, by) implies
    savedCommitments.records.every(p => p.durable.result == CM::Unknown implies
      (((key != p.key and key.owner == p.key.owner) implies
         not(mayOpenAnotherReview(restoreCommitments(w, savedCommitments, by), key, List(), List(p.key.origin)))) and
       attemptsToLookAt(restoreCommitments(w, savedCommitments, by), savedCommitments.owner, List(p.key))
         .every(other => other.key != p.key)))
pure def lawHerWordThatSheLookedCountsForOneAttempt(w: Workspace, savedCommitments: SavedCommitments, by: WorkspaceActor, key: T::Subject): bool =
  canRestoreCommitments(w, savedCommitments, by) implies
    savedCommitments.records.every(p =>
      (p.durable.result == CM::Unknown and key != p.key and w.commitment.key != p.key) implies
        attemptsToLookAt(restoreCommitments(w, savedCommitments, by), p.key.owner, List(key)).some(other => other.key == p.key))
pure def stepRestoringKeepsEveryRecord(before: Workspace, via: str, after: Workspace): bool =
  via == "restoreCommitments" implies commitmentRecords(before).every(prior => commitmentRecords(after).some(p => p == prior))
pure val savedAttempt: CM::Commitment = { ...CM::initial, key: CM::exampleKey, proposal: CM::exampleTerms, stage: CM::Guarded,
  result: CM::Unknown, revision: 1, attempt: 1, evidence: "source", ok: CM::OkNotChecked,
  durable: { result: CM::Unknown, evidence: "source", reference: "" } }
pure val savedShopAttempt: CM::Commitment = { ...savedAttempt, key: CM::walkthroughKey, proposal: CM::walkthroughTerms }
pure val savedCommitmentsValues = Set(
  { owner: "owner", records: List(savedAttempt) }, { owner: "owner", records: List(savedAttempt, savedShopAttempt) },
  { owner: "other", records: List(savedAttempt) }, { owner: "owner", records: List(savedAttempt, savedAttempt) },
  { owner: "owner", records: List() })
pure val weight_restoreCommitments = 8
pure def sometimesAnEarlierAttemptIsLookedAtFirst(w: Workspace): bool =
  not(mayOpenAnotherReview(w, { ...CM::exampleKey, ref: "another" }, List(), List()))
pure val eval_witness_canRestoreCommitments = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("restoreCommitments", { owner: "owner", records: List(savedAttempt, savedShopAttempt) }, Store)
)
pure val eval_witness_sometimesAnEarlierAttemptIsLookedAtFirst = (
  ("changeLifecycle", StartupSucceeded, Host),
  ("restoreCommitments", { owner: "owner", records: List(savedAttempt) }, Store)
)
```

### A page on another website opened by her tap proves the outcome only with a number read from it and the same amount

A shop or a company may send her to a payment company's own page after her tap. While the task waits for the result of that tap, a page of another website may prove that it went through, only when the page shows a confirmation number and the amount she agreed to ([the bill kind](./billKind.md), "A page proves a payment only by saying so beside a number read from it, and a possible failure is not a failure"). The outcome is recorded for the task's own website and number. The task does not move: its website, its account and its subject stay as they were, no step of Grace's becomes possible on the other website, and the refusal of a page on another website stands. Without that proof the outcome stays unknown. Nothing is recorded this way while a website's question holds the person, while the task is paused, or for a tap that was not seen.

```quint
type SuccessorOutcome = { currentOutcome: CurrentOutcome, pageProof: BK::PageProof }
pure def canRecordSuccessorOutcome(w: Workspace, successorOutcome: SuccessorOutcome, by: WorkspaceActor): bool =
  val reported = successorOutcome.currentOutcome
  by == Host and mayAssist(w) and not(heldByWebsite(w)) and
  w.commitmentTask != "" and w.commitmentTask == w.assistant.taskId and matchingCommitment(w) and
  A::unfinished(w.assistant) and w.assistant.activity != A::Paused and
  w.commitment.stage == CM::Checking and w.commitment.dispatched and
  reported.deviceVersion == w.device.contextVersion and reported.browserRevision == w.browser.revision and
  reported.taskVersion == w.assistant.workVersion and
  not(successorOutcome.pageProof.sameSite) and BK::provesPayment(successorOutcome.pageProof) and
  CM::positiveOutcome(reported.report.result) and CM::canRecordOutcome(w.commitment, reported.report, T::Host)
pure def recordSuccessorOutcome(w: Workspace, successorOutcome: SuccessorOutcome, by: WorkspaceActor): Workspace =
  { ...w, commitment: CM::recordOutcome(w.commitment, successorOutcome.currentOutcome.report, T::Host) }
pure def lawAnotherSiteNeedsANumberAndTheAmount(w: Workspace, successorOutcome: SuccessorOutcome, by: WorkspaceActor): bool =
  (not(successorOutcome.pageProof.reference) or not(successorOutcome.pageProof.sameAmount)) implies
    not(canRecordSuccessorOutcome(w, successorOutcome, by))
pure def stepAnotherSitesPageNeverMovesTheTask(before: Workspace, via: str, after: Workspace): bool =
  via == "recordSuccessorOutcome" implies
    (after.execution == before.execution and after.browser == before.browser and
      after.assistant == before.assistant and after.commitment.key == before.commitment.key)
pure val successorProof: BK::PageProof = { ...BK::receiptProof, sameSite: false }
pure val exampleSuccessor: SuccessorOutcome = {
  currentOutcome: { deviceVersion: 7, browserRevision: 3, taskVersion: 1, report: CM::exampleOutcome }, pageProof: successorProof
}
pure val successorOutcomeValues = Set(exampleSuccessor,
  { ...exampleSuccessor, pageProof: { ...successorProof, reference: false } },
  { ...exampleSuccessor, pageProof: { ...successorProof, sameAmount: false } },
  { ...exampleSuccessor, pageProof: BK::receiptProof },
  { ...exampleSuccessor, currentOutcome: { ...exampleSuccessor.currentOutcome, taskVersion: 2 } })
pure val weight_recordSuccessorOutcome = 24
pure val eval_witness_canRecordSuccessorOutcome = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "task", goal: "Read the account", origin: "https://utility.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://utility.example" }, Host),
  ("observe", observed, Host),
  ("bindCommitment", CM::exampleKey, Person),
  ("reviewCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, review: CM::exampleReview }, Host),
  ("readBackCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, Host),
  ("journalCommitment", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 0 }, true, Store),
  ("observeCommitmentTap", { deviceVersion: 7, browserRevision: 3, taskVersion: 1, revision: 1, attempt: 1 }, Host),
  ("recordSuccessorOutcome", exampleSuccessor, Host)
)
```

## Story: Open an available control from Grace's reply

> As a person, I can choose a control Grace offers for my current request.
> I see the available action before it runs, and I review drafts and
> appointment changes before anything is sent or saved.

### A reply offers controls for its current turn and visible context

What authorizes an action identifies its exact turn, device surface, browser
revision and preference revision. It is current only while the tablet is
ready, Grace's window is open and she is not thinking, and a newer generation
ends it.

A control offered with a reply lasts longer than that, because audio and
service callbacks are not hers. It is bound to the exchange of its reply, not
to the generation that fences late callbacks, so silence, a notice, finished
speech, Stop and a speech or response failure never retire it. Her next turn,
or closing Grace, does. A control that acts on what is on screen also ends
when the device surface, browser revision or preference revision changes, and
is hidden while Grace is thinking; a microphone report changes none of these.
A control for emergency help depends on nothing on screen, so it stays until
she moves on ([conversation](./conversation.md)). Every control waits for its
exact response in the written transcript, shows only while the tablet is ready
and Grace's window is open, and never while a private surface is in front. A
hidden control does nothing. No control acts until she taps it.

A control the offer opens is the same event its visible control sends, so it
passes that control's own guard: navigation passes Home's
[explicit interruption semantics](#home-native-controls-and-close-have-explicit-interruption-semantics),
browser controls pass
[the browser's real navigation state](#starting-and-changing-pages-use-the-browsers-real-navigation-state),
preference previews pass
[the same durable settings](#preference-changes-invalidate-wake-timers-and-use-the-same-durable-settings),
and owned reads show
[only the matching signed-in account](./setup.md#managed-reads-show-only-the-matching-signed-in-account-and-the-capability-it-granted).
Opening a draft or appointment review never authorizes delivery, saving,
removal, or a website submission:
[only the person approves and sends a reply](./email.md#graces-reply-is-a-draft-that-only-the-person-can-approve-and-send),
an appointment changes
[only as she agreed](./calendarView.md#graces-change-takes-effect-only-for-the-exact-change-the-person-agreed-to)
and is removed
[only in the scope she agreed to](./calendarView.md#graces-deletion-takes-effect-only-for-the-occurrence-and-scope-the-person-agreed-to),
and a website is submitted only on
[her approval of the current review](./commitment.md#explicit-approval-binds-to-the-complete-current-proposal-and-is-consumed-once).
An action without a current supported path is not shown as completed,
because [only a verified endpoint completes a task](./assistant.md#completion-is-a-verified-domain-endpoint-never-close-silence-or-a-click).

```quint
type ReplyControlContext = { generation: int, device: int, browser: int, preferences: int }
pure val replyValues = Set(
  { generation: 0, device: 0, browser: 0, preferences: 0 },
  { generation: 1, device: 0, browser: 0, preferences: 0 },
  { generation: 1, device: 1, browser: 1, preferences: 1 })

pure def replyControlContext(w: Workspace): ReplyControlContext =
  { generation: w.assistant.conversation.generation, device: w.device.contextVersion,
    browser: w.browser.revision, preferences: w.preferences.revision }
pure def replyControlsCurrent(w: Workspace, reply: ReplyControlContext): bool =
  w.device.readiness == S::Ready and w.assistant.presentation != A::Closed and
  w.assistant.conversation.turn != C::Thinking and
  reply.generation == w.assistant.conversation.generation and reply.device == w.device.contextVersion and
  reply.browser == w.browser.revision and reply.preferences == w.preferences.revision
pure def lawReplyControlStaleTurn(w: Workspace, reply: ReplyControlContext): bool =
  reply.generation != w.assistant.conversation.generation implies not(replyControlsCurrent(w, reply))
pure def lawReplyControlStaleDevice(w: Workspace, reply: ReplyControlContext): bool =
  reply.device != w.device.contextVersion implies not(replyControlsCurrent(w, reply))
pure def lawReplyControlStaleBrowser(w: Workspace, reply: ReplyControlContext): bool =
  reply.browser != w.browser.revision implies not(replyControlsCurrent(w, reply))
pure def lawReplyControlStalePreferences(w: Workspace, reply: ReplyControlContext): bool =
  reply.preferences != w.preferences.revision implies not(replyControlsCurrent(w, reply))
pure def lawReplyControlClosedWindow(w: Workspace, reply: ReplyControlContext): bool =
  w.assistant.presentation == A::Closed implies not(replyControlsCurrent(w, reply))

type ReplyScope = ForThisExchange | UntilSheMovesOn
type ReplyOffer = { exchange: int, subject: int, device: int, browser: int, preferences: int }
pure val scopeValues = Set(ForThisExchange, UntilSheMovesOn)
pure val boundOfferValues = Set(
  { exchange: 0, subject: 0, device: 0, browser: 0, preferences: 0 },
  { exchange: 1, subject: 0, device: 2, browser: 0, preferences: 0 },
  { exchange: 1, subject: 0, device: 5, browser: 2, preferences: 0 })
pure val messageIndexValues = Set(-1, 0, 1)
pure val messageTextValues = Set("", "How can I help?", "Here is the explanation.")

pure def replyOffer(w: Workspace): ReplyOffer =
  { exchange: w.assistant.conversation.exchange, subject: w.assistant.conversation.subject,
    device: w.device.contextVersion - w.microphoneReports, browser: w.browser.revision, preferences: w.preferences.revision }
pure def replyOfferHeld(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  val now = replyOffer(w)
  messageIndex >= 0 and boundOffer.subject == now.subject and
  w.assistant.conversation.messages.nthOr(messageIndex, C::emptyHumanMessage) == { author: C::GraceMessage, text: messageText } and
  (scope == UntilSheMovesOn or boundOffer == now)
pure def replyOfferVisible(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  replyOfferHeld(w, boundOffer, scope, messageIndex, messageText) and not(privateSurfaceActive(w)) and
  w.device.readiness == S::Ready and w.assistant.presentation != A::Closed and
  (scope == UntilSheMovesOn or w.assistant.conversation.turn != C::Thinking)
pure def lawReplyOfferWaitsForItsResponse(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  replyOfferVisible(w, boundOffer, scope, messageIndex, messageText) implies messageIndex >= 0 and
    w.assistant.conversation.messages.nthOr(messageIndex, C::emptyHumanMessage) == { author: C::GraceMessage, text: messageText }
pure def lawOfferEndsWhenSheMovesOn(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  boundOffer.subject != w.assistant.conversation.subject implies not(replyOfferHeld(w, boundOffer, scope, messageIndex, messageText))
pure def lawPageOfferEndsWithHerTurn(w: Workspace, boundOffer: ReplyOffer, messageIndex: int, messageText: str): bool =
  boundOffer.exchange != w.assistant.conversation.exchange implies not(replyOfferHeld(w, boundOffer, ForThisExchange, messageIndex, messageText))
pure def lawPageOfferNeedsItsPage(w: Workspace, boundOffer: ReplyOffer, messageIndex: int, messageText: str): bool =
  (boundOffer.device != replyOffer(w).device or boundOffer.browser != w.browser.revision or boundOffer.preferences != w.preferences.revision) implies
    not(replyOfferHeld(w, boundOffer, ForThisExchange, messageIndex, messageText))
pure def lawOfferIsHidden(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  (privateSurfaceActive(w) or w.device.readiness != S::Ready or w.assistant.presentation == A::Closed or
    (scope == ForThisExchange and w.assistant.conversation.turn == C::Thinking)) implies
    not(replyOfferVisible(w, boundOffer, scope, messageIndex, messageText))
pure def lawVoiceEndingsKeepAnOffer(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str, input: I::Interaction, by: WorkspaceActor): bool =
  I::isVoiceEnding(input) and canInteract(w, input, by) and replyOfferHeld(w, boundOffer, scope, messageIndex, messageText) implies
    replyOfferHeld(interact(w, input, by), boundOffer, scope, messageIndex, messageText)
pure def lawAMicrophoneReportKeepsAnOffer(w: Workspace, boundOffer: ReplyOffer, scope: ReplyScope, messageIndex: int, messageText: str, microphone: bool): bool =
  val availability = { connection: w.device.connectivity, reasoning: w.device.reasoningAvailable, microphone: microphone, observation: w.device.observationAllowed }
  replyOfferHeld(w, boundOffer, scope, messageIndex, messageText) implies
    replyOfferHeld(setAvailability(w, availability, Host), boundOffer, scope, messageIndex, messageText)
pure def lawClosingGraceEndsAnOffer(w: Workspace, scope: ReplyScope, messageIndex: int, messageText: str): bool =
  not(replyOfferHeld(closeGrace(w, Person), replyOffer(w), scope, messageIndex, messageText))
```

### Grace's agent on the tablet is told every action the tablet can offer, and no other

The agent that answers on the tablet is given one list with the exact shape
of every action the tablet can turn into a control, a question or a review:
each action's name, the fields the tablet carries into that control and the
values a field may take. The list stands in every request it makes, the first
one and the one that warms it up included, so it never has to search for a
shape or guess one. An action the tablet has no control for yet is left out,
and so is an older name kept only to read earlier replies. The actions only
she can start, help, changing or deleting a reminder and keeping a task for
later, stay in the list, because on the tablet each becomes a button that waits
for her tap.

A field the tablet would drop is left out too. The appointment review holds no
end time, no person, no reminder and no mark of importance, so the agent is
not told of them and cannot promise one. Pointing at one of Grace's own
screens, by the name the tablet opens it with, becomes a button that opens it.
On a website, pointing draws Grace's ring on the one control or fact her words
are about ([cues](./billCues.md), "Story: Guide me on any website with the same
clear rings"), and never becomes a button: the agent is told to name a target
the tablet lists or the exact control on the page, and the tap stays hers. On
every other screen the tablet lists nothing to point at, because no ring would
be drawn there.

Being told an action authorizes nothing: every control still waits for her,
as [above](#a-reply-offers-controls-for-its-current-turn-and-visible-context).

```quint
pure val replyActionsWithoutAControl = Set("showInbox", "addressEmail", "fillDraft", "forwardMessage", "saveDraft",
  "restoreMessage", "undoTrash", "markUnread", "proposeFromMessage", "proposeChange")
pure val replyActionOlderNames = Set("draftMessage", "deleteAppointment", "confirmAppointment", "cancelAppointment", "fill")
pure val tapOnlyReplyActions = Set("approveRemoteHelp", "removeStation", "placeCall", "callFamily", "reportHomeHazard",
  "askSusanForHelp", "askFamilyForHelp", "changeReminder", "deleteReminder", "keepForLater")
pure val replyActionValues = Set("beginTask", "walkthroughStep", "stageCommitment", "placeCall", "reportHomeHazard",
  "proposeAppointment", "proposeChange", "forwardMessage", "fill")
pure val appointmentFieldsNotReviewed = Set("until", "who", "remind", "important")
pure val replyFieldValues = Set("title", "until", "who", "remind", "important")
type GuideSubject = GraceScreenSubject | WebsiteControlSubject
type TabletPointing = ButtonThatOpensIt | RingOnThePage
pure val guideSubjectValues = Set(GraceScreenSubject, WebsiteControlSubject)
pure def tabletAgentIsTold(replyAction: str): bool =
  not(replyActionsWithoutAControl.contains(replyAction)) and not(replyActionOlderNames.contains(replyAction))
pure def tabletAgentIsToldField(replyAction: str, replyField: str): bool =
  tabletAgentIsTold(replyAction) and
  not(replyAction == "proposeAppointment" and appointmentFieldsNotReviewed.contains(replyField))
pure def tabletPointingAt(guideSubject: GuideSubject): TabletPointing =
  if (guideSubject == GraceScreenSubject) ButtonThatOpensIt else RingOnThePage
pure def lawAnActionWithoutAControlIsNotTold(replyAction: str): bool =
  replyActionsWithoutAControl.contains(replyAction) implies not(tabletAgentIsTold(replyAction))
pure def lawTapOnlyHelpIsStillTold(replyAction: str): bool =
  tapOnlyReplyActions.contains(replyAction) implies tabletAgentIsTold(replyAction)
pure def lawAFieldTheReviewDropsIsNotTold(replyField: str): bool =
  appointmentFieldsNotReviewed.contains(replyField) implies not(tabletAgentIsToldField("proposeAppointment", replyField))
pure def lawAWebsiteControlIsRungAndNeverAButton(guideSubject: GuideSubject): bool =
  guideSubject == WebsiteControlSubject iff tabletPointingAt(guideSubject) == RingOnThePage
```

### Workspace reply actions drive person-admitted workspace steps

Each workspace action a reply can offer (`open`, `showSetting`, `setTextSize`,
`setPace`, `setVolume`, `setMuted`, `setBrightness`, `setVoiceOutput`, and
`undoSetting`) declares the workspace transition it drives and runs as
`Person`, verified against this machine's admitted senders.

A website step she taps runs exactly as it does in a browser, with the same
refusals: it begins the task she asked for when none is under way, it puts a
final control up for her review instead of pressing it, it asks for an
unticked authorization before a review, and on a bill's page it reviews
nothing. How the step ended reaches Grace's next turn, with the reason when it
was not done, so Grace never says that a step was done when it was not
([conversation](./conversation.md)). A review Grace offers where she may not
ask for one, as on a bill, is never drawn as a button, and why it was withheld
reaches her next turn the same way.

```quint
import agentAction.* from "../kinds/agentAction"

pure val openSurfaceAction: AgentAction = { name: "open", machine: reflected, does: "visit", as: senderName(Person), irreversible: false }
pure val showSettingAction: AgentAction = { name: "showSetting", machine: reflected, does: "chooseSettingsPage", as: senderName(Person), irreversible: false }
pure val setTextSizeAction: AgentAction = { name: "setTextSize", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val setPaceAction: AgentAction = { name: "setPace", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val setVolumeAction: AgentAction = { name: "setVolume", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val setMutedAction: AgentAction = { name: "setMuted", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val setBrightnessAction: AgentAction = { name: "setBrightness", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val setVoiceOutputAction: AgentAction = { name: "setVoiceOutput", machine: reflected, does: "changePreferences", as: senderName(Person), irreversible: false }
pure val undoSettingAction: AgentAction = { name: "undoSetting", machine: reflected, does: "undoPreferences", as: senderName(Person), irreversible: false }
```

## Story: Wait for my answer to a website

> As an older adult, when a website asks me something while Grace is working
> on it, Grace takes no step on my task until I have answered, and then
> carries on where she was.

### No task step is taken while a website's question holds the person, and the task goes on after her answer

The workspace keeps [what websites ask](./websiteRequests.md) as part of
its own state: it takes each state of those requests the host reports, and
the workspace is held exactly while they hold the person (`holdsThePerson`: a
question is presented, or a site permission she allowed is waiting for
Android). While it holds her, the workspace refuses every step of a task: observing, preparing,
dispatching or verifying an operation, progress reported for one, completing
an ordinary goal, publishing guidance, offering a read plan, offering or
approving a name correction, resuming a recovered public tab, every step of a
guided plan including its mail and calendar steps, and reviewing, reading
back, authorizing, submitting or seeing her tap
on a commitment. Evidence of work already sent, a commitment's outcome, prior
result or save, is kept only where it leaves the task's activity and version
as they were; applying it to the task waits for her answer. Her answer, Stop,
leaving and every other event are not held. When the hold ends, the workspace
retires the old operation generation and payment approval. An ordinary step
that was queued or in flight returns to rechecking. Grace observes the page
again before preparing a new operation. A possibly sent payment keeps its
attempt and durable outcome so that Grace can check what happened. Answering
the question never sends it again.

```quint
pure def heldByWebsite(w: Workspace): bool = WR::holdsThePerson(w.website)
pure def taskStandsStill(w: Workspace, after: Workspace): bool =
  after.assistant.activity == w.assistant.activity and after.assistant.workVersion == w.assistant.workVersion
pure def canFollowWebsite(w: Workspace, website: WR::WebsiteRequests, by: WorkspaceActor): bool = by == Host
pure def followWebsite(w: Workspace, website: WR::WebsiteRequests, by: WorkspaceActor): Workspace = {
  val assistant = if (w.assistant.activity == A::DoingWork) A::supersede(true, w.assistant) else w.assistant
  if (not(heldByWebsite(w)) or WR::holdsThePerson(website)) { ...w, website: website }
  else { ...w, website: website, assistant: assistant,
    execution: if (X::canInvalidate(w.execution, X::BrowserBridge)) X::invalidate(w.execution, X::BrowserBridge) else w.execution,
    commitment: if (CM::canInvalidate(w.commitment, T::Host)) CM::invalidate(w.commitment, T::Host) else w.commitment,
    lastWebsiteAnswer: WebsiteAnswered({ task: assistant.taskId, workVersion: assistant.workVersion, observation: w.execution.observation }) }
}
pure val aPermissionWaits: WR::WebsiteRequests = { ...WR::initial, tabs: Set(1), shown: true, nextId: 2,
  asking: List({ id: 1, tab: 1, ask: WR::SitePermission({ origin: "https://clinic.example", kinds: WR::clinicCamera }) }) }
pure val websiteValues = Set(WR::initial, WR::exampleShown, WR::exampleTwoAsk, WR::exampleAsking, aPermissionWaits)
pure val heldTaskSteps = Set("observe", "prepare", "dispatch", "verifyStep", "receiveProgress", "followHerPage", "completeOrdinary",
  "publishGuidance", "setGuidedLink", "offerReadReview", "offerGuidedNameCorrection",
  "confirmGuidedNameCorrection", "resumePublicTab",
  "confirmGuided", "confirmGuidedNamedPage", "confirmGuidedSearch", "confirmGuidedPublicSort",
  "stageGuidedRecord", "confirmGuidedRecord", "confirmGuidedMail",
  "rebindGuidedMail", "expectGuidedCalendar", "observeGuidedCalendar", "reconcileGuidedSave",
  "reviewCommitment", "readBackCommitment", "confirmCommitment", "observeCommitmentTap", "recordSuccessorOutcome")
pure val heldTaskEvidence = Set("recordCommitment", "reconcilePriorCommitment", "saveCommitment")
pure def stepAHeldTaskDoesNotAdvance(before: Workspace, via: str, after: Workspace): bool =
  heldByWebsite(before) implies
    not(heldTaskSteps.contains(via)) and (heldTaskEvidence.contains(via) implies taskStandsStill(before, after))
pure def sometimesAHeldTaskGoesOnAfterHerAnswer(w: Workspace): bool =
  val answer = w.lastWebsiteAnswer
  match answer {
    | WebsiteAnswered(answered) => answered.task != "" and w.assistant.taskId == answered.task and
      w.assistant.workVersion == answered.workVersion and w.execution.observation > answered.observation
    | _ => false
  }
pure val eval_witness_sometimesAHeldTaskGoesOnAfterHerAnswer = (
  ("setAvailability", { connection: S::Online, reasoning: true, microphone: true, observation: false }, Host),
  ("changeLifecycle", StartupSucceeded, Host),
  ("openGrace", Person),
  ("interact", I::Resize({ expanded: false }), Person),
  ("visit", S::Browser, Person),
  ("askAboutPage", { deviceVersion: 6, browserRevision: 1 }, Person),
  ("begin", { owner: "owner", task: "other", goal: "Read another account", origin: "https://credit.example" }, Person),
  ("receiveLoad", { id: 1, version: 2, result: B::Loaded, secure: true, endedAt: "https://www.utility.example/home" }, Host),
  ("adjustPreferenceLevel", R::VolumeBy({ amount: 10 }), Person),
  ("followWebsite", aPermissionWaits, Host),
  ("followWebsite", WR::initial, Host),
  ("observe", { ...observed, website: { ...X::goodObservation, generation: 2, task: "other", origin: "https://credit.example" } }, Host)
)
pure val weight_followWebsite = 8
```

### Grace's routed workspace actions bind only admitted host steps

```quint
pure val beginTaskAction: AgentAction = { name: "beginTask", machine: reflected, does: "begin", as: senderName(Person), irreversible: false }
pure val walkthroughStepAction: AgentAction = { name: "walkthroughStep", machine: reflected, does: "prepare", as: senderName(Host), irreversible: false }
pure val dismissBlockerAction: AgentAction = { name: "dismissBlocker", machine: reflected, does: "prepare", as: senderName(Host), irreversible: false }
pure val fillAction: AgentAction = { name: "fill", machine: reflected, does: "prepare", as: senderName(Host), irreversible: false }
pure val stageCommitmentAction: AgentAction = { name: "stageCommitment", machine: reflected, does: "reviewCommitment", as: senderName(Host), irreversible: false }
pure val confirmCommitmentAction: AgentAction = { name: "confirmCommitment", machine: reflected, does: "confirmCommitment", as: senderName(Person), irreversible: false }
pure val declineCommitmentAction: AgentAction = { name: "declineCommitment", machine: reflected, does: "abandonTask", as: senderName(Person), irreversible: false }
pure val publishGuidanceAction: AgentAction = { name: "publishGuidance", machine: reflected, does: "publishGuidance", as: senderName(Host), irreversible: false }
pure val offerReadReviewAction: AgentAction = { name: "offerReadReview", machine: reflected, does: "offerReadReview", as: senderName(Host), irreversible: false }
pure val morningCheckInAction: AgentAction = { name: "morningCheckIn", machine: reflected, does: "visit", as: senderName(Person), irreversible: false }
pure val approveRemoteHelpAction: AgentAction = { name: "approveRemoteHelp", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val stopRemoteSharingAction: AgentAction = { name: "stopRemoteSharing", machine: reflected, does: "visit", as: senderName(Person), irreversible: false }
pure val placeCallAction: AgentAction = { name: "placeCall", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val callFamilyAction: AgentAction = { name: "callFamily", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val reportHomeHazardAction: AgentAction = { name: "reportHomeHazard", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val askSusanForHelpAction: AgentAction = { name: "askSusanForHelp", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val askFamilyForHelpAction: AgentAction = { name: "askFamilyForHelp", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
pure val addReminderAction: AgentAction = { name: "addReminder", machine: reflected, does: "visit", as: senderName(Person), irreversible: false }
pure val changeReminderAction: AgentAction = { name: "changeReminder", machine: reflected, does: "visit", as: senderName(Person), irreversible: false }
pure val deleteReminderAction: AgentAction = { name: "deleteReminder", machine: reflected, does: "visit", as: senderName(Person), irreversible: true }
```
