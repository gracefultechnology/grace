# Set up a new tablet

A new tablet walks its owner through a short set-up before Home. The steps,
in order: Wi-Fi, connecting an email account (with Not now), her preferred
name, speaking pace and text size with a live preview, a short explanation
of what Grace does, trying Talk, trying Type, closing Grace, bringing her
back with Ask Grace, then Grace's own question, "What would you like to
do?". Set-up uses English and one voice. It offers no language or wake-word picker.

This follows PRD ONB-01 to ONB-03 (`prototype/prd.md:923–927`), with three
changes. Wi-Fi comes first, because thinking and
speech run in the cloud. Email is optional: Grace thinks once the cloud
account behind speech and reasoning is usable and the tablet is online, so
Not now on the email step leaves only Email and Calendar empty. ONB-01 lets
only the sign-in be skipped; here every step but the explanation can be put
off, each at a stated cost.

Set-up is its own record. Its fixed written lines have recordings of
Grace's Cartesia voice bundled with the tablet, including the steps before
Wi-Fi and sign-in. The Talk practice uses cloud speech. The
record survives a restart, unlike the conversation. Which email accounts
exist, and how one is connected, is the accounts model's; whether the cloud
account is signed in and usable is the cloud connection's; her name is the
memory model's Name fact. Set-up only hears each of them. Pace and text size
stay the preferences model's: a set-up answer there is the same preview and
acknowledged save that Settings uses.

## Story: Set up my tablet

> As an older adult with a new tablet, I want a few plain questions that get
> it ready for me, that I can put off, and that pick up where I left them.

### Set-up has an ordered list of steps and a current one

Each step is pending, done (answered, or already true) or put off with Not
now. The facts are what the host reports: whether the tablet is online, whether an email account is connected, whether the cloud account
is signed in and usable (signed in, and not needing attention), whether she
has a saved name, and whether cloud speech is available. Grace can think
while the cloud account is usable and the tablet is online, with or without
an email account. The hand-over is the place after the last step, where
set-up is ending.

```quint
import preferences as P from "./preferences"
import shell as S from "./shell"
type SetupStage = WifiStep | AccountStep | NameStep | PaceStep | TextSizeStep | ExplainStep | TalkStep | TypeStep | CloseStep | ReopenStep | HandOverStep
type SetupPhase = Unstarted | Answering | Away | Ending | EndFailed | Ended
type SetupFacts = { online: bool, accountConnected: bool, cloudUsable: bool, named: bool, speechAvailable: bool }
type StepOutcome = Pending | Done | PutOff
type SetupProgress = { step: SetupStage, outcomes: int -> StepOutcome }
type Setup = { phase: SetupPhase, progress: SetupProgress, facts: SetupFacts, wentAway: bool, endToken: int, graceAccount: GraceAccount, tabletSignIn: TabletSignIn, googleLink: GoogleLink }
type SetupEffect = | AskWhatToDo
type SetupResult = { state: Setup, out: List[SetupEffect] }
pure val allSetupSteps: List[SetupStage] = List(WifiStep, AccountStep, NameStep, PaceStep, TextSizeStep, ExplainStep, TalkStep, TypeStep, CloseStep, ReopenStep, HandOverStep)
pure def orderOf(st: SetupStage): int =
  if (st == WifiStep) 0 else if (st == AccountStep) 1 else if (st == NameStep) 2 else if (st == PaceStep) 3
  else if (st == TextSizeStep) 4 else if (st == ExplainStep) 5 else if (st == TalkStep) 6 else if (st == TypeStep) 7
  else if (st == CloseStep) 8 else if (st == ReopenStep) 9 else 10
pure def nextStep(st: SetupStage): SetupStage =
  if (st == WifiStep) AccountStep else if (st == AccountStep) NameStep else if (st == NameStep) PaceStep
  else if (st == PaceStep) TextSizeStep else if (st == TextSizeStep) ExplainStep else if (st == ExplainStep) TalkStep
  else if (st == TalkStep) TypeStep else if (st == TypeStep) CloseStep else if (st == CloseStep) ReopenStep else HandOverStep
pure val noFacts: SetupFacts = { online: false, accountConnected: false, cloudUsable: false, named: false, speechAvailable: false }
pure def graceThinks(f: SetupFacts): bool = f.cloudUsable and f.online
pure def outcomeOf(p: SetupProgress, st: SetupStage): StepOutcome = p.outcomes.getOr(orderOf(st), Pending)
pure def withOutcome(p: SetupProgress, st: SetupStage, answered: bool): int -> StepOutcome = p.outcomes.put(orderOf(st), outcomeFor(answered))
pure def outcomeFor(answered: bool): StepOutcome = if (answered) Done else PutOff
```

### A new tablet starts in set-up

Nothing is answered yet and set-up has not ended. The first screen is the
start screen, waiting for the host to report its facts; set-up's own pages
show from that report on.

```quint
pure val initial: Setup = {
  phase: Unstarted, progress: { step: WifiStep, outcomes: Map() },
  facts: noFacts, wentAway: false, endToken: 0, graceAccount: CheckingAccount, tabletSignIn: NoTabletSignIn, googleLink: GoogleLinkUnknown
}
pure def showsSetUp(s: Setup): bool = s.phase == Answering or s.phase == Ending or s.phase == EndFailed
```

### A step whose outcome is already true is passed

Wi-Fi is passed when the tablet is online. The account step is passed when an email account is
connected, and the name step when she has a saved name. A step put off with
Not now is cleared the moment its outcome comes true: coming online clears a
put-off Wi-Fi step. Passing never goes beyond the name step, and never
repeats a finished step.

```quint
pure def passes(st: SetupStage, f: SetupFacts): bool =
  if (st == WifiStep) f.online
  else if (st == AccountStep) f.accountConnected
  else if (st == NameStep) f.named
  else false
pure def passOne(p: SetupProgress, st: SetupStage, f: SetupFacts): SetupProgress =
  if (passes(st, f) and (p.step == st or outcomeOf(p, st) == PutOff))
    { step: if (p.step == st) nextStep(st) else p.step, outcomes: withOutcome(p, st, true) }
  else p
pure def settledProgress(p: SetupProgress, f: SetupFacts): SetupProgress =
  passOne(passOne(passOne(p, WifiStep, f), AccountStep, f), NameStep, f)
```

### Once started, the current step is never one already true

Discovered by the proof: without it, nothing showed that Not now on a step
happens only while its outcome is not yet true, so a put-off step could have
stood beside a fact that already settles it.

```quint
pure def alwaysTheCurrentStepIsNotAlreadyTrue(s: Setup): bool =
  s.phase != Unstarted implies not(passes(s.progress.step, s.facts))
```

### The progress count fits the steps of this build

Set-up shows "Step n of 10", where 10 counts every step but the
hand-over. A step passed because it was already true still counts, so the
number only goes up within a run: a tablet already online opens on
"Step 2 of 10".

```quint
pure val shownStepCount: int = 10
pure def progressNumber(s: Setup): int = orderOf(s.progress.step) + 1
pure def alwaysTheCountFitsTheStepsShown(s: Setup): bool =
  (s.phase == Answering) implies (1 <= progressNumber(s) and progressNumber(s) <= shownStepCount)
```

### The host's report starts set-up, and a restart keeps the step

The host reports at every cold start whether the tablet is online, whether an email account is connected and whether she has
a saved name. The first report shows the first step not already true. After
a restart set-up is where it was: the same step, unless its outcome came
true meanwhile, and still on Home if she was there. Whether the cloud
account is usable and whether speech is available are unknown until they
are reported again, so an end that was being saved, or whose save failed,
is not known to be kept: she is on Home, and Carry on setting up saves it
again once Grace can think.

```quint
pure def withFacts(f: SetupFacts, s: Setup): Setup =
  val stops = (s.phase == Ending or s.phase == EndFailed) and not(graceThinks(f))
  { ...s, facts: f, progress: settledProgress(s.progress, f),
    phase: if (stops) Away else s.phase, wentAway: s.wentAway or stops }
pure def hostStarted(s: Setup, online: bool, connected: bool, named: bool): Setup =
  val t = withFacts({ online: online, accountConnected: connected, cloudUsable: false, named: named, speechAvailable: false }, s)
  { ...t, phase: if (s.phase == Unstarted) Answering else t.phase }
pure def stepRestartKeepsTheStep(before: Setup, via: str, after: Setup): bool =
  via == "hostStarted" implies
    (after.progress.step == before.progress.step or passes(before.progress.step, after.facts))
```

### Connectivity, the accounts, her name and speech are facts reported to set-up

Set-up does not connect anything itself. The Wi-Fi page, the accounts
model, the cloud connection, the memory model and cloud speech do; set-up
hears that the tablet came online or went offline, that an email account
was connected or removed, that the cloud account became usable or stopped
being usable, that her name was saved or deleted, and that speech became
available or stopped. It hears nothing before the host's first report,
which starts set-up. If Grace
stops being able to think while the end is being saved, or after a failed
save, she is taken to Home, where set-up waits.

```quint
pure def canConnectivityChanged(s: Setup, online: bool): bool = s.phase != Unstarted
pure def connectivityChanged(s: Setup, online: bool): Setup = withFacts({ ...s.facts, online: online }, s)
pure def canAccountChanged(s: Setup, connected: bool): bool = s.phase != Unstarted
pure def accountChanged(s: Setup, connected: bool): Setup = withFacts({ ...s.facts, accountConnected: connected }, s)
pure def canCloudChanged(s: Setup, usable: bool): bool = s.phase != Unstarted
pure def cloudChanged(s: Setup, usable: bool): Setup = withFacts({ ...s.facts, cloudUsable: usable }, s)
pure def canNameChanged(s: Setup, named: bool): bool = s.phase != Unstarted
pure def nameChanged(s: Setup, named: bool): Setup = withFacts({ ...s.facts, named: named }, s)
pure def canSpeechChanged(s: Setup, available: bool): bool = s.phase != Unstarted
pure def speechChanged(s: Setup, available: bool): Setup = { ...s, facts: { ...s.facts, speechAvailable: available } }
```

### Within a run, a step advances only on its own answer, a skip, or its outcome coming true

Pace, text size, the explanation of what Grace does and the four practice
steps are answered by their own control: the shell sends the pace and text
size answers only once the preferences store acknowledges the choice (a
choice equal to the current setting needs no save and is answered at once),
Talk when she has spoken once, Type when she has sent a typed line, Close
when she has closed Grace's window, and Reopen when she has brought it back
with Ask Grace. The explanation says in one sentence what Grace does, and
that while the microphone is on her voice goes to the cloud to be
understood and Grace's replies come back from it to be spoken. In the Close
step, closing Grace's window is her answer; it does not leave set-up. A tap anywhere else, or an
answer meant for another step, is refused. The name step is answered by the
memory model saving her name. Answering the last step reaches the hand-over
and, while Grace can think, asks the store to keep that set-up has ended;
otherwise she goes to Home, where set-up waits. Within a run the step never
goes back; only Run set-up again starts over.

```quint
pure def answerable(st: SetupStage): bool =
  st == PaceStep or st == TextSizeStep or st == ExplainStep or st == TalkStep or st == TypeStep or st == CloseStep or st == ReopenStep
pure def reachHandOver(q: SetupProgress, s: Setup): Setup =
  if (graceThinks(s.facts)) { ...s, progress: q, phase: Ending, endToken: s.endToken + 1 }
  else { ...s, progress: q, phase: Away, wentAway: true }
pure def moveOn(st: SetupStage, s: Setup, answered: bool): Setup =
  val onward = { step: nextStep(st), outcomes: withOutcome(s.progress, st, answered) }
  val q = settledProgress(onward, s.facts)
  if (q.step == HandOverStep) reachHandOver(q, s) else { ...s, progress: q }
pure def canAnswer(s: Setup, st: SetupStage): bool =
  s.phase == Answering and st == s.progress.step and answerable(st) and (st != TalkStep or talkPracticeAvailable(s))
pure def answer(s: Setup, st: SetupStage): Setup = moveOn(st, s, true)
pure def stepOnlyItsAnswerASkipOrItsOutcomeAdvances(before: Setup, via: str, after: Setup): bool =
  after.progress.step != before.progress.step implies
    (via == "answer" or via == "skip" or via == "runAgain" or passes(before.progress.step, after.facts))
pure def stepNeverGoesBack(before: Setup, after: Setup): bool =
  before.phase != Ended implies orderOf(after.progress.step) >= orderOf(before.progress.step)
```

### Each practice step rings at most one control

The practice steps point at the control they teach with a ring: Talk at
the dock's Talk button while Grace speaks, Type at the Type button, Close at
the window's Close button and Reopen at Ask Grace in the rail. No other
step, and no step while set-up is not being answered, rings anything. While
speech is unavailable the Talk step rings nothing and says why.

```quint
type RingTarget = NoRing | RingOnTalk | RingOnType | RingOnClose | RingOnAskGrace
pure def ringOn(s: Setup): RingTarget =
  if (s.phase != Answering) NoRing
  else if (s.progress.step == TalkStep) (if (talkPracticeAvailable(s)) RingOnTalk else NoRing)
  else if (s.progress.step == TypeStep) RingOnType
  else if (s.progress.step == CloseStep) RingOnClose
  else if (s.progress.step == ReopenStep) RingOnAskGrace
  else NoRing
```

### Every step but the explanation can be put off, at a stated cost, and is offered again in one place

Not now on Wi-Fi moves on, and the email step offers Wi-Fi again, as the
one thing connecting an email needs; the hand-over waits on Home for the
internet. Not now on the email step moves on to her name: Grace still helps
with everything but email, Email and Calendar stay empty, and Email offers
Connect your email whenever she wants it; once an account is connected the
email step is settled. Not
now on the name means Grace greets her without one, and her name can be
given later in Settings. On pace or text size, the live preview is undone,
the current setting stays, and Settings has the same choice. On a practice
step, she learns it later in Grace's own window, where the control still
works. Not now on Talk is always allowed; while speech is unavailable it is
the only way on. Not now on the last practice step reaches the hand-over as
answering it does. The explanation of what Grace does has only Next.

```quint
type SkipCost = NeedsInternet | NoEmailYet | GreetsWithoutName | KeepsCurrentSetting | LearnsLater | NotSkippable
type OfferedAgain = OnTheAccountStep | InEmail | InSettings | InGracesWindow | NotOffered
pure def skipCost(st: SetupStage): SkipCost =
  if (st == WifiStep) NeedsInternet else if (st == AccountStep) NoEmailYet
  else if (st == NameStep) GreetsWithoutName else if (st == PaceStep or st == TextSizeStep) KeepsCurrentSetting
  else if (st == TalkStep or st == TypeStep or st == CloseStep or st == ReopenStep) LearnsLater else NotSkippable
pure def offeredAgain(st: SetupStage): OfferedAgain =
  if (st == WifiStep) OnTheAccountStep else if (st == AccountStep) InEmail
  else if (st == NameStep or st == PaceStep or st == TextSizeStep) InSettings
  else if (st == TalkStep or st == TypeStep or st == CloseStep or st == ReopenStep) InGracesWindow else NotOffered
pure def canSkip(s: Setup, st: SetupStage): bool = s.phase == Answering and st == s.progress.step and skipCost(st) != NotSkippable
pure def skip(s: Setup, st: SetupStage): Setup = moveOn(st, s, false)
pure def accountPutOff(s: Setup): bool = outcomeOf(s.progress, AccountStep) == PutOff
pure def lawEveryPutOffStepIsOfferedAgain(st: SetupStage): bool =
  (skipCost(st) == NotSkippable) == (offeredAgain(st) == NotOffered)
```

### Grace helps without an email account

The email step says plainly what connecting lets Grace do: read her email
and calendar to help her, and send an email, move one to Trash or change an
event only when she says so. Whether Grace can think never depends on an
email account: only on the cloud account being usable and the tablet being
online.

```quint
pure def factsWith(online: bool, connected: bool, usable: bool): SetupFacts =
  { online: online, accountConnected: connected, cloudUsable: usable, named: false, speechAvailable: false }
pure def lawGraceThinksWithoutEmail(online: bool, connected: bool, usable: bool): bool =
  graceThinks(factsWith(online, connected, usable)) == graceThinks(factsWith(online, not(connected), usable)) and
  (graceThinks(factsWith(online, connected, usable)) iff (usable and online))
```

### A put-off email step is still missing, and the email step is done only with an account

Not now on the email step never claims an account: while it stays put off
no email account is connected, and the moment one is connected the step is
done. The email step is marked done only while an email account is
connected, so set-up never says her email is connected when it is not.

```quint
pure def alwaysPutOffEmailIsStillMissing(s: Setup): bool =
  accountPutOff(s) implies not(s.facts.accountConnected)
pure def stepEmailIsDoneOnlyWithAnAccount(before: Setup, after: Setup): bool =
  (outcomeOf(before.progress, AccountStep) != Done and outcomeOf(after.progress, AccountStep) == Done) implies
    after.facts.accountConnected
```

### Set-up ends only while Grace can think

The hand-over opens a conversation in which Grace must think, so it is
saved and ended only while the cloud account is usable and the tablet is
online. Reaching the hand-over at any other time leaves her on Home, which
says what is missing (the internet, or an account that needs attention),
and Carry on setting up comes back when Grace can think.

```quint
pure def alwaysTheEndIsSavedOnlyWhileGraceCanThink(s: Setup): bool =
  (s.phase == Ending or s.phase == EndFailed) implies graceThinks(s.facts)
pure def stepSetUpEndsOnlyWhileGraceCanThink(before: Setup, after: Setup): bool =
  (before.phase != Ended and after.phase == Ended) implies graceThinks(after.facts)
```

### Set-up reads its recorded lines offline and Talk practice needs cloud speech

While set-up is on screen, Grace reads its written prompt using the
recordings bundled with the app. Voice off, mute and zero volume silence
the recording. It follows her volume and speaking pace, stops when the
step closes or changes, and can be replayed by tapping Read aloud.
While cloud speech is unavailable, the Talk step reads why she can choose
Not now. Practising Talk still needs Grace to be able to think and cloud
speech to be available, including microphone permission.

```quint
pure def readsAloud(s: Setup, settings: P::DisplayPreferences): bool =
  showsSetUp(s) and P::audible(settings)
pure def talkPracticeAvailable(s: Setup): bool =
  showsSetUp(s) and graceThinks(s.facts) and s.facts.speechAvailable and orderOf(s.progress.step) > orderOf(AccountStep)
pure def stepTalkIsTriedOnlyWhileGraceSpeaks(before: Setup, via: str, after: Setup): bool =
  (via == "answer" and before.progress.step == TalkStep and after.progress.step != TalkStep) implies talkPracticeAvailable(before)
```

### Every step before the current one is answered, put off or already true

Resuming never repeats a finished step, and no step ahead is settled early.

```quint
pure def alwaysEarlierStepsAreSettled(s: Setup): bool =
  allSetupSteps.every(st =>
    if (orderOf(st) < orderOf(s.progress.step)) outcomeOf(s.progress, st) != Pending
    else if (st == s.progress.step and st == AccountStep) outcomeOf(s.progress, st) != Done
    else outcomeOf(s.progress, st) == Pending)
```

### Leaving mid-way resumes at the same step

While set-up shows, it fills the screen: the rail, Home's cards and
Settings are out of reach, except Ask Grace in the rail while the Reopen
step asks for it, Grace's window opens only for the practice steps,
and only the system's volume keys work beside set-up's own page. Set-up's
own Close, Back or launcher Home take her to Home, where Carry on setting up brings her
back to the step she left. The screen sleeping and waking tells set-up
nothing, so the step is kept. An end being saved, or one whose save failed,
can be left the same way, and carrying on saves it again; at the hand-over
Carry on is offered only while Grace can think. Whether set-up has gone to
Home is kept for the run.

```quint
pure def canLeave(s: Setup): bool = showsSetUp(s)
pure def leave(s: Setup): Setup = { ...s, phase: Away, wentAway: true }
pure def canResume(s: Setup): bool = s.phase == Away and (s.progress.step != HandOverStep or graceThinks(s.facts))
pure def resume(s: Setup): Setup =
  if (s.progress.step == HandOverStep) reachHandOver(s.progress, s) else { ...s, phase: Answering }
pure def alwaysAwayMeansSetUpWentAway(s: Setup): bool = s.phase == Away implies s.wentAway
```

### Set-up ends while Grace can think and she keeps going

From any started state where Grace can think, set-up ends, as long as she
answers, puts off, carries on or retries a failed save whenever she can
and the store acknowledges a request it is given, unless Grace stops being able to think
on the way. Nothing promises the internet, the account or the cloud, so
this is the only end set-up can promise.

```quint
pure val fair_answer = "strong"
pure val fair_skip = "strong"
pure val fair_resume = "strong"
pure val fair_retryEnd = "strong"
pure val fair_endSaved = "strong"
pure def leadsToSetUpEnds(s: Setup, later: Setup): bool =
  (s.phase != Unstarted and graceThinks(s.facts)) implies (later.phase == Ended or not(graceThinks(later.facts)))
```

### Each run of set-up ends exactly once, on the store's current acknowledgement

The end is kept only when the store acknowledges the current request. Then,
and only then, set-up hands over: Grace's window opens on the ordinary
conversation with "What would you like to do?", and her answer there starts
a task. A failed save says so and offers Retry; an acknowledgement for an
earlier request is refused. Each request carries its own token, and tokens
only count up. Saving, a failed save and the end all stand at the
hand-over, which is never a question. Once ended, set-up stays ended until
she chooses Run set-up again in Settings, which starts a new run from the
first step not already true, keeping the host's facts. A run started again
ends only by walking it to the hand-over; leaving it waits on Home like any
other.

```quint
pure def canEndSaved(s: Setup, token: int): bool = s.phase == Ending and token == s.endToken
pure def endSaved(s: Setup, token: int): SetupResult = { state: { ...s, phase: Ended }, out: List(AskWhatToDo) }
pure def canEndSaveFailed(s: Setup, token: int): bool = s.phase == Ending and token == s.endToken
pure def endSaveFailed(s: Setup, token: int): Setup = { ...s, phase: EndFailed }
pure def canRetryEnd(s: Setup): bool = s.phase == EndFailed
pure def retryEnd(s: Setup): Setup = { ...s, phase: Ending, endToken: s.endToken + 1 }
pure def canRunAgain(s: Setup): bool = s.phase == Ended
pure def runAgain(s: Setup): Setup =
  { ...s, phase: Answering, wentAway: false, progress: settledProgress({ step: WifiStep, outcomes: Map() }, s.facts) }
pure def stepEachRunEndsOnce(before: Setup, after: Setup, out: List[SetupEffect]): bool =
  ((before.phase == Ended and after.phase != Ended) implies
    (after.phase == Answering and orderOf(after.progress.step) <= orderOf(PaceStep))) and
  ((out.length() > 0) iff (before.phase != Ended and after.phase == Ended))
pure def stepOnlyTheAcknowledgementEnds(before: Setup, via: str, after: Setup): bool =
  ((before.phase != Ended and after.phase == Ended) implies via == "endSaved") and after.endToken >= before.endToken
pure def alwaysEndingIsAtTheHandOver(s: Setup): bool =
  (s.phase == Ending or s.phase == EndFailed or s.phase == Ended) implies s.progress.step == HandOverStep
pure def alwaysTheHandOverIsNotAQuestion(s: Setup): bool =
  s.progress.step == HandOverStep implies s.phase != Answering and s.phase != Unstarted
pure def alwaysEndTokensCount(s: Setup): bool = s.endToken >= 0
```

### Set-up answers for pace and text size are preference previews

Set-up keeps no pace or text size of its own. Its choice is the preferences
model's preview of the current settings with only that one setting changed,
always a preview Settings itself could make.

```quint
pure def paceChoice(settings: P::DisplayPreferences, pace: P::Pace): P::DisplayPreferences = { ...settings, pace: pace }
pure def textSizeChoice(settings: P::DisplayPreferences, chosenSize: P::TextSize): P::DisplayPreferences = { ...settings, textSize: chosenSize }
pure def lawSetUpChoicesArePreferencePreviews(settings: P::DisplayPreferences, pace: P::Pace, chosenSize: P::TextSize): bool =
  val p = { ...P::initial, session: settings }
  P::validSettings(settings) implies
    (paceChoice(settings, pace) == settings or P::canPreview(p, paceChoice(settings, pace), P::PreferenceUser)) and
    (textSizeChoice(settings, chosenSize) == settings or P::canPreview(p, textSizeChoice(settings, chosenSize), P::PreferenceUser)) and
    paceChoice(settings, pace).textSize == settings.textSize and textSizeChoice(settings, chosenSize).pace == settings.pace
```

### Every way through set-up is reachable

A finished set-up, a failed save, set-up carrying on with email put off, a put-off Wi-Fi step,
a resumed set-up, Talk tried aloud, and
set-up waiting on Home at the hand-over for Grace to be able to think are
all reachable.

```quint
pure val weight_hostStarted = 2
pure val weight_cloudChanged = 8
pure val weight_answer = 64
pure val weight_skip = 64
pure val weight_resume = 16
pure val weight_endSaved = 32
pure val weight_endSaveFailed = 32
pure val weight_retryEnd = 16
pure val weight_runAgain = 16
pure def sometimesFinished(s: Setup): bool = s.phase == Ended
pure def sometimesSaveFailed(s: Setup): bool = s.phase == EndFailed
pure def sometimesCarriesOnWithoutEmail(s: Setup): bool =
  accountPutOff(s) and not(s.facts.accountConnected) and orderOf(s.progress.step) > orderOf(AccountStep)
pure def sometimesWifiPutOff(s: Setup): bool = outcomeOf(s.progress, WifiStep) == PutOff
pure def sometimesResumed(s: Setup): bool = s.phase == Answering and s.wentAway and orderOf(s.progress.step) > orderOf(AccountStep)
pure def sometimesTalkTriedAloud(s: Setup): bool = outcomeOf(s.progress, TalkStep) == Done
pure def sometimesWaitsForGraceAtTheHandOver(s: Setup): bool = s.phase == Away and s.progress.step == HandOverStep and not(graceThinks(s.facts))
```


## Story: Sign in to Grace and manage my subscription

> As a person using Grace, I can sign in to my own Grace account, see my
> subscription, manage it with the payment provider, or sign out from Settings.

### Sign-in verification codes are secret and leave only to verify sign-in

A one-time email or SMS sign-in code stays branded as a secret in the shell
and leaves only into the cloud or tablet verification call.

```quint
type SecretSignInCode = str
pure def declassifySignInCodeEntered(code: SecretSignInCode): bool = code != ""
pure def declassifyToAuthVerify(code: SecretSignInCode): str = code
```

### Membership redemption codes and device authorization codes are secret

A membership redemption code and a one-time device authorization callback code
stay branded as secrets in the shell and leave only through their named egress
sinks.

```quint
type SecretRedemptionCode = str
pure def declassifyRedemptionCodeEntered(code: SecretRedemptionCode): bool = code != ""
pure def declassifyToRedemption(code: SecretRedemptionCode): str = code

type SecretDeviceAuthCode = str
pure def declassifyDeviceAuthPresent(code: SecretDeviceAuthCode): bool = code != ""
pure def declassifyToDeviceCallback(code: SecretDeviceAuthCode): str = code
```

### Subscription actions belong to the Grace account that is signed in

The acknowledged tablet can keep its delegated mail and calendar access
without asking the person to sign in for every key rotation. The operating
system can maintain the lease and renew the key on a connected tablet
while Grace is closed. The selected Grace Cloud deployment issues the lease
and acknowledges the successor key before the tablet uses it. A tablet
obtains its lease at verified enrollment or by signing in again as the
same owner. An open Grace view checks the current lease again when Android
reports that its credential changed.

The native account custodian keeps the lease secrets. The renderer, the
assistant and browser tabs receive no lease credentials. A key renewed
through the same lease retains its binding to the same vault owner even
after an interruption or restart. A new enrollment has its own credential
binding and follows the existing vault ownership rules. Sign-out removes
the lease from use and keeps any outstanding revocation in native custody.

Settings opens Account even without a network connection. The device uses
the Grace service's authenticated account and subscription response. An
account from another service, a checkout return, or a browser tab's sign-in
does not establish a Grace session or an active subscription. If the check
fails, or the plan of the signed-in web account or tablet could not be read,
offer to check again. When the Grace service answers a tablet's check by
refusing its sign-in, Grace says the sign-in is no longer accepted and asks
her to sign in again; a check that got no answer never says so.
Account details are private to the device UI. A current subscription never
offers checkout. A previously registered customer may both manage their
account and subscribe again when the service reports checkout is available.
The web page shows the sign-in methods that the Grace service's signed-out
report lists, which only that service reports. The Android app checks its
own session and shows the account in Settings. A web session for an
already-started browser approval authorizes a tablet only after the person
confirms the tablet sign-in in the browser.

Each source reports through its own event. The tablet's own Grace session
reports whether this tablet is signed in, signed out, or needs to clear a
previous sign-in whose owner could not be verified because the credential
expired or the service rejected it. Signed in, it also reports its
account's ID, address and plan when it could read them; signed out, whether
its service offers email sign-in. The Grace service's
authenticated response reports only the web account, its plan and its Google
connection; either may report that the account could not be checked. A signed-in web
account or a tablet whose acknowledged mail lease names the signed-in owner
can carry Google link state. The tablet reports the owner and a non-secret
lease version. The owner from the Google status must match before that link
can be shown. Every change to the
account shown comes from one of these two reports, each carrying only what
its source may report. Another service, a checkout return and a browser
tab's sign-in have no way to change the account, so none of them establishes
a session, and with it a plan; this is the step rule's promise, not a
separate law. A tablet asking to sign in is confirmed only by the person's
own choice, while a web account is signed in, and the confirmation holds
only while the reports name that signed-in account: any other report, even
one that the account could not be checked, asks her again. She confirms for
the account she is shown, and may confirm again for that same account while
her earlier confirmation still holds, as after a sign-in that did not
finish. She can cancel while Grace checks the account or waits for a sign-in
code. The tablet must then ask again before she can confirm. The model records
her confirmation. The browser opens the tablet's callback only when the
service's reply is the registered callback with the request's own state and
one code, the check isTheRequestsOwnReturn under "Browser approval needs an
explicit choice for the shown account". Just before it opens that callback,
the browser checks again that the same request still has her confirmation,
through tabletSignInConfirmed, so a late reply cannot reopen a cancelled
request.

A tablet signed in with its own session keeps Account in the app. It offers
checkout for its own account, and the [payment page](#paying-happens-on-stripes-own-page-which-only-her-tap-opens)
opens outside Grace. The Stripe customer portal is offered on the web account
only, because it needs a fresh sign-in there. That Settings
opens Account without a network connection is [the device
shell](./shell.md)'s "Settings and rail popovers preserve the surface
underneath": no connectivity check gates opening Settings. Account details
stay private by keeping them out of captures: whenever Settings shows the
Account page, the tablet's window is closed to screenshots, screen recording
and the recent-apps preview, as soon as the page opens and until another
page or surface replaces it, while a rail popover covers part of it, while
the tablet sleeps on it and whatever the network does. The rules below check
that the device shell keeps the Account page shown through each of these;
the shell closes the window whenever accountDetailsShown holds, and a tablet
that refuses is logged. Account settings offers to clear the old tablet
sign-in when the device reports that it needs cleanup. Until the person
confirms and the tablet reports an ordinary signed-out state, new sign-in
is unavailable. Cleanup does not verify an owner.

```quint
type GraceMember = { accountId: str, email: str, plan: GracePlan }
type TabletAccountDetails = TabletAccountUnavailable | TabletSignInRejected | TabletAccountKnown(GraceMember)
type TabletMailAuthority = { accountId: str, leaseVersion: str }
type MailLeaseUpgradePhase = LeaseUpgradeNotRequired | LeaseUpgradeRequired | LeaseUpgradeSignInPending | LeaseUpgradeAcknowledgmentPending | LeaseMailReady(TabletMailAuthority)
type GraceAccount = CheckingAccount | GraceDeviceSignedOut({ emailCode: bool }) | GraceDeviceSignInNeedsCleanup | GraceDeviceSignedIn({ mailLeaseUpgrade: MailLeaseUpgradePhase, details: TabletAccountDetails }) | GraceSignedOut({ google: bool, emailCode: bool, smsCode: bool }) | AccountUnavailable | GraceSignedIn(GraceMember)
pure def tabletAccount(lease: MailLeaseUpgradePhase, details: TabletAccountDetails): GraceAccount =
  GraceDeviceSignedIn({ mailLeaseUpgrade: lease, details: details })
pure val signedInTablet: GraceAccount = tabletAccount(LeaseUpgradeNotRequired, TabletAccountUnavailable)
pure def accountDetails(account: GraceAccount): TabletAccountDetails = match account {
  | GraceSignedIn(info) => TabletAccountKnown({ accountId: info.accountId, email: info.email, plan: info.plan })
  | GraceDeviceSignedIn(tablet) => tablet.details
  | _ => TabletAccountUnavailable
}
pure def subscriptionPlan(account: GraceAccount): GracePlan =
  val details = accountDetails(account)
  match details {
    | TabletAccountKnown(info) => info.plan
    | _ => planNotRead
  }
type AccountSource = TabletSession | GraceService
type TabletSignIn = NoTabletSignIn | TabletSignInAsked | TabletSignInConfirmed({ accountId: str })
pure def mayStartCheckout(account: GraceAccount): bool = match account {
  | GraceSignedIn(info) => planOffersCheckout(info.plan)
  | GraceDeviceSignedIn(_) => planOffersCheckout(subscriptionPlan(account))
  | _ => false
}
pure def mayOpenBillingPortal(account: GraceAccount): bool = match account {
  | GraceSignedIn(info) => info.plan.portal
  | _ => false
}
pure def reportedBy(source: AccountSource, report: GraceAccount): bool = match report {
  | GraceDeviceSignedIn(_) => source == TabletSession
  | GraceDeviceSignedOut(_) => source == TabletSession
  | GraceDeviceSignInNeedsCleanup => source == TabletSession
  | GraceSignedIn(_) => source == GraceService
  | GraceSignedOut(_) => source == GraceService
  | AccountUnavailable => source == TabletSession or source == GraceService
  | CheckingAccount => false
}
pure def mayBeginDeviceSignIn(account: GraceAccount): bool = match account {
  | GraceDeviceSignedOut(_) => true
  | _ => false
}
pure def mayCleanupLegacySignIn(account: GraceAccount): bool = account == GraceDeviceSignInNeedsCleanup
pure def lawASignInNeedingCleanupCannotBeginANewSignIn(account: GraceAccount): bool =
  mayCleanupLegacySignIn(account) implies not(mayBeginDeviceSignIn(account))
pure def sometimesLegacySignInNeedsCleanup(s: Setup): bool = mayCleanupLegacySignIn(s.graceAccount)
pure def mayCheckAccountAgain(account: GraceAccount): bool = match account {
  | AccountUnavailable => true
  | GraceSignedIn(info) => info.plan.standing == PlanUnknown
  | GraceDeviceSignedIn(_) => subscriptionPlan(account).standing == PlanUnknown and not(tabletSignInRejected(account))
  | _ => false
}
pure def lawAFailedCheckOffersToCheckAgain(accountId: str, email: str): bool =
  mayCheckAccountAgain(AccountUnavailable) and mayCheckAccountAgain(GraceSignedIn({ accountId: accountId, email: email, plan: planNotRead }))
pure def tabletSignInRejected(account: GraceAccount): bool = accountDetails(account) == TabletSignInRejected
pure def lawARejectedSignInIsNotAFailedCheck(account: GraceAccount): bool =
  tabletSignInRejected(account) implies (isTabletSignedIn(account) and not(mayCheckAccountAgain(account)))
pure def isTabletSignedIn(account: GraceAccount): bool = match account {
  | GraceDeviceSignedIn(_) => true
  | _ => false
}
pure def lawCheckoutAndPortalAreWebActions(account: GraceAccount): bool =
  isTabletSignedIn(account) implies
    (not(mayOpenBillingPortal(account)) and (mayStartCheckout(account) implies planOffersCheckout(subscriptionPlan(account))))
pure def linkUnknown(link: GoogleLink): bool = match link {
  | GoogleLinkUnknown => true
  | _ => false
}
pure def tabletSignInAsked(t: TabletSignIn): bool = match t {
  | TabletSignInAsked => true
  | _ => false
}
pure def showsTabletSignIn(t: TabletSignIn): bool = match t {
  | NoTabletSignIn => false
  | _ => true
}
pure def webAccountId(account: GraceAccount): str = match account {
  | GraceSignedIn(person) => person.accountId
  | _ => ""
}
pure def keptTabletSignIn(t: TabletSignIn, report: GraceAccount): TabletSignIn = match t {
  | TabletSignInConfirmed(c) => if (c.accountId == webAccountId(report)) TabletSignInConfirmed({ accountId: c.accountId }) else TabletSignInAsked
  | _ => t
}
pure def leaseAccountId(mailLease: MailLeaseUpgradePhase): str = match mailLease {
  | LeaseMailReady(owner) => if (owner.leaseVersion != "") owner.accountId else ""
  | _ => ""
}
pure def tabletMailAccountId(account: GraceAccount): str = match account {
  | GraceDeviceSignedIn(tablet) => leaseAccountId(tablet.mailLeaseUpgrade)
  | _ => ""
}
pure def managedReadAccountId(account: GraceAccount): str =
  if (webAccountId(account) != "") webAccountId(account) else tabletMailAccountId(account)
pure def canReportGraceAccount(s: Setup, report: GraceAccount, link: GoogleLink): bool =
  reportedBy(TabletSession, report) and (linkUnknown(link) or tabletMailAccountId(report) != "")
pure def reportGraceAccount(s: Setup, report: GraceAccount, link: GoogleLink): Setup =
  { ...s, graceAccount: report, googleLink: link, tabletSignIn: keptTabletSignIn(s.tabletSignIn, report) }
pure def canReportGraceService(s: Setup, report: GraceAccount, link: GoogleLink): bool =
  reportedBy(GraceService, report) and (linkUnknown(link) or webAccountId(report) != "")
pure def reportGraceService(s: Setup, report: GraceAccount, link: GoogleLink): Setup =
  { ...s, graceAccount: report, googleLink: link, tabletSignIn: keptTabletSignIn(s.tabletSignIn, report) }
pure def reportTabletSignIn(s: Setup, waiting: bool): Setup = { ...s, tabletSignIn: if (waiting) TabletSignInAsked else NoTabletSignIn }
pure def canConfirmTabletSignIn(s: Setup, accountId: str): bool =
  accountId != "" and accountId == webAccountId(s.graceAccount) and (tabletSignInAsked(s.tabletSignIn) or tabletSignInConfirmed(s))
pure def confirmTabletSignIn(s: Setup, accountId: str): Setup = { ...s, tabletSignIn: TabletSignInConfirmed({ accountId: accountId }) }
pure def tabletSignInConfirmed(s: Setup): bool =
  val t = s.tabletSignIn
  match t {
    | TabletSignInConfirmed(c) => c.accountId != "" and c.accountId == webAccountId(s.graceAccount)
    | _ => false
  }
pure def alwaysATabletSignInIsConfirmedForTheSignedInAccount(s: Setup): bool =
  val t = s.tabletSignIn
  match t {
    | TabletSignInConfirmed(_) => tabletSignInConfirmed(s)
    | _ => true
  }
pure def stepOnlyThePersonConfirmsATabletSignIn(before: Setup, via: str, after: Setup): bool =
  (tabletSignInConfirmed(after) and not(tabletSignInConfirmed(before))) implies
    (via == "confirmTabletSignIn" and tabletSignInAsked(before.tabletSignIn))
pure def stepTheAccountComesOnlyFromItsOwnSource(before: Setup, via: str, after: Setup): bool =
  after.graceAccount != before.graceAccount implies
    ((via == "reportGraceAccount" and reportedBy(TabletSession, after.graceAccount)) or
     (via == "reportGraceService" and reportedBy(GraceService, after.graceAccount)))
pure def alwaysOnlyAnAuthorizedAccountCarriesAGoogleConnection(s: Setup): bool =
  linkUnknown(s.googleLink) or managedReadAccountId(s.graceAccount) != ""
pure val reportValues: Set[GraceAccount] = Set(
  CheckingAccount, GraceDeviceSignedOut({ emailCode: false }), GraceDeviceSignedOut({ emailCode: true }), GraceDeviceSignInNeedsCleanup, signedInTablet, AccountUnavailable,
  tabletAccount(LeaseUpgradeRequired, TabletAccountUnavailable),
  tabletAccount(LeaseUpgradeSignInPending, TabletAccountUnavailable),
  tabletAccount(LeaseUpgradeAcknowledgmentPending, TabletAccountUnavailable),
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", plan: planWith(PlanNone, 0, true, false) })),
  tabletAccount(LeaseMailReady({ accountId: "other", leaseVersion: "second" }), TabletAccountKnown({ accountId: "other", email: "other@example.com", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletSignInRejected),
  GraceSignedOut({ google: true, emailCode: true, smsCode: false }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", plan: planWith(PlanNone, 0, true, false) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", plan: planWith(PlanUnpaid, 0, false, true) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", plan: planWith(PlanEnded, 1000, true, true) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", plan: planWith(PlanNone, 0, false, false) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", plan: planNotRead }),
  GraceSignedIn({ accountId: "other", email: "", plan: planWith(PlanIncluded, 0, false, false) }),
  GraceSignedIn({ accountId: "other", email: "", plan: planWith(PlanPaymentDue, 1500, false, true) }),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: planWith(PlanEnded, 0, true, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: planWith(PlanUnpaid, 0, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: planWith(PlanStarting, 0, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: { ...planWith(PlanIncluded, 2000, false, true), paymentFailed: true } })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: { ...planWith(PlanNone, 0, true, false), usable: true } }))
)
pure val accountValues: Set[GraceAccount] = reportValues
pure val accountIdValues: Set[str] = Set("", "known", "other")
pure val tValues: Set[TabletSignIn] = Set(NoTabletSignIn, TabletSignInAsked, TabletSignInConfirmed({ accountId: "known" }), TabletSignInConfirmed({ accountId: "other" }))
pure val mailLeaseValues: Set[MailLeaseUpgradePhase] = Set(LeaseUpgradeNotRequired, LeaseUpgradeRequired,
  LeaseMailReady({ accountId: "known", leaseVersion: "first" }), LeaseMailReady({ accountId: "known", leaseVersion: "" }))
pure def lawAnActivePlanDoesNotOfferCheckout(account: GraceAccount): bool =
  match account {
    | GraceSignedIn(info) => (hasActiveSubscription(account) or paymentNeeded(info.plan)) implies not(mayStartCheckout(account))
    | GraceDeviceSignedIn(_) => (hasActiveSubscription(account) or paymentNeeded(subscriptionPlan(account))) implies not(mayStartCheckout(account))
    | _ => true
  }
pure def lawAReturningCustomerMayManageAndSubscribeAgain(accountId: str, email: str): bool =
  val returning = GraceSignedIn({ accountId: accountId, email: email, plan: planWith(PlanEnded, 0, true, true) })
  mayStartCheckout(returning) and mayOpenBillingPortal(returning)
pure def accountDetailsShown(device: S::Shell): bool =
  device.surface == S::DeviceSettings and device.settingsPage == S::AccountSettings
pure def lawOpeningTheAccountPageClosesTheWindowToCaptures(device: S::Shell): bool =
  S::canChooseSettingsPage(device, S::AccountSettings) implies accountDetailsShown(S::chooseSettingsPage(device, S::AccountSettings))
pure def lawTheAccountPageStaysClosedToCapturesUntilItIsReplaced(device: S::Shell, cover: S::RailPopover, network: S::Connectivity): bool =
  accountDetailsShown(device) implies
    (accountDetailsShown(S::togglePopover(device, cover)) and accountDetailsShown(S::dismissPopover(device)) and
     accountDetailsShown(S::sleep(device)) and accountDetailsShown(S::wake(device)) and
     accountDetailsShown(S::setConnectivity(device, network)))
pure val readyDevice: S::Shell = S::finishStartup(S::initial, true)
pure val deviceValues: Set[S::Shell] = Set(
  S::initial, readyDevice, S::openSurface(readyDevice, S::Browser),
  S::chooseSettingsPage(readyDevice, S::NetworkSettings),
  S::chooseSettingsPage(readyDevice, S::AccountSettings),
  S::togglePopover(S::chooseSettingsPage(readyDevice, S::AccountSettings), S::WifiPopover),
  S::sleep(S::chooseSettingsPage(readyDevice, S::AccountSettings))
)
```

### The plan shown is the one the Grace service reported, with its next date

Account shows one plan and the date that goes with it: until when the plan
was given to her, when a subscription renews, when a cancelled one ends, or
when one ended. When a payment did not go through, Grace says so. She can
carry on until the service stops trying to collect it, and the date shown is
that day. After it the plan is unpaid, and nothing pays for Grace until she
pays. A plan given without an end shows no date, and neither does an end the
service has not reached. A subscription she has just paid for reads as a
payment being checked until the service confirms it. If the service reports a
status this version does not know, or a status that contradicts who pays, the
plan is unknown and Grace offers to check again.

A plan can be given to her while her own subscription has a payment problem.
The given plan then pays, so Account shows it with its own date, and the
payment that did not go through beside it. For any other plan, the plan itself
names the payment problem: its payment did not go through, or it is not paid.

The service also reports whether Grace can answer her now, because a balance
or free use can pay without a plan. When the plan pays but its allowance is
spent and nothing else pays, Grace shows the day the service gives for its
return.

```quint
type PlanStanding = PlanUnknown | PlanNone | PlanStarting | PlanIncluded | PlanActive | PlanEnding | PlanPaymentDue | PlanUnpaid | PlanEnded
type GracePlan = { standing: PlanStanding, until: int, allowanceBackAt: int, checkout: bool, portal: bool, paymentFailed: bool, usable: bool }
type PlanPayer = PaysBySubscription | PaysByGrant | NothingPays
type SubscriptionState = NeverSubscribed | SubscriptionStarting | SubscriptionCurrent | SubscriptionRetrying | SubscriptionUnpaid | SubscriptionCanceled | SubscriptionNeverStarted
type BillingFacts = { payer: PlanPayer, subscription: SubscriptionState, cancels: bool, periodEnd: int, retriesUntil: int, grantEnd: int, grantEnded: bool, allowanceBackAt: int, usable: bool, sellsPlans: bool, now: int }
pure def planWith(standing: PlanStanding, until: int, checkout: bool, portal: bool): GracePlan =
  { standing: standing, until: until, allowanceBackAt: 0, checkout: checkout, portal: portal,
    paymentFailed: Set(PlanPaymentDue, PlanUnpaid).contains(standing), usable: paysNow(standing) }
pure val planNotRead: GracePlan = planWith(PlanUnknown, 0, false, false)
pure def standingFrom(billing: BillingFacts): PlanStanding =
  if (billing.payer == PaysByGrant) PlanIncluded
  else if (billing.subscription == SubscriptionUnpaid) PlanUnpaid
  else if (billing.subscription == SubscriptionRetrying) PlanPaymentDue
  else if (billing.payer == PaysBySubscription) (if (billing.cancels) PlanEnding else PlanActive)
  else if (billing.subscription == SubscriptionCurrent) PlanUnknown
  else if (billing.subscription == SubscriptionStarting) PlanStarting
  else if (billing.subscription == SubscriptionCanceled or billing.grantEnded) PlanEnded
  else PlanNone
pure def pastOnly(at: int, now: int): int = if (at <= now) at else 0
pure def untilFrom(billing: BillingFacts): int =
  val standing = standingFrom(billing)
  if (standing == PlanPaymentDue) billing.retriesUntil
  else if (standing == PlanIncluded) billing.grantEnd
  else if (standing == PlanActive or standing == PlanEnding) billing.periodEnd
  else if (standing == PlanEnded) pastOnly(if (billing.subscription == SubscriptionCanceled) billing.periodEnd else billing.grantEnd, billing.now)
  else 0
pure def paysNow(standing: PlanStanding): bool = Set(PlanIncluded, PlanActive, PlanEnding, PlanPaymentDue).contains(standing)
pure def paymentFailedBesideThePlan(plan: GracePlan): bool = plan.paymentFailed and plan.standing == PlanIncluded
pure def paymentNeeded(plan: GracePlan): bool =
  plan.standing == PlanPaymentDue or plan.standing == PlanUnpaid or paymentFailedBesideThePlan(plan)
pure def planOffersCheckout(plan: GracePlan): bool = plan.checkout and (plan.standing == PlanNone or plan.standing == PlanEnded)
pure def planFrom(billing: BillingFacts): GracePlan = {
  standing: standingFrom(billing),
  until: untilFrom(billing),
  allowanceBackAt: if (paysNow(standingFrom(billing)) and not(billing.usable)) billing.allowanceBackAt else 0,
  checkout: billing.sellsPlans and billing.payer == NothingPays and
    Set(NeverSubscribed, SubscriptionCanceled, SubscriptionNeverStarted).contains(billing.subscription),
  portal: billing.sellsPlans and billing.subscription != NeverSubscribed,
  paymentFailed: billing.subscription == SubscriptionUnpaid or billing.subscription == SubscriptionRetrying,
  usable: billing.usable
}
pure def planWords(standing: PlanStanding): str = match standing {
  | PlanUnknown => "Unavailable"
  | PlanNone => "Inactive"
  | PlanStarting => "Payment is being checked"
  | PlanIncluded => "Active"
  | PlanActive => "Active"
  | PlanEnding => "Active"
  | PlanPaymentDue => "Payment didn’t go through"
  | PlanUnpaid => "Not paid"
  | PlanEnded => "Ended"
}
pure def planDateWords(standing: PlanStanding): str = match standing {
  | PlanIncluded => "Included until"
  | PlanActive => "Renews on"
  | PlanEnding => "Ends on"
  | PlanPaymentDue => "Works until"
  | PlanEnded => "Ended on"
  | _ => ""
}
pure val billingFacts: BillingFacts = { payer: NothingPays, subscription: NeverSubscribed, cancels: false, periodEnd: 0, retriesUntil: 0, grantEnd: 0, grantEnded: false, allowanceBackAt: 0, usable: false, sellsPlans: true, now: 1000 }
pure val billingValues: Set[BillingFacts] = Set(
  billingFacts, { ...billingFacts, sellsPlans: false },
  { ...billingFacts, payer: PaysByGrant }, { ...billingFacts, payer: PaysByGrant, grantEnd: 2000, allowanceBackAt: 1800 },
  { ...billingFacts, grantEnded: true, grantEnd: 900 }, { ...billingFacts, grantEnded: true, grantEnd: 2000 },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionCurrent, periodEnd: 2000 },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionCurrent, periodEnd: 2000, cancels: true },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionCurrent, periodEnd: 2000, allowanceBackAt: 2000 },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionRetrying, periodEnd: 2000, retriesUntil: 1500 },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionUnpaid, periodEnd: 900 },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionUnpaid, periodEnd: 900, usable: true },
  { ...billingFacts, payer: PaysByGrant, subscription: SubscriptionUnpaid, grantEnd: 2000, usable: true },
  { ...billingFacts, payer: PaysByGrant, subscription: SubscriptionRetrying, retriesUntil: 1500, usable: true },
  { ...billingFacts, usable: true }, { ...billingFacts, subscription: SubscriptionCanceled, periodEnd: 900, usable: true },
  { ...billingFacts, payer: PaysBySubscription, subscription: SubscriptionCurrent, periodEnd: 2000, allowanceBackAt: 2000, usable: true },
  { ...billingFacts, subscription: SubscriptionCanceled, periodEnd: 900 }, { ...billingFacts, subscription: SubscriptionStarting },
  { ...billingFacts, subscription: SubscriptionNeverStarted }, { ...billingFacts, subscription: SubscriptionCurrent, periodEnd: 2000 }
)
pure def lawAStatusThatContradictsWhoPaysIsUnknown(billing: BillingFacts): bool =
  (billing.payer == NothingPays and billing.subscription == SubscriptionCurrent) implies planFrom(billing).standing == PlanUnknown
pure def lawAPlanThatPaysNeverOffersCheckout(billing: BillingFacts): bool =
  billing.payer != NothingPays implies not(planOffersCheckout(planFrom(billing)))
pure def lawAPlanGivenToHerPaysWhateverHerSubscriptionOwes(billing: BillingFacts): bool =
  billing.payer == PaysByGrant implies
    (planFrom(billing).standing == PlanIncluded and planFrom(billing).until == billing.grantEnd and
      (paymentFailedBesideThePlan(planFrom(billing)) iff paymentNeeded(planFrom(billing))))
pure def lawAStartingSubscriptionOffersNoSecondCheckout(billing: BillingFacts): bool =
  planFrom(billing).standing == PlanStarting implies not(planOffersCheckout(planFrom(billing)))
```

### A past-due or unpaid plan is never shown as active

A payment problem is named on Account in its own words, with a way to pay
where the service offers one. An unpaid plan does not count as a usable
subscription. One that is still being retried does, until its date. Only a
plan that was given to her shows as active beside a payment problem, because
the given plan is the one that pays.

```quint
pure def lawAPaymentProblemIsNeverShownAsActive(billing: BillingFacts): bool =
  (billing.subscription == SubscriptionUnpaid or billing.subscription == SubscriptionRetrying) implies
    (paymentNeeded(planFrom(billing)) and (billing.payer != PaysByGrant implies planWords(planFrom(billing).standing) != "Active"))
pure def lawAnUnpaidPlanPaysForNothing(billing: BillingFacts): bool =
  (billing.subscription == SubscriptionUnpaid and billing.payer != PaysByGrant) implies
    (not(paysNow(planFrom(billing).standing)) and planFrom(billing).allowanceBackAt == 0)
pure def lawAPaymentProblemOffersAWayToPay(billing: BillingFacts): bool =
  (billing.sellsPlans and paymentNeeded(planFrom(billing))) implies planFrom(billing).portal
```

### Paying happens on Stripe's own page, which only her tap opens

A tablet whose account has no plan, or whose plan ended, offers Pay here and
Someone else will pay. Pay here opens Stripe's page in the tablet's own
browser, never in the browser that Grace can read or act in. Someone else
will pay shows the same page as a code to scan with a phone, with the time it
stops working. When there is a subscription already, Fix the payment, or
Manage subscription, opens Grace's website in the tablet's own browser, where
she signs in again and then changes her card or cancels on Stripe's page.

Only her own tap opens any of these pages. Grace has no step that opens one,
and Grace never types a card, fills a field or presses a button there. The
tablet opens only Stripe's checkout address or Grace's own account address.

Closing the page is not a payment, and neither is coming back from it. The
tablet reads the plan again when she returns, and every few seconds for a
while after a payment page or code was shown, and says that no payment has
arrived until the Grace service reports the plan. While the service still
checks a payment, no second payment is offered.

Making the page can take the service longer than a plain read, so the tablet
waits for it. When no answer comes, trying again repeats the same request and
does not start another payment.

```quint
type PaymentStep = PayHere | SomeoneElsePays | ChangeCard
type PaymentOpener = HerTap | GraceStep
pure def offersPaymentStep(account: GraceAccount, paymentStep: PaymentStep): bool = match paymentStep {
  | PayHere => mayStartCheckout(account)
  | SomeoneElsePays => isTabletSignedIn(account) and mayStartCheckout(account)
  | ChangeCard => isTabletSignedIn(account) and subscriptionPlan(account).portal
}
pure def mayOpenPaymentPage(account: GraceAccount, paymentStep: PaymentStep, opener: PaymentOpener): bool =
  opener == HerTap and offersPaymentStep(account, paymentStep)
pure def paymentAwaited(account: GraceAccount): bool =
  val plan = subscriptionPlan(account)
  planOffersCheckout(plan) or paymentNeeded(plan) or plan.standing == PlanStarting
pure def paymentPageAnswered(status: int): bool = status < 500
pure val paymentCheckMs = 15000
pure val paymentChecks = 40
pure val paymentAwaitedWords = "No payment has reached Grace yet. If you just paid, it can take a minute."
pure def lawGraceNeverOpensAPaymentPage(account: GraceAccount, paymentStep: PaymentStep): bool =
  not(mayOpenPaymentPage(account, paymentStep, GraceStep))
pure def lawAnAwaitedPaymentIsNeverShownAsPaid(account: GraceAccount): bool =
  paymentAwaited(account) implies
    (not(Set(PlanActive, PlanEnding).contains(subscriptionPlan(account).standing)) and
      (subscriptionPlan(account).standing == PlanIncluded implies paymentNeeded(subscriptionPlan(account))))
pure def lawAPaymentProblemCanBeFixedFromTheTablet(billing: BillingFacts): bool =
  val plan = planFrom(billing)
  (billing.sellsPlans and paymentNeeded(plan)) implies
    offersPaymentStep(tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: plan })), ChangeCard)
pure val paymentStepValues: Set[PaymentStep] = Set(PayHere, SomeoneElsePays, ChangeCard)
```

### A signed-in account with an inactive subscription can redeem a membership code

When the Grace service reports an inactive subscription, Grace offers code
redemption even if checkout is unavailable. Grace sends the entered code and
the account shown at submission to the authenticated service. The service
refuses a request if the signed-in account has changed. An unpaid
subscription is paid, not covered by a code, so it offers no redemption. After the attempt,
Grace reads the same account's subscription again and shows the reported plan
even if the redemption response was interrupted. A valid code grants access
without opening checkout. The tablet uses its own enrolled account and keeps
the code entry and result in Account settings. A code cannot redeem against
the browser's session when the person started on the tablet.

```quint
pure def mayRedeemMembershipCode(account: GraceAccount): bool =
  Set(PlanNone, PlanStarting, PlanEnded).contains(subscriptionPlan(account).standing)
pure def hasActiveSubscription(account: GraceAccount): bool =
  paysNow(subscriptionPlan(account).standing)
pure def lawMembershipCodesRequireAnInactiveAccount(account: GraceAccount): bool =
  mayRedeemMembershipCode(account) implies (not(hasActiveSubscription(account)) and accountDetails(account) != TabletAccountUnavailable)
```


### Google sign-in stays with the surface that started it

Sign in with Google on the tablet opens the Android Google account picker.
The person can choose the account they want, including one they need to add
to Android. Grace receives the result in the app and checks its own session.
Cancelling the picker or finding it unavailable leaves the person in Grace.
The tablet does not open Grace's public account page to sign in. Sign-in
started on the public web page uses Google's web flow and returns to Grace
on the web. A browser approval already started on an older tablet still
requires the existing explicit confirmation and verified return.

```quint
type GoogleSignInEntry = TabletGoogleEntry | WebGoogleEntry
type GoogleSignInSurface = AndroidGooglePicker | BrowserGoogleFlow
pure def mayStartGoogleSignIn(entry: GoogleSignInEntry, surface: GoogleSignInSurface, account: GraceAccount): bool =
  match entry {
    | TabletGoogleEntry => surface == AndroidGooglePicker and mayBeginDeviceSignIn(account)
    | WebGoogleEntry => surface == BrowserGoogleFlow and (match account {
        | GraceSignedOut(providers) => providers.google
        | _ => false
      })
  }
pure def lawGoogleSignInCannotChangeEntry(account: GraceAccount): bool =
  not(mayStartGoogleSignIn(TabletGoogleEntry, BrowserGoogleFlow, account)) and
  not(mayStartGoogleSignIn(WebGoogleEntry, AndroidGooglePicker, account))
```

### A supported email code can sign in on the tablet

The tablet offers email sign-in when its Grace service supports it. The
person enters their address and code in Grace. The native custodian verifies
the code and acknowledges its own device key before the tablet shows a
signed-in account. Back cancels the current attempt. An incomplete account
verification keeps the account signed out.

```quint
pure def mayUseTabletEmailCode(account: GraceAccount): bool = match account {
  | GraceDeviceSignedOut(providers) => providers.emailCode
  | _ => false
}
pure def lawEmailCodeNeedsASignedOutTablet(account: GraceAccount): bool =
  mayUseTabletEmailCode(account) implies mayBeginDeviceSignIn(account)
```

### An enrolled tablet offers one sign-in to update mail and calendar access

A tablet with an older device credential offers sign-in again in Account
when its Grace service offers the upgrade. Email and Calendar direct the owner
to Account until that sign-in is done. If the service cannot offer the
upgrade, Email and Calendar remain in Grace and offer to check again.
The owner can cancel while Google sign-in is pending.
The tablet retains the same owner and offers no new attempt while it waits
for a device acknowledgment. When the device confirms the updated sign-in,
the prompt goes away and the tablet reads Email and Calendar with the
connection the owner already granted. The native Eliza auth package holds
the lease. A read names the same owner, current lease version and Google
grant throughout. An account or lease change clears results from the old
access. This step does not ask for new Google permissions.

```quint
pure def mayBeginMailLeaseUpgrade(account: GraceAccount): bool = match account {
  | GraceDeviceSignedIn(tablet) => tablet.mailLeaseUpgrade == LeaseUpgradeRequired
  | _ => false
}
pure def mayCancelMailLeaseUpgrade(account: GraceAccount): bool = match account {
  | GraceDeviceSignedIn(tablet) => tablet.mailLeaseUpgrade == LeaseUpgradeSignInPending
  | _ => false
}
pure def showsMailLeaseUpgrade(account: GraceAccount): bool = match account {
  | GraceDeviceSignedIn(tablet) => tablet.mailLeaseUpgrade == LeaseUpgradeRequired or
    tablet.mailLeaseUpgrade == LeaseUpgradeSignInPending or tablet.mailLeaseUpgrade == LeaseUpgradeAcknowledgmentPending
  | _ => false
}
pure def lawAMailLeaseUpgradeKeepsTheTabletSignedIn(account: GraceAccount): bool =
  showsMailLeaseUpgrade(account) implies
    (isTabletSignedIn(account) and not(mayBeginDeviceSignIn(account)))
```

### Google mail and calendar access requires separate consent for the Grace account

When the cloud reports the Google connector is available, Grace offers a
connection on the signed-in web account or on an enrolled tablet that knows
its account's address and whose mail lease names that account. Connecting or
reconnecting asks Google for the Gmail and Calendar permissions Grace uses.
The person chooses what to allow on Google's consent screen. Grace enables
only the features covered by those permissions. An existing link can be
reconnected to ask again or disconnected to end access.

Settings offers the connection on Email & calendar, beside Ask Grace to help,
never on Account. Where Email & calendar belongs to the Grace account, it
offers Set up Grace instead while the account is known to be signed out or
to need clearing; elsewhere that page is the tablet's own
[email accounts](./accounts.md). A connection that cannot be offered is
shown but not reconnected or disconnected, and with none it says that email
and calendar can't connect right now. On a phone-only web account, the
person names the Google address the first time and Grace reuses the
connected address on reconnect. Consent starts only where the connection is
offered and, on the web, once the account or the person has named an
address. The link Grace holds changes only when the tablet's session or the
Grace service reports what Google allows, so cancelling leaves the existing
link as it was.

Two parts are outside this model. Cloud verifies the Google identity against
the Grace account and discloses only the resulting connection. The shell
returns consent to the web account or to the tablet's Email & calendar
settings that started it.

```quint
type GoogleLink = GoogleLinkUnknown | GoogleLinkUnavailable | GoogleLinkReady | GoogleLinkConnected({ email: str, mail: bool, calendar: bool, grant: str, sendMail: bool, trashMail: bool, writeCalendar: bool })
pure val linkValues: Set[GoogleLink] = Set(GoogleLinkUnknown, GoogleLinkUnavailable, GoogleLinkReady, GoogleLinkConnected({ email: "person@example.com", mail: true, calendar: true, grant: "linked", sendMail: false, trashMail: false, writeCalendar: false }), GoogleLinkConnected({ email: "person@example.com", mail: true, calendar: false, grant: "linked", sendMail: true, trashMail: true, writeCalendar: false }), GoogleLinkConnected({ email: "person@example.com", mail: false, calendar: true, grant: "linked", sendMail: false, trashMail: false, writeCalendar: false }))
pure def mayOfferGoogleLink(account: GraceAccount, link: GoogleLink): bool =
  val details = accountDetails(account)
  val identityKnown = match details {
    | TabletAccountKnown(member) => webAccountId(account) != "" or
      (member.email != "" and member.accountId != "" and member.accountId == tabletMailAccountId(account))
    | _ => false
  }
  identityKnown and match link {
    | GoogleLinkReady => true
    | GoogleLinkConnected(_) => true
    | _ => false
  }
pure def lawLinkRequiresGraceSignIn(link: GoogleLink): bool =
  not(mayOfferGoogleLink(signedInTablet, link))
pure def tabletKnowsItsOwner(details: TabletAccountDetails, leaseOwner: str): bool = match details {
  | TabletAccountKnown(member) => member.email != "" and member.accountId != "" and member.accountId == leaseOwner
  | _ => false
}
pure def googleOwnerKnown(account: GraceAccount): bool = match account {
  | GraceSignedIn(person) => person.accountId != ""
  | GraceDeviceSignedIn(tablet) => tabletKnowsItsOwner(tablet.details, leaseAccountId(tablet.mailLeaseUpgrade))
  | _ => false
}
pure def googleOffersConnection(link: GoogleLink): bool = match link {
  | GoogleLinkReady => true
  | GoogleLinkConnected(_) => true
  | _ => false
}
pure def lawGoogleIsOfferedOnlyToItsKnownOwner(googleOwner: GraceAccount, link: GoogleLink): bool =
  mayOfferGoogleLink(googleOwner, link) iff (googleOwnerKnown(googleOwner) and googleOffersConnection(link))
pure val googleOwnerValues: Set[GraceAccount] = accountValues.union(Set(
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "other", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountUnavailable),
  tabletAccount(LeaseUpgradeRequired, TabletAccountKnown({ accountId: "known", email: "person@example.com", plan: planWith(PlanActive, 2000, false, true) })),
  GraceSignedIn({ accountId: "", email: "", plan: planNotRead })))
type GooglePermissions = { mail: bool, calendar: bool, sendMail: bool, trashMail: bool, writeCalendar: bool }
pure val googlePermissions: GooglePermissions = { mail: true, calendar: true, sendMail: true, trashMail: true, writeCalendar: true }
pure def isSetUp(account: GraceAccount): bool = match account {
  | GraceSignedOut(_) => false
  | GraceDeviceSignedOut(_) => false
  | GraceDeviceSignInNeedsCleanup => false
  | _ => true
}
pure def googleAddressNeeded(account: GraceAccount): bool = match account {
  | GraceSignedIn(person) => person.email == ""
  | _ => false
}
type GoogleSettings = GoogleElsewhere | CheckingGoogle | SetUpGraceFirst | ConnectGoogle({ asksAddress: bool }) | GoogleAccount({ email: str, offered: bool }) | GoogleCannotConnect
pure def googleSettings(account: GraceAccount, link: GoogleLink, page: S::SettingsPage): GoogleSettings =
  if (page != S::EmailCalendarSettings) GoogleElsewhere
  else if (account == CheckingAccount) CheckingGoogle
  else if (not(isSetUp(account))) SetUpGraceFirst
  else match link {
    | GoogleLinkConnected(g) => GoogleAccount({ email: g.email, offered: mayOfferGoogleLink(account, link) })
    | _ => if (mayOfferGoogleLink(account, link)) ConnectGoogle({ asksAddress: googleAddressNeeded(account) }) else GoogleCannotConnect
  }
pure def settingsOfferGoogle(shown: GoogleSettings): bool = match shown {
  | ConnectGoogle(_) => true
  | GoogleAccount(a) => a.offered
  | _ => false
}
pure def lawSettingsOfferGoogleOnlyOnEmailAndCalendar(googleOwner: GraceAccount, link: GoogleLink, page: S::SettingsPage): bool =
  settingsOfferGoogle(googleSettings(googleOwner, link, page)) iff
    (page == S::EmailCalendarSettings and mayOfferGoogleLink(googleOwner, link))
pure def lawSetUpGraceIsOfferedOnlyWhileSignedOut(googleOwner: GraceAccount, link: GoogleLink, page: S::SettingsPage): bool =
  googleSettings(googleOwner, link, page) == SetUpGraceFirst iff
    (page == S::EmailCalendarSettings and not(isSetUp(googleOwner)))
pure def googleAddress(link: GoogleLink, typed: str): str = match link {
  | GoogleLinkConnected(g) => g.email
  | _ => typed
}
pure def mayStartGoogleConsent(account: GraceAccount, link: GoogleLink, typed: str): bool =
  mayOfferGoogleLink(account, link) and (not(googleAddressNeeded(account)) or googleAddress(link, typed) != "")
pure def lawGoogleConsentStartsOnlyWhereOfferedWithAnAddress(googleOwner: GraceAccount, link: GoogleLink, typed: str): bool =
  mayStartGoogleConsent(googleOwner, link, typed) implies
    (googleOwnerKnown(googleOwner) and googleOffersConnection(link) and
      (googleAddressNeeded(googleOwner) implies googleAddress(link, typed) != ""))
pure val typedValues: Set[str] = Set("", "person@example.com")
pure def consentCovers(link: GoogleLink, view: ManagedReadView): bool = match link {
  | GoogleLinkConnected(g) => if (view == ManagedEmail) g.mail else g.calendar
  | _ => false
}
pure def sendingCovered(link: GoogleLink): bool = match link {
  | GoogleLinkConnected(g) => g.mail and g.sendMail
  | _ => false
}
pure def lawOnlyWhatConsentCoversIsEnabled(googleOwner: GraceAccount, link: GoogleLink, view: ManagedReadView, accountId: str, grant: str): bool =
  (mayReadManaged(googleOwner, link, view) implies consentCovers(link, view)) and
  (maySendManagedMail(googleOwner, link, accountId, grant) implies sendingCovered(link))
pure def stepTheGoogleLinkChangesOnlyByReport(before: Setup, via: str, after: Setup): bool =
  after.googleLink != before.googleLink implies (via == "reportGraceAccount" or via == "reportGraceService")
```

### When connecting Google on the tablet adds it as a way to sign in, she is told

Connecting Google on the tablet for email and calendar can also let her sign
in to Grace with that Google account. The Grace service does this only for an
account that has no Google sign-in yet and only when Google confirms the same
email address. Its answer says whether it did.

When it did, Email & calendar says in one sentence that she can now also sign
in with Google, even if reading the new connection back then fails. Only the
account that connected is told. The sentence stays until she connects,
reconnects or disconnects Google, or leaves the page. When the service added
nothing, or she cancelled, nothing is said about signing in.

```quint
type GoogleConnectAnswer = NoGoogleConnectAnswer | GoogleNowConnected({ accountId: str, signInMethodAdded: bool })
pure val googleSignInWords = "You can now also sign in to Grace with Google."
pure def googleSignInTold(connected: GoogleConnectAnswer, account: GraceAccount): bool = match connected {
  | GoogleNowConnected(c) => c.signInMethodAdded and c.accountId != "" and c.accountId == tabletMailAccountId(account)
  | NoGoogleConnectAnswer => false
}
pure def lawAnAddedGoogleSignInIsTold(account: GraceAccount): bool =
  tabletMailAccountId(account) != "" implies
    googleSignInTold(GoogleNowConnected({ accountId: tabletMailAccountId(account), signInMethodAdded: true }), account)
pure def lawNothingIsToldWhenGoogleAddedNoSignIn(account: GraceAccount): bool =
  not(googleSignInTold(GoogleNowConnected({ accountId: tabletMailAccountId(account), signInMethodAdded: false }), account)) and
  not(googleSignInTold(NoGoogleConnectAnswer, account))
pure def lawAGoogleSignInIsToldOnlyToTheAccountThatConnected(account: GraceAccount): bool =
  tabletMailAccountId(account) != "known" implies
    not(googleSignInTold(GoogleNowConnected({ accountId: "known", signInMethodAdded: true }), account))
```

### A Google connection Grace could not read back is not called a failure

After Google connects on the tablet, Grace reads the new connection back. When
that reading gets no answer, Email & calendar says that Google connected but
could not be checked yet, and asks her to look again in a few minutes. It does
not say that Google didn't connect, or that email and calendar can't connect.
The sentence goes once a later reading shows the connection.

When Google was not connected, when the service answers that no connection is
there, or when the tablet now belongs to another account, it says that Google
didn't connect.

```quint
pure val googleNotConnectedWords = "Google didn’t connect. Check which account you chose and try again."
pure val googleUncheckedWords = "Google connected, but Grace couldn’t check it yet. Look here again in a few minutes."
pure def googleConnectFailedWords(connected: GoogleConnectAnswer, account: GraceAccount, link: GoogleLink): str = match connected {
  | GoogleNowConnected(c) =>
    if (link == GoogleLinkReady or c.accountId == "" or (tabletMailAccountId(account) != "" and tabletMailAccountId(account) != c.accountId)) googleNotConnectedWords
    else if (mayOfferGoogleLink(account, link)) ""
    else googleUncheckedWords
  | NoGoogleConnectAnswer => googleNotConnectedWords
}
pure def lawAConnectedGoogleIsNotCalledAFailure(googleOwner: GraceAccount, link: GoogleLink): bool =
  (tabletMailAccountId(googleOwner) != "" and link != GoogleLinkReady) implies
    googleConnectFailedWords(GoogleNowConnected({ accountId: tabletMailAccountId(googleOwner), signInMethodAdded: false }), googleOwner, link) ==
      (if (mayOfferGoogleLink(googleOwner, link)) "" else googleUncheckedWords)
pure def lawAGoogleThatNeverConnectedIsCalledAFailure(googleOwner: GraceAccount, link: GoogleLink): bool =
  googleConnectFailedWords(NoGoogleConnectAnswer, googleOwner, link) == googleNotConnectedWords
```


## Story: Know when my Grace account needs me

> As a person using Grace, when my account stops Grace from talking with me, I
> want one plain sentence and one button that say why and fix it, the same
> wherever I look, while everything else on my tablet keeps working.

### One account state shows at a time, and no internet hides the rest

What the Grace account needs comes only from the account and the plan the
service reported: signing in, signing in again after the service refused the
old sign-in, a plan, a plan that ended, a payment that did not go through, a
plan that is not paid, or an allowance that is used up. There is never more
than one. A check that got no answer is not a need, because nothing is known
to be wrong, and neither is a payment the service is still checking. While the
service reports that Grace can answer her, nothing says that she is stopped:
an account with no plan needs nothing then, and a payment problem says that
Grace still works. [The waiting notice](./notices.md), Grace's window and Account
read this one state, and Email and Calendar name a refused sign-in with it.
Without the internet only the no-internet message shows. When the tablet is
back online, a state that was shown and a check that failed are read afresh.
While set-up shows, its own steps ask for the sign-in and the plan. When she
has left set-up for Home, Carry on setting up is there, so signing in and a
plan are not asked for a second time. A finished set-up does not start again
after a restart, so a tablet whose set-up is not running tells every state.
In a web browser, where a visitor may talk with Grace before signing in,
signing in and a plan are asked for on Account only.

```quint
type AccountNeed = NoAccountNeed | SignInNeeded | SignInAgainNeeded | PlanNeeded | PlanLapsed | PaymentFailed | PlanNotPaid | AllowanceUsed
pure def planNeed(plan: GracePlan): AccountNeed =
  if (plan.usable) (if (paymentNeeded(plan)) PaymentFailed else NoAccountNeed)
  else if (paysNow(plan.standing) and plan.allowanceBackAt > 0) AllowanceUsed
  else if (plan.standing == PlanNone) PlanNeeded
  else if (plan.standing == PlanEnded) PlanLapsed
  else if (plan.standing == PlanUnpaid) PlanNotPaid
  else if (paymentNeeded(plan)) PaymentFailed
  else NoAccountNeed
pure def accountNeed(account: GraceAccount): AccountNeed = match account {
  | GraceSignedOut(_) => SignInNeeded
  | GraceDeviceSignedOut(_) => SignInNeeded
  | GraceDeviceSignInNeedsCleanup => SignInNeeded
  | _ => if (tabletSignInRejected(account)) SignInAgainNeeded else planNeed(subscriptionPlan(account))
}
pure def isWebAccount(account: GraceAccount): bool = match account {
  | GraceSignedOut(_) => true
  | GraceSignedIn(_) => true
  | _ => false
}
pure def accountNeedTold(s: Setup): AccountNeed =
  val need = accountNeed(s.graceAccount)
  val asksToBegin = need == SignInNeeded or need == PlanNeeded
  if (showsSetUp(s) or (asksToBegin and (s.phase == Away or isWebAccount(s.graceAccount)))) NoAccountNeed else need
pure def needToldIn(phase: SetupPhase, account: GraceAccount): AccountNeed =
  accountNeedTold({ ...initial, phase: phase, graceAccount: account })
pure def lawATabletWhoseSetUpIsNotRunningTellsEveryState(account: GraceAccount): bool =
  not(isWebAccount(account)) implies
    (needToldIn(Unstarted, account) == accountNeed(account) and needToldIn(Ended, account) == accountNeed(account))
pure def lawAnUnfinishedSetUpAsksForTheSignInAndThePlanItself(account: GraceAccount): bool =
  needToldIn(Answering, account) == NoAccountNeed and
    needToldIn(Away, account) != SignInNeeded and needToldIn(Away, account) != PlanNeeded
pure def lawAWorkingAccountIsNeverToldThatGraceIsStopped(billing: BillingFacts): bool =
  billing.usable implies not(accountNeedStopsGrace(planNeed(planFrom(billing))))
pure def readsAccountOnceOnline(account: GraceAccount): bool =
  mayCheckAccountAgain(account) or accountNeed(account) != NoAccountNeed
pure def accountNeedShown(s: Setup, online: bool): AccountNeed = if (online) accountNeedTold(s) else NoAccountNeed
pure def lawNoInternetHidesTheAccountState(s: Setup): bool = accountNeedShown(s, false) == NoAccountNeed
pure def lawAFailedCheckIsNotAnAccountNeed(account: GraceAccount): bool =
  mayCheckAccountAgain(account) implies accountNeed(account) == NoAccountNeed
pure def lawARefusedSignInAsksForANewOne(account: GraceAccount): bool =
  tabletSignInRejected(account) iff accountNeed(account) == SignInAgainNeeded
```

### A tablet that stays on keeps reading its account

A tablet can stay on for weeks, so what it shows about the account must not
wait for a restart. While it is online and its screen is showing, it reads the
account again when she opens Account, when she opens Grace's window while a
state is shown, soon after a date the plan showed has passed, and every three
hours. A plan without a date, and one that has already ended, wait for the
three hours. So a payment that fails, a plan that someone else paid for or
fixed on the website, and an allowance that has returned are each told without
her doing anything.

These reads are quiet. When one gets no answer about the same account, the
last report stays as it is, and the tablet tries again five minutes later. A
refused sign-in is an answer, and shows at once. When the tablet cannot tell
that the account is the same one, it says that it could not check.

```quint
pure val accountReadMs = 10800000
pure val accountRetryMs = 300000
pure val accountCheckMs = 60000
pure def planDatePassed(plan: GracePlan, now: int): bool =
  (plan.allowanceBackAt > 0 and plan.allowanceBackAt <= now) or
    (plan.standing != PlanEnded and plan.until > 0 and plan.until <= now)
pure def accountReadDue(account: GraceAccount, answered: bool, sinceRead: int, now: int): bool =
  sinceRead < 0 or
    sinceRead >= (if (not(answered) or planDatePassed(subscriptionPlan(account), now)) accountRetryMs else accountReadMs)
pure def keepsReportedAccount(reported: GraceAccount, account: GraceAccount): bool =
  mayCheckAccountAgain(account) and isTabletSignedIn(reported) and not(mayCheckAccountAgain(reported)) and
    householdCaller(reported) != "" and householdCaller(account) == householdCaller(reported)
pure val reportedValues: Set[GraceAccount] = reportValues
pure def lawAQuietReadKeepsOnlyTheSameAccount(reported: GraceAccount, account: GraceAccount): bool =
  keepsReportedAccount(reported, account) implies
    (not(tabletSignInRejected(account)) and account != AccountUnavailable and householdCaller(account) == householdCaller(reported))
pure def lawAPassedDateIsReadAgainSoon(billing: BillingFacts): bool =
  val plan = planFrom(billing)
  val held = tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: plan }))
  ((plan.standing != PlanEnded and plan.until > 0) implies accountReadDue(held, true, accountRetryMs, plan.until)) and
    (plan.allowanceBackAt > 0 implies accountReadDue(held, true, accountRetryMs, plan.allowanceBackAt)) and
    accountReadDue(held, true, accountReadMs, billing.now)
```

### Each state has one sentence and one action

Home, Grace's window and Account show the same sentence. The button on Home
and in Grace's window opens Settings › Account, where she can do what the
sentence asks. The sentence never says that she is offline, never promises a
date and never says that a payment was made. In Grace's window it is the
tablet's own message below the chat, as the no-internet message is, so it is
not in the transcript and Grace never reads it as her own. It shows there
only when it stops Grace from talking, so a payment that failed while Grace
still works is told on Home and in Account.

When a reply or her voice is refused for the account or its plan, Grace says
only that she could not answer, and the tablet reads the account again so that
the message below names the reason.

```quint
pure def accountNeedWords(need: AccountNeed): str = match need {
  | NoAccountNeed => ""
  | SignInNeeded => "Sign in to Grace so she can talk with you."
  | SignInAgainNeeded => "Your Grace sign-in is no longer accepted. Sign in again to talk with Grace."
  | PlanNeeded => "Grace needs a plan before she can talk with you."
  | PlanLapsed => "Your Grace plan has ended, so she can’t talk with you."
  | PaymentFailed => "A payment for Grace didn’t go through. She still works for now."
  | PlanNotPaid => "Your Grace plan isn’t paid, so she can’t talk with you."
  | AllowanceUsed => "Grace has used up her talking and answers for now."
}
pure def accountNeedStopsGrace(need: AccountNeed): bool = need != NoAccountNeed and need != PaymentFailed
pure def accountNeedAction(need: AccountNeed): str = match need {
  | NoAccountNeed => ""
  | SignInNeeded => "Sign in"
  | SignInAgainNeeded => "Sign in again"
  | PlanNeeded => "See my plan"
  | PlanLapsed => "See my plan"
  | PaymentFailed => "Fix the payment"
  | PlanNotPaid => "Fix the payment"
  | AllowanceUsed => "See my plan"
}
pure val needValues: Set[AccountNeed] = Set(NoAccountNeed, SignInNeeded, SignInAgainNeeded, PlanNeeded, PlanLapsed, PaymentFailed, PlanNotPaid, AllowanceUsed)
pure val otherNeedValues: Set[AccountNeed] = needValues
pure def lawEachAccountStateHasItsOwnSentenceAndAnAction(need: AccountNeed, otherNeed: AccountNeed): bool =
  ((need == NoAccountNeed) iff (accountNeedWords(need) == "")) and ((need == NoAccountNeed) iff (accountNeedAction(need) == "")) and
    (need != otherNeed implies accountNeedWords(need) != accountNeedWords(otherNeed))
```

### An account problem never blocks what works on the tablet

Photos, documents, saved work, passwords and reminders open and work in every
account state, because none of them asks the Grace account first. The state is
only told. After she signs in again, or her plan is paid, the tablet reads the
account again and Grace talks without a restart.

```quint
pure val opensWithoutTheAccount: Set[S::Surface] = Set(S::Photos, S::Documents, S::Passwords, S::Reminders)
pure def lawWhatIsOnTheTabletOpensInEveryAccountState(device: S::Shell): bool =
  device.readiness == S::Ready implies opensWithoutTheAccount.forall(place => S::canOpenSurface(device, place))
pure def lawAnAccountReportChangesOnlyTheAccount(s: Setup, account: GraceAccount, link: GoogleLink): bool =
  val after = reportGraceAccount(s, account, link)
  after.phase == s.phase and after.progress == s.progress and after.facts == s.facts and
    after.wentAway == s.wentAway and after.endToken == s.endToken
pure def lawAUsablePlanReadAgainLetsGraceTalk(s: Setup, billing: BillingFacts): bool =
  val held = tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", plan: planFrom(billing) }))
  billing.usable implies not(accountNeedStopsGrace(accountNeedTold(reportGraceAccount(s, held, GoogleLinkUnknown))))
```

## Story: Reach my household through my own account

> As a person using Grace, my tablet reaches my household's care circle and
> services only as the Grace account signed in on it, and confirms pending
> Companion joins only for the family member shown.

### Household requests belong to the account signed in when they were asked

Care, calling, services and files reach the household service through one
transport. On Android each request goes through the native account
custodian to the household origin the build was configured with, using the
credential the custodian holds at that moment. The hosted web page sends its
request with its own browser session, and neither the page nor the build ever
holds a bundled household credential. Each request names the account shown
when it was asked, and its reply applies only while that account is still the
one shown. After sign-out, an account switch, an expired credential or a
restart, a reply to the earlier account is dropped and the household that
account reached is forgotten. When the household service refuses the account
shown, or nobody is signed in on a configured build, no further household
request beyond the health check leaves the tablet for that session. An account
the tablet is still checking, or could not read, is not a sign-out: the tablet
does not know whose household it is, so nothing that depends on a household is
settled from it. The lists kept on the tablet for each account, [her
bills](./bills.md) and the [things for later](./intents.md), follow the same
account. While it is not read, the list that is open stays open, and none opens
if none was. Only a tablet nobody is signed in on opens the list kept without an
account.

```quint
type HouseholdReachStatus = HouseholdLocal | HouseholdUnchecked | HouseholdConnected | HouseholdDenied
type HouseholdReach = { caller: str, status: HouseholdReachStatus }
pure val householdHealthRoute: str = "/api/product/enclave/health"
pure def householdCaller(account: GraceAccount): str =
  val details = accountDetails(account)
  match details {
    | TabletAccountKnown(info) => info.accountId
    | _ => tabletMailAccountId(account)
  }
pure def householdAccountUnread(account: GraceAccount): bool =
  isSetUp(account) and householdCaller(account) == ""
pure def lawAnAccountNotReadIsNotASignOut(account: GraceAccount): bool =
  ((account == CheckingAccount or account == AccountUnavailable) implies householdAccountUnread(account)) and
  (householdAccountUnread(account) implies isSetUp(account)) and
  ((householdCaller(account) == "" and not(householdAccountUnread(account))) implies not(isSetUp(account)))
pure val nobodysList: str = "person"
pure def listOwner(account: GraceAccount, openFor: str): str =
  if (householdAccountUnread(account)) openFor
  else if (householdCaller(account) == "") nobodysList
  else householdCaller(account)
pure def lawAnAccountNotReadKeepsTheOpenList(account: GraceAccount, openFor: str): bool =
  householdAccountUnread(account) implies listOwner(account, openFor) == openFor
pure def lawOnlyASignedOutTabletOpensTheListWithoutAnAccount(account: GraceAccount, openFor: str): bool =
  (listOwner(account, openFor) == nobodysList and openFor != nobodysList and householdCaller(account) != nobodysList) implies
    not(isSetUp(account))
pure def householdReplyApplies(issuedFor: str, activeCaller: str): bool =
  issuedFor != "" and issuedFor == activeCaller
pure def householdReachFor(caller: str, configured: bool): HouseholdReach = {
  caller: caller,
  status: if (not(configured)) HouseholdLocal else if (caller == "") HouseholdDenied else HouseholdUnchecked,
}
pure def householdAnswered(reach: HouseholdReach, caller: str): HouseholdReach =
  if (reach.caller == caller and caller != "" and reach.status != HouseholdLocal)
    { caller: caller, status: HouseholdConnected }
  else reach
pure def householdRefused(reach: HouseholdReach, caller: str): HouseholdReach =
  if (reach.caller == caller and reach.status != HouseholdLocal)
    { caller: caller, status: HouseholdDenied }
  else reach
pure def householdRequestAllowed(reach: HouseholdReach, caller: str, path: str): bool =
  val status = reach.status
  caller != "" and reach.caller == caller and match status {
    | HouseholdLocal => false
    | HouseholdUnchecked => true
    | HouseholdConnected => true
    | HouseholdDenied => path == householdHealthRoute
  }
pure def lawAReplyAppliesOnlyToTheAccountThatAskedForIt(issuedFor: str, activeCaller: str): bool =
  householdReplyApplies(issuedFor, activeCaller) implies (activeCaller == issuedFor and activeCaller != "")
pure def lawASignedOutTabletAppliesNoHouseholdReply(issuedFor: str, account: GraceAccount): bool =
  (accountDetails(account) == TabletAccountUnavailable and tabletMailAccountId(account) == "") implies
    not(householdReplyApplies(issuedFor, householdCaller(account)))
pure def lawEveryAccountStartsWithoutAConnectedAnswer(caller: str, configured: bool): bool =
  val reach = householdReachFor(caller, configured)
  reach.caller == caller and reach.status != HouseholdConnected
pure def lawAnAnswerForAnotherAccountChangesNothing(reach: HouseholdReach, caller: str): bool =
  reach.caller != caller implies
    (householdAnswered(reach, caller) == reach and householdRefused(reach, caller) == reach)
pure def lawOnlyTheHealthCheckLeavesARefusedTablet(reach: HouseholdReach, caller: str, path: str): bool =
  (reach.status == HouseholdDenied and householdRequestAllowed(reach, caller, path)) implies path == householdHealthRoute
pure val issuedForValues: Set[str] = Set("", "known", "other")
pure val openForValues: Set[str] = Set("", "known", nobodysList)
pure val activeCallerValues: Set[str] = Set("", "known", "other")
pure val callerValues: Set[str] = Set("", "known", "other")
pure val configuredValues: Set[bool] = Set(false, true)
pure val reachValues: Set[HouseholdReach] = Set(
  householdReachFor("known", false),
  householdReachFor("known", true),
  householdReachFor("", true),
  { caller: "known", status: HouseholdDenied },
  { caller: "known", status: HouseholdConnected },
  { caller: "other", status: HouseholdConnected }
)
pure val pathValues: Set[str] = Set("/api/product/enclave/health", "/api/product/enclave/circle", "/api/product/enclave/documents")
```

### Confirming a family member's Companion join answers only the pending member

When a household member accepts an invitation on their phone, the tablet asks
the person whether that member may join with Yes or Not now, and records the
answer on the household pairing channel (`seniorAnswerJoin`) for that member
only. Yes makes the waiting member an active one; until then, and after Not
now, that phone reads nothing of hers. The tablet never prompts for the senior
herself, for someone who is not waiting for her yes, or again for an answer
already recorded at the current pairing revision.

The household has one pairing revision, and each answer raises it. Answering
one member leaves every other answer standing: an answer that was current just
before moves to the new revision with it, so two members who join at once are
each asked about once. An answer from before something else raised the revision,
such as a phone asking again, does not move.

```quint
type PendingCompanionJoin = { memberId: str, name: str, revision: int }
pure val noPendingCompanionJoin: PendingCompanionJoin = { memberId: "", name: "", revision: 0 }
pure def hasPendingCompanionJoin(joinRequest: PendingCompanionJoin): bool =
  joinRequest.memberId != "" and joinRequest.name != ""
pure def shouldPromptCompanionJoin(
  memberId: str,
  memberName: str,
  memberWaiting: bool,
  answeredMemberId: str,
  answeredRevision: int,
  pairingRevision: int,
): bool =
  memberId != "" and memberId != "senior" and memberName != "" and memberWaiting and
  not(answeredMemberId == memberId and answeredRevision >= pairingRevision)
type CompanionJoinAnswer = { memberId: str, revision: int }
pure def keptJoinAnswer(joinAnswer: CompanionJoinAnswer, pairingRevision: int): CompanionJoinAnswer =
  { ...joinAnswer, revision: if (joinAnswer.revision == pairingRevision - 1) pairingRevision else joinAnswer.revision }
pure def joinAnswersAfter(joinAnswers: List[CompanionJoinAnswer], memberId: str, pairingRevision: int): List[CompanionJoinAnswer] =
  if (joinAnswers.some(a => a.memberId == memberId and a.revision >= pairingRevision)) joinAnswers
  else joinAnswers.select(a => a.memberId != memberId).listMap(a => keptJoinAnswer(a, pairingRevision))
    .append({ memberId: memberId, revision: pairingRevision })
pure def mayAnswerCompanionJoin(joinRequest: PendingCompanionJoin, memberId: str): bool =
  hasPendingCompanionJoin(joinRequest) and joinRequest.memberId == memberId
pure def lawSeniorOrAlreadyPairedMemberNeverPrompts(
  memberId: str,
  memberName: str,
  memberWaiting: bool,
  answeredMemberId: str,
  answeredRevision: int,
  pairingRevision: int,
): bool =
  (memberId == "senior" or not(memberWaiting)) implies
    not(shouldPromptCompanionJoin(memberId, memberName, memberWaiting, answeredMemberId, answeredRevision, pairingRevision))
pure def lawAnsweringOneMemberKeepsEveryOtherAnswer(joinAnswer: CompanionJoinAnswer, memberName: str, pairingRevision: int): bool =
  val kept = keptJoinAnswer(joinAnswer, pairingRevision)
  joinAnswer.revision >= pairingRevision - 1 implies
    not(shouldPromptCompanionJoin(joinAnswer.memberId, memberName, true, kept.memberId, kept.revision, pairingRevision))
pure def lawOnlyTheShownPendingMemberCanBeAnswered(joinRequest: PendingCompanionJoin, memberId: str): bool =
  mayAnswerCompanionJoin(joinRequest, memberId) implies (joinRequest.memberId == memberId and joinRequest.memberId != "")
pure val memberIdValues: Set[str] = Set("", "senior", "susan", "david")
pure val memberNameValues: Set[str] = Set("", "Susan", "David")
pure val memberWaitingValues: Set[bool] = Set(false, true)
pure val answeredMemberIdValues: Set[str] = Set("", "susan", "david")
pure val answeredRevisionValues: Set[int] = Set(0, 1, 2)
pure val pairingRevisionValues: Set[int] = Set(0, 1, 2)
pure val joinAnswerValues: Set[CompanionJoinAnswer] = Set(
  { memberId: "susan", revision: 0 },
  { memberId: "susan", revision: 1 },
  { memberId: "david", revision: 2 }
)
pure val joinRequestValues: Set[PendingCompanionJoin] = Set(
  noPendingCompanionJoin,
  { memberId: "susan", name: "Susan", revision: 1 },
  { memberId: "david", name: "David", revision: 2 }
)
```


## Story: Read the Google mail and calendar I connected

> As a person using Grace, I can search my connected Gmail folders and browse
> my primary Google calendar by week, month or day. I can start on my tablet,
> sign in, and choose the message or appointment I want on my tablet or
> on Grace's web page.

### Managed reads show only the matching signed-in account and the capability it granted

The connected Gmail view opens in Inbox. The person can choose Sent, Drafts
or Trash and search within that folder. Inbox unread and Drafts counts come
from the connected account's provider. The calendar opens on the current
week. Changing the week, month or selected day shows appointments from the
chosen dates. Both views start with read access. A message opens into a
plain-text preview for the chosen reference, never executable HTML.
When the person opens a web address in that preview, Grace checks the selected
message’s current Gmail revision, displayed body, account and grant. On the
tablet it also checks the same acknowledged lease used to read the preview.
A Gmail Spam label holds the destination for a separate confirmation. A checked read
without that label releases the address on tap. An incomplete read grants no
link action. The Browser opens the released address in one new tab.
A preview carries no authority to inspect attachments, reply or forward.
The application checks the account bound to each provider result. The
tablet sends only the current authorized reads through its native Eliza
lease, and returns no response after that owner or lease changes. On the
tablet, Account settings opens over the selected view for sign-in or consent.
The web view remembers where sign-in started and checks any expected owner
before opening Google results.
If the cloud reports the Google connector is unavailable, the selected
view shows that status after sign-in and offers no connection action.
On Home the signed-in web account can see the first two recently loaded Inbox
messages and the next three appointments for its current grant. The cards
open their named surfaces. If the account or grant changes, old summaries
disappear.

```quint
type ManagedReadView = ManagedEmail | ManagedCalendar
pure def mayReadManaged(account: GraceAccount, link: GoogleLink, view: ManagedReadView): bool =
  managedReadAccountId(account) != "" and match link {
    | GoogleLinkConnected(g) => (tabletMailAccountId(account) == "" or g.grant != "") and
      (if (view == ManagedEmail) g.mail else g.calendar)
    | _ => false
  }
pure def mailLeaseMatches(mailLease: MailLeaseUpgradePhase, accountId: str, leaseVersion: str): bool = match mailLease {
  | LeaseMailReady(owner) => owner.accountId == accountId and owner.leaseVersion == leaseVersion and leaseVersion != ""
  | _ => false
}
pure def managedMailLinkCurrent(account: GraceAccount, link: GoogleLink, accountId: str, grant: str, leaseVersion: str): bool =
  accountId != "" and grant != "" and mayReadManaged(account, link, ManagedEmail) and
  (match link {
    | GoogleLinkConnected(g) => g.grant == grant
    | _ => false
  }) and (match account {
    | GraceSignedIn(person) => person.accountId == accountId and leaseVersion == ""
    | GraceDeviceSignedIn(tablet) => mailLeaseMatches(tablet.mailLeaseUpgrade, accountId, leaseVersion)
    | _ => false
  })
pure def managedReadMatches(accountId: str, receiptAccountId: str, wanted: str, received: str): bool =
  accountId != "" and accountId == receiptAccountId and wanted == received
pure def lawADeviceSessionAloneDoesNotReadGoogle(link: GoogleLink, view: ManagedReadView): bool =
  not(mayReadManaged(signedInTablet, link, view))
pure def lawAManagedReadDoesNotCrossAccounts(accountId: str, receiptAccountId: str, ref: str): bool =
  accountId != receiptAccountId implies not(managedReadMatches(accountId, receiptAccountId, ref, ref))
```

### The tablet keeps one copy of the coming Google appointments, only for the account, sign-in and permission that read it

So Home still shows what is coming when the internet is out, the tablet keeps
the last whole answer to its Home calendar read: each appointment's title,
place, times and Google reference, and when it was read. It never keeps the notes of an
appointment, any email, or anything read for another day. The copy stays in
the tablet's own private records. It is never sent anywhere and never kept by
a web browser.

The copy belongs to the Grace account, the tablet's sign-in and the Google
permission it was read with. It shows while all three still hold. While the
tablet cannot reach Google's status, the permission it last knew stands. The
copy is erased, wherever Grace is, as soon as the tablet learns that the
account signed out, another account or a new sign-in took its place, Google
was disconnected, or the calendar permission ended or changed. If the tablet
cannot erase it at once it tries again and shows it to nobody in the meantime.
When a read for Home is refused, Grace asks for Google's status at once, so a
Google account disconnected on the website is learned at the next read.
While the permission cannot be checked, an appointment on Home shows but does
not open.

```quint
pure def showsGoogleCopy(account: GraceAccount, link: GoogleLink, copyAccount: str, copyLease: str, copyGrant: str): bool =
  copyAccount != "" and copyGrant != "" and
  (match account {
    | GraceDeviceSignedIn(tablet) => mailLeaseMatches(tablet.mailLeaseUpgrade, copyAccount, copyLease)
    | _ => false
  }) and (match link {
    | GoogleLinkConnected(g) => g.calendar and g.grant == copyGrant
    | GoogleLinkReady => false
    | _ => true
  })
pure def erasesGoogleCopy(account: GraceAccount, link: GoogleLink, copyAccount: str, copyLease: str, copyGrant: str): bool =
  not(showsGoogleCopy(account, link, copyAccount, copyLease, copyGrant)) and
  (match account {
    | CheckingAccount => false
    | AccountUnavailable => false
    | _ => true
  })
pure val copyAccountValues: Set[str] = Set("", "known", "other")
pure val copyLeaseValues: Set[str] = Set("", "first", "second")
pure val copyGrantValues: Set[str] = Set("", "linked", "relinked")
pure def lawAGoogleCopyNeverCrossesOwners(account: GraceAccount, link: GoogleLink, copyAccount: str, copyLease: str, copyGrant: str): bool =
  showsGoogleCopy(account, link, copyAccount, copyLease, copyGrant) implies
    (tabletMailAccountId(account) == copyAccount and copyAccount != "" and webAccountId(account) == "")
pure def lawAnEndedPermissionHidesTheCopy(account: GraceAccount, link: GoogleLink, copyAccount: str, copyLease: str, copyGrant: str): bool =
  (link == GoogleLinkReady implies not(showsGoogleCopy(account, link, copyAccount, copyLease, copyGrant))) and
  (match link {
    | GoogleLinkConnected(g) => showsGoogleCopy(account, link, copyAccount, copyLease, copyGrant) implies (g.calendar and g.grant == copyGrant)
    | _ => true
  })
pure def lawAnErasedCopyIsNeverShown(account: GraceAccount, link: GoogleLink, copyAccount: str, copyLease: str, copyGrant: str): bool =
  erasesGoogleCopy(account, link, copyAccount, copyLease, copyGrant) implies not(showsGoogleCopy(account, link, copyAccount, copyLease, copyGrant))
```

### A managed draft can be sent only through the current owner grant

The person reviews the exact address, subject and draft text before sending.
A reply attaches to the selected message's thread. Its address and subject
come from the selected message and stay fixed through review.
Send requires a separate opt-in. Grace submits the confirmed draft only for the
current account and grant. A stale or uncertain attempt cannot be submitted again
as a new draft automatically.
A refusal that proves nothing was sent returns the same words for editing, says
the email wasn't sent, and the next send is a new operation. Any other failure
leaves the result unknown. Grace never sends that email again by itself, and she
can check its status. Once she has checked Sent herself, she can clear that
draft and write another email.

```quint
pure def maySendManagedMail(account: GraceAccount, link: GoogleLink, accountId: str, grant: str): bool =
  match account {
    | GraceSignedIn(person) => match link {
      | GoogleLinkConnected(g) => accountId != "" and person.accountId == accountId and g.grant == grant and grant != "" and g.mail and g.sendMail
      | _ => false
    }
    | _ => false
  }
pure def lawADeviceSessionAloneDoesNotSendGoogle(link: GoogleLink, accountId: str, grant: str): bool =
  not(maySendManagedMail(signedInTablet, link, accountId, grant))
pure def provesNothingSent(answerCode: int, refusal: str): bool =
  answerCode == 400 or answerCode == 401 or answerCode == 403 or answerCode == 404 or answerCode == 413 or answerCode == 429 or
  (answerCode == 409 and (refusal == "google_item_changed" or refusal == "google_reconnect_required" or
    refusal == "google_connection_unavailable"))
pure def lawAnUnconfirmedSendIsNotCalledUnsent(answerCode: int, refusal: str): bool =
  (answerCode >= 500 or (answerCode == 409 and refusal == "google_action_outcome_unknown")) implies
    not(provesNothingSent(answerCode, refusal))
pure val answerCodeValues: Set[int] = Set(200, 400, 401, 403, 404, 409, 413, 429, 502, 503)
pure val refusalValues: Set[str] = Set("", "google_item_changed", "google_reconnect_required", "google_connection_unavailable", "google_action_outcome_unknown")
```

### Trash and Calendar changes use the exact selected version

The owner may separately enable Trash and Undo, and appointment changes. Gmail
offers Move to Trash when the opened message still carries the Inbox label. Undo
is available only once the provider confirms moving the selected message to
Trash. Appointments are read back to the person before confirmation. For a
new weekly or monthly appointment, the review includes its frequency and
time zone. A monthly series skips months without the selected day. Edits and
removals apply to the selected version of an appointment in the primary
calendar. For a repeating appointment, the person chooses a single occurrence
or reviews and confirms the entire series separately. Grace checks provider
evidence before showing success.

A managed change requires the signed-in web account, its current grant and
the permission for that operation. Trash requires both mail and Trash
access. An appointment change requires both calendar access and permission
to change appointments. The selection check accepts only the exact,
nonempty ID and version the person reviewed, and the managed Google shell
applies it twice, when it stages the proposal and again before sending.
A message is offered for Trash only with its version, and that version is
empty unless the opened message is outside the Trash folder, carries the
Inbox label and does not carry the Trash label, so no other message can be
selected for Trash.

A whole-series change opens review only while the occurrence that asked
for the series is still selected and its series is the one under review.
A new appointment carries no selected ID or version, so it cannot change an
existing item, and its receipt must name the item this operation made.
Before showing success, Grace checks that the provider receipt names the
same account, item and operation. Undo is built only from a Trash receipt
that passed that check, and it names that receipt's operation as the one it
reverses: the managed Google shell keeps the receipt with the mailbox it shows,
through a change of folder or another page, until that Undo is confirmed, and
sends an Undo only for the message, the version and the operation that receipt
names, so without a confirmed move to Trash there is nothing to undo. The Undo
button is drawn from that kept receipt, and only while it is the receipt of the
Trash the page just reported, so the page never offers an Undo the shell would
refuse, nor one for another message.

An appointment change is read back before it is sent: the review the person
sees is the change itself, held by the managed Google shell, and Grace sends
only the change that is under review, with the same item, version, series,
frequency, time zone and details. A repeating appointment can be under
review only as a new appointment that names its time zone, so the review
shows both its frequency and its time zone. A change to the entire series
names the occurrence that asked for it, so a review of one occurrence never
sends a change to its series, and a series change needs a review of its own.
The review of a new monthly series warns that months are skipped exactly
when its day is past the 28th, since every month has its first 28 days and
some lack the 29th, 30th or 31st.

Grace names no calendar in a change and checks no calendar in its receipt:
the hosted service reads and changes only the primary calendar, and it, not
a rule here, computes the series and checks that Google saved the frequency
and time zone. No rule in this spec checks that the calendar is the primary
one. The local mailbox and calendar have their own rules for the same steps:
"Only an authorized current selection can begin a provider mutation" in
[Email item](./emailItem.md), and in [Calendar](./calendar.md) and
[Calendar view](./calendarView.md) "Recurrence creates another occurrence
rather than changing an existing identity", "Saving a repeating event
updates its whole series through the same form", "The deletion question
binds its selected occurrence and explicit scope", "Grace's deletion takes
effect only for the occurrence and scope the person agreed to" and "A
provider's create receipt names the saved occurrence".

```quint
type ManagedChange = ManagedTrash | ManagedAppointmentChange
pure def mayChangeManaged(account: GraceAccount, link: GoogleLink, accountId: str, grant: str, request: ManagedChange): bool =
  match account {
    | GraceSignedIn(person) => match link {
      | GoogleLinkConnected(g) => accountId != "" and person.accountId == accountId and g.grant == grant and grant != "" and
        (if (request == ManagedTrash) g.mail and g.trashMail else g.calendar and g.writeCalendar)
      | _ => false
    }
    | _ => false
  }
pure def isSelectedVersion(selectedId: str, selectedVersion: str, id: str, version: str): bool =
  id != "" and version != "" and id == selectedId and version == selectedVersion
pure def lawOnlyTheSelectedVersionIsChanged(selectedId: str, selectedVersion: str, id: str, version: str): bool =
  (isSelectedVersion(selectedId, selectedVersion, selectedId, selectedVersion) == (selectedId != "" and selectedVersion != "")) and
  ((id != selectedId or version != selectedVersion) implies not(isSelectedVersion(selectedId, selectedVersion, id, version)))
pure def trashableVersion(inTrashFolder: bool, inboxLabel: bool, trashLabel: bool, version: str): str =
  if (not(inTrashFolder) and inboxLabel and not(trashLabel)) version else ""
pure def lawOnlyAnInboxMessageOutsideTrashCanBeSelectedForTrash(inTrashFolder: bool, inboxLabel: bool, trashLabel: bool, id: str, version: str): bool =
  isSelectedVersion(id, trashableVersion(inTrashFolder, inboxLabel, trashLabel, version), id, version) implies
    (not(inTrashFolder) and inboxLabel and not(trashLabel) and version != "")
pure def isTheSelectedSeries(selectedId: str, selectedSeriesId: str, seriesFor: str, seriesId: str): bool =
  seriesFor != "" and selectedId == seriesFor and selectedSeriesId != "" and selectedSeriesId == seriesId
pure def lawASeriesChangeNeedsItsOccurrenceStillSelected(selectedId: str, selectedSeriesId: str, seriesFor: str, seriesId: str): bool =
  (seriesFor == "" or seriesFor != selectedId or seriesId == "" or seriesId != selectedSeriesId) implies
    not(isTheSelectedSeries(selectedId, selectedSeriesId, seriesFor, seriesId))
type AppointmentReview = { id: str, version: str, seriesFor: str, frequency: str, timeZone: str, details: str }
pure def isAReviewableAppointment(review: AppointmentReview): bool =
  review.details != "" and (review.frequency == "" or (review.id == "" and review.timeZone != ""))
pure def isTheReviewedAppointment(reviewed: AppointmentReview, sent: AppointmentReview): bool =
  reviewed.id == sent.id and reviewed.version == sent.version and reviewed.seriesFor == sent.seriesFor and
  reviewed.frequency == sent.frequency and reviewed.timeZone == sent.timeZone and
  reviewed.details == sent.details and isAReviewableAppointment(reviewed)
pure val appointmentReviewSample: AppointmentReview = { id: "", version: "", seriesFor: "", frequency: "Weekly", timeZone: "Europe/Paris", details: "Lunch" }
pure val reviewedValues: Set[AppointmentReview] = Set(appointmentReviewSample)
  .union(Set({ ...appointmentReviewSample, timeZone: "" }))
  .union(Set({ ...appointmentReviewSample, frequency: "Monthly" }))
  .union(Set({ ...appointmentReviewSample, details: "Dentist" }))
  .union(Set({ ...appointmentReviewSample, id: "visit", version: "v1", frequency: "", timeZone: "" }))
  .union(Set({ ...appointmentReviewSample, id: "visit", version: "v1" }))
  .union(Set({ ...appointmentReviewSample, id: "series", version: "v1", seriesFor: "visit", frequency: "", timeZone: "" }))
pure val sentValues: Set[AppointmentReview] = reviewedValues
pure val reviewValues: Set[AppointmentReview] = reviewedValues
pure def lawARepeatingAppointmentIsSentWithTheFrequencyAndTimeZoneItsReviewShowed(reviewed: AppointmentReview, sent: AppointmentReview): bool =
  (isTheReviewedAppointment(reviewed, sent) and sent.frequency != "") implies
    (sent.frequency == reviewed.frequency and sent.timeZone == reviewed.timeZone and sent.timeZone != "" and sent.id == "")
pure def lawASeriesChangeNeedsAReviewOfTheSeries(reviewed: AppointmentReview, sent: AppointmentReview): bool =
  (reviewed.seriesFor != sent.seriesFor or reviewed.id != sent.id or reviewed.version != sent.version or reviewed.details != sent.details) implies
    not(isTheReviewedAppointment(reviewed, sent))
pure val shortestMonthDays = 28
pure def skipsMonthsWithoutItsDay(frequency: str, dayOfMonth: int): bool =
  frequency == "Monthly" and dayOfMonth > shortestMonthDays
pure val frequencyValues: Set[str] = Set("", "Weekly", "Monthly")
pure val dayOfMonthValues: Set[int] = Set(1, 28, 29, 30, 31)
pure def lawAMonthlySeriesWarnsOnlyWhenSomeMonthLacksItsDay(frequency: str, dayOfMonth: int): bool =
  (dayOfMonth >= 1 and dayOfMonth <= 31) implies
    (skipsMonthsWithoutItsDay(frequency, dayOfMonth) == (frequency == "Monthly" and dayOfMonth >= 29))
pure def changeReceiptMatches(accountId: str, receiptAccountId: str, itemId: str, receiptItemId: str, operation: str, receiptOperation: str): bool =
  managedReadMatches(accountId, receiptAccountId, itemId, receiptItemId) and operation != "" and operation == receiptOperation
pure def lawAChangeReceiptNamesTheSameAccountItemAndOperation(accountId: str, receiptAccountId: str, itemId: str, receiptItemId: str, operation: str, receiptOperation: str): bool =
  (accountId == "" or accountId != receiptAccountId or itemId != receiptItemId or operation == "" or operation != receiptOperation) implies
    not(changeReceiptMatches(accountId, receiptAccountId, itemId, receiptItemId, operation, receiptOperation))
pure def undoesTheTrashReceipt(trashedId: str, trashedVersion: str, trashOperation: str, id: str, version: str, prior: str): bool =
  trashOperation != "" and prior == trashOperation and isSelectedVersion(trashedId, trashedVersion, id, version)
pure def lawUndoReversesOnlyTheConfirmedMoveToTrash(trashedId: str, trashedVersion: str, trashOperation: str, id: str, version: str, prior: str): bool =
  not(undoesTheTrashReceipt(trashedId, trashedVersion, "", id, version, prior)) and
  ((prior != trashOperation or id != trashedId or version != trashedVersion) implies
    not(undoesTheTrashReceipt(trashedId, trashedVersion, trashOperation, id, version, prior)))
pure def grantOf(link: GoogleLink): str = match link {
  | GoogleLinkConnected(g) => g.grant
  | _ => ""
}
pure def lawAManagedChangeNeedsItsAccountItsGrantAndItsOwnPermission(account: GraceAccount, link: GoogleLink, accountId: str, grant: str, request: ManagedChange): bool =
  not(mayChangeManaged(signedInTablet, link, accountId, grant, request)) and
  (mayChangeManaged(account, link, accountId, grant, request) implies
    (accountId != "" and grant != "" and webAccountId(account) == accountId and grantOf(link) == grant and match link {
      | GoogleLinkConnected(g) => if (request == ManagedTrash) (g.mail and g.trashMail) else (g.calendar and g.writeCalendar)
      | _ => false
    }))
```

## Story: Approve a password backup in my browser

> As the person using a Grace Cloud tablet, I can see which account is
> approving my request in the browser, finish sign-in if needed, and choose
> whether Grace should continue with the requested backup action.

### Browser approval needs an explicit choice for the shown account

Standalone Grace Cloud opens its own registered approval page in a
browser. The page shows one requested action and the account that will
approve it. Approve sends that account and action together. The page knows no
organization and asks for none: the service binds the approval to the
organization of the browser's own signed-in account. If the browser
account changes or needs fresh sign-in, the person uses one of that
deployment's available sign-in methods and chooses again. Cancel closes
the approval. The tablet exchanges the single-use return code for the
registered native request's device grant. Only a completed, verified
exchange supplies browser approval to the native recovery operation.
The recovery key and passwords stay in the native vault and its protected
screens.

The rules below take the page registration, the freshness of the sign-in and
the match to the shown account as inputs. All three must hold to offer
Approve. Counting the action as approved also requires the person's explicit
confirmation, which is her tap on Approve. A request is registered only when
it names the registered page and carries no field beyond the registered
ones, so a request cannot add a field for the recovery key or a password:
the browser counts the fields the registered request does not have, and
isARegisteredRequest admits a request only when that count is zero and the
request names the registered page.
The page does not inspect the values of the registered fields. The service
reports a stale sign-in or a changed account when it receives the action and
shown account together.

The browser follows a return, for a backup approval and for a tablet
sign-in, only to the registered callback, with exactly one state that is the
request's own and exactly one well-formed code. Cancel clears the saved request, so no later
sign-in return resumes it, as "Google sign-in can resume only a pending
browser approval" below requires. Binding the approval to the original
native request and its single use are mayUsePasswordBackupGrant and
consumePasswordBackupGrant under "A grant can be used once for the current
request". That only a completed, verified and unexpired exchange yields an
approval the native operation can use is exchangedApprovalIsUsable there.

```quint
pure def isARegisteredRequest(namesTheRegisteredPage: bool, unregisteredFields: int): bool =
  namesTheRegisteredPage and unregisteredFields == 0
pure def lawARequestWithAnUnregisteredFieldIsNotRegistered(namesTheRegisteredPage: bool, unregisteredFields: int): bool =
  not(isARegisteredRequest(false, unregisteredFields)) and
  (unregisteredFields != 0 implies not(isARegisteredRequest(namesTheRegisteredPage, unregisteredFields)))
pure def mayOfferBackupApproval(registered: bool, recentSignIn: bool, sameAccount: bool): bool =
  registered and recentSignIn and sameAccount
pure def mayApprovePasswordBackup(registered: bool, recentSignIn: bool, sameAccount: bool, confirmed: bool): bool =
  mayOfferBackupApproval(registered, recentSignIn, sameAccount) and confirmed
pure def lawStaleSignInCannotApprovePasswordBackup(registered: bool, sameAccount: bool, confirmed: bool): bool =
  not(mayApprovePasswordBackup(registered, false, sameAccount, confirmed))
pure def lawOnlyApproveOnTheRegisteredPageForTheShownAccountApprovesABackup(registered: bool, recentSignIn: bool, sameAccount: bool, confirmed: bool): bool =
  not(mayApprovePasswordBackup(false, recentSignIn, sameAccount, confirmed)) and
  not(mayApprovePasswordBackup(registered, recentSignIn, sameAccount, false)) and
  not(mayApprovePasswordBackup(registered, recentSignIn, false, confirmed))
pure def isTheRequestsOwnReturn(registeredCallback: bool, ownState: bool, states: int, codes: int, wellFormedCode: bool): bool =
  registeredCallback and ownState and states == 1 and codes == 1 and wellFormedCode
pure def lawOnlyTheRegisteredCallbackWithItsOwnStateAndOneCodeReturns(registeredCallback: bool, ownState: bool, states: int, codes: int, wellFormedCode: bool): bool =
  not(isTheRequestsOwnReturn(false, ownState, states, codes, wellFormedCode)) and
  not(isTheRequestsOwnReturn(registeredCallback, false, states, codes, wellFormedCode)) and
  not(isTheRequestsOwnReturn(registeredCallback, ownState, states, codes, false)) and
  (states != 1 implies not(isTheRequestsOwnReturn(registeredCallback, ownState, states, codes, wellFormedCode))) and
  (codes != 1 implies not(isTheRequestsOwnReturn(registeredCallback, ownState, states, codes, wellFormedCode)))
```

### Google sign-in can resume only a pending browser approval

The tablet’s browser approval returns from Google to the protected approval
page. Grace takes the pending request from this browser tab once. If Google
sign-in fails or the tab has no pending request, Grace cannot resume approval.
During rollout, a pending request started before the update can finish through
the previous account return. A new request uses only the protected return.

```quint
type BrowserBackupSignInReturn = ProtectedGoogleBackupReturn | FailedGoogleBackupReturn | LegacyGoogleAccountReturn
type PendingBrowserBackupApproval = NoPendingBrowserBackupApproval | LegacyPendingBrowserBackupApproval | ProtectedPendingBrowserBackupApproval
pure def mayResumeSavedBackupApproval(signInReturn: BrowserBackupSignInReturn, savedApproval: PendingBrowserBackupApproval): bool =
  match signInReturn {
    | ProtectedGoogleBackupReturn => savedApproval != NoPendingBrowserBackupApproval
    | FailedGoogleBackupReturn => false
    | LegacyGoogleAccountReturn => savedApproval == LegacyPendingBrowserBackupApproval
  }
pure def lawGoogleFailureDoesNotResumeBackup(savedApproval: PendingBrowserBackupApproval): bool =
  not(mayResumeSavedBackupApproval(FailedGoogleBackupReturn, savedApproval))
pure def lawUsedGoogleBackupReturnCannotResumeAgain(signInReturn: BrowserBackupSignInReturn): bool =
  not(mayResumeSavedBackupApproval(signInReturn, NoPendingBrowserBackupApproval))
pure def lawNewBackupCannotResumeOnOrdinaryAccountReturn(savedApproval: PendingBrowserBackupApproval): bool =
  savedApproval == ProtectedPendingBrowserBackupApproval implies not(mayResumeSavedBackupApproval(LegacyGoogleAccountReturn, savedApproval))
```

## Story: Keep my passwords private when the tablet account changes

> I can keep passwords on my own tablet, and I can choose to link them to my verified Grace account. Signing out closes private controls. Another account on this tablet cannot read or adopt the passwords I linked.

### Only the device-only profile or the current verified owner can open the vault

An anonymous device profile can open an unbound vault. A verified account opens a bound vault only for the same account, with the same verified enrollment binding in the same deployment environment. A tablet with ambiguous active credentials closes the vault until it has one acknowledged account on its selected deployment. Pending sign-in, an expired credential, unreadable storage, and the separate legacy vault identity all close the vault. Switching accounts closes active edits, reveals and fill requests.

```quint
type PasswordCustody = DevicePasswordCustody | BoundPasswordCustody({ scope: str, generationId: str })
type PasswordAccount = DevicePasswordAccount | InactivePasswordAccount | ActivePasswordAccount({ scope: str, credentialId: str })
pure val passwordAccountValues: Set[PasswordAccount] = Set(
  DevicePasswordAccount, InactivePasswordAccount,
  ActivePasswordAccount({ scope: "current-owner", credentialId: "current-generation" }),
  ActivePasswordAccount({ scope: "other-owner", credentialId: "current-generation" }),
  ActivePasswordAccount({ scope: "current-owner", credentialId: "other-generation" }),
  ActivePasswordAccount({ scope: "current-owner", credentialId: "" }))
pure val custodyValues: Set[PasswordCustody] = Set(
  DevicePasswordCustody,
  BoundPasswordCustody({ scope: "current-owner", generationId: "current-generation" }),
  BoundPasswordCustody({ scope: "", generationId: "current-generation" }),
  BoundPasswordCustody({ scope: "current-owner", generationId: "" }))
pure def passwordAdmission(custody: PasswordCustody, passwordAccount: PasswordAccount): bool =
  match custody {
    | DevicePasswordCustody => match passwordAccount { | DevicePasswordAccount => true | _ => false }
    | BoundPasswordCustody(owner) => match passwordAccount {
        | ActivePasswordAccount(active) => owner.scope != "" and owner.scope == active.scope and owner.generationId != "" and owner.generationId == active.credentialId
        | _ => false
      }
  }
pure def lawAnotherScopeCannotOpenBoundPasswords(scope: str, other: str, generationId: str): bool =
  scope != other implies not(passwordAdmission(BoundPasswordCustody({ scope: scope, generationId: generationId }),
    ActivePasswordAccount({ scope: other, credentialId: generationId })))
pure def lawSignedOutCannotOpenBoundPasswords(scope: str, generationId: str): bool =
  not(passwordAdmission(BoundPasswordCustody({ scope: scope, generationId: generationId }), DevicePasswordAccount))
```

### Linking local passwords requires account verification and the person's approval

The host verifies the current account and product scope before binding the current credential generation. Linking existing device-only entries additionally requires her yes, and proof that she is present. On a tablet with a screen lock that proof is its unlock. Grace's own tablets have no screen lock, so there it is a fresh sign-in to the account she links: the one she just finished, or a new one she starts from the link button. A sign-in counts as fresh for ten minutes after she finishes it with Google, a code or the browser. An account the tablet confirms at any other time, such as after a lost connection, a restart or a sign-out that failed, is not a fresh sign-in, because nobody proved who was holding the tablet. Right after a sign-in Grace asks once whether to link passwords saved before it. If she says no, nothing changes and Passwords keeps offering the link. A successor acknowledged through the same lease retains the verified credential binding. A different owner cannot take over this vault.

```quint
pure def mayBindPasswords(custody: PasswordCustody, verifiedScope: str, activeId: str, hasEntries: bool, confirmedLink: bool, screenLock: bool, presence: RecoveryPresence): bool =
  verifiedScope != "" and activeId != "" and
  (match custody {
    | DevicePasswordCustody => not(hasEntries) or (confirmedLink and recoveryPresenceConfirmed(screenLock, presence))
    | BoundPasswordCustody(owner) => owner.scope == verifiedScope
  })
pure def lawCannotClaimAnotherPasswordOwner(scope: str, other: str, generationId: str, screenLock: bool, presence: RecoveryPresence): bool =
  scope != other implies not(mayBindPasswords(BoundPasswordCustody({ scope: scope, generationId: generationId }), other, generationId, true, true, screenLock, presence))
pure def lawDevicePasswordsNeedExplicitLink(scope: str, generationId: str, screenLock: bool, presence: RecoveryPresence): bool =
  not(mayBindPasswords(DevicePasswordCustody, scope, generationId, true, false, screenLock, presence))
pure def lawLinkingNeedsHerPresence(scope: str, generationId: str, screenLock: bool): bool =
  not(mayBindPasswords(DevicePasswordCustody, scope, generationId, true, true, screenLock, ForegroundVaultAccess)) and
  not(mayBindPasswords(DevicePasswordCustody, scope, generationId, true, true, true, FreshRecoverySignIn))
```

## Story: Back up and recover my saved passwords

> As a tablet owner, I can save an encrypted copy of my passwords to the
> cloud deployment my tablet uses, restore them on a replacement tablet
> with my recovery key, or remove the copy from my cloud account while
> keeping the passwords on my tablet.

### A backup belongs to the signed-in owner and has its own approval

The native account host fixes one deployment for this distribution of
Grace. It can use shared Eliza Cloud production or standalone
Grace Cloud production. Shared Eliza Cloud staging and standalone Grace
Cloud staging are for debug builds only.
Grace offers Backup and recovery when exactly one acknowledged native
account on the selected deployment and that deployment's backup service
are ready. A tablet with a screen lock must be unlocked. A tablet without
one can use Backup and recovery too: every action already starts with a
fresh sign-in. An unavailable deployment leaves the local vault available
under its usual rules, and Passwords says that Grace can't back it up right
now. Payment cards are never in the backup, and Grace says so before she
makes one.

```quint
type PasswordCloudProfile = SharedElizaProduction | SharedElizaStaging | StandaloneGraceProduction | StandaloneGraceStaging
pure def stagingPasswordCloud(profile: PasswordCloudProfile): bool =
  profile == SharedElizaStaging or profile == StandaloneGraceStaging
pure def standalonePasswordCloud(profile: PasswordCloudProfile): bool =
  profile == StandaloneGraceProduction or profile == StandaloneGraceStaging
pure def passwordCloudIssuer(profile: PasswordCloudProfile): str =
  match profile {
    | SharedElizaProduction => "https://cloud.eliza.app"
    | SharedElizaStaging => "https://cloud-staging.eliza.app"
    | StandaloneGraceProduction => "https://api.graceforseniors.com"
    | StandaloneGraceStaging => "https://api-staging.graceforseniors.com"
  }
pure def passwordRecoveryOffered(profile: PasswordCloudProfile, acknowledgedAccounts: int, debugBuild: bool, screenUnlocked: bool, serviceReady: bool): bool =
  acknowledgedAccounts == 1 and (not(stagingPasswordCloud(profile)) or debugBuild) and screenUnlocked and serviceReady
pure def lawAmbiguousAccountCannotOpenPasswordRecovery(profile: PasswordCloudProfile, debugBuild: bool): bool =
  not(passwordRecoveryOffered(profile, 2, debugBuild, true, true))
pure def lawProductionBuildCannotOpenStagingPasswordRecovery(screenUnlocked: bool, serviceReady: bool): bool =
  not(passwordRecoveryOffered(SharedElizaStaging, 1, false, screenUnlocked, serviceReady))
pure def lawProductionBuildCannotOpenStandaloneStagingPasswordRecovery(screenUnlocked: bool, serviceReady: bool): bool =
  not(passwordRecoveryOffered(StandaloneGraceStaging, 1, false, screenUnlocked, serviceReady))
```

### Each deployment approves through its own sign-in

Each verify, save, restore or remove action starts a new approval for the
current native account. Shared Eliza Cloud asks the owner for fresh native
Google verification and for consent to the action in the native flow.
Grace uses the Eliza sign-in package to check that its registered app,
environment and callback support native backup approval. The package binds
the Google proof to the acknowledged device credential and the requested
action. The selected Google identity must resolve to the same verified
account and organization. If the registered service cannot issue this
approval, the person can still use the local vault.
Standalone Grace Cloud uses its registered browser approval and gives the
same tablet a bound device grant. A grant from either flow is usable only
in that flow's deployment.

```quint
type PasswordBackupPurpose = VerifyPasswordOwner | SavePasswordBackup | RestorePasswordBackup | DeletePasswordBackup
type PasswordBackupBinding = { profile: PasswordCloudProfile, issuer: str, registrationId: str, accountId: str, organizationId: str, generationId: str, requestId: str, purpose: PasswordBackupPurpose }
type PasswordBackupApproval = SharedNativePasswordApproval({ binding: PasswordBackupBinding }) | StandaloneBrowserPasswordApproval({ binding: PasswordBackupBinding })
pure def lawSharedBackupNeedsAdvertisedAuthority(acknowledgedAccounts: int, debugBuild: bool, screenUnlocked: bool): bool =
  not(passwordRecoveryOffered(SharedElizaProduction, acknowledgedAccounts, debugBuild, screenUnlocked, false)) and
  not(passwordRecoveryOffered(SharedElizaStaging, acknowledgedAccounts, debugBuild, screenUnlocked, false))
pure def mayApproveSharedPasswordBackup(freshNativeGoogle: bool, sameAccount: bool, confirmed: bool): bool =
  freshNativeGoogle and sameAccount and confirmed
pure def validPasswordBackupBinding(binding: PasswordBackupBinding): bool =
  binding.issuer == passwordCloudIssuer(binding.profile) and
  binding.registrationId != "" and binding.accountId != "" and binding.organizationId != "" and
  binding.generationId != "" and binding.requestId != ""
pure def samePasswordBackupBinding(a: PasswordBackupBinding, b: PasswordBackupBinding): bool =
  a.profile == b.profile and a.issuer == b.issuer and a.registrationId == b.registrationId and
  a.accountId == b.accountId and a.organizationId == b.organizationId and
  a.generationId == b.generationId and a.requestId == b.requestId and a.purpose == b.purpose
pure def passwordBackupApprovalMatches(approval: PasswordBackupApproval, binding: PasswordBackupBinding): bool =
  validPasswordBackupBinding(binding) and (match approval {
    | StandaloneBrowserPasswordApproval(grant) => standalonePasswordCloud(binding.profile) and samePasswordBackupBinding(grant.binding, binding)
    | SharedNativePasswordApproval(grant) => not(standalonePasswordCloud(binding.profile)) and samePasswordBackupBinding(grant.binding, binding)
  })
pure def lawSharedCloudNeedsFreshNativeSignIn(sameAccount: bool, confirmed: bool): bool =
  not(mayApproveSharedPasswordBackup(false, sameAccount, confirmed))
pure def lawSharedConsentCannotApproveStandalone(binding: PasswordBackupBinding): bool =
  standalonePasswordCloud(binding.profile) implies
    not(passwordBackupApprovalMatches(SharedNativePasswordApproval({ binding: binding }), binding))
pure def lawStandaloneConsentCannotApproveShared(binding: PasswordBackupBinding): bool =
  not(standalonePasswordCloud(binding.profile)) implies
    not(passwordBackupApprovalMatches(StandaloneBrowserPasswordApproval({ binding: binding }), binding))
```

### A grant can be used once for the current request

Before Grace asks for approval to back up or restore, she writes down or enters
her recovery key, with no time limit.
Grace captures the current verified account and the selected deployment's
registered app when it opens a unique native request. The approval must
match that deployment and canonical issuer, named app registration,
verified account and organization, sign-in generation, request, and action.
Both deployments supply the verified organization.
Grace consumes the matching approval before starting the authorized
operation. Cancel, sign-out, and replacement of the request or the account
credentials close the pending operation. A credential change also closes
the recovery screen. Later approvals for a closed operation are unusable.
Expired or unverified approval material never becomes approval evidence:
the browser's approval reaches the native operation only from an exchange
that finished, was verified and has not expired, and then only when it
matches the pending request. The native exchange in the Android app is not
generated from this rule.

```quint
type PasswordBackupRequest = PendingPasswordBackupRequest({ binding: PasswordBackupBinding }) | ClosedPasswordBackupRequest
pure def mayUsePasswordBackupGrant(pending: PasswordBackupRequest, approval: PasswordBackupApproval): bool =
  match pending {
    | PendingPasswordBackupRequest(request) => passwordBackupApprovalMatches(approval, request.binding)
    | ClosedPasswordBackupRequest => false
  }
pure def consumePasswordBackupGrant(pending: PasswordBackupRequest, approval: PasswordBackupApproval): PasswordBackupRequest =
  if (mayUsePasswordBackupGrant(pending, approval)) ClosedPasswordBackupRequest else pending
pure def cancelPasswordBackupRequest(pending: PasswordBackupRequest): PasswordBackupRequest =
  ClosedPasswordBackupRequest
pure val sharedPasswordBackupSample: PasswordBackupBinding = {
  profile: SharedElizaProduction, issuer: "https://cloud.eliza.app", registrationId: "grace",
  accountId: "owner", organizationId: "home", generationId: "active", requestId: "request", purpose: SavePasswordBackup
}
pure val standalonePasswordBackupSample: PasswordBackupBinding = {
  ...sharedPasswordBackupSample, profile: StandaloneGraceProduction, issuer: "https://api.graceforseniors.com"
}
pure val bindingValues: Set[PasswordBackupBinding] = Set(sharedPasswordBackupSample)
  .union(Set(standalonePasswordBackupSample))
  .union(Set({ ...sharedPasswordBackupSample, issuer: "https://cloud-staging.eliza.app" }))
  .union(Set({ ...sharedPasswordBackupSample, organizationId: "other-home" }))
  .union(Set({ ...standalonePasswordBackupSample, organizationId: "" }))
  .union(Set({ ...sharedPasswordBackupSample, purpose: RestorePasswordBackup }))
  .union(Set({ ...standalonePasswordBackupSample, generationId: "old" }))
  .union(Set({ ...standalonePasswordBackupSample, profile: StandaloneGraceStaging, issuer: "https://api-staging.graceforseniors.com" }))
pure val approvedValues: Set[PasswordBackupBinding] = bindingValues
pure val pendingValues: Set[PasswordBackupRequest] = Set(ClosedPasswordBackupRequest)
  .union(Set(PendingPasswordBackupRequest({ binding: sharedPasswordBackupSample })))
  .union(Set(PendingPasswordBackupRequest({ binding: standalonePasswordBackupSample })))
pure val approvalValues: Set[PasswordBackupApproval] = Set(SharedNativePasswordApproval({ binding: sharedPasswordBackupSample }))
  .union(Set(StandaloneBrowserPasswordApproval({ binding: standalonePasswordBackupSample })))
pure def lawPasswordBackupGrantFollowsItsBinding(binding: PasswordBackupBinding, approved: PasswordBackupBinding): bool =
  binding != approved implies
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), SharedNativePasswordApproval({ binding: approved }))) and
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), StandaloneBrowserPasswordApproval({ binding: approved })))
pure def lawPasswordBackupGrantNeedsCanonicalIssuer(binding: PasswordBackupBinding): bool =
  binding.issuer != passwordCloudIssuer(binding.profile) implies
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), SharedNativePasswordApproval({ binding: binding }))) and
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), StandaloneBrowserPasswordApproval({ binding: binding })))
pure def lawPasswordBackupGrantNeedsVerifiedOrganization(binding: PasswordBackupBinding): bool =
  binding.organizationId == "" implies
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), SharedNativePasswordApproval({ binding: binding }))) and
    not(mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }), StandaloneBrowserPasswordApproval({ binding: binding })))
pure def lawMatchingPasswordBackupGrantIsUsable(binding: PasswordBackupBinding): bool =
  validPasswordBackupBinding(binding) implies
    mayUsePasswordBackupGrant(PendingPasswordBackupRequest({ binding: binding }),
      if (standalonePasswordCloud(binding.profile)) StandaloneBrowserPasswordApproval({ binding: binding })
      else SharedNativePasswordApproval({ binding: binding }))
pure def lawPasswordBackupGrantCannotBeReused(pending: PasswordBackupRequest, approval: PasswordBackupApproval): bool =
  mayUsePasswordBackupGrant(pending, approval) implies
    not(mayUsePasswordBackupGrant(consumePasswordBackupGrant(pending, approval), approval))
pure def lawCancelledPasswordBackupRequestCannotBeApproved(pending: PasswordBackupRequest, approval: PasswordBackupApproval): bool =
  not(mayUsePasswordBackupGrant(cancelPasswordBackupRequest(pending), approval))
type BackupExchange = ExchangeUnfinished | ExchangeRejected | ExchangeVerified({ binding: PasswordBackupBinding, expired: bool })
pure def exchangedApprovalIsUsable(pending: PasswordBackupRequest, exchange: BackupExchange): bool =
  match exchange {
    | ExchangeVerified(done) => not(done.expired) and mayUsePasswordBackupGrant(pending, StandaloneBrowserPasswordApproval({ binding: done.binding }))
    | _ => false
  }
pure def lawOnlyAVerifiedCurrentExchangeApprovesNativeRecovery(pending: PasswordBackupRequest, binding: PasswordBackupBinding): bool =
  not(exchangedApprovalIsUsable(pending, ExchangeUnfinished)) and
  not(exchangedApprovalIsUsable(pending, ExchangeRejected)) and
  not(exchangedApprovalIsUsable(pending, ExchangeVerified({ binding: binding, expired: true }))) and
  not(exchangedApprovalIsUsable(cancelPasswordBackupRequest(pending), ExchangeVerified({ binding: binding, expired: false }))) and
  (exchangedApprovalIsUsable(pending, ExchangeVerified({ binding: binding, expired: false })) implies
    not(exchangedApprovalIsUsable(consumePasswordBackupGrant(pending, StandaloneBrowserPasswordApproval({ binding: binding })), ExchangeVerified({ binding: binding, expired: false }))))
```

### Restore fills an empty vault after a fresh unlock

Verifying ownership, saving and restoring require proof for that operation that
she is present, even when the foreground Passwords screen is already open. Where the
tablet has a screen lock, the proof is a fresh Android unlock and a sign-in never
replaces it. Where it has none, the proof is the fresh sign-in that approved this
operation. Restoring also needs her separate recovery key.
Passwords and the recovery key stay in the protected native flow and are
kept out of the agent. The cloud receives only the encrypted snapshot.
Restore fills an empty vault in one step.

```quint
type RecoveryPresence = ForegroundVaultAccess | ConfirmedRecoveryUnlock | EndedRecoveryUnlock | FreshRecoverySignIn
pure def recoveryPresenceConfirmed(screenLock: bool, presence: RecoveryPresence): bool =
  presence == (if (screenLock) ConfirmedRecoveryUnlock else FreshRecoverySignIn)
pure def passwordRestoreAdmitted(ownerMatches: bool, screenLock: bool, presence: RecoveryPresence, recoveryKeyMatches: bool, vaultEmpty: bool): bool =
  ownerMatches and recoveryPresenceConfirmed(screenLock, presence) and recoveryKeyMatches and vaultEmpty
pure def lawPasswordRecoveryKeepsExistingVault(ownerMatches: bool, screenLock: bool, presence: RecoveryPresence, recoveryKeyMatches: bool): bool =
  not(passwordRestoreAdmitted(ownerMatches, screenLock, presence, recoveryKeyMatches, false))
pure def lawStaleUnlockCannotRestorePasswords(ownerMatches: bool, screenLock: bool, recoveryKeyMatches: bool, vaultEmpty: bool): bool =
  not(passwordRestoreAdmitted(ownerMatches, screenLock, EndedRecoveryUnlock, recoveryKeyMatches, vaultEmpty))
pure def lawForegroundVaultCannotAuthorizeRestore(ownerMatches: bool, screenLock: bool, recoveryKeyMatches: bool, vaultEmpty: bool): bool =
  not(passwordRestoreAdmitted(ownerMatches, screenLock, ForegroundVaultAccess, recoveryKeyMatches, vaultEmpty))
pure def lawASignInNeverReplacesTheScreenLock(ownerMatches: bool, recoveryKeyMatches: bool, vaultEmpty: bool): bool =
  not(passwordRestoreAdmitted(ownerMatches, true, FreshRecoverySignIn, recoveryKeyMatches, vaultEmpty))
pure def lawRestoreNeedsTheRecoveryKey(ownerMatches: bool, screenLock: bool, presence: RecoveryPresence, vaultEmpty: bool): bool =
  not(passwordRestoreAdmitted(ownerMatches, screenLock, presence, false, vaultEmpty))
```

### Removing the cloud copy keeps the tablet's passwords

A removal starts only with an approval for the current remove request.
Starting it consumes that approval and remembers the operation's binding.
The native host records the cloud copy as removed only when the selected
deployment acknowledges that operation. A refusal or an unconfirmed result
does not change the last confirmed cloud status. A reply for another
operation cannot complete the current one, and a finished operation cannot
be completed again. Every password on the tablet stays as it was.

```quint
type PasswordCloudCopy = StoredPasswordBackup | NoPasswordBackup
type PasswordStores = { tabletEntries: List[str], lastConfirmedCloudCopy: PasswordCloudCopy }
type PasswordRemoval = NoPasswordRemoval | AwaitingPasswordRemoval({ binding: PasswordBackupBinding })
type PasswordRemovalReply = { binding: PasswordBackupBinding, acknowledged: bool }
type PasswordRemovalStart = { request: PasswordBackupRequest, removal: PasswordRemoval }
type PasswordRemovalResult = { stores: PasswordStores, removal: PasswordRemoval }
pure def beginPasswordBackupRemoval(removalRequest: PasswordBackupRequest, removalApproval: PasswordBackupApproval): PasswordRemovalStart =
  val closed = { request: removalRequest, removal: NoPasswordRemoval }
  match removalRequest {
    | PendingPasswordBackupRequest(request) =>
      if (request.binding.purpose == DeletePasswordBackup and mayUsePasswordBackupGrant(removalRequest, removalApproval))
        { request: consumePasswordBackupGrant(removalRequest, removalApproval), removal: AwaitingPasswordRemoval({ binding: request.binding }) }
      else closed
    | ClosedPasswordBackupRequest => closed
  }
pure def finishPasswordBackupRemoval(stores: PasswordStores, removal: PasswordRemoval, removalReply: PasswordRemovalReply): PasswordRemovalResult =
  val unchanged = { stores: stores, removal: removal }
  match removal {
    | AwaitingPasswordRemoval(active) =>
      if (samePasswordBackupBinding(active.binding, removalReply.binding))
        { stores: if (removalReply.acknowledged) { ...stores, lastConfirmedCloudCopy: NoPasswordBackup } else stores, removal: NoPasswordRemoval }
      else unchanged
    | NoPasswordRemoval => unchanged
  }
pure val removalBindingSample: PasswordBackupBinding = { ...sharedPasswordBackupSample, purpose: DeletePasswordBackup }
pure val standaloneRemovalSample: PasswordBackupBinding = { ...standalonePasswordBackupSample, purpose: DeletePasswordBackup }
pure val storesValues: Set[PasswordStores] = Set({ tabletEntries: List(), lastConfirmedCloudCopy: StoredPasswordBackup })
  .union(Set({ tabletEntries: List("bank", "pharmacy"), lastConfirmedCloudCopy: StoredPasswordBackup }))
  .union(Set({ tabletEntries: List("bank"), lastConfirmedCloudCopy: NoPasswordBackup }))
pure val removalRequestValues: Set[PasswordBackupRequest] = pendingValues
  .union(Set(PendingPasswordBackupRequest({ binding: removalBindingSample }), PendingPasswordBackupRequest({ binding: standaloneRemovalSample })))
pure val removalApprovalValues: Set[PasswordBackupApproval] = approvalValues
  .union(Set(SharedNativePasswordApproval({ binding: removalBindingSample }), StandaloneBrowserPasswordApproval({ binding: standaloneRemovalSample })))
pure val removalValues: Set[PasswordRemoval] = Set(NoPasswordRemoval,
  AwaitingPasswordRemoval({ binding: removalBindingSample }), AwaitingPasswordRemoval({ binding: standaloneRemovalSample }))
pure val removalReplyValues: Set[PasswordRemovalReply] = Set(
  { binding: removalBindingSample, acknowledged: true }, { binding: removalBindingSample, acknowledged: false },
  { binding: standaloneRemovalSample, acknowledged: true }, { binding: standaloneRemovalSample, acknowledged: false },
  { binding: { ...removalBindingSample, requestId: "old" }, acknowledged: true })
pure def lawOnlyCurrentDeleteApprovalStartsRemoval(removalRequest: PasswordBackupRequest, removalApproval: PasswordBackupApproval): bool =
  val started = beginPasswordBackupRemoval(removalRequest, removalApproval)
  match removalRequest {
    | PendingPasswordBackupRequest(pending) =>
      if (pending.binding.purpose == DeletePasswordBackup and mayUsePasswordBackupGrant(removalRequest, removalApproval))
        started.removal == AwaitingPasswordRemoval({ binding: pending.binding }) and started.request == ClosedPasswordBackupRequest
      else started == { request: removalRequest, removal: NoPasswordRemoval }
    | ClosedPasswordBackupRequest => started == { request: removalRequest, removal: NoPasswordRemoval }
  }
pure def lawRemovingBackupKeepsTabletPasswords(stores: PasswordStores, removal: PasswordRemoval, removalReply: PasswordRemovalReply): bool =
  finishPasswordBackupRemoval(stores, removal, removalReply).stores.tabletEntries == stores.tabletEntries
pure def lawOnlyMatchingRemovalAcknowledgementClearsCopy(stores: PasswordStores, removal: PasswordRemoval, removalReply: PasswordRemovalReply): bool =
  val result = finishPasswordBackupRemoval(stores, removal, removalReply)
  match removal {
    | AwaitingPasswordRemoval(active) =>
      if (samePasswordBackupBinding(active.binding, removalReply.binding))
        result.removal == NoPasswordRemoval and result.stores.lastConfirmedCloudCopy ==
          (if (removalReply.acknowledged) NoPasswordBackup else stores.lastConfirmedCloudCopy)
      else result == { stores: stores, removal: removal }
    | NoPasswordRemoval => result == { stores: stores, removal: removal }
  }
```

### Account and password native bridge calls use only registered plugins and admitted steps

```quint
import nativeBridge.* from "../kinds/nativeBridge"
pure val graceAccountStatusCall: NativeCall = { plugin: "GraceAccount", method: "status", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountBeginSignInCall: NativeCall = { plugin: "GraceAccount", method: "beginSignIn", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountSignOutCall: NativeCall = { plugin: "GraceAccount", method: "signOut", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountCleanupLegacyCall: NativeCall = { plugin: "GraceAccount", method: "cleanupLegacySignIn", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountConnectGoogleCall: NativeCall = { plugin: "GraceAccount", method: "connectGoogle", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountDisconnectGoogleCall: NativeCall = { plugin: "GraceAccount", method: "disconnectGoogle", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountSendSignInCodeCall: NativeCall = { plugin: "GraceAccount", method: "sendSignInCode", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountVerifySignInCodeCall: NativeCall = { plugin: "GraceAccount", method: "verifySignInCode", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network, Keychain), machine: reflected }
pure val graceAccountOpenPaymentPageCall: NativeCall = { plugin: "GraceAccount", method: "openPaymentPage", does: "", as: "", platforms: Set(Android), permissions: Set(Network), machine: reflected }
pure val graceAccountReadGoogleCall: NativeCall = { plugin: "GraceAccount", method: "readGoogle", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountEnclaveRequestCall: NativeCall = { plugin: "GraceAccount", method: "enclaveRequest", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountStartSpeechCall: NativeCall = { plugin: "GraceAccount", method: "startSpeech", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountStopSpeechCall: NativeCall = { plugin: "GraceAccount", method: "stopSpeech", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountRequestCall: NativeCall = { plugin: "GraceAccount", method: "accountRequest", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountSignInMethodsCall: NativeCall = { plugin: "GraceAccount", method: "signInMethods", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountCancelSignInCodeCall: NativeCall = { plugin: "GraceAccount", method: "cancelSignInCode", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountBeginLeaseUpgradeCall: NativeCall = { plugin: "GraceAccount", method: "beginLeaseUpgrade", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountCancelLeaseUpgradeCall: NativeCall = { plugin: "GraceAccount", method: "cancelLeaseUpgrade", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountInboxArrivalCall: NativeCall = { plugin: "GraceAccount", method: "inboxArrival", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountBrowserGuideLeaseCall: NativeCall = { plugin: "GraceAccount", method: "browserGuideLease", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountChooseBrowserLinkCall: NativeCall = { plugin: "GraceAccount", method: "chooseBrowserLink", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountSpeechDisclosureCall: NativeCall = { plugin: "GraceAccount", method: "speechDisclosure", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(None), machine: reflected }
pure val graceAccountPrepareSpeechCall: NativeCall = { plugin: "GraceAccount", method: "prepareSpeech", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountPasswordRecoveryStatusCall: NativeCall = { plugin: "GraceAccount", method: "passwordRecoveryStatus", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountShowPasswordRecoveryCall: NativeCall = { plugin: "GraceAccount", method: "showPasswordRecovery", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountPasswordLinkStatusCall: NativeCall = { plugin: "GraceAccount", method: "passwordLinkStatus", does: "", as: "", platforms: Set(Android), permissions: Set(Keychain), machine: reflected }
pure val graceAccountLinkPasswordsCall: NativeCall = { plugin: "GraceAccount", method: "linkPasswords", does: "", as: "", platforms: Set(Android), permissions: Set(Keychain), machine: reflected }
pure val graceAccountDismissPasswordRecoveryCall: NativeCall = { plugin: "GraceAccount", method: "dismissPasswordRecovery", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val matchingLoginCall: NativeCall = { plugin: "GracePrivateView", method: "matchingLogin", does: "", as: "", platforms: Set(Android), permissions: Set(Keychain), machine: reflected }
pure val managePaymentCardsCall: NativeCall = { plugin: "GracePrivateView", method: "managePaymentCards", does: "", as: "", platforms: Set(Android), permissions: Set(Keychain), machine: reflected }
pure val passwordsStatusCall: NativeCall = { plugin: "ElizaPasswords", method: "status", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val passwordsUnlockCall: NativeCall = { plugin: "ElizaPasswords", method: "unlock", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Biometrics, Keychain), machine: reflected }
pure val passwordsLockCall: NativeCall = { plugin: "ElizaPasswords", method: "lock", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val passwordsListCall: NativeCall = { plugin: "ElizaPasswords", method: "list", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val passwordsRevealCall: NativeCall = { plugin: "ElizaPasswords", method: "reveal", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Biometrics, Keychain), machine: reflected }
pure val passwordsOpenEditorCall: NativeCall = { plugin: "ElizaPasswords", method: "openEditor", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
```
