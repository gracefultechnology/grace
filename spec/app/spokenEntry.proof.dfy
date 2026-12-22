lemma CorrectingEndsTheTalk(entry: SpokenEntry, change: Correction)
  requires !change.NoCorrection?
  ensures !corrects(entry, change).held
{
}

lemma lawOrdinarySpeechAddsNothing_ensures(entry: SpokenEntry, w: SpokenWord)
  ensures (lawOrdinarySpeechAddsNothing(entry, w) == true)
{
  if entry.held && !skipped(w.said) {
    var heard := entry.(talk := entry.talk + [w], half := "", shift := Shift.AsSaid, times := 1, named := false);
    TalkEndsOrStays(heard, false);
  }
}

lemma TalkEndsOrStays(entry: SpokenEntry, ended: bool)
  ensures readTalk(entry, ended) == entry || !readTalk(entry, ended).held
{
  var whole := correctionIn(gistOf(entry.kind, entry.loose + entry.talk, ended), ended);
  var ending := correctionIn(gistOf(entry.kind, entry.talk, ended), false);
  var steady := filled(entry.kind, entry.room, sureBox(entry), looseTypes(entry, false)).box;
  if !whole.NoCorrection? {
    CorrectingEndsTheTalk(entry.(loose := []), whole);
  } else if !ending.NoCorrection? {
    CorrectingEndsTheTalk(entry, ending);
    CorrectingEndsTheTalk(entry.(settled := steady, latest := noPiece, loose := [], before := sureBox(entry)), ending);
  }
}

lemma lawDroppedTalkLeavesTheBox_ensures(entry: SpokenEntry)
  ensures (lawDroppedTalkLeavesTheBox(entry) == true)
{
}

lemma SwapFold(box: seq<string>, at: int, c: string)
  ensures |Std.Collections.Seq.FoldLeft((kept: seq<string>, x: string) => (kept + [(if (|kept| == at) then c else x)]), [], box)| == |box|
  ensures forall i | 0 <= i < |box| && i != at ::
    Std.Collections.Seq.FoldLeft((kept: seq<string>, x: string) => (kept + [(if (|kept| == at) then c else x)]), [], box)[i] == box[i]
  decreases |box|
{
  if |box| > 0 {
    var rest := box[..|box|-1];
    var finalOne := box[|box|-1];
    SwapFold(rest, at, c);
    ProofLib.FoldLeftAppend((kept: seq<string>, x: string) => (kept + [(if (|kept| == at) then c else x)]), [], rest, finalOne);
    assert box == rest + [finalOne];
  }
}

lemma lawASwapLeavesTheOthers_ensures(box: seq<string>, at: int, c: string, elsewhere: int)
  ensures (lawASwapLeavesTheOthers(box, at, c, elsewhere) == true)
{
  SwapFold(box, at, c);
}

lemma HearingInTwoParts(entry: SpokenEntry, words: seq<SpokenWord>, more: seq<SpokenWord>)
  ensures Std.Collections.Seq.FoldLeft((e: SpokenEntry, w: SpokenWord) => hearWord(e, w), entry, words + more) ==
    Std.Collections.Seq.FoldLeft((e: SpokenEntry, w: SpokenWord) => hearWord(e, w),
      Std.Collections.Seq.FoldLeft((e: SpokenEntry, w: SpokenWord) => hearWord(e, w), entry, words), more)
  decreases |words|
{
  if |words| == 0 {
    assert words + more == more;
  } else {
    assert (words + more)[1..] == words[1..] + more;
    HearingInTwoParts(hearWord(entry, words[0]), words[1..], more);
  }
}

lemma lawWhereAPauseFallsNeverChangesTheResult_ensures(entry: SpokenEntry, words: seq<SpokenWord>, more: seq<SpokenWord>)
  ensures (lawWhereAPauseFallsNeverChangesTheResult(entry, words, more) == true)
{
  HearingInTwoParts(entry, words, more);
}
