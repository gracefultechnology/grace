# Grace device and Home

Home is Camilla's progressive-blur carousel in `prototype/Grace Prototype.html`
(`homeCards`, `hmGeom`, `hmApply`), with up to two columns of cards per page
and [Home shortcuts](./shortcuts.md). Every page has her column rhythm: the first column 480
pixels wide, a 20-pixel gap, the second 470 wide, the next page starting 990
pixels on, so the next page peeks in 52 pixels at the edge, which is her
"there's more" sign. The person moves through the pages with her arrows,
horizontal swipes and the page dots. The rail keeps Ask Grace available and
provides separate Home and Close browser controls. Apps use icon headers;
Settings' header names the open page with its icon, never "Settings", and the
Account page is named Set up Grace until the tablet is signed in. Settings
places Account at the top, followed by Text size, Brightness, Grace's voice, Wi-Fi, Email & calendar,
Home shortcuts, People who help (sidebar nav label Helpers), What Grace remembers (sidebar nav label Memory) and About this tablet; Volume and Wi-Fi
also open rail popovers over the current app.

This module owns device readiness and the selected surface. The assistant
owns its conversation, task and microphone. `contextVersion` changes when
the visible device context changes so a controller cannot reuse an action
prepared for a previous surface. Opening a surface never starts assistance.
The new Settings presentation is Grace UI over actual operating-system
capabilities. Permission, network authentication and certificate decisions
retain their real OS semantics. [Network joining](./network.md) owns the
private join workflow; this shell alone owns observed connectivity.
[Email accounts](./accounts.md) owns what the Email & calendar page lists and
its sign-in flows; this shell owns only that the page is the one shown. What
each card says is its owner's glance; this shell owns which card stands on
which page and what every card does while the tablet is offline.
References: PRD MVP01–06, ANDROID01–10, ENG02–03; prototype `homeCards`,
`hmGeom`, `setView`, `drawBanner` and `netFix`.

## Story: Reach everyday tasks from Home

> As Margaret, I can open Calendar, Email or the Internet from the first page
> of Home. Each arrow or swipe moves one column at a time. On the first
> step Email and Internet slide together from right to left. Reminders
> comes into view beside them unless I have Video calling enabled, in
> which case I see Video calling first. There is no empty space for a
> hidden card. I continue through Photos, my website shortcuts, Documents
> and a full-height Passwords card. A dot takes me directly to a pair of
> columns. Home has no Delivery or Services buttons, even after setup.
> Home or Back takes me to the first pair in one step. Each card opens its own app,
> and returning Home keeps my conversation and what each app holds.
> With Grace open at the bottom, every page keeps the same cards, in narrower
> columns above her window, and the page I am looking at stays the one I see
> when Grace opens or closes. I can edit my Home shortcuts in Settings, scroll to About
> this tablet and scroll the selected page to its last control while Grace
> stays open.

### Startup distinguishes a usable shell from a recoverable startup failure

```quint
import ridePlanning as RP from "../concierge/ridePlanning"
import groceryAndErrands as GE from "../concierge/groceryAndErrands"
import homeServices as HS from "../concierge/homeServices"
import calling as CL from "../shared/calling"
import shortcuts as SC from "./shortcuts"
type Readiness = Starting | Ready | StartupFailed | Sleeping
type Surface = Home | Calendar | Email | Browser | VideoCalling | Reminders | Photos | Documents | Music | Videos
  | Rides | Delivery | Services | Passwords | DeviceSettings
type Connectivity = Offline | Scanning | NoNetworks | Connecting | Online | CaptivePortal | WrongPassword | ConnectionFailed | WifiOnly
type HomePage = MainCards | CallsAndReminders | PhotosAndMusic | DocumentsAndRides | DeliveryAndPasswords | ShortcutOverflow
  | VideoPage | FirstShortcuts | SecondShortcuts | ThirdShortcuts
type RailPopover = NoPopover | WifiPopover | VolumePopover
type SettingsPage = TextSizeSettings | BrightnessSettings | VoiceSettings | NetworkSettings | NetworkHelpSettings | EmailCalendarSettings | AccountSettings
  | ShortcutsSettings | PeopleWhoHelpSettings | RememberedSettings | AboutSettings
type Shell = {
  readiness: Readiness,
  surface: Surface,
  returnSurface: Surface,
  connectivity: Connectivity,
  videoCallingEnabled: bool,
  remoteControlEnabled: bool,
  reasoningAvailable: bool,
  microphoneAllowed: bool,
  observationAllowed: bool,
  homePage: HomePage, railPopover: RailPopover, settingsPage: SettingsPage,
  contextVersion: int
}

pure val initial: Shell = {
  readiness: Starting, surface: Home, returnSurface: Home,
  connectivity: Offline, videoCallingEnabled: false, remoteControlEnabled: false, reasoningAvailable: false,
  microphoneAllowed: false, observationAllowed: false, homePage: MainCards,
  railPopover: NoPopover, settingsPage: TextSizeSettings, contextVersion: 0
}

pure def canFinishStartup(s: Shell): bool = s.readiness == Starting
pure def finishStartup(s: Shell, succeeded: bool): Shell = {
  ...s, readiness: if (succeeded) Ready else StartupFailed,
  contextVersion: s.contextVersion + 1
}
pure def canRetryStartup(s: Shell): bool = s.readiness == StartupFailed
pure def retryStartup(s: Shell): Shell = {
  ...s, readiness: Starting, contextVersion: s.contextVersion + 1
}
pure def alwaysContextVersionIsNonnegative(s: Shell): bool = s.contextVersion >= 0
pure def sometimesReadyAtHome(s: Shell): bool = s.readiness == Ready and s.surface == Home
pure def sometimesStartupCanFail(s: Shell): bool = s.readiness == StartupFailed
```

### Home's five pages hold their cards in the owner's order, two columns to a page

Keep the five native page identities (`homeColumns`) for legacy saved routes,
offline glance rules, and in-progress services (`Music`, `Videos`, `Rides`,
`Delivery`, `Services`), which remain accessible via voice, calendar, and
Companion while the 8 default web shortcuts (`YouTube`, `Spotify`, `Instacart`,
`Uber`, `TaskRabbit`, `Facebook`, `Instagram`, `Wikipedia`) live on the live
Home track (`homeTrack`, matching `prototype/layer/core.js`). The
[shortcut model](./shortcuts.md) supplies the ordered columns.
Remove hidden columns before laying them out. Two adjacent columns fill
the view. Each arrow advances or retreats by exactly one column over 600 ms
with a smooth start and stop, or instantly when reduced motion is requested.
The right column becomes the left on the next step, and the left becomes
the right on the previous step. There is one dot per pair, including the last
pair, which ends with Documents and Passwords when the vault is available.
With eight default shortcuts and Passwords there are seven stops, eight
with Video calling enabled. A stop is named for its right column so adding
or removing shortcuts does not change a saved app destination. If the
selected column disappears, move to the nearest remaining destination.

The saved route `DeliveryAndPasswords` ends at Documents and Passwords.
Delivery and Services stay out of Home navigation before and after setup,
online or offline, including in compact mode and when Passwords is absent.
Neither takes a slot, row or focus stop. Grace can still open both apps.
The Instacart and TaskRabbit website shortcuts are independent.

```quint
type HomeCard = CalendarCard | EmailCard | InternetCard | VideoCallingCard | RemindersCard | PhotosCard | MusicCard
  | VideosCard | DocumentsCard | RidesCard | DeliveryCard | ServicesCard | PasswordsCard
type HomeColumn = { page: HomePage, cards: List[HomeCard] }
pure val homePages: List[HomePage] = List(MainCards, CallsAndReminders, PhotosAndMusic, DocumentsAndRides, DeliveryAndPasswords)
pure def homePageIndex(page: HomePage): int = match page {
  | MainCards => 0
  | CallsAndReminders => 1
  | PhotosAndMusic => 2
  | DocumentsAndRides => 3
  | DeliveryAndPasswords => 4
  | ShortcutOverflow => 5
  | VideoPage => 6
  | FirstShortcuts => 7
  | SecondShortcuts => 8
  | ThirdShortcuts => 9
}
pure def homePageOfIndex(idx: int): HomePage =
  if (idx <= 0) MainCards else
    homePages.concat(List(ShortcutOverflow, VideoPage, FirstShortcuts, SecondShortcuts, ThirdShortcuts)).nthOr(idx, ShortcutOverflow)
pure def lawShellHomePageIndexRoundTrips(page: HomePage): bool =
  homePageOfIndex(homePageIndex(page)) == page
pure def homeSection(page: HomePage, count: int): int = match page {
  | MainCards => 0
  | VideoPage => 1
  | CallsAndReminders => 1
  | PhotosAndMusic => 2
  | FirstShortcuts => 2
  | SecondShortcuts => 3
  | ThirdShortcuts => 3
  | ShortcutOverflow => 4
  | DocumentsAndRides => (5 + SC::clusterCount(count)) / 2
  | DeliveryAndPasswords => (6 + SC::clusterCount(count)) / 2
}
pure def clampShellHomePage(page: HomePage, items: List[SC::Shortcut], hasPasswords: bool, videoCallingEnabled: bool): HomePage = {
  val groups = SC::clusterCount(items.length())
  if (page == VideoPage and not(videoCallingEnabled)) CallsAndReminders
  else if ((page == DeliveryAndPasswords and not(hasPasswords)) or
    (page == FirstShortcuts and groups < 1) or (page == SecondShortcuts and groups < 2) or
    (page == ThirdShortcuts and groups < 3) or (page == ShortcutOverflow and groups < 4)) DocumentsAndRides
  else page
}
pure def lawClampedShellPageStaysInBounds(page: HomePage, items: List[SC::Shortcut], hasPasswords: bool, videoCallingEnabled: bool): bool = {
  val clamped = clampShellHomePage(page, items, hasPasswords, videoCallingEnabled)
  val section = homeSection(clamped, items.length())
  section >= 0 and section < SC::homePageCount(items, hasPasswords) and
    (clamped == VideoPage implies videoCallingEnabled) and (clamped == DeliveryAndPasswords implies hasPasswords)
}
type HomePanel = { page: HomePage, slot: SC::HomeSlot }
pure def pageForColumn(slot: SC::HomeSlot, position: int): HomePage =
  if (slot == SC::CalendarSlot or slot == SC::EmailInternetSlot) MainCards
  else if (slot == SC::VideoCallingSlot) VideoPage
  else if (slot == SC::RemindersSlot) CallsAndReminders
  else if (slot == SC::PhotosSlot) PhotosAndMusic
  else if (slot == SC::DocumentsSlot) DocumentsAndRides
  else if (slot == SC::PasswordsSlot) DeliveryAndPasswords
  else if (position == 5) FirstShortcuts
  else if (position == 6) SecondShortcuts
  else if (position == 7) ThirdShortcuts
  else ShortcutOverflow
pure def homeTrack(items: List[SC::Shortcut], hasPasswords: bool, videoCallingEnabled: bool): List[HomePanel] = {
  val panels = SC::homeSlots(items, hasPasswords).foldl(List(), (track, slot) =>
    track.append({ page: pageForColumn(slot, track.length()), slot: slot }))
  panels.select(panel => videoCallingEnabled or panel.page != VideoPage)
}
pure def homeStopCount(items: List[SC::Shortcut], hasPasswords: bool, videoCallingEnabled: bool): int =
  homeTrack(items, hasPasswords, videoCallingEnabled).length() - 1
pure def lawHomeTrackStopCountMatchesPrototype(videoCallingEnabled: bool): bool =
  homeStopCount(SC::defaultShortcuts, true, videoCallingEnabled) == (if (videoCallingEnabled) 8 else 7)
pure val homeSlideMillis: int = 600
pure def homeStep(index: int, forward: bool, columns: int): int =
  if (forward) (if (index < columns - 2) index + 1 else index)
  else if (index > 0) index - 1 else index
pure def lawHomeArrowsKeepOneColumnAndStopAtTheEnds(index: int, columns: int): bool =
  (columns >= 2 and index >= 0 and index <= columns - 2) implies (
    homeStep(index, true, columns) == (if (index == columns - 2) index else index + 1) and
    homeStep(index, false, columns) == (if (index == 0) index else index - 1)
  )
pure val itemsValues = SC::itemsValues
pure val homeColumns: List[HomeColumn] = List(
  { page: MainCards, cards: List(CalendarCard) },
  { page: MainCards, cards: List(EmailCard, InternetCard) },
  { page: CallsAndReminders, cards: List(VideoCallingCard) },
  { page: CallsAndReminders, cards: List(RemindersCard) },
  { page: PhotosAndMusic, cards: List(PhotosCard) },
  { page: PhotosAndMusic, cards: List(MusicCard, VideosCard) },
  { page: DocumentsAndRides, cards: List(DocumentsCard) },
  { page: DocumentsAndRides, cards: List(RidesCard) },
  { page: DeliveryAndPasswords, cards: List(DeliveryCard, ServicesCard) },
  { page: DeliveryAndPasswords, cards: List(PasswordsCard) })
pure def cardOpens(card: HomeCard): Surface = match card {
  | CalendarCard => Calendar
  | EmailCard => Email
  | InternetCard => Browser
  | VideoCallingCard => VideoCalling
  | RemindersCard => Reminders
  | PhotosCard => Photos
  | MusicCard => Music
  | VideosCard => Videos
  | DocumentsCard => Documents
  | RidesCard => Rides
  | DeliveryCard => Delivery
  | ServicesCard => Services
  | PasswordsCard => Passwords
}
pure def columnsOn(page: HomePage): List[HomeColumn] = homeColumns.select(c => c.page == page)
pure def pageOf(card: HomeCard): HomePage =
  homeColumns.foldl(MainCards, (found, c) => if (c.cards.includes(card)) c.page else found)
pure def lawEveryPageHasTwoColumnsOfOneOrTwoCards(page: HomePage): bool =
  if (page == ShortcutOverflow)
    columnsOn(page).length() == 0 and homePageIndex(page) == SC::maxHomePages - 1 and
    SC::homePageCountForCount(SC::maxShortcuts, true) == SC::maxHomePages
  else if (not(homePages.includes(page))) columnsOn(page).length() == 0 and homePageIndex(page) >= SC::maxHomePages
  else homePages.includes(page) and columnsOn(page).length() == 2 and
    columnsOn(page).every(c => c.cards.length() == 1 or c.cards.length() == 2)
pure def lawEachCardStandsOnOnePageAndOpensItsOwnApp(card: HomeCard, other: HomeCard): bool =
  homeColumns.select(c => c.cards.includes(card)).length() == 1 and
    cardOpens(card) != Home and cardOpens(card) != DeviceSettings and
    (card != other implies cardOpens(card) != cardOpens(other))
pure def lawThePagesFollowTheOwnersOrder(card: HomeCard): bool =
  homeColumns.listMap(c => c.page) ==
    List(MainCards, MainCards, CallsAndReminders, CallsAndReminders, PhotosAndMusic, PhotosAndMusic,
      DocumentsAndRides, DocumentsAndRides, DeliveryAndPasswords, DeliveryAndPasswords) and
  columnsOn(pageOf(card)).some(c => c.cards.includes(card))
```

### Home cards open their named surface without activating a microphone or controller

Calendar displays real upcoming appointments, Email displays real unread
messages, and Internet previews the retained browser state. Sample names,
dates, messages and balances from the prototype are not product defaults.
The whole card is the button, from the page that shows it or the edge where
it peeks in. A shortcut group and the private Passwords card become interactive
only on their own page. Their clipped previews stay out of the focus order.
The one control inside the Music card is Play or Pause. Paging
is the person's swipe, arrow or dot, or Grace showing the page that holds the
app she was asked about; Home never pages itself, and paging keeps the person
on Home. Opening a card changes the navigation context and preserves
permissions. Video calling and remote screen control are controlled by two
independent default-OFF flags: `videoCallingEnabled` (default `false`) and
`remoteControlEnabled` (default `false`, requiring `videoCallingEnabled`).
When `videoCallingEnabled` is `false`, `VideoCallingCard`, the `VideoCalling`
surface, hazard video-call chips, and all remote-control switches are hidden
and disabled. When `remoteControlEnabled` is `false` (even if
`videoCallingEnabled` is `true`), `Can see my screen` and `Can control my
screen` remain hidden in Settings. When `videoCallingEnabled` is `true` and
offline, Video calling does not open: its tap gives the notice "Video calls
need the internet."

```quint
pure def isTaskSurface(destination: Surface): bool = destination != DeviceSettings
pure def effectiveRemoteControl(s: Shell): bool = s.videoCallingEnabled and s.remoteControlEnabled
pure def showsScreenPermissionsInSettings(s: Shell): bool = effectiveRemoteControl(s)
pure def showsHazardVideoCallAction(s: Shell): bool = s.videoCallingEnabled
pure def cardVisible(s: Shell, card: HomeCard): bool =
  card != DeliveryCard and card != ServicesCard and (card != VideoCallingCard or s.videoCallingEnabled)
pure def canSetVideoCallingEnabled(s: Shell, on: bool): bool = on != s.videoCallingEnabled
pure def setVideoCallingEnabled(s: Shell, on: bool): Shell = {
  ...s,
  videoCallingEnabled: on,
  remoteControlEnabled: if (on) s.remoteControlEnabled else false,
  surface: if (not(on) and s.surface == VideoCalling) Home else s.surface,
  returnSurface: if (not(on) and s.returnSurface == VideoCalling) Home else s.returnSurface,
  contextVersion: s.contextVersion + 1
}
pure def canSetRemoteControlEnabled(s: Shell, on: bool): bool =
  on != s.remoteControlEnabled and (on implies s.videoCallingEnabled)
pure def setRemoteControlEnabled(s: Shell, on: bool): Shell = {
  ...s,
  remoteControlEnabled: on,
  contextVersion: s.contextVersion + 1
}
pure def canOpenSurface(s: Shell, destination: Surface): bool =
  s.readiness == Ready and isTaskSurface(destination) and
  (destination == VideoCalling implies (s.videoCallingEnabled and s.connectivity == Online))
pure def openSurface(s: Shell, destination: Surface): Shell = {
  ...s, surface: destination, returnSurface: destination,
  homePage: if (destination == Home) MainCards else s.homePage, railPopover: NoPopover,
  contextVersion: s.contextVersion + 1
}
pure def alwaysVideoCallingSurfaceRequiresFlag(s: Shell): bool =
  (s.remoteControlEnabled implies s.videoCallingEnabled) and
  ((s.surface == VideoCalling or s.returnSurface == VideoCalling) implies s.videoCallingEnabled)
pure def lawHomeOmitsDeliveryAndServicesButKeepsTheirRoutes(s: Shell): bool =
  not(cardVisible(s, DeliveryCard)) and not(cardVisible(s, ServicesCard)) and
    (s.readiness == Ready implies (canOpenSurface(s, Delivery) and canOpenSurface(s, Services)))
pure def lawVideoCallingDisabledHidesCallingAndControl(s: Shell): bool =
  not(s.videoCallingEnabled) implies
    (not(cardVisible(s, VideoCallingCard)) and
     not(canOpenSurface(s, VideoCalling)) and
     not(showsHazardVideoCallAction(s)) and
     not(showsScreenPermissionsInSettings(s)) and
     not(canSetRemoteControlEnabled(s, true)))
pure def lawRemoteControlDisabledHidesScreenPermissions(s: Shell): bool =
  not(effectiveRemoteControl(s)) implies not(showsScreenPermissionsInSettings(s))
pure def lawVideoCallingOpensOnlyOnline(s: Shell): bool =
  (s.readiness == Ready and s.connectivity != Online) implies
    (not(canOpenSurface(s, VideoCalling)) and canOpenSurface(s, Reminders) and canOpenSurface(s, Photos))
pure def sometimesCalendarIsReachable(s: Shell): bool = s.surface == Calendar
pure def sometimesEmailIsReachable(s: Shell): bool = s.surface == Email
pure def sometimesBrowserIsReachable(s: Shell): bool = s.surface == Browser
pure def sometimesRemindersIsReachable(s: Shell): bool = s.surface == Reminders
pure def sometimesVideoCallingIsReachable(s: Shell): bool = s.surface == VideoCalling
pure def sometimesPasswordsIsReachable(s: Shell): bool = s.surface == Passwords
pure val eval_witness_sometimesVideoCallingIsReachable = (
  ("finishStartup", true),
  ("setConnectivity", Online),
  ("setVideoCallingEnabled", true),
  ("openSurface", VideoCalling)
)
pure val eval_witness_canSetRemoteControlEnabled = (
  ("setVideoCallingEnabled", true),
  ("setRemoteControlEnabled", true)
)
pure def canChooseHomePage(s: Shell, page: HomePage): bool = s.readiness == Ready and s.surface == Home
pure def chooseHomePage(s: Shell, page: HomePage): Shell = {
  ...s, homePage: page, contextVersion: s.contextVersion + 1
}
pure def sometimesSecondHomePageIsReachable(s: Shell): bool = s.surface == Home and s.homePage == CallsAndReminders
pure def sometimesLastHomePageIsReachable(s: Shell): bool = s.surface == Home and s.homePage == DeliveryAndPasswords
```

### Settings and rail popovers preserve the surface underneath

Leaving a task surface invalidates its browser context. Returning does not
itself authorize a new action. Home hides an existing browser; the browser's
separate Close command clears its tabs. No connectivity check gates opening
Settings, Home, Calendar, Reminders, Photos or Documents. Offline Email may
show retained mail with an unavailable-refresh notice; an app that needs the
internet opens to Camilla's no-internet note with Connect or Get help, and
never discards what it holds. Wi-Fi and Volume popovers close on a second
tap, outside tap or Close. Settings lists its pages in one order, People who
help and What Grace remembers just before About this tablet, which is last;
the No internet help page is reached from Wi-Fi, not listed. A red dot marks
the need's home and stays after its notice leaves, until the need ends. It
sits on Settings' Email & calendar row while there is no email or an email
account needs her to sign in again ([Notices](./notices.md) `emailNeedsYou`),
on the Account row while [her Grace account needs her](./setup.md)
(`accountNeedsYou`), and on What Grace remembers while [a detail waits for her
Keep](./savedDetails.md) (`detailsNeedHerAnswer`). The rail's Settings button
shows it for any of the three.

People who help (sidebar nav label `Helpers`, page header `People who help`) exposes Care Circle invite/revoke, Care Plan visibility, Spending limits, and the Activity / Audit log symmetrically with the Companion. Each person's independent `Can see my screen` and `Can control my screen` switches (both off by default) show only when both `videoCallingEnabled` and `remoteControlEnabled` are `true`. Account sits at the top of Settings (with `Your photo` when `videoCallingEnabled` is `true`). What Grace remembers (sidebar nav label `Memory`, page header `What Grace remembers`) exposes Saved details (`Forget this` + Undo, `Forget everything`), `Websites you've visited` + `Sign out of all websites`, and `Open Passwords`.

```quint
pure val settingsRows: List[SettingsPage] = List(AccountSettings, TextSizeSettings, BrightnessSettings, VoiceSettings, NetworkSettings,
  EmailCalendarSettings, ShortcutsSettings, PeopleWhoHelpSettings, RememberedSettings, AboutSettings)
type TabletParityFeature = ManageCareCircle | ManageCarePlan | ManageSpendingLimits | ViewActivityAuditLog | ChooseCallingPhoto | ManageSavedDetails | ClearBrowsingData
pure def tabletParitySettingsPage(feature: TabletParityFeature): SettingsPage = match feature {
  | ManageCareCircle => PeopleWhoHelpSettings
  | ManageCarePlan => PeopleWhoHelpSettings
  | ManageSpendingLimits => PeopleWhoHelpSettings
  | ViewActivityAuditLog => PeopleWhoHelpSettings
  | ChooseCallingPhoto => AccountSettings
  | ManageSavedDetails => RememberedSettings
  | ClearBrowsingData => RememberedSettings
}
pure def lawTabletExposesAllCompanionParityFeatures(feature: TabletParityFeature): bool =
  settingsRows.includes(tabletParitySettingsPage(feature))
pure def lawSettingsEndWithPeopleRememberedAndAbout(page: SettingsPage): bool =
  settingsRows.nthOr(6, AboutSettings) == ShortcutsSettings and
    settingsRows.nthOr(7, AboutSettings) == PeopleWhoHelpSettings and settingsRows.nthOr(8, AboutSettings) == RememberedSettings and
    settingsRows.nthOr(settingsRows.length() - 1, TextSizeSettings) == AboutSettings and
    (settingsRows.includes(page) iff page != NetworkHelpSettings)
pure def isNativeSurface(destination: Surface): bool =
  destination == DeviceSettings
pure def canOpenNative(s: Shell, destination: Surface): bool =
  s.readiness == Ready and isNativeSurface(destination)
pure def openNative(s: Shell, destination: Surface): Shell = {
  ...s, surface: destination, railPopover: NoPopover,
  returnSurface: if (isTaskSurface(s.surface)) s.surface else s.returnSurface,
  contextVersion: s.contextVersion + 1
}
pure def canReturnFromNative(s: Shell): bool = s.readiness == Ready and isNativeSurface(s.surface)
pure def returnFromNative(s: Shell): Shell = {
  ...s, surface: s.returnSurface, railPopover: NoPopover, contextVersion: s.contextVersion + 1
}
pure def canChooseSettingsPage(s: Shell, page: SettingsPage): bool =
  s.readiness == Ready and (page == NetworkHelpSettings implies s.connectivity == WifiOnly)
pure def chooseSettingsPage(s: Shell, page: SettingsPage): Shell = {
  ...s, surface: DeviceSettings, settingsPage: page, railPopover: NoPopover,
  returnSurface: if (isTaskSurface(s.surface)) s.surface else s.returnSurface,
  contextVersion: s.contextVersion + 1
}
pure def canTogglePopover(s: Shell, popover: RailPopover): bool =
  s.readiness == Ready and popover != NoPopover
pure def togglePopover(s: Shell, popover: RailPopover): Shell = {
  ...s, railPopover: if (s.railPopover == popover) NoPopover else popover,
  contextVersion: s.contextVersion + 1
}
pure def canDismissPopover(s: Shell): bool = s.railPopover != NoPopover
pure def dismissPopover(s: Shell): Shell = {
  ...s, railPopover: NoPopover, contextVersion: s.contextVersion + 1
}
pure def alwaysReturnDestinationIsAnApplication(s: Shell): bool = isTaskSurface(s.returnSurface)
pure def sometimesSettingsWorkOffline(s: Shell): bool =
  s.surface == DeviceSettings and s.settingsPage == NetworkSettings and s.connectivity == Offline
pure def sometimesEmailCalendarSettingsIsReachable(s: Shell): bool =
  s.surface == DeviceSettings and s.settingsPage == EmailCalendarSettings
pure def sometimesPeopleWhoHelpIsReachable(s: Shell): bool =
  s.surface == DeviceSettings and s.settingsPage == PeopleWhoHelpSettings
```

### About this tablet says when updates were last checked only after the host checked

About this tablet says "Grace tablet · version 0.1". Under it, "Last checked
for updates today at 9:02 am" shows only when the host has reported a check,
with that check's time. It says everything is up to date only when that
finished check found nothing newer, as [updates](./updates.md) says.

```quint
type UpdateLine = NoUpdateLine | LastCheckedLine
pure def aboutUpdateLine(hostReportedCheck: bool): UpdateLine = if (hostReportedCheck) LastCheckedLine else NoUpdateLine
pure def lawAboutClaimsOnlyAReportedCheck(hostReportedCheck: bool): bool =
  (aboutUpdateLine(hostReportedCheck) == LastCheckedLine) iff hostReportedCheck
```

### Wi-Fi with no internet offers Get help, every other lost connection offers Connect

`WifiOnly` is a tablet that is on a Wi‑Fi network through which no internet
comes, as when the internet company has an outage. Connecting again would not
help, so wherever the tablet offers its one step, the notice on the screen,
the rail's note, Email, the browser's offline page, Grace's grey message and
the Wi‑Fi page, the step is Get help instead of Connect. Get help opens a page
under Settings › Wi‑Fi with what to try and Check again, and under the steps
the plain line "Video calls need the internet. You can still call Susan from
your phone."; Back returns to Wi‑Fi. The page goes when the tablet is no
longer on Wi‑Fi without internet. The rail's mark is then full with a red
exclamation point, never struck through.

```quint
pure def networkStep(connectivity: Connectivity): SettingsPage =
  if (connectivity == WifiOnly) NetworkHelpSettings else NetworkSettings
pure def lawTheNetworkStepIsOpen(s: Shell): bool =
  s.readiness == Ready implies canChooseSettingsPage(s, networkStep(s.connectivity))
pure def alwaysNetworkHelpIsForWifiWithoutInternet(s: Shell): bool =
  s.settingsPage == NetworkHelpSettings implies s.connectivity == WifiOnly
pure def sometimesNetworkHelpShown(s: Shell): bool =
  s.surface == DeviceSettings and s.settingsPage == NetworkHelpSettings
```

### Offline, Ask Grace opens her chat

Grace's voice is in the cloud, so while the tablet is not connected she
cannot answer. The Ask Grace orb then greys and stops moving, and a tap still
opens her chat, where her earlier messages are and what she types waits to be
sent. Ask Grace closes an open rail note.

```quint
pure def lawAskGraceUsesNoPopover(popover: RailPopover): bool =
  popover == NoPopover or popover == WifiPopover or popover == VolumePopover
```

## Story: Know why a Home card is empty

> As Margaret, I want each Home card to say what is in it or why it is empty,
> never to go blank, and to be told a cause that empties several cards once,
> in one notice, with its one fix. I want Grace to show me what she can do
> where a card has nothing yet. When the internet is down, I want no card to
> tell me something is happening now that nobody could confirm.

Each card keeps its shape when empty: faded rows where rows would be, dashed
frames where photos go. A status says what is true in a few words. Grace’s
offer, beside her sparkle, says what she can do; Files’ hint is not an
offer, so it has no sparkle and says only how photos arrive. Email’s and Calendar’s statuses
are [Email across accounts](./mailboxes.md)’s and
[Calendars across accounts](./calendars.md)’s; the other cards' statuses are
the glances of the apps they open. The one notice at a time, and its order,
is [Notices](./notices.md)’; while set-up is on the screen there is no
no-internet banner and no Back online, since set-up is the way online. The
shell composes every sentence; the rules choose what each card says.

### Photos says No photos yet, and how photos arrive, while it holds none

Camilla's Files card is the Photos card. With no photos it keeps dashed
frames where photos go and says "No photos yet", and, as plain text inside
the large empty frame under its picture mark, "Photos your family sends will
appear here." A card with photos shows them and no hint.

```quint
type HomePhotosStatus = NoPhotosYet | ShowsPhotos
pure def homePhotosStatus(photos: int): HomePhotosStatus = if (photos > 0) ShowsPhotos else NoPhotosYet
pure def homePhotosHint(photos: int): bool = photos <= 0
pure def lawPhotosHintOnlyWhenEmpty(photos: int): bool =
  (homePhotosHint(photos) iff homePhotosStatus(photos) == NoPhotosYet) and
  (homePhotosStatus(photos) == NoPhotosYet iff photos <= 0)
```

### Passwords says None saved yet with Grace's offer, then only that they are kept on this tablet

Passwords fills a whole column at the same height as Documents, even when empty.
While no password is saved, the Passwords card says "None saved yet" and,
under Grace's sparkle, "Grace can save them when you sign in.", even while a
notice is up; the offer has no ✕ and no button. Once any is saved it says
"Kept on this tablet". Like every Home card, the whole card opens Passwords,
with no Open, Add or + of its own. Only whether any is saved crosses from the
vault to the app, never a count, a site or an account. While the app does not
know, because the vault is locked or did not answer, the card shows neither
the offer nor a status.

```quint
type SavedPasswords = SavedUnknown | NoneSaved | SomeSaved
type PasswordsCardView = PlainPasswords | OfferToSave | KeptOnTablet
pure def passwordsCard(saved: SavedPasswords): PasswordsCardView = match saved {
  | NoneSaved => OfferToSave
  | SomeSaved => KeptOnTablet
  | SavedUnknown => PlainPasswords
}
pure def lawPasswordsCardSaysOnlyWhetherAnyIsSaved(saved: SavedPasswords): bool =
  (passwordsCard(saved) == OfferToSave iff saved == NoneSaved) and
  (passwordsCard(saved) == KeptOnTablet iff saved == SomeSaved) and
  (passwordsCard(saved) == PlainPasswords iff saved == SavedUnknown)
pure val savedValues = Set(SavedUnknown, NoneSaved, SomeSaved)
```

### Offline, Internet has no status and still opens the browser

While the tablet is not connected, the Internet card says nothing under its
name; the notice says why. Like every Home card, the whole card is the
button, with no Open of its own, and offline it is not greyed: it opens the
browser, which shows its offline page with Connect
([the browser](./browser.md)). Online, it says which website was open, or
"Open a website".

```quint
pure def internetStatusShown(connectivity: Connectivity): bool = connectivity == Online
pure def lawOfflineInternetIsQuiet(connectivity: Connectivity): bool =
  internetStatusShown(connectivity) iff connectivity == Online
```

### Offline, a card fed by the internet keeps what it last showed and never shows something happening now

While the tablet is not connected, every card whose news comes over the
internet (Video calling, Photos, Music, Videos, Documents and Rides)
keeps what it last showed and says, as Camilla's
cards do, "Last updated a few minutes ago". None of them shows a live state:
no car on the way or call under way. A ride booked for later still shows
its day, time and place. Video calling keeps its faces.
Calendar, Email and Internet keep their own offline words, and Reminders and
Passwords, which live on the tablet, work as they do online.

```quint
pure def fedByTheInternet(card: HomeCard): bool =
  not(card == CalendarCard or card == EmailCard or card == InternetCard or card == RemindersCard or card == PasswordsCard)
pure def cardSaysLastUpdated(card: HomeCard, connectivity: Connectivity): bool =
  connectivity != Online and fedByTheInternet(card)
pure def cardShowsLive(card: HomeCard, connectivity: Connectivity, glanceIsLive: bool): bool =
  glanceIsLive and not(cardSaysLastUpdated(card, connectivity))
pure def lawOfflineCardsShowNothingLive(card: HomeCard, connectivity: Connectivity, glanceIsLive: bool): bool =
  (connectivity != Online and fedByTheInternet(card)) implies
    (cardSaysLastUpdated(card, connectivity) and not(cardShowsLive(card, connectivity, glanceIsLive)))
pure def lawLocalCardsWorkOffline(connectivity: Connectivity, glanceIsLive: bool): bool =
  not(cardSaysLastUpdated(RemindersCard, connectivity)) and
    cardShowsLive(RemindersCard, connectivity, glanceIsLive) == glanceIsLive and
    not(cardSaysLastUpdated(PasswordsCard, connectivity))
```

### Offline, Rides, Delivery, Services and Video calling hide every line that says something is happening now

While offline, Grace hides lines that report live activity. On Home,
[rides](../concierge/ridePlanning.md) replaces "Your car is here", "On the
way", "Car in 6 min" and "Booking your ride…" with "Last updated a few
minutes ago". [Video calling](../shared/calling.md) does the same for
"On a call with David" and "Calling David…".

The [delivery](../concierge/groceryAndErrands.md) summary hides "Arriving
2–4 pm". The [services](../concierge/homeServices.md) summary hides
"Mike's arrived", "Booking Mike's…", "Cancelling…" and calls to find help.
Delivery and Services have no Home buttons. Other lines, including a ride
booked for Friday or a missed call, stay as they were.

```quint
pure def rideLineIsLive(kind: RP::RideGlanceKind): bool =
  kind == RP::GlanceCarHere or kind == RP::GlanceOnTheWay or kind == RP::GlanceCarComing or kind == RP::GlanceBooking
pure def deliveryLineIsLive(kind: GE::DeliveryGlanceKind): bool = kind == GE::Arriving
pure def servicesLineIsLive(kind: HS::ServicesGlanceKind): bool =
  kind == HS::VisitArrived or kind == HS::BookingPro or kind == HS::CancellingVisit or
    kind == HS::AskingPros or kind == HS::DeskLooking
pure def callingLineIsLive(glance: CL::CallingGlance, callWith: str): bool =
  glance == CL::OnCallWith or glance == CL::CallingOut({ callingWho: callWith })
pure def lineShown(connectivity: Connectivity, live: bool): bool = connectivity == Online or not(live)
pure def lawOfflineRidesShowNoLiveLine(rideKind: RP::RideGlanceKind, connectivity: Connectivity): bool =
  (connectivity != Online and lineShown(connectivity, rideLineIsLive(rideKind)) implies not(rideLineIsLive(rideKind))) and
  (connectivity == Online implies lineShown(connectivity, rideLineIsLive(rideKind))) and
  not(rideLineIsLive(RP::GlanceBooked))
pure def lawOfflineDeliveryShowsNoLiveLine(deliveryKind: GE::DeliveryGlanceKind, connectivity: Connectivity): bool =
  (connectivity != Online and lineShown(connectivity, deliveryLineIsLive(deliveryKind)) implies not(deliveryLineIsLive(deliveryKind))) and
  (connectivity == Online implies lineShown(connectivity, deliveryLineIsLive(deliveryKind)))
pure def lawOfflineServicesShowNoLiveLine(servicesKind: HS::ServicesGlanceKind, connectivity: Connectivity): bool =
  (connectivity != Online and lineShown(connectivity, servicesLineIsLive(servicesKind)) implies not(servicesLineIsLive(servicesKind))) and
  (connectivity == Online implies lineShown(connectivity, servicesLineIsLive(servicesKind))) and
  not(servicesLineIsLive(HS::VisitBooked))
pure def lawOfflineCallingShowsNoLiveLine(glance: CL::CallingGlance, callWith: str, connectivity: Connectivity): bool =
  (connectivity != Online and lineShown(connectivity, callingLineIsLive(glance, callWith)) implies not(callingLineIsLive(glance, callWith))) and
  (connectivity == Online implies lineShown(connectivity, callingLineIsLive(glance, callWith))) and
  not(callingLineIsLive(CL::MissedCallFrom({ missedWho: callWith }), callWith))
pure val callWithValues = Set("david", "susan")
pure val glanceValues = Set(CL::OnCallWith, CL::CallingOut({ callingWho: "david" }),
  CL::MissedCallFrom({ missedWho: "david" }), CL::CallableFaces)
```

## Story: Keep control through interruptions

> As a person using Grace, I can stop, leave, sleep or lose a connection
> without hidden assistance continuing, and still use the device itself.

### Sleep and restart invalidate the prior device context

The owning application pauses assistance on a changed context and needs an
explicit Resume plus fresh observation before continuing. Sleep preserves
the selected surface. Restart returns to startup/Home; durable personal
memory and unresolved payment evidence are owned by their own modules.

```quint
pure def canSleep(s: Shell): bool = s.readiness == Ready
pure def sleep(s: Shell): Shell = {
  ...s, readiness: Sleeping, railPopover: NoPopover, contextVersion: s.contextVersion + 1
}
pure def canWake(s: Shell): bool = s.readiness == Sleeping
pure def wake(s: Shell): Shell = {
  ...s, readiness: Ready, contextVersion: s.contextVersion + 1
}
pure def restart(s: Shell): Shell = {
  ...s, readiness: Starting, surface: Home, returnSurface: Home,
  reasoningAvailable: false, observationAllowed: false, railPopover: NoPopover, homePage: MainCards,
  contextVersion: s.contextVersion + 1
}
pure def sometimesSleepingKeepsTheSurface(s: Shell): bool =
  s.readiness == Sleeping and s.surface == Browser
```

### Low battery pauses background work and lets Android sleep

At 15% or below, even on a weak charger, Grace saves power until the tablet
reports at least 20%. An unknown reading leaves the last decision alone.
The Android host checks at startup and on battery changes, including while
Grace is in the background. A power change never turns on the screen.

While saving power, Grace stops the idle embedded agent and skips speculative
voice and agent preparation. Opening Grace for help can start the agent in
the foreground. After she closes Grace, opens another app or turns off the
display, the agent stays ready for two minutes and then stops, so opening
Grace again soon needs no new start. Android restarts and credential
refreshes respect the same limit.

The two minutes do not carry work on. Closing Grace pauses unfinished work,
and so does losing the microphone when the display turns off or another app
comes in front ([workspace](./workspace.md)). The task and transcript stay for
her return, and an unfinished payment keeps its record. A tablet that never
allowed the microphone has none to lose, so work there can go on until the
two minutes end. Reminders and appointments still light the display, and the local command to stop sharing
remains available. Saving power neither adds nor removes a way to receive a call: while Android
has turned the display off, an incoming call does not light it yet.

After a minute without interaction on an idle Home or Grace sleep screen,
Grace lets the display turn off. On a managed tablet without a screen
credential she asks Android to sleep the display. Other tablets follow
Android's own timeout. Grace never changes the system timeout, requests
extra privileges or locks another app. Input cancels the pending sleep.
An open conversation, a call, sharing, an urgent sheet, playback or active
work prevents a forced sleep. Android can always sleep sooner on its own.

```quint
import nativeBridge.* from "../kinds/nativeBridge"
pure val graceDeviceOfficialAppCall: NativeCall = { plugin: "GraceDevice", method: "officialApp", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDeviceOpenOfficialAppCall: NativeCall = { plugin: "GraceDevice", method: "openOfficialApp", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceDevicePowerDemandCall: NativeCall = { plugin: "GraceDevice", method: "setPowerDemand", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val lowBatteryPercent: int = 15
pure val recoveredBatteryPercent: int = 20
pure val lowBatteryIdleMs: int = 60000
pure def conserveBattery(previous: bool, percent: int): bool =
  if (percent < 0 or percent > 100) previous
  else percent <= lowBatteryPercent or (previous and percent < recoveredBatteryPercent)
pure def lawBatteryRecoveryNeedsCharge(previous: bool, percent: int): bool =
  ((percent >= 0 and percent <= 15) implies conserveBattery(previous, percent)) and
  ((percent >= 20 and percent <= 100) implies not(conserveBattery(previous, percent))) and
  ((percent < 0 or percent > 100 or (percent > 15 and percent < 20)) implies
    conserveBattery(previous, percent) == previous)
pure val agentRestMs: int = 120000
pure def keepsAgent(saving: bool, requested: bool, restedMs: int): bool =
  not(saving) or requested or restedMs < agentRestMs
pure def lawTheAgentRestsBeforeItStops(saving: bool, requested: bool, restedMs: int): bool =
  ((not(saving) or requested) implies keepsAgent(saving, requested, restedMs)) and
  (restedMs < agentRestMs implies keepsAgent(saving, requested, restedMs)) and
  ((saving and not(requested) and restedMs >= agentRestMs) implies not(keepsAgent(saving, requested, restedMs)))
pure val restedMsValues = Set(0, 119999, 120000, 600000)
type PowerDemand = { agent: bool, idle: bool }
pure def powerDemand(s: Shell, requested: bool, busy: bool): PowerDemand = {
  agent: s.readiness == Ready and requested,
  idle: not(requested) and not(busy) and (s.readiness == Sleeping or
    (s.readiness == Ready and s.surface == Home and s.railPopover == NoPopover))
}
pure def lawActiveUsePreventsForcedSleep(s: Shell, requested: bool, busy: bool): bool =
  ((requested or busy) implies not(powerDemand(s, requested, busy).idle)) and
  (powerDemand(s, requested, busy).agent implies s.readiness == Ready and requested)
```

### A failed agent starts again when Grace is next opened or shown

The agent restarts itself twice after a crash and then stays failed, and a
start that fails leaves it failed at once. Opening Grace, returning to her or
turning the display on starts a failed agent again. An agent that is starting
or running is left alone, and saving power still decides whether one may run.

```quint
type AgentRun = AgentStopped | AgentStarting | AgentRunning | AgentFailed
pure def startsOnReturn(agent: AgentRun, allowed: bool): bool =
  allowed and (agent == AgentStopped or agent == AgentFailed)
pure def lawAFailedAgentIsStartedAgain(agent: AgentRun, allowed: bool): bool =
  (startsOnReturn(agent, allowed) implies allowed) and
  ((allowed and agent == AgentFailed) implies startsOnReturn(agent, allowed)) and
  ((agent == AgentStarting or agent == AgentRunning) implies not(startsOnReturn(agent, allowed)))
```

### Network and service failures remain distinct from a failed device shell

Wi-Fi may be off, scanning, find no networks, connecting, connected, captive,
reject a password or fail. The system owns network selection, saved-network
forgetting and secure password entry. Reasoning can be unavailable while
the network and device work. Reasoning availability reports an actually supported host route; it does not
claim a local model exists. It may be available while offline, for example
through supported on-device help. Typed assistance is only a fallback when
reasoning works; manual navigation remains available.

```quint
pure def setConnectivity(s: Shell, connectivity: Connectivity): Shell = {
  ...s, connectivity: connectivity, contextVersion: s.contextVersion + 1,
  settingsPage: if (connectivity != WifiOnly and s.settingsPage == NetworkHelpSettings) NetworkSettings else s.settingsPage
}
pure def setReasoningAvailability(s: Shell, available: bool): Shell = {
  ...s, reasoningAvailable: available, contextVersion: s.contextVersion + 1
}
pure def mayRequestReasoning(s: Shell): bool =
  s.readiness == Ready and s.reasoningAvailable
pure def sometimesShellWorksWithoutReasoning(s: Shell): bool =
  s.readiness == Ready and not(s.reasoningAvailable) and s.surface == Browser
```

### Permission availability is separate from active recording or observation

Granting access is not a command to use it. Revocation invalidates dependent
work immediately. The shell never stores passwords, codes or microphone
audio. Native permission prompts preserve the operating system's choices.

```quint
pure def setMicrophonePermission(s: Shell, allowed: bool): Shell = {
  ...s, microphoneAllowed: allowed, contextVersion: s.contextVersion + 1
}
pure def setObservationPermission(s: Shell, allowed: bool): Shell = {
  ...s, observationAllowed: allowed, contextVersion: s.contextVersion + 1
}
pure def mayObserveBrowser(s: Shell): bool =
  s.readiness == Ready and s.surface == Browser and s.railPopover == NoPopover and s.observationAllowed
pure def stepContextNeverMovesBack(before: Shell, after: Shell): bool =
  after.contextVersion > before.contextVersion
pure def lawBackgroundBrowserIsNotObservable(s: Shell): bool =
  s.surface != Browser implies not(mayObserveBrowser(s))
pure def lawSleepingDeviceIsNotObservable(s: Shell): bool =
  s.readiness != Ready implies not(mayObserveBrowser(s))
```

### A shell is valid when it meets every rule above

A machine that holds a shell beside its own state requires this one check
rather than repeating the shell's rules.

```quint
pure def validShell(s: Shell): bool =
  alwaysContextVersionIsNonnegative(s) and alwaysReturnDestinationIsAnApplication(s) and alwaysNetworkHelpIsForWifiWithoutInternet(s) and alwaysVideoCallingSurfaceRequiresFlag(s)
```

## Story: Keep the tablet to Grace

> As an older adult, if a caller talks me into opening an app store, Android's
> settings, a screen recorder or a screen-sharing app, the tablet does not
> let me get there, so I cannot be walked into handing it over. I can still
> restart it, wake it straight into Grace and always get back to her.

On a tablet Grace manages as Android's device owner, she pins her own task
(Android's lock task mode) whenever she comes to the front, and keeps the
status bar off, so the notification shade and Quick Settings, with Screen
record and Cast, never open. A tablet she does not manage, such as a
developer's phone, is left as Android set it up: Grace has no right to lock it.

### A pinned tablet starts only Grace and the web browser

While Grace is pinned, Android starts no app in a window of its own except
Grace and the web browsers installed on the tablet. The browser stays open to
Grace because Grace account sign-in, Google sign-in and consent on the web,
billing and approval of a password backup open there, and Back or Home returns
to Grace from it. The app store, Android's settings and every other app do not
start, so nothing new can be installed or set up from them; an app store keeps
updating the apps already installed in the background. The camera and
document picker can open inside Grace's task and return to her. Google consent
and sharing rely on Android opening the requested activity inside that task.
Android's autofill picker belongs to Settings. Passwords offers Set up autofill
in Android only when Android reports lock task mode is off. This also covers a
person manually pinning the screen. The option returns when support unpins the
managed tablet. A website's link to another app, or a reminder's link to the
calendar app, does not open it, and a website's Open email app or Open
messages app [says the app could not open](./browserControls.md), while Open
Grace Email still shows the connected inbox. The Spotify tile opens the
website and [does not ask about Spotify's own app](./shortcuts.md).

```quint
type AndroidApp = GraceApp | WebBrowser | AppStore | AndroidSettings | OtherApps
type SystemControl = PowerMenu | LockScreen | HomeButton | Notifications | QuickSettings | RecentAppsGesture
type TabletRestriction = NoSafeMode | NoUnknownApps | NoLocationChange | NoUsbDebugging
type Tablet = { managed: bool, heldForSupport: bool }
pure def pinned(tablet: Tablet): bool = tablet.managed and not(tablet.heldForSupport)
pure def leavesGrace(androidApp: AndroidApp): bool = androidApp == AppStore or androidApp == AndroidSettings or androidApp == OtherApps
pure def startsOnItsOwn(tablet: Tablet, androidApp: AndroidApp): bool = not(pinned(tablet)) or not(leavesGrace(androidApp))
pure def offersAutofillSetup(lockTaskActive: bool): bool = not(lockTaskActive)
pure def lawAPinnedTabletStartsOnlyGraceAndTheBrowser(tablet: Tablet, androidApp: AndroidApp): bool =
  (offersAutofillSetup(pinned(tablet)) iff startsOnItsOwn(tablet, AndroidSettings)) and
  (pinned(tablet) implies (startsOnItsOwn(tablet, androidApp) iff (androidApp == GraceApp or androidApp == WebBrowser)))
pure val tabletValues: Set[Tablet] = Set({ managed: true, heldForSupport: false }, { managed: true, heldForSupport: true },
  { managed: false, heldForSupport: false }, { managed: false, heldForSupport: true })
pure val androidAppValues: Set[AndroidApp] = Set(GraceApp, WebBrowser, AppStore, AndroidSettings, OtherApps)
```

### On a managed tablet only Grace Passwords offers to save a password

After any sign-in in Chrome or its sheet over Grace, the offer to save the
password comes from Grace Passwords through Android's own autofill save
confirmation, and the password reaches the vault only through that
confirmation and Grace's native save screen, never through Grace's web
code, its agent or its logs. Chrome's own password manager never offers: on
a tablet Grace manages, Grace sets Chrome's managed policy that turns its
password manager off. Android gives a device owner no way to choose the
autofill service, so Grace OS makes Grace Passwords the tablet's autofill
service; on a tablet without Grace OS it is chosen in Android's settings.
Chrome passes sign-in forms to Android's autofill only once "Autofill using
another service" is chosen in Chrome's settings, under Autofill services.
A tablet Grace does not manage keeps Chrome's own choice.

```quint
type PasswordSaver = GracePasswordsSave | ChromePasswordManager
pure def offersToSavePasswords(tablet: Tablet, saver: PasswordSaver): bool =
  saver == GracePasswordsSave or not(tablet.managed)
pure def lawAManagedTabletLetsOnlyGracePasswordsOfferToSave(tablet: Tablet, saver: PasswordSaver): bool =
  (tablet.managed and offersToSavePasswords(tablet, saver)) implies saver == GracePasswordsSave
```

### A pinned tablet keeps the power menu and Home, and nothing that shares the screen

While Grace is pinned, the power button's menu still restarts or turns off
the tablet, and Home returns to Grace from the browser. Grace's tablets have
no PIN, so a managed tablet has no Android lock screen: waking it shows
Grace, whose sleep screen is the tablet's only lock screen. A tablet that
was given a PIN before Grace managed it keeps Android's lock screen, since
Android will not turn off a lock screen that guards a PIN. The notification
shade, Quick Settings and notifications are unavailable, so a swipe cannot
reach Screen record or Cast. Touch navigation does not open recent apps. A
diagnostic app-switch key sent over USB can show Lenovo's recent-apps view
while the tablet remains pinned. Notifications being unavailable, a due
reminder, an incoming call and "Your car is here" instead bring Grace to the
front, over the browser too, and wake the sleeping screen into their sheet
([Notices](./notices.md)). While Android has turned the display off, only
what is due by the tablet's own clock lights it: a reminder or an
appointment. An incoming call and "Your car is here" arrive through Grace's
page, which may be paused then, and can wait until the display is on.

```quint
pure def sharesTheScreen(systemControl: SystemControl): bool =
  systemControl == Notifications or systemControl == QuickSettings or systemControl == RecentAppsGesture
pure def keeps(tablet: Tablet, systemControl: SystemControl): bool =
  not(pinned(tablet)) or not(sharesTheScreen(systemControl) or systemControl == LockScreen)
pure def lawAPinnedTabletKeepsOnlyThePowerMenuAndHome(tablet: Tablet, systemControl: SystemControl): bool =
  pinned(tablet) implies (keeps(tablet, systemControl) iff (systemControl == PowerMenu or systemControl == HomeButton))
pure val systemControlValues: Set[SystemControl] = Set(PowerMenu, LockScreen, HomeButton, Notifications, QuickSettings, RecentAppsGesture)
```

### A managed tablet refuses safe mode and apps from outside an app store

A managed tablet cannot restart into safe mode, which would start Android
without Grace, and refuses to install an app downloaded from a website or
sent in a message. Location stays on for Wi-Fi, as [network
joining](./network.md) says. USB debugging is not restricted: it can only be
turned on from Android's settings, which do not start while Grace is pinned,
and it is how a developer or support person with the tablet in hand installs
a new build. Whoever prepares the tablet turns it off from the computer as the
last step. From then on support cannot unpin Grace or install over USB, and
only a factory reset, which erases the tablet, brings that back. Every build of Grace, debug or release, restricts and pins the
tablet the same way. A tablet Grace does not manage is restricted in
nothing and never pinned.

```quint
pure def restricts(tablet: Tablet, restriction: TabletRestriction): bool = tablet.managed and restriction != NoUsbDebugging
pure def lawAManagedTabletRefusesSafeModeAndUnknownApps(tablet: Tablet, restriction: TabletRestriction): bool =
  (restricts(tablet, restriction) iff (tablet.managed and (restriction == NoSafeMode or restriction == NoUnknownApps or restriction == NoLocationChange))) and
  (not(tablet.managed) implies not(pinned(tablet)))
pure val restrictionValues: Set[TabletRestriction] = Set(NoSafeMode, NoUnknownApps, NoLocationChange, NoUsbDebugging)
```

### A managed tablet opens Grace when it starts, and Home returns to her

Grace is a managed tablet's only Home app, set by Grace as the device owner
and not by anyone choosing it. Restarting the tablet opens her, pinned, with
no question about which Home app to use, and an app installed later cannot
take her place. It stays so while support holds the tablet unpinned: Home
still opens Grace, and the apps that open again then are reached from the
computer or from Android's settings. On a tablet she does not manage, the
person's own choice of Home app is left alone.

```quint
type HomeApp = GraceIsHome | PersonChoosesHome
pure def homeApp(tablet: Tablet): HomeApp = if (tablet.managed) GraceIsHome else PersonChoosesHome
pure def lawAManagedTabletStartsInGrace(tablet: Tablet): bool =
  (homeApp(tablet) == GraceIsHome iff tablet.managed) and
  (pinned(tablet) implies homeApp(tablet) == GraceIsHome)
```

### Preparing a tablet shows every change first, and stops when the tablet is someone's

A tablet becomes managed in one of two ways, and neither erases anything.
Android's own set-up of a new or reset tablet can ask Grace how she will
manage it. She answers that she manages the whole tablet, or declines when
that is not among the answers Android allows, and sets her policy before
set-up ends. Home should then open Grace. This way has not been tried on a
tablet or an emulator yet, by QR code or otherwise.

A person can also prepare a tablet over USB from a computer. The command first
reads the tablet and lists what will change, including that only a factory
reset takes the management away again. It changes nothing until the person
answers yes for that tablet. It stops, having changed nothing, when Grace is
not installed, another app already manages the tablet, someone is signed in to
an account on it or it has more than one user, because then it is somebody's
tablet. It never resets a tablet and never removes an account or an owner.
Afterwards it reads the tablet again and fails unless Grace is the owner, is
Home and is pinned. It leaves USB debugging on and says so, with the command
that turns it off and what that ends.

```quint
type SetUpAnswer = ManageTheWholeTablet | DeclineToManage
pure def setUpAnswer(wholeTabletAllowed: bool): SetUpAnswer =
  if (wholeTabletAllowed) ManageTheWholeTablet else DeclineToManage
type TabletFound = { graceInstalled: bool, ownedByGrace: bool, ownedByAnother: bool, accounts: int, users: int }
type PrepareStep =
  AlreadyPrepared | GraceMissing | AnotherOwner | SignedInAccounts | SeveralUsers | ShowTheChanges | TakeOwnership
pure def prepareStep(found: TabletFound, agreed: bool): PrepareStep =
  if (found.ownedByAnother) AnotherOwner
  else if (not(found.graceInstalled)) GraceMissing
  else if (found.ownedByGrace) AlreadyPrepared
  else if (found.accounts != 0) SignedInAccounts
  else if (found.users != 1) SeveralUsers
  else if (agreed) TakeOwnership
  else ShowTheChanges
pure def lawOnlyAnAgreedEmptyTabletChangesOwner(found: TabletFound, agreed: bool): bool =
  prepareStep(found, agreed) == TakeOwnership iff
    (agreed and found.graceInstalled and not(found.ownedByGrace) and not(found.ownedByAnother) and found.accounts == 0 and found.users == 1)
pure def lawSetUpAnswersOnlyWhatAndroidAllows(wholeTabletAllowed: bool): bool =
  setUpAnswer(wholeTabletAllowed) == ManageTheWholeTablet iff wholeTabletAllowed
pure val foundValues: Set[TabletFound] = {
  val signedIn = Set(0, 1, 2).map(accounts => { graceInstalled: false, ownedByGrace: false, ownedByAnother: false, accounts: accounts, users: 1 })
  val shared = signedIn.union(signedIn.map(found => { ...found, users: 2 }))
  val installed = shared.union(shared.map(found => { ...found, graceInstalled: true }))
  val graces = installed.union(installed.map(found => { ...found, ownedByGrace: true }))
  graces.union(graces.map(found => { ...found, ownedByAnother: true }))
}
```

### Support with the tablet in hand can unpin Grace until she next starts

Over USB debugging, a developer or support person can ask Grace to let go:
`adb shell am broadcast -a technology.graceful.grace.action.SUPPORT_UNPIN -n
technology.graceful.grace/.GraceSupportUnpin`. Only a sender Android lets
read its diagnostics, which no app the person could install is, may ask.
Grace then unpins and turns the status bar back on for the lifetime of her
process. Restarting the tablet starts Grace pinned again. Android can ignore
a request to force-stop a device owner. The restrictions stay in effect.
Nothing in Grace's own screens unpins her.

```quint
pure def lawOnlySupportUnpinsAManagedTablet(tablet: Tablet): bool =
  tablet.managed implies (pinned(tablet) iff not(tablet.heldForSupport))
```

### Private view native bridge calls use only GracePrivateView

```quint
pure val gracePrivateViewProtectCall: NativeCall = { plugin: "GracePrivateView", method: "protect", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(None), machine: reflected }
pure val gracePrivateViewVerificationCall: NativeCall = { plugin: "GracePrivateView", method: "openVerificationApp", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(None), machine: reflected }
pure val gracePrivateViewExpectWebsiteCall: NativeCall = { plugin: "GracePrivateView", method: "expectWebsite", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val gracePrivateViewWebsiteFieldCall: NativeCall = { plugin: "GracePrivateView", method: "websiteField", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
```
