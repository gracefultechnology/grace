# Grace device and Home

Home uses the progressive-blur carousel from `prototype/index.html`.
Its cards form one carousel whose pages overlap: each shows two neighbouring
sections and the next steps on by one. Calendar stands with Email and
Internet on the main page, Email and Internet with Files on the next, and
Files with Passwords on the last. The person can move through these pages
with arrows or horizontal swipes, and with page dots when Home fills the
screen. The rail keeps Ask
Grace available and provides separate Home and Close browser controls. Apps
use icon headers; Settings' header names the open page with its icon, never
"Settings", and the Account page is named Set up Grace while nobody is
signed in to Grace, which [set-up](./setup.md) decides. Settings contains Text size, Brightness, Grace's voice, Wi-Fi,
Account, Email & calendar and About this tablet; Volume and Wi-Fi also open rail
popovers over the current app.

This module owns device readiness and the selected surface. The assistant
owns its conversation, task and microphone. `contextVersion` changes when
the visible device context changes so a controller cannot reuse an action
prepared for a previous surface. Opening a surface never starts assistance.
The new Settings presentation is Grace UI over actual operating-system
capabilities. Permission, network authentication and certificate decisions
retain their real OS semantics. [Network joining](./network.md) owns the
private join workflow; this shell alone owns observed connectivity.
[Email accounts](./accounts.md) owns what the Email & calendar page lists and
its sign-in flows; this shell owns only that the page is the one shown.
References: PRD MVP01–06, ANDROID01–10, ENG02–03; prototype 1847–1882, 2038–2053,
2247–2268 and 2278–2365.

## Story: Reach everyday tasks from Home

> As a person using Grace, I can open Calendar, Email or Internet from the
> main Home cards. I can use the next arrow or swipe left to reach Files,
> then Passwords, and use the previous arrow or swipe right to go back.
> Returning Home preserves my conversation and provider data.
> With Grace open at the bottom, I can use every page of Home. The cards fill
> the pane above Grace, aligned to her window, with the same gap above chat as
> between chat and the rail. The greeting and bottom page dots yield that space
> to the cards. In Settings, I can scroll the list to About this tablet and
> scroll the selected page to its last control while Grace stays open.

### Startup distinguishes a usable shell from a recoverable startup failure

```quint
type Readiness = Starting | Ready | StartupFailed | Sleeping
type Surface = Home | Calendar | Email | Browser | Files | Passwords | DeviceSettings
type Connectivity = Offline | Scanning | NoNetworks | Connecting | Online | CaptivePortal | WrongPassword | ConnectionFailed | WifiOnly
type HomePage = MainCards | FilesCard | PasswordsCard
type RailPopover = NoPopover | WifiPopover | VolumePopover
type SettingsPage = TextSizeSettings | BrightnessSettings | VoiceSettings | NetworkSettings | NetworkHelpSettings | EmailCalendarSettings | AccountSettings | AboutSettings
type Shell = {
  readiness: Readiness,
  surface: Surface,
  returnSurface: Surface,
  connectivity: Connectivity,
  reasoningAvailable: bool,
  microphoneAllowed: bool,
  observationAllowed: bool,
  homePage: HomePage, railPopover: RailPopover, settingsPage: SettingsPage,
  contextVersion: int
}

pure val initial: Shell = {
  readiness: Starting, surface: Home, returnSurface: Home,
  connectivity: Offline, reasoningAvailable: false,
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

### Home cards open their named surface without activating a microphone or controller

Calendar displays real upcoming occurrences, Email displays real unread
messages, and Internet previews the retained browser state. Sample names,
dates, messages and balances from the prototype are not product defaults.
A card opens from every Home page that shows it, one that only peeks in at
the edge too. Files stands whole on the second and third pages and Passwords
on the third, beside Files. Paging keeps the person on Home. Opening a card changes the navigation context and
preserves permissions.

```quint
pure def isTaskSurface(destination: Surface): bool =
  destination == Home or destination == Calendar or destination == Email or destination == Browser or destination == Files or destination == Passwords
pure def canOpenSurface(s: Shell, destination: Surface): bool =
  s.readiness == Ready and isTaskSurface(destination)
pure def openSurface(s: Shell, destination: Surface): Shell = {
  ...s, surface: destination, returnSurface: destination,
  homePage: if (destination == Home) MainCards else s.homePage, railPopover: NoPopover,
  contextVersion: s.contextVersion + 1
}
pure def sometimesCalendarIsReachable(s: Shell): bool = s.surface == Calendar
pure def sometimesEmailIsReachable(s: Shell): bool = s.surface == Email
pure def sometimesBrowserIsReachable(s: Shell): bool = s.surface == Browser
pure def sometimesFilesIsReachable(s: Shell): bool = s.surface == Files
pure def sometimesPasswordsIsReachable(s: Shell): bool = s.surface == Passwords
pure def canChooseHomePage(s: Shell, page: HomePage): bool = s.readiness == Ready and s.surface == Home
pure def chooseHomePage(s: Shell, page: HomePage): Shell = {
  ...s, homePage: page, contextVersion: s.contextVersion + 1
}
pure def sometimesFilesCardIsReachable(s: Shell): bool = s.surface == Home and s.homePage == FilesCard
pure def sometimesPasswordsCardIsReachable(s: Shell): bool = s.surface == Home and s.homePage == PasswordsCard
```

### Settings and rail popovers preserve the surface underneath

Leaving a task surface invalidates its browser context. Returning does not
itself authorize a new action. Home hides an existing browser; the browser's
separate Close command clears its tabs. No connectivity check gates opening Settings, Home, Calendar or Files.
Offline Email may show retained mail with an unavailable-refresh notice;
the prototype's disabled launch is not permission to discard retained content.
Wi-Fi and Volume popovers close on a second tap, outside tap or Close.
Whenever there is no email or an account needs her to sign in again
([Notices](./notices.md) `settingsNeedsYou`), a red dot sits on the rail's
Settings button and on Settings' Email & calendar row: the need's home,
which stays after its notice leaves, until she adds an email or signs in.

```quint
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
```

### Wi-Fi with no internet offers Get help, every other lost connection offers Connect

`WifiOnly` is a tablet that is on a Wi‑Fi network through which no internet
comes, as when the internet company has an outage. Connecting again would not
help, so wherever the tablet offers its one step, the notice on the screen, the rail's
note, Email, the browser's offline page, Grace's grey message and the Wi‑Fi
page, the step is Get help instead of Connect. Get help opens a page under
Settings › Wi‑Fi with what to try and Check again; Back returns to Wi‑Fi. The
page goes when the tablet is no longer on Wi‑Fi without internet. The rail's
mark is then full with a red exclamation point, never struck through.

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
pure def lawRailNoteClosesOffline(s: Shell): bool =
  (s.readiness == Ready and s.railPopover != NoPopover and s.connectivity != Online) implies
    (canDismissPopover(s) and dismissPopover(s).railPopover == NoPopover)
```

## Story: Know why a Home card is empty

> As a person using Grace, I want each Home card to say what is in it or why
> it is empty, never to go blank, and to be told a cause that empties several
> cards once, in the notice, with its one fix. I want Grace to show me what
> she can do where a card has nothing yet.

Each card keeps its shape when empty: faded rows where rows would be, dashed
frames where photos go. A status says what is true in a few words. Grace’s
offer, beside her sparkle, says what she can do; Files’ hint is not an
offer, so it has no sparkle and says only how photos arrive. Email’s and Calendar’s statuses
are [Email across accounts](./mailboxes.md)’s and
[Calendars across accounts](./calendars.md)’s; one banner at a time, first
no Wi-Fi, then a signed-out email, then no email added, is
[Notices](./notices.md)’; while set-up is on the screen there is no no‑Wi‑Fi
banner and no Back online, since set-up is the way online. The shell composes every sentence; the rules choose
what each card says.

### Files says No photos yet, and how photos arrive while it holds nothing

With no photos the Files card keeps dashed frames where photos go and says
"No photos yet". With no photos and no document it also says, as plain
text inside the large empty frame under its picture mark, "Photos you save
from email will appear here." A card with photos shows them and no hint.

```quint
type HomeFilesStatus = NoPhotosYet | ShowsPhotos
pure def homeFilesStatus(photos: int): HomeFilesStatus = if (photos > 0) ShowsPhotos else NoPhotosYet
pure def homeFilesHint(photos: int, documents: int): bool = photos == 0 and documents == 0
pure def lawFilesHintOnlyWhenEmpty(photos: int, documents: int): bool =
  (homeFilesHint(photos, documents) implies homeFilesStatus(photos) == NoPhotosYet) and
  (homeFilesStatus(photos) == NoPhotosYet iff photos <= 0)
```

### Passwords offers Grace’s help while none are saved, then says only that some are kept on this tablet

While no password is saved, the Passwords card says "None saved yet" and
shows Grace’s offer, "Grace offers to save them as you sign in", with Add
one, even while a banner is up; the offer has no ✕. Once any is saved it says
"Kept only on this tablet", with a + that adds one. Like every Home card, the
whole card opens Passwords, with no Open of its own. Only whether any is
saved crosses from the vault to the app, never a count, a site or an account.
While the app does not know, because the vault is locked or did not answer,
the card shows neither the offer nor a status.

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
name; the banner says why. Like every Home card, the whole card is the
button, with no Open of its own, and offline it is not greyed: it opens the
browser, which shows its offline page with Connect
([the browser](./browser.md)). Online, it says which website was open, or
"Open a website".

```quint
pure def internetStatusShown(connectivity: Connectivity): bool = connectivity == Online
pure def lawOfflineInternetIsQuiet(connectivity: Connectivity): bool =
  internetStatusShown(connectivity) iff connectivity == Online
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
  alwaysContextVersionIsNonnegative(s) and alwaysReturnDestinationIsAnApplication(s) and alwaysNetworkHelpIsForWifiWithoutInternet(s)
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

### A pinned tablet starts only Grace, the web browser and Google's sign-in

While Grace is pinned, Android starts no app in a window of its own except
Grace, the web browsers installed on the tablet, and Google Play services,
whose sign-in and consent screens Email and calendar opens over set-up and
which can open further sign-in screens of its own. The browser stays open to
Grace because Grace account sign-in, Google consent on the web, billing and
approval of a password backup open there, and Back or Home returns to Grace
from it. The app store, Android's settings and every other app do not start,
so nothing new can be installed or set up from them; an app store keeps
updating the apps already installed in the background. The camera and
document picker can open inside Grace's task and return to her. Google consent
and sharing rely on Android opening the requested activity inside that task.
Android's autofill picker belongs to Settings. Passwords offers Set up autofill
in Android only when Android reports lock task mode is off. This also covers a
person manually pinning the screen. The option returns when support unpins the
managed tablet. A website's link to another app, or a reminder's link to the
calendar app, does not open it, and
a private sign-in's Open email app or Open messages app [says the app could
not
open](./browserControls.md#only-the-person-can-open-a-verification-app-from-the-current-private-tab),
while Open Grace Email still shows the connected inbox.

```quint
type AndroidApp = GraceApp | WebBrowser | GoogleSignIn | AppStore | AndroidSettings | OtherApps
type SystemControl = PowerMenu | LockScreen | HomeButton | Notifications | QuickSettings | RecentAppsGesture
type TabletRestriction = NoSafeMode | NoUnknownApps | NoLocationChange | NoUsbDebugging
type Tablet = { managed: bool, heldForSupport: bool }
pure def pinned(tablet: Tablet): bool = tablet.managed and not(tablet.heldForSupport)
pure def leavesGrace(androidApp: AndroidApp): bool = androidApp == AppStore or androidApp == AndroidSettings or androidApp == OtherApps
pure def startsOnItsOwn(tablet: Tablet, androidApp: AndroidApp): bool = not(pinned(tablet)) or not(leavesGrace(androidApp))
pure def offersAutofillSetup(lockTaskActive: bool): bool = not(lockTaskActive)
pure def lawAPinnedTabletStartsOnlyGraceTheBrowserAndGoogleSignIn(tablet: Tablet, androidApp: AndroidApp): bool =
  (offersAutofillSetup(pinned(tablet)) iff startsOnItsOwn(tablet, AndroidSettings)) and
  (pinned(tablet) implies (startsOnItsOwn(tablet, androidApp) iff (androidApp == GraceApp or androidApp == WebBrowser or androidApp == GoogleSignIn)))
pure val tabletValues: Set[Tablet] = Set({ managed: true, heldForSupport: false }, { managed: true, heldForSupport: true },
  { managed: false, heldForSupport: false }, { managed: false, heldForSupport: true })
pure val androidAppValues: Set[AndroidApp] = Set(GraceApp, WebBrowser, GoogleSignIn, AppStore, AndroidSettings, OtherApps)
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
while the tablet remains pinned. A reminder that arrives while the browser
is in front is not shown over it.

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
a new build. Every build of Grace, debug or release, restricts and pins the
tablet the same way. A tablet Grace does not manage is restricted in
nothing and never pinned.

```quint
pure def restricts(tablet: Tablet, restriction: TabletRestriction): bool = tablet.managed and restriction != NoUsbDebugging
pure def lawAManagedTabletRefusesSafeModeAndUnknownApps(tablet: Tablet, restriction: TabletRestriction): bool =
  (restricts(tablet, restriction) iff (tablet.managed and (restriction == NoSafeMode or restriction == NoUnknownApps or restriction == NoLocationChange))) and
  (not(tablet.managed) implies not(pinned(tablet)))
pure val restrictionValues: Set[TabletRestriction] = Set(NoSafeMode, NoUnknownApps, NoLocationChange, NoUsbDebugging)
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
import nativeBridge.* from "../kinds/nativeBridge"
pure val gracePrivateViewProtectCall: NativeCall = { plugin: "GracePrivateView", method: "protect", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(None), machine: reflected }
pure val gracePrivateViewVerificationCall: NativeCall = { plugin: "GracePrivateView", method: "openVerificationApp", does: "", as: "", platforms: Set(Android, Desktop), permissions: Set(None), machine: reflected }
```
