lemma InviteMemberKnownIdsView(c: CareCircle, memberId: string, role: ActorRole, by_: ActorRole)
  ensures inviteMember(c, memberId, role, by_).knownIds ==
    c.knownIds + ProofLib.Filter((set_x: string) => !((set_x in c.knownIds)), [memberId])
{
}

lemma inviteMember_ensures(c: CareCircle, memberId: string, role: ActorRole, by_: ActorRole)
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> alwaysSeniorOwnerAlwaysExists(inviteMember(c, memberId, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> alwaysOnlySeniorHoldsOwnerRole(inviteMember(c, memberId, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> alwaysCountersNonNegative(inviteMember(c, memberId, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> alwaysRevokedMemberHoldsNoPermissions(inviteMember(c, memberId, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> stepKnownMembersNeverDisappear(c, inviteMember(c, memberId, role, by_)))
  ensures (inv(c) ==> canInviteMember(c, memberId, role, by_) ==> stepSeniorVetoOverridesCaregiverAction(c, "inviteMember", inviteMember(c, memberId, role, by_)))
{
  if inv(c) && canInviteMember(c, memberId, role, by_) {
    var after := inviteMember(c, memberId, role, by_);
    InviteMemberKnownIdsView(c, memberId, role, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in c.knownIds)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in c.knownIds)), [memberId][1..]);
    assert after.knownIds == c.knownIds + [memberId];
    assert "senior" in after.knownIds;
    assert ("$" + "senior")[1..] == "senior" && ("$" + memberId)[1..] == memberId;
    assert roleOf(after, "senior") == roleOf(c, "senior");
    assert statusOf(after, "senior") == statusOf(c, "senior");
    forall id | id in after.knownIds
      ensures roleOf(after, id).SeniorOwner? ==> id == "senior"
    {
      if id == memberId {
        assert roleOf(after, memberId) == role;
      } else {
        assert id in c.knownIds;
        assert ("$" + id)[1..] == id && ("$" + memberId)[1..] == memberId;
        assert roleOf(after, id) == roleOf(c, id);
      }
    }
  }
}
