lemma InviteMemberKnownIdsView(c: CareCircle, memberId: string, name: string, role: ActorRole, by_: ActorRole)
  ensures inviteMember(c, memberId, name, role, by_).knownIds ==
    c.knownIds + ProofLib.Filter((set_x: string) => !((set_x in c.knownIds)), [memberId])
{
}

lemma inviteMember_ensures(c: CareCircle, memberId: string, name: string, role: ActorRole, by_: ActorRole)
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysSeniorOwnerAlwaysExists(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysOnlySeniorHoldsOwnerRole(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysCountersNonNegative(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysRevokedMemberHoldsNoPermissions(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysConciergeHasNoScreenPermissions(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysSeniorHasAName(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysAlertsNumbered(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> alwaysOpenProblemHasItsAlert(inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepKnownMembersNeverDisappear(c, inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepSeniorVetoOverridesCaregiverAction(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepAccessChangeAnnounced(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepSeniorPhotoOnlyByHerOrHerYes(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepReportStartsSusansAlert(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepHelpStartsSusansAlert(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepDeliveredOnlyFromSusansPhone(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, name, role, by_) ==> stepProblemClosedOnlyBySeniorOrSusan(c, "inviteMember", inviteMember(c, memberId, name, role, by_)))
{
  if inv(c) && canInviteMember(c, memberId, name, role, by_) {
    var after := inviteMember(c, memberId, name, role, by_);
    InviteMemberKnownIdsView(c, memberId, name, role, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in c.knownIds)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in c.knownIds)), [memberId][1..]);
    assert after.knownIds == c.knownIds + [memberId];
    assert "senior" in after.knownIds;
    assert ("$" + "senior")[1..] == "senior" && ("$" + memberId)[1..] == memberId;
    assert roleOf(after, "senior") == roleOf(c, "senior");
    assert statusOf(after, "senior") == statusOf(c, "senior");
    assert personOf(after, "senior") == personOf(c, "senior");
    forall id | id in after.knownIds
      ensures roleOf(after, id).SeniorOwner? ==> id == "senior"
      ensures roleOf(after, id).ConciergeAgent? ==> !personOf(after, id).canViewScreen && !personOf(after, id).canControlScreen
    {
      if id == memberId {
        assert roleOf(after, memberId) == role;
        assert !personOf(after, memberId).canViewScreen;
        assert !personOf(after, memberId).canControlScreen;
      } else {
        assert id in c.knownIds;
        assert ("$" + id)[1..] == id && ("$" + memberId)[1..] == memberId;
        assert roleOf(after, id) == roleOf(c, id);
        assert personOf(after, id) == personOf(c, id);
      }
    }
  }
}

lemma ReportHomeHazardView(c: CareCircle, kind: HazardKind, by_: ActorRole)
  ensures reportHomeHazard(c, kind, by_).openProblems == c.openProblems + ProofLib.Filter((set_x: HazardKind) => !((set_x in c.openProblems)), [kind])
  ensures alertOf(reportHomeHazard(c, kind, by_), AlertConcern.HomeProblem) == AlertSent(Delivery.AlertSending, c.alertsSent + 1)
{
}

lemma reportHomeHazard_ensures(c: CareCircle, kind: HazardKind, by_: ActorRole)
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysSeniorOwnerAlwaysExists(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysOnlySeniorHoldsOwnerRole(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysCountersNonNegative(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysRevokedMemberHoldsNoPermissions(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysConciergeHasNoScreenPermissions(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysSeniorHasAName(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysAlertsNumbered(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> alwaysOpenProblemHasItsAlert(reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepKnownMembersNeverDisappear(c, reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepSeniorVetoOverridesCaregiverAction(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepAccessChangeAnnounced(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepSeniorPhotoOnlyByHerOrHerYes(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepReportStartsSusansAlert(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepHelpStartsSusansAlert(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepDeliveredOnlyFromSusansPhone(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
  ensures (inv(c) ==> canReportHomeHazard(c, kind, by_) ==> stepProblemClosedOnlyBySeniorOrSusan(c, "reportHomeHazard", reportHomeHazard(c, kind, by_)))
{
  if inv(c) && canReportHomeHazard(c, kind, by_) {
    var after := reportHomeHazard(c, kind, by_);
    ReportHomeHazardView(c, kind, by_);
    ProofLib.FilterCons((set_x: HazardKind) => !((set_x in c.openProblems)), [kind]);
    ProofLib.FilterNil((set_x: HazardKind) => !((set_x in c.openProblems)), [kind][1..]);
    assert kind in after.openProblems;
    assert |after.openProblems| > 0;
    forall x | x in c.openProblems ensures x in after.openProblems { }
  }
}
