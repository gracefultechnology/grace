# Design system

Grace's tablet: one indigo on lilac light and clear glass. A fixed 1280×800 product surface, from
`prototype/index.html`. Color carries meaning; position and weight carry hierarchy.

- **Surfaces.** The `screen` sits under `bg-gradient-frame`. The rail and the browser window are glass
  over it; app windows and Grace's window are white (`background`). `panel` is a row or panel on white; `card` a white
  panel on glass; `sidebar` a side list inside a window.
- **Text.** `foreground` in apps and on Home, `grace-ink` in Grace's window and on glass buttons, `chrome`
  for the rail and window buttons, `muted-foreground` for what matters less. Each pair meets WCAG AA, except three of the prototype's own pale
  inks, kept exactly by choice: `pale` for Grace's unspoken words, `outside-day` for days outside the month and
  `alert` on the week strip's Today. Each is marked `data-prototype-ink`, the one place axe skips contrast.
- **Meaning.** `primary` (indigo) is the one next step, the selected label and the focus ring. `guide` is
  Grace pointing; `ok` done; `alert` today and what is due; `info` a neutral notice and Grace delivery receipt;
  `destructive` a warning about safety; `signal` (chartreuse, paired with `signal-foreground`) live signals,
  today/now pills and unread dots; `stop-ink` (paired with `stop-ink-foreground`) is reserved exclusively for
  Stop Sharing and Stop Remote Help controls; `visit` marks calendar visits; `espresso` is warm title ink;
  `surface-subtle` and `ok-soft`, `warn-soft`, `info-soft`, `destructive-soft`, `lavender-soft` provide quiet
  tinted fills. `input`, a control's edge, stands 3:1 on what it sits on.
- **Shape.** `radius` is 12px (`rounded-sm` 8 … `rounded-xl` 16); named radii by role: `rounded-row` 22,
  `rounded-window` 26, `rounded-card` 30, `rounded-menu` 38, `rounded-full` for every button.
- **Type.** Figtree. Every size is a `text-*` token: `text-body` 20, `text-body-lg` 22, `text-lead` 24 (Grace's
  words), `text-title` 28, `text-display` 40. The Text size setting is `TextScale`, which sets each `--text-*` on the
  document's root to its token times the chosen percent, so every word that names a token follows, in dialogs and
  menus too. Compact detail text is 14px, controls are 18px and the sleep clock is 150px at the standard setting.
  A unitless line height follows the chosen size.
- **Motion.** `press` with `ease-spring` for a tap (scale 1.05), `window` for a window changing size.
- **Dark.** `.dark`, or a dark system outside `.light`, flips every surface and ink so no text meets its own color; accent hues stay.

Name a value by its token (`bg-primary`, `var(--primary)`), never by its value; a shadow, gradient or keyframe
mixes its colour from one (`color-mix(in srgb, var(--primary) 12%, transparent)`). Where a literal color
is unavoidable, such as a chart series or third-party markup, say why on the line above:
`// eslint-disable-next-line design-system/no-literal-colors -- chart series`.

## Glass

Shadow token names use `elevation-` where a color has the same name, so Tailwind distinguishes the shadow from its color. The values remain the prototype's.

Clear glass: `bg-glass/10` with `backdrop-blur-glass` and `shadow-elevation-glass`, a bright rim and no lift. Glass is for
controls; Grace's window is solid white at both sizes, with glass controls over it. Every floating surface casts
`shadow-float`.

## Buttons

All 64px tall and fully round. Prominent (flat `primary`) is the one next step, at most one on a screen. On a page
or a `panel`, every other action is tinted, as iOS tints its secondary buttons: `accent` fill, `accent-foreground`
label, no edge or shadow; one that removes or ends something is `tinted-warn` (`caution` fill, `destructive` label).
A control floating over content, such as a header's or the browser toolbar's, is glass (`shadow-elevation-glass`)
or capsule (`shadow-capsule`), with `warn` for its destructive form. Plain (no fill) is for ✕. Pressed: tinted and
capsule sink to 0.97, glass and prominent grow to 1.05. Icon-only buttons are round. Disabled text is `grace-ink` at
38%; a disabled tinted or prominent button fades to 40%.

## Selected

A raised white platter (`bg-card shadow-raised`) with an indigo label, the same for list items, the
rail's buttons, segmented choices and menu options. No outlines.

## Windows

App windows float 6px from the rail and the screen edges, `rounded-window`, white with `shadow-float`. A window
fills the place it is given; `ScreenSlot` (`besideRail`) is that place on the screen, for windows and Grace alike. The
header is two glass capsules over the scrolling content; the title sits on the ✕'s row. Split apps keep
their side list (`sidebar`) still while the page beside it scrolls. Settings' header names the open page with its
icon ("Wi-Fi", "Account"), never "Settings", and the page repeats no title of its own. One margin: 24px.

## Grace

Grace's window: header (her name, Pause, Voice), the conversation, and the answer row (field, Send, Attach,
Mic). Her bubbles are `bubble` with a tail; Margaret's are `user-ink`. Answer chips are Margaret's words
not yet said: white, outlined in her ink, with her tail. While she speaks, `lavender` bars move.
The Mic switch answers a tap at once: it says "Starting…", busy and still off, until Grace can hear, then "Mic on".
What she attached sits above the answer row, one chip each: its name, its page and a cross. The whole chip takes it
out again. One plain line under the chips says why something was not attached, or that a picture leaves the tablet.

What the tablet says because she cannot, such as that she needs the internet, is in a grey `bubble-system` bubble and
calls her Grace, never "I": lilac is only for her own words. Grey, not a warning colour: nothing is wrong or unsafe.

When her words ask for one step, it is inside her bubble, under them: a `GraceBubbleAction`, a white (`card`) pill with
`primary` words ("Connect"). One to a bubble; indigo stays for a page's or a
form's one main button.

The conversation scrolls to the window's edges, under the header and the answer row, as on iOS. Near each edge a
soft scroll edge blurs it progressively, stronger toward the edge and fading out with no line, under a light
`background` veil. Her capsules and the answer field are Liquid Glass (`shadow-liquid-glass`, `blur-liquid`): clear,
bright glass lit from above, the field a little more opaque so its words stay easy to read.

## Guidance

Grace points with a `guide` ring in the margin around the target and a label beside it: indigo while she
works, `guide` for "your turn", `ok` when done. A target off screen becomes a glass pill at the edge.

## Grace offers

Wherever Grace teaches what she can do, her mark is the sparkle (Lucide `Sparkle`), in `lavender`, her own colour,
as on the Ask Grace orb and her speaking bars. `GraceOffer` is the full form: the sparkle on a solid `lavender` tile,
one line in `primary` on `lavender/20`, and at most one prominent step. Beside a page's own next step it is a row
instead (`layout="row"`): the whole row is the step, on `lavender/12`, with the step folded into the line ("Not sure
how? Ask Grace to help.") and a chevron, so the page keeps one prominent button. Inside a card, a hint that opens
Grace is a `line` (`layout="line"`): the whole line is the step, the sparkle and her words in `primary` on
`lavender/20`, with no tile or chevron so it reads as one quiet line ("Ask Grace to add to your calendar."). A hint
with no step is the sparkle in a white note; a hint that only says how a card fills stays plain text in its empty
space, like Files' "Photos you save from email will appear here." Plum stays for what needs the person: the dark `Banner` (sign in again, connect email inside an app) is never
an offer.

## Empty states

A card is empty for a reason, and says which; it never goes blank.

- **Status line, always.** What is in the card ("2 new", "Nothing today", "All caught up"), or why it is empty
  ("Nothing planned", "No photos yet", "None saved yet").
- **Its shape stays.** `PlaceholderRows` fade where rows would be; Files keeps dashed frames where photos go.
- **One cause, one notice.** A cause that empties more than one card is said once, in the notice, with its one fix,
  and the cards stay quiet with no buttons of their own. A card asks only for what is its own: Passwords' Grace offer.
- **Saved still shows.** Offline or signed out, Calendar and Email keep what they have and their status becomes
  "Last updated 9:02 AM" ("a few minutes ago", "yesterday at 6 PM"); only then. Internet drops its status; a tap
  on it opens the browser to its grey offline page ("You're offline", Connect), never a blank one.
- **The card is the button.** A Home card opens its app wherever it is tapped, as an iOS widget does, so no card
  carries an Open button of its own. Internet's status names what it will open ("Open a website", "Chase was
  open").
- **Words.** A status says what is true in a few words; a note only what the status cannot (what happens next, or
  that nothing is lost); a button says what it does ("Add email", "Sign in to Gmail", "Try now").

## Forms

Fields filled in together share one grouped card, as iOS groups them: `bg-card`, `rounded-window`, `shadow-raised`, a
`border` line between rows, each row its label (18px, `muted-foreground`) over its field (`text-body-lg`, no edge of its
own). A form with one field keeps the single round field. The ring belongs to the card: `shadow-field-focus` while a
row is being typed in, `shadow-field-error` after a refusal. A whole row is the tap target for its field. Show sits
inside the password row's end, as a word, never an eye.

- **Grouping.** Related rows share a card; a form with several kinds of answer has a card for each, like an
  appointment: what and where, then day and time, then repeat and reminder.
- **Width.** A form is one column at reading width (620px). On a full window it is centred, as iPad shows a form
  sheet, never stretched across the window; in Settings it starts at the page's margin.
- **Title and words.** The header names the form; the page repeats no title. One line above the card says what to
  type; a note under a row only says what the row cannot.
- **Buttons.** The main button runs the card's full width under it; a second choice (Ask Grace) is tinted and full
  width below. No Cancel where the header's back button already leaves. Not ready yet, the main button keeps a
  readable label on a pale `accent` fill.
- **Keyboard.** The first field is ready to type when the form opens. Return says Next and moves down the rows; on
  the last row it says Go and presses the main button.
- **Privacy.** Not seeing what someone types is the default, so no form says that Grace won't see it. Grace speaks
  about privacy only to ask permission when she could see something sensitive.

Pages that belong to someone else, such as Google's sign-in or a library's Wi‑Fi page, keep their own design.

## Sheets

A sign-in page Grace opens (an email company's, or a Wi‑Fi network's) is a sheet over the app window: `rounded-card`,
`shadow-dialog`, its header the site's name over its address with a lock, and its close on the right, where every
Grace window closes, as a glass pill with ✕ and a word: "Close" when nothing is lost, "Cancel" when leaving stops the
sign-in.

While a sheet is up, it is the only bright thing. The `scrim` veil covers the whole screen at one even depth; the
rail takes the same tint, with no bright strip beside the window. The rail's buttons fade and stop answering taps,
and none shows Selected. The clock and battery stay readable, as a status bar does. Ask Grace stays lit while Grace
can talk, and her window opens over the sheet.

## Wi‑Fi

Settings › Wi‑Fi's top card is the one network the tablet is on or joining, always the same raised card: Connecting…
with a spinner, Connected with its signal, Couldn't connect with Try again, or Sign in when the network's page waits.
The network chosen moves up into it at once and leaves the list below. Offline, it reads "Not connected · Choose your
network below", with no button: the networks are right there. The connected network opens to its own page, whose one
action is Forget this network (`tinted-warn`), confirmed in a dialog. A network's sign-in page opens by itself.

The rail's Wi‑Fi mark follows the same states: the signal arcs lit to the network's strength while connected, lit
in turn while joining, struck through in `destructive` while there is no internet.

## Offline

One mark, one fix, quiet consequences, as iOS shows it: the status bar carries the mark, and an app says only what
it is missing, where it is missing it.

- **One mark.** The rail's struck-through Wi‑Fi mark is the one signal always on screen. Tapping it opens a note
  with Connect.
- **One fix.** Connect, words only, opens Settings › Wi‑Fi. It says the goal, not "Fix": often nothing is broken and no
  network is chosen yet. Grace needs the internet to talk, so she is never the first stop; it closes her window.
- **Two causes.** No Wi‑Fi: the struck-through mark and Connect. On Wi‑Fi with no internet through it: the full mark with
  a red exclamation point and Get help, which opens what to try under Settings › Wi‑Fi. Connect would be wrong there.
- **Told once.** The notice appears 2 seconds after the drop, so a short drop is never told, and leaves after 10
  seconds ([Notices](#notices)). Email, Internet, Settings › Wi‑Fi and Grace's open window say it themselves, so there
  is no notice.
- **Grace's chat is quiet.** It says nothing on an idle drop or when opened offline. When something is blocked (she
  sends, taps Mic, or a drop cuts off an answer), one grey `bubble-system` message says why, with the step in it; it
  goes when the internet is back.
- **Her words.** What she sends waits in the chat as her bubble, marked "Waiting to send" with Remove. Words she was
  saying stay in the field. Back online, the waiting messages go together, with a question Grace missed, and get one
  answer; with nothing to answer, Grace says a cut-off reply again.
- **One colour.** What the tablet says about having no internet is grey (`bubble-system`) with a white pill, in Grace's
  chat and in an app's banner alike. A dark `primary` banner is kept for what needs her, such as signing in again.
- **Quiet consequences.** What is saved stays, with "Last updated" in place of its status. Controls stay as they
  are and explain when tapped ("Websites need the internet."), never greyed into looking broken.
- **Grace.** The Ask Grace orb is the one exception to greying: her voice is in the cloud, so offline it is grey and
  still, and carries no mark of its own. A tap still opens her chat, with its history, and closes an open rail note.

## Notices

`Notice` is the one short message: a white card centered 24px above the screen's bottom edge, beside the rail, over
everything, on every screen. It never moves from there. A 56px icon tile, a bold title, at most one line, at most one
indigo 56px button (or Undo, tinted) and a 56px ✕. Tapping any button puts it away. A dark or grey `Banner` is only inside
an app's window.

**A notice announces; a need keeps a home.** Every need has a place on screen that shows it until it is resolved, so
closing a notice never loses anything. Homes: the rail's Wi‑Fi mark, the grey Ask Grace orb, a Home card's status line
(red for what needs her: "Gmail needs you to sign in"), an empty card ("No email added yet", a tap opens what fixes it)
and a red dot on Settings in the rail and on its row inside Settings.

- **Say it once, where she's looking.** A notice is only for what the screen she is on does not already show: the Wi‑Fi
  page's top card, a form's error and Grace's chat each say it themselves, so there is no notice. If she has left that
  screen by the time it happens, the notice is how it reaches her.
- **Only news or a need.** News is what just happened (Saved, Moved to Trash, Back online). A need is what only she can do
  (a reminder, Connect, Sign in, Add email). A state that has not changed and needs nothing is never a notice; its home
  shows it.
- **It leaves by itself.** Every notice leaves after 10 seconds, or sooner with ✕. A reminder is the one exception: it
  stays until she taps See details or ✕, because a missed appointment is the costly failure.
- **No Later.** ✕ always means close. A need still open is announced again once a day, on her first visit to Home, and
  set-up (Add your email) only for its first 3 days. A reminder comes again at the appointment's next Remind me time,
  never on a snooze. A need that changes is a new notice at once (Connect becoming Get help).
- **One step.** The button says the action ("Connect", "Sign in", "Add email") and opens where she fixes it, never Grace.
- **Room, not cover.** While a notice is up, a scrolling screen gives it room at its end, so nothing is out of reach and
  nothing jumps.

**Priority.** One notice at a time:

1. her own action (Saved, Moved to Trash), because Undo only helps at once;
2. a time-bound need (a reminder), worthless once late;
3. a blocker (no internet, signed out);
4. set-up (Add your email);
5. background news (Back online), shown only if nothing else is, and dropped rather than shown late.

A higher one takes the screen at once; a need it displaces waits its turn. The cause hides its effects: offline, no
sign-in notice, since she could not sign in anyway. Notices of one kind merge ("2 appointments coming up", "Gmail and
Outlook need you to sign in"). A notice stays a few seconds before one of the same or lower rank replaces it. When its
reason ends (back online, an email added, an appointment begun), it goes at once.

**Asleep.** A reminder wakes the screen with a chime. A blocker or set-up waits until she wakes the tablet, and news
from while it slept is dropped.

## Rail notes

Volume's and Wi‑Fi's notes are solid white, beside their rail button, with a plain title (Volume adds "60%"). The screen
behind dims and the rail stays bright; a tap on the dimmed screen closes the note. Wi‑Fi's network is a card: connected,
it opens that network's page; with no internet it has no chevron, and Get help is the step. With no Wi‑Fi the note says
"Not connected", with Connect.

## Screens

Each screen-level component maps to its prototype surface across `prototype/index.html`, `prototype/grace.css`,
`prototype/grace.js`, and the redesign layer (`prototype/layer/core.js`, `prototype/layer/layer.css`, and
`prototype/layer/modules/*.js`, compiled into `prototype/Grace Redesign Prototype.html`). Stories hold the clock
at 8:56 or 8:57 PM on Friday, November 13, 2026; "app only" marks a state the prototype does not draw directly,
built in its look.

### Core tablet screens

| Component | Prototype source | Stories |
| --- | --- | --- |
| `TabletScreen` | `.device` and `#screen` (`prototype/index.html`, `prototype/grace.css`) | Default: the bare `#screen`; In The Bezel, Device: `.device`'s 18px bezel; Background Frame: `.screen .sbg` |
| `AppWindow` | `#awin`, `axRender()`, `hdr()` (`prototype/grace.js`) | Default: Email's inbox (`mailView()`); Calendar: the week's Coming up list (`calView()`); With Back: an appointment (`C.detail`); Settings: `setView()` on `X.set.page` Text size |
| `HomeScreen` | `render()`, `homeCards()`, `hmGeom()` mode G (`prototype/grace.js`, `prototype/layer/core.js`) | Default: Home's first page; Layout Compact: `.home.cmp` with Grace compact; Page Files, Compact Page Files: `hmGo(1)`; Layout Greeting: `.home.tight`, keyboard up; Reminder: `drawBanner()`; Offline: `X.online = false` |
| `SleepScreen` | `drawSleep()` (`prototype/grace.js`) | Default: `X.wake`; Wake Word Off: `X.wake = false`; Nothing Next: no event ahead |
| `GraceWindow` | `renderGrace()` in `.chat-white`, `dock()` (`prototype/grace.js`) | Default: Ask Grace full screen; Compact, Size Compact: `sizeCompact()`; Conversation; Compact Question; Compact Question Listening: `.sugg.fade`; Compact Thinking; Compact Long Reply: `sizeCompact()`, `focusMsg()` |
| `SetupStep` | app only, in Grace's window (`renderGrace()`) | every step |
| `BrowserWindow` | `#bwin`, `renderSite()` on `PAGES` (`prototype/grace.js`) | Default: `PAGES.newtab`; Empty Go: app only; Website Sign In / Error: `signin` with `S.site.err`; Website Account, Pay, Review, Payment Scheduled: `account`, `pay`, `review`, `done`; Grace Typing: `.addr.typing`; Loading With More Tabs, Page Failed: app only |
| `NewTabPage` | `renderSite()`, `.newtab` (`prototype/grace.js`) | Default; Recent Websites, Remove And Clear, Confirming Clear, Removable, Clearable: app only |
| `CalendarApp` | `axRender()`, `calView()` (`prototype/grace.js`, `prototype/layer/modules/calendar-additions.js`) | Default, Week, Month, Detail; Form, Form Picking A Time (`calForm()`, `formsave`); Form Saving / Save Failed: app only; Tagged (`evTag()`); With Connect Banner (`calBanner()`, `acBan()`); With A Draft (`.a-new`); Added By Margaret (`axGuide()` kind `confirm`) |
| `MailApp` | `axRender()`, `mailView()` (`prototype/grace.js`, `prototype/layer/modules/email-additions.js`) | Default, Sent, Drafts, Trash (`X.mail.folder`); Search, Nothing Found (`.a-search`); Two Accounts, Moved To Trash (toast + Undo); Offline, With Banners (`mailBanners()`); Outbox; No Account (`mailEmpty()`); Loading, Load Failed: app only |
| `FilesApp` | `axRender()`, `filesView()` (`prototype/grace.js`, `prototype/layer/modules/photos.js`, `documents.js`) | Default: Photos; Documents tab (`X.files.tab`); Found One Photo / Document (`axGuide()` kind `point`); Which One, Nothing Matched, Loading, Load Failed: app only |
| `SettingsApp` | `axRender()`, `setView()` (`prototype/grace.js`, `prototype/layer/modules/settings-people.js`, `remembers.js`, `shortcuts.js`) | Default: Text size; Voice; Wi-Fi (`wifiPage()`); Wi-Fi Join (`X.wifi.join`, `W.err`); Grace Points At Largest (`axGuide()` kind `instruction`); Email & calendar (`acHdr()`, `accPage()`, `provGrid()`); Not Saved, Brightness Not Changed, Account, Saved Details: app only |
| `MailMessageView` | `mailView()` with `M.read` (`prototype/grace.js`) | Default: Susan's email with photos (`.a-attbar`); Scam, Grace Points At The Warning (`m.scam`, `.a-caution`, `out.guide`); Attachment (`m.files`, `.a-att`); In Trash; Grace Points At Save All; Loading, Couldn't Open, Photos Saved, Bill, Bill Confirmed: app only |
| `MailCompose` | `mailView()` with `M.compose` (`prototype/grace.js`) | Default: `hdr('New email')` with Discard and `.a-thumbs`; Blank; Attach Open (`c.menu`, `.apop`); With Copies; Reply (`c.replyTo`); From, From Menu Open (`fromFor()`, `c.fromMenu`); Sending, Send Failed, Not Sure It Sent, Record Not Saved, Draft Not Saved: app only |
| `MailRecipientPicker` | `mailView()` with `c.picker` (`prototype/grace.js`) | Default: "Who is it to?" over `PEOPLE`; Searching (`c.pickq`); A Copy (`c.pickFor` `cc`) |
| `PhotoViewer` | `mailView()` with `M.viewer` (`prototype/grace.js`) | Default, First, Last; Loading, Status Loading, Couldn't Show, Saved, Save Status Saving, Save Failed: app only |
| `PdfViewer` | `mailView()` with `M.pdf`; `filesView()` with `F.pdf` (`prototype/grace.js`) | Default, From Files; Loading, Status Loading, Can't Show, Saved, Save Failed, Larger: app only |
| `FilePhotoViewer` | `filesView()` with `X.files.view` (`prototype/grace.js`) | Default, First, Last; Larger, Delete Failed: app only |

### Redesign layer, Companion & Concierge screens

| Surface | Prototype module | Notes & UI primitives |
| --- | --- | --- |
| Home shortcuts (`HomeShortcutCluster`, `HomeShortcutTile`) | `prototype/layer/modules/shortcuts.js`, `shortcut-previews.js` | Two 2×2 quarter-tile clusters on the Home track (8 default web apps, up to 16 total, reflow without gaps), contextual browser toolbar pill, and Settings › Home shortcuts editor |
| Reminders | `prototype/layer/modules/reminders.js`, `calendar-additions.js` | Home card, add/edit/detail/done/skip/snooze (15 min) flows, due-reminder wake sheet, and multi-time schedules |
| Photos & Documents split | `prototype/layer/modules/photos.js`, `documents.js` | Dedicated Home cards over one library (`FilesApp`, `FilesCard`), photo slideshow, document scan/read-aloud/share, and bill handoff |
| Passwords & Payment cards (`PasswordsCard`) | `prototype/layer/modules/passwords.js` | On-device password list, reveal/copy, payment cards, encrypted backup approval, and autofill |
| Video calling & remote help (`RailCallTile`, `StopSafeZonePill`) | `prototype/layer/modules/calling.js` | Feature-flagged (`videoCallingEnabled`), 4-person cap, quiet hours, protected screens, and unoccluded `stop-ink` Stop Sharing pill |
| Rides, Delivery & Home Services (`HomeServiceCard`) | `prototype/layer/modules/rides.js`, `delivery.js`, `services.js` | Concierge request/quote/review flows (rides, groceries & pharmacy refills, home trades) with spending limits and helper co-sign |
| Safety / Hazard | `prototype/layer/modules/hazard.js` | Calm gas/water/smoke/urgent guidance with caregiver alert and offline relay retry |
| People who help & What Grace remembers | `prototype/layer/modules/settings-people.js`, `remembers.js` | Care circle permissions, helper visibility, saved facts, and visited websites inside Settings |
| Caregiver Companion (`CompanionTabBar`, `ApprovalCard`, `RemoteMirrorFrame`) | `prototype/layer/modules/companion.js`, `prototype/companion.html` | Three-tab mobile bottom bar (`Home` with sun icon, `Calendar`, `People`) with optional pending-count badges, Needs you approvals, Today digest, Care Plan on Margaret's page, and live screen mirror |
| Cloud Concierge / Enclave Console | `prototype/concierge.html`, `prototype/concierge.js` | Operator console using shared `prototype/platform.css` semantic tokens (`--p-*`, `--font-weight-*`, `--outline-*-focus`) |

### Supporting component references

The parts below the screens follow these rules and selectors from `prototype/grace.css`, `prototype/grace.js`, and `prototype/layer/layer.css`.

| Component | Prototype reference |
| --- | --- |
| `AddressBar` | `.addr` in `.bz-bar` glass bar over `.addr.typing` |
| `BrowserTab` | `.bz-tw` tab capsule |
| `Button` | `.a-btn` capsule; disabled fades its label at full opacity (`grace-ink/38`), as `#ahdr [aria-disabled]` does |
| `CalendarApp` header | `#ahdr .pill.prom`, pressed `.pill:not(.prom)`, clear `#awin .aphdr .hgrp .pill:not(.prom)`, saving spinner white on filled pill; `axGuide()` on an `ev` row (`point` on Grace's draft, `confirm` once added) |
| `CalendarDeleteDialog`, `CalendarApp` save error | `.a-caution`, as `wifiPage()` shows a refusal |
| `CalendarEventForm` | `.spdo.sel` over `.apop .spdo` |
| `CalendarIcon` | `AXP` paths drawn by `axi()` |
| `CalendarNav` | `.a-rb` segmented controls |
| `FilesApp` & `MailMessageView` pointing | `axGuide()` kind `point` |
| `FilesCard` | `hmFilesInner()`; compact `.home.cmp .lc[data-app="Files"]` |
| `HomeGreeting` | `.hgr`, `.hgr h2`, `.hgr .sub`; compact `.home.cmp .hgr` |
| `HomeMailRow` | compact `.home.cmp .lc[data-app="Email"] .lpanel span` |
| `HomeCalendarCard` | `.lc[data-app="Calendar"]`; compact `.home.cmp .lc[data-app="Calendar"]` |
| `HomePager` | `hmChrome()`, `.harrow`, `#hArrowL`, `.hpager`, `#hPager .gx-dot` |
| `HomeScreen` layout | `.home`, `.hgr`, `.hgrid`, `.hpager`, `.hfade`; compact `.home.cmp`; `.home.tight .hgrid`; swipe handling |
| `InternetCard` | `#netThumb` in card markup and compact mode |
| `LauncherCard` | `.lc` title, status, no live blur, `.lc .sheen` |
| `MailAttachment` | `.a-att`, `.a-att .ft` |
| `Rail` | `.rail` left glass bar beside the app window |
| `RailPopover` | `.rpop`, drawn by `drawPop()` |

## Changing it

`tokens.json` is the source; the CSS in `generated/` and the table below are built from it. Nothing reads
this prose into tokens. To change the design, describe it, and have the change written as a list in a file:

```json
[{ "path": "color.light.primary", "value": "oklch(0.45 0.2 277)", "reason": "deeper accent" }]
```

- `node ../../vibestack/design/cli.ts apply changes.json` refuses an unknown path, an invalid value or a
  pair below AA, and prints each token before and after.
- The same with `--write` updates `tokens.json`, the CSS and the table.
- `pnpm build` regenerates; `pnpm check` fails on invalid tokens, low contrast or a stale table.

<!-- tokens:start -->
| Color | Light | Dark |
| --- | --- | --- |
| `background` | oklch(1 0 0) | oklch(0.197 0.016 296.4) |
| `foreground` | oklch(0.247 0.031 273.1) | oklch(0.939 0.014 299.8) |
| `card` | oklch(1 0 0) | oklch(0.235 0.021 297.2) |
| `card-foreground` | oklch(0.247 0.031 273.1) | oklch(0.939 0.014 299.8) |
| `popover` | oklch(1 0 0) | oklch(0.235 0.021 297.2) |
| `popover-foreground` | oklch(0.247 0.031 273.1) | oklch(0.939 0.014 299.8) |
| `primary` | oklch(0.346 0.088 291.7) | oklch(0.784 0.093 291.7) |
| `primary-foreground` | oklch(1 0 0) | oklch(0.197 0.016 296.4) |
| `secondary` | oklch(0.971 0.009 299.2) | oklch(0.288 0.029 296) |
| `secondary-foreground` | oklch(0.247 0.031 273.1) | oklch(0.939 0.014 299.8) |
| `muted` | oklch(0.971 0.009 299.2) | oklch(0.288 0.029 296) |
| `muted-foreground` | oklch(0.437 0.031 270.6) | oklch(0.73 0.032 296) |
| `accent` | oklch(0.948 0.022 297.4) | oklch(0.288 0.029 296) |
| `accent-foreground` | oklch(0.346 0.088 291.7) | oklch(0.939 0.014 299.8) |
| `destructive` | oklch(0.501 0.178 28.7) | oklch(0.729 0.139 25.3) |
| `destructive-foreground` | oklch(1 0 0) | oklch(0.197 0.016 296.4) |
| `border` | oklch(0.908 0.019 299) | oklch(0.288 0.029 296) |
| `input` | oklch(0.64 0.022 296) | oklch(0.54 0.029 296) |
| `ring` | oklch(0.346 0.088 291.7) | oklch(0.784 0.093 291.7) |
| `ok` | oklch(0.514 0.117 153.6) | oklch(0.791 0.126 156.9) |
| `warn` | oklch(0.521 0.138 41.8) | oklch(0.809 0.114 69.6) |
| `info` | oklch(0.487 0.181 261.1) | oklch(0.78 0.1 261.1) |
| `device` | oklch(0.201 0.014 298.2) | oklch(0.14 0.014 298.2) |
| `screen` | oklch(0.91 0.043 295.9) | oklch(0.17 0.02 296) |
| `glass` | oklch(1 0 0) | oklch(0.262 0.025 296.5) |
| `fade` | oklch(0.951 0.022 297.4) | oklch(0.25 0.025 297.4) |
| `sidebar` | oklch(0.99 0.005 297.7) | oklch(0.215 0.018 297.7) |
| `panel` | oklch(0.971 0.009 299.2) | oklch(0.262 0.024 299.2) |
| `caution` | oklch(0.975 0.012 29.9) | oklch(0.26 0.05 29.9) |
| `bubble` | oklch(0.917 0.045 296.6) | oklch(0.32 0.05 296.6) |
| `bubble-system` | oklch(0.935 0.006 297) | oklch(0.28 0.008 297) |
| `shade` | oklch(0.404 0.069 272.3) | oklch(0.08 0.02 272.3) |
| `scrim` | oklch(0.224 0.039 292.2) | oklch(0.12 0.025 292.2) |
| `chrome` | oklch(0.248 0.006 271.2) | oklch(0.9 0.008 271.2) |
| `chrome-muted` | oklch(0.369 0.007 240) | oklch(0.78 0.01 240) |
| `grace-ink` | oklch(0.215 0.02 285) | oklch(0.939 0.014 299.8) |
| `grace-title` | oklch(0.245 0.027 53.8) | oklch(0.88 0.04 53.8) |
| `user-ink` | oklch(0.294 0.022 300.3) | oklch(0.84 0.03 300.3) |
| `label-ink` | oklch(0.483 0.034 293.8) | oklch(0.78 0.034 293.8) |
| `lead-ink` | oklch(0.529 0.037 290.8) | oklch(0.76 0.037 290.8) |
| `subtle` | oklch(0.425 0.035 293.6) | oklch(0.78 0.035 293.6) |
| `greeting-sub` | oklch(0.549 0.029 268.6) | oklch(0.74 0.029 268.6) |
| `chevron` | oklch(0.521 0.042 293.4) | oklch(0.72 0.042 293.4) |
| `pale` | oklch(0.763 0.034 297) | oklch(0.6 0.03 297) |
| `site` | oklch(0.972 0.003 247.9) | oklch(0.21 0.01 248) |
| `favicon` | oklch(0.64 0.022 291.9) | oklch(0.68 0.022 291.9) |
| `site-brand` | oklch(0.347 0.073 256.7) | oklch(0.78 0.07 256.7) |
| `site-ink` | oklch(0.267 0.028 248.9) | oklch(0.92 0.01 248.9) |
| `site-muted` | oklch(0.458 0.027 248.4) | oklch(0.75 0.02 248.4) |
| `site-line` | oklch(0.926 0.007 247.9) | oklch(0.3 0.01 247.9) |
| `site-border` | oklch(0.852 0.012 252.1) | oklch(0.38 0.015 252.1) |
| `site-placeholder` | oklch(0.659 0.017 248.1) | oklch(0.66 0.017 248.1) |
| `site-error` | oklch(0.501 0.178 28.7) | oklch(0.73 0.14 25) |
| `site-ok` | oklch(0.514 0.117 153.6) | oklch(0.79 0.12 157) |
| `field-placeholder` | oklch(0.562 0 0) | oklch(0.72 0 0) |
| `dim` | oklch(0 0 0) | oklch(0 0 0) |
| `thumb-ring` | oklch(0.203 0.039 282.3) | oklch(0.85 0.03 282.3) |
| `calendar-shadow` | oklch(0.538 0.139 29.1) | oklch(0.28 0.09 29.1) |
| `guide-close` | oklch(0.409 0.043 291.4) | oklch(0.78 0.043 291.4) |
| `placeholder` | oklch(0.431 0.12 285) | oklch(0.76 0.1 285) |
| `address-placeholder` | oklch(0.498 0.009 253.9) | oklch(0.72 0.009 253.9) |
| `outside-day` | oklch(0.766 0.027 295.4) | oklch(0.5 0.027 295.4) |
| `link` | oklch(0.487 0.181 261.1) | oklch(0.78 0.1 261.1) |
| `primary-pressed` | oklch(0.411 0.131 288.3) | oklch(0.7 0.1 288.3) |
| `guide` | oklch(0.595 0.201 286.2) | oklch(0.78 0.14 286.2) |
| `lavender` | oklch(0.695 0.146 290.3) | oklch(0.75 0.14 290.3) |
| `unread` | oklch(0.567 0.181 292) | oklch(0.72 0.15 292) |
| `pager` | oklch(0.774 0.104 293.2) | oklch(0.62 0.08 293.2) |
| `rose` | oklch(0.652 0.178 8.4) | oklch(0.74 0.16 8.4) |
| `alert` | oklch(0.597 0.182 24.5) | oklch(0.72 0.17 24.5) |
| `offline` | oklch(0.551 0.19 27.2) | oklch(0.72 0.17 27.2) |
| `pdf` | oklch(0.915 0.015 298.5) | oklch(0.3 0.015 298.5) |
| `switch-off` | oklch(0.832 0.024 296.7) | oklch(0.4 0.024 296.7) |
| `track-off` | oklch(0.682 0.027 295.9) | oklch(0.5 0.027 295.9) |
| `keyboard` | oklch(0.865 0.014 295.3) | oklch(0.3 0.014 295.3) |
| `key-fn` | oklch(0.744 0.02 292.5) | oklch(0.36 0.02 292.5) |
| `key-pressed` | oklch(0.932 0.012 296.3) | oklch(0.42 0.012 296.3) |
| `key-mark` | oklch(0.944 0.027 297.3) | oklch(0.33 0.027 297.3) |
| `frame-lilac` | oklch(0.827 0.087 294) | oklch(0.38 0.08 294) |
| `frame-sky` | oklch(0.862 0.05 249.3) | oklch(0.36 0.05 249.3) |
| `frame-lime` | oklch(0.938 0.111 114.9) | oklch(0.34 0.08 114.9) |
| `frame-mauve` | oklch(0.857 0.067 303.4) | oklch(0.36 0.06 303.4) |
| `frame-from` | oklch(0.904 0.044 295.5) | oklch(0.26 0.04 295.5) |
| `frame-via` | oklch(0.92 0.023 252.2) | oklch(0.25 0.03 252.2) |
| `frame-to` | oklch(0.96 0.047 113.7) | oklch(0.27 0.05 113.7) |
| `ring-from` | oklch(0.759 0.059 295) | oklch(0.5 0.06 295) |
| `ring-via` | oklch(0.817 0.041 248.3) | oklch(0.52 0.05 248.3) |
| `ring-to` | oklch(0.935 0.145 113.5) | oklch(0.68 0.12 113.5) |
| `halo` | oklch(0.773 0.105 294.3) | oklch(0.5 0.1 294.3) |
| `orb-light` | oklch(0.788 0.124 298.3) | oklch(0.788 0.124 298.3) |
| `orb-mid` | oklch(0.688 0.172 293.2) | oklch(0.688 0.172 293.2) |
| `orb-deep` | oklch(0.625 0.19 290.3) | oklch(0.625 0.19 290.3) |
| `orb-mist` | oklch(0.927 0.04 296.7) | oklch(0.36 0.06 296.7) |
| `orb-blue` | oklch(0.692 0.149 257.9) | oklch(0.692 0.149 257.9) |
| `orb-pink` | oklch(0.713 0.172 351.8) | oklch(0.713 0.172 351.8) |
| `orb-haze` | oklch(0.872 0.071 296.6) | oklch(0.4 0.08 296.6) |
| `orb-veil` | oklch(0.908 0.051 297.7) | oklch(0.34 0.06 297.7) |
| `orb-violet` | oklch(0.653 0.166 288.5) | oklch(0.653 0.166 288.5) |
| `orb-glow` | oklch(0.764 0.125 294.2) | oklch(0.764 0.125 294.2) |
| `calendar-from` | oklch(0.746 0.136 37.7) | oklch(0.746 0.136 37.7) |
| `calendar-page` | oklch(0.955 0.014 304.1) | oklch(0.26 0.02 304.1) |
| `calendar-ink` | oklch(0.291 0.079 288.7) | oklch(0.9 0.05 288.7) |
| `calendar-ring` | oklch(0.521 0.088 311.7) | oklch(0.7 0.088 311.7) |
| `sleep-glow` | oklch(0.28 0.056 292.8) | oklch(0.28 0.056 292.8) |
| `sleep` | oklch(0.18 0.019 294.7) | oklch(0.18 0.019 294.7) |
| `sleep-ink` | oklch(0.943 0.016 297.5) | oklch(0.943 0.016 297.5) |
| `sleep-date` | oklch(0.83 0.037 296.2) | oklch(0.83 0.037 296.2) |
| `sleep-hint` | oklch(0.729 0.039 295.6) | oklch(0.729 0.039 295.6) |
| `avatar-1` | oklch(0.575 0.117 243.7) | oklch(0.78 0.1 243.7) |
| `avatar-2` | oklch(0.542 0.122 257.8) | oklch(0.78 0.1 257.8) |
| `avatar-3` | oklch(0.597 0.072 151.9) | oklch(0.78 0.08 151.9) |
| `avatar-4` | oklch(0.653 0.03 274.4) | oklch(0.78 0.03 274.4) |
| `avatar-5` | oklch(0.589 0.116 44.4) | oklch(0.78 0.1 44.4) |
| `avatar-6` | oklch(0.565 0.129 307.2) | oklch(0.78 0.1 307.2) |
| `signal` | oklch(0.935 0.145 113.5) | oklch(0.892 0.145 113.5) |
| `signal-foreground` | oklch(0.304 0.063 119.7) | oklch(0.245 0.052 119.7) |
| `ok-soft` | oklch(0.941 0.029 159.9) | oklch(0.276 0.048 156.9) |
| `warn-soft` | oklch(0.948 0.031 72.2) | oklch(0.292 0.052 69.6) |
| `info-soft` | oklch(0.938 0.024 250.1) | oklch(0.278 0.048 261.1) |
| `destructive-soft` | oklch(0.94 0.025 20.6) | oklch(0.278 0.062 25.3) |
| `lavender-soft` | oklch(0.927 0.031 295.7) | oklch(0.286 0.048 291.7) |
| `stop-ink` | oklch(0.191 0 0) | oklch(0.955 0 0) |
| `stop-ink-foreground` | oklch(1 0 0) | oklch(0.191 0 0) |
| `visit` | oklch(0.551 0.134 138.9) | oklch(0.768 0.134 138.9) |
| `espresso` | oklch(0.347 0.038 49.7) | oklch(0.875 0.036 49.7) |
| `surface-subtle` | oklch(0.954 0.014 299.8) | oklch(0.258 0.024 296.5) |

| Token | Value |
| --- | --- |
| `radius` | 0.75rem |
| `font.sans` | "Figtree Variable", Arial, sans-serif |
| `font.mono` | ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace |
| `font.site` | Arial, Helvetica, sans-serif |
| `shadow.sm` | 0 1px 2px color-mix(in srgb, var(--dim) 8%, transparent) |
| `shadow.lg` | 0 12px 32px color-mix(in srgb, var(--dim) 18%, transparent) |
| `shadow.float` | 0 1px 2px color-mix(in srgb, var(--shade) 5%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 6%, transparent) |
| `shadow.elevation-glass` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 75%, transparent), inset 0 1.5px 1px color-mix(in srgb, var(--glass) 95%, transparent), inset 0 -1px 1px color-mix(in srgb, var(--glass) 35%, transparent) |
| `shadow.glass-pressed` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 75%, transparent), inset 0 1.5px 1px color-mix(in srgb, var(--glass) 95%, transparent), inset 0 -1px 1px color-mix(in srgb, var(--glass) 35%, transparent), inset 0 0 0 1.5px color-mix(in srgb, var(--glass) 70%, transparent), 0 6px 18px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.capsule` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 90%, transparent), inset 0 1.5px 1px var(--glass), 0 0 0 1px color-mix(in srgb, var(--shade) 10%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.liquid-glass` | inset 0 1.5px 0.5px color-mix(in srgb, var(--glass) 95%, transparent), inset 0 -1px 1px color-mix(in srgb, var(--glass) 55%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--glass) 45%, transparent), inset 0 -10px 18px -12px color-mix(in srgb, var(--shade) 10%, transparent), 0 0 0 0.5px color-mix(in srgb, var(--shade) 10%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 12%, transparent), 0 2px 4px color-mix(in srgb, var(--shade) 6%, transparent) |
| `shadow.raised` | 0 1px 2px color-mix(in srgb, var(--shade) 8%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.prominent` | 0 1px 2px color-mix(in srgb, var(--shade) 10%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 18%, transparent) |
| `shadow.elevation-panel` | 0 2px 10px color-mix(in srgb, var(--shade) 8%, transparent) |
| `shadow.badge` | 0 1px 4px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.photo` | 0 8px 30px color-mix(in srgb, var(--shade) 18%, transparent) |
| `shadow.menu` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 85%, transparent), 0 12px 32px color-mix(in srgb, var(--shade) 18%, transparent) |
| `shadow.dialog` | 0 24px 60px color-mix(in srgb, var(--scrim) 30%, transparent) |
| `shadow.field` | inset 0 0 0 1.5px color-mix(in srgb, var(--primary) 16%, transparent) |
| `shadow.field-focus` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 90%, transparent), 0 0 0 2.5px var(--primary), 0 4px 14px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.elevation-halo` | 0 0 0 8px color-mix(in srgb, var(--frame-lilac) 80%, transparent), 0 0 22px 14px color-mix(in srgb, var(--halo) 60%, transparent) |
| `shadow.elevation-guide` | 0 0 0 4px var(--guide), 0 0 0 10px color-mix(in srgb, var(--guide) 22%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.guide-ok` | 0 0 0 4px var(--ok), 0 0 0 10px color-mix(in srgb, var(--ok) 15%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.elevation-device` | 0 30px 60px color-mix(in srgb, var(--device) 25%, transparent) |
| `shadow.banner` | inset 0 1.5px 0 color-mix(in srgb, var(--glass) 95%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--glass) 70%, transparent), 0 1px 2px color-mix(in srgb, var(--shade) 5%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 6%, transparent) |
| `shadow.window` | 0 0 0 1px color-mix(in srgb, var(--shade) 6%, transparent), 0 1px 2px color-mix(in srgb, var(--shade) 5%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 6%, transparent) |
| `shadow.elevation-popover` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 85%, transparent), 0 12px 32px color-mix(in srgb, var(--shade) 22%, transparent) |
| `shadow.tile` | 0 1px 4px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.picture` | 0 2px 10px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.paper` | 0 2px 14px color-mix(in srgb, var(--shade) 16%, transparent) |
| `shadow.preview` | 0 8px 14px color-mix(in srgb, var(--shade) 16%, transparent) |
| `shadow.thumb` | inset 0 0 0 1px color-mix(in srgb, var(--shade) 8%, transparent), 0 2px 8px color-mix(in srgb, var(--shade) 25%, transparent) |
| `shadow.tag` | 0 1px 2px color-mix(in srgb, var(--shade) 6%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 16%, transparent) |
| `shadow.cursor` | 0 0 0 6px color-mix(in srgb, var(--guide) 35%, transparent), 0 0 22px 8px color-mix(in srgb, var(--guide) 35%, transparent) |
| `shadow.tile-pressed` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 95%, transparent), 0 4px 12px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.elevation-bubble` | 0 1px 2px color-mix(in srgb, var(--shade) 6%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 8%, transparent) |
| `shadow.strip` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 75%, transparent), 0 6px 20px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.cursor-tag` | 0 8px 24px color-mix(in srgb, var(--shade) 22%, transparent) |
| `shadow.cursor-tag-paused` | inset 0 0 0 2px var(--primary), 0 8px 24px color-mix(in srgb, var(--shade) 18%, transparent) |
| `shadow.guide-tight` | 0 0 0 4px var(--guide) |
| `shadow.guide-tight-ok` | 0 0 0 4px var(--ok) |
| `shadow.guide-peak` | 0 0 0 6px var(--guide), 0 0 0 16px color-mix(in srgb, var(--guide) 18%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.guide-peak-ok` | 0 0 0 6px var(--ok), 0 0 0 16px color-mix(in srgb, var(--ok) 12%, transparent), 0 8px 24px color-mix(in srgb, var(--shade) 14%, transparent) |
| `shadow.guide-nudge` | 0 0 0 4px var(--guide), 0 0 0 10px color-mix(in srgb, var(--guide) 24%, transparent) |
| `shadow.tab` | 0 -1px 12px color-mix(in srgb, var(--shade) 15%, transparent) |
| `shadow.attachment` | 0 2px 8px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.photo-tile` | 0 2px 10px color-mix(in srgb, var(--shade) 10%, transparent) |
| `shadow.pane` | inset 0 0 0 1px color-mix(in srgb, var(--glass) 65%, transparent), inset 0 1px 0 color-mix(in srgb, var(--glass) 95%, transparent), 0 0 0 1px color-mix(in srgb, var(--glass) 55%, transparent), 0 1px 2px color-mix(in srgb, var(--shade) 5%, transparent), 0 4px 14px color-mix(in srgb, var(--shade) 6%, transparent) |
| `shadow.elevation-sidebar` | inset 0 0 0 1px var(--glass), inset 0 1.5px 2px var(--glass), 0 0 0 1px color-mix(in srgb, var(--shade) 7%, transparent), 0 2px 6px color-mix(in srgb, var(--shade) 6%, transparent), 0 12px 36px color-mix(in srgb, var(--shade) 16%, transparent) |
| `shadow.launcher` | inset 0 1px 0 color-mix(in srgb, var(--glass) 95%, transparent), 0 1px 2px color-mix(in srgb, var(--shade) 6%, transparent), 0 8px 22px color-mix(in srgb, var(--shade) 10%, transparent) |
| `shadow.hairline` | 0 1px 0 color-mix(in srgb, var(--shade) 10%, transparent) |
| `shadow.arrow` | -1px 1px 0 color-mix(in srgb, var(--glass) 85%, transparent) |
| `shadow.field-error` | 0 0 0 2.5px var(--destructive), 0 4px 14px color-mix(in srgb, var(--shade) 12%, transparent) |
| `shadow.strip-pill` | inset 0 0 0 1px color-mix(in srgb, var(--shade) 12%, transparent), inset 0 1px 0 color-mix(in srgb, var(--glass) 80%, transparent) |
| `shadow.site-card` | 0 1px 3px color-mix(in srgb, var(--dim) 12%, transparent) |
| `shadow.site-focus` | 0 0 0 2px color-mix(in srgb, var(--site-brand) 25%, transparent) |
| `dropShadow.label` | 0 1px 2px color-mix(in srgb, var(--shade) 6%, transparent), 0 8px 18px color-mix(in srgb, var(--shade) 14%, transparent) |
| `dropShadow.calendar` | 0 14px 18px color-mix(in srgb, var(--calendar-shadow) 28%, transparent), 0 3px 4px color-mix(in srgb, var(--shade) 12%, transparent) |
| `breakpoint.sm` | 40rem |
| `breakpoint.md` | 48rem |
| `breakpoint.lg` | 64rem |
| `breakpoint.xl` | 80rem |
| `rounded.line` | 4px |
| `rounded.tag` | 6px |
| `rounded.tile` | 14px |
| `rounded.tab` | 18px |
| `rounded.photo` | 20px |
| `rounded.row` | 22px |
| `rounded.label` | 23px |
| `rounded.day` | 24px |
| `rounded.window` | 26px |
| `rounded.card` | 30px |
| `rounded.screen` | 32px |
| `rounded.menu` | 38px |
| `rounded.segment` | 40px |
| `rounded.device` | 48px |
| `gradient.frame` | radial-gradient(38% 55% at 12% 18%, var(--frame-lilac) 0%, transparent 70%), radial-gradient(40% 55% at 70% 8%, var(--frame-sky) 0%, transparent 70%), radial-gradient(45% 50% at 88% 92%, var(--frame-lime) 0%, transparent 70%), radial-gradient(40% 50% at 30% 95%, var(--frame-mauve) 0%, transparent 70%), linear-gradient(135deg, var(--frame-from) 0%, var(--frame-via) 60%, var(--frame-to) 100%) |
| `gradient.frame-soft` | radial-gradient(38% 55% at 12% 18%, color-mix(in srgb, var(--frame-lilac) 50%, var(--glass)) 0%, transparent 70%), radial-gradient(40% 55% at 70% 8%, color-mix(in srgb, var(--frame-sky) 50%, var(--glass)) 0%, transparent 70%), radial-gradient(45% 50% at 88% 92%, color-mix(in srgb, var(--frame-lime) 50%, var(--glass)) 0%, transparent 70%), linear-gradient(135deg, color-mix(in srgb, var(--frame-from) 50%, var(--glass)) 0%, color-mix(in srgb, var(--frame-via) 50%, var(--glass)) 60%, color-mix(in srgb, var(--frame-to) 50%, var(--glass)) 100%) |
| `gradient.ring` | linear-gradient(135deg, var(--ring-from) 0%, var(--ring-via) 55%, var(--ring-to) 100%) |
| `gradient.calendar` | linear-gradient(135deg, var(--calendar-from) 0%, var(--rose) 100%) |
| `gradient.sleep` | radial-gradient(60% 70% at 20% 10%, var(--sleep-glow) 0%, transparent 70%), linear-gradient(var(--sleep), var(--sleep)) |
| `gradient.sheen` | linear-gradient(108deg, color-mix(in srgb, var(--glass) 0%, transparent) 47%, color-mix(in srgb, var(--glass) 35%, transparent) 50%, color-mix(in srgb, var(--glass) 0%, transparent) 53%) |
| `gradient.orb` | radial-gradient(circle at 40% 38%, var(--orb-light), var(--orb-deep)) |
| `text.mark` | 0.75rem |
| `text.detail` | 0.875rem |
| `text.caption` | 0.9375rem |
| `text.label` | 1.0625rem |
| `text.control` | 1.125rem |
| `text.body` | 1.25rem |
| `text.body-lg` | 1.375rem |
| `text.lead` | 1.5rem |
| `text.title-sm` | 1.625rem |
| `text.title` | 1.75rem |
| `text.title-lg` | 1.875rem |
| `text.display-sm` | 2.125rem |
| `text.display` | 2.5rem |
| `text.clock` | 9.375rem |
| `weight.light` | 300 |
| `weight.normal` | 400 |
| `weight.medium` | 500 |
| `weight.semibold` | 600 |
| `weight.bold` | 700 |
| `weight.extrabold` | 800 |
| `focus.width` | 3px |
| `focus.offset` | 2px |
| `blur.glass` | 1.5px |
| `blur.soft` | 3px |
| `blur.liquid` | 12px |
| `blur.mist` | 14px |
| `blur.capsule` | 16px |
| `blur.nav` | 18px |
| `blur.panel` | 20px |
| `blur.fade` | 24px |
| `blur.haze` | 30px |
| `keyframes.rise` | from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none} |
| `keyframes.eq` | 0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)} |
| `keyframes.breathe` | 0%,100%{transform:scaleY(.55);opacity:.7}50%{transform:scaleY(1);opacity:1} |
| `keyframes.bob` | 0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-5px);opacity:1} |
| `keyframes.blink` | 50%{opacity:0} |
| `keyframes.guide-pulse` | 0%,100%{opacity:0}50%{opacity:1} |
| `keyframes.guide-pulse-tight` | 0%,100%{opacity:1}50%{opacity:.25} |
| `keyframes.label-in` | from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none} |
| `keyframes.orb-in` | from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none} |
| `keyframes.ripple` | from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0} |
| `keyframes.drift` | 0%{transform:translate(0,0)}50%{transform:translate(-60px,30px)}100%{transform:translate(40px,-20px)} |
| `keyframes.glow` | 0%,100%{transform:scale(1.05);opacity:.75}50%{transform:scale(1.45);opacity:1} |
| `keyframes.glow-ring` | 0%{transform:scale(1);opacity:.9}100%{transform:scale(1.75);opacity:0} |
| `keyframes.sheen-pan` | 0%,55%{transform:translateX(-150%)}100%{transform:translateX(150%)} |
| `keyframes.sway` | 0%,100%{transform:rotate(-6deg) translate(-2%,1.5%)}50%{transform:rotate(6deg) translate(2%,-1.5%)} |
| `keyframes.grace-rise` | from{transform:translateY(var(--grace-travel))}to{transform:none} |
| `keyframes.grace-rise-hold` | from{transform:translateY(calc(-1 * var(--grace-travel)))}to{transform:none} |
| `keyframes.grace-fall` | from{transform:none}to{transform:translateY(var(--grace-travel))} |
| `keyframes.grace-fall-hold` | from{transform:none}to{transform:translateY(calc(-1 * var(--grace-travel)))} |
| `keyframes.arc` | 0%,100%{stroke-opacity:.25}40%{stroke-opacity:1} |
| `animate.rise` | rise .3s ease-out |
| `animate.eq` | eq .9s ease-in-out infinite |
| `animate.breathe` | breathe 1.8s ease-in-out infinite |
| `animate.bob` | bob 1.2s ease-in-out infinite |
| `animate.blink` | blink 1s step-end infinite |
| `animate.guide-pulse` | guide-pulse 1.4s ease-in-out infinite |
| `animate.guide-pulse-tight` | guide-pulse-tight 1.4s ease-in-out infinite |
| `animate.label-in` | label-in .3s ease-out both |
| `animate.orb-in` | orb-in .35s ease-out both |
| `animate.ripple` | ripple .7s ease-out infinite |
| `animate.drift` | drift 16s ease-in-out infinite alternate |
| `animate.glow` | glow 2.4s ease-in-out infinite |
| `animate.glow-ring` | glow-ring 2.4s ease-out infinite |
| `animate.sheen-pan` | sheen-pan 9s ease-in-out infinite |
| `animate.sway` | sway 10s ease-in-out infinite |
| `animate.grace-rise` | grace-rise 280ms cubic-bezier(0.3, 0.7, 0.3, 1) both |
| `animate.grace-rise-hold` | grace-rise-hold 280ms cubic-bezier(0.3, 0.7, 0.3, 1) both |
| `animate.grace-fall` | grace-fall 280ms cubic-bezier(0.4, 0, 0.2, 1) both |
| `animate.grace-fall-hold` | grace-fall-hold 280ms cubic-bezier(0.4, 0, 0.2, 1) both |
| `animate.spin-slow` | spin 14s linear infinite |
| `animate.arc` | arc 1.2s ease-in-out infinite |
| `duration.fast` | 100ms |
| `duration.base` | 150ms |
| `duration.press` | 140ms |
| `duration.quick` | 200ms |
| `duration.slow` | 300ms |
| `duration.window` | 280ms |
| `duration.glow` | 400ms |
| `duration.progress` | 600ms |
| `ease.standard` | cubic-bezier(0.4, 0, 0.2, 1) |
| `ease.spring` | cubic-bezier(0.3, 0.7, 0.4, 1.4) |
| `ease.settle` | cubic-bezier(0.3, 0.7, 0.3, 1) |
| `ease.css-default` | cubic-bezier(0.25, 0.1, 0.25, 1) |
| `ease.out-cubic` | cubic-bezier(0.33, 1, 0.68, 1) |
<!-- tokens:end -->
