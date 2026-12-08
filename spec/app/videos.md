# Videos: YouTube search, watch history, and family clips

Videos lets Margaret find and watch videos with as few controls as possible. She
can browse friendly starter topics (Music, Nature, Cooking, Classic TV, News),
search YouTube, watch a video cleanly with captions on by default, return to the
exact search or tab she left, and revisit or clear her Watched history. Videos
also continues to play short clips the family sends from the Companion
([Photos and Documents library](./files.md)) and shows Susan added.

For family clips and caregiver shows, the tablet's video player alone says when
a video plays and when it ended; the app never claims either on its own. For
YouTube videos, starting playback records or promotes the video to the top of
Watched history without duplicates, and backing out returns cleanly without
losing her search, active topic, or results.

## Story: Find, watch, and revisit YouTube videos

> As Margaret, I want to open Videos, immediately browse friendly topics or
> search YouTube, tap any video to watch it full screen, back out without
> losing my search results, and revisit or clear what I have watched.

### Browsing and searching YouTube tracks tab, query, topic, results, and errors cleanly

Videos has two tabs: `Browse` and `Watched`. Browsing a starter topic or
submitting a search enters `Loading` with no error; arriving results enter
`Ready` with validated video items, and a failure enters `Failed` with an
explicit error kind (`Offline`, `Quota`, or `Unavailable`). Every error kind
matches the `Failed` status, and every search settles to `Ready`, `Failed`, or
`Idle`.

```quint
type VideoActor = Viewer | VideoPlayer | VideoHost
type VideoPlayback = VideoIdle | VideoLoading | VideoPlaying | VideoPaused | VideoEnded | VideoFailed
type VideosTab = Browse | Watched
type SearchStatus = Idle | Loading | Ready | Failed
type VideoErrorKind = None | Offline | Quota | Unavailable
type Show = { id: str, title: str, addedBy: str }
type VideoItem = {
  id: str,
  title: str,
  channel: str,
  thumbnailUrl: str,
  durationSeconds: int,
  durationLabel: str
}
type HistoryItem = {
  id: str,
  title: str,
  channel: str,
  thumbnailUrl: str,
  durationSeconds: int,
  durationLabel: str,
  watchedAt: int
}
type WatchingVideo = NotWatching | Watching(VideoItem)
type Videos = {
  configured: bool,
  clips: List[str],
  shows: List[Show],
  current: str,
  playback: VideoPlayback,
  captions: bool,
  inCall: bool,
  watched: List[str],
  tab: VideosTab,
  query: str,
  activeTopic: str,
  searchStatus: SearchStatus,
  errorKind: VideoErrorKind,
  results: List[VideoItem],
  history: List[HistoryItem],
  watching: WatchingVideo
}
pure val maxHistoryItems: int = 50
pure val emptyHistoryItem: HistoryItem = {
  id: "", title: "", channel: "", thumbnailUrl: "", durationSeconds: 0, durationLabel: "", watchedAt: 0
}
pure val initial: Videos = {
  configured: false,
  clips: List(),
  shows: List(),
  current: "",
  playback: VideoIdle,
  captions: true,
  inCall: false,
  watched: List(),
  tab: Browse,
  query: "",
  activeTopic: "",
  searchStatus: Idle,
  errorKind: None,
  results: List(),
  history: List(),
  watching: NotWatching
}
pure def validVideoItem(video: VideoItem): bool =
  video.id != "" and video.title != "" and video.durationSeconds >= 0
pure def validHistoryItem(entry: HistoryItem): bool =
  entry.id != "" and entry.title != "" and entry.durationSeconds >= 0 and entry.watchedAt >= 0
pure def toHistoryItem(video: VideoItem, watchedAt: int): HistoryItem = {
  id: video.id,
  title: video.title,
  channel: video.channel,
  thumbnailUrl: video.thumbnailUrl,
  durationSeconds: video.durationSeconds,
  durationLabel: video.durationLabel,
  watchedAt: watchedAt
}
pure def fromHistoryItem(entry: HistoryItem): VideoItem = {
  id: entry.id,
  title: entry.title,
  channel: entry.channel,
  thumbnailUrl: entry.thumbnailUrl,
  durationSeconds: entry.durationSeconds,
  durationLabel: entry.durationLabel
}
pure def takeAtMost(items: List[HistoryItem], limit: int): List[HistoryItem] =
  items.foldl(List(), (acc, entry) => if (acc.length() < limit) acc.append(entry) else acc)
pure def recordWatchedHistory(history: List[HistoryItem], entry: HistoryItem): List[HistoryItem] =
  takeAtMost(List(entry).concat(history.select(h => h.id != entry.id)), maxHistoryItems)
pure def dedupeHistory(items: List[HistoryItem]): List[HistoryItem] =
  items.foldl(List(), (acc, entry) =>
    if (acc.length() < maxHistoryItems and validHistoryItem(entry) and not(acc.some(h => h.id == entry.id)))
      acc.append(entry)
    else acc)
pure def canSelectTab(v: Videos, tab: VideosTab, by: VideoActor): bool = by == Viewer
pure def selectTab(v: Videos, tab: VideosTab, by: VideoActor): Videos = { ...v, tab: tab }
pure def canBeginBrowse(v: Videos, topic: str, by: VideoActor): bool = by == Viewer or by == VideoHost
pure def beginBrowse(v: Videos, topic: str, by: VideoActor): Videos =
  { ...v, tab: Browse, query: "", activeTopic: topic, searchStatus: Loading, errorKind: None }
pure def canBeginSearch(v: Videos, query: str, by: VideoActor): bool = by == Viewer and query != ""
pure def beginSearch(v: Videos, query: str, by: VideoActor): Videos =
  { ...v, tab: Browse, query: query, activeTopic: "", searchStatus: Loading, errorKind: None }
pure def canClearSearch(v: Videos, by: VideoActor): bool = by == Viewer
pure def clearSearch(v: Videos, by: VideoActor): Videos =
  { ...v, tab: Browse, query: "", activeTopic: "", searchStatus: Idle, errorKind: None, results: List() }
pure def canReceiveSearchResults(v: Videos, results: List[VideoItem], by: VideoActor): bool =
  by == VideoHost and v.searchStatus == Loading and results.every(r => validVideoItem(r))
pure def receiveSearchResults(v: Videos, results: List[VideoItem], by: VideoActor): Videos =
  { ...v, searchStatus: Ready, errorKind: None, results: results }
pure def canFailSearch(v: Videos, errorKind: VideoErrorKind, by: VideoActor): bool =
  by == VideoHost and v.searchStatus == Loading and errorKind != None
pure def failSearch(v: Videos, errorKind: VideoErrorKind, by: VideoActor): Videos =
  { ...v, searchStatus: Failed, errorKind: errorKind }
pure def alwaysResultsAreValid(v: Videos): bool = v.results.every(r => validVideoItem(r))
pure def alwaysErrorKindMatchesSearchStatus(v: Videos): bool =
  (v.searchStatus == Failed) iff (v.errorKind != None)
pure val fair_receiveSearchResults = "strong"
pure val fair_failSearch = "strong"
pure def leadsToSearchSettles(v: Videos, later: Videos): bool =
  v.searchStatus == Loading implies (later.searchStatus == Ready or later.searchStatus == Failed or later.searchStatus == Idle)
pure def sometimesSearchReady(v: Videos): bool = v.searchStatus == Ready and v.results.length() > 0
pure def sometimesSearchQuotaFailed(v: Videos): bool = v.searchStatus == Failed and v.errorKind == Quota
```

### Watching a YouTube video records it at the top of deduplicated history and backing out preserves search

Starting a YouTube video sets `watching` to that video, closes any active family
clip, and records or promotes the video to index 0 of `history` without
duplicates (capped at 50 items). Backing out clears `watching` while keeping
`tab`, `query`, `activeTopic`, `results`, and `history` intact. Margaret can
remove a single history item (not currently playing) or clear history when not
watching, and the host can hydrate persisted history when idle.

```quint
pure def canWatchVideo(v: Videos, video: VideoItem, watchedAt: int, by: VideoActor): bool =
  by == Viewer and validVideoItem(video) and watchedAt >= 0 and not(v.inCall)
pure def watchVideo(v: Videos, video: VideoItem, watchedAt: int, by: VideoActor): Videos = {
  ...v,
  current: "",
  playback: VideoIdle,
  watching: Watching({
    id: video.id,
    title: video.title,
    channel: video.channel,
    thumbnailUrl: video.thumbnailUrl,
    durationSeconds: video.durationSeconds,
    durationLabel: video.durationLabel
  }),
  history: recordWatchedHistory(v.history, toHistoryItem(video, watchedAt))
}
pure def canStopWatching(v: Videos, by: VideoActor): bool = by == Viewer and v.watching != NotWatching
pure def stopWatching(v: Videos, by: VideoActor): Videos = { ...v, watching: NotWatching }
pure def canHydrateHistory(v: Videos, items: List[HistoryItem], by: VideoActor): bool =
  by == VideoHost and v.watching == NotWatching and items.every(h => validHistoryItem(h))
pure def hydrateHistory(v: Videos, items: List[HistoryItem], by: VideoActor): Videos =
  { ...v, history: dedupeHistory(items) }
pure def canRemoveHistoryItem(v: Videos, id: str, by: VideoActor): bool =
  val currentWatching = v.watching
  val notCurrent = match currentWatching { | NotWatching => true | Watching(w) => w.id != id }
  by == Viewer and id != "" and v.history.some(h => h.id == id) and notCurrent
pure def removeHistoryItem(v: Videos, id: str, by: VideoActor): Videos =
  { ...v, history: v.history.select(h => h.id != id) }
pure def canClearHistory(v: Videos, by: VideoActor): bool =
  by == Viewer and v.history.length() > 0 and v.watching == NotWatching
pure def clearHistory(v: Videos, by: VideoActor): Videos = { ...v, history: List() }
pure def alwaysHistoryBoundedAndValid(v: Videos): bool =
  v.history.length() <= maxHistoryItems and v.history.every(h => validHistoryItem(h))
pure def alwaysHistoryHasNoDuplicates(v: Videos): bool =
  v.history.every(h => v.history.select(other => other.id == h.id).length() == 1)
pure def alwaysWatchingIsValidAndInHistory(v: Videos): bool =
  val currentWatching = v.watching
  match currentWatching {
    | NotWatching => true
    | Watching(w) => w.id != "" and w.title != "" and w.durationSeconds >= 0 and v.history.some(h => h.id == w.id) and v.playback == VideoIdle
  }
pure def stepStopWatchingPreservesDiscovery(before: Videos, via: str, after: Videos): bool =
  via == "stopWatching" implies (
    after.watching == NotWatching and
    after.tab == before.tab and
    after.query == before.query and
    after.activeTopic == before.activeTopic and
    after.results == before.results and
    after.history == before.history
  )
pure def stepWatchingPromotesToTopOfHistory(before: Videos, via: str, after: Videos): bool =
  val afterWatching = after.watching
  val promoted = match afterWatching {
    | NotWatching => false
    | Watching(w) => after.history.length() > 0 and after.history.nthOr(0, emptyHistoryItem).id == w.id
  }
  via == "watchVideo" implies promoted
pure def stepHistoryClearsOnlyByHer(before: Videos, via: str, after: Videos): bool =
  (before.history.length() > 0 and after.history.length() == 0) implies
    (via == "clearHistory" or via == "removeHistoryItem" or via == "hydrateHistory")
pure def lawRecordHistoryPromotesAndBounds(history: List[HistoryItem], entry: HistoryItem): bool =
  val updated = recordWatchedHistory(history, entry)
  validHistoryItem(entry) implies (
    updated.length() >= 1 and
    updated.length() <= maxHistoryItems and
    updated.nthOr(0, emptyHistoryItem) == entry and
    updated.select(h => h.id == entry.id).length() == 1
  )
pure def sometimesWatchingYoutube(v: Videos): bool = v.watching != NotWatching
pure def sometimesWatchedHistoryHasItems(v: Videos): bool = v.tab == Watched and v.history.length() > 0
```

## Story: Watch what my family sent

> As Margaret, I want to tap a clip from my family and watch it full screen
> with captions, turn the captions off or on with a capsule that says which,
> and choose to watch it again or the next one, named, only when it has
> finished.

### A clip or show plays only once the player says so, and the end screen only after it ended

Her tap on a family clip or a caregiver show asks the player to load it and
closes any open YouTube player; Videos shows it loading until the player says
it plays, or that it failed. Grace's end screen, with Watch again and Next,
shows only after the player says the video ended. Pause, Play again, Watch
again and Close are hers; playing again also waits for the player to say it
plays. A clip counts as watched once the player said it played.

```quint
pure def hasVideo(v: Videos, id: str): bool = v.clips.includes(id) or v.shows.some(s => s.id == id)
pure def canSetUpVideos(v: Videos, by: VideoActor): bool = by == VideoHost and not(v.configured)
pure def setUpVideos(v: Videos, by: VideoActor): Videos = { ...v, configured: true }
pure def canObserveClips(v: Videos, clips: List[str], by: VideoActor): bool =
  by == VideoHost and clips.every(c => c != "") and (v.current == "" or clips.includes(v.current) or
    v.shows.some(s => s.id == v.current))
pure def observeClips(v: Videos, clips: List[str], by: VideoActor): Videos = { ...v, clips: clips }
pure def canPlayVideo(v: Videos, id: str, by: VideoActor): bool =
  by == Viewer and v.configured and hasVideo(v, id) and not(v.inCall)
pure def playVideo(v: Videos, id: str, by: VideoActor): Videos =
  { ...v, current: id, playback: VideoLoading, watching: NotWatching }
pure def canReportVideoPlaying(v: Videos, by: VideoActor): bool =
  by == VideoPlayer and v.playback == VideoLoading and not(v.inCall)
pure def reportVideoPlaying(v: Videos, by: VideoActor): Videos =
  { ...v, playback: VideoPlaying, watched: if (v.watched.includes(v.current)) v.watched else v.watched.append(v.current) }
pure def canReportVideoEnded(v: Videos, by: VideoActor): bool = by == VideoPlayer and v.playback == VideoPlaying
pure def reportVideoEnded(v: Videos, by: VideoActor): Videos = { ...v, playback: VideoEnded }
pure def canReportVideoFailed(v: Videos, by: VideoActor): bool =
  by == VideoPlayer and (v.playback == VideoLoading or v.playback == VideoPlaying)
pure def reportVideoFailed(v: Videos, by: VideoActor): Videos = { ...v, playback: VideoFailed }
pure def canPauseVideo(v: Videos, by: VideoActor): bool = by == Viewer and v.playback == VideoPlaying
pure def pauseVideo(v: Videos, by: VideoActor): Videos = { ...v, playback: VideoPaused }
pure def canResumeVideo(v: Videos, by: VideoActor): bool =
  by == Viewer and (v.playback == VideoPaused or v.playback == VideoEnded) and not(v.inCall)
pure def resumeVideo(v: Videos, by: VideoActor): Videos = { ...v, playback: VideoLoading }
pure def canCloseVideo(v: Videos, by: VideoActor): bool = by == Viewer and v.playback != VideoIdle
pure def closeVideo(v: Videos, by: VideoActor): Videos = { ...v, current: "", playback: VideoIdle }
pure def alwaysAVideoBehindEveryPlayback(v: Videos): bool =
  (v.playback == VideoIdle iff v.current == "") and (v.current != "" implies (v.configured and hasVideo(v, v.current)))
pure def stepPlayingOnlyWhenThePlayerSaysSo(before: Videos, via: str, after: Videos): bool =
  (after.playback == VideoPlaying and before.playback != VideoPlaying) implies via == "reportVideoPlaying"
pure def stepEndScreenOnlyAfterTheEnd(before: Videos, via: str, after: Videos): bool =
  (after.playback == VideoEnded and before.playback != VideoEnded) implies
    (via == "reportVideoEnded" and before.playback == VideoPlaying)
pure def stepWatchedOnlyOncePlayed(before: Videos, via: str, after: Videos): bool =
  after.watched.some(id => not(before.watched.includes(id))) implies via == "reportVideoPlaying"
pure def sometimesVideoPlaying(v: Videos): bool = v.playback == VideoPlaying
pure def sometimesEndScreen(v: Videos): bool = v.playback == VideoEnded
pure def sometimesVideoFailed(v: Videos): bool = v.playback == VideoFailed
```

### Every clip from the library has an id

Discovered by the proof: the library only ever sends clips that carry an
id, so a tap on Play always names a real clip. Without this rule a list
holding a clip with no id would let Play start a video that is not there.

```quint
pure def alwaysEveryClipHasAnId(v: Videos): bool = v.clips.every(c => c != "")
```

### Captions are on unless she turns them off

Captions start on and change only when she turns them off or on, with the
capsule that says Captions on or Captions off.

```quint
pure def canSetCaptions(v: Videos, captions: bool, by: VideoActor): bool = by == Viewer
pure def setCaptions(v: Videos, captions: bool, by: VideoActor): Videos = { ...v, captions: captions }
pure def stepCaptionsChangeOnlyByHer(before: Videos, via: str, after: Videos): bool =
  after.captions != before.captions implies via == "setCaptions"
pure def sometimesCaptionsOff(v: Videos): bool = not(v.captions) and v.playback == VideoPlaying
```

### Caregiver shows name who added them, and a call pauses or stops what plays

A saved caregiver show carries a non-empty id, title, and family member name.
While a call is on nothing plays: a playing or loading clip pauses and an open
YouTube player closes (keeping the video at the top of Watched history so she
can resume after her call).

```quint
pure def canAddShow(v: Videos, show: Show, by: VideoActor): bool =
  by == VideoHost and show.id != "" and show.title != "" and show.addedBy != "" and not(hasVideo(v, show.id))
pure def addShow(v: Videos, show: Show, by: VideoActor): Videos = { ...v, shows: v.shows.append(show) }
pure def canObserveVideoCall(v: Videos, inCall: bool, by: VideoActor): bool = by == VideoHost
pure def observeVideoCall(v: Videos, inCall: bool, by: VideoActor): Videos =
  { ...v, inCall: inCall,
    playback: if (inCall and (v.playback == VideoPlaying or v.playback == VideoLoading)) VideoPaused else v.playback,
    watching: if (inCall) NotWatching else v.watching }
pure def alwaysShowsWereAddedByFamily(v: Videos): bool = v.shows.every(s => s.addedBy != "" and s.id != "")
pure def alwaysNothingPlaysDuringACall(v: Videos): bool =
  v.inCall implies (v.playback != VideoPlaying and v.playback != VideoLoading and v.watching == NotWatching)
pure def sometimesShowAdded(v: Videos): bool = v.shows.length() > 0
pure def sometimesPausedForCall(v: Videos): bool = v.inCall and v.playback == VideoPaused
```

### The end screen's Next names the video that comes next, and there is none after the last

The clips and shows come in one order: the clips, newest first, then the shows
in the order Susan added them. The end screen's Next names the video after the
one that ended, "Next: Lawrence Welk", and after the last one there is no Next,
only Watch again.

```quint
pure def order(v: Videos): List[str] = v.clips.concat(v.shows.listMap(s => s.id))
type OrderCursor = { passed: bool, next: str }
pure val noOrderCursor: OrderCursor = { passed: false, next: "" }
pure def nextVideo(v: Videos): str =
  order(v).foldl(noOrderCursor, (r, id) =>
    if (r.next != "") r else if (r.passed) { passed: true, next: id } else { passed: id == v.current, next: "" }).next
pure def offersNext(v: Videos): bool = v.playback == VideoEnded and nextVideo(v) != ""
pure def lawNextIsAnotherVideoThatComesAfter(v: Videos): bool =
  nextVideo(v) != "" implies (hasVideo(v, nextVideo(v)) and order(v).includes(v.current))
pure def sometimesNextOffered(v: Videos): bool = offersNext(v)
pure def sometimesLastVideoEnded(v: Videos): bool = v.playback == VideoEnded and nextVideo(v) == ""
```

### One sound at a time: the radio starting closes a paused video

When the radio starts playing while a video is paused, that video closes.
Starting a video pauses the radio ([Music](./music.md)).

```quint
pure def canObserveRadio(v: Videos, playing: bool, by: VideoActor): bool = by == VideoHost
pure def observeRadio(v: Videos, playing: bool, by: VideoActor): Videos =
  if (playing and v.playback == VideoPaused) { ...v, current: "", playback: VideoIdle } else v
pure def lawRadioClosesAPausedVideo(v: Videos): bool =
  v.playback == VideoPaused implies observeRadio(v, true, VideoHost).playback == VideoIdle
```

## Story: See videos on Home

> As Margaret, I want the Videos card on Home to highlight a new family clip,
> my most recently watched video so I can watch it again, a saved show, or invite
> me directly to search and watch videos without dead-ending on Not set up.

### The Videos card shows the newest family clip, else the latest watched video, else the first show, else Ready to browse

The library lists newest first, so the newest family clip is its first video
and stays marked new until she has watched it. Otherwise the card offers her
most recently watched YouTube video, else the first saved show, else invites
her straight to search and watch videos.

```quint
type LatestClip = { clip: str, isNew: bool }
type FirstShowLine = { show: str }
type RecentWatchLine = { id: str, title: str }
type VideoGlance = LatestVideo(LatestClip) | RecentWatch(RecentWatchLine) | FirstShow(FirstShowLine) | ReadyToBrowse
pure def videoGlance(v: Videos): VideoGlance =
  val recent = v.history.nthOr(0, emptyHistoryItem)
  if (v.clips.length() > 0)
    LatestVideo({ clip: v.clips.nthOr(0, ""), isNew: not(v.watched.includes(v.clips.nthOr(0, ""))) })
  else if (v.history.length() > 0)
    RecentWatch({ id: recent.id, title: recent.title })
  else if (v.shows.length() > 0)
    FirstShow({ show: v.shows.nthOr(0, { id: "", title: "", addedBy: "" }).id })
  else ReadyToBrowse
pure def lawReadyToBrowseOnlyWhenEmpty(v: Videos): bool =
  videoGlance(v) == ReadyToBrowse implies (v.clips.length() == 0 and v.history.length() == 0 and v.shows.length() == 0)
pure def lawNewOnlyUntilWatched(v: Videos): bool =
  val glance = videoGlance(v)
  match glance { | LatestVideo(x) => x.isNew iff not(v.watched.includes(x.clip)) | _ => true }
pure def lawRecentWatchIsNewestHistory(v: Videos): bool =
  val glance = videoGlance(v)
  match glance {
    | RecentWatch(x) => v.history.length() > 0 and x.id == v.history.nthOr(0, emptyHistoryItem).id
    | _ => true
  }
pure def sometimesNewClip(v: Videos): bool =
  val glance = videoGlance(v)
  match glance { | LatestVideo(x) => x.isNew | _ => false }
pure def sometimesRecentWatchGlance(v: Videos): bool =
  val glance = videoGlance(v)
  match glance { | RecentWatch(_) => true | _ => false }
```

### Samples

```quint
pure val sampleVideoA: VideoItem = {
  id: "yt-music-1",
  title: "Evening Piano Concert",
  channel: "Symphony Hall",
  thumbnailUrl: "https://i.ytimg.com/vi/yt-music-1/hqdefault.jpg",
  durationSeconds: 720,
  durationLabel: "12:00"
}
pure val sampleVideoB: VideoItem = {
  id: "yt-nature-1",
  title: "Alpine Streams 4K",
  channel: "Parks Cinema",
  thumbnailUrl: "https://i.ytimg.com/vi/yt-nature-1/hqdefault.jpg",
  durationSeconds: 540,
  durationLabel: "9:00"
}
pure val sampleHistoryA: HistoryItem = toHistoryItem(sampleVideoA, 100)
pure val sampleHistoryB: HistoryItem = toHistoryItem(sampleVideoB, 200)
pure val clipsValues = Set(List("clip"), List(), List("clip", "clip2"))
pure val idValues = Set("clip", "clip2", "show", "yt-music-1", "missing")
pure val playingValues = Set(true, false)
pure val showValues = Set({ id: "show", title: "Lawrence Welk", addedBy: "Susan" }, { id: "show2", title: "Nature", addedBy: "" })
pure val tabValues = Set(Browse, Watched)
pure val topicValues = Set("", "music", "nature")
pure val queryValues = Set("piano", "gardening", "")
pure val resultsValues = Set(List(), List(sampleVideoA), List(sampleVideoA, sampleVideoB))
pure val errorKindValues = Set(None, Offline, Quota, Unavailable)
pure val videoValues = Set(sampleVideoA, sampleVideoB)
pure val watchedAtValues = Set(100, 200)
pure val itemsValues = Set(List(), List(sampleHistoryA), List(sampleHistoryB, sampleHistoryA))
pure val historyValues = Set(List(), List(sampleHistoryA), List(sampleHistoryB, sampleHistoryA))
pure val entryValues = Set(sampleHistoryA, sampleHistoryB)
```

### Grace's video action binds only the viewer-admitted play step

```quint
import agentAction.* from "../kinds/agentAction"
pure val playVideoAction: AgentAction = { name: "playVideo", machine: reflected, does: "playVideo", as: senderName(Viewer), irreversible: false }
```
