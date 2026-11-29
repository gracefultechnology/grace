lemma AnswerCallParticipantsView(c: FamilyCall, by_: CallActor)
  ensures answerCall(c, by_).state.activeParticipants ==
    c.activeParticipants + ProofLib.Filter((set_x: string) => !((set_x in c.activeParticipants)), ["senior"])
{
}

lemma JoinGroupCallParticipantsView(c: FamilyCall, memberId: string, by_: CallActor)
  ensures joinGroupCall(c, memberId, by_).state.activeParticipants ==
    c.activeParticipants + ProofLib.Filter((set_x: string) => !((set_x in c.activeParticipants)), [memberId])
{
}

lemma GrantDropInConsentView(c: FamilyCall, memberId: string, by_: CallActor)
  ensures grantDropInConsent(c, memberId, by_).state.dropInConsentedIds ==
    c.dropInConsentedIds + ProofLib.Filter((set_x: string) => !((set_x in c.dropInConsentedIds)), [memberId])
{
}

lemma RevokeDropInConsentView(c: FamilyCall, memberId: string, by_: CallActor)
  ensures revokeDropInConsent(c, memberId, by_).state.dropInConsentedIds ==
    ProofLib.Filter((set_x: string) => !((set_x in [memberId])), c.dropInConsentedIds)
{
}

lemma TickDropInCountdownParticipantsView(c: FamilyCall, elapsedSec: int, by_: CallActor)
  requires elapsedSec >= c.countdownSec
  ensures tickDropInCountdown(c, elapsedSec, by_).state.activeParticipants ==
    c.activeParticipants + ProofLib.Filter((set_x: string) => !((set_x in c.activeParticipants)), ["senior"])
{
}

lemma answerCall_ensures(c: FamilyCall, by_: CallActor)
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(answerCall(c, by_).state))
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> alwaysNoDedicatedAgentPhoneNumber(answerCall(c, by_).state))
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> alwaysCallIdAndCaptionsConsistent(answerCall(c, by_).state))
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> alwaysDropInRequiresPriorConsentAndCountdown(answerCall(c, by_).state))
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> stepCallIdMonotonic(c, answerCall(c, by_).state))
  ensures (inv(c) ==> canAnswerCall(c, by_) ==> stepSeniorRejectEndsCallCleanly(c, "answerCall", answerCall(c, by_).state))
{
  if inv(c) && canAnswerCall(c, by_) {
    var after := answerCall(c, by_);
    AnswerCallParticipantsView(c, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in c.activeParticipants)), ["senior"]);
    ProofLib.FilterNil((set_x: string) => !((set_x in c.activeParticipants)), ["senior"][1..]);
    assert |after.state.activeParticipants| <= |c.activeParticipants| + 1;
    assert |c.activeParticipants| <= 1;
  }
}

lemma joinGroupCall_ensures(c: FamilyCall, memberId: string, by_: CallActor)
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(joinGroupCall(c, memberId, by_).state))
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> alwaysNoDedicatedAgentPhoneNumber(joinGroupCall(c, memberId, by_).state))
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> alwaysCallIdAndCaptionsConsistent(joinGroupCall(c, memberId, by_).state))
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> alwaysDropInRequiresPriorConsentAndCountdown(joinGroupCall(c, memberId, by_).state))
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> stepCallIdMonotonic(c, joinGroupCall(c, memberId, by_).state))
  ensures (inv(c) ==> canJoinGroupCall(c, memberId, by_) ==> stepSeniorRejectEndsCallCleanly(c, "joinGroupCall", joinGroupCall(c, memberId, by_).state))
{
  if inv(c) && canJoinGroupCall(c, memberId, by_) {
    var after := joinGroupCall(c, memberId, by_);
    JoinGroupCallParticipantsView(c, memberId, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in c.activeParticipants)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in c.activeParticipants)), [memberId][1..]);
    assert after.state.activeParticipants == c.activeParticipants + [memberId];
  }
}

lemma grantDropInConsent_ensures(c: FamilyCall, memberId: string, by_: CallActor)
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(grantDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> alwaysNoDedicatedAgentPhoneNumber(grantDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> alwaysCallIdAndCaptionsConsistent(grantDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> alwaysDropInRequiresPriorConsentAndCountdown(grantDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> stepCallIdMonotonic(c, grantDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canGrantDropInConsent(c, memberId, by_) ==> stepSeniorRejectEndsCallCleanly(c, "grantDropInConsent", grantDropInConsent(c, memberId, by_).state))
{
  if inv(c) && canGrantDropInConsent(c, memberId, by_) {
    var after := grantDropInConsent(c, memberId, by_);
    GrantDropInConsentView(c, memberId, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in c.dropInConsentedIds)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in c.dropInConsentedIds)), [memberId][1..]);
    assert after.state.dropInConsentedIds == c.dropInConsentedIds + [memberId];
  }
}

lemma revokeDropInConsent_ensures(c: FamilyCall, memberId: string, by_: CallActor)
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(revokeDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> alwaysNoDedicatedAgentPhoneNumber(revokeDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> alwaysCallIdAndCaptionsConsistent(revokeDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> alwaysDropInRequiresPriorConsentAndCountdown(revokeDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> stepCallIdMonotonic(c, revokeDropInConsent(c, memberId, by_).state))
  ensures (inv(c) ==> canRevokeDropInConsent(c, memberId, by_) ==> stepSeniorRejectEndsCallCleanly(c, "revokeDropInConsent", revokeDropInConsent(c, memberId, by_).state))
{
  if inv(c) && canRevokeDropInConsent(c, memberId, by_) {
    var after := revokeDropInConsent(c, memberId, by_);
    RevokeDropInConsentView(c, memberId, by_);
    forall x | x in after.state.dropInConsentedIds
      ensures x in c.dropInConsentedIds && x in c.trustedIds
    {
      ProofLib.FilterMember((set_x: string) => !((set_x in [memberId])), c.dropInConsentedIds, x);
    }
    if c.phase.DropInCountdown? && c.callerId != memberId {
      ProofLib.FilterMember((set_x: string) => !((set_x in [memberId])), c.dropInConsentedIds, c.callerId);
      assert c.callerId in after.state.dropInConsentedIds;
    }
  }
}

lemma tickDropInCountdown_ensures(c: FamilyCall, elapsedSec: int, by_: CallActor)
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(tickDropInCountdown(c, elapsedSec, by_).state))
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> alwaysNoDedicatedAgentPhoneNumber(tickDropInCountdown(c, elapsedSec, by_).state))
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> alwaysCallIdAndCaptionsConsistent(tickDropInCountdown(c, elapsedSec, by_).state))
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> alwaysDropInRequiresPriorConsentAndCountdown(tickDropInCountdown(c, elapsedSec, by_).state))
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> stepCallIdMonotonic(c, tickDropInCountdown(c, elapsedSec, by_).state))
  ensures (inv(c) ==> canTickDropInCountdown(c, elapsedSec, by_) ==> stepSeniorRejectEndsCallCleanly(c, "tickDropInCountdown", tickDropInCountdown(c, elapsedSec, by_).state))
{
  if inv(c) && canTickDropInCountdown(c, elapsedSec, by_) {
    var after := tickDropInCountdown(c, elapsedSec, by_);
    if elapsedSec >= c.countdownSec {
      TickDropInCountdownParticipantsView(c, elapsedSec, by_);
      ProofLib.FilterCons((set_x: string) => !((set_x in c.activeParticipants)), ["senior"]);
      ProofLib.FilterNil((set_x: string) => !((set_x in c.activeParticipants)), ["senior"][1..]);
      assert |after.state.activeParticipants| <= |c.activeParticipants| + 1;
      assert |c.activeParticipants| <= 1;
    }
  }
}
