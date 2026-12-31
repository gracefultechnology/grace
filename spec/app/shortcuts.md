# Home quarter-tile web app shortcuts and reflow

Home offers quarter-tile web app shortcuts that open directly inside Grace's browser with her on-screen assistive guide. Instacart and TaskRabbit remain available without separate Delivery and Services buttons. Four quarter tiles fit in one main-card column slot as a 2×2 grid; two tiles stack vertically as a 1×2 half-slot. The person can open any shortcut, add new websites from the browser, remove unwanted shortcuts safely from Settings, or restore any removed default shortcuts, and Home reflows deterministically without empty slots or empty pages.

## Story: Open everyday web apps from quarter tiles on Home

> As Margaret, I want quarter tiles on Home for YouTube (Videos), Spotify (Music), Instacart (Delivery), Uber (Rides), TaskRabbit (Home Services), Facebook (Social), Instagram (Social) and Wikipedia (Encyclopedia), each showing a real website preview with the site's favicon in the bottom-right corner, so that tapping any tile opens that service straight in Grace's browser where Grace can highlight, scroll, help fill forms and guide me while I tap every sign-in, payment, booking, order, ride or post button myself.

### Eight default shortcuts start ready with preview and favicon metadata, bounded and deduplicated by id and domain

Add to Home and Home shortcuts share one persisted list. Use the registrable domain
(including private suffixes), or the exact hostname when there is none. Paths,
ports, letter case and subdomains of the same site cannot add a second tile.
This grouping never authorizes a credential fill. A secure URL with embedded
credentials is refused. Validate the destination again on reload. Editing
changes the name and label in place without changing the destination or order.
Removal requires confirmation. Cancel leaves the list unchanged.

Every shortcut carries a nonempty identifier, display title, subtitle, destination URL, canonical domain, and optional screenshot preview (`previewDataUrl`) and bottom-right favicon (`faviconDataUrl`) data URLs (empty strings on the eight defaults resolve to their bundled twin screenshot previews and brand favicons; custom shortcuts added from the browser only store bounded, inline raster images or fall back to the site name without contacting a website). Up to `maxShortcuts` (16) shortcuts may sit on Home. No two shortcuts share an identifier or canonical domain. Opening a shortcut requires that it exist in the list and records its URL as the destination to open in the [browser](./browser.md). Adding a custom shortcut from the browser requires a secure `https://` or local loopback test destination (`urlAllowed == true`, verified by the browser URL parser at the boundary), distinct id and domain, and available capacity.

```quint
type ShortcutActor = ShortcutPerson | ShortcutHost
type ShortcutKind = DefaultShortcut | CustomShortcut
type Shortcut = {
  id: str, title: str, subtitle: str, url: str, domain: str, kind: ShortcutKind,
  previewDataUrl: str, faviconDataUrl: str
}
type Shortcuts = { items: List[Shortcut], hasPasswords: bool, homePage: int, lastOpenedUrl: str }

pure val maxShortcuts: int = 16
pure val quarterClusterSize: int = 4
pure val emptyShortcut: Shortcut = {
  id: "", title: "", subtitle: "", url: "", domain: "", kind: CustomShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}

pure val youtubeShortcut: Shortcut = {
  id: "youtube", title: "YouTube", subtitle: "Videos",
  url: "https://www.youtube.com/", domain: "youtube.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val spotifyShortcut: Shortcut = {
  id: "spotify", title: "Spotify", subtitle: "Music",
  url: "https://open.spotify.com/", domain: "spotify.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val instacartShortcut: Shortcut = {
  id: "instacart", title: "Instacart", subtitle: "Delivery",
  url: "https://www.instacart.com/", domain: "instacart.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val uberShortcut: Shortcut = {
  id: "uber", title: "Uber", subtitle: "Rides",
  url: "https://m.uber.com/", domain: "uber.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val taskrabbitShortcut: Shortcut = {
  id: "taskrabbit", title: "TaskRabbit", subtitle: "Home Services",
  url: "https://www.taskrabbit.com/", domain: "taskrabbit.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val facebookShortcut: Shortcut = {
  id: "facebook", title: "Facebook", subtitle: "Social",
  url: "https://www.facebook.com/", domain: "facebook.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val instagramShortcut: Shortcut = {
  id: "instagram", title: "Instagram", subtitle: "Social",
  url: "https://www.instagram.com/", domain: "instagram.com", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val wikipediaShortcut: Shortcut = {
  id: "wikipedia", title: "Wikipedia", subtitle: "Encyclopedia",
  url: "https://en.wikipedia.org/", domain: "wikipedia.org", kind: DefaultShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}

pure val defaultShortcuts: List[Shortcut] = List(
  youtubeShortcut,
  spotifyShortcut,
  instacartShortcut,
  uberShortcut,
  taskrabbitShortcut,
  facebookShortcut,
  instagramShortcut,
  wikipediaShortcut
)

pure val initial: Shortcuts = { items: defaultShortcuts, hasPasswords: true, homePage: 0, lastOpenedUrl: "" }

pure def validShortcut(entry: Shortcut): bool =
  entry.id != "" and entry.title != "" and entry.url != "" and entry.domain != ""

pure def hasShortcutId(items: List[Shortcut], id: str): bool =
  items.some(s => s.id == id)

pure def hasShortcutDomain(items: List[Shortcut], domain: str): bool =
  items.some(s => s.domain == domain)

pure def findShortcut(items: List[Shortcut], id: str): Shortcut =
  items.select(s => s.id == id).nthOr(0, emptyShortcut)

pure def dedupeShortcuts(items: List[Shortcut]): List[Shortcut] =
  items.foldl(List(), (acc, entry) =>
    if (acc.length() < maxShortcuts and validShortcut(entry) and
        not(acc.some(s => s.id == entry.id or s.domain == entry.domain)))
      acc.append(entry)
    else acc
  )

pure def missingDefaults(items: List[Shortcut]): List[Shortcut] =
  defaultShortcuts.select(d => not(items.some(s => s.id == d.id or s.domain == d.domain)))

pure def canOpenShortcut(st: Shortcuts, id: str, by: ShortcutActor): bool =
  by == ShortcutPerson and id != "" and hasShortcutId(st.items, id)

pure def openShortcut(st: Shortcuts, id: str, by: ShortcutActor): Shortcuts =
  { ...st, lastOpenedUrl: findShortcut(st.items, id).url }

pure def canSetHomePage(st: Shortcuts, page: int, by: ShortcutActor): bool =
  by == ShortcutPerson and page >= 0 and page < homePageCount(st.items, st.hasPasswords)

pure def setHomePage(st: Shortcuts, page: int, by: ShortcutActor): Shortcuts =
  { ...st, homePage: page }

pure def canSetHasPasswords(st: Shortcuts, hasPasswords: bool, by: ShortcutActor): bool =
  by == ShortcutHost and st.hasPasswords != hasPasswords

pure def setHasPasswords(st: Shortcuts, hasPasswords: bool, by: ShortcutActor): Shortcuts =
  { ...st, hasPasswords: hasPasswords, homePage: clampHomePage(st.homePage, st.items, hasPasswords) }

pure def canHydrateShortcuts(st: Shortcuts, items: List[Shortcut], by: ShortcutActor): bool =
  by == ShortcutHost and items.length() <= maxShortcuts and items.every(s => validShortcut(s))

pure def hydrateShortcuts(st: Shortcuts, items: List[Shortcut], by: ShortcutActor): Shortcuts = {
  val updated = dedupeShortcuts(items)
  { ...st, items: updated, homePage: clampHomePage(st.homePage, updated, st.hasPasswords) }
}

pure def alwaysShortcutsValidAndBounded(st: Shortcuts): bool =
  st.items.length() <= maxShortcuts and st.items.every(s => validShortcut(s))

pure def alwaysShortcutIdsAndDomainsUnique(st: Shortcuts): bool =
  st.items.every(s =>
    st.items.select(other => other.id == s.id).length() == 1 and
    st.items.select(other => other.domain == s.domain).length() == 1
  )

pure def alwaysHomePageInBounds(st: Shortcuts): bool =
  st.homePage >= 0 and st.homePage < homePageCount(st.items, st.hasPasswords)

pure def stepRemovePreservesRemainingShortcuts(before: Shortcuts, via: str, after: Shortcuts): bool =
  via == "removeShortcut" implies (
    after.items.length() == before.items.length() - 1 and
    after.items.every(s => before.items.includes(s))
  )

pure def stepRestoreKeepsCustomShortcuts(before: Shortcuts, via: str, after: Shortcuts): bool =
  via == "restoreDefaultShortcuts" implies (
    after.items.length() > before.items.length() and
    before.items.every(s => after.items.includes(s))
  )

pure def sometimesCustomShortcutAdded(st: Shortcuts): bool =
  st.items.some(s => s.kind == CustomShortcut)

pure def sometimesShortcutOpened(st: Shortcuts): bool =
  st.lastOpenedUrl != ""

pure def sometimesAllShortcutsRemoved(st: Shortcuts): bool =
  st.items.length() == 0

pure def sometimesDefaultsRestored(st: Shortcuts): bool =
  st.items.length() >= 8 and st.items.some(s => s.kind == CustomShortcut) and
  defaultShortcuts.every(d => st.items.some(s => s.id == d.id or s.domain == d.domain))
```

## Story: Add, edit, remove and reflow Home shortcuts without blank gaps

> As Margaret, when I add a website from the browser, change its name or label, or remove a shortcut I do not use in Settings, I want Home to pack the remaining quarter tiles cleanly into 2×2 groups (or 1×2 stacked vertically for two tiles) and adjust the Home pages without leaving awkward blank slots or stranding me on a vanished page.

### Quarter tiles pack under a Shortcuts header with an Edit button into 2×2 main-card slots (row-major for 3–4, vertical 1×2 for 2) and Home reflows deterministically

The shell shows two adjacent columns at a time, moving one column per arrow.
The order is Calendar, Email over Internet, Video calling only when enabled,
Reminders, Photos, each group of up to four quarter tiles, Documents and
a full-height Passwords card when the vault is shown. Omit disabled cards
before forming the overlapping pairs. With Video calling off, Email and
Internet sit beside Reminders after the first step.

Each non-empty shortcut cluster block renders a top header row (`clusterHeaderTitle == "Shortcuts"` on the left and an `"Edit"` button on the right that opens `Settings → Home shortcuts`), with the up-to-four tiles slightly shorter inside the same overall card column height so the cluster aligns cleanly with full-height main cards. Inside a cluster, 3 or 4 tiles fill **row-major** (`[0, 1]` top row, `[2, 3]` bottom row — so the first group shows YouTube | Spotify over Instacart | Uber and the second shows TaskRabbit | Facebook over Instagram | Wikipedia), while 2 tiles stack **vertically (`1×2`)** (`[0]` top, `[1]` bottom) as an exact half-card column. Restoring defaults when custom shortcuts already occupy most slots performs a partial restore up to `maxShortcuts` (16), always growing the list and never dropping any existing shortcut (custom or default).

The shortcut store retains paired sections for saved positions. These indices
are independent of the visible dots. It reserves Video calling's position and
groups the remaining columns in pairs. With Passwords, 0–4 shortcuts give
4 sections, 5–12 give 5, and 13–16 give 6. Without Passwords, 0 shortcuts
give 3 sections, 1–8 give 4, and 9–16 give 5. Use `page.right` only when
`page.hasRight` is true. A trailing placeholder never appears on Home.
Removing shortcuts or hiding Passwords clamps the stored section to
`min(homePage, homePageCount - 1)`.

```quint
pure def canAddShortcut(
  st: Shortcuts, id: str, title: str, subtitle: str, url: str, domain: str,
  previewDataUrl: str, faviconDataUrl: str, urlAllowed: bool, by: ShortcutActor
): bool =
  by == ShortcutPerson and urlAllowed and st.items.length() < maxShortcuts and
  id != "" and title != "" and url != "" and domain != "" and
  not(hasShortcutId(st.items, id)) and not(hasShortcutDomain(st.items, domain))

pure def addShortcut(
  st: Shortcuts, id: str, title: str, subtitle: str, url: str, domain: str,
  previewDataUrl: str, faviconDataUrl: str, urlAllowed: bool, by: ShortcutActor
): Shortcuts = {
  val updated = st.items.append({
    id: id, title: title, subtitle: subtitle, url: url, domain: domain, kind: CustomShortcut,
    previewDataUrl: previewDataUrl, faviconDataUrl: faviconDataUrl
  })
  { ...st, items: updated, homePage: clampHomePage(st.homePage, updated, st.hasPasswords) }
}

pure def canEditShortcut(st: Shortcuts, id: str, title: str, subtitle: str, by: ShortcutActor): bool =
  by == ShortcutPerson and title != "" and hasShortcutId(st.items, id)

pure def editShortcut(st: Shortcuts, id: str, title: str, subtitle: str, by: ShortcutActor): Shortcuts =
  { ...st, items: st.items.listMap(s => if (s.id == id) { ...s, title: title, subtitle: subtitle } else s) }

pure def stepEditKeepsDestinations(before: Shortcuts, via: str, after: Shortcuts): bool =
  via == "editShortcut" implies (
    after.items.listMap(s => s.id) == before.items.listMap(s => s.id) and
    after.items.listMap(s => s.url) == before.items.listMap(s => s.url) and
    after.items.listMap(s => s.domain) == before.items.listMap(s => s.domain)
  )

pure def canRemoveShortcut(st: Shortcuts, id: str, by: ShortcutActor): bool =
  by == ShortcutPerson and id != "" and hasShortcutId(st.items, id)

pure def removeShortcut(st: Shortcuts, id: str, by: ShortcutActor): Shortcuts = {
  val updated = st.items.select(s => s.id != id)
  { ...st, items: updated, homePage: clampHomePage(st.homePage, updated, st.hasPasswords) }
}

pure def canRestoreDefaultShortcuts(st: Shortcuts, by: ShortcutActor): bool =
  by == ShortcutPerson and missingDefaults(st.items).length() > 0 and st.items.length() < maxShortcuts

pure def restoreDefaultShortcuts(st: Shortcuts, by: ShortcutActor): Shortcuts = {
  val updated = dedupeShortcuts(st.items.concat(missingDefaults(st.items)))
  { ...st, items: updated, homePage: clampHomePage(st.homePage, updated, st.hasPasswords) }
}

type ClusterGeometry = EmptyCluster | SingleQuarter | VerticalPair | ThreeQuarters | FullTwoByTwo
type ClusterFillDirection = RowMajor | VerticalColumn
type ChunkAcc = { full: List[List[Shortcut]], current: List[Shortcut] }
type HomeSlot =
  | CalendarSlot
  | EmailInternetSlot
  | VideoCallingSlot
  | RemindersSlot
  | PhotosSlot
  | ShortcutClusterSlot({ clusterIndex: int, items: List[Shortcut] })
  | DocumentsSlot
  | PasswordsSlot
type ClusterSlotAcc = { slots: List[HomeSlot], nextIndex: int }
type ReflowPage = { index: int, left: HomeSlot, hasRight: bool, right: HomeSlot }
type PagePairAcc = { pages: List[ReflowPage], hasPending: bool, pending: HomeSlot }

pure val maxHomePages: int = 6
pure val clusterHeaderTitle: str = "Shortcuts"
pure val clusterEditLabel: str = "Edit"

pure def clusterShowsHeaderAndEdit(clusterSize: int): bool =
  clusterSize >= 1 and clusterSize <= quarterClusterSize

pure def clusterGeometry(clusterSize: int): ClusterGeometry =
  if (clusterSize <= 0) EmptyCluster
  else if (clusterSize == 1) SingleQuarter
  else if (clusterSize == 2) VerticalPair
  else if (clusterSize == 3) ThreeQuarters
  else FullTwoByTwo

pure def clusterFillDirection(clusterSize: int): ClusterFillDirection =
  if (clusterSize == 2) VerticalColumn else RowMajor

pure def clusterCount(count: int): int =
  if (count <= 0) 0 else (count + quarterClusterSize - 1) / quarterClusterSize

pure def homeColumnCount(count: int, hasPasswords: bool): int =
  (if (hasPasswords) 7 else 6) + clusterCount(count)

pure def homeVisibleColumnCount(count: int, hasPasswords: bool, videoCallingEnabled: bool): int =
  homeColumnCount(count, hasPasswords) - (if (videoCallingEnabled) 0 else 1)

pure def homeVisibleStopCount(count: int, hasPasswords: bool, videoCallingEnabled: bool): int =
  homeVisibleColumnCount(count, hasPasswords, videoCallingEnabled) - 1

pure def lawVisibleHomeStopsMatchCoreTrack(count: int, hasPasswords: bool, videoCallingEnabled: bool): bool =
  (count >= 0 and count <= maxShortcuts) implies (
    homeVisibleStopCount(count, hasPasswords, videoCallingEnabled) ==
      (if (hasPasswords) 6 else 5) + clusterCount(count) - (if (videoCallingEnabled) 0 else 1) and
    homeVisibleStopCount(8, true, false) == 7 and
    homeVisibleStopCount(8, true, true) == 8
  )

pure def homePageCountForCount(count: int, hasPasswords: bool): int =
  (homeColumnCount(count, hasPasswords) + 1) / 2

pure def homePageCount(items: List[Shortcut], hasPasswords: bool): int =
  homePageCountForCount(items.length(), hasPasswords)

pure def clampHomePageForCount(page: int, count: int, hasPasswords: bool): int = {
  val total = homePageCountForCount(count, hasPasswords)
  if (page < 0) 0 else if (page >= total) total - 1 else page
}

pure def clampHomePage(page: int, items: List[Shortcut], hasPasswords: bool): int =
  clampHomePageForCount(page, items.length(), hasPasswords)

pure def chunkShortcuts(items: List[Shortcut]): List[List[Shortcut]] = {
  val folded = items.foldl({ full: List(), current: List() }, (acc, entry) =>
    if (acc.current.length() + 1 == quarterClusterSize)
      { full: acc.full.append(acc.current.append(entry)), current: List() }
    else
      { ...acc, current: acc.current.append(entry) }
  )
  if (folded.current.length() > 0) folded.full.append(folded.current) else folded.full
}

pure def homeSlots(items: List[Shortcut], hasPasswords: bool): List[HomeSlot] = {
  val clusters = chunkShortcuts(items).foldl({ slots: List(), nextIndex: 0 }, (acc, group) => {
    slots: acc.slots.append(ShortcutClusterSlot({ clusterIndex: acc.nextIndex, items: group })),
    nextIndex: acc.nextIndex + 1
  }).slots
  val trailing = if (hasPasswords) List(DocumentsSlot, PasswordsSlot) else List(DocumentsSlot)
  List(CalendarSlot, EmailInternetSlot, VideoCallingSlot, RemindersSlot, PhotosSlot)
    .concat(clusters)
    .concat(trailing)
}

pure def homePagesFor(items: List[Shortcut], hasPasswords: bool): List[ReflowPage] = {
  val slots = homeSlots(items, hasPasswords)
  val paired = slots.foldl({ pages: List(), hasPending: false, pending: PasswordsSlot }, (acc, slot) =>
    if (acc.hasPending)
      { pages: acc.pages.append({ index: acc.pages.length(), left: acc.pending, hasRight: true, right: slot }),
        hasPending: false, pending: PasswordsSlot }
    else
      { ...acc, hasPending: true, pending: slot }
  )
  if (paired.hasPending)
    paired.pages.append({ index: paired.pages.length(), left: paired.pending, hasRight: false, right: PasswordsSlot })
  else paired.pages
}

pure def alwaysClustersAreNonEmptyAndBounded(st: Shortcuts): bool =
  chunkShortcuts(st.items).every(group => group.length() >= 1 and group.length() <= quarterClusterSize)

pure def lawTwoTilesStackVerticallyAndThreeOrFourFlowRowMajor(clusterSize: int): bool =
  clusterGeometry(0) == EmptyCluster and
  clusterGeometry(2) == VerticalPair and
  clusterFillDirection(2) == VerticalColumn and
  clusterGeometry(3) == ThreeQuarters and
  clusterFillDirection(3) == RowMajor and
  clusterGeometry(4) == FullTwoByTwo and
  clusterFillDirection(4) == RowMajor and
  (clusterSize <= 0 implies clusterGeometry(clusterSize) == EmptyCluster)

pure def lawReflowPageCountAndClampAreBounded(count: int, page: int, hasPasswords: bool): bool = {
  val total = homePageCountForCount(count, hasPasswords)
  val clamped = clampHomePageForCount(page, count, hasPasswords)
  (count >= 0 and count <= maxShortcuts) implies (
    total >= 3 and
    total <= maxHomePages and
    clamped >= 0 and
    clamped < total and
    (page < 0 implies clamped == 0) and
    (page >= total implies clamped == total - 1) and
    ((page >= 0 and page < total) implies clamped == page) and
    (hasPasswords implies (
      homePageCountForCount(count, true) >= 4 and
      (count == 0 implies homePageCountForCount(count, true) == 4) and
      (count == 8 implies homePageCountForCount(count, true) == 5) and
      (count == 16 implies homePageCountForCount(count, true) == 6)
    )) and
    (not(hasPasswords) implies (
      homePageCountForCount(count, false) <= 5 and
      (count == 0 implies homePageCountForCount(count, false) == 3) and
      (count == 8 implies homePageCountForCount(count, false) == 4) and
      (count == 16 implies homePageCountForCount(count, false) == 5)
    ))
  )
}

pure def lawNonEmptyClustersShowShortcutsHeaderAndEdit(items: List[Shortcut]): bool =
  clusterHeaderTitle == "Shortcuts" and
  clusterEditLabel == "Edit" and
  chunkShortcuts(items).every(group => clusterShowsHeaderAndEdit(group.length()))

pure def lawChunkingHasNoEmptyClusters(items: List[Shortcut]): bool = {
  val groups = chunkShortcuts(items)
  groups.length() == clusterCount(items.length()) and
  groups.every(g => g.length() >= 1 and g.length() <= quarterClusterSize) and
  (items.length() == 0 implies groups.length() == 0)
}

pure def lawHomePagesStartWithFixedCoreAndHaveNoEmptyPages(items: List[Shortcut], hasPasswords: bool): bool = {
  val slots = homeSlots(items, hasPasswords)
  val pages = homePagesFor(items, hasPasswords)
  slots.includes(PasswordsSlot) == hasPasswords and
  pages.length() == homePageCount(items, hasPasswords) and
  pages.nthOr(0, { index: 0, left: PasswordsSlot, hasRight: false, right: PasswordsSlot }).left == CalendarSlot and
  pages.nthOr(0, { index: 0, left: PasswordsSlot, hasRight: false, right: PasswordsSlot }).right == EmailInternetSlot and
  pages.nthOr(1, { index: 1, left: PasswordsSlot, hasRight: false, right: PasswordsSlot }).left == VideoCallingSlot and
  pages.nthOr(1, { index: 1, left: PasswordsSlot, hasRight: false, right: PasswordsSlot }).right == RemindersSlot
}

pure def sometimesHomePageClamped(st: Shortcuts): bool =
  st.items.length() <= 4 and st.homePage == 3

pure val customWeatherShortcut: Shortcut = {
  id: "weather", title: "Weather", subtitle: "Forecast",
  url: "https://weather.example/", domain: "weather.example", kind: CustomShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}
pure val customNewsShortcut: Shortcut = {
  id: "news", title: "Local News", subtitle: "News",
  url: "https://news.example/", domain: "news.example", kind: CustomShortcut,
  previewDataUrl: "", faviconDataUrl: ""
}

pure val idValues = Set("", "youtube", "spotify", "wikipedia", "weather", "news")
pure val titleValues = Set("", "Weather", "Local News")
pure val subtitleValues = Set("", "Forecast", "Website")
pure val urlValues = Set("", "https://weather.example/", "https://news.example/", "https://www.youtube.com/")
pure val domainValues = Set("", "weather.example", "news.example", "youtube.com")
pure val previewDataUrlValues = Set("", "data:image/webp;base64,preview")
pure val faviconDataUrlValues = Set("", "data:image/svg+xml;base64,favicon")
pure val pageValues = Set(-1, 0, 1, 2, 3, 4, 5, 6)
pure val clusterSizeValues = Set(0, 1, 2, 3, 4)
pure val countValues = Set(0, 1, 2, 4, 5, 7, 8, 9, 12, 13, 16)
pure val itemsValues = Set(
  List(),
  List(youtubeShortcut, spotifyShortcut),
  List(youtubeShortcut, spotifyShortcut, instacartShortcut, uberShortcut),
  defaultShortcuts,
  defaultShortcuts.append(customWeatherShortcut)
)
```

## Story: Everyday assistive journeys across the eight default web apps

> As Margaret using any of the eight default quarter tiles — YouTube, Spotify, Instacart, Uber, TaskRabbit, Facebook, Instagram or Wikipedia — I want Grace to help me find what I want, show me each step or do the ordinary ones where the website allows it, offer my saved login when a sign-in screen appears, and always point at every Sign in, Pay, Request ride, Confirm booking, Cancel, Post or Share button so my own tap makes every consequential decision.

- **YouTube (`Videos`)**: sign in via password-manager login assist (user taps Sign in), sign out (user taps Sign out), search, select a video, play/pause, adjust volume or mute/unmute, toggle captions or fullscreen, add to favorites and view favorites.
- **Spotify (`Music`)**: sign in/out (user taps), search tracks or artists, select and play/pause, adjust volume or mute/unmute, like/favorite tracks, create a playlist, add tracks to a playlist, and view/play playlists.
- **Instacart (`Delivery`)**: login/out (user taps), search and select a store, search grocery items, add to cart, remove from cart, clear cart (with confirmation), review checkout, and pay (Grace points at Place order / Pay; user always taps Pay).
- **Uber (`Rides`)**: login/out (user taps), fill pickup and destination, view live fare price, confirm/request ride (user always taps Request / Confirm), and cancel ride (user always taps Cancel).
- **TaskRabbit (`Home Services`)**: login/out (user taps), search a service, compare and select a tasker, confirm booking (user always taps Book / Confirm), and cancel booking (user always taps Cancel).
- **Facebook & Instagram (`Social`)**: login/out (user taps), search people or posts, like a post, reshare/repost (user always taps Share / Repost), draft a comment (Grace suggests the words and she types them), and publish the comment (user always taps Post).
- **Wikipedia (`Encyclopedia`)**: search articles with autocomplete, open an article, jump to Table of Contents sections, toggle appearance text size (Small / Standard / Large), sign in via password-manager login assist (user taps Log in), star/unstar Watchlist articles, open Random article, and sign out (user taps Log out).

Seven of the eight, all but Wikipedia, [bar automation](./execution.md#on-a-website-whose-terms-bar-automation-grace-only-speaks-and-points). On those websites Grace says and rings each step above and Margaret takes it. On Wikipedia Grace may do the ordinary steps. Grace's [step guides](./siteGuides.md) cover only what a signed-out visitor can see. Facebook and Instagram show almost nothing before she signs in, so they have none.

### Each default shortcut opens only its own website when the person taps

Opening a tile only navigates to its destination, except that the Spotify tile
[asks first](#the-spotify-tile-asks-only-where-spotifys-own-app-can-open) where
Spotify's own app is on the tablet. It never changes another
tile or signs the person in. The [website guide](./billCues.md) uses only
controls on the current page and leaves each final action to the person.

~~~quint
pure def lawAllEightSitesOpenOnlyAtThePersonsRequest(by: ShortcutActor): bool =
  defaultShortcuts.length() == 8 and defaultShortcuts.every(site =>
    (canOpenShortcut(initial, site.id, by) iff by == ShortcutPerson) and
    (canOpenShortcut(initial, site.id, by) implies
      (openShortcut(initial, site.id, by).lastOpenedUrl == site.url and
       openShortcut(initial, site.id, by).items == initial.items)))
~~~

### Opening any of the eight default web app shortcuts records its canonical destination URL without mutating the shortcut list

Opening a default shortcut keeps the current Home page and the saved list. Wikipedia remains one of the eight destinations.

```quint
pure def lawOpeningDefaultShortcutLoadsItsCanonicalUrl(id: str): bool =
  defaultShortcuts.length() == 8 and
  defaultShortcuts.includes(wikipediaShortcut) and
  (hasShortcutId(defaultShortcuts, id) implies (
    canOpenShortcut(initial, id, ShortcutPerson) and
    openShortcut(initial, id, ShortcutPerson).items == defaultShortcuts and
    openShortcut(initial, id, ShortcutPerson).homePage == initial.homePage and
    openShortcut(initial, id, ShortcutPerson).lastOpenedUrl == findShortcut(defaultShortcuts, id).url
  ))
```

## Story: Choose the Spotify app where my tablet has it

> As Margaret, whose family put Spotify's own app on my tablet, I want the
> Spotify tile to ask me whether to open that app or the website, so that I
> can use the one that plays my music and am never sent to a look-alike.

### The Spotify tile asks only where Spotify's own app can open

When Margaret taps Spotify, Grace asks Android whether Spotify's own app is
installed, whether it carries a signature Spotify publishes for it, and
whether the tablet is pinned. With the real app there and the tablet not
pinned, she is asked: "Open the Spotify app" or "Use the website". In every
other case the tile opens the website at once, as every other tile does. A
[pinned tablet](./shell.md#a-pinned-tablet-starts-only-grace-and-the-web-browser)
starts no app but Grace and the web browser, so there the question never
shows. An app that only calls itself Spotify is never offered or opened.
Grace never installs an app and never says one is missing.

The Spotify tile is the one whose website is Spotify's own, `spotify.com`. It
asks when she took it away and added it again under another name, and a tile
for any other website never asks, even one she named "Spotify". The words
always say Spotify, whatever she calls the tile.

```quint
type OfficialApp = { domain: str, installed: bool, genuine: bool, lockTaskActive: bool }
type TileOpening = AsksAppOrWebsite | OpensItsWebsite
pure def hasItsOwnApp(domain: str): bool = domain == spotifyShortcut.domain
pure def ownAppKey(domain: str): str = if (hasItsOwnApp(domain)) "spotify" else ""
pure def ownAppName(domain: str): str = if (hasItsOwnApp(domain)) "Spotify" else ""
pure def tileOpening(officialApp: OfficialApp): TileOpening =
  if (hasItsOwnApp(officialApp.domain) and officialApp.installed and officialApp.genuine and not(officialApp.lockTaskActive)) AsksAppOrWebsite
  else OpensItsWebsite
pure def lawAPinnedTabletAsksAboutNoOtherApp(officialApp: OfficialApp): bool =
  officialApp.lockTaskActive implies tileOpening(officialApp) == OpensItsWebsite
pure def lawOnlySpotifysOwnAppIsOffered(officialApp: OfficialApp): bool =
  tileOpening(officialApp) == AsksAppOrWebsite implies
    (officialApp.domain == spotifyShortcut.domain and officialApp.installed and officialApp.genuine)
pure def lawATilesNameNeverDecidesWhoseAppItOffers(entry: Shortcut, title: str): bool = {
  val renamed = { ...entry, title: title }
  ownAppName(renamed.domain) == ownAppName(entry.domain) and
  (ownAppName(entry.domain) != "" implies entry.domain == spotifyShortcut.domain)
}
pure val entryValues = Set(
  spotifyShortcut, { ...spotifyShortcut, id: "spotify-web-player", title: "Spotify Web Player", kind: CustomShortcut },
  { ...customWeatherShortcut, title: "Spotify" }
)
pure val spotifyAppHere: OfficialApp = { domain: "spotify.com", installed: true, genuine: true, lockTaskActive: false }
pure val officialAppValues: Set[OfficialApp] = Set(
  spotifyAppHere, { ...spotifyAppHere, installed: false }, { ...spotifyAppHere, genuine: false },
  { ...spotifyAppHere, lockTaskActive: true }, { ...spotifyAppHere, domain: "youtube.com" }
)
```

### Only her own tap on that question opens the app, and Grace does nothing inside it

Grace cannot open the app from anything she says or reads, and she does not
see, tap or control anything inside it. The question says so and says how to
come back. Closing it opens nothing. If the app does not open, Margaret is
told and the website is still offered.

```quint
type AppAnswer = UseTheApp | UseTheWebsite | NeitherNow
pure def opensTheApp(officialApp: OfficialApp, appAnswer: AppAnswer): bool =
  tileOpening(officialApp) == AsksAppOrWebsite and appAnswer == UseTheApp
pure def lawNothingButHerAnswerOpensTheApp(officialApp: OfficialApp, appAnswer: AppAnswer): bool =
  opensTheApp(officialApp, appAnswer) implies (appAnswer == UseTheApp and not(officialApp.lockTaskActive))
pure val appAnswerValues: Set[AppAnswer] = Set(UseTheApp, UseTheWebsite, NeitherNow)
```
