lemma FilledGrows(kind: EntryKind, room: int, sofar: Filled, types: seq<string>)
  ensures sofar.box <= Std.Collections.Seq.FoldLeft((r: Filled, c: string) => placed(kind, room, r, c), sofar, types).box
  decreases |types|
{
  if |types| > 0 {
    FilledGrows(kind, room, placed(kind, room, sofar, types[0]), types[1..]);
  }
}

lemma FirstOfFold(kept: seq<string>, types: seq<string>, count: int)
  requires |kept| <= count <= |kept| + |types|
  ensures Std.Collections.Seq.FoldLeft((kept: seq<string>, c: string) => (if (|kept| < count) then (kept + [c]) else kept), kept, types) == kept + types[..count - |kept|]
  decreases |types|
{
  if |types| > 0 {
    if |kept| < count {
      FirstOfFold(kept + [types[0]], types[1..], count);
      assert types[..count - |kept|] == [types[0]] + types[1..][..count - |kept| - 1];
    } else {
      FirstOfFold(kept, types[1..], count);
      assert types[..0] == types[1..][..0] == [];
    }
  }
}

lemma TypingGrows(entry: SpokenEntry, heard: seq<SpokenWord>, meant: seq<string>, alphabet: bool)
  ensures entry.settled <= typeOn(entry, heard, meant, alphabet).settled
  ensures stands(entry.notice) ==> stands(typeOn(entry, heard, meant, alphabet).notice)
  ensures typeOn(entry, heard, meant, alphabet).held == entry.held
{
  var zero := isDigit(nthOr0_app__spokenEntry(meant, 0, ""));
  FilledGrows(entry.kind, entry.room, Filled(sureBox(entry), false), looseTypes(entry, zero));
  FilledGrows(entry.kind, entry.room, Filled(entry.settled + (var s_map := entry.latest.types; seq(|s_map|, i_map requires 0 <= i_map < |s_map| => var c := s_map[i_map]; "0")), false), looseTypes(entry, zero));
}

lemma CorrectingEndsTheTalk(entry: SpokenEntry, change: Correction)
  requires !change.NoCorrection?
  ensures !corrects(entry, change).held
  ensures stands(entry.notice) ==> corrects(entry, change).corrected || stands(corrects(entry, change).notice)
  ensures corrects(entry, change).corrected || entry.settled <= corrects(entry, change).settled
{
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures e.settled <= typeOn(e, h, m, a).settled
    ensures stands(e.notice) ==> stands(typeOn(e, h, m, a).notice)
    ensures typeOn(e, h, m, a).held == e.held
  {
    TypingGrows(e, h, m, a);
  }
}

lemma TalkEndsOrStays(entry: SpokenEntry, heard: Heard)
  ensures readTalk(entry, heard) == entry || !readTalk(entry, heard).held
  ensures stands(entry.notice) ==> readTalk(entry, heard).corrected || stands(readTalk(entry, heard).notice)
  ensures readTalk(entry, heard).corrected || entry.settled <= readTalk(entry, heard).settled
{
  hide *;
  reveal readTalk, sureBox, filled;
  var whole := correctionIn(gistOf(entry.kind, entry.loose + entry.talk, heard), heard);
  var within := if heard.WentQuiet? then NextBegan else heard;
  var ending := correctionIn(gistOf(entry.kind, entry.talk, within), within);
  var told := typesFor(senses, nthOr1_app__spokenEntry(entry.talk, 0, noWord).said) == "said" && saidLast(entry.loose) == "i";
  var apart := entry.(loose := if told then removeAt0_app__spokenEntry(entry.loose, |entry.loose| - 1) else entry.loose);
  var steady := filled(entry.kind, entry.room, sureBox(entry), looseTypes(apart, false)).box;
  FilledGrows(entry.kind, entry.room, Filled(sureBox(entry), false), looseTypes(apart, false));
  if !whole.NoCorrection? {
    CorrectingEndsTheTalk(entry.(loose := []), whole);
  } else if !ending.NoCorrection? {
    CorrectingEndsTheTalk(apart, ending);
    CorrectingEndsTheTalk(entry.(settled := steady, latest := noPiece, loose := [], before := sureBox(entry)), ending);
  }
}

lemma TalkingKeepsTheBox(entry: SpokenEntry, w: SpokenWord)
  ensures talked(entry, w).held ==> talked(entry, w).settled == entry.settled && talked(entry, w).latest == entry.latest && talked(entry, w).loose == entry.loose
  ensures stands(entry.notice) ==> talked(entry, w).corrected || stands(talked(entry, w).notice)
  ensures talked(entry, w).corrected || entry.settled <= talked(entry, w).settled
{
  TalkEndsOrStays(entry.(held := true, talk := entry.talk + [w], half := "", shift := AsSaid, times := 1, named := false), MoreMayCome);
}

lemma CharacterKeepsWhatIsSettled(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures characterHeard(entry, w).held ==> characterHeard(entry, w).settled == entry.settled
  ensures stands(entry.notice) ==> characterHeard(entry, w).corrected || stands(characterHeard(entry, w).notice)
  ensures characterHeard(entry, w).corrected || entry.settled <= characterHeard(entry, w).settled
{
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures e.settled <= typeOn(e, h, m, a).settled
    ensures stands(e.notice) ==> stands(typeOn(e, h, m, a).notice)
    ensures typeOn(e, h, m, a).held == e.held
  {
    TypingGrows(e, h, m, a);
  }
  forall e: SpokenEntry, v: SpokenWord
    ensures talked(e, v).held ==> talked(e, v).settled == e.settled
    ensures stands(e.notice) ==> talked(e, v).corrected || stands(talked(e, v).notice)
    ensures talked(e, v).corrected || e.settled <= talked(e, v).settled
  {
    TalkingKeepsTheBox(e, v);
  }
}

lemma LooseLetterKeepsWhatIsSettled(entry: SpokenEntry)
  ensures entry.settled <= withLooseLetter(entry).settled
  ensures stands(entry.notice) ==> stands(withLooseLetter(entry).notice)
  ensures withLooseLetter(entry).held == entry.held
{
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures e.settled <= typeOn(e, h, m, a).settled
    ensures stands(e.notice) ==> stands(typeOn(e, h, m, a).notice)
    ensures typeOn(e, h, m, a).held == e.held
  {
    TypingGrows(e, h, m, a);
  }
}

lemma WordHeldKeepsTheBox(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures wordHeard(entry, w).held ==> wordHeard(entry, w).settled == entry.settled
{
  hide *;
  reveal wordHeard, waitFor, turned, meantLetter, lengthened, stands;
  LooseLetterKeepsWhatIsSettled(entry);
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures typeOn(e, h, m, a).held == e.held
  {
    TypingGrows(e, h, m, a);
  }
  forall e: SpokenEntry, v: SpokenWord
    ensures talked(e, v).held ==> talked(e, v).settled == e.settled
  {
    TalkingKeepsTheBox(e, v);
  }
  CharacterKeepsWhatIsSettled(entry, w);
}

lemma WordKeepsTheRefusal(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures stands(entry.notice) ==> wordHeard(entry, w).corrected || stands(wordHeard(entry, w).notice)
{
  hide *;
  reveal wordHeard, waitFor, turned, meantLetter, lengthened, stands;
  LooseLetterKeepsWhatIsSettled(entry);
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures stands(e.notice) ==> stands(typeOn(e, h, m, a).notice)
  {
    TypingGrows(e, h, m, a);
  }
  forall e: SpokenEntry, v: SpokenWord
    ensures stands(e.notice) ==> talked(e, v).corrected || stands(talked(e, v).notice)
  {
    TalkingKeepsTheBox(e, v);
  }
  CharacterKeepsWhatIsSettled(entry, w);
}

lemma WordOnlyAdds(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures wordHeard(entry, w).corrected || entry.settled <= wordHeard(entry, w).settled
{
  hide *;
  reveal wordHeard, waitFor, turned, meantLetter, lengthened, stands;
  LooseLetterKeepsWhatIsSettled(entry);
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures e.settled <= typeOn(e, h, m, a).settled
  {
    TypingGrows(e, h, m, a);
  }
  forall e: SpokenEntry, v: SpokenWord
    ensures talked(e, v).corrected || e.settled <= talked(e, v).settled
  {
    TalkingKeepsTheBox(e, v);
  }
  CharacterKeepsWhatIsSettled(entry, w);
}

lemma WordKeepsWhatIsSettled(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures wordHeard(entry, w).held ==> wordHeard(entry, w).settled == entry.settled
  ensures stands(entry.notice) ==> wordHeard(entry, w).corrected || stands(wordHeard(entry, w).notice)
  ensures wordHeard(entry, w).corrected || entry.settled <= wordHeard(entry, w).settled
{
  hide *;
  WordHeldKeepsTheBox(entry, w);
  WordKeepsTheRefusal(entry, w);
  WordOnlyAdds(entry, w);
}

lemma NextKeepsWhatIsSettled(entry: SpokenEntry, w: SpokenWord)
  requires !entry.held
  ensures nextWord(entry, w).held ==> nextWord(entry, w).settled == entry.settled
  ensures stands(entry.notice) ==> nextWord(entry, w).corrected || stands(nextWord(entry, w).notice)
  ensures nextWord(entry, w).corrected || entry.settled <= nextWord(entry, w).settled
{
  hide *;
  reveal nextWord, exampleHeard, afterExample, waitFor, turned, meantLetter;
  forall e: SpokenEntry, h: seq<SpokenWord>, m: seq<string>, a: bool
    ensures e.settled <= typeOn(e, h, m, a).settled
    ensures stands(e.notice) ==> stands(typeOn(e, h, m, a).notice)
    ensures typeOn(e, h, m, a).held == e.held
  {
    TypingGrows(e, h, m, a);
  }
  forall e: SpokenEntry, v: SpokenWord
    ensures talked(e, v).held ==> talked(e, v).settled == e.settled
    ensures stands(e.notice) ==> talked(e, v).corrected || stands(talked(e, v).notice)
    ensures talked(e, v).corrected || e.settled <= talked(e, v).settled
  {
    TalkingKeepsTheBox(e, v);
  }
  forall e: SpokenEntry | !e.held
    ensures wordHeard(e, w).held ==> wordHeard(e, w).settled == e.settled
    ensures stands(e.notice) ==> wordHeard(e, w).corrected || stands(wordHeard(e, w).notice)
    ensures wordHeard(e, w).corrected || e.settled <= wordHeard(e, w).settled
  {
    WordKeepsWhatIsSettled(e, w);
  }
}

lemma TalkingOnKeepsWhatIsSettled(entry: SpokenEntry, w: SpokenWord)
  requires entry.held
  ensures whileTalking(entry, w).held ==> whileTalking(entry, w).settled == entry.settled && whileTalking(entry, w).latest == entry.latest && whileTalking(entry, w).loose == entry.loose
  ensures stands(entry.notice) ==> whileTalking(entry, w).corrected || stands(whileTalking(entry, w).notice)
  ensures whileTalking(entry, w).corrected || entry.settled <= whileTalking(entry, w).settled
{
  hide *;
  reveal whileTalking;
  TalkingKeepsTheBox(entry, w);
  NextKeepsWhatIsSettled(entry.(held := false, talk := [], loose := [], half := ""), w);
}

lemma HearingKeepsWhatIsSettled(entry: SpokenEntry, w: SpokenWord)
  ensures hearWord(entry, w).held ==> hearWord(entry, w).settled == entry.settled
  ensures hearWord(entry, w).held && entry.held ==> hearWord(entry, w).latest == entry.latest && hearWord(entry, w).loose == entry.loose
  ensures stands(entry.notice) ==> hearWord(entry, w).corrected || stands(hearWord(entry, w).notice)
  ensures hearWord(entry, w).corrected || entry.settled <= hearWord(entry, w).settled
{
  if entry.held {
    TalkingOnKeepsWhatIsSettled(entry, w);
  } else {
    NextKeepsWhatIsSettled(entry.(corrected := false), w);
  }
}

lemma lawOrdinarySpeechAddsNothing_ensures(entry: SpokenEntry, w: SpokenWord)
  ensures (lawOrdinarySpeechAddsNothing(entry, w) == true)
{
  HearingKeepsWhatIsSettled(entry, w);
}

lemma lawDroppedTalkLeavesTheBox_ensures(entry: SpokenEntry)
  ensures (lawDroppedTalkLeavesTheBox(entry) == true)
{
}

lemma lawARefusalStandsUntilSheCorrects_ensures(entry: SpokenEntry, w: SpokenWord)
  ensures (lawARefusalStandsUntilSheCorrects(entry, w) == true)
{
  HearingKeepsWhatIsSettled(entry, w);
}

lemma lawOnlyACorrectionChangesWhatIsSettled_ensures(entry: SpokenEntry, w: SpokenWord)
  ensures (lawOnlyACorrectionChangesWhatIsSettled(entry, w) == true)
{
  HearingKeepsWhatIsSettled(entry, w);
  if !hearWord(entry, w).corrected {
    FirstOfFold([], hearWord(entry, w).settled, |entry.settled|);
  }
}

lemma lawAnExampleOnlyChoosesTheLetter_ensures(entry: SpokenEntry, w: SpokenWord)
  ensures (lawAnExampleOnlyChoosesTheLetter(entry, w) == true)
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

lemma WordsKeptOnwards(kept: seq<SpokenWord>, seen: int, words: seq<SpokenWord>, used: int)
  requires used <= seen
  ensures Std.Collections.Seq.FoldLeft((r: WordsKept, w: SpokenWord) => WordsKept((if (r.seen < used) then r.kept else (r.kept + [w])), (r.seen + 1)), WordsKept(kept, seen), words) == WordsKept(kept + words, seen + |words|)
  decreases |words|
{
  if |words| > 0 {
    WordsKeptOnwards(kept + [words[0]], seen + 1, words[1..], used);
    assert kept + [words[0]] + words[1..] == kept + words;
  } else {
    assert kept + words == kept;
  }
}

lemma UsedWordsAreSkipped(seen: int, words: seq<SpokenWord>, used: int)
  requires seen <= used <= seen + |words|
  ensures Std.Collections.Seq.FoldLeft((r: WordsKept, w: SpokenWord) => WordsKept((if (r.seen < used) then r.kept else (r.kept + [w])), (r.seen + 1)), WordsKept([], seen), words) == WordsKept(words[used - seen..], seen + |words|)
  decreases |words|
{
  if seen == used {
    WordsKeptOnwards([], seen, words, used);
    assert [] + words == words[0..];
  } else {
    UsedWordsAreSkipped(seen + 1, words[1..], used);
    assert words[1..][used - seen - 1..] == words[used - seen..];
  }
}

lemma WordsAfterIsTheRest(words: seq<SpokenWord>, used: int)
  requires used <= |words|
  ensures wordsAfter(words, used) == words[(if used <= 0 then 0 else used)..]
{
  if used <= 0 {
    WordsKeptOnwards([], 0, words, used);
    assert [] + words == words[0..];
  } else {
    UsedWordsAreSkipped(0, words, used);
  }
}

lemma lawWhatFollowsAQuietIsStillRead_ensures(turn: HeardTurn, words: seq<SpokenWord>, more: seq<SpokenWord>)
  ensures (lawWhatFollowsAQuietIsStillRead(turn, words, more) == true)
{
  hide *;
  reveal lawWhatFollowsAQuietIsStillRead, heardIn, afterQuiet, hearWords, rested;
  if turn.used <= |words| {
    var skipping := if turn.used <= 0 then 0 else turn.used;
    WordsAfterIsTheRest(words, turn.used);
    WordsAfterIsTheRest(words + more, turn.used);
    WordsAfterIsTheRest(words + more, |words|);
    assert (words + more)[|words|..] == more;
    assert (words + more)[skipping..] == words[skipping..] + more;
    HearingInTwoParts(turn.start, words[skipping..], more);
  }
}
