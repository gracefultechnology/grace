lemma raise_ensures(n: Notices, source: Source, offer: Offer, subject: string, told: Told, observed: bool, by_: NoticeActor)
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysOneToastAtATime(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysAWaitingToastShowsWhenItCan(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysEachActionFitsItsSource(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysEachNoticeHasItsOwnNumber(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysNothingCoversADecision(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysOneCauseInOrder(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysOneSlotForNotices(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysNoSheetDuringACall(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysTheCarComesFirst(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysASheetIsADueReminder(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysADueSheetWakesASleepingTablet(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysNotificationsAreDueReminders(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> alwaysNoToastInTheBackground(raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> stepBackOnlineIsToldOnce(n, "raise", raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> stepADropTakesBackOnlineAway(n, "raise", raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "raise", raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "raise", raise(n, source, offer, subject, told, observed, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, told, observed, by_) ==> stepAndroidOnlyInTheBackground(n, raise(n, source, offer, subject, told, observed, by_)))
{
  hide *;
  reveal canRaise, raise;
  if inv(n) && canRaise(n, source, offer, subject, told, observed, by_) {
    if inFront(n) {
      NoticeJoins(n, source, offer, subject, told, "raise");
    } else {
      assert raise(n, source, offer, subject, told, observed, by_) == n by { reveal withNotice; }
      LineFacts(n);
      LineKept(n, n, "raise");
    }
    LineFacts(n);
    reveal inv, stepBackOnlineIsToldOnce, stepADropTakesBackOnlineAway, stepOnlyReconnectingSaysBackOnline;
  }
}

lemma expire_ensures(n: Notices, id: int, elapsed: int, by_: NoticeActor)
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysOneToastAtATime(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysAWaitingToastShowsWhenItCan(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEachActionFitsItsSource(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEachNoticeHasItsOwnNumber(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNothingCoversADecision(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysOneCauseInOrder(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysOneSlotForNotices(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNoSheetDuringACall(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysTheCarComesFirst(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysASheetIsADueReminder(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysADueSheetWakesASleepingTablet(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNotificationsAreDueReminders(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNoToastInTheBackground(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepBackOnlineIsToldOnce(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepADropTakesBackOnlineAway(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepAndroidOnlyInTheBackground(n, expire(n, id, elapsed, by_)))
{
  hide *;
  reveal inv, expire;
  if inv(n) && canExpire(n, id, elapsed, by_) {
    ShownCloses(n, "expire");
  }
}

lemma act_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysOneToastAtATime(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEachActionFitsItsSource(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNothingCoversADecision(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysOneCauseInOrder(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysOneSlotForNotices(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNoSheetDuringACall(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysTheCarComesFirst(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysASheetIsADueReminder(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysADueSheetWakesASleepingTablet(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNotificationsAreDueReminders(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNoToastInTheBackground(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, act(n, id, by_)))
{
  hide *;
  reveal inv, act;
  if inv(n) && canAct(n, id, by_) {
    ShownCloses(n, "act");
  }
}

lemma closeToast_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysOneToastAtATime(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEachActionFitsItsSource(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNothingCoversADecision(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysOneCauseInOrder(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysOneSlotForNotices(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNoSheetDuringACall(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysTheCarComesFirst(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysASheetIsADueReminder(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysADueSheetWakesASleepingTablet(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNotificationsAreDueReminders(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNoToastInTheBackground(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, closeToast(n, id, by_)))
{
  hide *;
  reveal inv, closeToast;
  if inv(n) && canCloseToast(n, id, by_) {
    ShownCloses(n, "closeToast");
  }
}

lemma withdraw_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysOneToastAtATime(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEachActionFitsItsSource(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNothingCoversADecision(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysOneCauseInOrder(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysOneSlotForNotices(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNoSheetDuringACall(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysTheCarComesFirst(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysASheetIsADueReminder(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysADueSheetWakesASleepingTablet(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNotificationsAreDueReminders(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNoToastInTheBackground(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, withdraw(n, id, by_)))
{
  hide *;
  reveal inv, withdraw, inFront;
  if inv(n) && canWithdraw(n, id, by_) {
    var p := (x: Notice) => leaves(x, id);
    var after := withdraw(n, id, by_);
    var m := n.(waiting := ProofLib.Filter(p, n.waiting));
    assert after == withShown(ProofLib.Filter(p, n.shown), m) by { reveal withoutNotice, ProofLib.Filter; }
    lawRemovingLeavesTheRestInOrder_ensures(id, n);
    assert queued(after) == ProofLib.Filter(p, queued(n)) by { reveal lawRemovingLeavesTheRestInOrder, ProofLib.Filter; }
    LineFacts(n);
    ShownFilter(p, n.shown) by { reveal alwaysOneToastAtATime; }
    WithShownInvariants(ProofLib.Filter(p, n.shown), m);
    WithShownFields(ProofLib.Filter(p, n.shown), m);
    NumbersKeptFilter(n, after, p);
    if !inFront(n) { ProofLib.FilterNil(p, queued(n)); }
    LineKept(n, after, "withdraw");
    OldNoticesOnly(n, after, "withdraw");
  }
}

lemma cover_ensures(n: Notices, blocked: bool, by_: NoticeActor)
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysOneToastAtATime(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysAWaitingToastShowsWhenItCan(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEachActionFitsItsSource(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEachNoticeHasItsOwnNumber(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNothingCoversADecision(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysOneCauseInOrder(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysOneSlotForNotices(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNoSheetDuringACall(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysTheCarComesFirst(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysASheetIsADueReminder(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysADueSheetWakesASleepingTablet(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNotificationsAreDueReminders(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNoToastInTheBackground(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepBackOnlineIsToldOnce(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepADropTakesBackOnlineAway(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepAndroidOnlyInTheBackground(n, cover(n, blocked, by_)))
{
  hide *;
  reveal inv, cover, inFront;
  if inv(n) && canCover(n, blocked, by_) {
    var after := cover(n, blocked, by_);
    LineFacts(n);
    lawCoveringKeepsTheLine_ensures(n, blocked, by_);
    assert queued(after) == queued(n) by { reveal lawCoveringKeepsTheLine; }
    if blocked {
      reveal alwaysOneToastAtATime, alwaysAWaitingToastShowsWhenItCan;
      assert inFront(after) == inFront(n);
    } else {
      WithShownInvariants(n.shown, n.(blocked := false)) by { reveal alwaysOneToastAtATime; }
      WithShownFields(n.shown, n.(blocked := false));
    }
    NumbersKeptSame(n, after);
    LineKept(n, after, "cover");
    OldNoticesOnly(n, after, "cover");
  }
}

lemma observeAccounts_ensures(n: Notices, signIn: string, noEmail: bool, by_: NoticeActor)
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysOneToastAtATime(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEachActionFitsItsSource(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNothingCoversADecision(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysOneCauseInOrder(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysOneSlotForNotices(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNoSheetDuringACall(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysTheCarComesFirst(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysASheetIsADueReminder(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysADueSheetWakesASleepingTablet(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNotificationsAreDueReminders(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNoToastInTheBackground(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepBackOnlineIsToldOnce(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepADropTakesBackOnlineAway(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepAndroidOnlyInTheBackground(n, observeAccounts(n, signIn, noEmail, by_)))
{
  if inv(n) && canObserveAccounts(n, signIn, noEmail, by_) {
    var after := observeAccounts(n, signIn, noEmail, by_);
    var a := n.(signIn := signIn, noEmail := noEmail, emailDays := if noEmail then n.emailDays else 0,
      emailToldToday := noEmail && n.emailToldToday,
      told := ProofLib.Filter((b: Banner) => stillTrue(b, signIn), n.told),
      toldToday := ProofLib.Filter((b: Banner) => stillTrue(b, signIn), n.toldToday));
    if bannerOf(a) != NoWaiting {
      NewsDropped(a);
      NewsDroppedFields(a);
      NewsDroppedShown(a);
      NumbersKeptSame(n, a);
      NumbersKeptFilter(a, after, (x: Notice) => !(isBackOnline(x)));
      if !inFront(a) { ProofLib.FilterNil((x: Notice) => !(isBackOnline(x)), queued(a)); }
    } else {
      NumbersKeptSame(n, after);
    }
  }
}

lemma observeConnection_ensures(n: Notices, online: bool, by_: NoticeActor)
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysOneToastAtATime(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysEachActionFitsItsSource(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNothingCoversADecision(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysOneCauseInOrder(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysOneSlotForNotices(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNoSheetDuringACall(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysTheCarComesFirst(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysASheetIsADueReminder(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysADueSheetWakesASleepingTablet(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNotificationsAreDueReminders(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNoToastInTheBackground(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepBackOnlineIsToldOnce(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepADropTakesBackOnlineAway(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepAndroidOnlyInTheBackground(n, observeConnection(n, online, by_)))
{
  hide *;
  reveal inv, observeConnection, inFront, queued;
  if inv(n) && canObserveConnection(n, online, by_) {
    var after := observeConnection(n, online, by_);
    LineFacts(n);
    if online && !n.online {
      var back := n.(online := true, told := ProofLib.Filter((b: Banner) => forgetOffline(b), n.told),
        toldToday := ProofLib.Filter((b: Banner) => forgetOffline(b), n.toldToday));
      NumbersKeptSame(n, back);
      assert alwaysOneToastAtATime(back) && alwaysAWaitingToastShowsWhenItCan(back) by {
        reveal alwaysOneToastAtATime, alwaysAWaitingToastShowsWhenItCan;
      }
      LineKept(n, back, "observeConnection");
      assert after == sayBackOnline("online", back) by { reveal ProofLib.Filter; }
      if after != back {
        assert inFront(back) && after == withNotice(Connectivity, NoOffer, "online", Happened, back) by { reveal sayBackOnline; }
        assert offerFits(Connectivity, NoOffer) by { reveal offerFits; }
        NoticeJoins(back, Connectivity, NoOffer, "online", Happened, "observeConnection");
      }
      assert after.online;
    } else if !online && n.online {
      var p := (x: Notice) => droppedLine(x, false);
      var m := n.(online := false, waiting := ProofLib.Filter(p, n.waiting));
      assert after == withShown(ProofLib.Filter(p, n.shown), m) by { reveal ProofLib.Filter; }
      QueuedWithShown(ProofLib.Filter(p, n.shown), m);
      FilterConcat(p, n.shown, n.waiting);
      reveal alwaysOneToastAtATime;
      ShownFilter(p, n.shown);
      WithShownInvariants(ProofLib.Filter(p, n.shown), m);
      WithShownFields(ProofLib.Filter(p, n.shown), m);
      if !inFront(n) { ProofLib.FilterNil(p, queued(n)); }
      NumbersKeptFilter(n, after, p);
      LineKept(n, after, "observeConnection");
      assert forall x :: x in queued(after) ==> !isBackOnline(x) by { reveal droppedLine; }
    } else {
      assert after == n;
      LineKept(n, n, "observeConnection");
    }
    reveal stepBackOnlineIsToldOnce, stepADropTakesBackOnlineAway, stepOnlyReconnectingSaysBackOnline;
    reveal stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue, stepAndroidOnlyInTheBackground;
  }
}

lemma openAndroidNotification_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysOneToastAtATime(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEachActionFitsItsSource(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNothingCoversADecision(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysOneCauseInOrder(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysOneSlotForNotices(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNoSheetDuringACall(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysTheCarComesFirst(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysASheetIsADueReminder(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysADueSheetWakesASleepingTablet(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNotificationsAreDueReminders(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNoToastInTheBackground(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, openAndroidNotification(n, subject, by_)))
{
  if inv(n) && canOpenAndroidNotification(n, subject, by_) {
    var after := openAndroidNotification(n, subject, by_);
    forall r: string
      ensures r in after.androidNotifications ==> r in n.androidNotifications
    {
      ProofLib.FilterMember((r: string) => (r != subject), n.androidNotifications, r);
    }
  }
}

lemma remind_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysOneToastAtATime(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEachActionFitsItsSource(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNothingCoversADecision(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysOneCauseInOrder(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysOneSlotForNotices(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNoSheetDuringACall(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysTheCarComesFirst(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysASheetIsADueReminder(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysADueSheetWakesASleepingTablet(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNotificationsAreDueReminders(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNoToastInTheBackground(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, remind(n, subject, by_)))
{
  hide *;
  reveal inv, inFront;
  if inv(n) && canRemind(n, subject, by_) {
    var after := remind(n, subject, by_);
    var due := n.(reminders := n.reminders + [subject]);
    var quiet := withoutNews(due.shown, due);
    if n.place.Background? && !n.managed {
      assert after == quiet.(androidNotifications := n.androidNotifications + [subject]) by { reveal remind; }
    } else {
      assert after == quiet by { reveal remind; }
    }
    LineFacts(n);
    assert queued(due) == queued(n) by { reveal queued; }
    assert alwaysOneToastAtATime(due) by { reveal alwaysOneToastAtATime; }
    NumbersKeptSame(n, due);
    NewsDropped(due);
    NewsDroppedFields(due);
    NewsDroppedShown(due);
    if !inFront(n) { ProofLib.FilterNil((x: Notice) => !(isBackOnline(x)), queued(due)); }
    NumbersKeptFilter(due, quiet, (x: Notice) => !(isBackOnline(x)));
    assert queued(after) == queued(quiet) by { reveal queued; }
    NumbersKeptSame(quiet, after);
    WaitingRulesHold(after);
    OldNoticesOnly(n, after, "remind");
    ReminderQueued(n, after, subject);
    assert alwaysOneToastAtATime(after) && alwaysAWaitingToastShowsWhenItCan(after) by {
      reveal alwaysOneToastAtATime, alwaysAWaitingToastShowsWhenItCan;
    }
    assert alwaysEachActionFitsItsSource(after) by { reveal alwaysEachActionFitsItsSource; }
    assert alwaysNoToastInTheBackground(after) by { reveal alwaysNoToastInTheBackground; }
    assert stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "remind", after) by {
      reveal stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue;
    }
  }
}

lemma dismissReminder_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysOneToastAtATime(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEachActionFitsItsSource(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNothingCoversADecision(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysOneCauseInOrder(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysOneSlotForNotices(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNoSheetDuringACall(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysTheCarComesFirst(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysASheetIsADueReminder(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysADueSheetWakesASleepingTablet(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNotificationsAreDueReminders(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNoToastInTheBackground(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, dismissReminder(n, subject, by_)))
{
  if inv(n) && canDismissReminder(n, subject, by_) {
    RemindersFiltered(subject, n);
    NumbersKeptSame(n, dismissReminder(n, subject, by_));
  }
}

lemma move_ensures(n: Notices, place: Place, by_: NoticeActor)
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysOneToastAtATime(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysAWaitingToastShowsWhenItCan(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEachActionFitsItsSource(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEachNoticeHasItsOwnNumber(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNothingCoversADecision(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysOneCauseInOrder(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysOneSlotForNotices(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNoSheetDuringACall(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysTheCarComesFirst(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysASheetIsADueReminder(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysADueSheetWakesASleepingTablet(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNotificationsAreDueReminders(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNoToastInTheBackground(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepBackOnlineIsToldOnce(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepADropTakesBackOnlineAway(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepAndroidOnlyInTheBackground(n, move(n, place, by_)))
{
  if inv(n) && canMove(n, place, by_) {
    if place.Background? || place.Asleep? || place.SetUp? {
      PostedReminders(n);
    } else {
      hide *;
      reveal inv, move, inFront;
      var m := n.(place := place);
      var after := move(n, place, by_);
      LineFacts(n);
      lawMovingInFrontKeepsTheLine_ensures(n, place, by_);
      assert queued(after) == queued(n) by { reveal lawMovingInFrontKeepsTheLine; }
      WithShownInvariants(n.shown, m) by { reveal alwaysOneToastAtATime; }
      WithShownFields(n.shown, m);
      NumbersKeptSame(n, after);
      LineKept(n, after, "move");
      OldNoticesOnly(n, after, "move");
    }
  }
}

lemma lawRemovingLeavesTheRestInOrder_ensures(id: int, n: Notices)
  ensures (lawRemovingLeavesTheRestInOrder(id, n) == true)
{
  hide *;
  reveal lawRemovingLeavesTheRestInOrder, withoutNotice, queued, ProofLib.Filter;
  var p := (x: Notice) => leaves(x, id);
  FilterConcat(p, n.shown, n.waiting);
  QueuedWithShown(ProofLib.Filter(p, n.shown), n.(waiting := ProofLib.Filter(p, n.waiting)));
}

lemma lawAWithdrawnNoticeIsGone_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (lawAWithdrawnNoticeIsGone(n, id, by_) == true)
{
  lawRemovingLeavesTheRestInOrder_ensures(id, n);
  forall x | x in queued(withdraw(n, id, by_))
    ensures x.id != id
  {
    ProofLib.FilterMember((x: Notice) => leaves(x, id), queued(n), x);
  }
}

lemma lawDismissedEverywhere_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (lawDismissedEverywhere(n, subject, by_) == true)
{
  if canDismissReminder(n, subject, by_) {
    RemindersFiltered(subject, n);
  }
}

lemma lawCoveringKeepsTheLine_ensures(n: Notices, blocked: bool, by_: NoticeActor)
  ensures (lawCoveringKeepsTheLine(n, blocked, by_) == true)
{
  hide *;
  reveal lawCoveringKeepsTheLine, cover, queued;
  if !blocked { QueuedWithShown(n.shown, n.(blocked := false)); }
}

lemma lawMovingInFrontKeepsTheLine_ensures(n: Notices, place: Place, by_: NoticeActor)
  ensures (lawMovingInFrontKeepsTheLine(n, place, by_) == true)
{
  hide *;
  reveal lawMovingInFrontKeepsTheLine, move, queued;
  if place.Home? || place.OtherScreen? { QueuedWithShown(n.shown, n.(place := place)); }
}

lemma FilterConcat(p: Notice -> bool, a: seq<Notice>, b: seq<Notice>)
  ensures ProofLib.Filter(p, a + b) == ProofLib.Filter(p, a) + ProofLib.Filter(p, b)
  decreases |a|
{
  if |a| == 0 {
    ProofLib.FilterNil(p, a);
    assert a + b == b;
  } else {
    ProofLib.FilterCons(p, a + b);
    ProofLib.FilterCons(p, a);
    assert (a + b)[1..] == a[1..] + b;
    FilterConcat(p, a[1..], b);
  }
}

lemma ShownFilter(p: Notice -> bool, s: seq<Notice>)
  requires |s| <= 1
  ensures |ProofLib.Filter(p, s)| <= 1
  ensures |s| == 0 ==> ProofLib.Filter(p, s) == []
{
  if |s| == 0 {
    ProofLib.FilterNil(p, s);
  } else {
    ProofLib.FilterCons(p, s);
    ProofLib.FilterNil(p, s[1..]);
  }
}

lemma RemindersFiltered(subject: string, n: Notices)
  ensures forall r :: r in withoutReminder(subject, n).reminders <==> r in n.reminders && r != subject
  ensures forall r :: r in withoutReminder(subject, n).androidNotifications <==> r in n.androidNotifications && r != subject
  ensures forall r :: r in withoutReminder(subject, n).dueSheet <==> r in n.dueSheet && r != subject
  ensures queued(withoutReminder(subject, n)) == queued(n)
  ensures withoutReminder(subject, n).nextId == n.nextId
{
  var after := withoutReminder(subject, n);
  assert after.reminders == ProofLib.Filter((r: string) => (r != subject), n.reminders);
  assert after.androidNotifications == ProofLib.Filter((r: string) => (r != subject), n.androidNotifications);
  assert after.dueSheet == ProofLib.Filter((r: string) => (r != subject), n.dueSheet);
  forall r: string
    ensures r in after.reminders <==> r in n.reminders && r != subject
    ensures r in after.androidNotifications <==> r in n.androidNotifications && r != subject
    ensures r in after.dueSheet <==> r in n.dueSheet && r != subject
  {
    ProofLib.FilterMember((r: string) => (r != subject), n.reminders, r);
    ProofLib.FilterMember((r: string) => (r != subject), n.androidNotifications, r);
    ProofLib.FilterMember((r: string) => (r != subject), n.dueSheet, r);
  }
}

lemma OwnNumbers(xs: seq<Notice>)
  ensures (forall x :: x in xs ==> hasItsOwnNumber(xs, x)) <==> ProofLib.DistinctBy(xs, (z: Notice) => z.id)
{
  forall i | 0 <= i < |xs|
    ensures hasItsOwnNumber(xs, xs[i]) <==> (forall j :: 0 <= j < |xs| && j != i ==> xs[j].id != xs[i].id)
  {
    var x := xs[i];
    assert hasItsOwnNumber(xs, x) <==> |ProofLib.Filter((y: Notice) => (y.id == x.id), xs)| == 1;
    ProofLib.FilterCountOneIffUnique((y: Notice) => (y.id == x.id), xs, (z: Notice) => z.id, i);
  }
}

lemma Numbered(n: Notices)
  ensures alwaysEachNoticeHasItsOwnNumber(n) <==>
    (forall x :: x in queued(n) ==> x.id < n.nextId) && ProofLib.DistinctBy(queued(n), (z: Notice) => z.id)
{
  OwnNumbers(queued(n));
}

lemma NumbersKeptSame(n: Notices, m: Notices)
  requires alwaysEachNoticeHasItsOwnNumber(n) && queued(m) == queued(n) && m.nextId == n.nextId
  ensures alwaysEachNoticeHasItsOwnNumber(m)
{
  Numbered(n);
  Numbered(m);
}

lemma NumbersKeptAppend(n: Notices, m: Notices, x: Notice)
  requires alwaysEachNoticeHasItsOwnNumber(n) && queued(m) == queued(n) + [x]
  requires x.id == n.nextId && m.nextId == n.nextId + 1
  ensures alwaysEachNoticeHasItsOwnNumber(m)
  ensures forall y :: y in queued(m) ==> y in queued(n) || y == x
{
  Numbered(n);
  ProofLib.DistinctByConcat(queued(n), [x], (z: Notice) => z.id);
  Numbered(m);
}

lemma NumbersKeptSuffix(n: Notices, m: Notices)
  requires alwaysEachNoticeHasItsOwnNumber(n) && queued(m) == n.waiting && m.nextId == n.nextId
  ensures alwaysEachNoticeHasItsOwnNumber(m)
  ensures forall y :: y in queued(m) ==> y in queued(n)
{
  Numbered(n);
  var q := queued(n);
  var k := |n.shown|;
  assert forall i :: 0 <= i < |n.waiting| ==> n.waiting[i] == q[k + i];
  forall i, j | 0 <= i < |n.waiting| && 0 <= j < |n.waiting| && i != j
    ensures n.waiting[i].id != n.waiting[j].id
  {
    assert n.waiting[i] == q[k + i] && n.waiting[j] == q[k + j];
  }
  Numbered(m);
}

lemma NumbersKeptFilter(n: Notices, m: Notices, p: Notice -> bool)
  requires alwaysEachNoticeHasItsOwnNumber(n) && queued(m) == ProofLib.Filter(p, queued(n)) && m.nextId == n.nextId
  ensures alwaysEachNoticeHasItsOwnNumber(m)
  ensures forall y :: y in queued(m) <==> y in queued(n) && p(y)
{
  Numbered(n);
  ProofLib.FilterKeepsDistinctBy(p, queued(n), (z: Notice) => z.id);
  forall y: Notice
    ensures y in queued(m) <==> y in queued(n) && p(y)
  {
    ProofLib.FilterMember(p, queued(n), y);
  }
  Numbered(m);
}

lemma observeTablet_ensures(n: Notices, managed: bool, by_: NoticeActor)
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysOneToastAtATime(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysEachActionFitsItsSource(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysNothingCoversADecision(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysOneCauseInOrder(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysOneSlotForNotices(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysNoSheetDuringACall(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysTheCarComesFirst(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysASheetIsADueReminder(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysADueSheetWakesASleepingTablet(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysNotificationsAreDueReminders(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysAManagedTabletPostsNothingToAndroid(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> alwaysNoToastInTheBackground(observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> stepBackOnlineIsToldOnce(n, "observeTablet", observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> stepADropTakesBackOnlineAway(n, "observeTablet", observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeTablet", observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, "observeTablet", observeTablet(n, managed, by_)))
  ensures (inv(n) ==> canObserveTablet(n, managed, by_) ==> stepAndroidOnlyInTheBackground(n, observeTablet(n, managed, by_)))
{
  if inv(n) && canObserveTablet(n, managed, by_) {
    PostedReminders(n);
  }
}

lemma PostedReminders(n: Notices)
  ensures forall r :: r in everyReminderPosted(n) <==> r in n.androidNotifications || r in n.reminders || r in n.dueSheet
{
  var posted := n.androidNotifications + ProofLib.Filter((r: string) => !((r in n.androidNotifications)), n.reminders);
  assert everyReminderPosted(n) == posted + ProofLib.Filter((r: string) => !((r in posted)), n.dueSheet);
  forall r: string
    ensures r in everyReminderPosted(n) <==> r in n.androidNotifications || r in n.reminders || r in n.dueSheet
  {
    ProofLib.FilterMember((r: string) => !((r in n.androidNotifications)), n.reminders, r);
    ProofLib.FilterMember((r: string) => !((r in posted)), n.dueSheet, r);
  }
}

lemma QueuedWithShown(sh: seq<Notice>, m: Notices)
  ensures queued(withShown(sh, m)) == sh + m.waiting
{
  hide *;
  reveal queued;
  if |sh| == 0 && !m.blocked && inFront(m) && |m.waiting| > 0 {
    assert withShown(sh, m) == m.(shown := [m.waiting[0]], waiting := m.waiting[1..]) by { reveal withShown; }
    assert [m.waiting[0]] + m.waiting[1..] == m.waiting;
    assert sh + m.waiting == m.waiting;
  } else {
    assert withShown(sh, m) == m.(shown := sh) by { reveal withShown; }
  }
}

lemma NewsDropped(n: Notices)
  ensures queued(withoutNews(n.shown, n)) == ProofLib.Filter((x: Notice) => !(isBackOnline(x)), queued(n))
  ensures queued(withoutNews(n.shown, n)) == notNews(queued(n))
  ensures withoutNews(n.shown, n).nextId == n.nextId
{
  hide *;
  reveal queued, notNews, withoutNews, ProofLib.Filter;
  var p := (x: Notice) => !(isBackOnline(x));
  var m := n.(waiting := notNews(n.waiting));
  QueuedWithShown(notNews(n.shown), m);
  WithShownFields(notNews(n.shown), m);
  FilterConcat(p, n.shown, n.waiting);
}

lemma WithShownFields(sh: seq<Notice>, m: Notices)
  ensures withShown(sh, m).place == m.place
  ensures withShown(sh, m).nextId == m.nextId
  ensures withShown(sh, m).blocked == m.blocked
  ensures withShown(sh, m).inCall == m.inCall
  ensures withShown(sh, m).managed == m.managed
  ensures withShown(sh, m).carHere == m.carHere
  ensures withShown(sh, m).reminders == m.reminders
  ensures withShown(sh, m).dueSheet == m.dueSheet
  ensures withShown(sh, m).androidNotifications == m.androidNotifications
  ensures withShown(sh, m).spoken == m.spoken
  ensures withShown(sh, m).speakReminders == m.speakReminders
  ensures withShown(sh, m).asks == m.asks
  ensures withShown(sh, m).app == m.app
  ensures withShown(sh, m).susanAlert == m.susanAlert
  ensures withShown(sh, m).online == m.online
  ensures withShown(sh, m).accountNeed == m.accountNeed
  ensures withShown(sh, m).accountShown == m.accountShown
  ensures withShown(sh, m).signIn == m.signIn
  ensures withShown(sh, m).noEmail == m.noEmail
  ensures withShown(sh, m).expanded == m.expanded
  ensures withShown(sh, m).told == m.told
  ensures withShown(sh, m).toldToday == m.toldToday
  ensures withShown(sh, m).screenSaysOffline == m.screenSaysOffline
  ensures withShown(sh, m).offlineCause == m.offlineCause
{
  hide *;
  if |sh| == 0 && !m.blocked && inFront(m) && |m.waiting| > 0 {
    assert withShown(sh, m) == m.(shown := [m.waiting[0]], waiting := m.waiting[1..]) by { reveal withShown; }
  } else {
    assert withShown(sh, m) == m.(shown := sh) by { reveal withShown; }
  }
}

lemma WithShownInvariants(sh: seq<Notice>, m: Notices)
  requires |sh| <= 1
  ensures alwaysOneToastAtATime(withShown(sh, m))
  ensures alwaysAWaitingToastShowsWhenItCan(withShown(sh, m))
  ensures m.blocked ==> withShown(sh, m).shown == sh
{
  hide *;
  reveal inFront, alwaysOneToastAtATime, alwaysAWaitingToastShowsWhenItCan;
  if |sh| == 0 && !m.blocked && inFront(m) && |m.waiting| > 0 {
    assert withShown(sh, m) == m.(shown := [m.waiting[0]], waiting := m.waiting[1..]) by { reveal withShown; }
  } else {
    assert withShown(sh, m) == m.(shown := sh) by { reveal withShown; }
  }
}

lemma NewsDroppedFields(n: Notices)
  ensures withoutNews(n.shown, n).place == n.place
  ensures withoutNews(n.shown, n).blocked == n.blocked
  ensures withoutNews(n.shown, n).inCall == n.inCall
  ensures withoutNews(n.shown, n).managed == n.managed
  ensures withoutNews(n.shown, n).carHere == n.carHere
  ensures withoutNews(n.shown, n).reminders == n.reminders
  ensures withoutNews(n.shown, n).dueSheet == n.dueSheet
  ensures withoutNews(n.shown, n).androidNotifications == n.androidNotifications
  ensures withoutNews(n.shown, n).spoken == n.spoken
  ensures withoutNews(n.shown, n).speakReminders == n.speakReminders
  ensures withoutNews(n.shown, n).asks == n.asks
  ensures withoutNews(n.shown, n).app == n.app
  ensures withoutNews(n.shown, n).susanAlert == n.susanAlert
  ensures withoutNews(n.shown, n).online == n.online
  ensures withoutNews(n.shown, n).accountNeed == n.accountNeed
  ensures withoutNews(n.shown, n).accountShown == n.accountShown
  ensures withoutNews(n.shown, n).signIn == n.signIn
  ensures withoutNews(n.shown, n).noEmail == n.noEmail
  ensures withoutNews(n.shown, n).expanded == n.expanded
  ensures withoutNews(n.shown, n).told == n.told
  ensures withoutNews(n.shown, n).toldToday == n.toldToday
  ensures withoutNews(n.shown, n).screenSaysOffline == n.screenSaysOffline
  ensures withoutNews(n.shown, n).offlineCause == n.offlineCause
{
  WithShownFields(notNews(n.shown), n.(waiting := notNews(n.waiting)));
}

lemma NewsDroppedShown(n: Notices)
  requires alwaysOneToastAtATime(n)
  ensures alwaysOneToastAtATime(withoutNews(n.shown, n))
  ensures alwaysAWaitingToastShowsWhenItCan(withoutNews(n.shown, n))
  ensures n.blocked && |n.shown| == 0 ==> |withoutNews(n.shown, n).shown| == 0
{
  var p := (x: Notice) => !(isBackOnline(x));
  assert notNews(n.shown) == ProofLib.Filter(p, n.shown);
  ShownFilter(p, n.shown);
  WithShownInvariants(notNews(n.shown), n.(waiting := notNews(n.waiting)));
}

lemma Joined(source: Source, offer: Offer, subject: string, told: Told, id: int, q: Notices)
  ensures queued(joined(source, offer, subject, told, id, q)) == queued(q) + [Notice(id, source, offer, subject, told)]
  ensures alwaysOneToastAtATime(q) ==> alwaysOneToastAtATime(joined(source, offer, subject, told, id, q))
  ensures alwaysOneToastAtATime(q) ==> alwaysAWaitingToastShowsWhenItCan(joined(source, offer, subject, told, id, q))
  ensures joined(source, offer, subject, told, id, q).nextId == id + 1
  ensures joined(source, offer, subject, told, id, q).place == q.place
  ensures joined(source, offer, subject, told, id, q).blocked == q.blocked
  ensures joined(source, offer, subject, told, id, q).inCall == q.inCall
  ensures joined(source, offer, subject, told, id, q).managed == q.managed
  ensures joined(source, offer, subject, told, id, q).carHere == q.carHere
  ensures joined(source, offer, subject, told, id, q).reminders == q.reminders
  ensures joined(source, offer, subject, told, id, q).dueSheet == q.dueSheet
  ensures joined(source, offer, subject, told, id, q).androidNotifications == q.androidNotifications
  ensures joined(source, offer, subject, told, id, q).spoken == q.spoken
  ensures joined(source, offer, subject, told, id, q).speakReminders == q.speakReminders
  ensures joined(source, offer, subject, told, id, q).asks == q.asks
  ensures joined(source, offer, subject, told, id, q).app == q.app
  ensures joined(source, offer, subject, told, id, q).susanAlert == q.susanAlert
  ensures alwaysOneToastAtATime(q) && q.blocked ==> joined(source, offer, subject, told, id, q).shown == q.shown
  ensures joined(source, offer, subject, told, id, q).online == q.online
{
  hide *;
  reveal joined, queued, alwaysOneToastAtATime;
  var x := Notice(id, source, offer, subject, told);
  var m := q.(waiting := q.waiting + [x], nextId := id + 1);
  assert joined(source, offer, subject, told, id, q) == withShown(q.shown, m);
  QueuedWithShown(q.shown, m);
  assert q.shown + (q.waiting + [x]) == (q.shown + q.waiting) + [x];
  WithShownFields(q.shown, m);
  if alwaysOneToastAtATime(q) { WithShownInvariants(q.shown, m); }
}

lemma lawANewNoticeJoinsTheEndOfTheLine_ensures(source: Source, offer: Offer, subject: string, told: Told, n: Notices)
  ensures (lawANewNoticeJoinsTheEndOfTheLine(source, offer, subject, told, n) == true)
{
  if inFront(n) {
    NewsDropped(n);
    Joined(source, offer, subject, told, n.nextId, withoutNews(n.shown, n));
  }
}

lemma lawClosingLeavesTheRestInOrder_ensures(n: Notices)
  ensures (lawClosingLeavesTheRestInOrder(n) == true)
{
  hide *;
  reveal lawClosingLeavesTheRestInOrder;
  QueuedWithShown([], n);
  assert [] + n.waiting == n.waiting;
}

lemma lawOnlyTheCalendarDismisses_ensures(n: Notices, id: int, elapsed: int, by_: NoticeActor)
  ensures (lawOnlyTheCalendarDismisses(n, id, elapsed, by_) == true)
{
  hide *;
  reveal lawOnlyTheCalendarDismisses, expire, act, closeToast;
  WithShownFields([], n);
}

lemma WaitingRulesHold(m: Notices)
  requires m.blocked ==> |m.shown| == 0
  ensures alwaysNothingCoversADecision(m)
  ensures alwaysOneCauseInOrder(m)
  ensures alwaysAWaitingNoticeNeverRepeatsTheAppOnScreen(m)
  ensures alwaysOneSlotForNotices(m)
  ensures alwaysNoSheetDuringACall(m)
  ensures alwaysTheCarComesFirst(m)
  ensures alwaysASheetIsADueReminder(m)
  ensures alwaysADueSheetWakesASleepingTablet(m)
{
}

lemma LineKept(n: Notices, m: Notices, via: string)
  requires inv(n)
  requires alwaysOneToastAtATime(m) && alwaysAWaitingToastShowsWhenItCan(m) && alwaysEachNoticeHasItsOwnNumber(m)
  requires forall x :: x in queued(m) ==> offerFits(x.source, x.offer)
  requires m.blocked ==> |m.shown| == 0
  requires !inFront(m) ==> |queued(m)| == 0
  requires m.place == n.place || inFront(m)
  requires m.managed == n.managed && m.spoken == n.spoken
  requires m.reminders == n.reminders && m.dueSheet == n.dueSheet && m.androidNotifications == n.androidNotifications
  ensures inv(m)
  ensures stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, via, m)
  ensures stepAndroidOnlyInTheBackground(n, m)
{
  hide *;
  reveal inv, inFront, isDue, alwaysEachActionFitsItsSource, alwaysNoToastInTheBackground;
  reveal alwaysNotificationsAreDueReminders, alwaysEveryDueReminderReachesAndroidInTheBackground;
  reveal alwaysAManagedTabletPostsNothingToAndroid;
  reveal stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue, stepAndroidOnlyInTheBackground;
  WaitingRulesHold(m);
}

lemma LineFacts(n: Notices)
  requires inv(n)
  ensures alwaysOneToastAtATime(n) && alwaysAWaitingToastShowsWhenItCan(n) && alwaysEachNoticeHasItsOwnNumber(n)
  ensures forall x :: x in queued(n) ==> offerFits(x.source, x.offer) && x.id < n.nextId
  ensures n.blocked ==> |n.shown| == 0
  ensures !inFront(n) ==> |queued(n)| == 0
{
  hide *;
  reveal inv, alwaysEachActionFitsItsSource, alwaysNothingCoversADecision, alwaysNoToastInTheBackground;
  Numbered(n);
}

lemma OldNoticesOnly(n: Notices, m: Notices, via: string)
  requires inv(n)
  requires forall x :: x in queued(m) ==> x in queued(n)
  requires via != "observeConnection"
  ensures stepBackOnlineIsToldOnce(n, via, m)
  ensures stepADropTakesBackOnlineAway(n, via, m)
  ensures stepOnlyReconnectingSaysBackOnline(n, via, m)
{
  hide *;
  reveal stepBackOnlineIsToldOnce, stepADropTakesBackOnlineAway, stepOnlyReconnectingSaysBackOnline;
  LineFacts(n);
}

lemma ShownCloses(n: Notices, via: string)
  requires inv(n) && via != "observeConnection"
  ensures inv(withShown([], n))
  ensures stepBackOnlineIsToldOnce(n, via, withShown([], n))
  ensures stepADropTakesBackOnlineAway(n, via, withShown([], n))
  ensures stepOnlyReconnectingSaysBackOnline(n, via, withShown([], n))
  ensures stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, via, withShown([], n))
  ensures stepAndroidOnlyInTheBackground(n, withShown([], n))
{
  hide *;
  reveal inFront, queued;
  var m := withShown([], n);
  LineFacts(n);
  WithShownFields([], n);
  WithShownInvariants([], n);
  QueuedWithShown([], n);
  assert [] + n.waiting == n.waiting;
  NumbersKeptSuffix(n, m);
  assert m.blocked ==> |m.shown| == 0 by { reveal withShown; }
  LineKept(n, m, via);
  OldNoticesOnly(n, m, via);
}

lemma NoticeJoins(n: Notices, source: Source, offer: Offer, subject: string, told: Told, via: string)
  requires inv(n) && inFront(n) && offerFits(source, offer)
  ensures inv(withNotice(source, offer, subject, told, n))
  ensures stepGraceSpeaksOnlyWhenAskedOrAReminderIsDue(n, via, withNotice(source, offer, subject, told, n))
  ensures stepAndroidOnlyInTheBackground(n, withNotice(source, offer, subject, told, n))
  ensures forall y :: y in queued(withNotice(source, offer, subject, told, n)) ==> y == Notice(n.nextId, source, offer, subject, told) || (y in queued(n) && !isBackOnline(y))
  ensures withNotice(source, offer, subject, told, n).online == n.online
{
  hide *;
  reveal inFront;
  var x := Notice(n.nextId, source, offer, subject, told);
  var q := withoutNews(n.shown, n);
  var m := withNotice(source, offer, subject, told, n);
  assert m == joined(source, offer, subject, told, n.nextId, q) by { reveal withNotice; }
  LineFacts(n);
  NewsDropped(n);
  NewsDroppedFields(n);
  NewsDroppedShown(n);
  NumbersKeptFilter(n, q, (z: Notice) => !(isBackOnline(z)));
  Joined(source, offer, subject, told, n.nextId, q);
  NumbersKeptAppend(q, m, x);
  LineKept(n, m, via);
}

lemma ReminderQueued(n: Notices, m: Notices, subject: string)
  requires inv(n)
  requires m.place == n.place && m.managed == n.managed && m.dueSheet == n.dueSheet
  requires m.reminders == n.reminders + [subject]
  requires m.androidNotifications ==
    (if n.place.Background? && !n.managed then n.androidNotifications + [subject] else n.androidNotifications)
  ensures alwaysNotificationsAreDueReminders(m)
  ensures alwaysEveryDueReminderReachesAndroidInTheBackground(m)
  ensures alwaysAManagedTabletPostsNothingToAndroid(m)
  ensures stepAndroidOnlyInTheBackground(n, m)
{
  hide *;
  reveal inv, isDue, alwaysNotificationsAreDueReminders, alwaysEveryDueReminderReachesAndroidInTheBackground;
  reveal alwaysAManagedTabletPostsNothingToAndroid, stepAndroidOnlyInTheBackground;
}
