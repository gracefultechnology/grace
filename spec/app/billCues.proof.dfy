lemma NearestButtonsFilter(namedButtons: seq<NamedButton>)
  ensures nearestButtons(namedButtons) ==
    var inForm := ProofLib.Filter((b: NamedButton) => b.inHerForm, namedButtons);
    var near := if |inForm| > 0 then inForm else namedButtons;
    var seen := ProofLib.Filter((b: NamedButton) => b.onScreen, near);
    if |seen| > 0 then seen else near
{
}

lemma FilterOne(p: NamedButton -> bool, a: NamedButton)
  ensures ProofLib.Filter(p, [a]) == if p(a) then [a] else []
{
  assert [a][1..] == [];
  ProofLib.FilterNil(p, [a][1..]);
  ProofLib.FilterCons(p, [a]);
}

lemma FilterTwo(p: NamedButton -> bool, a: NamedButton, b: NamedButton)
  ensures p(a) && p(b) ==> ProofLib.Filter(p, [a, b]) == [a, b]
  ensures p(a) && !p(b) ==> ProofLib.Filter(p, [a, b]) == [a]
  ensures !p(a) && p(b) ==> ProofLib.Filter(p, [a, b]) == [b]
  ensures !p(a) && !p(b) ==> ProofLib.Filter(p, [a, b]) == []
{
  assert [a, b][1..] == [b];
  FilterOne(p, b);
  ProofLib.FilterCons(p, [a, b]);
  assert [a] + [b] == [a, b];
  assert [a] + [] == [a];
}

lemma NearestOfOne(a: NamedButton)
  ensures nearestButtons([a]) == [a]
{
  NearestButtonsFilter([a]);
  FilterOne((b: NamedButton) => b.inHerForm, a);
  FilterOne((b: NamedButton) => b.onScreen, a);
}

lemma NearestOfTwo(a: NamedButton, c: NamedButton)
  ensures a.inHerForm && !c.inHerForm ==> nearestButtons([a, c]) == [a]
  ensures !a.inHerForm && c.inHerForm ==> nearestButtons([a, c]) == [c]
  ensures a.inHerForm == c.inHerForm && a.onScreen == c.onScreen ==> nearestButtons([a, c]) == [a, c]
{
  NearestButtonsFilter([a, c]);
  var inForm := ProofLib.Filter((b: NamedButton) => b.inHerForm, [a, c]);
  FilterTwo((b: NamedButton) => b.inHerForm, a, c);
  FilterTwo((b: NamedButton) => b.onScreen, a, c);
  FilterOne((b: NamedButton) => b.onScreen, a);
  FilterOne((b: NamedButton) => b.onScreen, c);
  if a.inHerForm && !c.inHerForm {
    assert inForm == [a];
  } else if !a.inHerForm && c.inHerForm {
    assert inForm == [c];
  } else if a.inHerForm {
    assert inForm == [a, c];
  } else {
    assert inForm == [];
  }
}

lemma lawTheButtonInHerFormIsTheOneRung_ensures(formButton: NamedButton, otherButton: NamedButton)
  ensures (lawTheButtonInHerFormIsTheOneRung(formButton, otherButton) == true)
{
  NearestOfTwo(formButton, otherButton);
  NearestOfTwo(otherButton, formButton);
}

lemma lawTwoEqualButtonsAreNeverRung_ensures(formButton: NamedButton, otherButton: NamedButton)
  ensures (lawTwoEqualButtonsAreNeverRung(formButton, otherButton) == true)
{
  NearestOfTwo(formButton, otherButton);
}

lemma lawAButtonAloneIsRung_ensures(formButton: NamedButton)
  ensures (lawAButtonAloneIsRung(formButton) == true)
{
  NearestOfOne(formButton);
}
