# Notices, sheets and Android notifications

Every short message Grace puts in front of Margaret comes through this one
owner, in the order Camilla's prototype gives them (`drawBanner`):

1. **Full screen**: an incoming call, which [calling](../shared/calling.md)
   draws. While a call rings or is under way no sheet shows; the call shows a
   slim strip instead.
2. **Sheets**, one at a time, over any screen and over the browser: "Your car
   is here", then a due reminder. A sheet wakes the sleeping screen.
3. **A notice, just happened**: one white card, centered 24 pixels above the
   bottom edge of the screen beside the rail, over everything, on every screen.
   It never moves from there. It tells what just happened ("Moved to Trash"
   with Undo, "Saved to Documents", "Back online"), first come, first shown.
4. **A notice, waiting on her**, in the same fixed place when nothing just
   happened, the first of: Grace's line about an alert to Susan, Camilla's
   appointment heads-up, no internet, her Grace account needing her, an email
   account to sign in to again, email setup on Home, and then what waits on her answer (a missed call, a change
   Susan made, a question only Margaret can answer, and Susan's answer to
   something she asked). A notice announces and leaves after 10 seconds (except
   a reminder or alert to Susan, which stays until answered or closed); every
   need keeps a home on the screen until it is resolved: the rail's Wi‑Fi mark,
   the grey Ask Grace orb, a Home card's status line, an empty card and a red
   dot on Settings (`packages/design-system/design.md`, Notices).

The calendar, Email, Photos, Documents, video calling, Settings and the
connection raise notices here; each still owns what its notice is about.
[The care circle](../shared/careCircle.md) owns a problem at home she
reported, her call for help, and whether Susan's phone has the alert.
[The calendar view](./calendarView.md) owns whether an appointment or a
reminder is due and alone dismisses one, [Email](./email.md) owns the Undo it
offers and withdraws it when it no longer applies, and [the shell](./shell.md)
owns whether the tablet is online, and [set-up](./setup.md) owns what her
Grace account needs. The Android notification is only for a
tablet Grace does not manage; a managed tablet has no notification shade
([the shell](./shell.md)), so what is due brings Grace to the front instead.

The prototype's notices are all raised here: "Saved to your calendar" and
"Deleted" with the event's title from the calendar (`calSave`, `calDel`),
"Connected to" with the network's name from the Wi-Fi page, "The internet
isn't connected. Tap Wi-Fi to fix it." when the person opens the internet
while offline, Email's, Photos' and Documents' own messages, and "Back
online". Its "In the full version…" notices and the "Hey Grace is off"
notice are demo messages with no counterpart in this delivery.

The prototype's notice replaces whatever notice was showing (`notice`), so a
second message could wipe an Undo the person was reaching for. Here notices
queue instead and show one at a time.

Grace does not speak a notice. It is written on the screen, and she reads it
aloud only when the person asks her to. A due reminder is the one exception:
Grace says it aloud when its sheet shows, unless the person turned that off.

## Story: See one message at a time, in the order things happened

> As Margaret, I want each short message to stay long enough to read and act
> on, never to be wiped away by the next one, and never to tell me something
> is done before it is.

### One notice shows at a time and the others wait their turn in order

A notice is raised by its source with what it is about (a message, an event,
a photo, a document) and at most one action: Undo, from Email, Photos,
Documents, Settings or, for a visit just added, Calendar. "Back online" is raised only by the connection rule
below. Her own actions come first: a new notice joins the end of the line, and
while one is showing the others wait, so notices show first come, first shown.
"Back online" is background news: it shows only when nothing else would, and
anything raised after it takes its place at once, since news is dropped rather
than shown late. A notice waiting shows as soon as nothing stops it. The notice
sits centered 24 pixels above the bottom edge of the screen beside the rail,
over everything, on every screen, and never moves from there.

```quint
type NoticeActor = Person | App | Host
type Source = Calendar | Email | Photos | Documents | Calls | Connectivity | Settings
type Offer = NoOffer | Undo
type Told = Underway | Happened | WentWrong
type Place = Home | OtherScreen | SetUp | Asleep | Background
type NoticeApp = NoApp | CallsApp | RemindersApp | RidesApp | DeliveryApp | ServicesApp
type AskKind = MissedCall | FamilyChange | OnlySheCanAnswer | CaregiverAnswer
type HerAsk = { id: int, kind: AskKind, app: NoticeApp, subject: str }
type Notice = { id: int, source: Source, offer: Offer, subject: str, told: Told }
type BannerKind = OfflineBanner | AccountBanner | SignInBanner
type Banner = { kind: BannerKind, subject: str }
type Notices = {
  shown: List[Notice], waiting: List[Notice], nextId: int,
  place: Place, screenSaysOffline: bool, expanded: bool, blocked: bool, online: bool, offlineCause: str,
  accountNeed: str, accountShown: bool, signIn: str, noEmail: bool, emailDays: int, emailToldToday: bool,
  told: List[Banner], toldToday: List[Banner],
  reminders: List[str], closedAppointments: List[str], androidNotifications: List[str], spoken: int,
  dueSheet: List[str], speakReminders: bool, chimeReminders: bool, chimed: str, inCall: bool,
  managed: bool, carHere: bool, asks: List[HerAsk], app: NoticeApp, susanAlert: SusanAlertLine
}
pure val initial: Notices = {
  shown: List(), waiting: List(), nextId: 0,
  place: Home, screenSaysOffline: false, expanded: false, blocked: false, online: true, offlineCause: "",
  accountNeed: "", accountShown: false, signIn: "", noEmail: false, emailDays: 0, emailToldToday: false,
  told: List(), toldToday: List(),
  reminders: List(), closedAppointments: List(), androidNotifications: List(), spoken: 0,
  dueSheet: List(), speakReminders: true, chimeReminders: true, chimed: "", inCall: false,
  managed: false, carHere: false, asks: List(), app: NoApp, susanAlert: NoSusanAlert
}
pure def offerFits(source: Source, offer: Offer): bool =
  offer == NoOffer or Set(Email, Photos, Documents, Settings, Calendar).contains(source)
pure def isBackOnline(x: Notice): bool = x.source == Connectivity and x.subject == "online"
pure def inFront(n: Notices): bool = n.place == Home or n.place == OtherScreen
pure def withShown(shown: List[Notice], n: Notices): Notices =
  if (shown.length() == 0 and not(n.blocked) and inFront(n) and n.waiting.length() > 0)
    { ...n, shown: List(n.waiting.head()), waiting: n.waiting.tail() }
  else { ...n, shown: shown }
pure def notNews(line: List[Notice]): List[Notice] = line.select(x => not(isBackOnline(x)))
pure def withoutNews(shown: List[Notice], n: Notices): Notices =
  withShown(notNews(shown), { ...n, waiting: notNews(n.waiting) })
pure def joined(source: Source, offer: Offer, subject: str, told: Told, id: int, quiet: Notices): Notices =
  withShown(quiet.shown, { ...quiet,
    waiting: quiet.waiting.append({ id: id, source: source, offer: offer, subject: subject, told: told }),
    nextId: id + 1 })
pure def withNotice(source: Source, offer: Offer, subject: str, told: Told, n: Notices): Notices =
  if (not(inFront(n))) n else joined(source, offer, subject, told, n.nextId, withoutNews(n.shown, n))
pure def canRaise(n: Notices, source: Source, offer: Offer, subject: str, told: Told, observed: bool, by: NoticeActor): bool =
  by == App and subject != "" and offerFits(source, offer) and (told == Happened implies observed) and
    not(isBackOnline({ id: n.nextId, source: source, offer: offer, subject: subject, told: told }))
pure def raise(n: Notices, source: Source, offer: Offer, subject: str, told: Told, observed: bool, by: NoticeActor): Notices =
  withNotice(source, offer, subject, told, n)
pure def queued(n: Notices): List[Notice] = n.shown.concat(n.waiting)
pure def alwaysOneToastAtATime(n: Notices): bool = n.shown.length() <= 1
pure def lawANewNoticeJoinsTheEndOfTheLine(source: Source, offer: Offer, subject: str, told: Told, n: Notices): bool =
  inFront(n) implies
    queued(withNotice(source, offer, subject, told, n)) ==
      notNews(queued(n)).append({ id: n.nextId, source: source, offer: offer, subject: subject, told: told })
pure def lawClosingLeavesTheRestInOrder(n: Notices): bool = queued(withShown(List(), n)) == n.waiting
pure def alwaysAWaitingToastShowsWhenItCan(n: Notices): bool =
  (n.waiting.length() > 0 and not(n.blocked) and inFront(n)) implies n.shown.length() == 1
pure def alwaysEachActionFitsItsSource(n: Notices): bool =
  queued(n).every(x => offerFits(x.source, x.offer))
pure def sometimesASecondToastWaitsForTheFirst(n: Notices): bool =
  n.shown.length() == 1 and n.waiting.length() > 0
pure def sometimesUndoShown(n: Notices): bool = n.shown.some(x => x.offer == Undo)
pure val subjectValues = Set("message", "event")
```

### A notice says something is done only when its source observed it

A notice says what is under way ("Sending to Susan…"), what happened ("Sent
to Susan", "Saved to Documents") or what went wrong and why. Its source may
say that something happened only once it has the result from the provider,
the other device or the tablet's own storage; until then it says what is
under way, or nothing.

```quint
pure def lawNothingIsToldDoneWithoutItsResult(n: Notices, source: Source, offer: Offer, subject: str, by: NoticeActor): bool =
  not(canRaise(n, source, offer, subject, Happened, false, by)) and
    (canRaise(n, source, offer, subject, Happened, true, by) iff canRaise(n, source, offer, subject, Underway, false, by))
pure def sometimesUnderwayShown(n: Notices): bool = n.shown.some(x => x.told == Underway)
pure val toldValues = Set(Underway, Happened, WentWrong)
```

### Each notice has its own number, below the next one to be given

Each notice is given a number when it is raised, one higher than the last,
and keeps it while it is showing or waiting. No two notices in the line share
a number, and none has a number not yet given. The host's timer, the
person's buttons and a source taking its notice back name the notice by that
number, so a timer left over from an earlier notice never closes a later one.

```quint
pure def hasItsOwnNumber(line: List[Notice], x: Notice): bool =
  line.select(y => y.id == x.id).length() == 1
pure def alwaysEachNoticeHasItsOwnNumber(n: Notices): bool =
  queued(n).every(x => x.id < n.nextId and hasItsOwnNumber(queued(n), x))
```

### A notice stays its whole lifetime unless the person closes it or acts

Every toast leaves by itself after 10 seconds, long enough to read and act on
without hurry. One that another toast waits behind stays at least 3 seconds,
then gives way, so a second action is never kept waiting long. The host's
timer closes only the toast showing now, and the time counts from when it was
last shown. The person may close the toast showing or press its action at any
time, and pressing the action closes it. The host sends the action to the
toast's source: Undo to Email's, Settings' or Calendar's undo. Every closed Undo toast is
reported to its source, which then withdraws that Undo.

```quint
pure def lifetimeMs(offer: Offer): int = 10000
pure val shownAtLeastMs = 3000
pure def isShown(n: Notices, id: int): bool = n.shown.some(x => x.id == id)
pure def canExpire(n: Notices, id: int, elapsed: int, by: NoticeActor): bool =
  by == Host and isShown(n, id) and
  n.shown.every(x => elapsed >= lifetimeMs(x.offer) or (elapsed >= shownAtLeastMs and n.waiting.length() > 0))
pure def expire(n: Notices, id: int, elapsed: int, by: NoticeActor): Notices = withShown(List(), n)
pure def canAct(n: Notices, id: int, by: NoticeActor): bool =
  by == Person and n.shown.some(x => x.id == id and x.offer != NoOffer)
pure def act(n: Notices, id: int, by: NoticeActor): Notices = withShown(List(), n)
pure def canCloseToast(n: Notices, id: int, by: NoticeActor): bool = by == Person and isShown(n, id)
pure def closeToast(n: Notices, id: int, by: NoticeActor): Notices = withShown(List(), n)
pure def lawEveryToastLeavesAfterTenSeconds(offer: Offer): bool = lifetimeMs(offer) == 10000
pure def lawOnlyTheShownToastCloses(n: Notices, id: int, elapsed: int, by: NoticeActor): bool =
  not(isShown(n, id)) implies not(canExpire(n, id, elapsed, by))
pure def lawNoToastClosesEarly(n: Notices, id: int, elapsed: int, by: NoticeActor): bool =
  (elapsed < shownAtLeastMs or (n.waiting.length() == 0 and n.shown.some(x => elapsed < lifetimeMs(x.offer)))) implies
    not(canExpire(n, id, elapsed, by))
pure val idValues = Set(0, 1, 2)
pure val elapsedValues = Set(1000, 3000, 10000)
```

### A source takes back a notice that no longer applies

A source may take back a notice it raised while the notice is showing or
waiting: Email withdraws its Undo at the next listing refresh or another
change to that message, whichever comes before the notice closes. The notice
leaves the line wherever it is, the rest keep their order, and if it was
showing the next in line shows. So an Undo whose message has moved on never
shows.

```quint
pure def leaves(x: Notice, id: int): bool = x.id != id
pure def withoutNotice(id: int, n: Notices): Notices =
  withShown(n.shown.select(x => leaves(x, id)), { ...n, waiting: n.waiting.select(x => leaves(x, id)) })
pure def canWithdraw(n: Notices, id: int, by: NoticeActor): bool =
  by == App and queued(n).some(x => x.id == id)
pure def withdraw(n: Notices, id: int, by: NoticeActor): Notices = withoutNotice(id, n)
pure def lawRemovingLeavesTheRestInOrder(id: int, n: Notices): bool =
  queued(withoutNotice(id, n)) == queued(n).select(x => leaves(x, id))
pure def lawAWithdrawnNoticeIsGone(n: Notices, id: int, by: NoticeActor): bool =
  not(queued(withdraw(n, id, by)).some(x => x.id == id))
```

## Story: Never have a decision covered

> As Margaret deciding something, I want nothing to cover the question in
> front of me.

### No notice or sheet shows over a review or a website's question

While a review she is reading (a payment, a sent email, a booking, a ride,
an order) or a website's own question is open, no notice and no sheet shows.
A notice that was showing goes back to the front of the line and shows
again, with its whole lifetime, once the decision is closed; the others keep
waiting behind it, and a sheet that came due shows then.

```quint
pure def canCover(n: Notices, blocked: bool, by: NoticeActor): bool = by == App
pure def cover(n: Notices, blocked: bool, by: NoticeActor): Notices =
  if (blocked) { ...n, blocked: true, shown: List(), waiting: n.shown.concat(n.waiting) }
  else withShown(n.shown, { ...n, blocked: false })
pure def alwaysNothingCoversADecision(n: Notices): bool =
  n.blocked implies (n.shown.length() == 0 and waitingNotice(n) == NoWaiting and sheetShows(n) == NoSheet)
pure def lawCoveringKeepsTheLine(n: Notices, blocked: bool, by: NoticeActor): bool =
  queued(cover(n, blocked, by)) == queued(n)
pure def sometimesAToastWaitsForADecision(n: Notices): bool = n.blocked and n.waiting.length() > 0
```

## Story: See what is waiting on me

> As Margaret, wherever I am in Grace, I want to see at once that an
> appointment is coming up, that the internet is down, or that something
> needs my answer, one thing at a time, and never the same thing twice on
> one screen.

### One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer

When no notice just happened, the same place shows what is waiting on her,
on Home or any other screen, but not while she is asleep or Grace is in the
background, while Grace is expanded, while a decision is open or while a
sheet is up. It is the first of:

- Grace's line about an alert to Susan, for a problem at home she reported
  or her call for help, which the care circle owns ("Tell Susan something
  is wrong at home"), with no button: "If you smell gas or smoke, leave the
  house now. I'm letting Susan know." or "I can't call for help from this
  tablet. Please use your phone now. I'm letting Susan know." while the
  alert is on its way, "Susan has your message." once Susan's phone
  confirms it, "I couldn't reach Susan. Please call her from a phone." when
  it could not be delivered, and "I can't reach Susan without the internet.
  Please call her from a phone." while the tablet has no internet; it is
  Grace's reply shown on every screen, Services included, while her window
  is not open, and stays until the care circle closes the alert;
- the first appointment whose due notice she has not closed, with its
  title, day, time and place, See details and ✕; several due at once merge
  into "2 appointments coming up" over "First: <title>". Both buttons close
  this showing. See details opens the exact occurrence in
  [the calendar](./calendar.md). Neither action snoozes the appointment; there
  is no Later;
- a blocker: the tablet has no internet, "No internet right now", or
  "Connected, but no internet" on Wi‑Fi, over "Grace and email need it.", with
  Connect or Get help, which opens its Settings page ([the shell](./shell.md));
  there is no no-internet notice while she is on Email, the browser or
  Settings › Wi‑Fi, or while Grace's window is open, since each says it itself;
- a blocker: her Grace account needs her, with the one sentence and the one
  button [set-up](./setup.md)'s "Each state has one sentence and one action"
  gives, which opens Settings › Account. It does not show while Account or
  Grace's window is open, since each says it itself;
- a blocker: an account whose shown Email or Calendar needs her to sign in
  again, with a company [the tablet offers](./accounts.md), "<Name> needs you
  to sign in" over "Until you do, new email and appointments won't come in.",
  with Sign in, which opens that account's sign-in; several merge into "Gmail
  and Outlook need you to sign in";
- “Add your email” over "Then your messages, appointments and photos show up
  here." on Home when no mailbox shows its mail, with Add email
  opening Settings › Email & calendar › Add an email. Offer this once a day
  for the first three days without email. She can close it or open setup
  at any time. Otherwise it leaves after ten seconds. Settings continues
  to say “Needs you” until her email is available. At local midnight the
  host starts a new day. A mailbox that starts showing mail resets the count.
  A check that cannot tell whether she has email changes nothing: not the
  count, and not what she was already told.
- what waits on her answer, in the order it came: a missed call ("Missed call
  from David · 9:41 am" with Call back), a change Susan made ("Susan added
  Water the plants · Every day at 8 pm" with OK and Take it off), a question
  only she can answer ("Did your groceries come?" with Yes, No and Some are
  missing), and Susan's answer to something she asked ("Susan said not now to
  the ride" with Video call Susan and Close).

The cause hides its effects: offline, there is no Grace account, sign-in, Add
your email, or waiting-ask notice, since she could not resolve them online.
While set-up is on the screen there is no no-internet notice or other waiting
notice: before Wi‑Fi, being offline is expected, and set-up is itself the way
online.
Blocker notices (no internet, her Grace account and sign-in) leave after 10 seconds, or sooner with ✕ or their
button, and if the need is still open it is announced again once a day, on her
first visit to Home. A need that changes is a new notice at once: no Wi‑Fi
becoming Wi‑Fi without internet, another account signing out, or a payment
problem becoming an ended plan. A need that
ends takes its notice away at once. What waits on her answer is not shown while
the app it belongs to is on the screen, which already shows it. The host tells
this owner which accounts to name, as it tells it whether the tablet is online,
why not, whether the current screen already says offline, and which app is in
front. [Email across accounts](./mailboxes.md) decides which shown mailboxes
need sign-in and [Calendars across accounts](./calendars.md) supplies the
accounts for shown calendars. Her own action ranks above any waiting notice,
and any waiting notice ranks above "Back online", which gives way rather than
blocking a need. Her answer goes to the app the notice belongs to, which
settles it here once it has recorded her answer.

```quint
type SusanAlertLine = NoSusanAlert | LeaveNowTellingSusan | UseYourPhoneTellingSusan | SusanHasYourMessage
  | CouldNotReachSusan | NoInternetCallSusan
type Waiting = NoWaiting | SusanAlertWaiting({ line: SusanAlertLine }) | AppointmentWaiting({ appointment: str })
  | OfflineWaiting | AccountWaiting({ need: str }) | SignInWaiting({ account: str }) | AddEmailWaiting | AskWaiting({ ask: HerAsk })
type OnScreen = NothingShown | ToastShown({ notice: Notice }) | WaitingShown({ waiting: Waiting })
pure def visibleAsks(n: Notices): List[HerAsk] = n.asks.select(a => a.app != n.app)
pure def openAppointments(n: Notices): List[str] =
  n.reminders.select(r => not(n.closedAppointments.includes(r)))
pure def isTold(kind: BannerKind, subject: str, n: Notices): bool =
  n.told.includes({ kind: kind, subject: subject })
pure def toldToday(kind: BannerKind, subject: str, n: Notices): bool =
  n.toldToday.includes({ kind: kind, subject: subject })
pure def fresh(kind: BannerKind, subject: str, n: Notices): bool =
  not(toldToday(kind, subject, n)) and (not(isTold(kind, subject, n)) or n.place == Home)
pure val setUpDays = 3
pure val noticeClosesItselfMs = 10000
pure def emailSetupDue(n: Notices): bool =
  n.place == Home and n.noEmail and n.emailDays < setUpDays and not(n.emailToldToday)
pure def accountNeedDue(n: Notices): bool =
  n.accountNeed != "" and not(n.accountShown) and fresh(AccountBanner, n.accountNeed, n)
pure def bannerOf(n: Notices): Waiting =
  if (not(inFront(n)) or n.expanded or n.blocked or sheetShows(n) != NoSheet) NoWaiting
  else if (n.susanAlert != NoSusanAlert) SusanAlertWaiting({ line: n.susanAlert })
  else if (openAppointments(n).length() > 0) AppointmentWaiting({ appointment: openAppointments(n).head() })
  else if (not(n.online) and not(n.screenSaysOffline) and fresh(OfflineBanner, n.offlineCause, n)) OfflineWaiting
  else if (n.online and accountNeedDue(n)) AccountWaiting({ need: n.accountNeed })
  else if (n.online and n.signIn != "" and fresh(SignInBanner, n.signIn, n)) SignInWaiting({ account: n.signIn })
  else if (n.online and emailSetupDue(n)) AddEmailWaiting
  else if (n.online and visibleAsks(n).length() > 0) AskWaiting({ ask: visibleAsks(n).head() })
  else NoWaiting
pure def waitingNotice(n: Notices): Waiting =
  if (n.shown.length() > 0) NoWaiting else bannerOf(n)
pure def onScreen(n: Notices): OnScreen =
  val banner = bannerOf(n)
  if (n.shown.length() == 1 and not(isBackOnline(n.shown.head()) and banner != NoWaiting)) ToastShown({ notice: n.shown.head() })
  else if (banner != NoWaiting) WaitingShown({ waiting: banner })
  else NothingShown
pure def isAskWaiting(w: Waiting): bool = match w { | AskWaiting(_) => true | _ => false }
pure def isAccountWaiting(w: Waiting): bool = match w { | AccountWaiting(_) => true | _ => false }
pure def isSignInWaiting(w: Waiting): bool = match w { | SignInWaiting(_) => true | _ => false }
pure def askShown(w: Waiting): HerAsk = match w {
  | AskWaiting(waiting) => waiting.ask
  | _ => { id: -1, kind: MissedCall, app: NoApp, subject: "" }
}
pure def bannerSubject(n: Notices, kind: BannerKind): str =
  if (kind == OfflineBanner) n.offlineCause else if (kind == AccountBanner) n.accountNeed else n.signIn
pure def bannerMatches(w: Waiting, kind: BannerKind): bool =
  (kind == OfflineBanner and w == OfflineWaiting) or (kind == AccountBanner and isAccountWaiting(w)) or (kind == SignInBanner and isSignInWaiting(w))
pure def canCloseBanner(n: Notices, kind: BannerKind, by: NoticeActor): bool =
  bannerMatches(bannerOf(n), kind) and (by == Person or by == Host)
pure def closeBanner(n: Notices, kind: BannerKind, by: NoticeActor): Notices =
  val b = { kind: kind, subject: bannerSubject(n, kind) }
  { ...n, told: n.told.append(b), toldToday: n.toldToday.append(b) }
pure def canObserveScreen(n: Notices, says: bool, by: NoticeActor): bool = by == Host
pure def observeScreen(n: Notices, says: bool, by: NoticeActor): Notices = { ...n, screenSaysOffline: says }
pure def canObserveCause(n: Notices, cause: str, by: NoticeActor): bool = by == Host
pure def observeCause(n: Notices, cause: str, by: NoticeActor): Notices = { ...n, offlineCause: cause }
pure def stillTrue(b: Banner, signIn: str): bool =
  b.kind == SignInBanner implies b.subject == signIn
pure def canExpand(n: Notices, expanded: bool, by: NoticeActor): bool = by == Host
pure def expand(n: Notices, expanded: bool, by: NoticeActor): Notices = { ...n, expanded: expanded }
pure def canObserveAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): bool = by == Host
pure def observeAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): Notices =
  val after = { ...n, signIn: signIn, noEmail: noEmail, emailDays: if (noEmail) n.emailDays else 0,
    emailToldToday: noEmail and n.emailToldToday,
    told: n.told.select(b => stillTrue(b, signIn)),
    toldToday: n.toldToday.select(b => stillTrue(b, signIn)) }
  if (bannerOf(after) != NoWaiting) withoutNews(after.shown, after) else after
pure def needStillTrue(b: Banner, need: str): bool = b.kind == AccountBanner implies b.subject == need
pure def canObserveAccountNeed(n: Notices, need: str, shown: bool, by: NoticeActor): bool = by == Host
pure def observeAccountNeed(n: Notices, need: str, shown: bool, by: NoticeActor): Notices =
  { ...n, accountNeed: need, accountShown: shown,
    told: n.told.select(b => needStillTrue(b, need)),
    toldToday: n.toldToday.select(b => needStillTrue(b, need)) }
pure def canStartDay(n: Notices, by: NoticeActor): bool = by == Host
pure def startDay(n: Notices, by: NoticeActor): Notices =
  { ...n, toldToday: List(), emailToldToday: false, emailDays: if (n.noEmail) n.emailDays + 1 else 0 }
pure def canCloseEmailSetup(n: Notices, elapsed: int, by: NoticeActor): bool =
  bannerOf(n) == AddEmailWaiting and (by == Person or (by == Host and elapsed >= lifetimeMs(NoOffer)))
pure def closeEmailSetup(n: Notices, elapsed: int, by: NoticeActor): Notices = { ...n, emailToldToday: true }
pure def emailNeedsYou(n: Notices): bool = n.signIn != "" or n.noEmail
pure def accountNeedsYou(n: Notices): bool = n.accountNeed != ""
pure def settingsNeedsYou(n: Notices): bool = accountNeedsYou(n) or emailNeedsYou(n)
pure def canObserveSusanAlert(n: Notices, alertLine: SusanAlertLine, by: NoticeActor): bool =
  by == App and alertLine != n.susanAlert
pure def observeSusanAlert(n: Notices, alertLine: SusanAlertLine, by: NoticeActor): Notices = { ...n, susanAlert: alertLine }
pure def canObserveApp(n: Notices, app: NoticeApp, by: NoticeActor): bool = by == Host
pure def observeApp(n: Notices, app: NoticeApp, by: NoticeActor): Notices = { ...n, app: app }
pure def canAskHer(n: Notices, kind: AskKind, app: NoticeApp, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and app != NoApp
pure def askHer(n: Notices, kind: AskKind, app: NoticeApp, subject: str, by: NoticeActor): Notices =
  { ...n, asks: n.asks.append({ id: n.nextId, kind: kind, app: app, subject: subject }), nextId: n.nextId + 1 }
pure def canSettleAsk(n: Notices, id: int, by: NoticeActor): bool = by == App and n.asks.some(a => a.id == id)
pure def settleAsk(n: Notices, id: int, by: NoticeActor): Notices = { ...n, asks: n.asks.select(a => a.id != id) }
pure def alwaysOneCauseInOrder(n: Notices): bool =
  val w = bannerOf(n)
  (n.susanAlert != NoSusanAlert implies (w == NoWaiting or w == SusanAlertWaiting({ line: n.susanAlert }))) and
  (w == OfflineWaiting implies (not(n.online) and not(n.screenSaysOffline) and openAppointments(n).length() == 0)) and
  (isAccountWaiting(w) implies (n.online and not(n.accountShown) and openAppointments(n).length() == 0)) and
  (isSignInWaiting(w) implies (n.online and not(accountNeedDue(n)) and openAppointments(n).length() == 0)) and
  (w == AddEmailWaiting implies (n.online and not(accountNeedDue(n)) and not(n.signIn != "" and fresh(SignInBanner, n.signIn, n)) and openAppointments(n).length() == 0 and emailSetupDue(n))) and
  (isAskWaiting(w) implies (n.online and not(accountNeedDue(n)) and not(n.signIn != "" and fresh(SignInBanner, n.signIn, n)) and openAppointments(n).length() == 0 and not(emailSetupDue(n))))
pure def lawTheCauseHidesItsEffects(n: Notices): bool =
  not(n.online) implies (bannerOf(n) != AddEmailWaiting and not(isAccountWaiting(bannerOf(n))) and not(isSignInWaiting(bannerOf(n))) and not(isAskWaiting(bannerOf(n))))
pure def lawToldOnceADayAwayFromHome(n: Notices, kind: BannerKind, by: NoticeActor): bool =
  canCloseBanner(n, kind, by) implies
    bannerOf({ ...closeBanner(n, kind, by), place: OtherScreen }) != bannerOf(n)
pure def lawNewsGivesWay(n: Notices): bool =
  (bannerOf(n) != NoWaiting and n.shown.length() == 1 and n.shown.some(x => isBackOnline(x))) implies
    onScreen(n) == WaitingShown({ waiting: bannerOf(n) })
pure def lawClosingEmailSetupKeepsSettingsIndicator(n: Notices, elapsed: int, by: NoticeActor): bool =
  canCloseEmailSetup(n, elapsed, by) implies
    (emailNeedsYou(closeEmailSetup(n, elapsed, by)) and bannerOf(closeEmailSetup(n, elapsed, by)) != AddEmailWaiting)
pure def sometimesEmailSetupWaits(n: Notices): bool = waitingNotice(n) == AddEmailWaiting
pure def alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(n: Notices): bool =
  isAskWaiting(bannerOf(n)) implies askShown(bannerOf(n)).app != n.app
pure def alwaysOneSlotForNotices(n: Notices): bool =
  n.shown.length() > 0 implies waitingNotice(n) == NoWaiting
pure def sometimesAnAlertToSusanWaits(n: Notices): bool =
  waitingNotice(n) == SusanAlertWaiting({ line: LeaveNowTellingSusan }) and n.reminders.length() > 0
pure def sometimesOfflineWaits(n: Notices): bool = waitingNotice(n) == OfflineWaiting
pure def sometimesAnAccountNeedWaits(n: Notices): bool = isAccountWaiting(waitingNotice(n))
pure def sometimesSignInWaits(n: Notices): bool = isSignInWaiting(waitingNotice(n))
pure def sometimesAppointmentWaits(n: Notices): bool = waitingNotice(n) == AppointmentWaiting({ appointment: "event" })
pure def sometimesAChangeFromSusanWaits(n: Notices): bool =
  isAskWaiting(waitingNotice(n)) and askShown(waitingNotice(n)).kind == FamilyChange
pure def sometimesAnAskWaitsWhileItsAppIsOpen(n: Notices): bool =
  n.asks.length() > 0 and n.asks.every(a => a.app == n.app) and inFront(n)
pure def sometimesToldAgainOnHome(n: Notices): bool =
  n.place == Home and
  ((bannerOf(n) == OfflineWaiting and isTold(OfflineBanner, n.offlineCause, n)) or
   (isAccountWaiting(bannerOf(n)) and isTold(AccountBanner, n.accountNeed, n)) or
   (isSignInWaiting(bannerOf(n)) and isTold(SignInBanner, n.signIn, n)))
pure def sometimesNewsGaveWay(n: Notices): bool =
  bannerOf(n) != NoWaiting and n.shown.some(x => isBackOnline(x))
pure def sometimesSettingsNeedsYou(n: Notices): bool = settingsNeedsYou(n)
pure val signInValues = Set("", "Gmail")
pure val needValues = Set("", "PlanLapsed", "PaymentFailed")
pure val causeValues = Set("", "wifi", "inet")
pure val saysValues = Set(false, true)
pure val appValues = Set(NoApp, CallsApp, RemindersApp, DeliveryApp)
pure val alertLineValues = Set(NoSusanAlert, LeaveNowTellingSusan, UseYourPhoneTellingSusan, SusanHasYourMessage, CouldNotReachSusan, NoInternetCallSusan)
```

### Coming back online is told once, in a notice

When the connection returns, the no-internet notice goes at once, and "Back
online", "Grace can talk again.", appears once if the space is free and set-up
is not on the screen. An appointment, due sheet, decision, other notice or need
takes priority; drop the news in that case, so it cannot interrupt a reminder
or appear after the reminder. Nothing else raises "Back online". The
no-internet notice appears 2 seconds after the connection is lost, or as soon
as Wi‑Fi without internet is certain, so a short drop is never told, either
way. A new drop takes "Back online" away at once and is a new notice, even if
she closed the last one.

```quint
pure def canObserveConnection(n: Notices, online: bool, by: NoticeActor): bool = by == Host
pure def droppedLine(x: Notice, online: bool): bool = online or not(isBackOnline(x))
pure def forgetOffline(b: Banner): bool = b.kind != OfflineBanner
pure def sayBackOnline(subject: str, back: Notices): Notices =
  if (inFront(back) and not(back.blocked) and not(back.expanded) and queued(back).length() == 0 and
      sheetShows(back) == NoSheet and bannerOf(back) == NoWaiting)
    withNotice(Connectivity, NoOffer, subject, Happened, back)
  else back
pure def observeConnection(n: Notices, online: bool, by: NoticeActor): Notices =
  if (online == n.online) n
  else if (online) sayBackOnline("online", { ...n, online: true,
    told: n.told.select(b => forgetOffline(b)),
    toldToday: n.toldToday.select(b => forgetOffline(b)) })
  else withShown(n.shown.select(x => droppedLine(x, false)),
    { ...n, online: false, waiting: n.waiting.select(x => droppedLine(x, false)) })
pure def lawReconnectionNeverInterruptsAnAppointment(n: Notices): bool =
  openAppointments(n).length() > 0 implies queued(observeConnection(n, true, Host)) == queued(n)
pure def sometimesBackOnline(n: Notices): bool = n.online and queued(n).some(x => isBackOnline(x))
pure def stepBackOnlineIsToldOnce(before: Notices, via: str, after: Notices): bool =
  (via == "observeConnection" and after.online == before.online) implies
    queued(after) == queued(before)
pure def stepADropTakesBackOnlineAway(before: Notices, via: str, after: Notices): bool =
  (via == "observeConnection" and not(after.online) and before.online) implies
    queued(after).every(x => not(isBackOnline(x)))
pure def stepOnlyReconnectingSaysBackOnline(before: Notices, via: str, after: Notices): bool =
  queued(after).every(x => (isBackOnline(x) and x.id >= before.nextId) implies
    (via == "observeConnection" and after.online and not(before.online)))
```

## Story: A due reminder wakes the tablet into its sheet

> As Margaret, I want my morning reminder to come up at 8 am even if the tablet
> is asleep or I am on a website: the screen wakes and shows the reminder,
> one at a time, and Grace says it, but not while I am on a call or deciding
> something. When the car Susan booked is at the door, I want to be told the
> same way, before anything else.

### A due reminder is a sheet of its own, one at a time, that wakes the screen

A one-time or repeating reminder joins the due sheets in the order it came
due. An appointment has a waiting notice. One occurrence can occupy only
one of those places. The identity includes its source and occurrence so
two items with the same title can be answered independently. "Your car is here", reported by
[rides](../concierge/ridePlanning.md), comes before any reminder. The first
sheet shows over Home, any other screen or the browser, while no decision is
open and no call is on; the next shows when it is answered. A sheet that
comes due while the tablet sleeps wakes the screen into it, and on a tablet
Grace manages, one that comes due while another app is in front brings Grace
to the front with it ([wake](./wake.md) says how bright). On a tablet Grace
does not manage it is also an Android notification while Grace is in the
background.

On a managed tablet Android's own alarm does this, since Grace's page may be
stopped or its clock paused while the display is off. It lights the display
for at least a minute, sounds a short chime at Android's alarm volume and
opens Grace, who re-reads what is due as soon as she is on screen. Android
may refuse the opening without saying so. If Grace is not in front five
seconds later the alarm lights the display, chimes and tries once more. The
chime does not depend on the internet, on Grace's voice or on the agent.
On a tablet with a PIN, password or pattern the display lights and the chime
plays, but Android keeps its lock screen in front and the sheet shows once
she unlocks it. Grace does not show a reminder over the lock screen, where
anyone could read it.
Leaving Grace with something already due does not call her back.

On any other tablet a due reminder always posts its Android notification, and
the same soft chime takes the place of the notification's own sound. Where
Android lets Grace show a full-screen alert, and the display is off, the
notification also turns the display on and opens Grace into the sheet; behind
a PIN, password or pattern she unlocks the tablet first. Where Android does
not allow it, the notification is all there is. An appointment never asks
for a full-screen alert.

```quint
pure val dueArrivalMs: int = 5000
pure val dueDisplayMs: int = 60000
type DueDelivery = DueInGrace | DueBringsGraceForward | DueNotifiesAndroid
pure def dueDelivery(managed: bool, graceInFront: bool): DueDelivery =
  if (graceInFront) DueInGrace else if (managed) DueBringsGraceForward else DueNotifiesAndroid
pure def lawAManagedTabletBringsGraceForwardWhenDue(managed: bool, graceInFront: bool): bool =
  (dueDelivery(managed, graceInFront) == DueBringsGraceForward iff (managed and not(graceInFront))) and
  (dueDelivery(managed, graceInFront) == DueNotifiesAndroid iff (not(managed) and not(graceInFront)))
type DueKind = DueReminder | DueAppointment
pure val dueValues: Set[DueKind] = Set(DueReminder, DueAppointment)
pure def asksForTheFullScreen(delivery: DueDelivery, due: DueKind, androidAllows: bool): bool =
  delivery == DueNotifiesAndroid and due == DueReminder and androidAllows
pure def lawOnlyAReminderAsksForTheFullScreen(managed: bool, graceInFront: bool, due: DueKind, androidAllows: bool): bool =
  asksForTheFullScreen(dueDelivery(managed, graceInFront), due, androidAllows) iff
    (not(managed) and not(graceInFront) and due == DueReminder and androidAllows)
type Sheet = NoSheet | CarHereSheet | ReminderSheet({ reminder: str })
pure def sheetsMayShow(n: Notices): bool =
  not(n.blocked) and not(n.inCall) and (n.place != Background or n.managed)
pure def sheetShows(n: Notices): Sheet =
  if (not(sheetsMayShow(n))) NoSheet
  else if (n.carHere) CarHereSheet
  else if (n.dueSheet.length() > 0) ReminderSheet({ reminder: n.dueSheet.head() })
  else NoSheet
pure def isReminderSheet(s: Sheet): bool = match s { | ReminderSheet(_) => true | _ => false }
pure def wakesTheScreen(n: Notices): bool = sheetShows(n) != NoSheet and not(inFront(n))
pure def canRemindDue(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and not(isDue(n, subject))
pure def remindDue(n: Notices, subject: str, by: NoticeActor): Notices = {
  val due = { ...n, dueSheet: n.dueSheet.append(subject) }
  if (n.place == Background and not(n.managed)) { ...due, androidNotifications: n.androidNotifications.append(subject) } else due
}
pure def canObserveCar(n: Notices, carHere: bool, by: NoticeActor): bool = by == Host and carHere != n.carHere
pure def observeCar(n: Notices, carHere: bool, by: NoticeActor): Notices = { ...n, carHere: carHere }
pure def canObserveCall(n: Notices, inCall: bool, by: NoticeActor): bool = by == Host
pure def observeCall(n: Notices, inCall: bool, by: NoticeActor): Notices = { ...n, inCall: inCall }
pure def alwaysNoSheetDuringACall(n: Notices): bool = n.inCall implies sheetShows(n) == NoSheet
pure def alwaysTheCarComesFirst(n: Notices): bool =
  (n.carHere and sheetsMayShow(n)) implies sheetShows(n) == CarHereSheet
pure def sheetReminder(s: Sheet): str = match s { | ReminderSheet(due) => due.reminder | _ => "" }
pure def alwaysASheetIsADueReminder(n: Notices): bool =
  isReminderSheet(sheetShows(n)) implies (n.dueSheet.length() > 0 and sheetReminder(sheetShows(n)) == n.dueSheet.head())
pure def alwaysADueSheetWakesASleepingTablet(n: Notices): bool =
  (n.place == Asleep and n.dueSheet.length() > 0 and not(n.blocked) and not(n.inCall)) implies wakesTheScreen(n)
pure def sometimesDueSheet(n: Notices): bool = isReminderSheet(sheetShows(n))
pure def sometimesASheetWakesTheTablet(n: Notices): bool = wakesTheScreen(n) and n.place == Asleep
pure def sometimesTheCarIsHere(n: Notices): bool = sheetShows(n) == CarHereSheet
pure def sometimesSheetWaitsForACall(n: Notices): bool = n.inCall and n.dueSheet.length() > 0
pure def sometimesTwoSheetsInLine(n: Notices): bool = n.dueSheet.length() > 1
```

### A due reminder chimes softly once each time it asks, even on a muted tablet

When a reminder's sheet comes on screen Grace plays two soft notes, once for
each time she asks: at its time, half an hour later, and when the quarter
hour of Later is over. The notes are a sound file in the app. They need no
internet, no voice and no agent, and Grace never makes them by speaking.

They play at Android's alarm volume, which muting the tablet or turning its
sound down leaves alone. If the alarm volume is below a quarter of its range,
the chime plays at a quarter and then puts the alarm volume back.

An alarm that chimed to bring Grace forward or beside an Android
notification has already told her: the reminder's sheet that opens within the
minute after it stays quiet. On Grace's screen an appointment, a notice and
the car never play these notes. No sheet shows while a call rings or is under
way, so nothing chimes then; the sheet that waited chimes when it shows, and
Android's alarm keeps quiet too while the tablet is in a call.

One setting in Reminders, "Play a chime for my reminders", turns the chime
off, the alarm's too. It starts on, and the tablet keeps the choice through a
restart. The sheet still shows and Grace still says the reminder unless her
voice is off as well. The setting is for reminders only: the alarm that brings
Grace forward for an appointment sounds the same notes whatever she chose.

```quint
pure val chimeFloorPercent: int = 25
pure val sinceChimeValues = Set(0, dueDisplayMs, dueDisplayMs + 1)
pure def canChimeDue(n: Notices, by: NoticeActor): bool =
  by == App and n.chimeReminders and n.place != Background and
    isReminderSheet(sheetShows(n)) and sheetReminder(sheetShows(n)) != n.chimed
pure def chimeDue(n: Notices, by: NoticeActor): Notices = { ...n, chimed: sheetReminder(sheetShows(n)) }
pure def canSetChimeReminders(n: Notices, chime: bool, by: NoticeActor): bool = by == Person
pure def setChimeReminders(n: Notices, chime: bool, by: NoticeActor): Notices = { ...n, chimeReminders: chime }
pure def alarmChimes(due: DueKind, chimeOn: bool, calling: bool): bool =
  not(calling) and (chimeOn or due == DueAppointment)
pure def sheetChimes(chimeOn: bool, alarmChimed: bool, sinceChime: int): bool =
  chimeOn and not(alarmChimed and sinceChime <= dueDisplayMs)
pure def lawAReminderChimesOnceEachTimeItAsks(n: Notices, by: NoticeActor): bool =
  canChimeDue(n, by) implies not(canChimeDue(chimeDue(n, by), by))
pure def lawOnlyAReminderSheetChimes(n: Notices, by: NoticeActor): bool =
  canChimeDue(n, by) implies (isReminderSheet(sheetShows(n)) and not(n.inCall) and not(n.carHere))
pure def lawTheChimeSettingSilencesEveryChime(n: Notices, by: NoticeActor, calling: bool, alarmChimed: bool, sinceChime: int): bool =
  not(canChimeDue(setChimeReminders(n, false, Person), by)) and
    not(alarmChimes(DueReminder, false, calling)) and not(sheetChimes(false, alarmChimed, sinceChime))
pure def lawTheAlarmsChimeStandsForTheSheetItOpens(chimeOn: bool, alarmChimed: bool, sinceChime: int): bool =
  sheetChimes(chimeOn, alarmChimed, sinceChime) iff (chimeOn and (not(alarmChimed) or sinceChime > dueDisplayMs))
pure def lawNoAlarmChimeDuringACall(due: DueKind, chimeOn: bool): bool = not(alarmChimes(due, chimeOn, true))
pure def lawTheChimeSettingLeavesAnAppointmentsAlarmAlone(chimeOn: bool, calling: bool): bool =
  alarmChimes(DueAppointment, chimeOn, calling) iff not(calling)
pure def sometimesAReminderChimed(n: Notices): bool = n.chimed != ""
```

### Grace speaks only when the person asks, or to say the reminder on its sheet

Grace never speaks a notice or a notification of her own accord. When the
person asks her to read what is on the screen, or asks what's new, she reads
the notice showing, or else the waiting notice, once. Of her own accord she
says only the reminder whose sheet is showing, and only while the person has
not turned her reminders' voice off; no call is on then, since no sheet shows
during a call. The calendar says how often: at its time and once more half an
hour later. "Stop saying my reminders" turns the voice off and "Say my
reminders again" turns it back on, and so does the switch "Say my reminders
out loud" in Reminders; the sheet and its chime stay either way.

```quint
pure def canReadAloud(n: Notices, by: NoticeActor): bool =
  by == Person and (n.shown.length() == 1 or waitingNotice(n) != NoWaiting)
pure def readAloud(n: Notices, by: NoticeActor): Notices = { ...n, spoken: n.spoken + 1 }
pure def canSpeakDueReminder(n: Notices, by: NoticeActor): bool =
  by == App and isReminderSheet(sheetShows(n)) and n.speakReminders
pure def speakDueReminder(n: Notices, by: NoticeActor): Notices = { ...n, spoken: n.spoken + 1 }
pure def canSetSpeakReminders(n: Notices, speak: bool, by: NoticeActor): bool = by == Person
pure def setSpeakReminders(n: Notices, speak: bool, by: NoticeActor): Notices = { ...n, speakReminders: speak }
pure def stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(before: Notices, via: str, after: Notices): bool =
  after.spoken > before.spoken implies
    (via == "readAloud" or
      (via == "speakDueReminder" and isReminderSheet(sheetShows(before)) and before.speakReminders and not(before.inCall)))
pure def sometimesReadAloud(n: Notices): bool = n.spoken > 0
pure def sometimesRemindersQuiet(n: Notices): bool = not(n.speakReminders) and isReminderSheet(sheetShows(n))
```

## Story: Hear about an appointment wherever I am

> As Margaret, I want an appointment that comes up to reach me wherever I am
> in Grace, and to dismiss it once.

### A due appointment waits in the notice place, and reaches Android only on a tablet Grace does not manage

An appointment that comes due is the waiting notice, on Home or any other
screen, as the rule above orders it. When Grace is in the background on a
tablet she does not manage, every appointment and reminder that is due and
not dismissed is an Android notification with the same words, whether it
came due there or before Grace left the front. Tapping the notification
brings Grace forward on Home and removes it from Android. A tablet Grace
manages posts nothing to Android. An appointment that comes due there while
the display is off or another app is in front lights the display, chimes and
brings Grace to the front as a due reminder does. Its notice then shows, or
waits behind Grace's own sleep screen, which only a touch, the wake phrase or
a sheet opens ([wake](./wake.md)). Grace learns from Android whether she
manages the tablet when she starts, and does not manage it until Android says
so. When Android does not answer she asks again every 30 seconds until it does.

```quint
pure def canRemind(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and not(isDue(n, subject))
pure def remind(n: Notices, subject: str, by: NoticeActor): Notices = {
  val due = withoutNews(n.shown, { ...n, reminders: n.reminders.append(subject) })
  if (n.place == Background and not(n.managed)) { ...due, androidNotifications: n.androidNotifications.append(subject) }
  else due
}
pure def canOpenAndroidNotification(n: Notices, subject: str, by: NoticeActor): bool =
  by == Person and n.androidNotifications.includes(subject)
pure def openAndroidNotification(n: Notices, subject: str, by: NoticeActor): Notices =
  { ...n, place: Home, androidNotifications: n.androidNotifications.select(r => r != subject) }
pure def isDue(n: Notices, subject: str): bool = n.reminders.includes(subject) or n.dueSheet.includes(subject)
pure def canObserveTablet(n: Notices, managed: bool, by: NoticeActor): bool = by == Host and managed != n.managed
pure def observeTablet(n: Notices, managed: bool, by: NoticeActor): Notices =
  { ...n, managed: managed,
    androidNotifications: if (managed) List() else if (n.place == Background) everyReminderPosted(n) else n.androidNotifications }
pure def alwaysNotificationsAreDueReminders(n: Notices): bool =
  n.androidNotifications.every(r => isDue(n, r))
pure def alwaysEveryDueReminderReachesAndroidInTheBackground(n: Notices): bool =
  (n.place == Background and not(n.managed)) implies
    (n.reminders.every(r => n.androidNotifications.includes(r)) and n.dueSheet.every(r => n.androidNotifications.includes(r)))
pure def alwaysAManagedTabletPostsNothingToAndroid(n: Notices): bool =
  n.managed implies n.androidNotifications.length() == 0
pure def sometimesAndroidNotification(n: Notices): bool = n.androidNotifications.length() > 0
pure def sometimesAManagedTabletHasSomethingDue(n: Notices): bool = n.managed and n.reminders.length() > 0
```

### Only the calendar dismisses an appointment or a reminder, and then it is gone everywhere

✕ and See details close just the current showing. They leave the calendar
and its due state intact, including on a managed tablet. Moving between
screens and receiving the same list again do not repeat a closed notice.
When Calendar withdraws that occurrence, its closed status goes with it.
A later Remind me time can then announce it again. An answer on a general
reminder's sheet or in the Companion is recorded by its source. Only the
source's confirmation takes a due item out of the notice list, its sheet
and Android notifications.

```quint
pure def canCloseAppointment(n: Notices, subject: str, by: NoticeActor): bool =
  by == Person and bannerOf(n) == AppointmentWaiting({ appointment: subject })
pure def closeAppointment(n: Notices, subject: str, by: NoticeActor): Notices =
  { ...n, closedAppointments: n.closedAppointments.concat(openAppointments(n)) }
pure def canDismissReminder(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and isDue(n, subject)
pure def withoutReminder(subject: str, n: Notices): Notices = { ...n,
  reminders: n.reminders.select(r => r != subject),
  closedAppointments: n.closedAppointments.select(r => r != subject),
  androidNotifications: n.androidNotifications.select(r => r != subject),
  dueSheet: n.dueSheet.select(r => r != subject) }
pure def dismissReminder(n: Notices, subject: str, by: NoticeActor): Notices = withoutReminder(subject, n)
pure def reminderGone(n: Notices, subject: str): bool =
  not(isDue(n, subject)) and not(n.androidNotifications.includes(subject))
pure def lawDismissedEverywhere(n: Notices, subject: str, by: NoticeActor): bool =
  canDismissReminder(n, subject, by) implies reminderGone(dismissReminder(n, subject, by), subject)
pure def lawClosingKeepsAppointmentDue(n: Notices, subject: str, by: NoticeActor): bool =
  closeAppointment(n, subject, by).reminders == n.reminders and
    closeAppointment(n, subject, by).androidNotifications == n.androidNotifications
pure def lawOnlyTheCalendarDismisses(n: Notices, id: int, elapsed: int, by: NoticeActor): bool =
  expire(n, id, elapsed, by).reminders == n.reminders and act(n, id, by).reminders == n.reminders and
    closeToast(n, id, by).reminders == n.reminders
```

### Only what is due reaches Android, and a new one only while Grace is in the background

Nothing else becomes an Android notification: no new-mail notification in
this delivery. A notification is posted only while Grace is in the
background on a tablet she does not manage, and stays after she comes back
to the front until it is tapped or what it is about is dismissed. A notice
raised while Grace is asleep or in the background is not kept for later,
because it described a moment that has passed; leaving the front closes the
notice showing and the ones waiting, and each closed Undo is withdrawn by its
source. Coming back to Home or another screen shows the next notice raised
from then on.

```quint
pure def everyReminderPosted(n: Notices): List[str] =
  val posted = n.androidNotifications.concat(n.reminders.select(r => not(n.androidNotifications.includes(r))))
  posted.concat(n.dueSheet.select(r => not(posted.includes(r))))
pure def canMove(n: Notices, place: Place, by: NoticeActor): bool = by == Host
pure def move(n: Notices, place: Place, by: NoticeActor): Notices =
  if (place == Background or place == Asleep or place == SetUp)
    { ...n, place: place, shown: List(), waiting: List(),
      androidNotifications: if (place == Background and not(n.managed)) everyReminderPosted(n) else n.androidNotifications }
  else withShown(n.shown, { ...n, place: place })
pure def lawMovingInFrontKeepsTheLine(n: Notices, place: Place, by: NoticeActor): bool =
  (place == Home or place == OtherScreen) implies queued(move(n, place, by)) == queued(n)
pure def stepAndroidOnlyInTheBackground(before: Notices, after: Notices): bool =
  after.androidNotifications.every(r => before.androidNotifications.includes(r) or after.place == Background)
pure def alwaysNoToastInTheBackground(n: Notices): bool =
  not(inFront(n)) implies queued(n).length() == 0
```
