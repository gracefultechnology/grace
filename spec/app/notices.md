# Notices and Android notifications

Every short message Grace puts in front of the person comes through this one
owner and looks the same: one white card, centered 24 pixels above the bottom
edge of the screen beside the rail, over everything, on every screen. It never
moves from there. It has an icon, a title, sometimes one line, at most one
button (or Undo) and a ✕. It tells what just happened ("Moved to Trash" with
Undo, "Saved to Files", "Back online") or what needs her (a due reminder, no
internet, an email to sign in to again, no email added). A notice announces;
the need keeps a home on the screen until it is resolved: the rail's Wi‑Fi
mark, the grey Ask Grace orb, a Home card's status line, an empty card and a
red dot on Settings ([the shell](./shell.md), [Email across
accounts](./mailboxes.md), [Calendars across accounts](./calendars.md)), so
closing a notice never loses anything (`packages/design-system/design.md`,
Notices). A reminder that comes due while Grace is not in front is an Android
notification. The calendar, Email, Files, Settings and the connection raise
notices here; each still owns what its notice is about. [The calendar
view](./calendarView.md) owns whether a reminder is due, [Email](./email.md)
owns the Undo it offers and withdraws it when it no longer applies, and [the
shell](./shell.md) owns whether the tablet is online. The rules call what just
happened a toast and what needs her a banner; on the screen both are the one
notice, and only one shows.

The prototype's messages are all raised here: "Saved to your calendar" and
"Deleted" with the event's title from the calendar
(`prototype/index.html:2173–2176`), "Connected to" with the
network's name from the Wi-Fi page (`:2035`), "The internet isn't connected.
Tap Wi-Fi to fix it." when the person opens the internet while offline
(`:2249–2250`), Email's and Files' own messages, and "Back online" and the
reminder toast below. Email can open offline to show saved mail and keep an
outgoing message in Outbox. Fresh provider reads and sending need a connection. Its
"In the full version…" toasts and the "Hey Grace is off" toast are demo messages with no
counterpart in this delivery.

The prototype's toast replaces whatever toast was showing
(`prototype/index.html:1825–1826`), so a second message could wipe an Undo
the person was reaching for. Here notices queue instead and show one at a
time.

Open proposals, not decided and not built: a new appointment's default
Remind me (the morning of the day plus 1 hour before), whether Grace reads a
reminder aloud when sound is on, and whether other Android apps'
notifications ever reach her (proposed: no). The design's chime when a
reminder wakes the screen is not built: the tablet has no chime of its own yet.

Grace does not speak a notice. It is written on the screen, and she reads it
aloud only when the person asks her to.

## Story: See one message at a time, in the order things happened

> As a person using Grace, I want each short message to stay long enough to
> read and act on, and never to be wiped away by the next one.

### One toast shows at a time and the others wait their turn in order

A notice is raised by its source with what it is about (a message, an event,
a file) and at most one action: Undo, from Email or Settings. "Back online" is
raised only by the connection rule below. Her own actions come first: a new
toast joins the end of the line, and while one is showing the others wait, so
toasts show first come, first shown. "Back online" is background news: it
shows only when nothing else would, and anything raised after it takes its
place at once, since news is dropped rather than shown late. A toast waiting
shows as soon as nothing stops it.

```quint
type NoticeActor = Person | App | Host
type Source = Calendar | Email | Files | Connectivity | Settings
type Offer = NoOffer | Undo
type Place = Home | OtherScreen | SetUp | Background
type Notice = { id: int, source: Source, offer: Offer, subject: str }
type BannerKind = NoBanner | OfflineBanner | SignInBanner | AddEmailBanner | ReminderBanner
type Banner = { kind: BannerKind, subject: str }
type Notices = {
  shown: List[Notice], waiting: List[Notice], nextId: int,
  place: Place, screenSaysOffline: bool, blocked: bool, online: bool, offlineCause: str,
  signIn: str, noEmail: bool, emailDays: int, told: List[Banner], toldToday: List[Banner],
  reminders: List[str], androidNotifications: List[str], spoken: int
}
pure val initial: Notices = {
  shown: List(), waiting: List(), nextId: 0,
  place: Home, screenSaysOffline: false, blocked: false, online: true, offlineCause: "",
  signIn: "", noEmail: false, emailDays: 0, told: List(), toldToday: List(),
  reminders: List(), androidNotifications: List(), spoken: 0
}
pure def offerFits(source: Source, offer: Offer): bool =
  offer == NoOffer or source == Email or source == Settings
pure def isBackOnline(x: Notice): bool = x.source == Connectivity and x.subject == "online"
pure def withShown(shown: List[Notice], n: Notices): Notices =
  if (shown.length() == 0 and not(n.blocked) and n.place != Background and n.waiting.length() > 0)
    { ...n, shown: List(n.waiting.head()), waiting: n.waiting.tail() }
  else { ...n, shown: shown }
pure def notNews(line: List[Notice]): List[Notice] = line.select(x => not(isBackOnline(x)))
pure def withoutNews(shown: List[Notice], n: Notices): Notices =
  withShown(notNews(shown), { ...n, waiting: notNews(n.waiting) })
pure def joined(source: Source, offer: Offer, subject: str, id: int, quiet: Notices): Notices =
  withShown(quiet.shown, { ...quiet,
    waiting: quiet.waiting.append({ id: id, source: source, offer: offer, subject: subject }), nextId: id + 1 })
pure def withNotice(source: Source, offer: Offer, subject: str, n: Notices): Notices =
  if (n.place == Background) n else joined(source, offer, subject, n.nextId, withoutNews(n.shown, n))
pure def canRaise(n: Notices, source: Source, offer: Offer, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and offerFits(source, offer) and
    not(isBackOnline({ id: n.nextId, source: source, offer: offer, subject: subject }))
pure def raise(n: Notices, source: Source, offer: Offer, subject: str, by: NoticeActor): Notices =
  withNotice(source, offer, subject, n)
pure def queued(n: Notices): List[Notice] = n.shown.concat(n.waiting)
pure def alwaysOneToastAtATime(n: Notices): bool = n.shown.length() <= 1
pure def lawANewNoticeJoinsTheEndOfTheLine(source: Source, offer: Offer, subject: str, n: Notices): bool =
  n.place != Background implies
    queued(withNotice(source, offer, subject, n)) ==
      notNews(queued(n)).append({ id: n.nextId, source: source, offer: offer, subject: subject })
pure def lawClosingLeavesTheRestInOrder(n: Notices): bool = queued(withShown(List(), n)) == n.waiting
pure def alwaysAWaitingToastShowsWhenItCan(n: Notices): bool =
  (n.waiting.length() > 0 and not(n.blocked) and n.place != Background) implies n.shown.length() == 1
pure def alwaysEachActionFitsItsSource(n: Notices): bool =
  queued(n).every(x => offerFits(x.source, x.offer))
pure def sometimesASecondToastWaitsForTheFirst(n: Notices): bool =
  n.shown.length() == 1 and n.waiting.length() > 0
pure def sometimesUndoShown(n: Notices): bool = n.shown.some(x => x.offer == Undo)
pure val subjectValues = Set("message", "event")
```

### Each notice has its own number, below the next one to be given

Each notice is given a number when it is raised, one higher than the last,
and keeps it while it is showing or waiting. No two notices in the line share
a number, and none has a number not yet given. The host's timer, the
person's buttons and a source taking its notice back name the notice by that
number, so a timer left over from an earlier toast never closes a later one.

```quint
pure def hasItsOwnNumber(line: List[Notice], x: Notice): bool =
  line.select(y => y.id == x.id).length() == 1
pure def alwaysEachNoticeHasItsOwnNumber(n: Notices): bool =
  queued(n).every(x => x.id < n.nextId and hasItsOwnNumber(queued(n), x))
```

### A toast leaves after 10 seconds, sooner when she closes it or acts, or when the next waits

Every toast leaves by itself after 10 seconds, long enough to read and act on
without hurry. One that another toast waits behind stays at least 3 seconds,
then gives way, so a second action is never kept waiting long. The host's
timer closes only the toast showing now, and the time counts from when it was
last shown. The person may close the toast showing or press its action at any
time, and pressing the action closes it. The host sends the action to the
toast's source: Undo to Email's or Settings' undo. Every closed Undo toast is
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
change to that message, whichever comes before the toast closes. The notice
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

> As a person deciding something, I want nothing to cover the question in
> front of me.

### No notice shows over a commitment review or a website's question

While a commitment review (a payment, a sent email, a booking) or a website's
own question is open, no notice shows. A toast that was showing
goes back to the front of the line and shows again, with its whole lifetime,
once the decision is closed; the others keep waiting behind it.

```quint
pure def canCover(n: Notices, blocked: bool, by: NoticeActor): bool = by == App
pure def cover(n: Notices, blocked: bool, by: NoticeActor): Notices =
  if (blocked) { ...n, blocked: true, shown: List(), waiting: n.shown.concat(n.waiting) }
  else withShown(n.shown, { ...n, blocked: false })
pure def alwaysNothingCoversADecision(n: Notices): bool =
  n.blocked implies (n.shown.length() == 0 and bannerOf(n).kind == NoBanner)
pure def lawCoveringKeepsTheLine(n: Notices, blocked: bool, by: NoticeActor): bool =
  queued(cover(n, blocked, by)) == queued(n)
pure def sometimesAToastWaitsForADecision(n: Notices): bool = n.blocked and n.waiting.length() > 0
```

## Story: See what needs me, wherever I am

> As a person using Grace, I want to be told at once, where I am looking, if
> the internet is down, an account needs me or something is coming up, and
> then to be left alone, with the need still on the screen where I can find it.

### One notice says what needs her, a reminder first, and leaves after 10 seconds

One shows at a time, the first of:

- a reminder that came due, with its event's title, day, time and place, and
  See details; several due at once merge into "2 appointments coming up";
- a blocker: the tablet has no internet, "No internet right now", or
  "Connected, but no internet" on Wi‑Fi, over "Grace and email need it.", with
  Connect or Get help, which opens its Settings page;
- a blocker: an account whose shown Email or Calendar needs her to sign in
  again, "<Name> needs you to sign in" over "Until you do, new email and
  appointments won't come in.", with Sign in, which opens that account's
  sign-in; several merge into "Gmail and Outlook need you to sign in";
- set-up, on Home only with Grace closed, and only on the first 3 days
  without it: no email shows its mail, because none was added, each one's
  Email is off, or a signed-in tablet's Grace account may not read Google mail:
  "Add your email" over "Then your messages, appointments and photos show up
  here.", with Add email, which opens Settings › Email & calendar › Add an
  email.

The cause hides its effects: offline, there is no sign-in or Add your email
notice, since she could not do either. While set-up is on the screen there is
no no-internet notice: before Wi‑Fi, being offline is expected, and set-up is
itself the way online. Every one leaves after 10 seconds, or
sooner with ✕ or its button, except a reminder, which stays until she taps
See details or ✕, because a missed appointment is the costly failure. Its ✕
closes this showing only: the reminder comes again at the appointment's next
Remind me time, which the calendar reports as due again, never on a snooze.
There is no Later. A need still open is announced again once a day, on her
first visit to Home, so the host starts a new day at midnight. A need that
changes is a new notice at once: no Wi‑Fi becoming Wi‑Fi without internet, or
another account signing out. A need that ends takes its notice away at once.

Say it once, where she is looking: there is no no-internet notice while she is
on Email, the browser or Settings › Wi‑Fi, or while Grace's window is open,
since each says it itself. If she leaves that screen while it is still
offline, the notice is how it reaches her.

The host tells this owner which accounts to name and whether any email shows
its mail, as it tells it whether the tablet is online and why not. [Email
across accounts](./mailboxes.md) decides whether any email shows its mail and
which shown mailboxes need sign-in. [Calendars across
accounts](./calendars.md) supplies the calendars that need sign-in.

```quint
pure def isTold(kind: BannerKind, subject: str, n: Notices): bool =
  n.told.includes({ kind: kind, subject: subject })
pure def toldToday(kind: BannerKind, subject: str, n: Notices): bool =
  n.toldToday.includes({ kind: kind, subject: subject })
pure def fresh(kind: BannerKind, subject: str, n: Notices): bool =
  not(toldToday(kind, subject, n)) and (not(isTold(kind, subject, n)) or n.place == Home)
pure def openReminders(n: Notices): List[str] =
  n.reminders.select(r => not(isTold(ReminderBanner, r, n)))
pure val setUpDays = 3
pure def bannerOf(n: Notices): Banner =
  val open = openReminders(n)
  if (n.place == Background or n.blocked) { kind: NoBanner, subject: "" }
  else if (open.length() > 0) { kind: ReminderBanner, subject: open.head() }
  else if (not(n.online) and not(n.screenSaysOffline) and n.place != SetUp and fresh(OfflineBanner, n.offlineCause, n)) { kind: OfflineBanner, subject: n.offlineCause }
  else if (n.online and n.signIn != "" and fresh(SignInBanner, n.signIn, n)) { kind: SignInBanner, subject: n.signIn }
  else if (n.online and n.noEmail and n.place == Home and n.emailDays < setUpDays and fresh(AddEmailBanner, "", n)) { kind: AddEmailBanner, subject: "" }
  else { kind: NoBanner, subject: "" }
pure val noticeClosesItselfMs = 10000
pure def canCloseBanner(n: Notices, kind: BannerKind, by: NoticeActor): bool =
  kind != NoBanner and bannerOf(n).kind == kind and (by == Person or (by == Host and kind != ReminderBanner))
pure def closeBanner(n: Notices, kind: BannerKind, by: NoticeActor): Notices =
  if (kind == ReminderBanner)
    { ...n, told: n.told.concat(openReminders(n).listMap(r => { kind: ReminderBanner, subject: r })) }
  else { ...n, told: n.told.append(bannerOf(n)), toldToday: n.toldToday.append(bannerOf(n)) }
pure def canStartDay(n: Notices, by: NoticeActor): bool = by == Host
pure def startDay(n: Notices, by: NoticeActor): Notices =
  { ...n, toldToday: List(), emailDays: if (n.noEmail) n.emailDays + 1 else 0 }
pure def canObserveScreen(n: Notices, says: bool, by: NoticeActor): bool = by == Host
pure def observeScreen(n: Notices, says: bool, by: NoticeActor): Notices = { ...n, screenSaysOffline: says }
pure def canObserveCause(n: Notices, cause: str, by: NoticeActor): bool = by == Host
pure def observeCause(n: Notices, cause: str, by: NoticeActor): Notices = { ...n, offlineCause: cause }
pure def stillTrue(b: Banner, signIn: str, noEmail: bool): bool =
  (b.kind == SignInBanner implies b.subject == signIn) and (b.kind == AddEmailBanner implies noEmail)
pure def canObserveAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): bool = by == Host
pure def observeAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): Notices =
  val after = { ...n, signIn: signIn, noEmail: noEmail, emailDays: if (noEmail) n.emailDays else 0,
    told: n.told.select(b => stillTrue(b, signIn, noEmail)), toldToday: n.toldToday.select(b => stillTrue(b, signIn, noEmail)) }
  if (bannerOf(after).kind != NoBanner) withoutNews(after.shown, after) else after
pure def settingsNeedsYou(n: Notices): bool = n.signIn != "" or n.noEmail
pure def alwaysTheNoticeShownIsTrue(n: Notices): bool =
  val shown = bannerOf(n)
  val open = openReminders(n)
  (shown.kind == OfflineBanner implies (not(n.online) and not(n.screenSaysOffline) and n.place != SetUp and open.length() == 0)) and
  (shown.kind == SignInBanner implies (n.online and shown.subject == n.signIn and open.length() == 0)) and
  (shown.kind == AddEmailBanner implies (n.online and n.noEmail and n.place == Home and n.emailDays < setUpDays and open.length() == 0)) and
  (shown.kind == ReminderBanner implies (n.reminders.includes(shown.subject) and not(isTold(ReminderBanner, shown.subject, n))))
pure def lawTheCauseHidesItsEffects(n: Notices): bool =
  not(n.online) implies (bannerOf(n).kind != SignInBanner and bannerOf(n).kind != AddEmailBanner)
pure def lawToldOnceADayAwayFromHome(n: Notices, kind: BannerKind, by: NoticeActor): bool =
  (canCloseBanner(n, kind, by) and kind != ReminderBanner) implies
    bannerOf({ ...closeBanner(n, kind, by), place: OtherScreen }) != bannerOf(n)
pure def sometimesOfflineBanner(n: Notices): bool = bannerOf(n).kind == OfflineBanner
pure def sometimesSignInBanner(n: Notices): bool = bannerOf(n).kind == SignInBanner
pure def sometimesAddEmailBanner(n: Notices): bool = bannerOf(n).kind == AddEmailBanner
pure def sometimesReminderBanner(n: Notices): bool = bannerOf(n).kind == ReminderBanner
pure def sometimesToldAgainOnHome(n: Notices): bool =
  n.place == Home and bannerOf(n).kind != NoBanner and bannerOf(n).kind != ReminderBanner and
    isTold(bannerOf(n).kind, bannerOf(n).subject, n)
pure def sometimesSettingsNeedsYou(n: Notices): bool = settingsNeedsYou(n)
pure val signInValues = Set("", "Gmail")
pure val causeValues = Set("", "wifi", "inet")
pure val saysValues = Set(false, true)
```

### The notice that shows is the one that ranks first

Her own action (a toast with Undo or one from Calendar, Email, Files or
Settings) ranks first, then a reminder, then a blocker, then set-up, then
background news. So a toast shows before a banner, except "Back online", which
gives way to any banner. A higher one takes the screen at once; a lower one
waits until it is gone.

```quint
type OnScreen = NothingShown | ToastShown({ notice: Notice }) | BannerShown({ banner: Banner })
pure def onScreen(n: Notices): OnScreen =
  val banner = bannerOf(n)
  if (n.shown.length() == 1 and not(isBackOnline(n.shown.head()) and banner.kind != NoBanner)) ToastShown({ notice: n.shown.head() })
  else if (banner.kind != NoBanner) BannerShown({ banner: banner })
  else NothingShown
pure def lawNewsGivesWay(n: Notices): bool =
  (bannerOf(n).kind != NoBanner and n.shown.length() == 1 and n.shown.some(x => isBackOnline(x))) implies
    onScreen(n) == BannerShown({ banner: bannerOf(n) })
pure def sometimesNewsGaveWay(n: Notices): bool =
  bannerOf(n).kind != NoBanner and n.shown.some(x => isBackOnline(x))
```

### Coming back online is told once, if nothing else is showing

When the connection returns, the no-internet notice goes at once, and "Back
online", "Grace can talk again.", says so if nothing else is showing then and
set-up is not on the screen; otherwise it is dropped. Nothing else raises "Back online". The no-internet
notice appears 2 seconds after the connection is lost, or as soon as Wi‑Fi
without internet is certain, so a short drop is never told, either way. A new
drop takes "Back online" away at once and is a new notice, even if she closed
the last one.

```quint
pure def canObserveConnection(n: Notices, online: bool, by: NoticeActor): bool = by == Host
pure def droppedLine(x: Notice, online: bool): bool = online or not(isBackOnline(x))
pure def forgetOffline(b: Banner): bool = b.kind != OfflineBanner
pure def sayBackOnline(subject: str, back: Notices): Notices =
  if (queued(back).length() == 0 and bannerOf(back).kind == NoBanner and back.place != SetUp) withNotice(Connectivity, NoOffer, subject, back) else back
pure def observeConnection(n: Notices, online: bool, by: NoticeActor): Notices =
  if (online == n.online) n
  else if (online) sayBackOnline("online", { ...n, online: true, told: n.told.select(b => forgetOffline(b)), toldToday: n.toldToday.select(b => forgetOffline(b)) })
  else withShown(n.shown.select(x => droppedLine(x, false)),
    { ...n, online: false, waiting: n.waiting.select(x => droppedLine(x, false)) })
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

## Story: Hear about a reminder wherever I am

> As a person, I want a reminder that comes due to reach me on Home, on any
> other screen, when Grace is not in front and when the tablet sleeps.

### A due reminder is a notice on every screen and an Android notification in the background

A reminder that comes due shows as the notice, over any screen, ahead of any
blocker and in place of "Back online". When Grace is not in front, every
reminder that is due and not dismissed is an Android notification with the
same words, whether it came due there or before Grace left the front, and the
notice is waiting when she is back. While the tablet sleeps with Grace in
front, a reminder that comes due wakes the screen; a blocker or
set-up waits until she wakes it, and news from while it slept is dropped.
Tapping the notification brings Grace forward on Home and removes it from
Android.

```quint
pure def canRemind(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and not(n.reminders.includes(subject))
pure def remind(n: Notices, subject: str, by: NoticeActor): Notices = {
  val due = withoutNews(n.shown, { ...n, reminders: n.reminders.append(subject) })
  if (n.place == Background) { ...due, androidNotifications: n.androidNotifications.append(subject) }
  else due
}
pure def canOpenAndroidNotification(n: Notices, subject: str, by: NoticeActor): bool =
  by == Person and n.androidNotifications.includes(subject)
pure def openAndroidNotification(n: Notices, subject: str, by: NoticeActor): Notices =
  { ...n, place: Home, androidNotifications: n.androidNotifications.select(r => r != subject) }
pure def alwaysNotificationsAreDueReminders(n: Notices): bool =
  n.androidNotifications.every(r => n.reminders.includes(r))
pure def alwaysEveryDueReminderReachesAndroidInTheBackground(n: Notices): bool =
  n.place == Background implies n.reminders.every(r => n.androidNotifications.includes(r))
pure def sometimesAndroidNotification(n: Notices): bool = n.androidNotifications.length() > 0
```

### A reminder leaves when the calendar says it is no longer due, and comes back when it is due again

The ✕ and See details close this showing of a reminder only; nothing here
dismisses it for good, and there is no snooze. The reminder leaves the screen
and Android when the calendar view reports it no longer due, because its time
has passed, the appointment began or changed, or she dismissed it on the
event. A reminder the calendar reports due again, at the appointment's next
Remind me time, is new and shows again.

```quint
pure def canDismissReminder(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and n.reminders.includes(subject)
pure def withoutReminder(subject: str, n: Notices): Notices = { ...n,
  reminders: n.reminders.select(r => r != subject),
  androidNotifications: n.androidNotifications.select(r => r != subject),
  told: n.told.select(b => not(b.kind == ReminderBanner and b.subject == subject)) }
pure def dismissReminder(n: Notices, subject: str, by: NoticeActor): Notices =
  withoutReminder(subject, n)
pure def reminderGone(n: Notices, subject: str): bool =
  not(n.reminders.includes(subject)) and not(n.androidNotifications.includes(subject))
pure def lawDismissedEverywhere(n: Notices, subject: str, by: NoticeActor): bool =
  canDismissReminder(n, subject, by) implies reminderGone(dismissReminder(n, subject, by), subject)
pure def lawOnlyTheCalendarDismisses(n: Notices, id: int, elapsed: int, by: NoticeActor): bool =
  expire(n, id, elapsed, by).reminders == n.reminders and act(n, id, by).reminders == n.reminders and
    closeToast(n, id, by).reminders == n.reminders
```

### Only reminders reach Android, and a new one only while Grace is in the background

Nothing else becomes an Android notification: no new-mail notification in
this delivery. A reminder's notification is posted only while Grace is in
the background, and stays after she comes back to the front until it is
tapped or its reminder is dismissed. A toast raised while Grace is in the
background is not kept for later, because it described a moment that has
passed; leaving the foreground closes the toast showing and the ones
waiting, and each closed Undo is withdrawn by its source. Coming back to
Home or another screen shows the next toast raised from then on.

```quint
pure def everyReminderPosted(n: Notices): List[str] =
  n.androidNotifications.concat(n.reminders.select(r => not(n.androidNotifications.includes(r))))
pure def canMove(n: Notices, place: Place, by: NoticeActor): bool = by == Host
pure def move(n: Notices, place: Place, by: NoticeActor): Notices =
  if (place == Background)
    { ...n, place: Background, shown: List(), waiting: List(), androidNotifications: everyReminderPosted(n) }
  else withShown(n.shown, { ...n, place: place })
pure def lawMovingInFrontKeepsTheLine(n: Notices, place: Place, by: NoticeActor): bool =
  place != Background implies queued(move(n, place, by)) == queued(n)
pure def stepAndroidOnlyInTheBackground(before: Notices, after: Notices): bool =
  after.androidNotifications.every(r => before.androidNotifications.includes(r) or after.place == Background)
pure def alwaysNoToastInTheBackground(n: Notices): bool =
  n.place == Background implies queued(n).length() == 0
```

## Story: Hear a notice when I ask

> As a person, I want Grace to stay quiet about notices unless I ask her to
> read one.

### Grace reads a notice aloud only when the person asks

Grace never speaks a notice or a notification of her own accord.
When the person asks her to read what is on the screen, she reads the one
showing, once.

```quint
pure def canReadAloud(n: Notices, by: NoticeActor): bool =
  by == Person and (n.shown.length() == 1 or bannerOf(n).kind != NoBanner)
pure def readAloud(n: Notices, by: NoticeActor): Notices = { ...n, spoken: n.spoken + 1 }
pure def stepGraceSpeaksOnlyWhenAsked(before: Notices, via: str, after: Notices): bool =
  after.spoken > before.spoken implies via == "readAloud"
pure def sometimesReadAloud(n: Notices): bool = n.spoken > 0
```
