# Browser controls over the current page

This stateless dispatcher supplies the [workspace](./workspace.md) with every
local [browser](./browser.md) control. It owns no browser copy. User controls
are separate from current-revision host reports; page load and correlated
task progress keep their dedicated workspace routes.

## Story: Use every browser control without bypassing Grace's interruption boundary

> As a person browsing, I can edit an address, navigate, manage tabs and recent
> websites, and change the page view while Grace observes the actual page.

### Controls reuse the browser's guards and update its one stored state

Typing into a previously closed address editor and dismissing its keyboard
change page geometry. Editing that same draft again does not. Navigation,
scroll, zoom, tab selection and layout changes invalidate observations;
editing recent shortcuts changes no displayed website. Host geometry reports
must name the current browser revision; page reports also name the selected
tab, so an old or background scroll callback cannot alter a newer page.
Repeated reports of unchanged geometry are refused. The host also opens the
new tab of a window the person tapped open on the selected page, applies
the Text size setting to the selected page as its zoom (the person has no
zoom control), reports when a password or code box on the selected page
gains or loses focus, and, when the connection returns, opens again the
selected page that was asked for but did not load ([the browser](./browser.md)). Every control keeps the browser's rules true, including that
only a loaded secure page shows the padlock.

```quint
import browser as B from "./browser"

type BrowserControlActor = BrowserControlUser | BrowserControlHost
type BrowserInput = NewTab | Back | Forward | Reload | ExplainEmptyAddress | DismissAddress
  | RequestClearHistory
  | SelectTab({ id: int }) | CloseTab({ id: int }) | Navigate({ url: str })
  | EditAddress({ text: str }) | ZoomPage({ percent: int }) | RemoveRecent({ url: str })
  | AnswerClearHistory({ confirmed: bool })
  | OpenWindow({ url: str }) | ResizeTabs({ revision: int, capacity: int })
  | RememberPage({ id: int, revision: int, scroll: int, pagePanel: str })
  | PageChanged({ id: int, revision: int })
  | ReopenWhenOnline({ id: int, revision: int })
  | FocusField({ id: int, revision: int, focused: bool })

pure def canControl(b: B::Browser, browserInput: BrowserInput, by: BrowserControlActor): bool = match browserInput {
  | ResizeTabs(data) => by == BrowserControlHost and data.revision == b.revision and
      data.capacity != b.capacity and B::canResize(b, data.capacity)
  | RememberPage(data) => by == BrowserControlHost and data.id == b.selected and data.revision == b.revision and
      (data.scroll != B::activeTab(b).scroll or data.pagePanel != B::activeTab(b).pagePanel) and
      B::canRememberPagePosition(b, data.scroll)
  | PageChanged(data) => by == BrowserControlHost and data.id == b.selected and data.revision == b.revision
  | ReopenWhenOnline(data) => by == BrowserControlHost and data.id == b.selected and data.revision == b.revision and
      B::reopensWhenOnline(B::activeTab(b))
  | OpenWindow(data) => by == BrowserControlHost and B::canOpenWindow(b, data.url)
  | ZoomPage(data) => by == BrowserControlHost and data.percent != B::activeTab(b).zoomPercent and B::canZoomPage(b, data.percent)
  | FocusField(data) => by == BrowserControlHost and data.revision == b.revision and B::canFocusField(b, data.id, data.focused)
  | NewTab => by == BrowserControlUser
  | SelectTab(data) => by == BrowserControlUser and data.id != b.selected and B::canSelectTab(b, data.id)
  | CloseTab(data) => by == BrowserControlUser and B::canCloseTab(b, data.id)
  | Navigate(data) => by == BrowserControlUser and B::canNavigate(b, data.url)
  | EditAddress(data) => by == BrowserControlUser
  | ExplainEmptyAddress => by == BrowserControlUser and B::canExplainEmptyAddress(b)
  | DismissAddress => by == BrowserControlUser and b.editingAddress
  | Back => by == BrowserControlUser and B::canGoBack(b)
  | Forward => by == BrowserControlUser and B::canGoForward(b)
  | Reload => by == BrowserControlUser and B::canReload(b)
  | RemoveRecent(data) => by == BrowserControlUser and B::canRemoveRecent(b, data.url)
  | RequestClearHistory => by == BrowserControlUser and not(b.clearRequested)
  | AnswerClearHistory(data) => by == BrowserControlUser and B::canAnswerClearHistory(b)
}
pure def control(b: B::Browser, browserInput: BrowserInput, by: BrowserControlActor): B::Browser = match browserInput {
  | NewTab => B::openTab(b)
  | SelectTab(data) => B::selectTab(b, data.id)
  | CloseTab(data) => B::closeTab(b, data.id)
  | Navigate(data) => B::navigate(b, data.url)
  | OpenWindow(data) => B::openWindow(b, data.url)
  | EditAddress(data) => if (b.editingAddress) B::editAddress(b, data.text) else B::pageChanged(B::editAddress(b, data.text))
  | ExplainEmptyAddress => B::explainEmptyAddress(b)
  | DismissAddress => B::pageChanged(B::dismissAddress(b))
  | Back => B::goBack(b)
  | Forward => B::goForward(b)
  | Reload => B::reload(b)
  | ResizeTabs(data) => B::resize(b, data.capacity)
  | RememberPage(data) => B::rememberPagePosition(b, data.scroll, data.pagePanel)
  | ZoomPage(data) => B::zoomPage(b, data.percent)
  | PageChanged(data) => B::pageChanged(b)
  | ReopenWhenOnline(data) => B::reload(b)
  | FocusField(data) => B::focusField(b, data.id, data.focused)
  | RemoveRecent(data) => B::removeRecent(b, data.url)
  | RequestClearHistory => B::requestClearHistory(b)
  | AnswerClearHistory(data) => B::answerClearHistory(b, data.confirmed)
}
pure def validBrowser(b: B::Browser): bool =
  B::alwaysTabsAreWellFormed(b) and B::alwaysTabIdentifiersAreUnique(b) and
  B::alwaysSelectedTabExists(b) and B::alwaysBrowserCountersAreValid(b) and
  B::alwaysRecentDestinationsAreDistinct(b) and B::alwaysOnlyALoadedPageIsSecure(b)
pure def lawControlsPreserveBrowser(b: B::Browser, browserInput: BrowserInput, by: BrowserControlActor): bool =
  validBrowser(b) and canControl(b, browserInput, by) implies validBrowser(control(b, browserInput, by))
pure def editsRecent(browserInput: BrowserInput): bool = match browserInput {
  | RemoveRecent(data) => true
  | RequestClearHistory => true
  | AnswerClearHistory(data) => true
  | _ => false
}
pure def lawRecentEditsKeepPage(b: B::Browser, browserInput: BrowserInput, by: BrowserControlActor): bool =
  editsRecent(browserInput) implies
    (control(b, browserInput, by).revision == b.revision and control(b, browserInput, by).tabs == b.tabs)
pure val visit = B::navigate(B::initial, "https://utility.example")
pure val loadedVisit = B::finishPageLoad(visit, visit.selected, B::activeTab(visit).loadVersion, B::Loaded, true, "https://utility.example")
pure val linkOpened = B::openWindow(loadedVisit, "https://utility.example/statement")
pure val bValues = Set(B::initial, visit, loadedVisit, B::focusField(loadedVisit, loadedVisit.selected, true), linkOpened)
pure val browserInputValues = Set(NewTab, Back, Forward, Reload, ExplainEmptyAddress, DismissAddress,
  RequestClearHistory, SelectTab({ id: 1 }), SelectTab({ id: 2 }), CloseTab({ id: 1 }),
  FocusField({ id: 1, revision: 2, focused: true }), FocusField({ id: 1, revision: 3, focused: false }),
  Navigate({ url: "https://utility.example" }), Navigate({ url: "https://credit.example" }), Navigate({ url: "" }),
  OpenWindow({ url: "https://credit.example" }), OpenWindow({ url: "" }),
  EditAddress({ text: "https://utility.example" }), EditAddress({ text: "" }),
  ZoomPage({ percent: 125 }), ZoomPage({ percent: 0 }), RemoveRecent({ url: "https://utility.example" }),
  AnswerClearHistory({ confirmed: true }), AnswerClearHistory({ confirmed: false }),
  ResizeTabs({ revision: 0, capacity: 2 }), ResizeTabs({ revision: 2, capacity: 2 }),
  RememberPage({ id: 1, revision: 2, scroll: 200, pagePanel: "details" }),
  PageChanged({ id: 1, revision: 2 }), PageChanged({ id: 1, revision: 0 }), PageChanged({ id: 2, revision: 2 }),
  ReopenWhenOnline({ id: 1, revision: 1 }), ReopenWhenOnline({ id: 1, revision: 0 }))
```

### Only a current report from the host changes whether a password box has focus

Only the browser host reports that a password or code box gained or lost
focus, and only for the current revision of the selected tab. A stale or
background report, or anything the person or a page sends, can never mark
a page as no longer private.

```quint
pure def lawOnlyACurrentHostReportChangesPasswordFocus(b: B::Browser, id: int, revision: int, focused: bool): bool =
  not(canControl(b, FocusField({ id: id, revision: revision, focused: focused }), BrowserControlUser)) and
  ((revision != b.revision or id != b.selected) implies
    not(canControl(b, FocusField({ id: id, revision: revision, focused: focused }), BrowserControlHost)))
pure val idValues = Set(1, 2)
pure val revisionValues = Set(0, 1, 2, 3)
```

## Story: Find a sign-in code

> When a website sends me a sign-in code by email, Grace offers one chip,
> "Check my email": it finds the email that website sent and opens it in
> Grace's Email, or tells me it hasn't come yet, and Back
> brings me back to the same page. When the code went to my phone, Grace
> says "Look on your phone for a text with a code." and offers no button.

### Check my email is offered only for a code sent by email to a mailbox on this tablet

What the page says about where it sent the code is read like any page fact;
Grace never reads, says or types the code itself, and the person types it
into the website's box. With no mailbox on the tablet, or when the page does
not say where the code went, Grace offers nothing and says nothing about
codes. There is no sign-in help panel, no watch for new mail before her tap and
no button that opens another app. Her tap lists each inbox again, also when
Email was left on another folder, before it opens an email.

```quint
type CodeSentBy = CodeByEmail | CodeByText | CodeUnknown
type CodeHelp = CheckMyEmail | LookOnYourPhone | NoCodeHelp
pure def codeHelp(sentBy: CodeSentBy, mailboxOnTablet: bool): CodeHelp =
  if (sentBy == CodeByEmail and mailboxOnTablet) CheckMyEmail
  else if (sentBy == CodeByText) LookOnYourPhone
  else NoCodeHelp
pure def lawCheckMyEmailNeedsACodeByEmailAndAMailbox(sentBy: CodeSentBy, mailboxOnTablet: bool): bool =
  (codeHelp(sentBy, mailboxOnTablet) == CheckMyEmail) iff (sentBy == CodeByEmail and mailboxOnTablet)
```

### Grace opens only the website's own new code email, and says so when it has not come

Her tap on Check my email opens Email and looks at the newest messages there.
Grace opens a message only when it comes from the website she was on, or names
that website as a word of its own, says it carries a code, and arrived in the last
quarter of an hour. The newest one the website itself sent opens; one that only
names the website opens when the website sent none. An older code, a code for
another website and a message that names no code never open. While none is there,
Grace checks for new mail for about a minute and says "I'm looking for the email
with your code. It can take a minute." Then she says "It hasn't come yet." with
"Look again" and "Back to website". Leaving Email, opening another message or
saying something to Grace ends the look at once, and so does an inbox that cannot
be read, which says so itself with "Try again". Grace never says a code hasn't
come unless she has read the inbox since she was asked: a refused check for new
mail, a mailbox that is signed out and one still opening after the minute all end
the look without it.

```quint
type CodeLetter = { ref: str, fromSite: bool, forSite: bool, namesCode: bool, receivedAt: int }
type CodeSearch = OpenCodeLetter({ ref: str }) | KeepLooking | CodeNotHere | LookEnded
pure val codeLetterAge: int = 900000
pure val codeLookSeconds: int = 60
pure def fitsTheSite(letter: CodeLetter, askedAt: int): bool =
  letter.ref != "" and (letter.fromSite or letter.forSite) and letter.namesCode and letter.receivedAt >= askedAt - codeLetterAge
pure def codeSearch(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool): CodeSearch =
  val fits = letters.select(c => fitsTheSite(c, askedAt))
  val sent = fits.select(c => c.fromSite)
  val fitting = if (sent.length() > 0) sent else fits
  val newest = fitting.select(c => fitting.every(other => other.receivedAt <= c.receivedAt)).nthOr(0, noCodeLetter)
  if (not(stillHere)) LookEnded
  else if (newest.ref != "") OpenCodeLetter({ ref: newest.ref })
  else if (secondsLooked < codeLookSeconds) KeepLooking
  else CodeNotHere
pure val noCodeLetter: CodeLetter = { ref: "", fromSite: false, forSite: false, namesCode: false, receivedAt: 0 }
pure def lawOnlyTheWebsitesOwnNewCodeOpens(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool): bool =
  val found = codeSearch(letters, askedAt, secondsLooked, stillHere)
  match found {
    | OpenCodeLetter(opened) => letters.some(c => c.ref == opened.ref and fitsTheSite(c, askedAt))
    | _ => true
  }
pure def lawTheWebsitesOwnMessageComesFirst(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool): bool =
  val found = codeSearch(letters, askedAt, secondsLooked, stillHere)
  match found {
    | OpenCodeLetter(opened) => letters.some(c => c.fromSite and fitsTheSite(c, askedAt)) implies
        letters.some(c => c.ref == opened.ref and c.fromSite and fitsTheSite(c, askedAt))
    | _ => true
  }
pure def lawLeavingEndsTheLook(letters: List[CodeLetter], askedAt: int, secondsLooked: int): bool =
  codeSearch(letters, askedAt, secondsLooked, false) == LookEnded
pure def lawTheLookEndsWithinAMinute(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool): bool =
  secondsLooked >= codeLookSeconds implies codeSearch(letters, askedAt, secondsLooked, stillHere) != KeepLooking
type InboxCheck = InboxOpening | InboxChecked | InboxUnreadable
pure def codeLook(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool, inboxCheck: InboxCheck): CodeSearch =
  val found = codeSearch(letters, askedAt, secondsLooked, stillHere)
  if (inboxCheck == InboxUnreadable or (found == CodeNotHere and inboxCheck != InboxChecked)) LookEnded else found
pure def lawNotHereIsSaidOnlyOfACheckedInbox(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool, inboxCheck: InboxCheck): bool =
  codeLook(letters, askedAt, secondsLooked, stillHere, inboxCheck) == CodeNotHere implies inboxCheck == InboxChecked
pure def lawAnUnreadableInboxEndsTheLook(letters: List[CodeLetter], askedAt: int, secondsLooked: int, stillHere: bool): bool =
  codeLook(letters, askedAt, secondsLooked, stillHere, InboxUnreadable) == LookEnded
pure val lettersValues = {
  val fits = { ref: "code-1", fromSite: true, forSite: false, namesCode: true, receivedAt: 1000000 }
  Set(List(), List(fits), List(fits, { ...fits, ref: "code-2", receivedAt: 1200000 }),
    List(fits, { ...fits, ref: "code-3", fromSite: false, forSite: true, receivedAt: 1200000 }),
    List({ ...fits, fromSite: false, forSite: true }), List({ ...fits, fromSite: false }),
    List({ ...fits, namesCode: false }), List({ ...fits, receivedAt: 1 }))
}
pure val askedAtValues = Set(1000000, 1300000)
pure val secondsLookedValues = Set(0, 30, 60, 70)
```

## Story: Offer one clear contextual toolbar action for login assist or Home shortcuts

> As Margaret browsing any website (including YouTube, Spotify, Instacart, Uber, TaskRabbit, Facebook, Instagram or Wikipedia), I want the browser toolbar to stay uncluttered with at most one helpful pill: offering my saved login when a secure sign-in form is on screen, or letting me add the current website as a shortcut on Home.

### The browser toolbar shows at most one contextual pill, prioritizing secure login assist over Home shortcut actions

A loaded HTTPS or loopback test page may offer help with a visible login form.
Where she saved a login for that exact address, the pill names the website and
opens Passwords, where she shows or copies the login. She then types or pastes
it on the page and taps Sign in herself. This browser cannot fill a login into
the page yet, so neither the pill nor Grace says that it will. The pill opens
Passwords also while a password or code box has focus. Grace never reads a
password.
Otherwise, Add to Home saves a single shortcut, only when space remains and
the domain is missing. There is no second Shortcuts action, saved badge or
removal button in the browser. Editing and removal live in Home shortcuts.

```quint
type ToolbarAction = NoToolbarAction | FillSavedLoginPill | OpenPasswordsPill | AddToHomePill

pure def browserToolbarAction(
  loaded: bool,
  secureOrLoopback: bool,
  loginVisible: bool,
  hasSavedLogin: bool,
  alreadyOnHome: bool,
  canAddMore: bool
): ToolbarAction =
  if (not(loaded) or not(secureOrLoopback)) NoToolbarAction
  else if (loginVisible and hasSavedLogin) FillSavedLoginPill
  else if (loginVisible) OpenPasswordsPill
  else if (not(alreadyOnHome) and canAddMore) AddToHomePill
  else NoToolbarAction

pure def lawLoginAssistNeverAppearsOnInsecurePage(
  loaded: bool, secureOrLoopback: bool, loginVisible: bool, hasSavedLogin: bool, alreadyOnHome: bool, canAddMore: bool
): bool =
  (not(loaded) or not(secureOrLoopback)) implies
    browserToolbarAction(loaded, secureOrLoopback, loginVisible, hasSavedLogin, alreadyOnHome, canAddMore) == NoToolbarAction

pure def lawLoginAssistTakesPriorityOverShortcutPill(
  hasSavedLogin: bool, alreadyOnHome: bool, canAddMore: bool
): bool = {
  val toolbarPill = browserToolbarAction(true, true, true, hasSavedLogin, alreadyOnHome, canAddMore)
  (hasSavedLogin implies toolbarPill == FillSavedLoginPill) and
  (not(hasSavedLogin) implies toolbarPill == OpenPasswordsPill)
}

pure def lawAddToHomeRequiresSecureLoadedPageNotAlreadySaved(
  loaded: bool, secureOrLoopback: bool, loginVisible: bool, hasSavedLogin: bool, alreadyOnHome: bool, canAddMore: bool
): bool =
  (browserToolbarAction(loaded, secureOrLoopback, loginVisible, hasSavedLogin, alreadyOnHome, canAddMore) == AddToHomePill) iff
    (loaded and secureOrLoopback and not(loginVisible) and not(alreadyOnHome) and canAddMore)

pure def lawSavedAndFullPagesHideShortcutActions(hasSavedLogin: bool): bool =
  browserToolbarAction(true, true, false, hasSavedLogin, false, false) == NoToolbarAction and
  browserToolbarAction(true, true, false, hasSavedLogin, true, true) == NoToolbarAction
```
