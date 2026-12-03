# Music: radio on the tablet

Music is radio. The tablet plays a station's stream from Radio Browser, a
free directory that needs no account, and keeps playing while the person
moves between apps. Her favourite stations are six tiles a family member
chose in the Companion, or, if nobody chose, a default set: local news,
classical, oldies, big band, jazz and country. Grace can play a station by
voice ("Play some big band"): she searches the directory, tries the stream
and plays one that works, naming the station and never a song she cannot
see. The Home card is one of the stacked pair on the Photos and music page,
over Videos.

The tablet's audio element is the player. It alone says when sound is
playing, when the stream gave a song title and when the stream failed; the
app never shows Playing on its own. A call is the calling surface's: it
tells Music when a call rings and when one is on.

## Story: Listen to the radio

> As Margaret, I want to tap Play on a station I like and hear it, see what
> is on only when the station says, and have the music get out of the way
> when someone calls me.

### Music shows Playing only once the player says sound is playing

Play, from her tap or her spoken request, asks the player to load a
station; Music shows Loading until the player reports that sound is
playing, or that the stream failed, which the card says as Can't play.
Pause and Stop are hers. Stop keeps the last station for the card. A stream
that fails is never shown as playing. The family's choice of stations reaches
the tablet as a new list, which keeps the station playing.

```quint
type MusicActor = Listener | MusicPlayer | MusicHost
type Playback = Stopped | Loading | Playing | Paused | PausedForCall | StreamFailed
type Station = { id: str, name: str, genre: str }
type Music = {
  configured: bool, stations: List[Station], playback: Playback, station: str,
  title: str, ringing: bool, inCall: bool
}
pure val initial: Music = {
  configured: false, stations: List(), playback: Stopped, station: "",
  title: "", ringing: false, inCall: false
}
pure def hasStation(m: Music, id: str): bool = m.stations.some(s => s.id == id)
pure def canSetUpMusic(m: Music, stations: List[Station], by: MusicActor): bool =
  by == MusicHost and stations.length() > 0 and stations.every(s => s.id != "" and s.name != "") and
  (m.playback == Stopped or stations.some(s => s.id == m.station))
pure def setUpMusic(m: Music, stations: List[Station], by: MusicActor): Music =
  { ...m, configured: true, stations: stations }
pure def canPlay(m: Music, id: str, by: MusicActor): bool =
  by == Listener and m.configured and hasStation(m, id) and not(m.inCall)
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
  by == Listener and (m.playback == Paused or m.playback == StreamFailed) and not(m.inCall)
pure def resume(m: Music, by: MusicActor): Music = { ...m, playback: Loading }
pure def canStopMusic(m: Music, by: MusicActor): bool = by == Listener and m.playback != Stopped
pure def stopMusic(m: Music, by: MusicActor): Music = { ...m, playback: Stopped, title: "" }
pure def alwaysAStationBehindEveryPlayback(m: Music): bool =
  (m.playback != Stopped implies (m.configured and hasStation(m, m.station))) and
  (m.configured implies m.stations.length() > 0)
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
again, and shows Playing only once the player says so.

```quint
pure def canObserveRinging(m: Music, ringing: bool, by: MusicActor): bool = by == MusicHost
pure def observeRinging(m: Music, ringing: bool, by: MusicActor): Music = { ...m, ringing: ringing }
pure def canObserveCall(m: Music, inCall: bool, by: MusicActor): bool = by == MusicHost and inCall != m.inCall
pure def observeCall(m: Music, inCall: bool, by: MusicActor): Music =
  if (inCall)
    { ...m, inCall: true, ringing: false, title: "",
      playback: if (m.playback == Playing or m.playback == Loading) PausedForCall else m.playback }
  else { ...m, inCall: false, playback: if (m.playback == PausedForCall) Loading else m.playback }
pure def alwaysQuietDuringACall(m: Music): bool =
  m.inCall implies (m.playback != Playing and m.playback != Loading)
pure def alwaysPausedForCallOnlyInACall(m: Music): bool = m.playback == PausedForCall implies m.inCall
pure def sometimesPausedForCall(m: Music): bool = m.playback == PausedForCall
pure def sometimesDucked(m: Music): bool = m.ringing and m.playback == Playing
```

## Story: See the radio on Home

> As Margaret, I want the Music card to tell me truthfully whether the radio
> is playing, and to say Not set up rather than pretend.

### The Music card says what the player reported, and Not set up without stations

The card shows Playing, with the station and any title the stream gave, only
while the player says it plays; otherwise Loading, Paused, Can't play or the
last station, and Not set up until stations reach the tablet.

```quint
type LastStation = { last: str }
type LoadingStation = { loading: str }
type PausedStation = { paused: str }
type PlayingStation = { station: str, title: str }
type FailedStation = { failed: str }
type MusicGlance = MusicNotSetUp | NotPlaying(LastStation) | MusicLoading(LoadingStation)
  | MusicPaused(PausedStation) | MusicPlaying(PlayingStation) | CantPlay(FailedStation)
pure def musicGlance(m: Music): MusicGlance =
  if (not(m.configured)) MusicNotSetUp
  else if (m.playback == Playing) MusicPlaying({ station: m.station, title: m.title })
  else if (m.playback == Loading) MusicLoading({ loading: m.station })
  else if (m.playback == StreamFailed) CantPlay({ failed: m.station })
  else if (m.playback == Paused or m.playback == PausedForCall) MusicPaused({ paused: m.station })
  else NotPlaying({ last: m.station })
pure def lawPlayingOnlyWhenObserved(m: Music): bool =
  (musicGlance(m) == MusicPlaying({ station: m.station, title: m.title })) iff (m.configured and m.playback == Playing)
pure def lawNotSetUpOnlyWithoutStations(m: Music): bool =
  (musicGlance(m) == MusicNotSetUp) iff not(m.configured)
```

### Samples

```quint
pure val bigBand: Station = { id: "bigband", name: "Big Band Radio", genre: "big band" }
pure val classical: Station = { id: "classical", name: "Classical 24", genre: "classical" }
pure val stationsValues = Set(List(bigBand, classical), List(), List({ ...bigBand, name: "" }))
pure val idValues = Set("bigband", "classical", "missing")
```
