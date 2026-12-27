lemma skip_ensures(s: Setup, st: SetupStage)
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysTheCurrentStepIsNotAlreadyTrue(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysTheCountFitsTheStepsShown(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysPutOffAccountIsStillMissing(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysPutOffEmailIsStillMissing(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysTheEndIsSavedOnlyWhileGraceCanThink(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysEarlierStepsAreSettled(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysAwayMeansSetUpWentAway(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysEndingIsAtTheHandOver(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysTheHandOverIsNotAQuestion(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysEndTokensCount(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysATabletSignInIsConfirmedForTheSignedInAccount(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> alwaysOnlyAnAuthorizedAccountCarriesAGoogleConnection(skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepRestartKeepsTheStep(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepOnlyItsAnswerASkipOrItsOutcomeAdvances(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepNeverGoesBack(s, skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepAccountIsPassedOnlyWithAnAccount(s, skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepEmailIsDoneOnlyWithAnAccount(s, skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepSetUpEndsOnlyWhileGraceCanThink(s, skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepSetUpHearsOnlyAfterSayingWhereHerVoiceGoes(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepTalkIsTriedOnlyWhileGraceSpeaks(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepVoiceToldIsKept(s, skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepGoogleOpensOnlyOverEmailAndCalendar(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepNothingElseAnswersWhileGoogleIsOpen(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepLeavingGoogleMovesOnFromEmailAndCalendar(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepEachRunEndsOnce(s, skip(s, st), []))
  ensures (inv(s) ==> canSkip(s, st) ==> stepOnlyTheAcknowledgementEnds(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepOnlyThePersonConfirmsATabletSignIn(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepTheAccountComesOnlyFromItsOwnSource(s, "skip", skip(s, st)))
  ensures (inv(s) ==> canSkip(s, st) ==> stepTheGoogleLinkChangesOnlyByReport(s, "skip", skip(s, st)))
{
  if inv(s) && canSkip(s, st) {
    assert st == s.progress.step;
    assert alwaysEarlierStepsAreSettled(s);
    assert !st.HandOverStep?;
    SetupRecordCurrent(s, false);
    var onward := s.(progress := SetupProgress(nextStep(st), withOutcome(s.progress, st, false)));
    SetupApplyOneFact(onward, SetupStage.WifiStep);
    var wifi := onward.(progress := passOne(onward.progress, SetupStage.WifiStep, s.facts));
    SetupApplyOneFact(wifi, SetupStage.AccountStep);
    var account := wifi.(progress := passOne(wifi.progress, SetupStage.AccountStep, s.facts));
    SetupApplyOneFact(account, SetupStage.EmailStep);
    var email := account.(progress := passOne(account.progress, SetupStage.EmailStep, s.facts));
    SetupApplyOneFact(email, SetupStage.NameStep);
    var named := email.(progress := passOne(email.progress, SetupStage.NameStep, s.facts));
    assert skip(s, st).progress == named.progress;
  }
}

lemma SetupStageOrder(st: SetupStage, stage: SetupStage)
  ensures orderOf(st) == orderOf(stage) ==> st == stage
  ensures !st.HandOverStep? ==> orderOf(nextStep(st)) == orderOf(st) + 1
{
}

lemma SetupSettledAt(s: Setup, stage: SetupStage)
  requires alwaysEarlierStepsAreSettled(s)
  requires stage in allSetupSteps
  ensures if orderOf(stage) < orderOf(s.progress.step) then !outcomeOf(s.progress, stage).Pending?
          else outcomeOf(s.progress, stage).Pending?
{
}

lemma SetupRecordCurrent(s: Setup, answered: bool)
  requires alwaysEarlierStepsAreSettled(s)
  requires !s.progress.step.HandOverStep?
  ensures alwaysEarlierStepsAreSettled(s.(progress := SetupProgress(
    nextStep(s.progress.step), withOutcome(s.progress, s.progress.step, answered))))
{
  var current := s.progress.step;
  var updated := s.(progress := SetupProgress(nextStep(current), withOutcome(s.progress, current, answered)));
  forall stage | stage in allSetupSteps
    ensures if orderOf(stage) < orderOf(updated.progress.step) then !outcomeOf(updated.progress, stage).Pending?
            else outcomeOf(updated.progress, stage).Pending?
  {
    SetupSettledAt(s, stage);
    SetupStageOrder(current, stage);
    if stage == current {
      assert outcomeOf(updated.progress, stage) == outcomeFor(answered);
    } else {
      assert outcomeOf(updated.progress, stage) == outcomeOf(s.progress, stage);
    }
  }
}

lemma SetupApplyOneFact(s: Setup, stage: SetupStage)
  requires alwaysEarlierStepsAreSettled(s)
  requires !stage.HandOverStep?
  ensures alwaysEarlierStepsAreSettled(s.(progress := passOne(s.progress, stage, s.facts)))
{
  if passes(stage, s.facts) {
    if stage == s.progress.step {
      SetupRecordCurrent(s, true);
    } else if outcomeOf(s.progress, stage).PutOff? {
      assert stage in allSetupSteps;
      SetupSettledAt(s, stage);
      assert orderOf(stage) < orderOf(s.progress.step);
      var updated := s.(progress := passOne(s.progress, stage, s.facts));
      forall other | other in allSetupSteps
        ensures if orderOf(other) < orderOf(updated.progress.step) then !outcomeOf(updated.progress, other).Pending?
                else outcomeOf(updated.progress, other).Pending?
      {
        SetupSettledAt(s, other);
        SetupStageOrder(stage, other);
        if other == stage {
          assert outcomeOf(updated.progress, other).Done?;
        } else {
          assert outcomeOf(updated.progress, other) == outcomeOf(s.progress, other);
        }
      }
    }
  }
}

lemma hearNotNow_ensures(s: Setup, st: SetupStage)
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysTheCurrentStepIsNotAlreadyTrue(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysTheCountFitsTheStepsShown(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysPutOffAccountIsStillMissing(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysPutOffEmailIsStillMissing(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysTheEndIsSavedOnlyWhileGraceCanThink(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysEarlierStepsAreSettled(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysAwayMeansSetUpWentAway(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysEndingIsAtTheHandOver(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysTheHandOverIsNotAQuestion(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysEndTokensCount(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysATabletSignInIsConfirmedForTheSignedInAccount(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> alwaysOnlyAnAuthorizedAccountCarriesAGoogleConnection(hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepRestartKeepsTheStep(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepOnlyItsAnswerASkipOrItsOutcomeAdvances(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepNeverGoesBack(s, hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepAccountIsPassedOnlyWithAnAccount(s, hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepEmailIsDoneOnlyWithAnAccount(s, hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepSetUpEndsOnlyWhileGraceCanThink(s, hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepSetUpHearsOnlyAfterSayingWhereHerVoiceGoes(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepTalkIsTriedOnlyWhileGraceSpeaks(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepVoiceToldIsKept(s, hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepGoogleOpensOnlyOverEmailAndCalendar(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepNothingElseAnswersWhileGoogleIsOpen(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepLeavingGoogleMovesOnFromEmailAndCalendar(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepEachRunEndsOnce(s, hearNotNow(s, st), []))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepOnlyTheAcknowledgementEnds(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepOnlyThePersonConfirmsATabletSignIn(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepTheAccountComesOnlyFromItsOwnSource(s, "hearNotNow", hearNotNow(s, st)))
  ensures (inv(s) ==> canHearNotNow(s, st) ==> stepTheGoogleLinkChangesOnlyByReport(s, "hearNotNow", hearNotNow(s, st)))
{
  skip_ensures(s, st);
  assert hearNotNow(s, st) == skip(s, st);
}
