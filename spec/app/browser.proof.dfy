lemma openTab_ensures(b: Browser)
  ensures (inv(b) ==> alwaysTabsAreWellFormed(openTab(b)))
  ensures (inv(b) ==> alwaysTabIdentifiersAreUnique(openTab(b)))
  ensures (inv(b) ==> alwaysSelectedTabExists(openTab(b)))
  ensures (inv(b) ==> alwaysBrowserCountersAreValid(openTab(b)))
  ensures (inv(b) ==> alwaysOnlyALoadedPageIsSecure(openTab(b)))
  ensures (inv(b) ==> alwaysRecentDestinationsAreDistinct(openTab(b)))
  ensures (inv(b) ==> stepRevisionNeverMovesBack(b, openTab(b)))
{
  if inv(b) { OpenTabFromKeepsRules(b, 0); }
}

lemma OpenTabFromKeepsRules(b: Browser, opener: int)
  requires inv(b)
  ensures inv(openTabFrom(opener, b)) && openTabFrom(opener, b).revision >= b.revision
{
  TabKeysBridge(b);
  TabKeysBridge(openTabFrom(opener, b));
  RecentBridge(b);
  RecentBridge(openTabFrom(opener, b));
  assert forall i :: 0 <= i < |b.tabs| ==> b.tabs[i] in b.tabs;
}

lemma closeBrowser_ensures(b: Browser)
  ensures (inv(b) ==> alwaysTabsAreWellFormed(closeBrowser(b)))
  ensures (inv(b) ==> alwaysTabIdentifiersAreUnique(closeBrowser(b)))
  ensures (inv(b) ==> alwaysSelectedTabExists(closeBrowser(b)))
  ensures (inv(b) ==> alwaysBrowserCountersAreValid(closeBrowser(b)))
  ensures (inv(b) ==> alwaysOnlyALoadedPageIsSecure(closeBrowser(b)))
  ensures (inv(b) ==> alwaysRecentDestinationsAreDistinct(closeBrowser(b)))
  ensures (inv(b) ==> stepRevisionNeverMovesBack(b, closeBrowser(b)))
{
  if inv(b) { TabKeysBridge(closeBrowser(b)); }
}

lemma selectTab_ensures(b: Browser, id: int)
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysTabsAreWellFormed(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysTabIdentifiersAreUnique(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysSelectedTabExists(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysBrowserCountersAreValid(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysOnlyALoadedPageIsSecure(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> alwaysRecentDestinationsAreDistinct(selectTab(b, id)))
  ensures (inv(b) ==> canSelectTab(b, id) ==> stepRevisionNeverMovesBack(b, selectTab(b, id)))
{
  if inv(b) && canSelectTab(b, id) { MappedTabKeys(b, selectTab(b, id)); }
}

lemma navigate_ensures(b: Browser, url: string)
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysTabsAreWellFormed(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysTabIdentifiersAreUnique(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysSelectedTabExists(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysBrowserCountersAreValid(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysOnlyALoadedPageIsSecure(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> alwaysRecentDestinationsAreDistinct(navigate(b, url)))
  ensures (inv(b) ==> canNavigate(b, url) ==> stepRevisionNeverMovesBack(b, navigate(b, url)))
{
  if inv(b) && canNavigate(b, url) {
    var after := navigate(b, url);
    MappedTabKeys(b, after);
    forall t | t in b.tabs && t.id == b.selected
      ensures |navigated(t, url, b.revision + 1).history| == t.cursor + 2
    { HistoryPrefixLength(t.history, t.cursor); }
  }
}

lemma pageMoved_ensures(b: Browser, url: string)
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysTabsAreWellFormed(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysTabIdentifiersAreUnique(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysSelectedTabExists(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysBrowserCountersAreValid(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysOnlyALoadedPageIsSecure(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> alwaysRecentDestinationsAreDistinct(pageMoved(b, url)))
  ensures (inv(b) ==> canPageMoved(b, url) ==> stepRevisionNeverMovesBack(b, pageMoved(b, url)))
{
  if inv(b) && canPageMoved(b, url) {
    if url == "" {
      reload_ensures(b);
    } else {
      navigate_ensures(b, url);
      var n := navigate(b, url);
      assert pageMoved(b, url) == n.(editingAddress := b.editingAddress, addressDraft := b.addressDraft, emptyAddressNotice := b.emptyAddressNotice);
      assert pageMoved(b, url).tabs == n.tabs && pageMoved(b, url).selected == n.selected;
    }
  }
}

lemma tabMoved_ensures(b: Browser, id: int, url: string)
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysTabsAreWellFormed(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysTabIdentifiersAreUnique(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysSelectedTabExists(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysBrowserCountersAreValid(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysOnlyALoadedPageIsSecure(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> alwaysRecentDestinationsAreDistinct(tabMoved(b, id, url)))
  ensures (inv(b) ==> canTabMoved(b, id, url) ==> stepRevisionNeverMovesBack(b, tabMoved(b, id, url)))
{
  if inv(b) && canTabMoved(b, id, url) {
    if id == b.selected {
      pageMoved_ensures(b, url);
    } else {
      MappedTabKeys(b, tabMoved(b, id, url));
      forall t | t in b.tabs && t.id == id
        ensures |navigated(t, url, t.loadVersion).history| == t.cursor + 2
      { HistoryPrefixLength(t.history, t.cursor); }
    }
  }
}

lemma lawABackgroundTabMovingKeepsTheSelectedPage_ensures(b: Browser, id: int, url: string)
  ensures (lawABackgroundTabMovingKeepsTheSelectedPage(b, id, url) == true)
{
  if canTabMoved(b, id, url) && id != b.selected {
    var after := tabMoved(b, id, url);
    ProofLib.FilterPointwise((t: Tab) => (t.id == b.selected), (t: Tab) => (t.id == b.selected),
      (x: Tab, y: Tab) => (x.id == b.selected ==> x == y), b.tabs, after.tabs);
    LookupFilter(b, b.selected);
    LookupFilter(after, after.selected);
    var before := ProofLib.Filter((t: Tab) => (t.id == b.selected), b.tabs);
    if |before| > 0 {
      ProofLib.FilterMember((t: Tab) => (t.id == b.selected), b.tabs, before[|before|-1]);
    }
  }
}

lemma lawNoLoadFinishesOnABackgroundTabsMove_ensures(b: Browser, id: int, url: string, loadVersion: int, result: Load)
  ensures (lawNoLoadFinishesOnABackgroundTabsMove(b, id, url, loadVersion, result) == true)
{
  if canTabMoved(b, id, url) && id != b.selected {
    var after := tabMoved(b, id, url);
    ProofLib.FilterPointwise((t: Tab) => (t.id == id), (t: Tab) => (t.id == id),
      (x: Tab, y: Tab) => (x.id == id ==> x.load == y.load), b.tabs, after.tabs);
    LookupFilter(b, id);
    LookupFilter(after, id);
  }
}

lemma goBack_ensures(b: Browser)
  ensures (inv(b) ==> canGoBack(b) ==> alwaysTabsAreWellFormed(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> alwaysTabIdentifiersAreUnique(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> alwaysSelectedTabExists(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> alwaysBrowserCountersAreValid(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> alwaysOnlyALoadedPageIsSecure(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> alwaysRecentDestinationsAreDistinct(goBack(b)))
  ensures (inv(b) ==> canGoBack(b) ==> stepRevisionNeverMovesBack(b, goBack(b)))
{
  if inv(b) && canGoBack(b) {
    if activeTab(b).cursor > 0 {
      MappedTabKeys(b, goBack(b));
      forall t | t in b.tabs && t.id == b.selected ensures t.cursor > 0
      { TabByItsIdentifier(b, t); }
    } else {
      var o := openerOf(b);
      var closed := closeTab(b, b.selected);
      closeTab_ensures(b, b.selected);
      var t :| t in b.tabs && t.id == o;
      CloseTabsFilter(b, b.selected);
      var remaining := ProofLib.Filter((x: Tab) => (x.id != b.selected), b.tabs);
      ProofLib.FilterMember((x: Tab) => (x.id != b.selected), b.tabs, t);
      var i :| 0 <= i < |remaining| && remaining[i] == t;
      assert closed.tabs[i].id == o;
      assert closed.tabs[i] in closed.tabs;
      assert hasTab(closed, o);
      selectTab_ensures(closed, o);
    }
  }
}

lemma goForward_ensures(b: Browser)
  ensures (inv(b) ==> canGoForward(b) ==> alwaysTabsAreWellFormed(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> alwaysTabIdentifiersAreUnique(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> alwaysSelectedTabExists(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> alwaysBrowserCountersAreValid(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> alwaysOnlyALoadedPageIsSecure(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> alwaysRecentDestinationsAreDistinct(goForward(b)))
  ensures (inv(b) ==> canGoForward(b) ==> stepRevisionNeverMovesBack(b, goForward(b)))
{
  if inv(b) && canGoForward(b) {
    MappedTabKeys(b, goForward(b));
    forall t | t in b.tabs && t.id == b.selected ensures t.cursor + 1 < |t.history|
    { TabByItsIdentifier(b, t); }
  }
}

lemma reload_ensures(b: Browser)
  ensures (inv(b) ==> canReload(b) ==> alwaysTabsAreWellFormed(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> alwaysTabIdentifiersAreUnique(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> alwaysSelectedTabExists(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> alwaysBrowserCountersAreValid(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> alwaysOnlyALoadedPageIsSecure(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> alwaysRecentDestinationsAreDistinct(reload(b)))
  ensures (inv(b) ==> canReload(b) ==> stepRevisionNeverMovesBack(b, reload(b)))
{
  if inv(b) && canReload(b) { MappedTabKeys(b, reload(b)); }
}

lemma rememberPagePosition_ensures(b: Browser, scroll: int, pagePanel: string)
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysTabsAreWellFormed(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysTabIdentifiersAreUnique(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysSelectedTabExists(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysBrowserCountersAreValid(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysOnlyALoadedPageIsSecure(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> alwaysRecentDestinationsAreDistinct(rememberPagePosition(b, scroll, pagePanel)))
  ensures (inv(b) ==> canRememberPagePosition(b, scroll) ==> stepRevisionNeverMovesBack(b, rememberPagePosition(b, scroll, pagePanel)))
{
  if inv(b) && canRememberPagePosition(b, scroll) { MappedTabKeys(b, rememberPagePosition(b, scroll, pagePanel)); }
}

lemma focusField_ensures(b: Browser, id: int, focused: bool)
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysTabsAreWellFormed(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysTabIdentifiersAreUnique(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysSelectedTabExists(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysBrowserCountersAreValid(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysOnlyALoadedPageIsSecure(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> alwaysRecentDestinationsAreDistinct(focusField(b, id, focused)))
  ensures (inv(b) ==> canFocusField(b, id, focused) ==> stepRevisionNeverMovesBack(b, focusField(b, id, focused)))
{
  if inv(b) && canFocusField(b, id, focused) { MappedTabKeys(b, focusField(b, id, focused)); }
}

lemma zoomPage_ensures(b: Browser, percent: int)
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysTabsAreWellFormed(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysTabIdentifiersAreUnique(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysSelectedTabExists(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysBrowserCountersAreValid(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysOnlyALoadedPageIsSecure(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> alwaysRecentDestinationsAreDistinct(zoomPage(b, percent)))
  ensures (inv(b) ==> canZoomPage(b, percent) ==> stepRevisionNeverMovesBack(b, zoomPage(b, percent)))
{
  if inv(b) && canZoomPage(b, percent) { MappedTabKeys(b, zoomPage(b, percent)); }
}

lemma removeRecent_ensures(b: Browser, url: string)
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysTabsAreWellFormed(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysTabIdentifiersAreUnique(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysSelectedTabExists(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysBrowserCountersAreValid(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysOnlyALoadedPageIsSecure(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> alwaysRecentDestinationsAreDistinct(removeRecent(b, url)))
  ensures (inv(b) ==> canRemoveRecent(b, url) ==> stepRevisionNeverMovesBack(b, removeRecent(b, url)))
{
  if inv(b) && canRemoveRecent(b, url) {
    var after := removeRecent(b, url);
    RecentBridge(b); RecentBridge(after); RemoveRecentFilter(b, url);
    ProofLib.FilterKeepsDistinctBy((visit: string) => (visit != url), b.recent, (url: string) => url);
    forall visit | visit in after.recent ensures visit != ""
    { ProofLib.FilterMember((visit: string) => (visit != url), b.recent, visit); }
  }
}

lemma finishPageLoad_ensures(b: Browser, id: int, loadVersion: int, result: Load, secure: bool, endedAt: string)
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysTabsAreWellFormed(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysTabIdentifiersAreUnique(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysSelectedTabExists(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysBrowserCountersAreValid(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysOnlyALoadedPageIsSecure(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> alwaysRecentDestinationsAreDistinct(finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
  ensures (inv(b) ==> canFinishPageLoad(b, id, loadVersion, result, endedAt) ==> stepRevisionNeverMovesBack(b, finishPageLoad(b, id, loadVersion, result, secure, endedAt)))
{
  if inv(b) && canFinishPageLoad(b, id, loadVersion, result, endedAt) { FinishedLoadKeepsRules(b, id, loadVersion, result, secure, endedAt); }
}

lemma stayOnPage_ensures(b: Browser, id: int, loadVersion: int)
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysTabsAreWellFormed(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysTabIdentifiersAreUnique(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysSelectedTabExists(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysBrowserCountersAreValid(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysOnlyALoadedPageIsSecure(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> alwaysRecentDestinationsAreDistinct(stayOnPage(b, id, loadVersion)))
  ensures (inv(b) ==> canStayOnPage(b, id, loadVersion) ==> stepRevisionNeverMovesBack(b, stayOnPage(b, id, loadVersion)))
{
  if inv(b) && canStayOnPage(b, id, loadVersion) {
    MappedTabKeys(b, stayOnPage(b, id, loadVersion));
    forall t | t in b.tabs && t.id == id ensures 0 <= t.left.cursor < |t.left.history|
    { TabByItsIdentifier(b, t); }
  }
}

lemma lawStayingKeepsThePageSheWasOn_ensures(b: Browser, id: int, loadVersion: int)
  ensures (lawStayingKeepsThePageSheWasOn(b, id, loadVersion) == true)
{
  if canStayOnPage(b, id, loadVersion) {
    var after := stayOnPage(b, id, loadVersion);
    ProofLib.FilterPointwise((t: Tab) => (t.id == id), (t: Tab) => (t.id == id),
      (x: Tab, y: Tab) => (x.id == id ==> y == x.(history := x.left.history, cursor := x.left.cursor, load := Load.Loaded, secure := x.left.secure)),
      b.tabs, after.tabs);
    LookupFilter(b, id);
    LookupFilter(after, id);
    var member :| member in b.tabs && member.id == id;
    ProofLib.FilterMember((t: Tab) => (t.id == id), b.tabs, member);
    var matches := ProofLib.Filter((t: Tab) => (t.id == id), b.tabs);
    var found := matches[|matches| - 1];
    ProofLib.FilterMember((t: Tab) => (t.id == id), b.tabs, found);
  }
}

lemma FinishedLoadKeepsRules(b: Browser, id: int, loadVersion: int, result: Load, secure: bool, endedAt: string)
  requires inv(b) && loadIsCurrent(b, id, loadVersion, result)
  ensures inv(finishPageLoad(b, id, loadVersion, result, secure, endedAt))
  ensures stepRevisionNeverMovesBack(b, finishPageLoad(b, id, loadVersion, result, secure, endedAt))
{
  var after := finishPageLoad(b, id, loadVersion, result, secure, endedAt);
  forall t | t in b.tabs ensures |endedAtCursor(t, endedAt).history| == |t.history|
  { if endedAt != "" { EndedAtFold(t.history, t.cursor, endedAt); } }
  MappedTabKeys(b, after); RecentBridge(b); RecentBridge(after); FinishRecentFilter(b, id, loadVersion, result, secure, endedAt);
  var url := if endedAt == "" then tabUrl(tabById(b, id)) else endedAt;
  if result.Loaded? && url != "" {
    var kept := ProofLib.Filter((visit: string) => (visit != url), b.recent);
    ProofLib.FilterKeepsDistinctBy((visit: string) => (visit != url), b.recent, (url: string) => url);
    forall visit | visit in kept ensures visit != "" && visit != url
    { ProofLib.FilterMember((visit: string) => (visit != url), b.recent, visit); }
  }
}

lemma EndedAtFold(xs: seq<string>, cursor: int, endedAt: string)
  ensures |Std.Collections.Seq.FoldLeft((kept: seq<string>, visit: string) => (kept + [(if (|kept| == cursor) then endedAt else visit)]), [], xs)| == |xs|
  ensures 0 <= cursor < |xs| ==> Std.Collections.Seq.FoldLeft((kept: seq<string>, visit: string) => (kept + [(if (|kept| == cursor) then endedAt else visit)]), [], xs)[cursor] == endedAt
  decreases |xs|
{
  if |xs| > 0 {
    var rest := xs[..|xs|-1];
    var finalVisit := xs[|xs|-1];
    EndedAtFold(rest, cursor, endedAt);
    ProofLib.FoldLeftAppend((kept: seq<string>, visit: string) => (kept + [(if (|kept| == cursor) then endedAt else visit)]), [], rest, finalVisit);
    assert xs == rest + [finalVisit];
  }
}

lemma lawALoadRecordsWhereItEnded_ensures(endingTab: Tab, endedAt: string)
  ensures (lawALoadRecordsWhereItEnded(endingTab, endedAt) == true)
{
  EndedAtFold(endingTab.history, endingTab.cursor, endedAt);
}

lemma lawAFailedLoadOffersReload_ensures(b: Browser, loadVersion: int, endedAt: string)
  ensures (lawAFailedLoadOffersReload(b, loadVersion, endedAt) == true)
{
  if alwaysTabsAreWellFormed(b) && canFinishPageLoad(b, b.selected, loadVersion, Load.LoadFailed, endedAt) {
    var after := finishPageLoad(b, b.selected, loadVersion, Load.LoadFailed, false, endedAt);
    ProofLib.FilterPointwise((t: Tab) => (t.id == b.selected), (t: Tab) => (t.id == b.selected),
      (x: Tab, y: Tab) => (x.id == b.selected ==> y == endedAtCursor(x, endedAt).(load := Load.LoadFailed, secure := false)), b.tabs, after.tabs);
    LookupFilter(b, b.selected);
    LookupFilter(after, b.selected);
    var matches := ProofLib.Filter((t: Tab) => (t.id == b.selected), b.tabs);
    var found := matches[|matches|-1];
    ProofLib.FilterMember((t: Tab) => (t.id == b.selected), b.tabs, found);
    EndedAtFold(found.history, found.cursor, endedAt);
  }
}

lemma openWindow_ensures(b: Browser, url: string)
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysTabsAreWellFormed(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysTabIdentifiersAreUnique(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysSelectedTabExists(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysBrowserCountersAreValid(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysOnlyALoadedPageIsSecure(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> alwaysRecentDestinationsAreDistinct(openWindow(b, url)))
  ensures (inv(b) ==> canOpenWindow(b, url) ==> stepRevisionNeverMovesBack(b, openWindow(b, url)))
{
  if inv(b) && canOpenWindow(b, url) {
    OpenTabFromKeepsRules(b, b.selected);
    navigate_ensures(openTabFrom(b.selected, b), url);
  }
}

lemma TabKeysFilter(b: Browser)
  ensures alwaysTabIdentifiersAreUnique(b) == !(exists t :: t in b.tabs && !(|ProofLib.Filter((other: Tab) => (other.id == t.id), b.tabs)| == 1))
{
}

lemma TabKeysBridge(b: Browser)
  ensures alwaysTabIdentifiersAreUnique(b) <==> ProofLib.DistinctBy(b.tabs, (t: Tab) => t.id)
{
  TabKeysFilter(b);
  var xs := b.tabs;
  forall i | 0 <= i < |xs|
    ensures |ProofLib.Filter((other: Tab) => (other.id == xs[i].id), xs)| == 1 <==> forall j :: 0 <= j < |xs| && j != i ==> xs[j].id != xs[i].id
  {
    var t := xs[i];
    ProofLib.FilterCountOneIffUnique((other: Tab) => (other.id == t.id), xs, (t: Tab) => t.id, i);
  }
}

lemma MappedTabKeys(b: Browser, after: Browser)
  requires alwaysTabIdentifiersAreUnique(b)
  requires |after.tabs| == |b.tabs|
  requires forall i :: 0 <= i < |b.tabs| ==> after.tabs[i].id == b.tabs[i].id
  requires hasTab(b, after.selected)
  ensures alwaysTabIdentifiersAreUnique(after) && alwaysSelectedTabExists(after)
{
  TabKeysBridge(b);
  TabKeysBridge(after);
  var t :| t in b.tabs && t.id == after.selected;
  var i :| 0 <= i < |b.tabs| && b.tabs[i] == t;
  assert after.tabs[i] in after.tabs;
}

lemma LookupFilter(b: Browser, id: int)
  ensures tabById(b, id) == (var matches := ProofLib.Filter((t: Tab) => (t.id == id), b.tabs); if |matches| > 0 then matches[|matches|-1] else blankTab(0, 0))
{
}

lemma TabByItsIdentifier(b: Browser, t: Tab)
  requires inv(b) && t in b.tabs
  ensures tabById(b, t.id) == t
{
  LookupFilter(b, t.id);
  TabKeysBridge(b);
  var matches := ProofLib.Filter((other: Tab) => (other.id == t.id), b.tabs);
  ProofLib.FilterMember((other: Tab) => (other.id == t.id), b.tabs, t);
  assert |matches| > 0;
  var found := matches[|matches|-1];
  ProofLib.FilterMember((other: Tab) => (other.id == t.id), b.tabs, found);
  var i :| 0 <= i < |b.tabs| && b.tabs[i] == t;
  var j :| 0 <= j < |b.tabs| && b.tabs[j] == found;
  assert i == j;
}

lemma HistoryPrefixLength(xs: seq<string>, cursor: int)
  requires cursor >= 0
  ensures |Std.Collections.Seq.FoldLeft((kept: seq<string>, visit: string) => (if (|kept| <= cursor) then (kept + [visit]) else kept), [], xs)| == (if |xs| <= cursor + 1 then |xs| else cursor + 1)
  decreases |xs|
{
  if |xs| > 0 {
    var rest := xs[..|xs|-1];
    var finalVisit := xs[|xs|-1];
    HistoryPrefixLength(rest, cursor);
    ProofLib.FoldLeftAppend((kept: seq<string>, visit: string) => (if (|kept| <= cursor) then (kept + [visit]) else kept), [], rest, finalVisit);
    assert xs == rest + [finalVisit];
  }
}

lemma RecentFilter(b: Browser)
  ensures alwaysRecentDestinationsAreDistinct(b) == !(exists url :: url in b.recent && !((url != "") && (|ProofLib.Filter((visit: string) => (visit == url), b.recent)| == 1)))
{
}

lemma RecentBridge(b: Browser)
  ensures alwaysRecentDestinationsAreDistinct(b) <==> ((forall url :: url in b.recent ==> url != "") && ProofLib.DistinctBy(b.recent, (url: string) => url))
{
  RecentFilter(b);
  var xs := b.recent;
  if alwaysRecentDestinationsAreDistinct(b) {
    assert forall url :: url in xs ==> url != "";
    forall i, j | 0 <= i < |xs| && 0 <= j < |xs| && i != j
      ensures xs[i] != xs[j]
    {
      var url := xs[i];
      assert url in xs;
      assert |ProofLib.Filter((visit: string) => (visit == url), xs)| == 1;
      if xs[i] == xs[j] {
        ProofLib.FilterTwo((visit: string) => (visit == url), xs, i, j);
      }
    }
  }
  if (forall url :: url in xs ==> url != "") && ProofLib.DistinctBy(xs, (url: string) => url) {
    forall url | url in xs
      ensures url != "" && |ProofLib.Filter((visit: string) => (visit == url), xs)| == 1
    {
      var i :| 0 <= i < |xs| && xs[i] == url;
      ProofLib.FilterCountOneIffUnique((visit: string) => (visit == url), xs, (url: string) => url, i);
    }
  }
}

lemma RemoveRecentFilter(b: Browser, url: string)
  ensures removeRecent(b, url).recent == ProofLib.Filter((visit: string) => (visit != url), b.recent)
{
}

lemma FinishRecentFilter(b: Browser, id: int, loadVersion: int, result: Load, secure: bool, endedAt: string)
  ensures finishPageLoad(b, id, loadVersion, result, secure, endedAt).recent == (var url := if endedAt == "" then tabUrl(tabById(b, id)) else endedAt;
    if result.Loaded? && url != "" then [url] + ProofLib.Filter((visit: string) => (visit != url), b.recent) else b.recent)
{
}

lemma CloseTabsFilter(b: Browser, id: int)
  ensures closeTab(b, id) == (
    var remaining := ProofLib.Filter((t: Tab) => (t.id != id), b.tabs);
    var replacement := if |remaining| > 0 then remaining[|remaining|-1] else blankTab(b.nextId, b.serial+1);
    b.(tabs := (if |remaining| == 0 then [replacement] else
      seq(|remaining|, i requires 0 <= i < |remaining| => var t := remaining[i];
        if b.selected == id && t.id == replacement.id then t.(recency := b.serial+1) else t)),
      selected := (if b.selected == id then replacement.id else b.selected),
      nextId := (if |remaining| == 0 then b.nextId+1 else b.nextId),
      serial := b.serial+1, revision := b.revision+1, editingAddress := false,
      addressDraft := "", emptyAddressNotice := false))
{
}

lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  TabKeysBridge(initialHolds());
  RecentBridge(initialHolds());
}

lemma closeTab_ensures(b: Browser, id: int)
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysTabsAreWellFormed(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysTabIdentifiersAreUnique(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysSelectedTabExists(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysBrowserCountersAreValid(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysOnlyALoadedPageIsSecure(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> alwaysRecentDestinationsAreDistinct(closeTab(b, id)))
  ensures (inv(b) ==> canCloseTab(b, id) ==> stepRevisionNeverMovesBack(b, closeTab(b, id)))
{
  if inv(b) && canCloseTab(b, id) {
    var after := closeTab(b, id);
    CloseTabsFilter(b, id);
    TabKeysBridge(b);
    TabKeysBridge(after);
    var kept := ProofLib.Filter((t: Tab) => (t.id != id), b.tabs);
    ProofLib.FilterKeepsDistinctBy((t: Tab) => (t.id != id), b.tabs, (t: Tab) => t.id);
    forall t | t in kept ensures t in b.tabs && t.id != id
    { ProofLib.FilterMember((t: Tab) => (t.id != id), b.tabs, t); }
    if |kept| == 0 {
      var current :| current in b.tabs && current.id == b.selected;
      ProofLib.FilterMember((t: Tab) => (t.id != id), b.tabs, current);
      assert b.selected == id;
    } else {
      var chosen := if b.selected == id then kept[|kept|-1].id else b.selected;
      var middle := b.(tabs := kept, selected := chosen);
      TabKeysBridge(middle);
      if b.selected == id {
        assert kept[|kept|-1] in kept;
      } else {
        var current :| current in b.tabs && current.id == b.selected;
        ProofLib.FilterMember((t: Tab) => (t.id != id), b.tabs, current);
        assert current in kept;
      }
      MappedTabKeys(middle, after);
      forall i | 0 <= i < |after.tabs| ensures after.tabs[i].id == kept[i].id && kept[i] in b.tabs
      { }
    }
  }
}
