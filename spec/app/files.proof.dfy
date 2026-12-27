lemma CatalogFilterView(entries: seq<SavedFile>)
  ensures validCatalog(entries) == (forall f :: f in entries ==>
    validFile(f) && |ProofLib.Filter((g: SavedFile) => (g.id == f.id), entries)| == 1 &&
    |ProofLib.Filter((g: SavedFile) => sameSource(f, g), entries)| == 1)
{
}

lemma CatalogDistinct(entries: seq<SavedFile>)
  requires validCatalog(entries)
  ensures ProofLib.DistinctBy(entries, (f: SavedFile) => f.id)
  ensures ProofLib.DistinctBy(entries, (f: SavedFile) => (f.origin, f.account, f.container, f.sourceRef))
  ensures forall f :: f in entries ==> validFile(f)
{
  CatalogFilterView(entries);
  forall i, j | 0 <= i < |entries| && 0 <= j < |entries| && i != j
    ensures entries[i].id != entries[j].id
    ensures (entries[i].origin, entries[i].account, entries[i].container, entries[i].sourceRef) !=
      (entries[j].origin, entries[j].account, entries[j].container, entries[j].sourceRef)
  {
    var f := entries[i];
    ProofLib.FilterCountOneIffUnique((g: SavedFile) => (g.id == f.id), entries, (g: SavedFile) => g.id, i);
    ProofLib.FilterCountOneIffUnique((g: SavedFile) => sameSource(f, g), entries,
      (g: SavedFile) => (g.origin, g.account, g.container, g.sourceRef), i);
  }
}

lemma DistinctCatalog(entries: seq<SavedFile>)
  requires ProofLib.DistinctBy(entries, (f: SavedFile) => f.id)
  requires ProofLib.DistinctBy(entries, (f: SavedFile) => (f.origin, f.account, f.container, f.sourceRef))
  requires forall f :: f in entries ==> validFile(f)
  ensures validCatalog(entries)
{
  CatalogFilterView(entries);
  forall f | f in entries
    ensures validFile(f) && |ProofLib.Filter((g: SavedFile) => (g.id == f.id), entries)| == 1 &&
      |ProofLib.Filter((g: SavedFile) => sameSource(f, g), entries)| == 1
  {
    var i :| 0 <= i < |entries| && entries[i] == f;
    ProofLib.FilterOne((g: SavedFile) => (g.id == f.id), entries, i);
    ProofLib.FilterOne((g: SavedFile) => sameSource(f, g), entries, i);
  }
}

lemma FilteredCatalog(entries: seq<SavedFile>, keep: SavedFile -> bool)
  requires validCatalog(entries)
  ensures validCatalog(ProofLib.Filter(keep, entries))
{
  CatalogDistinct(entries);
  ProofLib.FilterKeepsDistinctBy(keep, entries, (f: SavedFile) => f.id);
  ProofLib.FilterKeepsDistinctBy(keep, entries, (f: SavedFile) => (f.origin, f.account, f.container, f.sourceRef));
  ProofLib.FilterSubset(keep, entries);
  DistinctCatalog(ProofLib.Filter(keep, entries));
}

lemma FilesFilterView(f: Files, id: string)
  ensures photos(f) == ProofLib.Filter((e: SavedFile) => e.kind.Photo?, f.entries)
  ensures fileAt(f, id) == (if |ProofLib.Filter((e: SavedFile) => (e.id == id), f.entries)| > 0 then
    ProofLib.Filter((e: SavedFile) => (e.id == id), f.entries)[0] else emptyFile)
  ensures mergeFiles(f.entries, f.pendingFiles) ==
    ProofLib.Filter((a: SavedFile) => !((exists b :: b in f.entries && (b.id == a.id))), f.pendingFiles) + f.entries
{
}

lemma FileLookup(f: Files, file: SavedFile)
  requires validCatalog(f.entries) && file in f.entries
  ensures hasFile(f, file.id) && fileAt(f, file.id) == file
{
  FilesFilterView(f, file.id);
  CatalogDistinct(f.entries);
  var selected := ProofLib.Filter((e: SavedFile) => (e.id == file.id), f.entries);
  ProofLib.FilterMember((e: SavedFile) => (e.id == file.id), f.entries, file);
  ProofLib.FilterMember((e: SavedFile) => (e.id == file.id), f.entries, selected[0]);
  var i :| 0 <= i < |f.entries| && f.entries[i] == file;
  var j :| 0 <= j < |f.entries| && f.entries[j] == selected[0];
  assert i == j;
}

lemma MergeCatalog(f: Files)
  requires validCatalog(f.entries) && validCatalog(f.pendingFiles) && compatibleImport(f, f.pendingFiles)
  ensures validCatalog(mergeFiles(f.entries, f.pendingFiles))
  ensures forall file :: file in f.entries ==> file in mergeFiles(f.entries, f.pendingFiles)
{
  FilesFilterView(f, "");
  CatalogDistinct(f.entries);
  CatalogDistinct(f.pendingFiles);
  var added := ProofLib.Filter((a: SavedFile) => !((exists b :: b in f.entries && (b.id == a.id))), f.pendingFiles);
  FilteredCatalog(f.pendingFiles, (a: SavedFile) => !((exists b :: b in f.entries && (b.id == a.id))));
  CatalogDistinct(added);
  forall a, b | a in added && b in f.entries
    ensures a.id != b.id
    ensures (a.origin, a.account, a.container, a.sourceRef) != (b.origin, b.account, b.container, b.sourceRef)
  {
    ProofLib.FilterMember((a: SavedFile) => !((exists b :: b in f.entries && (b.id == a.id))), f.pendingFiles, a);
    assert a in f.pendingFiles && a.id != b.id;
    if sameSource(a, b) { assert sameAsset(a, b); }
  }
  ProofLib.DistinctByConcat(added, f.entries, (f: SavedFile) => f.id);
  ProofLib.DistinctByConcat(added, f.entries, (f: SavedFile) => (f.origin, f.account, f.container, f.sourceRef));
  DistinctCatalog(added + f.entries);
}

lemma PlacedByDateView(sorted: seq<SavedFile>, e: SavedFile)
  ensures placedByDate(sorted, e) ==
    (ProofLib.Filter((s: SavedFile) => (s.savedAt >= e.savedAt), sorted) + [e]) + ProofLib.Filter((s: SavedFile) => (s.savedAt < e.savedAt), sorted)
{
}

lemma FilterStaysNewestFirst(p: SavedFile -> bool, xs: seq<SavedFile>)
  requires forall i, j :: 0 <= i < j < |xs| ==> xs[i].savedAt >= xs[j].savedAt
  ensures forall i, j :: 0 <= i < j < |ProofLib.Filter(p, xs)| ==> ProofLib.Filter(p, xs)[i].savedAt >= ProofLib.Filter(p, xs)[j].savedAt
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
  } else {
    ProofLib.FilterCons(p, xs);
    FilterStaysNewestFirst(p, xs[1..]);
    var kept := ProofLib.Filter(p, xs);
    var later := ProofLib.Filter(p, xs[1..]);
    forall i, j | 0 <= i < j < |kept|
      ensures kept[i].savedAt >= kept[j].savedAt
    {
      if p(xs[0]) {
        assert kept[j] == later[j - 1];
        if i > 0 {
          assert kept[i] == later[i - 1];
        } else {
          ProofLib.FilterMember(p, xs[1..], later[j - 1]);
          var k :| 0 <= k < |xs[1..]| && xs[1..][k] == later[j - 1];
          assert xs[k + 1] == kept[j] && kept[i] == xs[0];
        }
      } else {
        assert kept == later;
      }
    }
  }
}

lemma FilterKeepsEvery(p: SavedFile -> bool, xs: seq<SavedFile>)
  requires forall x :: x in xs ==> p(x)
  ensures ProofLib.Filter(p, xs) == xs
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
  } else {
    ProofLib.FilterCons(p, xs);
    FilterKeepsEvery(p, xs[1..]);
    assert [xs[0]] + xs[1..] == xs;
  }
}

lemma PlacedByDateOrder(sorted: seq<SavedFile>, e: SavedFile)
  requires forall i, j :: 0 <= i < j < |sorted| ==> sorted[i].savedAt >= sorted[j].savedAt
  ensures forall i, j :: 0 <= i < j < |placedByDate(sorted, e)| ==> placedByDate(sorted, e)[i].savedAt >= placedByDate(sorted, e)[j].savedAt
  ensures forall x :: x in placedByDate(sorted, e) <==> x in sorted || x == e
  ensures (forall s :: s in sorted ==> s.savedAt >= e.savedAt) ==> placedByDate(sorted, e) == sorted + [e]
{
  PlacedByDateView(sorted, e);
  var newer := ProofLib.Filter((s: SavedFile) => (s.savedAt >= e.savedAt), sorted);
  var older := ProofLib.Filter((s: SavedFile) => (s.savedAt < e.savedAt), sorted);
  var placed := placedByDate(sorted, e);
  assert placed == (newer + [e]) + older;
  FilterStaysNewestFirst((s: SavedFile) => (s.savedAt >= e.savedAt), sorted);
  FilterStaysNewestFirst((s: SavedFile) => (s.savedAt < e.savedAt), sorted);
  forall x
    ensures x in newer <==> x in sorted && x.savedAt >= e.savedAt
    ensures x in older <==> x in sorted && x.savedAt < e.savedAt
  {
    ProofLib.FilterMember((s: SavedFile) => (s.savedAt >= e.savedAt), sorted, x);
    ProofLib.FilterMember((s: SavedFile) => (s.savedAt < e.savedAt), sorted, x);
  }
  forall i, j | 0 <= i < j < |placed|
    ensures placed[i].savedAt >= placed[j].savedAt
  {
    if i < |newer| {
      assert placed[i] == newer[i] && newer[i] in newer;
    } else if i > |newer| {
      assert placed[i] == older[i - |newer| - 1];
    }
    if j < |newer| {
      assert placed[j] == newer[j];
    } else if j > |newer| {
      assert placed[j] == older[j - |newer| - 1] && older[j - |newer| - 1] in older;
    }
  }
  if forall s :: s in sorted ==> s.savedAt >= e.savedAt {
    FilterKeepsEvery((s: SavedFile) => (s.savedAt >= e.savedAt), sorted);
    ProofLib.FilterNone((s: SavedFile) => (s.savedAt < e.savedAt), sorted);
    assert older == [];
    assert placed == sorted + [e];
  }
}

lemma PlacedByDateDistinct(sorted: seq<SavedFile>, e: SavedFile, key: SavedFile -> (string, string, string, string))
  requires ProofLib.DistinctBy(sorted, key)
  requires forall s :: s in sorted ==> key(s) != key(e)
  ensures ProofLib.DistinctBy(placedByDate(sorted, e), key)
{
  PlacedByDateView(sorted, e);
  var newer := ProofLib.Filter((s: SavedFile) => (s.savedAt >= e.savedAt), sorted);
  var older := ProofLib.Filter((s: SavedFile) => (s.savedAt < e.savedAt), sorted);
  ProofLib.FilterKeepsDistinctBy((s: SavedFile) => (s.savedAt >= e.savedAt), sorted, key);
  ProofLib.FilterKeepsDistinctBy((s: SavedFile) => (s.savedAt < e.savedAt), sorted, key);
  forall x | x in newer
    ensures x in sorted && x.savedAt >= e.savedAt
  {
    ProofLib.FilterMember((s: SavedFile) => (s.savedAt >= e.savedAt), sorted, x);
  }
  forall y | y in older
    ensures y in sorted && y.savedAt < e.savedAt
  {
    ProofLib.FilterMember((s: SavedFile) => (s.savedAt < e.savedAt), sorted, y);
  }
  ProofLib.DistinctByConcat(newer, [e], key);
  forall x, y | x in newer + [e] && y in older
    ensures key(x) != key(y)
  {
    if x in newer {
      var i :| 0 <= i < |sorted| && sorted[i] == x;
      var j :| 0 <= j < |sorted| && sorted[j] == y;
      assert i != j;
    } else {
      assert x == e;
    }
  }
  ProofLib.DistinctByConcat(newer + [e], older, key);
}

lemma NewestFirstFold(acc: seq<SavedFile>, xs: seq<SavedFile>, res: seq<SavedFile>)
  requires res == Std.Collections.Seq.FoldLeft((sorted: seq<SavedFile>, e: SavedFile) => placedByDate(sorted, e), acc, xs)
  requires forall i, j :: 0 <= i < j < |acc| ==> acc[i].savedAt >= acc[j].savedAt
  ensures forall i, j :: 0 <= i < j < |res| ==> res[i].savedAt >= res[j].savedAt
  ensures forall x :: x in res <==> x in acc || x in xs
  ensures (forall i, j :: 0 <= i < j < |acc + xs| ==> (acc + xs)[i].savedAt >= (acc + xs)[j].savedAt) ==> res == acc + xs
  decreases |xs|
{
  if |xs| == 0 {
    assert acc + xs == acc;
  } else {
    var e := xs[0];
    var next := placedByDate(acc, e);
    PlacedByDateOrder(acc, e);
    NewestFirstFold(next, xs[1..], res);
    assert xs == [e] + xs[1..];
    var all := acc + xs;
    if forall i, j :: 0 <= i < j < |all| ==> all[i].savedAt >= all[j].savedAt {
      forall s | s in acc
        ensures s.savedAt >= e.savedAt
      {
        var i :| 0 <= i < |acc| && acc[i] == s;
        assert all[i] == s && all[|acc|] == e;
      }
      assert next == acc + [e];
      assert next + xs[1..] == all;
    }
  }
}

lemma NewestFirstFoldDistinct(acc: seq<SavedFile>, xs: seq<SavedFile>, res: seq<SavedFile>, key: SavedFile -> (string, string, string, string))
  requires res == Std.Collections.Seq.FoldLeft((sorted: seq<SavedFile>, e: SavedFile) => placedByDate(sorted, e), acc, xs)
  requires forall i, j :: 0 <= i < j < |acc| ==> acc[i].savedAt >= acc[j].savedAt
  requires ProofLib.DistinctBy(acc + xs, key)
  ensures ProofLib.DistinctBy(res, key)
  decreases |xs|
{
  var all := acc + xs;
  if |xs| == 0 {
    assert all == acc;
  } else {
    var e := xs[0];
    var later := xs[1..];
    var next := placedByDate(acc, e);
    assert forall i :: 0 <= i < |acc| ==> all[i] == acc[i];
    assert all[|acc|] == e;
    assert forall i :: 0 <= i < |later| ==> all[|acc| + 1 + i] == later[i];
    forall s | s in acc
      ensures key(s) != key(e)
    {
      var i :| 0 <= i < |acc| && acc[i] == s;
      assert key(all[i]) != key(all[|acc|]);
    }
    assert ProofLib.DistinctBy(acc, key);
    PlacedByDateOrder(acc, e);
    PlacedByDateDistinct(acc, e, key);
    forall i, j | 0 <= i < |later| && 0 <= j < |later| && i != j
      ensures key(later[i]) != key(later[j])
    {
      assert key(all[|acc| + 1 + i]) != key(all[|acc| + 1 + j]);
    }
    forall x, y | x in next && y in later
      ensures key(x) != key(y)
    {
      var j :| 0 <= j < |later| && later[j] == y;
      if x in acc {
        var i :| 0 <= i < |acc| && acc[i] == x;
        assert key(all[i]) != key(all[|acc| + 1 + j]);
      } else {
        assert x == e;
        assert key(all[|acc|]) != key(all[|acc| + 1 + j]);
      }
    }
    ProofLib.DistinctByConcat(next, later, key);
    NewestFirstFoldDistinct(next, later, res, key);
  }
}

lemma NewestFirstCatalog(entries: seq<SavedFile>)
  requires validCatalog(entries)
  ensures validCatalog(newestFirst(entries))
  ensures forall x :: x in newestFirst(entries) <==> x in entries
  ensures newestFirst(newestFirst(entries)) == newestFirst(entries)
{
  var res := newestFirst(entries);
  assert [] + entries == entries;
  assert [] + res == res;
  NewestFirstFold([], entries, res);
  NewestFirstFold([], res, newestFirst(res));
  CatalogDistinct(entries);
  var byId := (f: SavedFile) => (f.id, "", "", "");
  forall i, j | 0 <= i < |entries| && 0 <= j < |entries| && i != j
    ensures byId(entries[i]) != byId(entries[j])
  {
    assert ((f: SavedFile) => f.id)(entries[i]) != ((f: SavedFile) => f.id)(entries[j]);
  }
  NewestFirstFoldDistinct([], entries, res, byId);
  NewestFirstFoldDistinct([], entries, res, (f: SavedFile) => (f.origin, f.account, f.container, f.sourceRef));
  forall i, j | 0 <= i < |res| && 0 <= j < |res| && i != j
    ensures res[i].id != res[j].id
  {
    assert byId(res[i]) != byId(res[j]);
  }
  DistinctCatalog(res);
}

lemma ExistingFileLookup(f: Files, id: string)
  requires validCatalog(f.entries) && hasFile(f, id)
  ensures fileAt(f, id) in f.entries && fileAt(f, id).id == id
{
  var file :| file in f.entries && file.id == id;
  FileLookup(f, file);
}

lemma movePhoto_ensures(f: Files, direction: int, by_: FileActor)
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysLibraryIdentity(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysCatalogValid(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysCatalogLoadHasNoStaleView(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysSelectionExists(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysPageInBounds(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysPendingFileExists(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysMatchesExist(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysSlideshowOnlyInAnOpenLibrary(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> alwaysPendingImportValid(movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepSeenOnlyWhenShown(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepASlideshowMarksNothingSeen(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepFailedWriteKeepsLibrary(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepOnlyAcknowledgedWritesChangeLibrary(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepUndoBringsBackWhatWasDeleted(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepUndoPutsItBackInDateOrder(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepAFailedUndoKeepsTheHeldFile(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepAForgottenFileCannotComeBack(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepSentOnlyOnTheirReceipt(f, "movePhoto", movePhoto(f, direction, by_).state))
  ensures (inv(f) ==> canMovePhoto(f, direction, by_) ==> stepOwnerDoesNotChange(f, movePhoto(f, direction, by_).state))
{
  if inv(f) && canMovePhoto(f, direction, by_) {
    FilesFilterView(f, f.selected);
    var position := photoPosition(f) + direction;
    var chosen := photos(f)[position];
    ProofLib.FilterMember((e: SavedFile) => e.kind.Photo?, f.entries, chosen);
    FileLookup(f, chosen);
    assert canOpenFile(f, chosen.id, by_);
    openFile_ensures(f, chosen.id, by_);
  }
}

lemma writeResult_ensures(f: Files, fileReceipt: FileReceipt, by_: FileActor)
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysLibraryIdentity(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysCatalogValid(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysCatalogLoadHasNoStaleView(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysSelectionExists(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysPageInBounds(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysPendingFileExists(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysMatchesExist(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysSlideshowOnlyInAnOpenLibrary(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> alwaysPendingImportValid(writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepSeenOnlyWhenShown(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepASlideshowMarksNothingSeen(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepFailedWriteKeepsLibrary(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepOnlyAcknowledgedWritesChangeLibrary(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepUndoBringsBackWhatWasDeleted(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepUndoPutsItBackInDateOrder(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepAFailedUndoKeepsTheHeldFile(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepAForgottenFileCannotComeBack(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepSentOnlyOnTheirReceipt(f, "writeResult", writeResult(f, fileReceipt, by_)))
  ensures (inv(f) ==> canWriteResult(f, fileReceipt, by_) ==> stepOwnerDoesNotChange(f, writeResult(f, fileReceipt, by_)))
{
  if inv(f) && canWriteResult(f, fileReceipt, by_) {
    var after := writeResult(f, fileReceipt, by_);
    if fileReceipt.succeeded {
      if f.pending.DeletingFile? {
        FilteredCatalog(f.entries, (e: SavedFile) => (e.id != f.pendingId));
        assert after.entries == ProofLib.Filter((e: SavedFile) => (e.id != f.pendingId), f.entries);
      } else {
        MergeCatalog(f);
        FilesFilterView(f, "");
        var merged := mergeFiles(f.entries, f.pendingFiles);
        if f.pending.RestoringFile? {
          NewestFirstCatalog(merged);
          assert after.entries == newestFirst(merged);
        } else {
          assert after.entries == merged;
        }
        assert forall x :: x in merged ==> x in after.entries;
        forall p | p in f.pendingFiles
          ensures hasFile(after, p.id)
        {
          if exists b :: b in f.entries && b.id == p.id {
            var b :| b in f.entries && b.id == p.id;
            assert b in merged;
            assert b in after.entries;
          } else {
            ProofLib.FilterMember((a: SavedFile) => !((exists b :: b in f.entries && (b.id == a.id))), f.pendingFiles, p);
            assert p in merged;
            assert p in after.entries;
          }
        }
        if f.selected != "" {
          ExistingFileLookup(f, f.selected);
          var chosen := fileAt(f, f.selected);
          FileLookup(f, chosen);
          assert chosen in merged;
          assert chosen in after.entries;
          FileLookup(after, chosen);
        }
      }
    }
  }
}

// spec/app/files.md, "Opening a file verifies that exact content before presenting a preview"
lemma openFile_ensures(f: Files, id: string, by_: FileActor)
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysLibraryIdentity(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysCatalogValid(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysCatalogLoadHasNoStaleView(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysSelectionExists(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysPageInBounds(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysPendingFileExists(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysMatchesExist(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysSlideshowOnlyInAnOpenLibrary(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> alwaysPendingImportValid(openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepSeenOnlyWhenShown(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepASlideshowMarksNothingSeen(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepFailedWriteKeepsLibrary(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepOnlyAcknowledgedWritesChangeLibrary(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepUndoBringsBackWhatWasDeleted(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepUndoPutsItBackInDateOrder(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepAFailedUndoKeepsTheHeldFile(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepAForgottenFileCannotComeBack(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepSentOnlyOnTheirReceipt(f, "openFile", openFile(f, id, by_).state))
  ensures (inv(f) ==> canOpenFile(f, id, by_) ==> stepOwnerDoesNotChange(f, openFile(f, id, by_).state))
{
  if inv(f) && canOpenFile(f, id, by_) {
    ExistingFileLookup(f, id);
    CatalogDistinct(f.entries);
    var after := openFile(f, id, by_).state;
    assert after.entries == f.entries;
    assert fileAt(after, id) == fileAt(f, id);
    assert validFile(fileAt(f, id));
  }
}

lemma undoDelete_ensures(f: Files, by_: FileActor)
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysLibraryIdentity(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysCatalogValid(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysCatalogLoadHasNoStaleView(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysSelectionExists(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysPageInBounds(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysPendingFileExists(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysMatchesExist(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysSlideshowOnlyInAnOpenLibrary(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> alwaysPendingImportValid(undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepSeenOnlyWhenShown(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepASlideshowMarksNothingSeen(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepFailedWriteKeepsLibrary(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepOnlyAcknowledgedWritesChangeLibrary(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepUndoBringsBackWhatWasDeleted(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepUndoPutsItBackInDateOrder(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepAFailedUndoKeepsTheHeldFile(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepAForgottenFileCannotComeBack(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepSentOnlyOnTheirReceipt(f, "undoDelete", undoDelete(f, by_).state))
  ensures (inv(f) ==> canUndoDelete(f, by_) ==> stepOwnerDoesNotChange(f, undoDelete(f, by_).state))
{
  if inv(f) && canUndoDelete(f, by_) {
    DistinctCatalog([f.removed]);
  }
}

lemma PaperIdsFold(all: seq<SavedFile>, xs: seq<SavedFile>, acc: seq<string>, res: seq<string>)
  requires res == Std.Collections.Seq.FoldLeft((ids: seq<string>, d: SavedFile) => (if (|ids| < documentsOnCard) then (ids + [d.id]) else ids), acc, xs)
  requires |acc| <= documentsOnCard
  requires forall x :: x in xs ==> x in all
  requires forall id :: id in acc ==> exists d :: d in all && d.id == id
  ensures |res| <= documentsOnCard
  ensures forall id :: id in res ==> exists d :: d in all && d.id == id
  ensures |acc| > 0 ==> |res| > 0 && res[0] == acc[0]
  ensures |acc| == 0 && |xs| > 0 ==> |res| > 0 && res[0] == xs[0].id
  decreases |xs|
{
  if |xs| > 0 {
    assert xs[0] in xs;
    var next := (if (|acc| < documentsOnCard) then (acc + [xs[0].id]) else acc);
    PaperIdsFold(all, xs[1..], next, res);
  }
}

lemma lawTheCardShowsTheTwoNewestPapers_ensures(f: Files)
  ensures (lawTheCardShowsTheTwoNewestPapers(f) == true)
{
  if f.loaded && |documents(f)| > 0 {
    var docs := documents(f);
    var res := Std.Collections.Seq.FoldLeft((ids: seq<string>, d: SavedFile) => (if (|ids| < documentsOnCard) then (ids + [d.id]) else ids), [], docs);
    PaperIdsFold(docs, docs, [], res);
  }
}
