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
