lemma CountedSomewhere<T>(f: (int, T) -> int, p: T -> bool, init: int, xs: seq<T>)
  requires forall a, x :: f(a, x) == (if p(x) then a + 1 else a)
  ensures Std.Collections.Seq.FoldLeft(f, init, xs) > init ==> exists i :: 0 <= i < |xs| && p(xs[i])
  decreases |xs|
{
  if |xs| > 0 {
    CountedSomewhere(f, p, f(init, xs[0]), xs[1..]);
    if !p(xs[0]) && Std.Collections.Seq.FoldLeft(f, init, xs) > init {
      var i :| 0 <= i < |xs[1..]| && p(xs[1..][i]);
      assert p(xs[i + 1]);
    }
  }
}

lemma lawWaitingCountsOnlySentApplications_ensures(s: Benefits)
  ensures (lawWaitingCountsOnlySentApplications(s) == true)
{
  CountedSomewhere((n: int, k: BenefitCase) => (if (k.phase.SentUnconfirmed? || k.phase.Submitted?) then (n + 1) else n), (k: BenefitCase) => k.phase.SentUnconfirmed? || k.phase.Submitted?, 0, s.cases);
  if sentCount(s) > 0 {
    var i :| 0 <= i < |s.cases| && (s.cases[i].phase.SentUnconfirmed? || s.cases[i].phase.Submitted?);
    assert s.cases[i] in s.cases;
  }
}

lemma lawMayQualifyCountsOnlyProgramsAPathMeets_ensures(s: Benefits)
  ensures (lawMayQualifyCountsOnlyProgramsAPathMeets(s) == true)
{
  CountedSomewhere((n: int, prog: Program) => (if ((isMayQualify(screen(s.facts, s.alreadyHas, prog, s.catalog, s.today)) && !((prog.id in s.notForMe))) && !((exists k :: k in s.cases && ((k.program == prog.id) && isOpen(k))))) then (n + 1) else n), (prog: Program) => isMayQualify(screen(s.facts, s.alreadyHas, prog, s.catalog, s.today)) && !((prog.id in s.notForMe)) && !((exists k :: k in s.cases && ((k.program == prog.id) && isOpen(k)))), 0, s.catalog.programs);
  if mayQualifyCount(s) > 0 {
    var i :| 0 <= i < |s.catalog.programs| && isMayQualify(screen(s.facts, s.alreadyHas, s.catalog.programs[i], s.catalog, s.today));
    assert s.catalog.programs[i] in s.catalog.programs;
  }
}
