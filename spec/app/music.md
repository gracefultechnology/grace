# Music: radio on the tablet

Music is radio. The tablet plays a station's stream from Radio Browser, a
free directory that needs no account, and keeps playing while the person
moves between apps. From the first start her stations are six tiles: local
news, classical, oldies, big band, jazz and country, until Susan chooses
others in the Companion. Margaret does not change the tiles on the tablet:
asked to keep a station, Grace offers to ask Susan. Grace can play a station
by voice ("Play some big band"): she searches the directory, tries the
stream and plays one that works, naming the station and never a song she
cannot see. The Home card and the app say the same words, from what the
player reported. Music has no Videos row.

The tablet's audio element is the player. It alone says when sound is
playing, when the stream gave a song title and when the stream failed; the
app never shows Playing on its own. A call is the calling surface's: it
tells Music when a call rings and when one is on. A video is Videos': it
tells Music when a video starts or stops playing.

## Story: Listen to the radio

> As Margaret, I want my stations ready the first time I open Music, to tap
> a station and hear it, see what is on only when the station says, have the
> music get out of the way when someone calls me or I watch a video, and see
> "Not set up" only when the radio list can't be reached, with a way to try
> again.

### The six default stations are there from the first start, and Not set up lasts only until the radio list answers

At the first start the tablet holds the six default stations. Nothing
plays until the radio list has answered once; while it never has, Music is
not set up, and once a try has failed, Margaret can try again. The
stations change only when Susan's choice reaches the tablet, which keeps
the station playing.

```quint
type MusicActor = Listener | MusicPlayer | MusicHost
type Playback = Stopped | Loading | Playing | Paused | PausedForCall | PausedForVideo | StreamFailed
type RadioList = Asking | Reached | CantReach
type Station = { id: str, name: str, genre: str }
type Music = {
  radioList: RadioList, stations: List[Station], playback: Playback, station: str,
  title: str, ringing: bool, inCall: bool, videoPlaying: bool
}
pure val localNews: Station = { id: "news", name: "Local News", genre: "news" }
pure val classical: Station = { id: "classical", name: "Classical 24", genre: "classical" }
pure val oldies: Station = { id: "oldies", name: "Oldies", genre: "oldies" }
pure val bigBand: Station = { id: "bigband", name: "Big Band Radio", genre: "big band" }
pure val jazz: Station = { id: "jazz", name: "Jazz", genre: "jazz" }
pure val country: Station = { id: "country", name: "Country", genre: "country" }
pure val defaultStations: List[Station] = List(localNews, classical, oldies, bigBand, jazz, country)
pure val initial: Music = {
  radioList: Asking, stations: defaultStations, playback: Stopped, station: "",
  title: "", ringing: false, inCall: false, videoPlaying: false
}
pure def hasStation(m: Music, id: str): bool = m.stations.some(s => s.id == id)
pure def validStations(stations: List[Station]): bool =
  stations.length() > 0 and stations.every(s => s.id != "" and s.name != "")
pure def canReportRadioList(m: Music, reached: bool, by: MusicActor): bool = by == MusicHost and m.radioList == Asking
pure def reportRadioList(m: Music, reached: bool, by: MusicActor): Music =
  { ...m, radioList: if (reached) Reached else CantReach }
pure def canTryRadioListAgain(m: Music, by: MusicActor): bool = by == Listener and m.radioList == CantReach
pure def tryRadioListAgain(m: Music, by: MusicActor): Music = { ...m, radioList: Asking }
pure def canChooseStations(m: Music, stations: List[Station], by: MusicActor): bool =
  by == MusicHost and validStations(stations) and (m.playback == Stopped or stations.some(s => s.id == m.station))
pure def chooseStations(m: Music, stations: List[Station], by: MusicActor): Music = { ...m, stations: stations }
pure def alwaysStationsAreThere(m: Music): bool = validStations(m.stations)
pure def stepRadioListAnswersOnce(before: Music, after: Music): bool =
  before.radioList == Reached implies after.radioList == Reached
pure def stepStationsChangeOnlyBySusansChoice(before: Music, via: str, after: Music): bool =
  after.stations != before.stations implies via == "chooseStations"
pure def lawSixDistinctStationsAtTheFirstStart(id: str): bool =
  initial.stations == defaultStations and defaultStations.length() == 6 and validStations(defaultStations) and
  defaultStations.select(s => s.id == id).length() <= 1
pure def sometimesRadioListCantBeReached(m: Music): bool = m.radioList == CantReach
pure def sometimesSusanChoseStations(m: Music): bool = m.stations != defaultStations
```

### Music shows Playing only once the player says sound is playing

Play, from her tap or her spoken request, asks the player to load a
station, once the radio list has answered and while no call is on and no
video plays; Music says Starting… until the player reports that sound is
playing, or that the stream failed. Pause and Stop are hers. Stop keeps the
last station for the card. A stream that fails is never shown as playing.

```quint
pure def canPlay(m: Music, id: str, by: MusicActor): bool =
  by == Listener and m.radioList == Reached and hasStation(m, id) and not(m.inCall) and not(m.videoPlaying)
pure def play(m: Music, id: str, by: MusicActor): Music =
  { ...m, playback: Loading, station: id, title: "" }
pure def canReportPlaying(m: Music, by: MusicActor): bool = by == MusicPlayer and m.playback == Loading
pure def reportPlaying(m: Music, by: MusicActor): Music = { ...m, playback: Playing }
pure def canReportStreamFailed(m: Music, by: MusicActor): bool =
  by == MusicPlayer and (m.playback == Loading or m.playback == Playing)
pure def reportStreamFailed(m: Music, by: MusicActor): Music = { ...m, playback: StreamFailed, title: "" }
pure def canPause(m: Music, by: MusicActor): bool = by == Listener and m.playback == Playing
pure def pause(m: Music, by: MusicActor): Music = { ...m, playback: Paused, title: "" }
pure def canResume(m: Music, by: MusicActor): bool =
  by == Listener and (m.playback == Paused or m.playback == PausedForVideo or m.playback == StreamFailed) and
  not(m.inCall) and not(m.videoPlaying)
pure def resume(m: Music, by: MusicActor): Music = { ...m, playback: Loading }
pure def canStopMusic(m: Music, by: MusicActor): bool = by == Listener and m.playback != Stopped
pure def stopMusic(m: Music, by: MusicActor): Music = { ...m, playback: Stopped, title: "" }
pure def alwaysAStationBehindEveryPlayback(m: Music): bool =
  m.playback != Stopped implies (m.radioList == Reached and hasStation(m, m.station))
pure def stepPlayingOnlyWhenThePlayerSaysSo(before: Music, via: str, after: Music): bool =
  (after.playback == Playing and before.playback != Playing) implies via == "reportPlaying"
pure def sometimesPlaying(m: Music): bool = m.playback == Playing
pure def sometimesCantPlay(m: Music): bool = m.playback == StreamFailed
pure def sometimesPaused(m: Music): bool = m.playback == Paused
```

### A song's title shows only when the stream gives it, and only while it plays

Music never guesses what is on. A title shows only as the stream reported it
while it plays, and goes when the music stops, pauses or fails.

```quint
pure def canReportTitle(m: Music, title: str, by: MusicActor): bool = by == MusicPlayer and m.playback == Playing
pure def reportTitle(m: Music, title: str, by: MusicActor): Music = { ...m, title: title }
pure def alwaysTitleOnlyWhilePlaying(m: Music): bool = m.title != "" implies m.playback == Playing
pure def stepTitleOnlyFromTheStream(before: Music, via: str, after: Music): bool =
  (after.title != before.title and after.title != "") implies via == "reportTitle"
pure def sometimesSongTitle(m: Music): bool = m.title != ""
pure val titleValues = Set("", "In the Mood")
```

### A ringing call turns the music down, a call pauses it, and its end plays it again

While a call rings the music plays quieter. While a call is on nothing
plays, and Play waits. When the call ends, music the call paused loads
again, and shows Playing only once the player says so; if a video started
during the call, the music waits Paused for video instead.

```quint
pure def canObserveRinging(m: Music, ringing: bool, by: MusicActor): bool = by == MusicHost
pure def observeRinging(m: Music, ringing: bool, by: MusicActor): Music = { ...m, ringing: ringing }
pure def canObserveCall(m: Music, inCall: bool, by: MusicActor): bool = by == MusicHost and inCall != m.inCall
pure def observeCall(m: Music, inCall: bool, by: MusicActor): Music =
  if (inCall)
    { ...m, inCall: true, ringing: false, title: "",
      playback: if (m.playback == Playing or m.playback == Loading) PausedForCall else m.playback }
  else { ...m, inCall: false,
    playback: if (m.playback != PausedForCall) m.playback else if (m.videoPlaying) PausedForVideo else Loading }
pure def alwaysQuietDuringACall(m: Music): bool =
  m.inCall implies (m.playback != Playing and m.playback != Loading)
pure def alwaysPausedForCallOnlyInACall(m: Music): bool = m.playback == PausedForCall implies m.inCall
pure def sometimesPausedForCall(m: Music): bool = m.playback == PausedForCall
pure def sometimesDucked(m: Music): bool = m.ringing and m.playback == Playing
```

### One sound at a time: a video pauses the radio, and the radio stays paused after it

When a video starts playing, the radio pauses, Paused for video. When the
video stops, the radio stays paused, Paused, until she plays it again: a
video starting or stopping never starts the radio. While a video plays the
radio never plays.

```quint
pure def canObserveVideo(m: Music, playing: bool, by: MusicActor): bool = by == MusicHost and playing != m.videoPlaying
pure def observeVideo(m: Music, playing: bool, by: MusicActor): Music =
  if (playing)
    { ...m, videoPlaying: true, title: "",
      playback: if (m.playback == Playing or m.playback == Loading) PausedForVideo else m.playback }
  else { ...m, videoPlaying: false, playback: if (m.playback == PausedForVideo) Paused else m.playback }
pure def alwaysQuietDuringAVideo(m: Music): bool =
  m.videoPlaying implies (m.playback != Playing and m.playback != Loading)
pure def alwaysPausedForVideoOnlyDuringOne(m: Music): bool = m.playback == PausedForVideo implies m.videoPlaying
pure def stepAVideoNeverStartsTheRadio(before: Music, via: str, after: Music): bool =
  via == "observeVideo" implies not(after.playback == Playing or after.playback == Loading)
pure def sometimesPausedForVideo(m: Music): bool = m.playback == PausedForVideo
pure def sometimesPausedAfterAVideo(m: Music): bool = m.playback == Paused and not(m.videoPlaying) and m.station != ""
```

## Story: See the radio on Home

> As Margaret, I want the Music card and the app to tell me the same true
> words about the radio, and to say Not set up only when it really is.

### Music says only what the player reported, and Not set up only until the radio list answers

The card and the app say Playing, with the station and any title the
stream gave, only while the player says it plays; Starting… while it
loads; Paused, Paused for call or Paused for video for each pause; "This
station isn't working" when the stream failed; and the last station, Not
playing, otherwise. Until the radio list has answered they say Not set up,
with "Can't reach the radio list" and Try again once a try failed.

```quint
type LastStation = { last: str }
type StartingStation = { starting: str }
type PausedStation = { paused: str }
type PlayingStation = { station: str, title: str }
type FailedStation = { failed: str }
type NotSetUpLine = { tryAgain: bool }
type MusicGlance = MusicNotSetUp(NotSetUpLine) | NotPlaying(LastStation) | MusicStarting(StartingStation)
  | MusicPaused(PausedStation) | MusicPausedForCall(PausedStation) | MusicPausedForVideo(PausedStation)
  | MusicPlaying(PlayingStation) | StationNotWorking(FailedStation)
pure def musicGlance(m: Music): MusicGlance =
  if (m.radioList != Reached) MusicNotSetUp({ tryAgain: m.radioList == CantReach })
  else if (m.playback == Playing) MusicPlaying({ station: m.station, title: m.title })
  else if (m.playback == Loading) MusicStarting({ starting: m.station })
  else if (m.playback == StreamFailed) StationNotWorking({ failed: m.station })
  else if (m.playback == PausedForCall) MusicPausedForCall({ paused: m.station })
  else if (m.playback == PausedForVideo) MusicPausedForVideo({ paused: m.station })
  else if (m.playback == Paused) MusicPaused({ paused: m.station })
  else NotPlaying({ last: m.station })
pure def lawPlayingOnlyWhenObserved(m: Music): bool =
  (musicGlance(m) == MusicPlaying({ station: m.station, title: m.title })) iff (m.radioList == Reached and m.playback == Playing)
pure def lawNotSetUpOnlyUntilTheListAnswers(m: Music): bool =
  (musicGlance(m) == MusicNotSetUp({ tryAgain: m.radioList == CantReach })) iff (m.radioList != Reached)
```

### Samples

```quint
pure val stationsValues = Set(List(bigBand, classical), List(), List({ ...bigBand, name: "" }), defaultStations)
pure val idValues = Set("bigband", "classical", "missing")
pure val reachedValues = Set(true, false)
```

### Grace's music voice action binds only the listener-admitted play step

```quint
import agentAction.* from "../kinds/agentAction"
pure val playMusicAction: AgentAction = { name: "playMusic", machine: reflected, does: "play", as: senderName(Listener), irreversible: false }
pure val pauseMusicAction: AgentAction = { name: "pauseMusic", machine: reflected, does: "pause", as: senderName(Listener), irreversible: false }
```
