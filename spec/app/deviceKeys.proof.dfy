lemma lawAnsweringHerOnlyQuestionLetsTheTaskGoOn_ensures(r: app__websiteRequests_WebsiteRequests, id: int, choice: app__websiteRequests_Choice, answeredBy: app__websiteRequests_WebsiteActor, workspaceAdmits: bool)
  ensures (lawAnsweringHerOnlyQuestionLetsTheTaskGoOn(r, id, choice, answeredBy, workspaceAdmits) == true)
{
  app__websiteRequests_lawAnsweringTheOnlyMessageReleasesThePage_ensures(r, id, choice, answeredBy);
}

lemma lawBackMovesOnlyTheTabInFront_ensures(b: app__browser_Browser)
  ensures (lawBackMovesOnlyTheTabInFront(b) == true)
{
  if app__browser_canGoBack(b) {
    var after := app__browser_goBack(b);
    if app__browser_activeTab(b).cursor > 0 {
      forall t | t in after.tabs
        ensures t.id == b.selected || keptAsItWas(b, t)
      {
        var i :| 0 <= i < |after.tabs| && after.tabs[i] == t;
        if b.tabs[i].id != b.selected {
          assert t == b.tabs[i];
        }
      }
    } else {
      assert app__browser_returnsToOpener(b);
      var o :| o in b.tabs && o.id == app__browser_openerOf(b);
      assert o.id != b.selected;
      ClosedTabsKept(b, b.selected);
      var closed := app__browser_closeTab(b, b.selected);
      assert after == app__browser_selectTab(closed, app__browser_openerOf(b));
      assert |after.tabs| == |closed.tabs|;
      forall t | t in after.tabs
        ensures t.id == b.selected || keptAsItWas(b, t)
      {
        var i :| 0 <= i < |after.tabs| && after.tabs[i] == t;
        var c := closed.tabs[i];
        assert c in closed.tabs;
        assert t.id == c.id && t.history == c.history && t.cursor == c.cursor;
        assert keptAsItWas(b, c);
        var u :| u in b.tabs && u.id == c.id && u.history == c.history && u.cursor == c.cursor;
        assert keptAsItWas(b, t);
      }
    }
  }
}

lemma ClosedTabsKept(b: app__browser_Browser, id: int)
  requires exists o :: o in b.tabs && o.id != id
  ensures forall c :: c in app__browser_closeTab(b, id).tabs ==> keptAsItWas(b, c)
{
  CloseTabBody(b, id);
  var kept := ProofLib.Filter((t: app__browser_Tab) => (t.id != id), b.tabs);
  var o :| o in b.tabs && o.id != id;
  ProofLib.FilterMember((t: app__browser_Tab) => (t.id != id), b.tabs, o);
  forall c | c in app__browser_closeTab(b, id).tabs
    ensures keptAsItWas(b, c)
  {
    var i :| 0 <= i < |app__browser_closeTab(b, id).tabs| && app__browser_closeTab(b, id).tabs[i] == c;
    var k := kept[i];
    assert c.id == k.id && c.history == k.history && c.cursor == k.cursor;
    ProofLib.FilterMember((t: app__browser_Tab) => (t.id != id), b.tabs, k);
  }
}

lemma CloseTabBody(b: app__browser_Browser, id: int)
  ensures app__browser_closeTab(b, id) == (
  var local_0 := ProofLib.Filter((t: app__browser_Tab) => (t.id != id), b.tabs);
  var local_1 := app__browser_nthOr1_app__browser(local_0, (|local_0| - 1), app__browser_blankTab(b.nextId, (b.serial + 1)));
  app__browser_addressClosed((if (|local_0| == 0) then [local_1] else seq(|local_0|, i_map requires 0 <= i_map < |local_0| => var t := local_0[i_map]; (if ((b.selected == id) && (t.id == local_1.id)) then t.(recency := (b.serial + 1)) else t))), b).(selected := (if (b.selected == id) then local_1.id else b.selected), nextId := (if (|local_0| == 0) then (b.nextId + 1) else b.nextId), serial := (b.serial + 1)))
{
}
