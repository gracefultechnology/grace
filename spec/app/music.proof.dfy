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
