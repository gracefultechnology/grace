# Videos: family clips and chosen shows

Videos plays two things: short clips the family sends from the Companion,
which are the videos of the [Photos and Documents library](./files.md), and
shows Susan added in the Companion by pasting a link. There is no search, no
recommendation and nothing plays by itself after the end. The Home card is
one button: the newest clip's poster with its sender's face, "Susan ·
Tuesday", or "New from Susan" until she has watched it; it has no Play of
its own.

A show that is a website's link opens in Internet, as a website she visits,
and not in the player.

The tablet's video player alone says when a video plays and when it ended;
the app never claims either on its own. Clip hosting and the show player are
services that must be set up for the household; until one is, Videos says
Not set up.

## Story: Watch what my family sent

> As Margaret, I want to tap a clip from my family and watch it full screen
> with captions, turn the captions off or on with a capsule that says which,
> and choose to watch it again or the next one, named, only when it has
> finished.

### A video plays only once the player says so, and the end screen only after it ended

Her tap on a clip or a show asks the player to load it; Videos shows it
loading until the player says it plays, or that it failed. Grace's end
screen, with Watch again and Next, shows only after the player says the
video ended. Pause, Play again, Watch again and Close are hers; playing
again also waits for the player to say it plays. A clip counts as watched
once the player said it played. Leaving Videos pauses a video that plays and
closes one still loading, so the radio can play again.

```quint
type VideoActor = Viewer | VideoPlayer | VideoHost
type VideoPlayback = VideoIdle | VideoLoading | VideoPlaying | VideoPaused | VideoEnded | VideoFailed
type Show = { id: str, title: str, addedBy: str }
type Videos = {
  configured: bool, clips: List[str], shows: List[Show], current: str,
  playback: VideoPlayback, captions: bool, inCall: bool, watched: List[str]
}
pure val initial: Videos = {
  configured: false, clips: List(), shows: List(), current: "",
  playback: VideoIdle, captions: true, inCall: false, watched: List()
}
pure def hasVideo(v: Videos, id: str): bool = v.clips.includes(id) or v.shows.some(s => s.id == id)
pure def canSetUpVideos(v: Videos, by: VideoActor): bool = by == VideoHost and not(v.configured)
pure def setUpVideos(v: Videos, by: VideoActor): Videos = { ...v, configured: true }
pure def canObserveClips(v: Videos, clips: List[str], by: VideoActor): bool =
  by == VideoHost and clips.every(c => c != "") and (v.current == "" or clips.includes(v.current) or
    v.shows.some(s => s.id == v.current))
pure def observeClips(v: Videos, clips: List[str], by: VideoActor): Videos = { ...v, clips: clips }
pure def canPlayVideo(v: Videos, id: str, by: VideoActor): bool =
  by == Viewer and v.configured and hasVideo(v, id) and not(v.inCall)
pure def playVideo(v: Videos, id: str, by: VideoActor): Videos = { ...v, current: id, playback: VideoLoading }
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

### Only a show a family member added can play, and a call pauses what plays

A show reaches the tablet only as one a named family member added in the
Companion; Videos has no search and adds nothing itself. While a call is on
nothing plays.

```quint
pure def canAddShow(v: Videos, show: Show, by: VideoActor): bool =
  by == VideoHost and show.id != "" and show.title != "" and show.addedBy != "" and not(hasVideo(v, show.id))
pure def addShow(v: Videos, show: Show, by: VideoActor): Videos = { ...v, shows: v.shows.append(show) }
pure def canObserveVideoCall(v: Videos, inCall: bool, by: VideoActor): bool = by == VideoHost
pure def observeVideoCall(v: Videos, inCall: bool, by: VideoActor): Videos =
  { ...v, inCall: inCall,
    playback: if (inCall and (v.playback == VideoPlaying or v.playback == VideoLoading)) VideoPaused else v.playback }
pure def alwaysShowsWereAddedByFamily(v: Videos): bool = v.shows.every(s => s.addedBy != "" and s.id != "")
pure def alwaysNothingPlaysDuringACall(v: Videos): bool =
  v.inCall implies (v.playback != VideoPlaying and v.playback != VideoLoading)
pure def sometimesShowAdded(v: Videos): bool = v.shows.length() > 0
pure def sometimesPausedForCall(v: Videos): bool = v.inCall and v.playback == VideoPaused
```

### The end screen's Next names the video that comes next, and there is none after the last

The videos come in one order: the clips, newest first, then the shows in
the order Susan added them. The end screen's Next names the video after the
one that ended, "Next: Lawrence Welk", and after the last one there is no
Next, only Watch again.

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

> As Margaret, I want the Videos glance to show the newest clip from my family,
> saying it is new until I have watched it, or a show I can start, and to
> say Not set up rather than pretend.

### The Videos card shows the newest clip, new until watched, else the first show, and Not set up until it is

On the active 7/8-stop Home track (`prototype/layer/core.js`), the YouTube web shortcut holds the Videos quarter-tile position on Home while native family Videos stays accessible by voice, Photos/clips, saved route, and Companion. Wherever the Videos glance is shown, the library lists newest first, so the newest clip is its first video. It
is new until she has watched it. With nothing to show the glance says No
videos yet, "Videos your family sends will appear here."

```quint
type LatestClip = { clip: str, isNew: bool }
type FirstShowLine = { show: str }
type VideoGlance = VideosNotSetUp | NoVideos | LatestVideo(LatestClip) | FirstShow(FirstShowLine)
pure def videoGlance(v: Videos): VideoGlance =
  if (not(v.configured)) VideosNotSetUp
  else if (v.clips.length() > 0)
    LatestVideo({ clip: v.clips.nthOr(0, ""), isNew: not(v.watched.includes(v.clips.nthOr(0, ""))) })
  else if (v.shows.length() > 0) FirstShow({ show: v.shows.nthOr(0, { id: "", title: "", addedBy: "" }).id })
  else NoVideos
pure def lawNotSetUpOnlyUntilSetUp(v: Videos): bool = (videoGlance(v) == VideosNotSetUp) iff not(v.configured)
pure def lawNoVideosOnlyWhenThereAreNone(v: Videos): bool =
  videoGlance(v) == NoVideos implies (v.clips.length() == 0 and v.shows.length() == 0)
pure def lawNewOnlyUntilWatched(v: Videos): bool =
  val glance = videoGlance(v)
  match glance { | LatestVideo(x) => x.isNew iff not(v.watched.includes(x.clip)) | _ => true }
pure def sometimesNewClip(v: Videos): bool =
  val glance = videoGlance(v)
  match glance { | LatestVideo(x) => x.isNew | _ => false }
```

### Samples

```quint
pure val clipsValues = Set(List("clip"), List(), List("clip", "clip2"))
pure val idValues = Set("clip", "clip2", "show", "missing")
pure val playingValues = Set(true, false)
pure val showValues = Set({ id: "show", title: "Lawrence Welk", addedBy: "Susan" }, { id: "show2", title: "Nature", addedBy: "" })
```

### Grace's video action binds only the viewer-admitted play step

```quint
import agentAction.* from "../kinds/agentAction"
pure val playVideoAction: AgentAction = { name: "playVideo", machine: reflected, does: "playVideo", as: senderName(Viewer), irreversible: false }
```
