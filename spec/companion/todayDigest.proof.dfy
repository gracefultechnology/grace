lemma KeepForm(needs: seq<NeedsYouItem>, entries: seq<DigestEntry>)
  ensures keepMissedReminderRows(needs, entries) == ProofLib.Filter((n: NeedsYouItem) => ((!n.kind.MissedReminderNeed?) || (exists e :: e in entries && ((e.seqNum == n.seq_) && isMissedReminder(e)))), needs)
{
}

lemma KeepMember(needs: seq<NeedsYouItem>, entries: seq<DigestEntry>, x: NeedsYouItem)
  ensures x in keepMissedReminderRows(needs, entries) <==> (x in needs && ((!x.kind.MissedReminderNeed?) || (exists e :: e in entries && ((e.seqNum == x.seq_) && isMissedReminder(e)))))
{
  KeepForm(needs, entries);
  ProofLib.FilterMember((n: NeedsYouItem) => ((!n.kind.MissedReminderNeed?) || (exists e :: e in entries && ((e.seqNum == n.seq_) && isMissedReminder(e)))), needs, x);
}

lemma ResolveMember(d: TodayDigest, kind: NeedKind, refId: string, by_: DigestActor, x: NeedsYouItem)
  ensures x in resolveNeed(d, kind, refId, by_).needs <==> (x in d.needs && !((x.kind == kind) && (x.refId == refId)))
{
  assert resolveNeed(d, kind, refId, by_).needs == ProofLib.Filter((n: NeedsYouItem) => !(((n.kind == kind) && (n.refId == refId))), d.needs);
  ProofLib.FilterMember((n: NeedsYouItem) => !(((n.kind == kind) && (n.refId == refId))), d.needs, x);
}

lemma CircleMember(d: TodayDigest, concern: shared__careCircle_AlertConcern, by_: DigestActor, x: NeedsYouItem)
  ensures x in circleClosed(d, concern, by_).needs <==> (x in d.needs && x.kind != closedRowKind(concern))
{
  assert circleClosed(d, concern, by_).needs == ProofLib.Filter((n: NeedsYouItem) => (n.kind != closedRowKind(concern)), d.needs);
  ProofLib.FilterMember((n: NeedsYouItem) => (n.kind != closedRowKind(concern)), d.needs, x);
}

lemma RowsFromBefore(d: TodayDigest, after: TodayDigest, via: string)
  requires inv(d)
  requires forall x :: x in after.needs ==> x in d.needs
  requires forall x :: x in after.needs && x.kind.MissedReminderNeed? ==> (exists e :: e in after.entries && ((e.seqNum == x.seq_) && isMissedReminder(e)))
  ensures alwaysMissedReminderRowsMatchMissedEntries(after)
  ensures stepOnlyTheRelaySaysWhoIsOnACall(d, via, after)
{
  forall x | x in after.needs
    ensures exists b :: b in d.needs && (isRow(b, x.kind, x.refId, x.seq_) && (b.helperOnCall == x.helperOnCall))
  {
    assert isRow(x, x.kind, x.refId, x.seq_);
  }
}

lemma HazardAndAskKept(d: TodayDigest, after: TodayDigest, via: string)
  requires forall n :: n in d.needs && (n.kind.HazardNeed? || n.kind.SheAskedNeed?) ==> n in after.needs
  ensures stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, via, after)
{
  forall k | k in [NeedKind.HazardNeed, NeedKind.SheAskedNeed]
    ensures (exists n :: n in d.needs && (n.kind == k)) ==> (exists n :: n in after.needs && (n.kind == k))
  {
    if exists n :: n in d.needs && (n.kind == k) {
      var n :| n in d.needs && (n.kind == k);
      assert n in after.needs;
    }
  }
}

lemma KeptRows(d: TodayDigest, entries: seq<DigestEntry>, after: TodayDigest, via: string)
  requires inv(d)
  requires after.needs == keepMissedReminderRows(d.needs, entries) && after.entries == entries
  ensures alwaysMissedReminderRowsMatchMissedEntries(after)
  ensures stepOnlyTheRelaySaysWhoIsOnACall(d, via, after)
  ensures stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, via, after)
{
  forall x | x in after.needs
    ensures x in d.needs && ((!x.kind.MissedReminderNeed?) || (exists e :: e in entries && ((e.seqNum == x.seq_) && isMissedReminder(e))))
  {
    KeepMember(d.needs, entries, x);
  }
  forall n | n in d.needs && (n.kind.HazardNeed? || n.kind.SheAskedNeed?)
    ensures n in after.needs
  {
    KeepMember(d.needs, entries, n);
  }
  RowsFromBefore(d, after, via);
  HazardAndAskKept(d, after, via);
}

lemma SameKindsKept(d: TodayDigest, after: TodayDigest, via: string)
  requires |after.needs| == |d.needs|
  requires forall i :: 0 <= i < |d.needs| ==> after.needs[i].kind == d.needs[i].kind
  ensures stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, via, after)
{
  forall k | k in [NeedKind.HazardNeed, NeedKind.SheAskedNeed]
    ensures (exists n :: n in d.needs && (n.kind == k)) ==> (exists n :: n in after.needs && (n.kind == k))
  {
    if exists n :: n in d.needs && (n.kind == k) {
      var n :| n in d.needs && (n.kind == k);
      var i :| 0 <= i < |d.needs| && d.needs[i] == n;
      assert after.needs[i] in after.needs;
    }
  }
}

lemma RankedForm(d: TodayDigest, r: int)
  ensures rowsRanked(d, r) == ProofLib.Filter((n: NeedsYouItem) => (needRank(n.kind) == r), d.needs)
{
}

lemma recordOutcome_ensures(d: TodayDigest, seq_: int, went: app__calendar_OutcomeState, caregiverMarked: bool, by_: DigestActor)
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysAppointmentsHaveNoOutcome(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysNoDiagnosticScoresShown(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysOutcomesAreRecorded(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysStuckTaskWasReported(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysTabletHealthBoundsValid(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysNowCardNamesWhatItIsAbout(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> alwaysActivityDigestRespectsPrivacyScope(recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepDisplayNameNeverBlanked(d, recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepTabletReportNeverForgotten(d, recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepOnlyTheRelayReportsOffline(d, "recordOutcome", recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "recordOutcome", recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "recordOutcome", recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "recordOutcome", recordOutcome(d, seq_, went, caregiverMarked, by_)))
  ensures (inv(d) ==> canRecordOutcome(d, seq_, went, caregiverMarked, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, recordOutcome(d, seq_, went, caregiverMarked, by_)))
{
  if inv(d) && canRecordOutcome(d, seq_, went, caregiverMarked, by_) {
    var after := recordOutcome(d, seq_, went, caregiverMarked, by_);
    KeptRows(d, after.entries, after, "recordOutcome");
  }
}

lemma LeftMember(d: TodayDigest, seq_: int, by_: DigestActor, x: DigestEntry)
  ensures x in entryLeft(d, seq_, by_).entries <==> (x in d.entries && x.seqNum != seq_)
{
  assert entryLeft(d, seq_, by_).entries == ProofLib.Filter((e: DigestEntry) => (e.seqNum != seq_), d.entries);
  ProofLib.FilterMember((e: DigestEntry) => (e.seqNum != seq_), d.entries, x);
}

lemma entryLeft_ensures(d: TodayDigest, seq_: int, by_: DigestActor)
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysAppointmentsHaveNoOutcome(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysNoDiagnosticScoresShown(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysOutcomesAreRecorded(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysStuckTaskWasReported(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysTabletHealthBoundsValid(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysNowCardNamesWhatItIsAbout(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> alwaysActivityDigestRespectsPrivacyScope(entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepDisplayNameNeverBlanked(d, entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepTabletReportNeverForgotten(d, entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepOnlyTheRelayReportsOffline(d, "entryLeft", entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "entryLeft", entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "entryLeft", entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "entryLeft", entryLeft(d, seq_, by_)))
  ensures (inv(d) ==> canEntryLeft(d, seq_, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, entryLeft(d, seq_, by_)))
{
  if inv(d) && canEntryLeft(d, seq_, by_) {
    var after := entryLeft(d, seq_, by_);
    forall x | x in after.entries
      ensures x in d.entries
    {
      LeftMember(d, seq_, by_, x);
    }
    KeptRows(d, after.entries, after, "entryLeft");
  }
}

lemma lawAnEntryThatLeftIsGone_ensures(d: TodayDigest, seq_: int)
  ensures (lawAnEntryThatLeftIsGone(d, seq_) == true)
{
  forall x | x in entryLeft(d, seq_, DigestActor.TabletHost).entries
    ensures x.seqNum != seq_
  {
    LeftMember(d, seq_, DigestActor.TabletHost, x);
  }
}

lemma changeCarePlanMode_ensures(d: TodayDigest, nextMode: CarePlanMode, by_: DigestActor)
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysAppointmentsHaveNoOutcome(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysNoDiagnosticScoresShown(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysOutcomesAreRecorded(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysStuckTaskWasReported(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysTabletHealthBoundsValid(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysNowCardNamesWhatItIsAbout(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> alwaysActivityDigestRespectsPrivacyScope(changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepDisplayNameNeverBlanked(d, changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepTabletReportNeverForgotten(d, changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepOnlyTheRelayReportsOffline(d, "changeCarePlanMode", changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "changeCarePlanMode", changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "changeCarePlanMode", changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "changeCarePlanMode", changeCarePlanMode(d, nextMode, by_)))
  ensures (inv(d) ==> canChangeCarePlanMode(d, nextMode, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, changeCarePlanMode(d, nextMode, by_)))
{
  if inv(d) && canChangeCarePlanMode(d, nextMode, by_) {
    var after := changeCarePlanMode(d, nextMode, by_);
    KeptRows(d, after.entries, after, "changeCarePlanMode");
  }
}

lemma setSharingEnabled_ensures(d: TodayDigest, allowSharing: bool, by_: DigestActor)
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysAppointmentsHaveNoOutcome(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysNoDiagnosticScoresShown(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysOutcomesAreRecorded(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysStuckTaskWasReported(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysTabletHealthBoundsValid(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysNowCardNamesWhatItIsAbout(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> alwaysActivityDigestRespectsPrivacyScope(setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepDisplayNameNeverBlanked(d, setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepTabletReportNeverForgotten(d, setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepOnlyTheRelayReportsOffline(d, "setSharingEnabled", setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "setSharingEnabled", setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "setSharingEnabled", setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "setSharingEnabled", setSharingEnabled(d, allowSharing, by_)))
  ensures (inv(d) ==> canSetSharingEnabled(d, allowSharing, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, setSharingEnabled(d, allowSharing, by_)))
{
  if inv(d) && canSetSharingEnabled(d, allowSharing, by_) {
    var after := setSharingEnabled(d, allowSharing, by_);
    KeptRows(d, after.entries, after, "setSharingEnabled");
  }
}

lemma resolveNeed_ensures(d: TodayDigest, kind: NeedKind, refId: string, by_: DigestActor)
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysAppointmentsHaveNoOutcome(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysNoDiagnosticScoresShown(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysOutcomesAreRecorded(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysStuckTaskWasReported(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysTabletHealthBoundsValid(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysNowCardNamesWhatItIsAbout(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> alwaysActivityDigestRespectsPrivacyScope(resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepDisplayNameNeverBlanked(d, resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepTabletReportNeverForgotten(d, resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepOnlyTheRelayReportsOffline(d, "resolveNeed", resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "resolveNeed", resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "resolveNeed", resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "resolveNeed", resolveNeed(d, kind, refId, by_)))
  ensures (inv(d) ==> canResolveNeed(d, kind, refId, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, resolveNeed(d, kind, refId, by_)))
{
  if inv(d) && canResolveNeed(d, kind, refId, by_) {
    var after := resolveNeed(d, kind, refId, by_);
    forall x | x in after.needs
      ensures x in d.needs
    {
      ResolveMember(d, kind, refId, by_, x);
    }
    forall n | n in d.needs && (n.kind.HazardNeed? || n.kind.SheAskedNeed?)
      ensures n in after.needs
    {
      ResolveMember(d, kind, refId, by_, n);
    }
    RowsFromBefore(d, after, "resolveNeed");
    HazardAndAskKept(d, after, "resolveNeed");
  }
}

lemma circleClosed_ensures(d: TodayDigest, concern: shared__careCircle_AlertConcern, by_: DigestActor)
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysAppointmentsHaveNoOutcome(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysNoDiagnosticScoresShown(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysOutcomesAreRecorded(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysStuckTaskWasReported(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysTabletHealthBoundsValid(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysNowCardNamesWhatItIsAbout(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> alwaysActivityDigestRespectsPrivacyScope(circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepDisplayNameNeverBlanked(d, circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepTabletReportNeverForgotten(d, circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepOnlyTheRelayReportsOffline(d, "circleClosed", circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "circleClosed", circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "circleClosed", circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "circleClosed", circleClosed(d, concern, by_)))
  ensures (inv(d) ==> canCircleClosed(d, concern, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, circleClosed(d, concern, by_)))
{
  if inv(d) && canCircleClosed(d, concern, by_) {
    var after := circleClosed(d, concern, by_);
    forall x | x in after.needs
      ensures x in d.needs
    {
      CircleMember(d, concern, by_, x);
    }
    RowsFromBefore(d, after, "circleClosed");
  }
}

lemma helperCallAbout_ensures(d: TodayDigest, kind: NeedKind, refId: string, seq_: int, helper: string, by_: DigestActor)
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysAppointmentsHaveNoOutcome(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysNoDiagnosticScoresShown(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysOutcomesAreRecorded(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysStuckTaskWasReported(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysTabletHealthBoundsValid(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysNowCardNamesWhatItIsAbout(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> alwaysActivityDigestRespectsPrivacyScope(helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepDisplayNameNeverBlanked(d, helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepTabletReportNeverForgotten(d, helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepOnlyTheRelayReportsOffline(d, "helperCallAbout", helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "helperCallAbout", helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "helperCallAbout", helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "helperCallAbout", helperCallAbout(d, kind, refId, seq_, helper, by_)))
  ensures (inv(d) ==> canHelperCallAbout(d, kind, refId, seq_, helper, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, helperCallAbout(d, kind, refId, seq_, helper, by_)))
{
  if inv(d) && canHelperCallAbout(d, kind, refId, seq_, helper, by_) {
    var after := helperCallAbout(d, kind, refId, seq_, helper, by_);
    SameKindsKept(d, after, "helperCallAbout");
  }
}

lemma helperCallEnded_ensures(d: TodayDigest, kind: NeedKind, refId: string, seq_: int, by_: DigestActor)
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysAppointmentsHaveNoOutcome(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysNoDiagnosticScoresShown(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysOutcomesAreRecorded(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysStuckTaskWasReported(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysTabletHealthBoundsValid(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysMissedReminderRowsMatchMissedEntries(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysNowCardNamesWhatItIsAbout(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> alwaysActivityDigestRespectsPrivacyScope(helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepDisplayNameNeverBlanked(d, helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepTabletReportNeverForgotten(d, helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepOnlyTheRelayReportsOffline(d, "helperCallEnded", helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepNeedsRowsOnlyFromTheRelay(d, "helperCallEnded", helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(d, "helperCallEnded", helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepOnlyTheRelaySaysWhoIsOnACall(d, "helperCallEnded", helperCallEnded(d, kind, refId, seq_, by_)))
  ensures (inv(d) ==> canHelperCallEnded(d, kind, refId, seq_, by_) ==> stepTighteningPrivacyNeverRetainsOutOfScopeEntries(d, helperCallEnded(d, kind, refId, seq_, by_)))
{
  if inv(d) && canHelperCallEnded(d, kind, refId, seq_, by_) {
    var after := helperCallEnded(d, kind, refId, seq_, by_);
    SameKindsKept(d, after, "helperCallEnded");
  }
}

lemma lawHazardLeads_ensures(d: TodayDigest)
  ensures (lawHazardLeads(d) == true)
{
  if exists n :: n in d.needs && n.kind.HazardNeed? {
    var h :| h in d.needs && h.kind.HazardNeed?;
    RankedForm(d, 1);
    ProofLib.FilterMember((n: NeedsYouItem) => (needRank(n.kind) == 1), d.needs, h);
    var first := rowsRanked(d, 1);
    assert h in first;
    assert |first| > 0;
    assert first[0] in first;
    ProofLib.FilterMember((n: NeedsYouItem) => (needRank(n.kind) == 1), d.needs, first[0]);
    assert needsShown(d)[0] == first[0];
  }
}
