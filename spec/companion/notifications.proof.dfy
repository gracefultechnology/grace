lemma ArrivedOut(n: CompanionNotifications, eventId: string, by_: NotifyActor)
  ensures alertPushArrived(n, eventId, by_).out == (var s_map := ProofLib.Filter((p: LockScreenPayload) => isArrivingAlert(eventId, p), n.queuedPushes); seq(|s_map|, i_map requires 0 <= i_map < |s_map| => var p := s_map[i_map]; ConfirmToCircle(concernOfCategory(p.category), p.alertNumber)))
{
}

lemma alertPushArrived_ensures(n: CompanionNotifications, eventId: string, by_: NotifyActor)
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysPushPayloadContainsZeroPhi(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysOnlyNeedsYouWaitsForQuietHours(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysNotificationCountersNonNegative(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysAlertNumberOnlyOnAnAlert(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysReceiptsOnlyForArrivedAlerts(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysFiredWatchWasDueAnHourAgo(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> alwaysVoipPushStrictlyPairedWithIncomingCall(alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> stepCircleConfirmedOnlyOnArrival(n, "alertPushArrived", alertPushArrived(n, eventId, by_).state, alertPushArrived(n, eventId, by_).out))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> stepWatcherPushesOnlyWhenDue(n, "alertPushArrived", alertPushArrived(n, eventId, by_).state))
  ensures (inv(n) ==> canAlertPushArrived(n, eventId, by_) ==> stepVoipEffectsMatchPolicy(n, "alertPushArrived", alertPushArrived(n, eventId, by_).state, alertPushArrived(n, eventId, by_).out))
{
  if inv(n) && canAlertPushArrived(n, eventId, by_) {
    var after := alertPushArrived(n, eventId, by_);
    ArrivedOut(n, eventId, by_);
    var s := ProofLib.Filter((p: LockScreenPayload) => isArrivingAlert(eventId, p), n.queuedPushes);
    forall eff | eff in after.out
      ensures eff.ConfirmToCircle? && eff.number >= 1 && (exists p :: p in n.queuedPushes && ((isAlertCategory(p.category) && (p.alertNumber == eff.number)) && (concernOfCategory(p.category) == eff.concern)))
    {
      var i :| 0 <= i < |after.out| && after.out[i] == eff;
      assert s[i] in s;
      ProofLib.FilterMember((p: LockScreenPayload) => isArrivingAlert(eventId, p), n.queuedPushes, s[i]);
      assert eff == ConfirmToCircle(concernOfCategory(s[i].category), s[i].alertNumber);
    }
  }
}
