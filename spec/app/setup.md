# Set up a new tablet

A new tablet walks its owner through a short, voice-first set-up before
Home, in six steps: Meet Grace; Get comfortable (is the writing easy to
read); Get connected (her Wi-Fi, then her Grace account); Email and calendar
(Google or Apple); About you (what to call her); and Working together ("Hey
Grace"), the last. Practising a task is her first chat with Grace, after
set-up, not a step of it. Set-up uses English
and one voice. It offers no language or wake-word picker.

This follows the voice onboarding design (owner decision, December 9), which
replaces PRD ONB-01 to ONB-03's ten-step order. Getting connected comes early
because thinking and cloud speech run in the cloud. Email is optional: Grace
thinks once the cloud account behind speech and reasoning is usable and the
tablet is online, so Not now on the email step leaves only Email and Calendar
empty. Every step but Meet Grace can be put off, each at a stated cost; putting
off Wi-Fi or the Grace account no longer stops set-up, which carries on to
About you or Email and calendar and waits only at the hand-over.

Set-up is its own record, not a conversation. Every step is a fixed line
with a few big answers, and no step needs Grace to reason. Every line is
written, and every answer can be tapped. Throughout set-up, Grace speaks each
fixed line using bundled recordings of her Cartesia voice (falling back to the
tablet's own voice if a recording cannot play) and listens with the tablet's
on-device speech recognition, while cloud speech availability is tracked for
ordinary conversation once the tablet is online and her Grace account is
usable. The
record survives a restart, unlike the conversation. Which email accounts
exist, and how one is connected, is the accounts model's; whether the cloud
account is signed in and usable is the cloud connection's; her name is the
memory model's Name fact. Set-up only hears each of them, and shows the
Wi-Fi page and the Grace account sign-in inside its own steps rather than
building its own. Text size stays the preferences model's: a set-up answer
there is the same preview and acknowledged save that Settings uses.

## Story: Set up my tablet

> As an older adult with a new tablet, I want a few plain questions that get
> it ready for me, that I can put off, and that pick up where I left them.

### Set-up has an ordered list of steps and a current one

Each step is pending, done (answered, or already true) or put off with Not
now. The facts are what the host reports: whether the tablet is online, whether an email account is connected, whether the cloud account
is signed in and usable (signed in, and not needing attention), whether she
has a saved name, and whether cloud speech is available, which needs a
signed-in Grace account for its speech lease. Grace can think while the cloud
account is usable and the tablet is online, with or without an email account.
The hand-over is the place after the last step, where set-up is ending. Each
step belongs to one of the six steps she sees; Get connected holds two, Wi-Fi
and then the Grace account. Her Grace account is made by signing in with Google
on Email and calendar, so after Wi-Fi Grace asks about email and calendar next
and the account step waits put off until that sign-in makes it true; only when
she uses neither Google nor Apple does Grace make it with her mobile number and
a texted code, shown as part of Email and calendar, and then go on to About you.

```quint
import preferences as P from "./preferences"
import shell as S from "./shell"
import network as N from "./network"
type SetupStage = MeetStep | ComfortStep | WifiStep | AccountStep | EmailStep | NameStep | TogetherStep | HandOverStep
type SetupPhase = Unstarted | Answering | Away | Ending | EndFailed | Ended
type SetupFacts = { online: bool, accountConnected: bool, cloudUsable: bool, named: bool, speechAvailable: bool }
type StepOutcome = Pending | Done | PutOff
type SetupProgress = { step: SetupStage, outcomes: int -> StepOutcome }
type Setup = { phase: SetupPhase, progress: SetupProgress, facts: SetupFacts, wentAway: bool, voiceTold: bool, googleOpen: bool, endToken: int, backs: int, graceAccount: GraceAccount, tabletSignIn: TabletSignIn, googleLink: GoogleLink }
type SetupEffect = | AskWhatToDo
type SetupResult = { state: Setup, out: List[SetupEffect] }
pure val allSetupSteps: List[SetupStage] = List(MeetStep, ComfortStep, WifiStep, AccountStep, EmailStep, NameStep, TogetherStep, HandOverStep)
pure def orderOf(st: SetupStage): int =
  if (st == MeetStep) 0 else if (st == ComfortStep) 1 else if (st == WifiStep) 2 else if (st == AccountStep) 3
  else if (st == EmailStep) 4 else if (st == NameStep) 5 else if (st == TogetherStep) 6 else 7
pure def nextStep(st: SetupStage): SetupStage =
  if (st == MeetStep) ComfortStep else if (st == ComfortStep) WifiStep else if (st == WifiStep) AccountStep
  else if (st == AccountStep) EmailStep else if (st == EmailStep) NameStep else if (st == NameStep) TogetherStep
  else HandOverStep
pure def shownStepOf(st: SetupStage): int =
  if (st == MeetStep) 1 else if (st == ComfortStep) 2 else if (st == WifiStep or st == AccountStep) 3
  else if (st == EmailStep) 4 else if (st == NameStep) 5 else 6
pure val noFacts: SetupFacts = { online: false, accountConnected: false, cloudUsable: false, named: false, speechAvailable: false }
pure def graceThinks(f: SetupFacts): bool = f.cloudUsable and f.online
pure def outcomeOf(p: SetupProgress, st: SetupStage): StepOutcome = p.outcomes.getOr(orderOf(st), Pending)
pure def withOutcome(p: SetupProgress, st: SetupStage, answered: bool): int -> StepOutcome = p.outcomes.put(orderOf(st), outcomeFor(answered))
pure def outcomeFor(answered: bool): StepOutcome = if (answered) Done else PutOff
```

### A new tablet starts in set-up

Nothing is answered yet and set-up has not ended. The first screen is the
start screen, waiting for the host to report its facts; set-up's own pages
show from that report on, beginning with Meet Grace.

```quint
pure val initial: Setup = {
  phase: Unstarted, progress: { step: MeetStep, outcomes: Map() },
  facts: noFacts, wentAway: false, voiceTold: false, googleOpen: false, endToken: 0, backs: 0, graceAccount: CheckingAccount, tabletSignIn: NoTabletSignIn, googleLink: GoogleLinkUnknown
}
pure def showsSetUp(s: Setup): bool = s.phase == Answering or s.phase == Ending or s.phase == EndFailed
```

### A step whose outcome is already true is passed

Wi-Fi is passed when the tablet is online, the Grace account when the cloud
account is usable, Email and calendar when an email account is connected,
and About you when she has a saved name. A step put off with Not now is
cleared the moment its outcome comes true: coming online clears a put-off
Wi-Fi step. Passing never goes beyond About you, and never repeats a
finished step. Her name is taken from her Grace account only when Google
gave it a clear first name, and asked otherwise.

```quint
pure def passes(st: SetupStage, f: SetupFacts): bool =
  if (st == WifiStep) f.online
  else if (st == AccountStep) f.cloudUsable
  else if (st == EmailStep) f.accountConnected
  else if (st == NameStep) f.named
  else false
pure def passOne(p: SetupProgress, st: SetupStage, f: SetupFacts): SetupProgress =
  if (passes(st, f) and (p.step == st or outcomeOf(p, st) == PutOff))
    { step: if (p.step == st) nextStep(st) else p.step, outcomes: withOutcome(p, st, true) }
  else p
pure def settledProgress(p: SetupProgress, f: SetupFacts): SetupProgress =
  passOne(passOne(passOne(passOne(p, WifiStep, f), AccountStep, f), EmailStep, f), NameStep, f)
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

Set-up shows the name of the step she is on and "Step n of 6", where 6
counts the steps she sees; Wi-Fi and the Grace account share Get connected,
step 3. A step passed because it was already true still counts, so the
number only goes up within a run: a tablet already online and signed in
goes from Get comfortable straight to Email and calendar, step 4.

```quint
pure val shownStepCount: int = 6
pure def progressNumber(s: Setup): int = shownStepOf(s.progress.step)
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

### Get connected says what went wrong with the Wi-Fi in Grace's words

The Wi-Fi page's own outcome decides Grace's line. With Wi‑Fi switched off,
she says she is turning it on, and set-up turns it on at once, as Turn on
would; while the tablet looks for networks she says she is looking, and the
list replaces that line by itself as soon as the scan reports; when none is
nearby she asks whether the internet box is on and offers Look again, or
"I don't have Wi‑Fi", which skips the step. While it waits for her to
choose, she asks which one is her Wi-Fi. A name she says that matches no
network exactly picks the network on the screen whose name sounds closest,
by its letters or by its consonants, as a tap would; when nothing is close,
or two names are about as close, she names the networks again rather than
guess. A password the network refused
brings back the password box with "That password didn't work", and a
network Android could not reach says Grace couldn't reach it and offers
another. Joining shows that she is connecting. The line is read from the
Wi-Fi page and changes nothing in it.

Get comfortable always leads to the Wi-Fi step, before Email and calendar,
whatever her Grace account: an account never skips it. Offline, she picks
her network as usual: with Wi‑Fi off it is turned on, with networks listed
she chooses one, and otherwise Grace looks. Already online, the step still
shows: Grace says "Next, let's get you online." and "You're connected!",
and moves on to Email and calendar by herself. The model counts the
already-true step as passed, as "A step whose outcome is already true is
passed" says; she still hears it.

```quint
pure def wifiStart(online: bool, wifiOn: bool, listed: bool): SetupNode =
  if (online) AtWifiLooking else if (not(wifiOn)) AtWifiOff else if (listed) AtWifi else AtWifiLooking
pure def lawGetComfortableAlwaysLeadsToWifi(online: bool, wifiOn: bool, listed: bool): bool =
  stageOfNode(wifiStart(online, wifiOn, listed)) == WifiStep
type WifiLine = WifiAsk | WifiTurningOn | WifiLooking | WifiNone | WifiPassword | WifiJoining | WifiWrong | WifiFar
pure def wifiLine(join: N::NetworkJoin): WifiLine =
  if (join.phase == N::PrivateEntry) (if (join.errors > 0 and join.explanation != "") WifiWrong else WifiPassword)
  else if (join.phase == N::Joining) WifiJoining
  else if (join.phase == N::JoinFailed) WifiFar
  else if (join.discovery == N::WifiOff) WifiTurningOn
  else if (join.discovery == N::Scanning) WifiLooking
  else if (join.discovery == N::NoNetworks) WifiNone
  else WifiAsk
pure def lawARefusedPasswordIsWrongAndAnUnreachableNetworkIsFar(join: N::NetworkJoin): bool =
  (wifiLine(join) == WifiWrong implies join.phase == N::PrivateEntry) and
  (wifiLine(join) == WifiFar implies join.phase == N::JoinFailed)
pure def lawTheWifiLineFollowsTheScan(join: N::NetworkJoin): bool =
  (wifiLine(join) == WifiTurningOn implies join.discovery == N::WifiOff) and
  (wifiLine(join) == WifiLooking implies join.discovery == N::Scanning) and
  (wifiLine(join) == WifiNone implies join.discovery == N::NoNetworks)
pure val joinValues: Set[N::NetworkJoin] = Set(N::initial, { ...N::initial, discovery: N::WifiOff }, { ...N::initial, discovery: N::NoNetworks }, { ...N::initial, phase: N::PrivateEntry },
  { ...N::initial, phase: N::PrivateEntry, errors: 1, explanation: "That password didn't work." },
  { ...N::initial, phase: N::Joining }, { ...N::initial, phase: N::JoinFailed, explanation: "Network unavailable" })
```

### Connectivity, the accounts, her name and speech are facts reported to set-up

Set-up does not connect anything itself. The Wi-Fi page, the accounts
model, the cloud connection, the memory model and cloud speech do; set-up
shows the Wi-Fi page and the Grace account sign-in inside Get connected,
and hears that the tablet came online or went offline, that an email account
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

Meet Grace, Get comfortable and Working together are answered by
their own control. Meet Grace greets her and asks whether she can hear Grace: Louder and Softer change the volume, and Yes answers the step. Get
comfortable asks whether the writing is easy to read: Bigger and Smaller
change the text size, which the shell sends as a preview and saves only
once the preferences store acknowledges it, and That's good answers the step.
The new size shows on the whole screen, the top bar included, the moment she
taps or says it, before Grace's reply.
Every reading screen offers the same three answers in the same places, That's
good, Bigger and Smaller, so Bigger never moves; at the smallest size Smaller
says so, and Bigger to the largest size moves on. While the hearing question
offers Yes, and on the first reading question, saying no means Louder or
Bigger, and on the first reading question yes means That's good. Coming
Back to either first question after a change keeps the change, so it
offers what the follow-up offers, and Still hard at the end of the
range.
Working together asks her to say "Hey Grace", and is answered when she has
been heard saying anything; a tap does not answer it. Heard, Grace shows "I
heard you!" on its own screen while she says it, and goes on to Home after
her line like a waiting screen. With Grace's voice off she can't try it, so
Grace tells her instead: the screen reads "Say “Hey Grace” whenever you
want to talk to me", and goes on to Home by itself like a waiting screen. A tap anywhere else, or an answer meant
for another step, is refused. Wi-Fi, the Grace account and Email and
calendar are answered by their outcome coming true, and About you by the
memory model saving her name. Answering the last step reaches the hand-over
and, while Grace can think, asks the store to keep that set-up has ended;
otherwise she goes to Home, where set-up waits. Within a run the step goes
back only when she taps Back, which goes back one screen within this run,
so a run that resumes on a later step starts without Back: the step
returns to the nearest earlier step that is not already true, and that
step and every one after it are asked again. Only Run set-up again
starts over.

```quint
pure def answerable(st: SetupStage): bool =
  st == MeetStep or st == ComfortStep or st == TogetherStep
pure def reachHandOver(q: SetupProgress, s: Setup): Setup =
  if (graceThinks(s.facts)) { ...s, progress: q, phase: Ending, endToken: s.endToken + 1 }
  else { ...s, progress: q, phase: Away, wentAway: true }
pure def moveOn(st: SetupStage, s: Setup, answered: bool): Setup =
  val onward = { step: nextStep(st), outcomes: withOutcome(s.progress, st, answered) }
  val q = settledProgress(onward, s.facts)
  if (q.step == HandOverStep) reachHandOver(q, s) else { ...s, progress: q }
pure def canAnswer(s: Setup, st: SetupStage): bool =
  s.phase == Answering and not(s.googleOpen) and st == s.progress.step and answerable(st) and
    st != TogetherStep
pure def answer(s: Setup, st: SetupStage): Setup = moveOn(st, s, true)
pure def stepOnlyItsAnswerASkipOrItsOutcomeAdvances(before: Setup, via: str, after: Setup): bool =
  after.progress.step != before.progress.step implies
    (via == "answer" or via == "skip" or via == "hearAnswer" or via == "hearNotNow" or via == "googleLeft" or via == "runAgain" or
      via == "back" or passes(before.progress.step, after.facts))
pure def previousStep(st: SetupStage): SetupStage =
  if (st == HandOverStep) TogetherStep else if (st == TogetherStep) NameStep
  else if (st == NameStep) EmailStep else if (st == EmailStep) AccountStep else if (st == AccountStep) WifiStep
  else if (st == WifiStep) ComfortStep else MeetStep
pure def backTo(st: SetupStage, f: SetupFacts): SetupStage =
  val a = previousStep(st)
  val b = previousStep(a)
  val c = previousStep(b)
  val d = previousStep(c)
  if (not(passes(a, f))) a else if (not(passes(b, f))) b else if (not(passes(c, f))) c
  else if (not(passes(d, f))) d else previousStep(d)
pure def pendingAt(o: int -> StepOutcome, k: int, n: int): int -> StepOutcome = if (k >= n) o.put(k, Pending) else o
pure def pendingFrom(o: int -> StepOutcome, n: int): int -> StepOutcome =
  pendingAt(pendingAt(pendingAt(pendingAt(pendingAt(pendingAt(pendingAt(pendingAt(pendingAt(o, 0, n), 1, n), 2, n), 3, n), 4, n), 5, n), 6, n), 7, n), 8, n)
pure def canBack(s: Setup): bool =
  s.phase == Answering and not(s.googleOpen) and s.progress.step != MeetStep
pure def back(s: Setup): Setup =
  val t = backTo(s.progress.step, s.facts)
  { ...s, backs: s.backs + 1, progress: { step: t, outcomes: pendingFrom(s.progress.outcomes, orderOf(t)) } }
pure def stepNeverGoesBack(before: Setup, after: Setup): bool =
  before.phase != Ended implies
    (orderOf(after.progress.step) >= orderOf(before.progress.step) or
      (before.phase == Answering and after.progress.step == backTo(before.progress.step, before.facts)))
```

### Working together is answered by voice alone, with no dock

Working together shows only Grace's line: no dock, no Talk button and no
ring. She answers it
by saying anything while Grace speaks; while speech is unavailable it says
why, and Not now is the way on.

```quint
pure def showsDockInSetup(st: SetupStage): bool = false
pure def lawWorkingTogetherHasNoDock(st: SetupStage): bool =
  st == TogetherStep implies not(showsDockInSetup(st))
```

### Inside a step, Grace follows the voice onboarding script

Each step is a short conversation, one screen at a time, as the tablet's
voice onboarding screen (`apps/app/src/SetupOverlay.tsx`) has it.
Grace says a screen's line a sentence at a time, each shown as her voice
starts it; until her voice starts, the words last on screen stay, and before
her first sentence the heading is blank, so no screen is ever empty and her
question never shows before "Hello.". A breath of 650 ms between sentences and 200 ms before she
listens. Between two recorded sentences the breath is what she hears: the
wait is shortened by the silence at the end of the first recording and at
the start of the next, measured once per recording, and never below none. The answers, the Wi-Fi
list and the box arrive together with the listening line, once she has
finished asking the screen's question, and stay through a re-ask until she
leaves the screen. A tapped or spoken answer
fills its chip, which glides into her reply bubble, shown over where the
answers were once they have faded, so the bubble takes no room of its own;
it rests, and fades before Grace goes on: 250 ms to fill, gone at 1.35 s and
moved on at 1.7 s (1 s and 1.35 s with no chip). Grace's reply stays on the
screen it answers: "Good." is said under "Can you hear me all right?" and
"Any time, just tell me…" on the reading check, each in the question's
place, which holds the question until the reply replaces it; the answers,
box, list and sample writing go as the reply appears, and the next screen
opens with its own words. A short re-ask on the same screen, a change of
voice, and going Back open the next screen as before. Moving with no answer to
show (Back, a typed box) waits 250 ms. Twenty seconds of quiet brings a
shorter question, twice at most: first "Take your time." and the short
question, then what else she can do ("You can also type it." in a box,
"You can also tap an answer." where there are answers) and the short
question again. A waiting screen (turning Wi‑Fi on, looking for networks)
moves on by itself 1.8 s after her line, or 3.5 s after it is shown with
her voice off; it never asks again or answers
"Sorry, I didn't catch that".

Asking her to say that again, slow down, speed up or help repeats only
the short question after her reply, never her lead-in; saying it again
is never taken as an answer such as Try again. Back, Skip, Voice on and
off, pace and help work on every screen, as the buttons at the top do,
and compete with the screen's answers: of everything she said, the
answer or command she said last wins, the longer of two that start
together, and on a tie the screen's own answer. A long stretch of talk,
twelve words or more, that does not start with an answer is taken as
someone else in the room: on screens without a box Grace keeps listening
and says nothing. A network is heard by its letters and digits whatever
falls between them, so "boom boom room" is boomboomroom. On a number
screen the digits show in the box as she says them. A box's placeholder
names what goes in it. Asking for quiet on the
volume step goes on to the writing with her words on the screen. A
name step does not take "no", "um", "I don't know" or "hey Grace" as a
name. Grace never recaps a change she can see has just happened: after
the writing step she says only what can still be changed, and reaching
the largest size with Bigger says it is the largest size and that she
can read things out loud or speak louder or slower.

The top right says only Voice, with its switch. Voice off is a text
conversation: Grace neither speaks nor listens, each sentence stays up for
about as long as she would take to say it, and the answers are tapped.
In the listening line's place a grey line says only that her voice is off
and how to answer: "Voice is off. Tap your answers." where she taps an
answer or her Wi‑Fi, and "Voice is off. Type your answer." where she types
in a box. The line follows the switch at once, every time it is flipped.
Asked to stay quiet, she says to tap Voice at the top to talk again.
Switching it mid-sentence keeps her on the same screen and sentence;
switched back on once she has asked, she listens at once and does not ask
again aloud. A
question about hearing her becomes the question about turning her voice on.
Answering it, keeping her voice off, or skipping it all count as answering
the question about hearing her, which then never comes back unless she goes
Back to it. Only if her voice was off from the start and comes on for the
first time after Get comfortable does the next answer that moves to a new
question first check the volume once, then go where it was going; never
over a Wi‑Fi join or its result, which stays on its own Wi‑Fi step. The volume moves 20 at a time between 20 and 100,
and the text size and pace a size at a time within Settings' own choices.

The Wi‑Fi password is one box that her spoken letters and her typing both
fill, and she can edit it with the keyboard at any time. It shows the
password as she types or says it, so she can check it against the sticker;
Hide beside it covers it and Show brings it back, without closing the
keyboard. When the keyboard opens over any of set-up's boxes, only the box
and its listening line rise, until the box sits 40 px above the keyboard;
Grace's words never move.

There is no read-back. A name or a spoken Wi‑Fi password goes on the moment
it is finished: her name to Working together, the password straight to
joining. A mobile number or the texted code never goes by itself: the
digits build up in the box as she says them, through any pause or restart
of listening; the microphone stays open for the whole number, and only
something Grace has to say or a new screen starts a new turn, so no digit
said between pauses is lost, "delete" takes the last one off and "start over" clears them,
and only "done" or Done sends them, once all ten or six are there; before
that Grace says how many it needs, and a pause only reminds her to say
done. The number goes straight to a text, the code to her account, which is
then ready; while either is on its way Done shows it is working and the
box holds still. While the tablet cannot send texts, Grace says so without
blaming the number, puts the account off to later and goes on to About
you. Words with a day, a
time or a number in them, or more than three words, are not taken as a
name. Set-up asks for no
membership card: the subscription comes with the tablet. A mistake is put right on the screen that
follows: a second "I didn't get a text" goes back to the number, still filled
in, to check it.

Skip is a way out, not an answer: on every screen that can be put off,
except where an answer already puts it off, it is its own button in the
bottom-right corner, 64 px from the side and 48 px from the bottom, shown
with the answers and faded on a reply. Saying "skip" works the same. Skip
leaves the whole step, from whichever of its screens she is on, to the next
step's first screen, or Home after the last: on Meet Grace and on the
questions about hearing her it goes past the reading check too, to Get
connected, and counts as answering the question about hearing her. A side
trip off a step keeps its own way back. Back,
Voice (a small switch inside its pill), Skip, Hide and the ways out are
outlined: no fill or shadow and a thin primary edge. Every icon on a button is
28 px, 12 px from its word, measured to the drawn stroke, not the icon's box. Only the
one step forward (Done) is solid primary, and it is never switched off: Done
with an empty box keeps the box open for typing and Grace says briefly
"Type it in the box first, then tap Done." before asking again. Where the
answer is typed or picked from the Wi-Fi list, every other answer is a way
out ("I don't know it", "I don't have a mobile", "I didn't get a text",
Wi-Fi's "I don't know"): a pill with no icon in the bottom-right corner
just before Skip, 16 px from it, and no answer chips show there. On other
steps the answers stay answer chips. A step that can be skipped shows no
"Not now" answer; Skip stands for it and saying "not now" still works.
Hide is a 64 px pill between the password box and Done. The list shows a page of
three networks at a time, with no arrows or scrollbar, and keeps a full
page's height on a short last page. When there are more, a line 16 px
under the list spans it edge to edge: "Previous" at its left,
"Page N of M" centred and "Next" at its right, white like the networks.
Each keeps its place on every page and is hidden where there is nowhere to
go, so nothing moves between pages. Her orb only introduces
her: it shows while she says "Hello. I'm Grace. I'm going to help you set
up your tablet." and on Home, and nowhere else. On her first screen it is
168 px, in the middle of the body under her words, and goes when the
introduction ends, so her words never move. Until her voice starts on a screen, the
heading shows the first sentence she will say there, never the resting
question, unless she is coming back to a question already asked or answering
briefly. The answers come only once she has asked: of a spoken question, only the sentences from the first
one that ends in "?" count as asking, and the lines before it show nothing to
answer. The sample writing comes with "Here's how writing looks on your
tablet." and stays for "Is this easy to read?" and for "This is the largest
size." or "This is the smallest size."; it never shows with "Good." or
anything earlier, and leaves with her answer. When she answers, the line
she last said is cleared, so her words stay what was on the screen until
her reply replaces them, and her opening words never show while a reply is
pending.

Every set-up screen is three rows: the upper nav (Back, a progress bar a
fixed 440 px wide, Voice), the body, and the lower nav (the corner's ways
out and Skip, its bottom edge 48 px from the screen's), each its own height
so the body never meets either. Bigger grows the nav buttons' words, never
the progress bar. The bar counts the hearing check, with Louder and
Softer, as part of Meet Grace and moves on when "Is this easy to read?"
begins. On Google's sign-in the listening line sits right under her
words. Grace's words sit in one place on every screen, the body
starting 88 px under the upper nav (that room gives way only when the text
is bigger than normal, so nothing overlaps; at normal size it holds), and
nothing slides: what arrives fades
in, opacity only, over 450 ms. At the bottom of the body is the answers'
one place: the listening line, and 16 px under it the answer chips. That
row keeps its room from her first word, hidden until the answers come, so
nothing shifts when they appear. What the question is about (the sample
writing, the box with its buttons, the Wi‑Fi list) sits centred between her
words and the answers' place. Where the answer is the Wi‑Fi list or a box,
the listening line sits right above it and the answers' row takes no room.
The Wi‑Fi rows have no chevron, their names in semibold, and "Page 1 of 2"
reads in the listening line's style between white Previous and Next. Every answer, box and button is
64 px tall, and every answer chip has the same edge as Back, Voice and
Skip: primary at 25 %, 2 px, solid. While her voice is on and it is her
turn to answer, the listening line shows in dark ink, medium weight: the
first time, "I'm listening. Say an answer, or tap one." ("Say it, or type
it." on a box, "Say its name, or tap it." on the Wi‑Fi list), and after
that "I'm listening." alone; the Wi‑Fi password's box always reads "I'm
listening. Say each letter or number. Say "capital A" for a capital A.",
on screen only. The
grey voice-off line sits where the listening line would. The progress bar
narrows beside Google's sheet so Voice stays in view. Beside it five dots 3 px wide breathe in a
wave even while she is quiet, and rise with her voice. With no microphone
her voice stays on and the line still shows. Working together has no such
line.

```quint
type SetupNode = AtMeet | AtMeetMore | AtHear | AtHearAgain | AtSoundOff | AtHearLater | AtReading | AtReadingAgain |
  AtWifi | AtWifiOff | AtWifiLooking | AtWifiNone | AtWifiHelp | AtPassword | AtWifiWrong | AtWifiFar |
  AtPhone | AtCode | AtPlan | AtEmail | AtEmailSignIn | AtName |
  AtTogether | AtHome
pure def stageOfNode(n: SetupNode): SetupStage =
  if (n == AtMeet or n == AtMeetMore) MeetStep
  else if (Set(AtHear, AtHearAgain, AtSoundOff, AtHearLater, AtReading, AtReadingAgain).contains(n)) ComfortStep
  else if (Set(AtWifi, AtWifiOff, AtWifiLooking, AtWifiNone, AtWifiHelp, AtPassword, AtWifiWrong, AtWifiFar).contains(n)) WifiStep
  else if (Set(AtPhone, AtCode, AtPlan).contains(n)) AccountStep
  else if (n == AtEmail or n == AtEmailSignIn) EmailStep
  else if (n == AtName) NameStep
  else if (n == AtTogether) TogetherStep
  else HandOverStep
pure def asksAboutHearing(n: SetupNode): bool = Set(AtMeet, AtMeetMore, AtHear, AtHearAgain).contains(n)
pure def sideTrip(n: SetupNode): bool = n == AtHearLater
pure def movesOnByItself(n: SetupNode): bool = n == AtWifiOff or n == AtWifiLooking
pure def nodeShown(n: SetupNode, voiceOn: bool): SetupNode = if (not(voiceOn) and asksAboutHearing(n)) AtSoundOff else n
pure def checksVolumeFirst(target: SetupNode, here: SetupNode, voiceOn: bool, heard: bool, setsVoice: bool, joining: bool): bool =
  voiceOn and not(setsVoice) and not(joining) and not(heard) and not(asksAboutHearing(target)) and target != AtHome and
    not(sideTrip(target)) and target != AtSoundOff and target != here
pure def listensOn(n: SetupNode, voiceOn: bool): bool = voiceOn and n != AtHome and not(movesOnByItself(n))
pure def skipChipShown(canPutOff: bool, anAnswerPutsOff: bool): bool = canPutOff and not(anAnswerPutsOff)
pure val quietestVolume: int = 20
pure val loudestVolume: int = 100
pure def volumeAfter(volume: int, by: int): int =
  if (volume + by > loudestVolume) loudestVolume else if (volume + by < quietestVolume) quietestVolume else volume + by
pure def choiceAfter(at: int, by: int, count: int): int = if (at + by >= count) count - 1 else if (at + by < 0) 0 else at + by
pure val sentenceGapMs: int = 650
pure val beforeListeningMs: int = 200
pure def gapBetweenRecordingsMs(tailMs: int, leadMs: int): int =
  if (sentenceGapMs - tailMs - leadMs > 0) sentenceGapMs - tailMs - leadMs else 0
pure val answerFillMs: int = 250
pure def answerLeavesMs(chip: bool): int = if (chip) 1350 else 1000
pure def answerMovesMs(chip: bool): int = if (chip) 1700 else 1350
pure val quietMoveMs: int = 250
pure val nudgeAfterMs: int = 20000
pure val nudgeLimit: int = 2
pure val waitingScreenMs: int = 1800
pure val quietWaitingScreenMs: int = 3500
pure val accountReadyMs: int = 30000
pure val accountSlowMs: int = 10000
pure def readingMs(words: int, pacePercent: int): int = 500 + words * 40000 / (if (pacePercent > 0) pacePercent else 100)
pure val volumeValues: Set[int] = Set(0, 20, 40, 60, 80, 100, 120)
pure val byValues: Set[int] = Set(-20, 20, -1, 1)
pure def lawTheVolumeStaysAudible(volume: int, by: int): bool =
  (volume >= quietestVolume and volume <= loudestVolume) implies
    (volumeAfter(volume, by) >= quietestVolume and volumeAfter(volume, by) <= loudestVolume)
pure def lawVoiceOffNeverAsksWhetherSheHearsOrListens(n: SetupNode): bool =
  not(asksAboutHearing(nodeShown(n, false))) and not(listensOn(n, false))
pure def lawTheVolumeCheckLeadsOnwardOnly(target: SetupNode, here: SetupNode, heard: bool, setsVoice: bool, joining: bool): bool =
  checksVolumeFirst(target, here, true, heard, setsVoice, joining) implies
    (not(asksAboutHearing(target)) and not(sideTrip(target)) and target != here and not(heard) and not(joining))
pure def lawSkipIsNeverOfferedTwice(canPutOff: bool, anAnswerPutsOff: bool): bool =
  skipChipShown(canPutOff, anAnswerPutsOff) implies not(anAnswerPutsOff)
```

### Every step but Meet Grace can be put off, at a stated cost, and is offered again in one place

Not now on Wi-Fi, or "I don't have Wi‑Fi", puts off the Grace account and
Email and calendar with it, since both need the internet, and moves on to
About you: Grace says that without Wi‑Fi she can't make her account and she
can't use Grace yet, and that they can get online later. Not now on
the Grace account moves on to Email and
calendar: Grace cannot help until the account is set up, and set-up waits
on Home at the end, where Carry on setting up finishes it once she can.
Not now on Email and calendar means Grace cannot read her email or
appointments yet; Settings offers it again. Not now on About you means
Grace greets her without a name, which can be given later in Settings. On
Get comfortable, the live preview is undone, the current setting stays, and
Settings has the same choice. On Working together, she learns it later
in Grace's own window, where it still works; while set-up cannot listen
Not now is the only way on from it. Not now on Working together reaches
the hand-over as answering it does, with no line of its own. Home's welcome
tells her to say Hey Grace only when she has not already been told on
Working together: after Hey Grace was heard, or told with the voice off, it
leaves that line out. Meet Grace has only Next.

```quint
type SkipCost = NeedsInternet | GraceCannotHelp | NoEmailYet | GreetsWithoutName | KeepsCurrentSetting | LearnsLater | NotSkippable
type OfferedAgain = OnTheAccountStep | CarryOnSettingUp | InSettings | InGracesWindow | NotOffered
pure def skipCost(st: SetupStage): SkipCost =
  if (st == WifiStep) NeedsInternet else if (st == AccountStep) GraceCannotHelp
  else if (st == EmailStep) NoEmailYet else if (st == NameStep) GreetsWithoutName
  else if (st == ComfortStep) KeepsCurrentSetting
  else if (st == TogetherStep) LearnsLater else NotSkippable
pure def offeredAgain(st: SetupStage): OfferedAgain =
  if (st == WifiStep) OnTheAccountStep else if (st == AccountStep) CarryOnSettingUp
  else if (st == EmailStep or st == NameStep or st == ComfortStep) InSettings
  else if (st == TogetherStep) InGracesWindow else NotOffered
pure def canSkip(s: Setup, st: SetupStage): bool =
  s.phase == Answering and not(s.googleOpen) and st == s.progress.step and skipCost(st) != NotSkippable
pure def skip(s: Setup, st: SetupStage): Setup = moveOn(st, s, false)
pure def accountPutOff(s: Setup): bool = outcomeOf(s.progress, AccountStep) == PutOff
pure def lawEveryPutOffStepIsOfferedAgain(st: SetupStage): bool =
  (skipCost(st) == NotSkippable) == (offeredAgain(st) == NotOffered)
```

### Set-up passes the Grace account only with an account or her Not now

Nothing claims Grace can help before she can think and speak. Going on
past the account step needs an account or her Not now; Back is not passing
it. The account
step says plainly what the Grace account lets Grace do, and Email and
calendar says what connecting lets her do: read her email and calendar to
help her, and send an email, move one to Trash or change an event only when
she says so. An account put off is still missing: it stays put off only
while the cloud account is not usable, and is done the moment it is.

```quint
pure def stepAccountIsPassedOnlyWithAnAccount(before: Setup, after: Setup): bool =
  (before.progress.step == AccountStep and orderOf(after.progress.step) > orderOf(AccountStep)) implies
    (after.facts.cloudUsable or accountPutOff(after))
pure def alwaysPutOffAccountIsStillMissing(s: Setup): bool =
  accountPutOff(s) implies not(s.facts.cloudUsable)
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
pure def emailPutOff(s: Setup): bool = outcomeOf(s.progress, EmailStep) == PutOff
pure def alwaysPutOffEmailIsStillMissing(s: Setup): bool =
  emailPutOff(s) implies not(s.facts.accountConnected)
pure def stepEmailIsDoneOnlyWithAnAccount(before: Setup, after: Setup): bool =
  (outcomeOf(before.progress, EmailStep) != Done and outcomeOf(after.progress, EmailStep) == Done) implies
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

### Set-up is written, and spoken once she is connected and cloud speech is available

Wi-Fi and the steps before it, and the Grace account, are not spoken by
her cloud voice. From Email and calendar on, while set-up shows, the
tablet is online, her Grace account is usable and cloud speech reports it
is available, Grace can speak through cloud speech; otherwise set-up
continues with her bundled Cartesia recordings and on-device listening,
with no Talk/Type dock shown during set-up. An email
account is not needed for her to speak. The hand-over's line is spoken the
same way. Whenever her cloud voice does not speak a line, from the very
first screen, Grace says it in her recorded voice: recordings of her
Cartesia voice bundled with the tablet, one for each sentence, at her
volume and pace, with the same breath between sentences. Every fixed
sentence of set-up has its recording. A sentence that names a network, her
name or her own words has no recording, so it has a nameless wording that
does, and Grace says that instead ("What's the Wi-Fi password?" for "What's
the password for Smith Family?"), while the screen still shows it as
written. A build in which any sentence set-up can speak has neither is
refused, so new words reach the tablet only with her recording. The
tablet's own voice is only a safety net, saying the same words when a
recording fails to play; a tablet without one leaves the line written.
Every line can still be answered by tapping.

```quint
pure def speaks(f: SetupFacts): bool = f.online and f.cloudUsable and f.speechAvailable
pure def readsAloud(s: Setup): bool =
  showsSetUp(s) and speaks(s.facts) and orderOf(s.progress.step) > orderOf(AccountStep)
pure def speaksOnDevice(s: Setup): bool = showsSetUp(s) and not(readsAloud(s)) and not(s.googleOpen)
```

### Set-up listens only after saying where her voice goes

The first line Grace speaks with her cloud voice starts with one sentence
saying that while the microphone is on her voice goes to Grace's cloud to
be understood. Once that line has been spoken, set-up keeps that it was
said, for this and every later run, and listens on every step it reads
aloud; before that it does not send her voice to the cloud. While the
tablet's own voice speaks set-up, through Working together, set-up listens
with the tablet's own speech recognition, which keeps her voice on the
tablet, so it needs no such sentence; a tablet without on-device
recognition does not listen then. A heard reply acts exactly as tapping the answer it names:
the words of an offered answer answer the step, and "Not now" puts it off
at the same stated cost. Working together is answered by her first heard
words, which also needs microphone permission: Grace holds it as the
tablet's device owner, and on a tablet she does not manage the system asks
for it; otherwise Not now is the way on. Words that name no answer change
nothing: Grace says the line once more and then waits for a tap.

```quint
pure def hearsOnDevice(s: Setup): bool = speaksOnDevice(s) and orderOf(s.progress.step) <= orderOf(TogetherStep)
pure def listens(s: Setup): bool = (readsAloud(s) and s.voiceTold) or hearsOnDevice(s)
pure def canToldWhereVoiceGoes(s: Setup): bool = readsAloud(s) and not(s.voiceTold)
pure def toldWhereVoiceGoes(s: Setup): Setup = { ...s, voiceTold: true }
pure def canHearAnswer(s: Setup, st: SetupStage): bool =
  listens(s) and s.phase == Answering and not(s.googleOpen) and st == s.progress.step and answerable(st)
pure def hearAnswer(s: Setup, st: SetupStage): Setup = moveOn(st, s, true)
pure def canHearNotNow(s: Setup, st: SetupStage): bool = listens(s) and canSkip(s, st)
pure def hearNotNow(s: Setup, st: SetupStage): Setup = skip(s, st)
pure def stepSetUpHearsOnlyAfterSayingWhereHerVoiceGoes(before: Setup, via: str, after: Setup): bool =
  (via == "hearAnswer" or via == "hearNotNow") implies ((before.voiceTold and readsAloud(before)) or hearsOnDevice(before))
pure def stepTalkIsTriedOnlyWhileGraceSpeaks(before: Setup, via: str, after: Setup): bool =
  (before.progress.step == TogetherStep and after.progress.step != TogetherStep and outcomeOf(after.progress, TogetherStep) == Done) implies
    (via == "hearAnswer" and listens(before))
pure def stepVoiceToldIsKept(before: Setup, after: Setup): bool = before.voiceTold implies after.voiceTold
```

### Google's sign-in opens over Email and calendar, and Back or Not now leaves it

On Email and calendar, once she chooses Google while the tablet is online,
and her Grace account is not yet made, Grace opens Chrome's side sheet
beside set-up straight on Google's own sign-in page, as "Google sign-in
stays with the surface that started it" says. Google's web sign-in makes
her Grace account, then Google asks her to connect her email and calendar
with the permissions Grace's own connection asks for, and the sheet closes
on its own with the tablet signed in; no page of Grace's comes in between.
While the sheet is open, set-up's Back, progress and voice row, its
question and her Google answer sit in the part of the screen beside it,
with Skip in the corner as on every other screen: Skip closes the sheet and
puts Email and calendar off, and saying "later" or "not now" does the same,
with no Do this later button; Grace then says she can add her email and
calendar any time in Settings. Email and calendar passes once the account is reported connected.
If she comes back signed in without connecting them, Grace opens the side
sheet again straight on Google's consent to them. Set-up shows
nothing borrowed from Settings. The moment she chooses Google, Grace starts
opening the sheet and says only "I'll open Google's sign-in now.". While
the sheet is open set-up keeps to the half of the screen beside it and shows
only "Type your email, then tap Next", with no answers and nothing turning. She does every tap and all the
typing there, however long Google's pages take. While it is open, set-up says
no new line, never prompts her again, never opens it a second time, and takes
no other answer; a sign-in still in progress is never a failure. It closes in
one of three ways, and set-up says one reply for each. Handed back, set-up
fills the screen again at once and shows "One moment…" turning while it
waits for her account; after ten seconds it shows that this is taking
longer than usual, and it never waits silently. Signed in and connected: "That worked. Your
email and calendar are connected.", and Email and calendar passes. When
her Grace account has a clear first name from Google, one word of letters
that is not the start of her email address, Grace says "Your email and
calendar are here. Nice to meet you," and that name, keeps it as her name
and goes on to Working together; otherwise she asks her name. Closed
by her, with the sheet's close button or Android's Back, is her choice and
not an error: Grace asks only "Would you like to try again, or do this
later?" and offers Try again and Do this later. Handed back after Google's
sign-in failed: Grace says something went wrong and nothing was connected,
and offers the same two. While the tablet is offline she says that Google
needs the internet.

```quint
pure def canOpenGoogle(s: Setup): bool =
  s.phase == Answering and s.progress.step == EmailStep and not(s.googleOpen) and s.facts.online and
    (s.facts.cloudUsable or mayBeginDeviceSignIn(s.graceAccount))
pure def openGoogle(s: Setup): Setup = { ...s, googleOpen: true }
pure def canGoogleReturned(s: Setup): bool = s.googleOpen
pure def googleReturned(s: Setup): Setup = { ...s, googleOpen: false }
pure def canGoogleLeft(s: Setup): bool = s.googleOpen
pure def googleLeft(s: Setup): Setup =
  val closed = { ...s, googleOpen: false }
  if (canSkip(closed, EmailStep)) skip(closed, EmailStep) else closed
pure def speaksNow(s: Setup): bool = readsAloud(s) and not(s.googleOpen)
pure def stepGoogleOpensOnlyOverEmailAndCalendar(before: Setup, via: str, after: Setup): bool =
  (after.googleOpen and not(before.googleOpen)) implies (via == "openGoogle" and before.progress.step == EmailStep)
pure def stepNothingElseAnswersWhileGoogleIsOpen(before: Setup, via: str, after: Setup): bool =
  before.googleOpen implies not(via == "answer" or via == "skip" or via == "hearAnswer" or via == "hearNotNow")
pure def stepLeavingGoogleMovesOnFromEmailAndCalendar(before: Setup, via: str, after: Setup): bool =
  (via == "googleLeft" and before.phase == Answering and before.progress.step == EmailStep) implies
    (not(after.googleOpen) and orderOf(after.progress.step) > orderOf(EmailStep) and outcomeOf(after.progress, EmailStep) == PutOff)
```

### Every step before the current one is answered, put off or already true

Resuming never repeats a finished step, and no step ahead is settled early.

```quint
pure def alwaysEarlierStepsAreSettled(s: Setup): bool =
  allSetupSteps.every(st =>
    if (orderOf(st) < orderOf(s.progress.step)) outcomeOf(s.progress, st) != Pending
    else outcomeOf(s.progress, st) == Pending)
```

### Leaving mid-way resumes at the same step

While set-up shows, it fills the screen: the rail, Home's cards and
Settings are out of reach, Grace's window opens only for Working together,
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
answers, puts off, carries on or retries a failed save whenever she can,
goes Back only so many times, returns from Google's sign-in whenever it is
open, and the store acknowledges a request it is given, unless Grace stops
being able to think on the way. Set-up counts each Back, so a run that
goes Back for ever is not one she keeps going on. Nothing promises the
internet, the account or the cloud, so this is the only end set-up can
promise.

```quint
pure val fair_answer = "strong"
pure val fair_skip = "strong"
pure val fair_googleReturned = "strong"
pure val fair_resume = "strong"
pure val fair_retryEnd = "strong"
pure val fair_endSaved = "strong"
pure def leadsToSetUpEnds(s: Setup, later: Setup): bool =
  (s.phase != Unstarted and graceThinks(s.facts)) implies (later.phase == Ended or not(graceThinks(later.facts)))
```

### Each run of set-up ends exactly once, on the store's current acknowledgement

The end is kept only when the store acknowledges the current request. Then,
and only then, set-up hands over: Grace's window opens on the ordinary
conversation, where "What would you like to do?" starts her first chat
with Grace. A failed save says so and offers Retry; an acknowledgement for an
earlier request is refused. Each request carries its own token, and tokens
only count up. Saving, a failed save and the end all stand at the
hand-over, which is never a question. Once ended, set-up stays ended until
she chooses Run set-up again in Settings, which starts a new run at Meet
Grace, keeping the host's facts. A run started again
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
  { ...s, phase: Answering, wentAway: false, progress: settledProgress({ step: MeetStep, outcomes: Map() }, s.facts) }
pure def stepEachRunEndsOnce(before: Setup, after: Setup, out: List[SetupEffect]): bool =
  ((before.phase == Ended and after.phase != Ended) implies
    (after.phase == Answering and orderOf(after.progress.step) <= orderOf(ComfortStep))) and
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

A finished set-up, a failed save, a put-off account, set-up carrying on with
email put off, a put-off Wi-Fi step, a resumed set-up, Hey Grace tried aloud,
a step heard after the voice line, Google's sign-in open over set-up, and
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
pure val weight_back = 16
pure val weight_toldWhereVoiceGoes = 16
pure val weight_hearAnswer = 64
pure val weight_hearNotNow = 32
pure val weight_openGoogle = 16
pure val weight_googleReturned = 16
pure val weight_googleLeft = 16
pure def sometimesFinished(s: Setup): bool = s.phase == Ended
pure def sometimesSaveFailed(s: Setup): bool = s.phase == EndFailed
pure def sometimesAccountPutOff(s: Setup): bool = accountPutOff(s) and orderOf(s.progress.step) > orderOf(AccountStep)
pure def sometimesCarriesOnWithoutEmail(s: Setup): bool =
  emailPutOff(s) and not(s.facts.accountConnected) and orderOf(s.progress.step) > orderOf(EmailStep)
pure def sometimesWifiPutOff(s: Setup): bool = outcomeOf(s.progress, WifiStep) == PutOff
pure def sometimesResumed(s: Setup): bool = s.phase == Answering and s.wentAway and orderOf(s.progress.step) > orderOf(AccountStep)
pure def sometimesTalkTriedAloud(s: Setup): bool = outcomeOf(s.progress, TogetherStep) == Done
pure def sometimesGoogleSignInOpen(s: Setup): bool = s.googleOpen
pure def sometimesAnsweredByVoice(s: Setup): bool = s.voiceTold and s.phase == Answering and orderOf(s.progress.step) > orderOf(EmailStep)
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
separate law. A tablet asking to sign in is confirmed only by the person:
by her own choice, or by finishing the Google sign-in that the tablet's
request itself started in that browser tab, as "Google sign-in stays with
the surface that started it" says; either way while a web account is
signed in, and the confirmation holds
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
type GraceMember = { accountId: str, email: str, name: str, plan: GracePlan }
type TabletAccountDetails = TabletAccountUnavailable | TabletSignInRejected | TabletAccountKnown(GraceMember)
type TabletMailAuthority = { accountId: str, leaseVersion: str }
type MailLeaseUpgradePhase = LeaseUpgradeNotRequired | LeaseUpgradeRequired | LeaseUpgradeSignInPending | LeaseUpgradeAcknowledgmentPending | LeaseMailReady(TabletMailAuthority)
type GraceAccount = CheckingAccount | GraceDeviceSignedOut({ emailCode: bool }) | GraceDeviceSignInNeedsCleanup | GraceDeviceSignedIn({ mailLeaseUpgrade: MailLeaseUpgradePhase, details: TabletAccountDetails }) | GraceSignedOut({ google: bool, emailCode: bool, smsCode: bool }) | AccountUnavailable | GraceSignedIn(GraceMember)
pure def tabletAccount(lease: MailLeaseUpgradePhase, details: TabletAccountDetails): GraceAccount =
  GraceDeviceSignedIn({ mailLeaseUpgrade: lease, details: details })
pure val signedInTablet: GraceAccount = tabletAccount(LeaseUpgradeNotRequired, TabletAccountUnavailable)
pure def accountDetails(account: GraceAccount): TabletAccountDetails = match account {
  | GraceSignedIn(info) => TabletAccountKnown({ accountId: info.accountId, email: info.email, name: info.name, plan: info.plan })
  | GraceDeviceSignedIn(tablet) => tablet.details
  | _ => TabletAccountUnavailable
}
pure def accountName(account: GraceAccount): str =
  val details = accountDetails(account)
  match details {
    | TabletAccountKnown(info) => info.name
    | _ => ""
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
  mayCheckAccountAgain(AccountUnavailable) and mayCheckAccountAgain(GraceSignedIn({ accountId: accountId, email: email, name: "", plan: planNotRead }))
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
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanNone, 0, true, false) })),
  tabletAccount(LeaseMailReady({ accountId: "other", leaseVersion: "second" }), TabletAccountKnown({ accountId: "other", email: "other@example.com", name: "", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletSignInRejected),
  GraceSignedOut({ google: true, emailCode: true, smsCode: false }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanNone, 0, true, false) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanUnpaid, 0, false, true) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanEnded, 1000, true, true) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanNone, 0, false, false) }),
  GraceSignedIn({ accountId: "known", email: "person@example.com", name: "", plan: planNotRead }),
  GraceSignedIn({ accountId: "other", email: "", name: "", plan: planWith(PlanIncluded, 0, false, false) }),
  GraceSignedIn({ accountId: "other", email: "", name: "", plan: planWith(PlanPaymentDue, 1500, false, true) }),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: planWith(PlanEnded, 0, true, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: planWith(PlanUnpaid, 0, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: planWith(PlanStarting, 0, false, true) })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: { ...planWith(PlanIncluded, 2000, false, true), paymentFailed: true } })),
  tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: { ...planWith(PlanNone, 0, true, false), usable: true } }))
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
  val returning = GraceSignedIn({ accountId: accountId, email: email, name: "", plan: planWith(PlanEnded, 0, true, true) })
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
    offersPaymentStep(tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: plan })), ChangeCard)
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

Sign in with Google on the tablet, from set-up or from Account settings,
opens the Cloud's own Google sign-in in Chrome's side sheet beside Grace,
carrying the tablet's own sign-in request. There she signs in with Google,
which makes her Grace account, and the Cloud hands the tablet's code straight
back to Grace, with no page of Grace's own in between and no web session left
in the browser. Her Google account is
never added to Android, so a work account cannot ask the tablet for a screen
lock. She connects her email and calendar on Grace's account page in the side
sheet, with Google's own consent for the permissions Grace's own connection
asks for, which the service keeps exactly as it keeps that connection; this
is a second Google screen until Google's sign-in can ask for those
permissions itself. Grace checks its own session when the sheet closes.
The sheet never shows a page of Grace's own: no Settings, no account page,
no question and no button. The tablet is approved only after a Google
sign-in this same request started, and only on its verified return with its
own state. Should the account page be given a tablet's request, it goes
straight to Google's sign-in, then to Google's consent for email and calendar
when they are not connected yet, then approves the tablet and hands back to
it. Opened by a signed-in tablet to connect email
and calendar, it goes straight to Google's sign-in, then to Google's consent,
and then hands back. Before any hand-back the page ends the web session that
the visit used, on the service as well as in the browser, so nothing in the
browser stays signed in to Grace for the next sign-in.
Anything else, such as Google's sign-in failing, an account Grace cannot
check, or an approval the service refuses, hands straight back to the
tablet, which then offers Try again or Do this later. The hand-back names
the tablet's own app, so the browser gives it to Grace rather than opening
it as a page. Closing the sheet or finding no
browser to show it leaves the person in Grace. The tablet never runs Google's web sign-in inside Grace and never
uses Android's account picker to sign in. Sign-in started on the public web
page uses Google's web flow and returns to Grace on the web; the sheet's
return to the tablet still requires her explicit confirmation and a verified
return.

```quint
type GoogleSignInEntry = TabletGoogleEntry | WebGoogleEntry
type GoogleSignInSurface = AndroidGooglePicker | ChromeSignInSheet | BrowserGoogleFlow
pure def mayStartGoogleSignIn(entry: GoogleSignInEntry, surface: GoogleSignInSurface, account: GraceAccount): bool =
  match entry {
    | TabletGoogleEntry => surface == ChromeSignInSheet and mayBeginDeviceSignIn(account)
    | WebGoogleEntry => surface == BrowserGoogleFlow and (match account {
        | GraceSignedOut(providers) => providers.google
        | _ => false
      })
  }
pure def lawGoogleSignInCannotChangeEntry(account: GraceAccount): bool =
  not(mayStartGoogleSignIn(TabletGoogleEntry, BrowserGoogleFlow, account)) and
  not(mayStartGoogleSignIn(TabletGoogleEntry, AndroidGooglePicker, account)) and
  not(mayStartGoogleSignIn(WebGoogleEntry, AndroidGooglePicker, account)) and
  not(mayStartGoogleSignIn(WebGoogleEntry, ChromeSignInSheet, account))
type TabletWebStep = NoTabletWebStep | TabletWebSignIn | TabletWebConsent
type TabletWebNext = StayOnPage | StartGoogleSignIn | StartGoogleConsent | ApproveTablet | ReturnToTablet
pure def googleConsentNeeded(link: GoogleLink): bool = match link {
  | GoogleLinkReady => true
  | _ => false
}
pure def tabletWebNext(account: GraceAccount, link: GoogleLink, asked: bool, connectAsked: bool, at: TabletWebStep): TabletWebNext =
  match account {
    | GraceSignedOut(providers) => if ((asked or connectAsked) and providers.google and at == NoTabletWebStep) StartGoogleSignIn else ReturnToTablet
    | GraceSignedIn(_) =>
        if (asked and at == NoTabletWebStep) StartGoogleSignIn
        else if (at == TabletWebSignIn and googleConsentNeeded(link)) StartGoogleConsent
        else if (asked and at != NoTabletWebStep) ApproveTablet
        else if (connectAsked and at == NoTabletWebStep and googleConsentNeeded(link)) StartGoogleConsent
        else ReturnToTablet
    | _ => ReturnToTablet
  }
pure def nextTabletWebStep(chosen: TabletWebNext, at: TabletWebStep): TabletWebStep = match chosen {
  | StartGoogleSignIn => TabletWebSignIn
  | StartGoogleConsent => TabletWebConsent
  | ApproveTablet => NoTabletWebStep
  | ReturnToTablet => NoTabletWebStep
  | StayOnPage => at
}
pure def lawTheTabletIsApprovedOnlyAfterItsOwnSignIn(account: GraceAccount, link: GoogleLink, asked: bool, connectAsked: bool): bool =
  tabletWebNext(account, link, asked, connectAsked, NoTabletWebStep) != ApproveTablet
pure def lawNoGoogleScreenWithoutAnAccountToTouch(link: GoogleLink, asked: bool, connectAsked: bool, at: TabletWebStep): bool =
  tabletWebNext(CheckingAccount, link, asked, connectAsked, at) == ReturnToTablet and
  tabletWebNext(AccountUnavailable, link, asked, connectAsked, at) == ReturnToTablet
pure def lawATabletVisitNeverStaysOnGracesPage(account: GraceAccount, link: GoogleLink, asked: bool, connectAsked: bool, at: TabletWebStep): bool =
  tabletWebNext(account, link, asked, connectAsked, at) != StayOnPage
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
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "", name: "", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "other", leaseVersion: "first" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "" }), TabletAccountKnown({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanActive, 2000, false, true) })),
  tabletAccount(LeaseMailReady({ accountId: "known", leaseVersion: "first" }), TabletAccountUnavailable),
  tabletAccount(LeaseUpgradeRequired, TabletAccountKnown({ accountId: "known", email: "person@example.com", name: "", plan: planWith(PlanActive, 2000, false, true) })),
  GraceSignedIn({ accountId: "", email: "", name: "", plan: planNotRead })))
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
  val held = tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: plan }))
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
  val held = tabletAccount(LeaseUpgradeNotRequired, TabletAccountKnown({ accountId: "known", email: "", name: "", plan: planFrom(billing) }))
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
pure val graceAccountOpenAccountPageCall: NativeCall = { plugin: "GraceAccount", method: "openAccountPage", does: "", as: "", platforms: Set(Android), permissions: Set(Network), machine: reflected }
pure val graceAccountSignOutCall: NativeCall = { plugin: "GraceAccount", method: "signOut", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountCleanupLegacyCall: NativeCall = { plugin: "GraceAccount", method: "cleanupLegacySignIn", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Keychain), machine: reflected }
pure val graceAccountConnectGoogleCall: NativeCall = { plugin: "GraceAccount", method: "connectGoogle", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountCloseGoogleCall: NativeCall = { plugin: "GraceAccount", method: "closeGoogle", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceAccountDisconnectGoogleCall: NativeCall = { plugin: "GraceAccount", method: "disconnectGoogle", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountSendSignInCodeCall: NativeCall = { plugin: "GraceAccount", method: "sendSignInCode", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountVerifySignInCodeCall: NativeCall = { plugin: "GraceAccount", method: "verifySignInCode", does: "reportGraceAccount", as: "", platforms: Set(Android, Desktop), permissions: Set(Network, Keychain), machine: reflected }
pure val graceAccountOpenPaymentPageCall: NativeCall = { plugin: "GraceAccount", method: "openPaymentPage", does: "", as: "", platforms: Set(Android), permissions: Set(Network), machine: reflected }
pure val graceAccountReadGoogleCall: NativeCall = { plugin: "GraceAccount", method: "readGoogle", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountEnclaveRequestCall: NativeCall = { plugin: "GraceAccount", method: "enclaveRequest", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountStartSpeechCall: NativeCall = { plugin: "GraceAccount", method: "startSpeech", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceAccountStopSpeechCall: NativeCall = { plugin: "GraceAccount", method: "stopSpeech", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(Network), machine: reflected }
pure val graceDeviceVoiceStatusCall: NativeCall = { plugin: "GraceDevice", method: "voiceStatus", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceSpeakCall: NativeCall = { plugin: "GraceDevice", method: "speak", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceStopSpeakingCall: NativeCall = { plugin: "GraceDevice", method: "stopSpeaking", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceListenCall: NativeCall = { plugin: "GraceDevice", method: "listen", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceStopListeningCall: NativeCall = { plugin: "GraceDevice", method: "stopListening", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceNoteTapCall: NativeCall = { plugin: "GraceDevice", method: "noteTap", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceClearSpelledCall: NativeCall = { plugin: "GraceDevice", method: "clearSpelled", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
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
