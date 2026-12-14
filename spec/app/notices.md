# Notices, sheets and Android notifications

Every short message Grace puts in front of Margaret comes through this one
owner, in the order Camilla's prototype gives them (`drawBanner`):

1. **Full screen**: an incoming call, which [calling](../shared/calling.md)
   draws. While a call rings or is under way no sheet shows; the call shows a
   slim strip instead.
2. **Sheets**, one at a time, over any screen and over the browser: "Your car
   is here", then a due reminder. A sheet wakes the sleeping screen.
3. **A notice, just happened**: the white notice card centered 24 pixels
   above the bottom edge of the screen ("Moved to Trash" with Undo, "Saved to Documents", "Back
   online"), first come, first shown.
4. **A notice, waiting on her**, in the same place when nothing just
   happened, the first of: Grace's line about an alert to Susan, Camilla's
   appointment heads-up, no internet, an account to sign in to again and
   email setup on Home. Next come, in order, a missed call,
   a change Susan made, a question only Margaret can answer, and Susan's
   answer to something she asked.

The calendar, Email, Photos, Documents, video calling, Settings and the
connection raise notices here; each still owns what its notice is about.
[The care circle](../shared/careCircle.md) owns a problem at home she
reported, her call for help, and whether Susan's phone has the alert.
[The calendar view](./calendarView.md) owns whether an appointment or a
reminder is due and alone dismisses one, [Email](./email.md) owns the Undo it
offers and withdraws it when it no longer applies, and [the shell](./shell.md)
owns whether the tablet is online. The Android notification is only for a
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
Documents or Settings. "Back online" is raised only by the connection rule
below. A new notice joins the end of the line; while one is showing the
others wait, and when it closes the next in line shows, so notices show first
come, first shown. A notice waiting shows as soon as nothing stops it. The
notice sits 24 pixels above compact Grace, or above the bottom edge when she
is closed or expanded.

```quint
type NoticeActor = Person | App | Host
type Source = Calendar | Email | Photos | Documents | Calls | Connectivity | Settings
type Offer = NoOffer | Undo
type Told = Underway | Happened | WentWrong
type Place = Home | OtherScreen | Asleep | Background
type NoticeApp = NoApp | CallsApp | RemindersApp | RidesApp | DeliveryApp | ServicesApp
type AskKind = MissedCall | FamilyChange | OnlySheCanAnswer | CaregiverAnswer
type HerAsk = { id: int, kind: AskKind, app: NoticeApp, subject: str }
type Notice = { id: int, source: Source, offer: Offer, subject: str, told: Told }
type Notices = {
  shown: List[Notice], waiting: List[Notice], nextId: int,
  place: Place, expanded: bool, blocked: bool, online: bool, signIn: str, noEmail: bool,
  emailDays: int, emailToldToday: bool,
  reminders: List[str], closedAppointments: List[str], androidNotifications: List[str], spoken: int,
  dueSheet: List[str], speakReminders: bool, inCall: bool,
  managed: bool, carHere: bool, asks: List[HerAsk], app: NoticeApp, susanAlert: SusanAlertLine
}
pure val initial: Notices = {
  shown: List(), waiting: List(), nextId: 0,
  place: Home, expanded: false, blocked: false, online: true, signIn: "", noEmail: false,
  emailDays: 0, emailToldToday: false,
  reminders: List(), closedAppointments: List(), androidNotifications: List(), spoken: 0,
  dueSheet: List(), speakReminders: true, inCall: false,
  managed: false, carHere: false, asks: List(), app: NoApp, susanAlert: NoSusanAlert
}
pure def offerFits(source: Source, offer: Offer): bool =
  offer == NoOffer or source == Email or source == Photos or source == Documents or source == Settings
pure def isBackOnline(x: Notice): bool = x.source == Connectivity and x.subject == "online"
pure def inFront(n: Notices): bool = n.place == Home or n.place == OtherScreen
pure def withShown(shown: List[Notice], n: Notices): Notices =
  if (shown.length() == 0 and not(n.blocked) and inFront(n) and n.waiting.length() > 0)
    { ...n, shown: List(n.waiting.head()), waiting: n.waiting.tail() }
  else { ...n, shown: shown }
pure def withNotice(source: Source, offer: Offer, subject: str, told: Told, n: Notices): Notices =
  if (not(inFront(n))) n
  else withShown(n.shown, { ...n,
    waiting: n.waiting.append({ id: n.nextId, source: source, offer: offer, subject: subject, told: told }),
    nextId: n.nextId + 1 })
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
      queued(n).append({ id: n.nextId, source: source, offer: offer, subject: subject, told: told })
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
  title, day, time and place, See details and ✕. Both buttons close this
  showing. See details opens the exact occurrence in
  [the calendar](./calendar.md). Neither action snoozes the appointment.
- the tablet is not connected: "Not connected to the internet" with Connect,
  which opens Settings › Wi‑Fi, or Get help ([the shell](./shell.md));
- an account whose shown Email or Calendar needs her to sign in again: "<Name>
  needs you to sign in" with Sign in;
- “Add your email” on Home when no mailbox shows its mail, with Add email
  opening Settings › Email & calendar › Add an email. Offer this once a day
  for the first three days without email. She can close it or open setup
  at any time. Otherwise it leaves after ten seconds. Settings continues
  to say “Needs you” until her email is available. At local midnight the
  host starts a new day. A mailbox that starts showing mail resets the count.
- what waits on her answer, in the order it came: a missed call ("Missed call
  from David · 9:41 am" with Call back), a change Susan made ("Susan added
  Evening pills · Every day at 8 pm" with OK and Take it off), a question only
  she can answer ("Did your groceries come?" with Yes, No and Some are
  missing), and Susan's answer to something she asked ("Susan said not now to
  the ride" with Video call Susan and Close).

What waits on her answer is not shown while the app it belongs to is on the
screen, which already shows it. The host tells this owner which account to
name, as it tells it whether the tablet is online and which app is in front.
[Email across accounts](./mailboxes.md) decides which shown mailbox needs
sign-in and [Calendars across accounts](./calendars.md) supplies the account
for a shown calendar. Apart from email setup and the appointment controls
above, a waiting notice stays until what it reports ends. Her answer goes to the app the notice belongs to, which settles
it here once it has recorded her answer.

```quint
type SusanAlertLine = NoSusanAlert | LeaveNowTellingSusan | UseYourPhoneTellingSusan | SusanHasYourMessage
  | CouldNotReachSusan | NoInternetCallSusan
type Waiting = NoWaiting | SusanAlertWaiting({ line: SusanAlertLine }) | AppointmentWaiting({ appointment: str })
  | OfflineWaiting | SignInWaiting({ account: str }) | AddEmailWaiting | AskWaiting({ ask: HerAsk })
pure def visibleAsks(n: Notices): List[HerAsk] = n.asks.select(a => a.app != n.app)
pure def openAppointments(n: Notices): List[str] =
  n.reminders.select(r => not(n.closedAppointments.includes(r)))
pure val setUpDays = 3
pure def emailSetupDue(n: Notices): bool =
  n.place == Home and n.noEmail and n.emailDays < setUpDays and not(n.emailToldToday)
pure def waitingNotice(n: Notices): Waiting =
  if (not(inFront(n)) or n.expanded or n.blocked or sheetShows(n) != NoSheet or n.shown.length() > 0) NoWaiting
  else if (n.susanAlert != NoSusanAlert) SusanAlertWaiting({ line: n.susanAlert })
  else if (openAppointments(n).length() > 0) AppointmentWaiting({ appointment: openAppointments(n).head() })
  else if (not(n.online)) OfflineWaiting
  else if (n.signIn != "") SignInWaiting({ account: n.signIn })
  else if (emailSetupDue(n)) AddEmailWaiting
  else if (visibleAsks(n).length() > 0) AskWaiting({ ask: visibleAsks(n).head() })
  else NoWaiting
pure def isAskWaiting(w: Waiting): bool = match w { | AskWaiting(_) => true | _ => false }
pure def isSignInWaiting(w: Waiting): bool = match w { | SignInWaiting(_) => true | _ => false }
pure def askShown(w: Waiting): HerAsk = match w {
  | AskWaiting(waiting) => waiting.ask
  | _ => { id: -1, kind: MissedCall, app: NoApp, subject: "" }
}
pure def canExpand(n: Notices, expanded: bool, by: NoticeActor): bool = by == Host
pure def expand(n: Notices, expanded: bool, by: NoticeActor): Notices = { ...n, expanded: expanded }
pure def canObserveAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): bool = by == Host
pure def observeAccounts(n: Notices, signIn: str, noEmail: bool, by: NoticeActor): Notices =
  { ...n, signIn: signIn, noEmail: noEmail, emailDays: if (noEmail) n.emailDays else 0,
    emailToldToday: noEmail and n.emailToldToday }
pure def canStartDay(n: Notices, by: NoticeActor): bool = by == Host
pure def startDay(n: Notices, by: NoticeActor): Notices =
  { ...n, emailToldToday: false, emailDays: if (n.noEmail) n.emailDays + 1 else 0 }
pure def canCloseEmailSetup(n: Notices, elapsed: int, by: NoticeActor): bool =
  waitingNotice(n) == AddEmailWaiting and (by == Person or (by == Host and elapsed >= lifetimeMs(NoOffer)))
pure def closeEmailSetup(n: Notices, elapsed: int, by: NoticeActor): Notices = { ...n, emailToldToday: true }
pure def settingsNeedsYou(n: Notices): bool = n.signIn != "" or n.noEmail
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
  val w = waitingNotice(n)
  (n.susanAlert != NoSusanAlert implies (w == NoWaiting or w == SusanAlertWaiting({ line: n.susanAlert }))) and
  (w == OfflineWaiting implies openAppointments(n).length() == 0) and
  (isSignInWaiting(w) implies (n.online and openAppointments(n).length() == 0)) and
  (w == AddEmailWaiting implies (n.online and n.signIn == "" and openAppointments(n).length() == 0 and emailSetupDue(n))) and
  (isAskWaiting(w) implies (n.online and n.signIn == "" and openAppointments(n).length() == 0 and not(emailSetupDue(n))))
pure def lawClosingEmailSetupKeepsSettingsIndicator(n: Notices, elapsed: int, by: NoticeActor): bool =
  canCloseEmailSetup(n, elapsed, by) implies
    (settingsNeedsYou(closeEmailSetup(n, elapsed, by)) and waitingNotice(closeEmailSetup(n, elapsed, by)) != AddEmailWaiting)
pure def sometimesEmailSetupWaits(n: Notices): bool = waitingNotice(n) == AddEmailWaiting
pure def alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(n: Notices): bool =
  isAskWaiting(waitingNotice(n)) implies askShown(waitingNotice(n)).app != n.app
pure def alwaysOneSlotForNotices(n: Notices): bool =
  n.shown.length() > 0 implies waitingNotice(n) == NoWaiting
pure def sometimesAnAlertToSusanWaits(n: Notices): bool =
  waitingNotice(n) == SusanAlertWaiting({ line: LeaveNowTellingSusan }) and n.reminders.length() > 0
pure def sometimesOfflineWaits(n: Notices): bool = waitingNotice(n) == OfflineWaiting
pure def sometimesSignInWaits(n: Notices): bool = isSignInWaiting(waitingNotice(n))
pure def sometimesAppointmentWaits(n: Notices): bool = waitingNotice(n) == AppointmentWaiting({ appointment: "event" })
pure def sometimesAChangeFromSusanWaits(n: Notices): bool =
  isAskWaiting(waitingNotice(n)) and askShown(waitingNotice(n)).kind == FamilyChange
pure def sometimesAnAskWaitsWhileItsAppIsOpen(n: Notices): bool =
  n.asks.length() > 0 and n.asks.every(a => a.app == n.app) and inFront(n)
pure def sometimesSettingsNeedsYou(n: Notices): bool = settingsNeedsYou(n)
pure val signInValues = Set("", "Gmail")
pure val appValues = Set(NoApp, CallsApp, RemindersApp, DeliveryApp)
pure val alertLineValues = Set(NoSusanAlert, LeaveNowTellingSusan, UseYourPhoneTellingSusan, SusanHasYourMessage, CouldNotReachSusan, NoInternetCallSusan)
```

### Coming back online is told once, in a notice

When the connection returns, the no-internet notice goes. "Back online"
appears once if the space is free. An appointment, due sheet, decision,
other notice or need takes priority. Drop the news in that case, so it
cannot interrupt a reminder or appear after the reminder. Nothing else
raises "Back online". Losing the
connection, or hearing again that it is still up or still down, raises no
notice of its own: the waiting notice says it, and Email and the browser say
it where they need it.

```quint
pure def canObserveConnection(n: Notices, online: bool, by: NoticeActor): bool = by == Host
pure def roomForNews(n: Notices): bool =
  inFront(n) and not(n.blocked) and not(n.expanded) and queued(n).length() == 0 and
    sheetShows(n) == NoSheet and waitingNotice({ ...n, online: true }) == NoWaiting
pure def observeConnection(n: Notices, online: bool, by: NoticeActor): Notices =
  if (online and not(n.online) and roomForNews(n)) withNotice(Connectivity, NoOffer, "online", Happened, { ...n, online: true })
  else { ...n, online: online }
pure def lawReconnectionNeverInterruptsAnAppointment(n: Notices): bool =
  openAppointments(n).length() > 0 implies queued(observeConnection(n, true, Host)) == queued(n)
pure def sometimesBackOnline(n: Notices): bool = n.online and queued(n).some(x => isBackOnline(x))
pure def stepBackOnlineIsToldOnce(before: Notices, via: str, after: Notices): bool =
  (via == "observeConnection" and not(after.online and not(before.online))) implies
    queued(after) == queued(before)
pure def stepOnlyReconnectingSaysBackOnline(before: Notices, via: str, after: Notices): bool =
  queued(after).every(x => (isBackOnline(x) and x.id >= before.nextId) implies
    (via == "observeConnection" and after.online and not(before.online)))
```

## Story: A due reminder wakes the tablet into its sheet

> As Margaret, I want my morning pills to come up at 8 am even if the tablet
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

```quint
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

### Grace speaks only when the person asks, or to say the reminder on its sheet

Grace never speaks a notice or a notification of her own accord. When the
person asks her to read what is on the screen, or asks what's new, she reads
the notice showing, or else the waiting notice, once. Of her own accord she
says only the reminder whose sheet is showing, and only while the person has
not turned her reminders' voice off; no call is on then, since no sheet shows
during a call. The calendar says how often: at its time and once more half an
hour later. "Stop saying my reminders" turns the voice off and "Say my
reminders again" turns it back on; the sheet and its chime stay either way.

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
manages posts nothing to Android.

```quint
pure def canRemind(n: Notices, subject: str, by: NoticeActor): bool =
  by == App and subject != "" and not(isDue(n, subject))
pure def remind(n: Notices, subject: str, by: NoticeActor): Notices = {
  val due = { ...n, reminders: n.reminders.append(subject) }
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
  by == Person and waitingNotice(n) == AppointmentWaiting({ appointment: subject })
pure def closeAppointment(n: Notices, subject: str, by: NoticeActor): Notices =
  { ...n, closedAppointments: n.closedAppointments.append(subject) }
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
  if (place == Background or place == Asleep)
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
