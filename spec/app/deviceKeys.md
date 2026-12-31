# Android Back and Home keys

Grace is the tablet's Home app. Android's hardware Back and the Home key
reach her as window events (`apps/app/README.md`, "Android"). Back is a
cancelable `hardware-back`: the interface consumes it by cancelling it, and
when it does not, Grace dispatches `launcher-home` instead of leaving. Home
pressed while Grace is already in front dispatches `launcher-home`. This library decides what each key means for the
current [shell](./shell.md), [assistant](./assistant.md),
[browser](./browser.md) and [what websites ask](./websiteRequests.md); each
decision is one existing [workspace](./workspace.md) or website requests
event, whose own rules say what else it changes; Back is decided by
`deviceBack`, which leaves a fullscreen video before anything `backAction`
chooses. It also says when a
website's question holds Grace's task, since it is where the workspace and
what websites ask meet; the [workspace](./workspace.md) refuses each held
step.
Reference: the previous application's HardwareBack (NA-1).

## Story: Step back inside Grace before leaving

> As an older adult, I can press Back to undo the last thing that opened,
> one step at a time, and only leave Grace once I am on Home with nothing open.

### Back closes the nearest open thing first and leaves only from a resting Home

Android gives its keyboard and native dialogs the first chance to handle Back.
When Grace receives Back and no website video is fullscreen, which Back
leaves before anything else, and [set-up](./setup.md) is not on screen, which
Back leaves for Home, she first cancels a Clear browsing data confirmation,
declines a visible website question, closes a rail popover, or dismisses the
browser’s address editor, whichever comes first. Where conversation controls
are available, Back next dismisses the chat or website keyboard, then collapses
an expanded Grace window. These controls work on every Home page, the last
one with the Passwords card too. On the native Passwords surface, or while a
password or code box on the website has focus, a retained conversation cannot
consume Back. Back then follows the selected browser tab’s history, or returns Home from another surface, including Settings, keeping the
tabs. On any launcher page other than the main Home cards, Back returns to the
main Home cards in one step, never to the page before. Going Home or
returning to the main cards always lands on a resting Home, so the Back after
it is left unconsumed. The address editor counts only while the Browser surface is shown:
on any other surface it is hidden and Back passes over it. A website's
question counts only while it is presented, which is only while the browser
is shown.

A device that is not ready has nothing of Grace to step back through. While
it is Sleeping, its sleep screen is woken by a tap, and Back leaves nothing
there to step through, so it stays unconsumed rather than waking or changing
the surface hidden beneath. The unconsumed Back then does what it does
anywhere: Grace dispatches `launcher-home`, which a device that is not ready ignores, so the sleep
screen stays. Back is left unconsumed only while the device is not ready,
or on the main Home cards with nothing to dismiss.

```quint
import shell as S from "./shell"
import browser as B from "./browser"
import surface as P from "./surface"
import assistant as A from "./assistant"
import conversation as C from "./conversation"
import interaction as I from "./interaction"
import browserControls as BC from "./browserControls"
import execution as X from "./execution"
import commitment as CM from "./commitment"
import task as T from "./task"
import preferences as R from "./preferences"
import wake as W from "./wake"
import workspace as WS from "./workspace"
import websiteRequests as WR from "./websiteRequests"
import notices as N from "./notices"
type BackAction = CancelClearData | DismissWebsiteRequest | DismissPopover | DismissAddress | DismissKeyboard
  | CollapseGrace | PageBack | GoHome | ShowMainCards | Unconsumed
pure def addressKeyboardOpen(shell: S::Shell, b: B::Browser): bool =
  shell.surface == S::Browser and BC::canControl(b, BC::DismissAddress, BC::BrowserControlUser)
pure def restingAtHome(shell: S::Shell, a: A::Assistant, r: WR::WebsiteRequests): bool =
  shell.surface == S::Home and shell.homePage == S::MainCards and shell.railPopover == S::NoPopover and
  a.keyboard == A::NoKeyboard and a.presentation != A::Expanded and
  r.clearing != WR::ConfirmingClear and not(WR::presented(r).id > 0)
pure def backAction(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests): BackAction =
  val w = workspaceOf(shell, a, b)
  if (shell.readiness != S::Ready) Unconsumed
  else if (r.clearing == WR::ConfirmingClear) CancelClearData
  else if (WR::presented(r).id > 0) DismissWebsiteRequest
  else if (shell.railPopover != S::NoPopover) DismissPopover
  else if (addressKeyboardOpen(shell, b)) DismissAddress
  else if (WS::canInteract(w, I::DismissKeyboard, WS::Person)) DismissKeyboard
  else if (a.presentation == A::Expanded and WS::canInteract(w, I::Resize({ expanded: false }), WS::Person)) CollapseGrace
  else if (shell.surface == S::Browser and B::canGoBack(b)) PageBack
  else if (shell.surface != S::Home) GoHome
  else if (shell.homePage != S::MainCards) ShowMainCards
  else Unconsumed
pure def lawBackLeavesOnlyFromARestingHome(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests): bool =
  backAction(shell, a, b, r) == Unconsumed iff (shell.readiness != S::Ready or restingAtHome(shell, a, r))
pure def lawShellBackRestsAtHome(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests): bool =
  val w = workspaceOf(shell, a, b)
  val home = WS::visit(w, S::Home, WS::Person)
  val cards = WS::chooseHomePage(w, S::MainCards, WS::Person)
  (backAction(shell, a, b, r) == GoHome implies
    backAction(home.device, home.assistant, home.browser, homeRequests(r)) == Unconsumed) and
  (backAction(shell, a, b, r) == ShowMainCards implies
    backAction(cards.device, cards.assistant, cards.browser, r) == Unconsumed)
pure val shellValues = Set(S::initial, S::finishStartup(S::initial, false), S::finishStartup(S::initial, true),
  S::chooseHomePage(S::finishStartup(S::initial, true), S::CallsAndReminders),
  S::chooseHomePage(S::finishStartup(S::initial, true), S::DeliveryAndPasswords),
  S::togglePopover(S::chooseHomePage(S::finishStartup(S::initial, true), S::CallsAndReminders), S::VolumePopover),
  S::togglePopover(S::finishStartup(S::initial, true), S::VolumePopover),
  S::openSurface(S::finishStartup(S::initial, true), S::Browser),
  S::openSurface(S::chooseHomePage(S::finishStartup(S::initial, true), S::CallsAndReminders), S::Browser),
  S::openSurface(S::finishStartup(S::initial, true), S::Calendar),
  S::togglePopover(S::openSurface(S::finishStartup(S::initial, true), S::Browser), S::WifiPopover),
  S::chooseSettingsPage(S::openSurface(S::finishStartup(S::initial, true), S::Browser), S::NetworkSettings),
  S::openSurface(S::finishStartup(S::initial, true), S::Passwords),
  S::sleep(S::finishStartup(S::initial, true)),
  S::sleep(S::openSurface(S::finishStartup(S::initial, true), S::Browser)))
pure val aValues = Set(A::initial, A::open(A::initial, C::ConversationUser),
  A::resize(A::open(A::initial, C::ConversationUser), false, C::ConversationUser),
  A::chooseType(A::open(A::initial, C::ConversationUser), C::ConversationUser),
  A::focusWebsite(A::open(A::initial, C::ConversationUser), C::ConversationUser),
  A::focusWebsite(A::resize(A::open(A::initial, C::ConversationUser), false, C::ConversationUser), C::ConversationUser))
pure val bValues = Set(B::initial, B::navigate(B::initial, "page"),
  B::editAddress(B::initial, ""), B::editAddress(B::navigate(B::initial, "page"), "next"),
  B::goBack(B::navigate(B::initial, "page")), B::openTab(B::navigate(B::initial, "page")))
pure def askedOnTab1(ask: WR::Ask): WR::WebsiteRequests =
  { ...WR::exampleShown, nextId: 2, requests: List({ id: 1, tab: 1, ask: ask }) }
pure val purgingRequests: WR::WebsiteRequests = WR::answerClearBrowsingData(
  WR::requestClearBrowsingData(WR::exampleTwoAsk, WR::WebsitePerson), true, WR::WebsitePerson).state
pure val rValues = Set(WR::initial, WR::exampleShown, WR::exampleTwoAsk, WR::exampleAsking,
  purgingRequests, WR::purgeFinished(purgingRequests, false, WR::WebsiteHost),
  askedOnTab1(WR::SitePermission({ origin: "https://clinic.example", kinds: WR::clinicCamera })),
  askedOnTab1(WR::WebsiteMessage({ dialog: WR::ConfirmMessage })),
  askedOnTab1(WR::WebsiteMessage({ dialog: WR::LeavePageMessage })),
  WR::requestClearBrowsingData(WR::initial, WR::WebsitePerson),
  WR::requestClearBrowsingData(WR::exampleTwoAsk, WR::WebsitePerson),
  askedOnTab1(WR::WebsiteMessage({ dialog: WR::AlertMessage })),
  askedOnTab1(WR::WebsiteMessage({ dialog: WR::PromptMessage })),
  askedOnTab1(WR::DownloadOffer({ fileName: "form.pdf" })), askedOnTab1(WR::clinicForm),
  askedOnTab1(WR::OtherApp({ handoff: WR::RefusedLink, fallback: "" })), askedOnTab1(WR::BlockedSignIn({ provider: "Google" })),
  { ...askedOnTab1(WR::BlockedSignIn({ provider: "Google" })), shown: false })
```

### Back leaves a fullscreen video before anything but a call

While a website's video is fullscreen over Grace on a ready device and no
call holds the screen, Back only leaves fullscreen, by the surface's own
`leaveFullscreen`, and is consumed, whatever else is open: a review, a
Clear browsing data confirmation, a website's question, a popover or the
address editor waits for the next Back. The Back after it is the one the
rules here choose.

```quint
type DeviceBack = LeaveFullscreen | BackDoesNothing | BackLeavesTheCallScreen | BackLeavesSetUp | BackStepsBackInTheReview
  | TakeBackAction({ back: BackAction })
type CallOrSheet = NoCallOrSheet | CallRinging | CallOnItsScreen | SheetShowing | SetUpShowing | ReviewOpen
pure def backLeavesFullscreen(shell: S::Shell, layer: P::PageLayer): bool =
  shell.readiness == S::Ready and P::canLeaveFullscreen(layer)
pure def callHolds(held: CallOrSheet): bool = held == CallRinging or held == CallOnItsScreen
pure def deviceBack(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests,
   layer: P::PageLayer, held: CallOrSheet): DeviceBack =
  if (held == CallRinging) BackDoesNothing
  else if (held == CallOnItsScreen) BackLeavesTheCallScreen
  else if (backLeavesFullscreen(shell, layer)) LeaveFullscreen
  else if (held == SetUpShowing) BackLeavesSetUp
  else if (held == ReviewOpen) BackStepsBackInTheReview
  else TakeBackAction({ back: backAction(shell, a, b, r) })
pure def lawBackLeavesFullscreenBeforeAnythingButACall(shell: S::Shell, a: A::Assistant, b: B::Browser,
  r: WR::WebsiteRequests, layer: P::PageLayer, held: CallOrSheet): bool =
  (deviceBack(shell, a, b, r, layer, held) == LeaveFullscreen iff (backLeavesFullscreen(shell, layer) and not(callHolds(held)))) and
  (deviceBack(shell, a, b, r, layer, held) == LeaveFullscreen implies P::canLeaveFullscreen(layer))
pure def lawBackAfterFullscreenIsTheBackAction(shell: S::Shell, a: A::Assistant, b: B::Browser,
  r: WR::WebsiteRequests, layer: P::PageLayer): bool =
  deviceBack(shell, a, b, r, P::leaveFullscreen(layer), NoCallOrSheet) == TakeBackAction({ back: backAction(shell, a, b, r) })
pure val layerValues = Set(P::initial, { ...P::initial, shown: true, fullscreen: true })
pure val heldValues = Set(NoCallOrSheet, CallRinging, CallOnItsScreen, SheetShowing, SetUpShowing, ReviewOpen)
```

### Back and Home never end a call, answer a sheet or throw away a review

While a call is ringing, Back does nothing: Margaret answers or declines on
the call's own screen. While a live call's screen is showing, Back returns to
where she was and the call goes on in the rail's call tile
([calling](../shared/calling.md)). While a sheet is up, a due reminder or
"Your car is here", Back does exactly what it would do without the sheet,
and the sheet stays until she answers it. While a review is open, of a ride,
an order, a hire or an application, Back steps back one step of it and keeps
her draft. While set-up is on screen, Back leaves it for Home as its own
Close does, keeping the step she was on, and so does launcher Home. Launcher
Home, likewise, never ends a call or answers a sheet:
moving the notices to Home keeps every due sheet, the car's and whether a
call is on ([notices](./notices.md)), and Grace's unsent words survive it
everywhere but Passwords, as the rule after Launcher Home says.

```quint
pure def lawBackNeverEndsACallOrAnswersASheet(shell: S::Shell, a: A::Assistant, b: B::Browser,
  r: WR::WebsiteRequests, layer: P::PageLayer, held: CallOrSheet): bool =
  val back = deviceBack(shell, a, b, r, layer, held)
  (held == CallRinging implies back == BackDoesNothing) and
  (held == CallOnItsScreen implies back == BackLeavesTheCallScreen) and
  (held == SheetShowing implies back == deviceBack(shell, a, b, r, layer, NoCallOrSheet)) and
  ((held == SetUpShowing and not(backLeavesFullscreen(shell, layer))) implies back == BackLeavesSetUp) and
  ((held == ReviewOpen and not(backLeavesFullscreen(shell, layer))) implies back == BackStepsBackInTheReview)
pure def lawLauncherHomeKeepsCallsAndSheets(n: N::Notices): bool =
  val home = N::move(n, N::Home, N::Host)
  home.dueSheet == n.dueSheet and home.carHere == n.carHere and home.inCall == n.inCall and
    home.susanAlert == n.susanAlert
pure val nValues = Set(N::initial, { ...N::initial, dueSheet: List("pills"), carHere: true, inCall: true, place: N::Asleep },
  { ...N::initial, dueSheet: List("pills"), place: N::Background, managed: true })
```

### Back on a website moves only the history of the tab in front

Each tab keeps its own history. Back on a website steps back in the tab in
front, or closes a tab a link opened and returns to the tab it came from;
every other tab keeps its pages and its place in them, so Back never moves
Margaret around in a tab she is not looking at.

```quint
pure def keptAsItWas(before: B::Browser, t: B::Tab): bool =
  before.tabs.some(u => u.id == t.id and u.history == t.history and u.cursor == t.cursor)
pure def lawBackMovesOnlyTheTabInFront(b: B::Browser): bool =
  B::canGoBack(b) implies B::goBack(b).tabs.every(t => t.id == b.selected or keptAsItWas(b, t))
```

### Each Back action is one event its guard allows

| Back action | Event | What else that event does |
|---|---|---|
| CancelClearData | website requests `answerClearBrowsingData`, not confirmed | nothing: browsing data, sign-ins and site decisions are kept |
| DismissWebsiteRequest | website requests `answer` to the presented request, with the choice its decline button makes | the website is told what that button tells it: an alert, whose only button is OK, OK; a question, leave-page warning or prompt Cancel; an offered download declined and recorded as not saved; a file request no file; a site permission Don't allow, remembered for that website and set of devices; another app, a link that cannot open, or a refused sign-in closed without opening anything |
| DismissPopover | `dismissPopover` | pauses unfinished work, stops speech |
| DismissAddress | `changePage` with the browser control DismissAddress | changes the page, so it pauses unfinished work and stops speech; Grace's website keyboard closes with it |
| DismissKeyboard | `interact` with the interaction DismissKeyboard | a geometry change: the page's revision advances and a hidden address editor is dismissed; active work rechecks, work already paused or waiting for the person stays so |
| CollapseGrace | `interact` with the interaction Resize to compact | a geometry change, as above; Grace is never closed |
| PageBack | `changePage` with the browser control Back | changes the page, so it pauses unfinished work and stops speech |
| GoHome | `visit` Home | pauses unfinished work, stops speech, dismisses keyboards; tabs kept |
| ShowMainCards | `chooseHomePage` with the main cards | pauses unfinished work, stops speech |

Each workspace event cancels a pending wake timer and keeps the transcript,
the task and the draft; the two website requests events change nothing
outside what websites ask. Back never accepts what a website asks: the only
OK it gives closes an alert, which has no other button. Going back in a page
happens only in the shown browser's selected tab, and every action is taken
by the person, through the guard of its event.

```quint
pure val alertMessage: WR::Ask = WR::WebsiteMessage({ dialog: WR::AlertMessage })
pure def declineChoice(ask: WR::Ask): WR::Choice = { accept: ask == alertMessage, text: "" }
pure def workspaceOf(shell: S::Shell, a: A::Assistant, b: B::Browser): WS::Workspace =
  { ...WS::initial, device: shell, assistant: a, browser: b }
pure def lawBackActionIsAllowed(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests): bool =
  val w = workspaceOf(shell, a, b)
  val chosen = backAction(shell, a, b, r)
  val shown = WR::presented(r)
  match chosen {
    | CancelClearData => WR::canAnswerClearBrowsingData(r, false, WR::WebsitePerson)
    | DismissWebsiteRequest => WR::canAnswer(r, shown.id, declineChoice(shown.ask), WR::WebsitePerson)
    | DismissPopover => WS::canDismissPopover(w, WS::Person)
    | DismissAddress => WS::canChangePage(w, BC::DismissAddress, WS::Person)
    | DismissKeyboard => WS::canInteract(w, I::DismissKeyboard, WS::Person)
    | CollapseGrace => WS::canInteract(w, I::Resize({ expanded: false }), WS::Person)
    | PageBack => WS::canChangePage(w, BC::Back, WS::Person)
    | GoHome => shell.surface != S::Home and WS::canVisit(w, S::Home, WS::Person)
    | ShowMainCards => WS::canChooseHomePage(w, S::MainCards, WS::Person)
    | Unconsumed => true
  }
pure def lawBackNeverAcceptsWhatAWebsiteAsks(ask: WR::Ask): bool =
  WR::fits(ask, declineChoice(ask)) and (WR::grants(WR::answerFor(ask, declineChoice(ask))) implies ask == alertMessage)
pure val askValues = Set(alertMessage, WR::WebsiteMessage({ dialog: WR::ConfirmMessage }),
  WR::WebsiteMessage({ dialog: WR::PromptMessage }), WR::WebsiteMessage({ dialog: WR::LeavePageMessage }),
  WR::DownloadOffer({ fileName: "form.pdf" }), WR::clinicForm,
  WR::SitePermission({ origin: "https://clinic.example", kinds: WR::clinicCamera }),
  WR::OtherApp({ handoff: WR::DialApp, fallback: "" }), WR::OtherApp({ handoff: WR::RefusedLink, fallback: "" }),
  WR::BlockedSignIn({ provider: "Google" }))
```

## Story: Return to Home from the launcher

> As an older adult using the tablet's Home, I can press Home from anywhere in
> Grace and see the Home cards, with my pages and conversation kept.

### After launcher Home only Grace's own window is left for Back

Launcher Home is `visit` Home, the same event as Home in the rail: it opens
the main Home cards and closes any rail popover; the browser is hidden with
its tabs kept. Grace retains the transcript and task, pauses unfinished work
and stops speech. Leaving Passwords clears the unsent draft. Other drafts
survive. Leaving another surface dismisses the keyboard and the address
editor. Pressing Home on any Home page preserves an open keyboard. Hiding the browser ends the website's question
over the page, and closing Settings cancels Clear browsing data's
confirmation (`settingsClosed`). A device that is not ready ignores it.
Home moves an expanded conversation into the lower pane. Afterwards Back
dismisses a surviving keyboard. When the keyboard is already closed, the
next Back is left unconsumed.

```quint
pure def homeRequests(r: WR::WebsiteRequests): WR::WebsiteRequests = {
  val hidden = if (WR::canHideBrowser(r, WR::WebsiteHost)) WR::hideBrowser(r, WR::WebsiteHost).state else r
  if (WR::canSettingsClosed(hidden, WR::WebsiteHost)) WR::settingsClosed(hidden, WR::WebsiteHost) else hidden
}
pure def lawLauncherHomeLeavesOnlyGraceToStepBack(shell: S::Shell, a: A::Assistant, b: B::Browser, r: WR::WebsiteRequests): bool =
  val w = workspaceOf(shell, a, b)
  val home = WS::visit(w, S::Home, WS::Person)
  val afterHome = backAction(home.device, home.assistant, home.browser, homeRequests(r))
  WS::canVisit(w, S::Home, WS::Person) implies
    (afterHome == DismissKeyboard or afterHome == Unconsumed) and
    (afterHome == Unconsumed iff (a.keyboard == A::NoKeyboard or shell.surface != S::Home))
```

## Story: Answer a website before Grace goes on

> As an older adult, when a website asks me something while Grace is working
> on it, Grace waits for my answer and then carries on where she was.

### A task waits while a website's question holds me, and goes on after my answer

Grace waits before observing, preparing, dispatching or verifying a task step,
advancing a reviewed plan, or submitting or completing a commitment. This
includes a guided calendar write. The Host checks observations and completions.
The Actuator dispatches operations and submits commitments. The website holds
the person while its question is presented or an allowed permission is waiting
for Android. At the time of each step both the website and the step's own
workspace guard must allow it, including after an asynchronous read.

The person can still answer, stop, or leave. Grace can restore a paused plan
and keep an acknowledgement from work already sent. Applying that evidence
to advance the task waits for release and must still match the task. Answering
the last website message releases the hold. If another question or Android
decision remains, it continues to hold the person.

```quint
pure def taskMayAdvance(r: WR::WebsiteRequests, workspaceAdmits: bool): bool =
  workspaceAdmits and not(WR::holdsThePerson(r))
pure def lawAHeldTaskDoesNotAdvance(r: WR::WebsiteRequests, workspaceAdmits: bool): bool =
  WR::holdsThePerson(r) implies not(taskMayAdvance(r, workspaceAdmits))
pure def lawAnsweringHerOnlyQuestionLetsTheTaskGoOn(r: WR::WebsiteRequests, id: int, choice: WR::Choice,
  answeredBy: WR::WebsiteActor, workspaceAdmits: bool): bool =
  WR::canAnswer(r, id, choice, answeredBy) and WR::isMessage(WR::presented(r).ask) and
    r.requests.length() == 1 and r.asking.length() == 0
    implies taskMayAdvance(WR::answer(r, id, choice, answeredBy).state, workspaceAdmits) == workspaceAdmits
```
