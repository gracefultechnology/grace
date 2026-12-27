// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
lemma firstToldAgain_ensures(earlier: seq<string>, always: seq<string>, last: string, limit: int)
  ensures (0 <= firstToldAgain(earlier, always, last, limit))
  ensures (firstToldAgain(earlier, always, last, limit) <= |earlier|)
  ensures ((firstToldAgain(earlier, always, last, limit) < |earlier|) ==> ((((sizeFrom(earlier, firstToldAgain(earlier, always, last, limit)) + sizeFrom(always, 0)) + |last|) + 2) <= limit))
{
  newestThatFit_ensures(earlier, 0, ((limit - |last|) - 2) - sizeFrom(always, 0));
}

lemma turnText_ensures(lines: seq<string>, last: string, limit: int)
  requires (limit >= 0)
  ensures (|turnText(lines, last, limit).text| <= limit)
  ensures (0 <= turnText(lines, last, limit).kept)
  ensures (turnText(lines, last, limit).kept <= |lines|)
  ensures ((|last| <= limit) ==> (turnText(lines, last, limit).text == (if (turnText(lines, last, limit).kept == 0) then last else ((joined(lines, turnText(lines, last, limit).kept) + "\n\n") + last))))
{
  fitting_ensures(lines, |lines|, (limit - |last|) - 2);
}

lemma sizeFrom_ensures(lines: seq<string>, at: int)
  requires (0 <= at)
  ensures (sizeFrom(lines, at) >= 0)
{
  SizeIsNotNegative(lines, at);
}

lemma SizeIsNotNegative(lines: seq<string>, at: int)
  requires 0 <= at
  ensures sizeFrom(lines, at) >= 0
  decreases |lines| - at
{
  if at < |lines| {
    SizeIsNotNegative(lines, at + 1);
  }
}

lemma newestThatFit_ensures(earlier: seq<string>, at: int, room: int)
  requires (0 <= at)
  requires (at <= |earlier|)
  ensures (at <= newestThatFit(earlier, at, room))
  ensures (newestThatFit(earlier, at, room) <= |earlier|)
  ensures ((newestThatFit(earlier, at, room) < |earlier|) ==> (sizeFrom(earlier, newestThatFit(earlier, at, room)) <= room))
{
  NewestFits(earlier, at, room);
}

lemma NewestFits(earlier: seq<string>, at: int, room: int)
  requires 0 <= at <= |earlier|
  ensures at <= newestThatFit(earlier, at, room) <= |earlier|
  ensures newestThatFit(earlier, at, room) < |earlier| ==> sizeFrom(earlier, newestThatFit(earlier, at, room)) <= room
  decreases |earlier| - at
{
  if at < |earlier| && sizeFrom(earlier, at) > room {
    NewestFits(earlier, at + 1, room);
  }
}
