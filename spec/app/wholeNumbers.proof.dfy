lemma HundredCenturiesDivide(century: int, fours: int, left: int)
  requires century >= 0 && 0 <= left < 4 && century == 4 * fours + left
  ensures (100 * century) / 4 == 25 * century
  ensures (100 * century) / 100 == century
  ensures (100 * century) / 400 == fours
{
  assert 100 * century == 400 * fours + 100 * left;
}

lemma lawCenturiesAreLeapOnlyEveryFourth_ensures(century: int)
  ensures (lawCenturiesAreLeapOnlyEveryFourth(century) == true)
{
  if century >= 0 {
    HundredCenturiesDivide(century, century / 4, century % 4);
  }
}
