lemma NextVideoFold(v: Videos, xs: seq<string>, r: OrderCursor)
  requires forall x :: x in xs ==> x in order(v)
  requires r.passed ==> v.current in order(v)
  requires r.next != "" ==> r.next in order(v) && r.passed
  ensures Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).passed ==> v.current in order(v)
  ensures Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).next != "" ==> Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).next in order(v) && Std.Collections.Seq.FoldLeft((r: OrderCursor, id: string) => (if (r.next != "") then r else (if r.passed then OrderCursor(true, id) else OrderCursor((id == v.current), ""))), r, xs).passed
  decreases |xs|
{
  if |xs| > 0 {
    assert xs[0] in xs;
    NextVideoFold(v, xs[1..], (if (r.next != "") then r else (if r.passed then OrderCursor(true, xs[0]) else OrderCursor((xs[0] == v.current), ""))));
  }
}

lemma OrderHasVideo(v: Videos, id: string)
  requires id in order(v)
  ensures hasVideo(v, id)
{
  if !(id in v.clips) {
    var shown := seq(|v.shows|, i_map requires 0 <= i_map < |v.shows| => var s := v.shows[i_map]; s.id);
    assert order(v) == v.clips + shown;
    var k :| 0 <= k < |shown| && shown[k] == id;
    assert v.shows[k] in v.shows && v.shows[k].id == id;
  }
}

lemma lawNextIsAnotherVideoThatComesAfter_ensures(v: Videos)
  ensures (lawNextIsAnotherVideoThatComesAfter(v) == true)
{
  NextVideoFold(v, order(v), noOrderCursor);
  if nextVideo(v) != "" {
    OrderHasVideo(v, nextVideo(v));
  }
}

lemma FilterLengthLe(p: HistoryItem -> bool, xs: seq<HistoryItem>)
  ensures |ProofLib.Filter(p, xs)| <= |xs|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
  } else {
    ProofLib.FilterCons(p, xs);
    FilterLengthLe(p, xs[1..]);
  }
}

lemma TakeAtMostFold(f: (seq<HistoryItem>, HistoryItem) -> seq<HistoryItem>, init: seq<HistoryItem>, items: seq<HistoryItem>, limit: int)
  requires 0 <= |init| <= limit
  requires forall a, x :: f(a, x) == (if |a| < limit then a + [x] else a)
  ensures Std.Collections.Seq.FoldLeft(f, init, items) == init + items[..(if |items| <= limit - |init| then |items| else limit - |init|)]
  decreases |items|
{
  var take := if |items| <= limit - |init| then |items| else limit - |init|;
  if |items| == 0 {
    assert items[..0] == [];
  } else if |init| < limit {
    var nextInit := init + [items[0]];
    var sub := if |items[1..]| <= limit - |nextInit| then |items[1..]| else limit - |nextInit|;
    TakeAtMostFold(f, nextInit, items[1..], limit);
    assert sub == take - 1;
    assert nextInit + items[1..][..sub] == init + items[..take] by {
      assert |nextInit + items[1..][..sub]| == |init + items[..take]|;
      forall i | 0 <= i < |init + items[..take]|
        ensures (nextInit + items[1..][..sub])[i] == (init + items[..take])[i]
      {
        if i < |init| {
        } else if i == |init| {
        } else {
          assert items[1..][i - |init| - 1] == items[i - |init|];
        }
      }
    }
  } else {
    TakeAtMostFold(f, init, items[1..], limit);
    assert items[..0] == [];
  }
}

lemma DedupeHistoryFold(acc: seq<HistoryItem>, items: seq<HistoryItem>)
  requires |acc| <= maxHistoryItems
  requires forall h :: h in acc ==> validHistoryItem(h)
  requires ProofLib.DistinctBy(acc, (h: HistoryItem) => h.id)
  ensures var res := Std.Collections.Seq.FoldLeft((acc: seq<HistoryItem>, entry: HistoryItem) => (if (((|acc| < maxHistoryItems) && validHistoryItem(entry)) && !((exists h :: h in acc && (h.id == entry.id)))) then (acc + [entry]) else acc), acc, items);
    |res| <= maxHistoryItems &&
    (forall h :: h in res ==> validHistoryItem(h)) &&
    ProofLib.DistinctBy(res, (h: HistoryItem) => h.id)
  decreases |items|
{
  if |items| > 0 {
    var entry := items[0];
    var nextAcc := if (((|acc| < maxHistoryItems) && validHistoryItem(entry)) && !((exists h :: h in acc && (h.id == entry.id)))) then (acc + [entry]) else acc;
    if nextAcc == acc + [entry] {
      assert ProofLib.DistinctBy(nextAcc, (h: HistoryItem) => h.id) by {
        forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
          ensures nextAcc[i].id != nextAcc[j].id
        {
          if i < |acc| && j == |acc| {
            assert nextAcc[i] in acc;
          } else if j < |acc| && i == |acc| {
            assert nextAcc[j] in acc;
          }
        }
      }
    }
    DedupeHistoryFold(nextAcc, items[1..]);
  }
}

lemma HistoryView(v: Videos, entry: HistoryItem, id: string)
  ensures alwaysHistoryHasNoDuplicates(v) == !((exists h :: h in v.history && !((|ProofLib.Filter((other: HistoryItem) => (other.id == h.id), v.history)| == 1))))
  ensures recordWatchedHistory(v.history, entry) == takeAtMost(([entry] + ProofLib.Filter((h: HistoryItem) => (h.id != entry.id), v.history)), maxHistoryItems)
  ensures removeHistoryItem(v, id, Viewer).history == ProofLib.Filter((h: HistoryItem) => (h.id != id), v.history)
{
}

lemma HistoryDistinct(v: Videos)
  requires alwaysHistoryHasNoDuplicates(v)
  ensures ProofLib.DistinctBy(v.history, (h: HistoryItem) => h.id)
{
  HistoryView(v, emptyHistoryItem, "");
  forall i, j | 0 <= i < |v.history| && 0 <= j < |v.history| && i != j
    ensures v.history[i].id != v.history[j].id
  {
    var h := v.history[i];
    assert h in v.history;
    assert |ProofLib.Filter((other: HistoryItem) => (other.id == h.id), v.history)| == 1;
    if v.history[j].id == h.id {
      ProofLib.FilterTwo((other: HistoryItem) => (other.id == h.id), v.history, i, j);
    }
  }
}

lemma HistoryFromDistinct(v: Videos)
  requires ProofLib.DistinctBy(v.history, (h: HistoryItem) => h.id)
  ensures alwaysHistoryHasNoDuplicates(v)
{
  HistoryView(v, emptyHistoryItem, "");
  forall h | h in v.history
    ensures |ProofLib.Filter((other: HistoryItem) => (other.id == h.id), v.history)| == 1
  {
    var i :| 0 <= i < |v.history| && v.history[i] == h;
    ProofLib.FilterOne((other: HistoryItem) => (other.id == h.id), v.history, i);
  }
}

lemma RecordLawView(history: seq<HistoryItem>, entry: HistoryItem)
  ensures recordWatchedHistory(history, entry) == takeAtMost(([entry] + ProofLib.Filter((h: HistoryItem) => (h.id != entry.id), history)), maxHistoryItems)
  ensures lawRecordHistoryPromotesAndBounds(history, entry) == (var local_5 := recordWatchedHistory(history, entry); (!(validHistoryItem(entry)) || ((((|local_5| >= 1) && (|local_5| <= maxHistoryItems)) && (nthOr0_app__videos(local_5, 0, emptyHistoryItem) == entry)) && (|ProofLib.Filter((h: HistoryItem) => (h.id == entry.id), local_5)| == 1))))
{
}

lemma watchVideo_ensures(v: Videos, video: VideoItem, watchedAt: int, by_: VideoActor)
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysResultsAreValid(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysErrorKindMatchesSearchStatus(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysHistoryBoundedAndValid(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysHistoryHasNoDuplicates(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysWatchingIsValidAndInHistory(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysAVideoBehindEveryPlayback(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysEveryClipHasAnId(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysShowsWereAddedByFamily(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> alwaysNothingPlaysDuringACall(watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepStopWatchingPreservesDiscovery(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepWatchingPromotesToTopOfHistory(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepHistoryClearsOnlyByHer(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepPlayingOnlyWhenThePlayerSaysSo(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepEndScreenOnlyAfterTheEnd(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepWatchedOnlyOncePlayed(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
  ensures (inv(v) ==> canWatchVideo(v, video, watchedAt, by_) ==> stepCaptionsChangeOnlyByHer(v, "watchVideo", watchVideo(v, video, watchedAt, by_)))
{
  if inv(v) && canWatchVideo(v, video, watchedAt, by_) {
    var after := watchVideo(v, video, watchedAt, by_);
    var entry := toHistoryItem(video, watchedAt);
    HistoryView(v, entry, "");
    HistoryDistinct(v);
    var retained := ProofLib.Filter((h: HistoryItem) => (h.id != entry.id), v.history);
    ProofLib.FilterKeepsDistinctBy((h: HistoryItem) => (h.id != entry.id), v.history, (h: HistoryItem) => h.id);
    ProofLib.FilterSubset((h: HistoryItem) => (h.id != entry.id), v.history);
    forall y | y in retained
      ensures y in v.history && y.id != entry.id
    {
      ProofLib.FilterMember((h: HistoryItem) => (h.id != entry.id), v.history, y);
    }
    ProofLib.DistinctByConcat([entry], retained, (h: HistoryItem) => h.id);
    var combined := [entry] + retained;
    TakeAtMostFold((acc: seq<HistoryItem>, entry: HistoryItem) => (if (|acc| < maxHistoryItems) then (acc + [entry]) else acc), [], combined, maxHistoryItems);
    var take := if |combined| <= maxHistoryItems then |combined| else maxHistoryItems;
    assert after.history == combined[..take];
    assert |after.history| >= 1 && |after.history| <= maxHistoryItems;
    assert after.history[0] == entry;
    assert entry in after.history;
    forall h | h in after.history
      ensures validHistoryItem(h)
    {
      assert h in combined;
    }
    assert ProofLib.DistinctBy(after.history, (h: HistoryItem) => h.id);
    HistoryFromDistinct(after);
  }
}

lemma hydrateHistory_ensures(v: Videos, items: seq<HistoryItem>, by_: VideoActor)
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysResultsAreValid(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysErrorKindMatchesSearchStatus(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysHistoryBoundedAndValid(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysHistoryHasNoDuplicates(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysWatchingIsValidAndInHistory(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysAVideoBehindEveryPlayback(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysEveryClipHasAnId(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysShowsWereAddedByFamily(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> alwaysNothingPlaysDuringACall(hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepStopWatchingPreservesDiscovery(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepWatchingPromotesToTopOfHistory(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepHistoryClearsOnlyByHer(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepPlayingOnlyWhenThePlayerSaysSo(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepEndScreenOnlyAfterTheEnd(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepWatchedOnlyOncePlayed(v, "hydrateHistory", hydrateHistory(v, items, by_)))
  ensures (inv(v) ==> canHydrateHistory(v, items, by_) ==> stepCaptionsChangeOnlyByHer(v, "hydrateHistory", hydrateHistory(v, items, by_)))
{
  if inv(v) && canHydrateHistory(v, items, by_) {
    var after := hydrateHistory(v, items, by_);
    DedupeHistoryFold([], items);
    HistoryFromDistinct(after);
  }
}

lemma removeHistoryItem_ensures(v: Videos, id: string, by_: VideoActor)
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysResultsAreValid(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysErrorKindMatchesSearchStatus(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysHistoryBoundedAndValid(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysHistoryHasNoDuplicates(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysWatchingIsValidAndInHistory(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysAVideoBehindEveryPlayback(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysEveryClipHasAnId(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysShowsWereAddedByFamily(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> alwaysNothingPlaysDuringACall(removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepStopWatchingPreservesDiscovery(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepWatchingPromotesToTopOfHistory(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepHistoryClearsOnlyByHer(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepPlayingOnlyWhenThePlayerSaysSo(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepEndScreenOnlyAfterTheEnd(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepWatchedOnlyOncePlayed(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
  ensures (inv(v) ==> canRemoveHistoryItem(v, id, by_) ==> stepCaptionsChangeOnlyByHer(v, "removeHistoryItem", removeHistoryItem(v, id, by_)))
{
  if inv(v) && canRemoveHistoryItem(v, id, by_) {
    var after := removeHistoryItem(v, id, by_);
    HistoryView(v, emptyHistoryItem, id);
    HistoryDistinct(v);
    FilterLengthLe((h: HistoryItem) => (h.id != id), v.history);
    ProofLib.FilterSubset((h: HistoryItem) => (h.id != id), v.history);
    ProofLib.FilterKeepsDistinctBy((h: HistoryItem) => (h.id != id), v.history, (h: HistoryItem) => h.id);
    HistoryFromDistinct(after);
    if v.watching.Watching? {
      var h :| h in v.history && h.id == v.watching.id;
      ProofLib.FilterMember((h: HistoryItem) => (h.id != id), v.history, h);
      assert h in after.history;
    }
  }
}

lemma lawRecordHistoryPromotesAndBounds_ensures(history: seq<HistoryItem>, entry: HistoryItem)
  ensures (lawRecordHistoryPromotesAndBounds(history, entry) == true)
{
  if validHistoryItem(entry) {
    RecordLawView(history, entry);
    var retained := ProofLib.Filter((h: HistoryItem) => (h.id != entry.id), history);
    var combined := [entry] + retained;
    TakeAtMostFold((acc: seq<HistoryItem>, entry: HistoryItem) => (if (|acc| < maxHistoryItems) then (acc + [entry]) else acc), [], combined, maxHistoryItems);
    var updated := recordWatchedHistory(history, entry);
    var take := if |combined| <= maxHistoryItems then |combined| else maxHistoryItems;
    assert updated == combined[..take];
    assert |updated| >= 1 && |updated| <= maxHistoryItems;
    assert updated[0] == entry;
    forall j | 0 <= j < |updated| && j != 0
      ensures updated[j].id != entry.id
    {
      assert updated[j] == retained[j - 1];
      assert updated[j] in retained;
      ProofLib.FilterMember((h: HistoryItem) => (h.id != entry.id), history, updated[j]);
    }
    ProofLib.FilterOne((h: HistoryItem) => (h.id == entry.id), updated, 0);
  }
}
