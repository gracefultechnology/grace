lemma ChunkFold(acc: ChunkAcc, items: seq<Shortcut>)
  requires 0 <= |acc.current| < quarterClusterSize
  requires forall g :: g in acc.full ==> 1 <= |g| <= quarterClusterSize
  ensures var res := Std.Collections.Seq.FoldLeft((acc: ChunkAcc, entry: Shortcut) => (if ((|acc.current| + 1) == quarterClusterSize) then ChunkAcc((acc.full + [(acc.current + [entry])]), []) else acc.(current := (acc.current + [entry]))), acc, items);
    0 <= |res.current| < quarterClusterSize &&
    (forall g :: g in res.full ==> 1 <= |g| <= quarterClusterSize) &&
    |res.full| * quarterClusterSize + |res.current| == |acc.full| * quarterClusterSize + |acc.current| + |items|
  decreases |items|
{
  if |items| > 0 {
    var entry := items[0];
    var nextAcc := if (|acc.current| + 1) == quarterClusterSize
      then ChunkAcc(acc.full + [acc.current + [entry]], [])
      else acc.(current := acc.current + [entry]);
    ChunkFold(nextAcc, items[1..]);
  }
}

lemma ClusterSlotsFold(acc: ClusterSlotAcc, groups: seq<seq<Shortcut>>)
  requires forall sl :: sl in acc.slots ==> sl.ShortcutClusterSlot?
  ensures var res := Std.Collections.Seq.FoldLeft((acc: ClusterSlotAcc, group: seq<Shortcut>) => ClusterSlotAcc((acc.slots + [ShortcutClusterSlot(acc.nextIndex, group)]), (acc.nextIndex + 1)), acc, groups);
    |res.slots| == |acc.slots| + |groups| &&
    (forall sl :: sl in res.slots ==> sl.ShortcutClusterSlot?)
  decreases |groups|
{
  if |groups| > 0 {
    var nextAcc := ClusterSlotAcc(acc.slots + [ShortcutClusterSlot(acc.nextIndex, groups[0])], acc.nextIndex + 1);
    ClusterSlotsFold(nextAcc, groups[1..]);
  }
}

lemma PairPagesFold(acc: PagePairAcc, slots: seq<HomeSlot>)
  ensures var res := Std.Collections.Seq.FoldLeft((acc: PagePairAcc, slot: HomeSlot) => (if acc.hasPending then PagePairAcc((acc.pages + [ReflowPage(|acc.pages|, acc.pending, true, slot)]), false, PasswordsSlot) else acc.(hasPending := true, pending := slot)), acc, slots);
    |res.pages| * 2 + (if res.hasPending then 1 else 0) == |acc.pages| * 2 + (if acc.hasPending then 1 else 0) + |slots| &&
    |acc.pages| <= |res.pages| &&
    (forall i :: 0 <= i < |acc.pages| ==> res.pages[i] == acc.pages[i])
  decreases |slots|
{
  if |slots| > 0 {
    var slot := slots[0];
    var nextAcc := if acc.hasPending
      then PagePairAcc(acc.pages + [ReflowPage(|acc.pages|, acc.pending, true, slot)], false, PasswordsSlot)
      else acc.(hasPending := true, pending := slot);
    PairPagesFold(nextAcc, slots[1..]);
  }
}

lemma lawChunkingHasNoEmptyClusters_ensures(items: seq<Shortcut>)
  ensures (lawChunkingHasNoEmptyClusters(items) == true)
{
  ChunkFold(ChunkAcc([], []), items);
}

lemma lawNonEmptyClustersShowShortcutsHeaderAndEdit_ensures(items: seq<Shortcut>)
  ensures (lawNonEmptyClustersShowShortcutsHeaderAndEdit(items) == true)
{
  lawChunkingHasNoEmptyClusters_ensures(items);
}

lemma lawHomePagesStartWithFixedCoreAndHaveNoEmptyPages_ensures(items: seq<Shortcut>, hasPasswords: bool)
  ensures (lawHomePagesStartWithFixedCoreAndHaveNoEmptyPages(items, hasPasswords) == true)
{
  lawChunkingHasNoEmptyClusters_ensures(items);
  ClusterSlotsFold(ClusterSlotAcc([], 0), chunkShortcuts(items));
  var slots := homeSlots(items, hasPasswords);
  assert |slots| == homeColumnCount(|items|, hasPasswords);
  assert slots[0] == CalendarSlot;
  assert slots[1] == EmailInternetSlot;
  assert slots[2] == VideoCallingSlot;
  assert slots[3] == RemindersSlot;
  var f := (acc: PagePairAcc, slot: HomeSlot) => (if acc.hasPending then PagePairAcc((acc.pages + [ReflowPage(|acc.pages|, acc.pending, true, slot)]), false, PasswordsSlot) else acc.(hasPending := true, pending := slot));
  var a0 := PagePairAcc([], false, PasswordsSlot);
  assert slots[0..] == slots;
  assert Std.Collections.Seq.FoldLeft(f, a0, slots[0..]) == Std.Collections.Seq.FoldLeft(f, f(a0, slots[0]), slots[1..]);
  var a1 := f(a0, slots[0]);
  assert Std.Collections.Seq.FoldLeft(f, a1, slots[1..]) == Std.Collections.Seq.FoldLeft(f, f(a1, slots[1]), slots[2..]);
  var a2 := f(a1, slots[1]);
  assert Std.Collections.Seq.FoldLeft(f, a2, slots[2..]) == Std.Collections.Seq.FoldLeft(f, f(a2, slots[2]), slots[3..]);
  var a3 := f(a2, slots[2]);
  assert Std.Collections.Seq.FoldLeft(f, a3, slots[3..]) == Std.Collections.Seq.FoldLeft(f, f(a3, slots[3]), slots[4..]);
  var a4 := f(a3, slots[3]);
  assert a4.pages == [ReflowPage(0, CalendarSlot, true, EmailInternetSlot), ReflowPage(1, VideoCallingSlot, true, RemindersSlot)];
  assert !a4.hasPending;
  PairPagesFold(a4, slots[4..]);
}

lemma ShortcutsView(st: Shortcuts, id: string)
  ensures alwaysShortcutIdsAndDomainsUnique(st) == !((exists s :: s in st.items && !(((|ProofLib.Filter((other: Shortcut) => (other.id == s.id), st.items)| == 1) && (|ProofLib.Filter((other: Shortcut) => (other.domain == s.domain), st.items)| == 1)))))
  ensures removeShortcut(st, id, ShortcutPerson).items == ProofLib.Filter((s: Shortcut) => (s.id != id), st.items)
  ensures missingDefaults(st.items) == ProofLib.Filter((d: Shortcut) => !((exists s :: s in st.items && ((s.id == d.id) || (s.domain == d.domain)))), defaultShortcuts)
{
}

lemma ShortcutsDistinct(st: Shortcuts)
  requires alwaysShortcutIdsAndDomainsUnique(st)
  ensures ProofLib.DistinctBy(st.items, (s: Shortcut) => s.id)
  ensures ProofLib.DistinctBy(st.items, (s: Shortcut) => s.domain)
{
  ShortcutsView(st, "");
  forall i, j | 0 <= i < |st.items| && 0 <= j < |st.items| && i != j
    ensures st.items[i].id != st.items[j].id && st.items[i].domain != st.items[j].domain
  {
    var s := st.items[i];
    assert s in st.items;
    assert |ProofLib.Filter((other: Shortcut) => (other.id == s.id), st.items)| == 1;
    assert |ProofLib.Filter((other: Shortcut) => (other.domain == s.domain), st.items)| == 1;
    if st.items[j].id == s.id {
      ProofLib.FilterTwo((other: Shortcut) => (other.id == s.id), st.items, i, j);
    }
    if st.items[j].domain == s.domain {
      ProofLib.FilterTwo((other: Shortcut) => (other.domain == s.domain), st.items, i, j);
    }
  }
}

lemma ShortcutsFromDistinct(st: Shortcuts)
  requires ProofLib.DistinctBy(st.items, (s: Shortcut) => s.id)
  requires ProofLib.DistinctBy(st.items, (s: Shortcut) => s.domain)
  ensures alwaysShortcutIdsAndDomainsUnique(st)
{
  ShortcutsView(st, "");
  forall s | s in st.items
    ensures |ProofLib.Filter((other: Shortcut) => (other.id == s.id), st.items)| == 1 && |ProofLib.Filter((other: Shortcut) => (other.domain == s.domain), st.items)| == 1
  {
    var i :| 0 <= i < |st.items| && st.items[i] == s;
    ProofLib.FilterOne((other: Shortcut) => (other.id == s.id), st.items, i);
    ProofLib.FilterOne((other: Shortcut) => (other.domain == s.domain), st.items, i);
  }
}

lemma FilterRemoveByIdLen(xs: seq<Shortcut>, id: string)
  requires ProofLib.DistinctBy(xs, (s: Shortcut) => s.id)
  ensures (exists s :: s in xs && s.id == id) ==> |ProofLib.Filter((s: Shortcut) => (s.id != id), xs)| == |xs| - 1
  ensures !(exists s :: s in xs && s.id == id) ==> |ProofLib.Filter((s: Shortcut) => (s.id != id), xs)| == |xs|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil((s: Shortcut) => (s.id != id), xs);
  } else {
    ProofLib.FilterCons((s: Shortcut) => (s.id != id), xs);
    assert ProofLib.DistinctBy(xs[1..], (s: Shortcut) => s.id) by {
      forall i, j | 0 <= i < |xs[1..]| && 0 <= j < |xs[1..]| && i != j
        ensures xs[1..][i].id != xs[1..][j].id
      {
        assert xs[1..][i] == xs[i + 1] && xs[1..][j] == xs[j + 1];
      }
    }
    FilterRemoveByIdLen(xs[1..], id);
    if xs[0].id == id {
      assert !(exists s :: s in xs[1..] && s.id == id) by {
        forall i | 0 <= i < |xs[1..]|
          ensures xs[1..][i].id != id
        {
          assert xs[1..][i] == xs[i + 1];
        }
      }
    }
  }
}

lemma DedupeFold(acc: seq<Shortcut>, items: seq<Shortcut>)
  requires |acc| <= maxShortcuts
  requires forall s :: s in acc ==> validShortcut(s)
  requires ProofLib.DistinctBy(acc, (s: Shortcut) => s.id)
  requires ProofLib.DistinctBy(acc, (s: Shortcut) => s.domain)
  ensures var res := Std.Collections.Seq.FoldLeft((acc: seq<Shortcut>, entry: Shortcut) => (if (((|acc| < maxShortcuts) && validShortcut(entry)) && !((exists s :: s in acc && ((s.id == entry.id) || (s.domain == entry.domain))))) then (acc + [entry]) else acc), acc, items);
    |acc| <= |res| <= maxShortcuts &&
    (forall s :: s in res ==> validShortcut(s)) &&
    ProofLib.DistinctBy(res, (s: Shortcut) => s.id) &&
    ProofLib.DistinctBy(res, (s: Shortcut) => s.domain) &&
    (forall s :: s in acc ==> s in res)
  decreases |items|
{
  if |items| > 0 {
    var entry := items[0];
    var nextAcc := if (((|acc| < maxShortcuts) && validShortcut(entry)) && !((exists s :: s in acc && ((s.id == entry.id) || (s.domain == entry.domain))))) then (acc + [entry]) else acc;
    if nextAcc == acc + [entry] {
      assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.id) by {
        forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
          ensures nextAcc[i].id != nextAcc[j].id
        {
          if i < |acc| && j == |acc| { assert nextAcc[i] in acc; }
          else if j < |acc| && i == |acc| { assert nextAcc[j] in acc; }
        }
      }
      assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.domain) by {
        forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
          ensures nextAcc[i].domain != nextAcc[j].domain
        {
          if i < |acc| && j == |acc| { assert nextAcc[i] in acc; }
          else if j < |acc| && i == |acc| { assert nextAcc[j] in acc; }
        }
      }
    }
    DedupeFold(nextAcc, items[1..]);
  }
}

lemma DedupePrefixAndGrow(acc: seq<Shortcut>, prefix: seq<Shortcut>, suffix: seq<Shortcut>)
  requires |acc| + |prefix| < maxShortcuts
  requires |suffix| > 0
  requires validShortcut(suffix[0])
  requires !(exists s :: s in (acc + prefix) && ((s.id == suffix[0].id) || (s.domain == suffix[0].domain)))
  requires forall s :: s in acc ==> validShortcut(s)
  requires forall s :: s in prefix ==> validShortcut(s)
  requires ProofLib.DistinctBy(acc + prefix, (s: Shortcut) => s.id)
  requires ProofLib.DistinctBy(acc + prefix, (s: Shortcut) => s.domain)
  ensures var res := Std.Collections.Seq.FoldLeft((acc: seq<Shortcut>, entry: Shortcut) => (if (((|acc| < maxShortcuts) && validShortcut(entry)) && !((exists s :: s in acc && ((s.id == entry.id) || (s.domain == entry.domain))))) then (acc + [entry]) else acc), acc, prefix + suffix);
    |res| > |acc| + |prefix| &&
    (forall s :: s in prefix ==> s in res)
  decreases |prefix|
{
  if |prefix| == 0 {
    assert prefix + suffix == suffix;
    var first := suffix[0];
    var nextAcc := acc + [first];
    assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.id) by {
      forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
        ensures nextAcc[i].id != nextAcc[j].id
      {
        if i < |acc| && j == |acc| { assert acc[i] in (acc + prefix); }
        else if j < |acc| && i == |acc| { assert acc[j] in (acc + prefix); }
        else { assert (acc + prefix)[i] == acc[i] && (acc + prefix)[j] == acc[j]; }
      }
    }
    assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.domain) by {
      forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
        ensures nextAcc[i].domain != nextAcc[j].domain
      {
        if i < |acc| && j == |acc| { assert acc[i] in (acc + prefix); }
        else if j < |acc| && i == |acc| { assert acc[j] in (acc + prefix); }
        else { assert (acc + prefix)[i] == acc[i] && (acc + prefix)[j] == acc[j]; }
      }
    }
    DedupeFold(nextAcc, suffix[1..]);
  } else {
    var entry := prefix[0];
    assert (prefix + suffix)[0] == entry;
    assert (prefix + suffix)[1..] == prefix[1..] + suffix;
    assert !(exists s :: s in acc && ((s.id == entry.id) || (s.domain == entry.domain))) by {
      forall i | 0 <= i < |acc|
        ensures acc[i].id != entry.id && acc[i].domain != entry.domain
      {
        assert (acc + prefix)[i] == acc[i];
        assert (acc + prefix)[|acc|] == entry;
      }
    }
    var nextAcc := acc + [entry];
    assert nextAcc + prefix[1..] == acc + prefix;
    assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.id) by {
      forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
        ensures nextAcc[i].id != nextAcc[j].id
      {
        assert (acc + prefix)[i] == nextAcc[i] && (acc + prefix)[j] == nextAcc[j];
      }
    }
    assert ProofLib.DistinctBy(nextAcc, (s: Shortcut) => s.domain) by {
      forall i, j | 0 <= i < |nextAcc| && 0 <= j < |nextAcc| && i != j
        ensures nextAcc[i].domain != nextAcc[j].domain
      {
        assert (acc + prefix)[i] == nextAcc[i] && (acc + prefix)[j] == nextAcc[j];
      }
    }
    DedupeFold(nextAcc, prefix[1..] + suffix);
    DedupePrefixAndGrow(nextAcc, prefix[1..], suffix);
  }
}

lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  var st := initialHolds();
  assert ProofLib.DistinctBy(st.items, (s: Shortcut) => s.id);
  assert ProofLib.DistinctBy(st.items, (s: Shortcut) => s.domain);
  ShortcutsFromDistinct(st);
  lawChunkingHasNoEmptyClusters_ensures(st.items);
}

lemma addShortcut_ensures(st: Shortcuts, id: string, title: string, subtitle: string, url: string, domain: string, previewDataUrl: string, faviconDataUrl: string, urlAllowed: bool, by_: ShortcutActor)
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> alwaysShortcutsValidAndBounded(addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> alwaysShortcutIdsAndDomainsUnique(addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> alwaysHomePageInBounds(addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> alwaysClustersAreNonEmptyAndBounded(addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> stepEditKeepsDestinations(st, "addShortcut", addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> stepRemovePreservesRemainingShortcuts(st, "addShortcut", addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
  ensures (inv(st) ==> canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) ==> stepRestoreKeepsCustomShortcuts(st, "addShortcut", addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_)))
{
  if inv(st) && canAddShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_) {
    var after := addShortcut(st, id, title, subtitle, url, domain, previewDataUrl, faviconDataUrl, urlAllowed, by_);
    ShortcutsDistinct(st);
    var added := Shortcut(id, title, subtitle, url, domain, CustomShortcut, previewDataUrl, faviconDataUrl);
    ProofLib.DistinctByConcat(st.items, [added], (s: Shortcut) => s.id);
    ProofLib.DistinctByConcat(st.items, [added], (s: Shortcut) => s.domain);
    ShortcutsFromDistinct(after);
    lawChunkingHasNoEmptyClusters_ensures(after.items);
  }
}

lemma removeShortcut_ensures(st: Shortcuts, id: string, by_: ShortcutActor)
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> alwaysShortcutsValidAndBounded(removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> alwaysShortcutIdsAndDomainsUnique(removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> alwaysHomePageInBounds(removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> alwaysClustersAreNonEmptyAndBounded(removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> stepEditKeepsDestinations(st, "removeShortcut", removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> stepRemovePreservesRemainingShortcuts(st, "removeShortcut", removeShortcut(st, id, by_)))
  ensures (inv(st) ==> canRemoveShortcut(st, id, by_) ==> stepRestoreKeepsCustomShortcuts(st, "removeShortcut", removeShortcut(st, id, by_)))
{
  if inv(st) && canRemoveShortcut(st, id, by_) {
    var after := removeShortcut(st, id, by_);
    ShortcutsView(st, id);
    ShortcutsDistinct(st);
    FilterRemoveByIdLen(st.items, id);
    ProofLib.FilterSubset((s: Shortcut) => (s.id != id), st.items);
    ProofLib.FilterKeepsDistinctBy((s: Shortcut) => (s.id != id), st.items, (s: Shortcut) => s.id);
    ProofLib.FilterKeepsDistinctBy((s: Shortcut) => (s.id != id), st.items, (s: Shortcut) => s.domain);
    ShortcutsFromDistinct(after);
    lawChunkingHasNoEmptyClusters_ensures(after.items);
  }
}

lemma restoreDefaultShortcuts_ensures(st: Shortcuts, by_: ShortcutActor)
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> alwaysShortcutsValidAndBounded(restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> alwaysShortcutIdsAndDomainsUnique(restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> alwaysHomePageInBounds(restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> alwaysClustersAreNonEmptyAndBounded(restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> stepEditKeepsDestinations(st, "restoreDefaultShortcuts", restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> stepRemovePreservesRemainingShortcuts(st, "restoreDefaultShortcuts", restoreDefaultShortcuts(st, by_)))
  ensures (inv(st) ==> canRestoreDefaultShortcuts(st, by_) ==> stepRestoreKeepsCustomShortcuts(st, "restoreDefaultShortcuts", restoreDefaultShortcuts(st, by_)))
{
  if inv(st) && canRestoreDefaultShortcuts(st, by_) {
    var after := restoreDefaultShortcuts(st, by_);
    ShortcutsView(st, "");
    ShortcutsDistinct(st);
    var suffix := missingDefaults(st.items);
    assert suffix[0] in suffix;
    ProofLib.FilterMember((d: Shortcut) => !((exists s :: s in st.items && ((s.id == d.id) || (s.domain == d.domain)))), defaultShortcuts, suffix[0]);
    assert suffix[0] in defaultShortcuts;
    assert validShortcut(suffix[0]);
    DedupeFold([], st.items + suffix);
    DedupePrefixAndGrow([], st.items, suffix);
    ShortcutsFromDistinct(after);
    lawChunkingHasNoEmptyClusters_ensures(after.items);
  }
}

lemma hydrateShortcuts_ensures(st: Shortcuts, items: seq<Shortcut>, by_: ShortcutActor)
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> alwaysShortcutsValidAndBounded(hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> alwaysShortcutIdsAndDomainsUnique(hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> alwaysHomePageInBounds(hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> alwaysClustersAreNonEmptyAndBounded(hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> stepEditKeepsDestinations(st, "hydrateShortcuts", hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> stepRemovePreservesRemainingShortcuts(st, "hydrateShortcuts", hydrateShortcuts(st, items, by_)))
  ensures (inv(st) ==> canHydrateShortcuts(st, items, by_) ==> stepRestoreKeepsCustomShortcuts(st, "hydrateShortcuts", hydrateShortcuts(st, items, by_)))
{
  if inv(st) && canHydrateShortcuts(st, items, by_) {
    var after := hydrateShortcuts(st, items, by_);
    DedupeFold([], items);
    ShortcutsFromDistinct(after);
    lawChunkingHasNoEmptyClusters_ensures(after.items);
  }
}

lemma editShortcut_ensures(st: Shortcuts, id: string, title: string, subtitle: string, by_: ShortcutActor)
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> alwaysShortcutsValidAndBounded(editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> alwaysShortcutIdsAndDomainsUnique(editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> alwaysHomePageInBounds(editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> alwaysClustersAreNonEmptyAndBounded(editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> stepEditKeepsDestinations(st, "editShortcut", editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> stepRemovePreservesRemainingShortcuts(st, "editShortcut", editShortcut(st, id, title, subtitle, by_)))
  ensures (inv(st) ==> canEditShortcut(st, id, title, subtitle, by_) ==> stepRestoreKeepsCustomShortcuts(st, "editShortcut", editShortcut(st, id, title, subtitle, by_)))
{
  if inv(st) && canEditShortcut(st, id, title, subtitle, by_) {
    var after := editShortcut(st, id, title, subtitle, by_);
    ShortcutsDistinct(st);
    forall i, j | 0 <= i < |after.items| && 0 <= j < |after.items| && i != j
      ensures after.items[i].id != after.items[j].id && after.items[i].domain != after.items[j].domain
    {
      assert st.items[i].id != st.items[j].id && st.items[i].domain != st.items[j].domain;
      assert after.items[i].id == st.items[i].id && after.items[i].domain == st.items[i].domain;
      assert after.items[j].id == st.items[j].id && after.items[j].domain == st.items[j].domain;
    }
    ShortcutsFromDistinct(after);
    lawChunkingHasNoEmptyClusters_ensures(after.items);
  }
}

lemma lawAllEightSitesOpenOnlyAtThePersonsRequest_ensures(by_: ShortcutActor)
  ensures (lawAllEightSitesOpenOnlyAtThePersonsRequest(by_) == true)
{
  initialHolds_ensures();
  ShortcutsView(initial, "");
  forall site | site in defaultShortcuts
    ensures canOpenShortcut(initial, site.id, by_) == by_.ShortcutPerson? &&
      (canOpenShortcut(initial, site.id, by_) ==> openShortcut(initial, site.id, by_).lastOpenedUrl == site.url && openShortcut(initial, site.id, by_).items == initial.items)
  {
    assert site in initial.items;
    assert validShortcut(site);
    var candidates := ProofLib.Filter((s: Shortcut) => s.id == site.id, initial.items);
    assert |candidates| == 1;
    ProofLib.FilterMember((s: Shortcut) => s.id == site.id, initial.items, site);
    assert site in candidates;
    assert candidates[0] == site;
    assert findShortcut(initial.items, site.id) == site;
  }
}
