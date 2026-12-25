lemma lawEveryPageHasTwoColumnsOfOneOrTwoCards_ensures(page: HomePage)
  ensures (lawEveryPageHasTwoColumnsOfOneOrTwoCards(page) == true)
{
  ColumnsUnrolled((c: HomeColumn) => (c.page == page));
  assert columnsOn(page) == ProofLib.Filter((c: HomeColumn) => (c.page == page), homeColumns);
}

lemma lawEachCardStandsOnOnePageAndOpensItsOwnApp_ensures(card: HomeCard, other: HomeCard)
  ensures (lawEachCardStandsOnOnePageAndOpensItsOwnApp(card, other) == true)
{
  EachCardBody(card, other);
  ColumnsUnrolled((c: HomeColumn) => (card in c.cards));
}

lemma lawThePagesFollowTheOwnersOrder_ensures(card: HomeCard)
  ensures (lawThePagesFollowTheOwnersOrder(card) == true)
{
  var f := (found: HomePage, c: HomeColumn) => (if (card in c.cards) then c.page else found);
  var a0 := HomePage.MainCards;
  assert homeColumns[0..] == homeColumns;
  assert Std.Collections.Seq.FoldLeft(f, a0, homeColumns[0..]) == Std.Collections.Seq.FoldLeft(f, f(a0, homeColumns[0]), homeColumns[1..]);
  var a1 := f(a0, homeColumns[0]);
  assert Std.Collections.Seq.FoldLeft(f, a1, homeColumns[1..]) == Std.Collections.Seq.FoldLeft(f, f(a1, homeColumns[1]), homeColumns[2..]);
  var a2 := f(a1, homeColumns[1]);
  assert Std.Collections.Seq.FoldLeft(f, a2, homeColumns[2..]) == Std.Collections.Seq.FoldLeft(f, f(a2, homeColumns[2]), homeColumns[3..]);
  var a3 := f(a2, homeColumns[2]);
  assert Std.Collections.Seq.FoldLeft(f, a3, homeColumns[3..]) == Std.Collections.Seq.FoldLeft(f, f(a3, homeColumns[3]), homeColumns[4..]);
  var a4 := f(a3, homeColumns[3]);
  assert Std.Collections.Seq.FoldLeft(f, a4, homeColumns[4..]) == Std.Collections.Seq.FoldLeft(f, f(a4, homeColumns[4]), homeColumns[5..]);
  var a5 := f(a4, homeColumns[4]);
  assert Std.Collections.Seq.FoldLeft(f, a5, homeColumns[5..]) == Std.Collections.Seq.FoldLeft(f, f(a5, homeColumns[5]), homeColumns[6..]);
  var a6 := f(a5, homeColumns[5]);
  assert Std.Collections.Seq.FoldLeft(f, a6, homeColumns[6..]) == Std.Collections.Seq.FoldLeft(f, f(a6, homeColumns[6]), homeColumns[7..]);
  var a7 := f(a6, homeColumns[6]);
  assert Std.Collections.Seq.FoldLeft(f, a7, homeColumns[7..]) == Std.Collections.Seq.FoldLeft(f, f(a7, homeColumns[7]), homeColumns[8..]);
  var a8 := f(a7, homeColumns[7]);
  assert Std.Collections.Seq.FoldLeft(f, a8, homeColumns[8..]) == Std.Collections.Seq.FoldLeft(f, f(a8, homeColumns[8]), homeColumns[9..]);
  var a9 := f(a8, homeColumns[8]);
  assert Std.Collections.Seq.FoldLeft(f, a9, homeColumns[9..]) == Std.Collections.Seq.FoldLeft(f, f(a9, homeColumns[9]), homeColumns[10..]);
  var a10 := f(a9, homeColumns[9]);
  assert pageOf(card) == a10;
  ColumnsUnrolled((c: HomeColumn) => (c.page == a10));
  assert columnsOn(a10) == ProofLib.Filter((c: HomeColumn) => (c.page == a10), homeColumns);
}

lemma EachCardBody(card: HomeCard, other: HomeCard)
  ensures lawEachCardStandsOnOnePageAndOpensItsOwnApp(card, other) == ((((|ProofLib.Filter((c: HomeColumn) => (card in c.cards), homeColumns)| == 1) && (!cardOpens(card).Home?)) && (!cardOpens(card).DeviceSettings?)) && (!((card != other)) || (cardOpens(card) != cardOpens(other))))
{
}

lemma ColumnStep(p: HomeColumn -> bool, k: int)
  requires 0 <= k < 10
  ensures ProofLib.Filter(p, homeColumns[k..]) == (if p(homeColumns[k]) then [homeColumns[k]] else []) + ProofLib.Filter(p, homeColumns[k + 1..])
{
  ProofLib.FilterCons(p, homeColumns[k..]);
  assert homeColumns[k..][1..] == homeColumns[k + 1..];
}

lemma ColumnsFromFive(p: HomeColumn -> bool)
  ensures ProofLib.Filter(p, homeColumns[5..]) == (if p(homeColumns[5]) then [homeColumns[5]] else []) + ((if p(homeColumns[6]) then [homeColumns[6]] else []) + ((if p(homeColumns[7]) then [homeColumns[7]] else []) + ((if p(homeColumns[8]) then [homeColumns[8]] else []) + ((if p(homeColumns[9]) then [homeColumns[9]] else [])))))
{
  ColumnStep(p, 5);
  ColumnStep(p, 6);
  ColumnStep(p, 7);
  ColumnStep(p, 8);
  ColumnStep(p, 9);
  ProofLib.FilterNil(p, homeColumns[10..]);
}

lemma ColumnsUnrolled(p: HomeColumn -> bool)
  ensures ProofLib.Filter(p, homeColumns) == (if p(homeColumns[0]) then [homeColumns[0]] else []) + ((if p(homeColumns[1]) then [homeColumns[1]] else []) + ((if p(homeColumns[2]) then [homeColumns[2]] else []) + ((if p(homeColumns[3]) then [homeColumns[3]] else []) + ((if p(homeColumns[4]) then [homeColumns[4]] else []) + ((if p(homeColumns[5]) then [homeColumns[5]] else []) + ((if p(homeColumns[6]) then [homeColumns[6]] else []) + ((if p(homeColumns[7]) then [homeColumns[7]] else []) + ((if p(homeColumns[8]) then [homeColumns[8]] else []) + ((if p(homeColumns[9]) then [homeColumns[9]] else []))))))))))
{
  assert homeColumns[0..] == homeColumns;
  ColumnStep(p, 0);
  ColumnStep(p, 1);
  ColumnStep(p, 2);
  ColumnStep(p, 3);
  ColumnStep(p, 4);
  ColumnsFromFive(p);
}

lemma HomeTrackFilterView(items: seq<app__shortcuts_Shortcut>, hasPasswords: bool, videoCallingEnabled: bool)
  ensures homeTrack(items, hasPasswords, videoCallingEnabled) ==
    ProofLib.Filter(
      (panel: HomePanel) => (videoCallingEnabled || (!panel.page.VideoPage?)),
      Std.Collections.Seq.FoldLeft(
        (track: seq<HomePanel>, slot: app__shortcuts_HomeSlot) => (track + [HomePanel(pageForColumn(slot, |track|), slot)]),
        [],
        app__shortcuts_homeSlots(items, hasPasswords)
      )
    )
{
}

lemma DefaultClusterSlotsFold(acc: app__shortcuts_ClusterSlotAcc, groups: seq<seq<app__shortcuts_Shortcut>>)
  requires forall sl :: sl in acc.slots ==> sl.ShortcutClusterSlot?
  ensures var res := Std.Collections.Seq.FoldLeft((acc: app__shortcuts_ClusterSlotAcc, group: seq<app__shortcuts_Shortcut>) => app__shortcuts_ClusterSlotAcc((acc.slots + [ShortcutClusterSlot(acc.nextIndex, group)]), (acc.nextIndex + 1)), acc, groups);
    |res.slots| == |acc.slots| + |groups| &&
    (forall sl :: sl in res.slots ==> sl.ShortcutClusterSlot?)
  decreases |groups|
{
  if |groups| > 0 {
    var nextAcc := app__shortcuts_ClusterSlotAcc(acc.slots + [ShortcutClusterSlot(acc.nextIndex, groups[0])], acc.nextIndex + 1);
    DefaultClusterSlotsFold(nextAcc, groups[1..]);
  }
}

lemma PanelsFoldLen(acc: seq<HomePanel>, slots: seq<app__shortcuts_HomeSlot>)
  ensures var res := Std.Collections.Seq.FoldLeft((track: seq<HomePanel>, slot: app__shortcuts_HomeSlot) => (track + [HomePanel(pageForColumn(slot, |track|), slot)]), acc, slots);
    |res| == |acc| + |slots| &&
    (forall i :: 0 <= i < |acc| ==> res[i] == acc[i]) &&
    (forall i :: 0 <= i < |slots| ==> res[|acc| + i].slot == slots[i] && res[|acc| + i].page == pageForColumn(slots[i], |acc| + i))
  decreases |slots|
{
  if |slots| > 0 {
    var nextAcc := acc + [HomePanel(pageForColumn(slots[0], |acc|), slots[0])];
    PanelsFoldLen(nextAcc, slots[1..]);
  }
}

lemma FilterNonVideoCount(panels: seq<HomePanel>, videoCallingEnabled: bool)
  requires |panels| == 9
  requires panels[2].page.VideoPage?
  requires forall i :: 0 <= i < 9 && i != 2 ==> !panels[i].page.VideoPage?
  ensures |ProofLib.Filter((panel: HomePanel) => (videoCallingEnabled || (!panel.page.VideoPage?)), panels)| == (if videoCallingEnabled then 9 else 8)
{
  var p := (panel: HomePanel) => (videoCallingEnabled || (!panel.page.VideoPage?));
  assert panels[0..] == panels;
  ProofLib.FilterCons(p, panels[0..]); assert panels[0..][1..] == panels[1..];
  ProofLib.FilterCons(p, panels[1..]); assert panels[1..][1..] == panels[2..];
  ProofLib.FilterCons(p, panels[2..]); assert panels[2..][1..] == panels[3..];
  ProofLib.FilterCons(p, panels[3..]); assert panels[3..][1..] == panels[4..];
  ProofLib.FilterCons(p, panels[4..]); assert panels[4..][1..] == panels[5..];
  ProofLib.FilterCons(p, panels[5..]); assert panels[5..][1..] == panels[6..];
  ProofLib.FilterCons(p, panels[6..]); assert panels[6..][1..] == panels[7..];
  ProofLib.FilterCons(p, panels[7..]); assert panels[7..][1..] == panels[8..];
  ProofLib.FilterCons(p, panels[8..]); assert panels[8..][1..] == panels[9..];
  ProofLib.FilterNil(p, panels[9..]);
}

lemma lawHomeTrackStopCountMatchesPrototype_ensures(videoCallingEnabled: bool)
  ensures (lawHomeTrackStopCountMatchesPrototype(videoCallingEnabled) == true)
{
  app__shortcuts_lawChunkingHasNoEmptyClusters_ensures(app__shortcuts_defaultShortcuts);
  var groups := app__shortcuts_chunkShortcuts(app__shortcuts_defaultShortcuts);
  assert |app__shortcuts_defaultShortcuts| == 8;
  assert |groups| == 2;
  DefaultClusterSlotsFold(app__shortcuts_ClusterSlotAcc([], 0), groups);
  var slots := app__shortcuts_homeSlots(app__shortcuts_defaultShortcuts, true);
  assert |slots| == 9;
  assert slots[0].CalendarSlot?;
  assert slots[1].EmailInternetSlot?;
  assert slots[2].VideoCallingSlot?;
  assert slots[3].RemindersSlot?;
  assert slots[4].PhotosSlot?;
  assert slots[5].ShortcutClusterSlot?;
  assert slots[6].ShortcutClusterSlot?;
  assert slots[7].DocumentsSlot?;
  assert slots[8].PasswordsSlot?;
  PanelsFoldLen([], slots);
  var panels := Std.Collections.Seq.FoldLeft((track: seq<HomePanel>, slot: app__shortcuts_HomeSlot) => (track + [HomePanel(pageForColumn(slot, |track|), slot)]), [], slots);
  assert |panels| == 9;
  assert panels[2].page.VideoPage?;
  forall i | 0 <= i < 9 && i != 2
    ensures !panels[i].page.VideoPage?
  {
    assert panels[i].page == pageForColumn(slots[i], i);
  }
  HomeTrackFilterView(app__shortcuts_defaultShortcuts, true, videoCallingEnabled);
  FilterNonVideoCount(panels, videoCallingEnabled);
}
