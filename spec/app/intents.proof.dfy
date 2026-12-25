// spec/app/intents.md, "A kept thing names one task on one website, and only the signed-in account sees it"
lemma FilterAgain(p: KeptThing -> bool, q: KeptThing -> bool, xs: seq<KeptThing>)
  ensures |ProofLib.Filter(p, ProofLib.Filter(q, xs))| <= |ProofLib.Filter(p, xs)|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(q, xs);
    ProofLib.FilterNil(p, xs);
  } else {
    ProofLib.FilterCons(q, xs);
    ProofLib.FilterCons(p, xs);
    FilterAgain(p, q, xs[1..]);
    var rest := ProofLib.Filter(q, xs[1..]);
    if q(xs[0]) {
      ProofLib.FilterCons(p, [xs[0]] + rest);
      assert ([xs[0]] + rest)[1..] == rest;
    } else {
      assert ProofLib.Filter(q, xs) == rest;
    }
  }
}

lemma FilterFewer(p: KeptThing -> bool, q: KeptThing -> bool, xs: seq<KeptThing>)
  requires forall x :: x in xs && p(x) ==> q(x)
  ensures |ProofLib.Filter(p, xs)| <= |ProofLib.Filter(q, xs)|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
    ProofLib.FilterNil(q, xs);
  } else {
    ProofLib.FilterCons(p, xs);
    ProofLib.FilterCons(q, xs);
    assert xs[0] in xs;
    assert forall x :: x in xs[1..] ==> x in xs;
    FilterFewer(p, q, xs[1..]);
  }
}

lemma FilterSplit(p: KeptThing -> bool, q: KeptThing -> bool, xs: seq<KeptThing>)
  requires forall x :: x in xs ==> p(x) == !q(x)
  ensures |ProofLib.Filter(p, xs)| + |ProofLib.Filter(q, xs)| == |xs|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
    ProofLib.FilterNil(q, xs);
  } else {
    ProofLib.FilterCons(p, xs);
    ProofLib.FilterCons(q, xs);
    assert xs[0] in xs;
    assert forall x :: x in xs[1..] ==> x in xs;
    FilterSplit(p, q, xs[1..]);
  }
}

lemma FilterMapped(p: KeptThing -> bool, xs: seq<KeptThing>, ys: seq<KeptThing>)
  requires |xs| == |ys| && forall i :: 0 <= i < |xs| ==> p(xs[i]) == p(ys[i])
  ensures |ProofLib.Filter(p, xs)| == |ProofLib.Filter(p, ys)|
  decreases |xs|
{
  if |xs| == 0 {
    ProofLib.FilterNil(p, xs);
    ProofLib.FilterNil(p, ys);
  } else {
    ProofLib.FilterCons(p, xs);
    ProofLib.FilterCons(p, ys);
    assert forall i :: 0 <= i < |xs[1..]| ==> xs[1..][i] == xs[i + 1] && ys[1..][i] == ys[i + 1];
    FilterMapped(p, xs[1..], ys[1..]);
  }
}

lemma OnceView(things: seq<KeptThing>)
  ensures eachOnce(things) == (forall t :: t in things ==> |ProofLib.Filter((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), things)| == 1)
{
}

lemma FewerStillOnce(things: seq<KeptThing>, q: KeptThing -> bool)
  requires eachOnce(things)
  ensures eachOnce(ProofLib.Filter(q, things))
  ensures forall t :: t in ProofLib.Filter(q, things) ==> t in things && q(t)
{
  var left := ProofLib.Filter(q, things);
  OnceView(things);
  OnceView(left);
  forall t | t in left
    ensures t in things && q(t) && |ProofLib.Filter((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), left)| == 1
  {
    ProofLib.FilterMember(q, things, t);
    FilterAgain((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), q, things);
    ProofLib.FilterMember((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), left, t);
  }
}

lemma RemovedStillWhole(n: Intents, id: int)
  requires inv(n)
  ensures validList(without(n, id), n.nextId)
{
  FewerStillOnce(n.things, (t: KeptThing) => (t.id != id));
}

lemma keepThing_ensures(n: Intents, newThing: NewThing, by_: IntentActor)
  ensures (inv(n) ==> canKeepThing(n, newThing, by_) ==> alwaysTheListIsWhole(keepThing(n, newThing, by_)))
  ensures (inv(n) ==> canKeepThing(n, newThing, by_) ==> alwaysNothingIsKeptForNobody(keepThing(n, newThing, by_)))
  ensures (inv(n) ==> canKeepThing(n, newThing, by_) ==> stepOnlyDoneOrRemovedLeavesTheList(n, "keepThing", keepThing(n, newThing, by_)))
  ensures (inv(n) ==> canKeepThing(n, newThing, by_) ==> stepOnlySheAddsToTheList(n, "keepThing", keepThing(n, newThing, by_)))
  ensures (inv(n) ==> canKeepThing(n, newThing, by_) ==> stepOpeningKeepsEveryThing(n, "keepThing", keepThing(n, newThing, by_)))
{
  if inv(n) && canKeepThing(n, newThing, by_) {
    var added := asKept(n, newThing);
    var others := othersThan(n, newThing);
    var after := keepThing(n, newThing, by_);
    var differs := (t: KeptThing) => !(sameTask(t, added));
    var same := (t: KeptThing) => sameTask(t, added);
    FilterFewer(differs, (t: KeptThing) => !(sameTask(t, asKept(n, newThing))), n.things);
    FilterFewer((t: KeptThing) => !(sameTask(t, asKept(n, newThing))), differs, n.things);
    FewerStillOnce(n.things, (t: KeptThing) => !(sameTask(t, asKept(n, newThing))));
    OnceView(n.things);
    OnceView(others);
    OnceView(after.things);
    forall t | t in after.things
      ensures |ProofLib.Filter((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), after.things)| == 1 && validThing(t) && t.id < after.nextId
    {
      ProofLib.FilterAppend((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), others, added);
      if t in others {
        assert !(t.id == added.id || sameTask(added, t));
      } else {
        assert t == added;
        ProofLib.FilterNone((o: KeptThing) => ((o.id == added.id) || sameTask(o, added)), others);
      }
    }
    FilterSplit(differs, same, n.things);
    if exists m :: m in n.things && same(m) {
      var m :| m in n.things && same(m);
      FilterFewer(same, (o: KeptThing) => ((o.id == m.id) || sameTask(o, m)), n.things);
    } else {
      ProofLib.FilterNone(same, n.things);
    }
    assert |others| + 1 >= |n.things|;
  }
}

lemma removeThing_ensures(n: Intents, id: int, by_: IntentActor)
  ensures (inv(n) ==> canRemoveThing(n, id, by_) ==> alwaysTheListIsWhole(removeThing(n, id, by_)))
  ensures (inv(n) ==> canRemoveThing(n, id, by_) ==> alwaysNothingIsKeptForNobody(removeThing(n, id, by_)))
  ensures (inv(n) ==> canRemoveThing(n, id, by_) ==> stepOnlyDoneOrRemovedLeavesTheList(n, "removeThing", removeThing(n, id, by_)))
  ensures (inv(n) ==> canRemoveThing(n, id, by_) ==> stepOnlySheAddsToTheList(n, "removeThing", removeThing(n, id, by_)))
  ensures (inv(n) ==> canRemoveThing(n, id, by_) ==> stepOpeningKeepsEveryThing(n, "removeThing", removeThing(n, id, by_)))
{
  if inv(n) && canRemoveThing(n, id, by_) {
    RemovedStillWhole(n, id);
  }
}

lemma finishThing_ensures(n: Intents, id: int, by_: IntentActor)
  ensures (inv(n) ==> canFinishThing(n, id, by_) ==> alwaysTheListIsWhole(finishThing(n, id, by_)))
  ensures (inv(n) ==> canFinishThing(n, id, by_) ==> alwaysNothingIsKeptForNobody(finishThing(n, id, by_)))
  ensures (inv(n) ==> canFinishThing(n, id, by_) ==> stepOnlyDoneOrRemovedLeavesTheList(n, "finishThing", finishThing(n, id, by_)))
  ensures (inv(n) ==> canFinishThing(n, id, by_) ==> stepOnlySheAddsToTheList(n, "finishThing", finishThing(n, id, by_)))
  ensures (inv(n) ==> canFinishThing(n, id, by_) ==> stepOpeningKeepsEveryThing(n, "finishThing", finishThing(n, id, by_)))
{
  if inv(n) && canFinishThing(n, id, by_) {
    RemovedStillWhole(n, id);
  }
}

lemma openThing_ensures(n: Intents, id: int, by_: IntentActor)
  ensures (inv(n) ==> canOpenThing(n, id, by_) ==> alwaysTheListIsWhole(openThing(n, id, by_)))
  ensures (inv(n) ==> canOpenThing(n, id, by_) ==> alwaysNothingIsKeptForNobody(openThing(n, id, by_)))
  ensures (inv(n) ==> canOpenThing(n, id, by_) ==> stepOnlyDoneOrRemovedLeavesTheList(n, "openThing", openThing(n, id, by_)))
  ensures (inv(n) ==> canOpenThing(n, id, by_) ==> stepOnlySheAddsToTheList(n, "openThing", openThing(n, id, by_)))
  ensures (inv(n) ==> canOpenThing(n, id, by_) ==> stepOpeningKeepsEveryThing(n, "openThing", openThing(n, id, by_)))
{
  if inv(n) && canOpenThing(n, id, by_) {
    var after := openThing(n, id, by_);
    OnceView(n.things);
    OnceView(after.things);
    forall t | t in after.things
      ensures |ProofLib.Filter((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), after.things)| == 1 && validThing(t) && t.id < after.nextId
    {
      var i :| 0 <= i < |after.things| && after.things[i] == t;
      var was := n.things[i];
      assert was in n.things;
      FilterMapped((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), n.things, after.things);
      FilterFewer((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), (o: KeptThing) => ((o.id == was.id) || sameTask(o, was)), n.things);
      FilterFewer((o: KeptThing) => ((o.id == was.id) || sameTask(o, was)), (o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), n.things);
    }
  }
}

lemma startThing_ensures(n: Intents, id: int, startedTask: string, by_: IntentActor)
  ensures (inv(n) ==> canStartThing(n, id, startedTask, by_) ==> alwaysTheListIsWhole(startThing(n, id, startedTask, by_)))
  ensures (inv(n) ==> canStartThing(n, id, startedTask, by_) ==> alwaysNothingIsKeptForNobody(startThing(n, id, startedTask, by_)))
  ensures (inv(n) ==> canStartThing(n, id, startedTask, by_) ==> stepOnlyDoneOrRemovedLeavesTheList(n, "startThing", startThing(n, id, startedTask, by_)))
  ensures (inv(n) ==> canStartThing(n, id, startedTask, by_) ==> stepOnlySheAddsToTheList(n, "startThing", startThing(n, id, startedTask, by_)))
  ensures (inv(n) ==> canStartThing(n, id, startedTask, by_) ==> stepOpeningKeepsEveryThing(n, "startThing", startThing(n, id, startedTask, by_)))
{
  if inv(n) && canStartThing(n, id, startedTask, by_) {
    var after := startThing(n, id, startedTask, by_);
    OnceView(n.things);
    OnceView(after.things);
    forall t | t in after.things
      ensures |ProofLib.Filter((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), after.things)| == 1 && validThing(t) && t.id < after.nextId
    {
      var i :| 0 <= i < |after.things| && after.things[i] == t;
      var was := n.things[i];
      assert was in n.things;
      FilterMapped((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), n.things, after.things);
      FilterFewer((o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), (o: KeptThing) => ((o.id == was.id) || sameTask(o, was)), n.things);
      FilterFewer((o: KeptThing) => ((o.id == was.id) || sameTask(o, was)), (o: KeptThing) => ((o.id == t.id) || sameTask(o, t)), n.things);
    }
  }
}
