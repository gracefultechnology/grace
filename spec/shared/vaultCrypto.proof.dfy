lemma PairSeniorTabletView(v: SharedVault, by_: VaultActor)
  ensures pairSeniorTablet(v, by_).state.activeMemberIds ==
    v.activeMemberIds + ProofLib.Filter((set_x: string) => !((set_x in v.activeMemberIds)), ["senior"])
{
}

lemma GrantMemberKeyView(v: SharedVault, memberId: string, by_: VaultActor)
  ensures grantMemberKey(v, memberId, by_).state.activeMemberIds ==
    v.activeMemberIds + ProofLib.Filter((set_x: string) => !((set_x in v.activeMemberIds)), [memberId])
{
}

lemma RevokeMemberView(v: SharedVault, memberId: string, by_: VaultActor)
  ensures revokeMemberAndRotateEpoch(v, memberId, by_).state.activeMemberIds ==
    ProofLib.Filter((set_x: string) => !((set_x in [memberId])), v.activeMemberIds)
  ensures revokeMemberAndRotateEpoch(v, memberId, by_).state.revokedMemberIds ==
    v.revokedMemberIds + ProofLib.Filter((set_x: string) => !((set_x in v.revokedMemberIds)), [memberId])
{
}

lemma pairSeniorTablet_ensures(v: SharedVault, by_: VaultActor)
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> alwaysVaultCountersValid(pairSeniorTablet(v, by_).state))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> alwaysActiveAndRevokedDisjoint(pairSeniorTablet(v, by_).state))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> alwaysRevokedMemberCannotReceiveCurrentEpochKey(pairSeniorTablet(v, by_).state))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> alwaysExecutorRecoveryRequiresFull72hUncancelledDelay(pairSeniorTablet(v, by_).state))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> stepAutofillOnlyNeverRevealsSecret(v, "pairSeniorTablet", pairSeniorTablet(v, by_).state, pairSeniorTablet(v, by_).out))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> stepEpochMonotonicAndRevocationFlagsItems(v, "pairSeniorTablet", pairSeniorTablet(v, by_).state))
  ensures (inv(v) ==> canPairSeniorTablet(v, by_) ==> stepActiveAdminOrSeniorVetoAbortsRecoveryImmediately(v, "pairSeniorTablet", pairSeniorTablet(v, by_).state))
{
  if inv(v) && canPairSeniorTablet(v, by_) {
    var after := pairSeniorTablet(v, by_).state;
    PairSeniorTabletView(v, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in v.activeMemberIds)), ["senior"]);
    ProofLib.FilterNil((set_x: string) => !((set_x in v.activeMemberIds)), ["senior"][1..]);
    forall id | id in after.activeMemberIds
      ensures !(id in after.revokedMemberIds)
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) <= after.epoch
    {
      if id != "senior" {
        assert id in v.activeMemberIds;
        assert ("$" + id)[1..] == id && ("$" + "senior")[1..] == "senior";
      }
    }
    forall id | id in after.revokedMemberIds
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) < after.epoch
    {
      assert id != "senior";
      assert ("$" + id)[1..] == id && ("$" + "senior")[1..] == "senior";
    }
  }
}

lemma grantMemberKey_ensures(v: SharedVault, memberId: string, by_: VaultActor)
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> alwaysVaultCountersValid(grantMemberKey(v, memberId, by_).state))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> alwaysActiveAndRevokedDisjoint(grantMemberKey(v, memberId, by_).state))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> alwaysRevokedMemberCannotReceiveCurrentEpochKey(grantMemberKey(v, memberId, by_).state))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> alwaysExecutorRecoveryRequiresFull72hUncancelledDelay(grantMemberKey(v, memberId, by_).state))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> stepAutofillOnlyNeverRevealsSecret(v, "grantMemberKey", grantMemberKey(v, memberId, by_).state, grantMemberKey(v, memberId, by_).out))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> stepEpochMonotonicAndRevocationFlagsItems(v, "grantMemberKey", grantMemberKey(v, memberId, by_).state))
  ensures (inv(v) ==> canGrantMemberKey(v, memberId, by_) ==> stepActiveAdminOrSeniorVetoAbortsRecoveryImmediately(v, "grantMemberKey", grantMemberKey(v, memberId, by_).state))
{
  if inv(v) && canGrantMemberKey(v, memberId, by_) {
    var after := grantMemberKey(v, memberId, by_).state;
    GrantMemberKeyView(v, memberId, by_);
    ProofLib.FilterCons((set_x: string) => !((set_x in v.activeMemberIds)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in v.activeMemberIds)), [memberId][1..]);
    assert after.activeMemberIds == v.activeMemberIds + [memberId];
    forall id | id in after.activeMemberIds
      ensures !(id in after.revokedMemberIds)
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) <= after.epoch
    {
      if id != memberId {
        assert id in v.activeMemberIds;
        assert ("$" + id)[1..] == id && ("$" + memberId)[1..] == memberId;
      }
    }
    forall id | id in after.revokedMemberIds
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) < after.epoch
    {
      assert id != memberId;
      assert ("$" + id)[1..] == id && ("$" + memberId)[1..] == memberId;
    }
  }
}

lemma revokeMemberAndRotateEpoch_ensures(v: SharedVault, memberId: string, by_: VaultActor)
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> alwaysVaultCountersValid(revokeMemberAndRotateEpoch(v, memberId, by_).state))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> alwaysActiveAndRevokedDisjoint(revokeMemberAndRotateEpoch(v, memberId, by_).state))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> alwaysRevokedMemberCannotReceiveCurrentEpochKey(revokeMemberAndRotateEpoch(v, memberId, by_).state))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> alwaysExecutorRecoveryRequiresFull72hUncancelledDelay(revokeMemberAndRotateEpoch(v, memberId, by_).state))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> stepAutofillOnlyNeverRevealsSecret(v, "revokeMemberAndRotateEpoch", revokeMemberAndRotateEpoch(v, memberId, by_).state, revokeMemberAndRotateEpoch(v, memberId, by_).out))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> stepEpochMonotonicAndRevocationFlagsItems(v, "revokeMemberAndRotateEpoch", revokeMemberAndRotateEpoch(v, memberId, by_).state))
  ensures (inv(v) ==> canRevokeMemberAndRotateEpoch(v, memberId, by_) ==> stepActiveAdminOrSeniorVetoAbortsRecoveryImmediately(v, "revokeMemberAndRotateEpoch", revokeMemberAndRotateEpoch(v, memberId, by_).state))
{
  if inv(v) && canRevokeMemberAndRotateEpoch(v, memberId, by_) {
    var after := revokeMemberAndRotateEpoch(v, memberId, by_).state;
    RevokeMemberView(v, memberId, by_);
    ProofLib.FilterMember((set_x: string) => !((set_x in [memberId])), v.activeMemberIds, "primary");
    assert "primary" in after.activeMemberIds;
    ProofLib.FilterCons((set_x: string) => !((set_x in v.revokedMemberIds)), [memberId]);
    ProofLib.FilterNil((set_x: string) => !((set_x in v.revokedMemberIds)), [memberId][1..]);
    assert after.revokedMemberIds == v.revokedMemberIds + [memberId];
    assert !("senior" in after.revokedMemberIds);
    forall id | id in after.activeMemberIds
      ensures !(id in after.revokedMemberIds)
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) <= after.epoch
    {
      ProofLib.FilterMember((set_x: string) => !((set_x in [memberId])), v.activeMemberIds, id);
      assert id in v.activeMemberIds && id != memberId;
    }
    forall id | id in after.revokedMemberIds
      ensures lookup0_shared__vaultCrypto(after.memberEpoch, id, 0) < after.epoch
    {
      if id == memberId {
        assert memberId in v.activeMemberIds;
        assert lookup0_shared__vaultCrypto(v.memberEpoch, memberId, 0) <= v.epoch;
      } else {
        assert id in v.revokedMemberIds;
        assert lookup0_shared__vaultCrypto(v.memberEpoch, id, 0) < v.epoch;
      }
    }
  }
}
