lemma MusicStationsFilterView(id: string)
  ensures lawSixDistinctStationsAtTheFirstStart(id) == ((((initial.stations == defaultStations) && (|defaultStations| == 6)) && validStations(defaultStations)) && (|ProofLib.Filter((s: Station) => (s.id == id), defaultStations)| <= 1))
{
}

lemma lawSixDistinctStationsAtTheFirstStart_ensures(id: string)
  ensures (lawSixDistinctStationsAtTheFirstStart(id) == true)
{
  var xs := defaultStations;
  ProofLib.FilterCons((s: Station) => (s.id == id), xs);
  ProofLib.FilterCons((s: Station) => (s.id == id), xs[1..]);
  ProofLib.FilterCons((s: Station) => (s.id == id), xs[2..]);
  ProofLib.FilterCons((s: Station) => (s.id == id), xs[3..]);
  ProofLib.FilterCons((s: Station) => (s.id == id), xs[4..]);
  ProofLib.FilterCons((s: Station) => (s.id == id), xs[5..]);
  ProofLib.FilterNil((s: Station) => (s.id == id), xs[6..]);
  MusicStationsFilterView(id);
}

lemma MusicRemoveView(m: Music, id: string, by_: MusicActor)
  ensures removeStation(m, id, by_).stations == ProofLib.Filter((s: Station) => (s.id != id), m.stations)
{
}

lemma MusicMoveView(m: Music, id: string, by_: MusicActor)
  ensures moveStationToTop(m, id, by_).stations == ProofLib.Filter((s: Station) => (s.id == id), m.stations) + ProofLib.Filter((s: Station) => (s.id != id), m.stations)
{
}

lemma MusicDefaultsView(id: string)
  ensures lawDefaultStationsNameNoHelper(id) == !((exists s :: s in ProofLib.Filter((s: Station) => (s.id == id), defaultStations) && !((s.addedBy == ""))))
{
}

lemma removeStation_ensures(m: Music, id: string, by_: MusicActor)
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysStationsAreThere(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysAStationBehindEveryPlayback(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysTitleOnlyWhilePlaying(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysQuietDuringACall(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysPausedForCallOnlyInACall(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysQuietDuringAVideo(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> alwaysPausedForVideoOnlyDuringOne(removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> stepRadioListAnswersOnce(m, removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> stepStationsChangeOnlyByAnExplicitChoice(m, "removeStation", removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> stepPlayingOnlyWhenThePlayerSaysSo(m, "removeStation", removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> stepTitleOnlyFromTheStream(m, "removeStation", removeStation(m, id, by_)))
  ensures (inv(m) ==> canRemoveStation(m, id, by_) ==> stepAVideoNeverStartsTheRadio(m, "removeStation", removeStation(m, id, by_)))
{
  if inv(m) && canRemoveStation(m, id, by_) {
    var after := removeStation(m, id, by_);
    MusicRemoveView(m, id, by_);
    var o :| o in m.stations && o.id != id;
    ProofLib.FilterMember((s: Station) => (s.id != id), m.stations, o);
    assert o in after.stations;
    forall x | x in after.stations
      ensures x in m.stations
    {
      ProofLib.FilterMember((s: Station) => (s.id != id), m.stations, x);
    }
    if !after.playback.Stopped? {
      var w :| w in m.stations && w.id == m.station;
      ProofLib.FilterMember((s: Station) => (s.id != id), m.stations, w);
      assert w in after.stations;
    }
  }
}

lemma moveStationToTop_ensures(m: Music, id: string, by_: MusicActor)
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysStationsAreThere(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysAStationBehindEveryPlayback(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysTitleOnlyWhilePlaying(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysQuietDuringACall(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysPausedForCallOnlyInACall(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysQuietDuringAVideo(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> alwaysPausedForVideoOnlyDuringOne(moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> stepRadioListAnswersOnce(m, moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> stepStationsChangeOnlyByAnExplicitChoice(m, "moveStationToTop", moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> stepPlayingOnlyWhenThePlayerSaysSo(m, "moveStationToTop", moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> stepTitleOnlyFromTheStream(m, "moveStationToTop", moveStationToTop(m, id, by_)))
  ensures (inv(m) ==> canMoveStationToTop(m, id, by_) ==> stepAVideoNeverStartsTheRadio(m, "moveStationToTop", moveStationToTop(m, id, by_)))
{
  if inv(m) && canMoveStationToTop(m, id, by_) {
    var after := moveStationToTop(m, id, by_);
    MusicMoveView(m, id, by_);
    var o :| o in m.stations && o.id == id;
    ProofLib.FilterMember((s: Station) => (s.id == id), m.stations, o);
    assert o in after.stations;
    forall x | x in after.stations
      ensures x in m.stations
    {
      ProofLib.FilterMember((s: Station) => (s.id == id), m.stations, x);
      ProofLib.FilterMember((s: Station) => (s.id != id), m.stations, x);
    }
    if !after.playback.Stopped? {
      var w :| w in m.stations && w.id == m.station;
      ProofLib.FilterMember((s: Station) => (s.id == id), m.stations, w);
      ProofLib.FilterMember((s: Station) => (s.id != id), m.stations, w);
      assert w in after.stations;
    }
  }
}

lemma lawDefaultStationsNameNoHelper_ensures(id: string)
  ensures (lawDefaultStationsNameNoHelper(id) == true)
{
  MusicDefaultsView(id);
  forall x | x in ProofLib.Filter((s: Station) => (s.id == id), defaultStations)
    ensures x.addedBy == ""
  {
    ProofLib.FilterMember((s: Station) => (s.id == id), defaultStations, x);
  }
}
