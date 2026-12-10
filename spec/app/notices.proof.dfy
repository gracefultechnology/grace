lemma raise_ensures(n: Notices, source: Source, offer: Offer, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysOneToastAtATime(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysEachActionFitsItsSource(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysNothingCoversADecision(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysTheNoticeShownIsTrue(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysNotificationsAreDueReminders(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> alwaysNoToastInTheBackground(raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> stepBackOnlineIsToldOnce(n, "raise", raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> stepADropTakesBackOnlineAway(n, "raise", raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "raise", raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> stepAndroidOnlyInTheBackground(n, raise(n, source, offer, subject, by_)))
  ensures (inv(n) ==> canRaise(n, source, offer, subject, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "raise", raise(n, source, offer, subject, by_)))
{
  if inv(n) && canRaise(n, source, offer, subject, by_) {
    var after := raise(n, source, offer, subject, by_);
    BannerIsTrue(after);
    if !n.place.Background? {
      var q := withoutNews(n.shown, n);
      NewsDropped(n);
      NumbersKeptFilter(n, q, (x: Notice) => !(isBackOnline(x)));
      Joined(source, offer, subject, n.nextId, q);
      NumbersKeptAppend(q, after, Notice(n.nextId, source, offer, subject));
    }
  }
}

lemma expire_ensures(n: Notices, id: int, elapsed: int, by_: NoticeActor)
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysOneToastAtATime(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysAWaitingToastShowsWhenItCan(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEachActionFitsItsSource(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEachNoticeHasItsOwnNumber(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNothingCoversADecision(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysTheNoticeShownIsTrue(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNotificationsAreDueReminders(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> alwaysNoToastInTheBackground(expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepBackOnlineIsToldOnce(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepADropTakesBackOnlineAway(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "expire", expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepAndroidOnlyInTheBackground(n, expire(n, id, elapsed, by_)))
  ensures (inv(n) ==> canExpire(n, id, elapsed, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "expire", expire(n, id, elapsed, by_)))
{
  if inv(n) && canExpire(n, id, elapsed, by_) {
    var after := expire(n, id, elapsed, by_);
    BannerIsTrue(after);
    lawClosingLeavesTheRestInOrder_ensures(n);
    NumbersKeptSuffix(n, after);
  }
}

lemma act_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysOneToastAtATime(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEachActionFitsItsSource(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNothingCoversADecision(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysTheNoticeShownIsTrue(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNotificationsAreDueReminders(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> alwaysNoToastInTheBackground(act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "act", act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, act(n, id, by_)))
  ensures (inv(n) ==> canAct(n, id, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "act", act(n, id, by_)))
{
  if inv(n) && canAct(n, id, by_) {
    var after := act(n, id, by_);
    BannerIsTrue(after);
    lawClosingLeavesTheRestInOrder_ensures(n);
    NumbersKeptSuffix(n, after);
  }
}

lemma closeToast_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysOneToastAtATime(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEachActionFitsItsSource(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNothingCoversADecision(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysTheNoticeShownIsTrue(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNotificationsAreDueReminders(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> alwaysNoToastInTheBackground(closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "closeToast", closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, closeToast(n, id, by_)))
  ensures (inv(n) ==> canCloseToast(n, id, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "closeToast", closeToast(n, id, by_)))
{
  if inv(n) && canCloseToast(n, id, by_) {
    var after := closeToast(n, id, by_);
    BannerIsTrue(after);
    lawClosingLeavesTheRestInOrder_ensures(n);
    NumbersKeptSuffix(n, after);
  }
}

lemma withdraw_ensures(n: Notices, id: int, by_: NoticeActor)
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysOneToastAtATime(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysAWaitingToastShowsWhenItCan(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEachActionFitsItsSource(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEachNoticeHasItsOwnNumber(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNothingCoversADecision(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysTheNoticeShownIsTrue(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNotificationsAreDueReminders(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> alwaysNoToastInTheBackground(withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepBackOnlineIsToldOnce(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepADropTakesBackOnlineAway(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "withdraw", withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepAndroidOnlyInTheBackground(n, withdraw(n, id, by_)))
  ensures (inv(n) ==> canWithdraw(n, id, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "withdraw", withdraw(n, id, by_)))
{
  if inv(n) && canWithdraw(n, id, by_) {
    var after := withdraw(n, id, by_);
    BannerIsTrue(after);
    lawRemovingLeavesTheRestInOrder_ensures(id, n);
    NumbersKeptFilter(n, after, (x: Notice) => leaves(x, id));
    ShownFilter((x: Notice) => leaves(x, id), n.shown);
  }
}

lemma cover_ensures(n: Notices, blocked: bool, by_: NoticeActor)
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysOneToastAtATime(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysAWaitingToastShowsWhenItCan(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEachActionFitsItsSource(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEachNoticeHasItsOwnNumber(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNothingCoversADecision(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysTheNoticeShownIsTrue(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNotificationsAreDueReminders(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> alwaysNoToastInTheBackground(cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepBackOnlineIsToldOnce(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepADropTakesBackOnlineAway(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "cover", cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepAndroidOnlyInTheBackground(n, cover(n, blocked, by_)))
  ensures (inv(n) ==> canCover(n, blocked, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "cover", cover(n, blocked, by_)))
{
  if inv(n) && canCover(n, blocked, by_) {
    var after := cover(n, blocked, by_);
    BannerIsTrue(after);
    lawCoveringKeepsTheLine_ensures(n, blocked, by_);
    NumbersKeptSame(n, after);
  }
}

lemma closeBanner_ensures(n: Notices, kind: BannerKind, by_: NoticeActor)
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysOneToastAtATime(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysAWaitingToastShowsWhenItCan(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysEachActionFitsItsSource(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysEachNoticeHasItsOwnNumber(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysNothingCoversADecision(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysTheNoticeShownIsTrue(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysNotificationsAreDueReminders(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> alwaysNoToastInTheBackground(closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> stepBackOnlineIsToldOnce(n, "closeBanner", closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> stepADropTakesBackOnlineAway(n, "closeBanner", closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "closeBanner", closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> stepAndroidOnlyInTheBackground(n, closeBanner(n, kind, by_)))
  ensures (inv(n) ==> canCloseBanner(n, kind, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "closeBanner", closeBanner(n, kind, by_)))
{
  if inv(n) && canCloseBanner(n, kind, by_) {
    var after := closeBanner(n, kind, by_);
    BannerIsTrue(after);
    NumbersKeptSame(n, after);
  }
}

lemma startDay_ensures(n: Notices, by_: NoticeActor)
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysOneToastAtATime(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysAWaitingToastShowsWhenItCan(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysEachActionFitsItsSource(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysEachNoticeHasItsOwnNumber(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysNothingCoversADecision(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysTheNoticeShownIsTrue(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysNotificationsAreDueReminders(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> alwaysNoToastInTheBackground(startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> stepBackOnlineIsToldOnce(n, "startDay", startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> stepADropTakesBackOnlineAway(n, "startDay", startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "startDay", startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> stepAndroidOnlyInTheBackground(n, startDay(n, by_)))
  ensures (inv(n) ==> canStartDay(n, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "startDay", startDay(n, by_)))
{
  if inv(n) && canStartDay(n, by_) {
    var after := startDay(n, by_);
    BannerIsTrue(after);
    NumbersKeptSame(n, after);
  }
}

lemma observeScreen_ensures(n: Notices, says: bool, by_: NoticeActor)
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysOneToastAtATime(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysEachActionFitsItsSource(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysNothingCoversADecision(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysTheNoticeShownIsTrue(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysNotificationsAreDueReminders(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> alwaysNoToastInTheBackground(observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> stepBackOnlineIsToldOnce(n, "observeScreen", observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> stepADropTakesBackOnlineAway(n, "observeScreen", observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeScreen", observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> stepAndroidOnlyInTheBackground(n, observeScreen(n, says, by_)))
  ensures (inv(n) ==> canObserveScreen(n, says, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "observeScreen", observeScreen(n, says, by_)))
{
  if inv(n) && canObserveScreen(n, says, by_) {
    var after := observeScreen(n, says, by_);
    BannerIsTrue(after);
    NumbersKeptSame(n, after);
  }
}

lemma observeCause_ensures(n: Notices, cause: string, by_: NoticeActor)
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysOneToastAtATime(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysEachActionFitsItsSource(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysNothingCoversADecision(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysTheNoticeShownIsTrue(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysNotificationsAreDueReminders(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> alwaysNoToastInTheBackground(observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> stepBackOnlineIsToldOnce(n, "observeCause", observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> stepADropTakesBackOnlineAway(n, "observeCause", observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeCause", observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> stepAndroidOnlyInTheBackground(n, observeCause(n, cause, by_)))
  ensures (inv(n) ==> canObserveCause(n, cause, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "observeCause", observeCause(n, cause, by_)))
{
  if inv(n) && canObserveCause(n, cause, by_) {
    var after := observeCause(n, cause, by_);
    BannerIsTrue(after);
    NumbersKeptSame(n, after);
  }
}

lemma observeAccounts_ensures(n: Notices, signIn: string, noEmail: bool, by_: NoticeActor)
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysOneToastAtATime(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysAWaitingToastShowsWhenItCan(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEachActionFitsItsSource(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEachNoticeHasItsOwnNumber(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNothingCoversADecision(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysTheNoticeShownIsTrue(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNotificationsAreDueReminders(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> alwaysNoToastInTheBackground(observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepBackOnlineIsToldOnce(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepADropTakesBackOnlineAway(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepAndroidOnlyInTheBackground(n, observeAccounts(n, signIn, noEmail, by_)))
  ensures (inv(n) ==> canObserveAccounts(n, signIn, noEmail, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "observeAccounts", observeAccounts(n, signIn, noEmail, by_)))
{
  if inv(n) && canObserveAccounts(n, signIn, noEmail, by_) {
    var after := observeAccounts(n, signIn, noEmail, by_);
    BannerIsTrue(after);
    var a := n.(signIn := signIn, noEmail := noEmail, emailDays := if noEmail then n.emailDays else 0,
      told := ProofLib.Filter((b: Banner) => stillTrue(b, signIn, noEmail), n.told),
      toldToday := ProofLib.Filter((b: Banner) => stillTrue(b, signIn, noEmail), n.toldToday));
    if bannerOf(a).kind != NoBanner {
      NewsDropped(a);
      NumbersKeptSame(n, a);
      NumbersKeptFilter(a, after, (x: Notice) => !(isBackOnline(x)));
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
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysTheNoticeShownIsTrue(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNotificationsAreDueReminders(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> alwaysNoToastInTheBackground(observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepBackOnlineIsToldOnce(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepADropTakesBackOnlineAway(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "observeConnection", observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepAndroidOnlyInTheBackground(n, observeConnection(n, online, by_)))
  ensures (inv(n) ==> canObserveConnection(n, online, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "observeConnection", observeConnection(n, online, by_)))
{
  if inv(n) && canObserveConnection(n, online, by_) {
    var after := observeConnection(n, online, by_);
    BannerIsTrue(after);
    if online && !n.online {
      var back := n.(online := true, told := ProofLib.Filter((b: Banner) => forgetOffline(b), n.told),
        toldToday := ProofLib.Filter((b: Banner) => forgetOffline(b), n.toldToday));
      NumbersKeptSame(n, back);
      if |queued(back)| == 0 && bannerOf(back).kind == NoBanner && !back.place.SetUp? && !back.place.Background? {
        var q := withoutNews(back.shown, back);
        NewsDropped(back);
        NumbersKeptFilter(back, q, (x: Notice) => !(isBackOnline(x)));
        Joined(Connectivity, NoOffer, "online", n.nextId, q);
        NumbersKeptAppend(q, after, Notice(n.nextId, Connectivity, NoOffer, "online"));
      } else {
        NumbersKeptSame(n, after);
      }
    } else if !online && n.online {
      var p := (x: Notice) => droppedLine(x, false);
      FilterConcat(p, n.shown, n.waiting);
      ShownFilter(p, n.shown);
      var fw := ProofLib.Filter(p, n.waiting);
      if |fw| > 0 { assert [fw[0]] + fw[1..] == fw; }
      assert [] + fw == fw;
      NumbersKeptFilter(n, after, p);
      forall x | x in queued(after)
        ensures !isBackOnline(x)
      {
        ProofLib.FilterMember(p, queued(n), x);
      }
    }
  }
}

lemma remind_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysOneToastAtATime(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEachActionFitsItsSource(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNothingCoversADecision(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysTheNoticeShownIsTrue(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNotificationsAreDueReminders(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> alwaysNoToastInTheBackground(remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "remind", remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, remind(n, subject, by_)))
  ensures (inv(n) ==> canRemind(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "remind", remind(n, subject, by_)))
{
  if inv(n) && canRemind(n, subject, by_) {
    var after := remind(n, subject, by_);
    BannerIsTrue(after);
    var due := n.(reminders := n.reminders + [subject]);
    var quiet := withoutNews(due.shown, due);
    NewsDropped(due);
    NumbersKeptSame(n, due);
    NumbersKeptFilter(due, quiet, (x: Notice) => !(isBackOnline(x)));
    NumbersKeptSame(quiet, after);
  }
}

lemma openAndroidNotification_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysOneToastAtATime(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEachActionFitsItsSource(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNothingCoversADecision(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysTheNoticeShownIsTrue(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNotificationsAreDueReminders(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> alwaysNoToastInTheBackground(openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, openAndroidNotification(n, subject, by_)))
  ensures (inv(n) ==> canOpenAndroidNotification(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "openAndroidNotification", openAndroidNotification(n, subject, by_)))
{
  if inv(n) && canOpenAndroidNotification(n, subject, by_) {
    var after := openAndroidNotification(n, subject, by_);
    BannerIsTrue(after);
    forall r: string
      ensures r in after.androidNotifications ==> r in n.androidNotifications
    {
      ProofLib.FilterMember((r: string) => (r != subject), n.androidNotifications, r);
    }
  }
}

lemma dismissReminder_ensures(n: Notices, subject: string, by_: NoticeActor)
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysOneToastAtATime(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysAWaitingToastShowsWhenItCan(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEachActionFitsItsSource(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEachNoticeHasItsOwnNumber(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNothingCoversADecision(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysTheNoticeShownIsTrue(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNotificationsAreDueReminders(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> alwaysNoToastInTheBackground(dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepBackOnlineIsToldOnce(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepADropTakesBackOnlineAway(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "dismissReminder", dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepAndroidOnlyInTheBackground(n, dismissReminder(n, subject, by_)))
  ensures (inv(n) ==> canDismissReminder(n, subject, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "dismissReminder", dismissReminder(n, subject, by_)))
{
  if inv(n) && canDismissReminder(n, subject, by_) {
    var m := withoutReminder(subject, n);
    BannerIsTrue(m);
    RemindersFiltered(subject, n);
    NumbersKeptSame(n, m);
  }
}

lemma move_ensures(n: Notices, place: Place, by_: NoticeActor)
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysOneToastAtATime(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysAWaitingToastShowsWhenItCan(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEachActionFitsItsSource(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEachNoticeHasItsOwnNumber(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNothingCoversADecision(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysTheNoticeShownIsTrue(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNotificationsAreDueReminders(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> alwaysNoToastInTheBackground(move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepBackOnlineIsToldOnce(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepADropTakesBackOnlineAway(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "move", move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepAndroidOnlyInTheBackground(n, move(n, place, by_)))
  ensures (inv(n) ==> canMove(n, place, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "move", move(n, place, by_)))
{
  if inv(n) && canMove(n, place, by_) {
    var after := move(n, place, by_);
    BannerIsTrue(after);
    if place.Background? {
      assert everyReminderPosted(n) == n.androidNotifications + ProofLib.Filter((r: string) => !((r in n.androidNotifications)), n.reminders);
      forall r: string
        ensures r in everyReminderPosted(n) <==> r in n.androidNotifications || r in n.reminders
      {
        ProofLib.FilterMember((r: string) => !((r in n.androidNotifications)), n.reminders, r);
      }
    } else {
      lawMovingInFrontKeepsTheLine_ensures(n, place, by_);
      NumbersKeptSame(n, after);
    }
  }
}

lemma readAloud_ensures(n: Notices, by_: NoticeActor)
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysOneToastAtATime(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysAWaitingToastShowsWhenItCan(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysEachActionFitsItsSource(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysEachNoticeHasItsOwnNumber(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysNothingCoversADecision(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysTheNoticeShownIsTrue(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysNotificationsAreDueReminders(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysEveryDueReminderReachesAndroidInTheBackground(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> alwaysNoToastInTheBackground(readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> stepBackOnlineIsToldOnce(n, "readAloud", readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> stepADropTakesBackOnlineAway(n, "readAloud", readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> stepOnlyReconnectingSaysBackOnline(n, "readAloud", readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> stepAndroidOnlyInTheBackground(n, readAloud(n, by_)))
  ensures (inv(n) ==> canReadAloud(n, by_) ==> stepGraceSpeaksOnlyWhenAsked(n, "readAloud", readAloud(n, by_)))
{
  if inv(n) && canReadAloud(n, by_) {
    var after := readAloud(n, by_);
    BannerIsTrue(after);
    NumbersKeptSame(n, after);
  }
}

lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  BannerIsTrue(initial);
}

lemma lawRemovingLeavesTheRestInOrder_ensures(id: int, n: Notices)
  ensures (lawRemovingLeavesTheRestInOrder(id, n) == true)
{
  var p := (x: Notice) => leaves(x, id);
  FilterConcat(p, n.shown, n.waiting);
  var fw := ProofLib.Filter(p, n.waiting);
  if |fw| > 0 {
    assert [fw[0]] + fw[1..] == fw;
  }
  assert [] + fw == fw;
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
  if |n.waiting| > 0 {
    assert [n.waiting[0]] + n.waiting[1..] == n.waiting;
  }
}

lemma lawMovingInFrontKeepsTheLine_ensures(n: Notices, place: Place, by_: NoticeActor)
  ensures (lawMovingInFrontKeepsTheLine(n, place, by_) == true)
{
  if |n.waiting| > 0 {
    assert [n.waiting[0]] + n.waiting[1..] == n.waiting;
  }
}

lemma BannerIsTrue(n: Notices)
  ensures alwaysTheNoticeShownIsTrue(n)
{
  var open := openReminders(n);
  if |open| > 0 {
    assert open == ProofLib.Filter((r: string) => !(isTold(BannerKind.ReminderBanner, r, n)), n.reminders);
    assert open[0] in open;
    ProofLib.FilterMember((r: string) => !(isTold(BannerKind.ReminderBanner, r, n)), n.reminders, open[0]);
  }
}

lemma QueuedWithShown(sh: seq<Notice>, m: Notices)
  ensures queued(withShown(sh, m)) == sh + m.waiting
{
  if |m.waiting| > 0 { assert [m.waiting[0]] + m.waiting[1..] == m.waiting; }
  assert [] + m.waiting == m.waiting;
}

lemma NewsDropped(n: Notices)
  ensures queued(withoutNews(n.shown, n)) == ProofLib.Filter((x: Notice) => !(isBackOnline(x)), queued(n))
  ensures queued(withoutNews(n.shown, n)) == notNews(queued(n))
  ensures withoutNews(n.shown, n).nextId == n.nextId
{
  var p := (x: Notice) => !(isBackOnline(x));
  assert notNews(n.shown) == ProofLib.Filter(p, n.shown);
  assert notNews(n.waiting) == ProofLib.Filter(p, n.waiting);
  assert notNews(queued(n)) == ProofLib.Filter(p, queued(n));
  QueuedWithShown(notNews(n.shown), n.(waiting := notNews(n.waiting)));
  FilterConcat(p, n.shown, n.waiting);
}

lemma Joined(source: Source, offer: Offer, subject: string, id: int, q: Notices)
  ensures queued(joined(source, offer, subject, id, q)) == queued(q) + [Notice(id, source, offer, subject)]
  ensures joined(source, offer, subject, id, q).nextId == id + 1
{
  var x := Notice(id, source, offer, subject);
  QueuedWithShown(q.shown, q.(waiting := q.waiting + [x], nextId := id + 1));
  assert q.shown + (q.waiting + [x]) == (q.shown + q.waiting) + [x];
}

lemma lawANewNoticeJoinsTheEndOfTheLine_ensures(source: Source, offer: Offer, subject: string, n: Notices)
  ensures (lawANewNoticeJoinsTheEndOfTheLine(source, offer, subject, n) == true)
{
  if !n.place.Background? {
    NewsDropped(n);
    Joined(source, offer, subject, n.nextId, withoutNews(n.shown, n));
  }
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
  ensures queued(withoutReminder(subject, n)) == queued(n)
  ensures withoutReminder(subject, n).nextId == n.nextId
{
  var after := withoutReminder(subject, n);
  assert after.reminders == ProofLib.Filter((r: string) => (r != subject), n.reminders);
  assert after.androidNotifications == ProofLib.Filter((r: string) => (r != subject), n.androidNotifications);
  forall r: string
    ensures r in after.reminders <==> r in n.reminders && r != subject
    ensures r in after.androidNotifications <==> r in n.androidNotifications && r != subject
  {
    ProofLib.FilterMember((r: string) => (r != subject), n.reminders, r);
    ProofLib.FilterMember((r: string) => (r != subject), n.androidNotifications, r);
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
