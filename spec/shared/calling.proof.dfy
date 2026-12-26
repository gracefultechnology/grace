lemma CallExcludeMembers(xs: seq<string>, who: string)
  ensures forall x :: x in ProofLib.Filter((set_x: string) => !((set_x in [who])), xs) <==> (x in xs && x != who)
  ensures |xs| == 0 ==> |ProofLib.Filter((set_x: string) => !((set_x in [who])), xs)| == 0
{
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), xs) <==> (x in xs && x != who) {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), xs, x);
  }
  if |xs| == 0 {
    ProofLib.FilterNil((set_x: string) => !((set_x in [who])), xs);
  }
}

lemma CallUnionMembers(xs: seq<string>, ys: seq<string>)
  ensures forall x :: x in xs + ProofLib.Filter((set_x: string) => !((set_x in xs)), ys) <==> (x in xs || x in ys)
{
  forall x ensures x in xs + ProofLib.Filter((set_x: string) => !((set_x in xs)), ys) <==> (x in xs || x in ys) {
    ProofLib.FilterMember((set_x: string) => !((set_x in xs)), ys, x);
  }
}

lemma TurnDownJoinView(c: Call, person: string, by_: CallDevice)
  ensures turnDownJoin(c, person, by_).joinAsked == ProofLib.Filter((set_x: string) => !((set_x in [person])), c.joinAsked)
{
}

lemma turnDownJoin_ensures(c: Call, person: string, by_: CallDevice)
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysNoDedicatedAgentPhoneNumber(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysDeliveredRingBelongsToACall(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysSeniorInEveryLiveCall(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysRingStopsAt60s(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysAtMostFourPeople(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysMissedCallFromSomeoneCallable(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysMediaStateBelongsToPeopleInCall(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysQuietRingIsAnIncomingRing(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysCountersAndCountdownValid(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysViewersMaySee(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysShareOnlyInLiveCall(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysOneHandOnTheScreen(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysProtectedSurfaceRedactsVideo(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysKillTeardownUnder150Ms(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepCallIdMonotonic(c, turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepRingDeliveredOnlyByServer(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepLiveOnlyAfterObservedJoin(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepAddRecordsWhoAddedWhom(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepEndingCallEndsShare(c, turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepQuietHoursRingQuietly(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepAskingToJoinRingsNobody(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepSeniorTouchReturnsControl(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepControlBackEndsTheCheck(c, turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepGraceAsksBeforeGoingOn(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepScreenChangeKeepsCall(c, "turnDownJoin", turnDownJoin(c, person, by_)))
  ensures (inv(c) ==> canTurnDownJoin(c, person, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "turnDownJoin", turnDownJoin(c, person, by_)))
{
  if inv(c) && canTurnDownJoin(c, person, by_) {
    TurnDownJoinView(c, person, by_);
    CallExcludeMembers(c.joinAsked, person);
  }
}

lemma AskToJoinView(c: Call, who: string, by_: CallDevice)
  ensures askToJoin(c, who, by_).joinAsked == c.joinAsked + ProofLib.Filter((set_x: string) => !((set_x in c.joinAsked)), [who])
{
}

lemma askToJoin_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysSeniorInEveryLiveCall(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysRingStopsAt60s(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysAtMostFourPeople(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysCountersAndCountdownValid(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysViewersMaySee(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysShareOnlyInLiveCall(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysOneHandOnTheScreen(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysKillTeardownUnder150Ms(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepCallIdMonotonic(c, askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepEndingCallEndsShare(c, askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepQuietHoursRingQuietly(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepControlBackEndsTheCheck(c, askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepScreenChangeKeepsCall(c, "askToJoin", askToJoin(c, who, by_)))
  ensures (inv(c) ==> canAskToJoin(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "askToJoin", askToJoin(c, who, by_)))
{
  if inv(c) && canAskToJoin(c, who, by_) {
    AskToJoinView(c, who, by_);
    CallUnionMembers(c.joinAsked, [who]);
  }
}

lemma FreshCallView(caller: string, other: string, wantsScreen: bool, privateContext: string, c: Call)
  ensures freshCall(caller, other, wantsScreen, privateContext, c).people == [seniorId] + ProofLib.Filter((set_x: string) => !((set_x in [seniorId])), [other])
  ensures freshCall(caller, other, wantsScreen, privateContext, c).joined == []
  ensures freshCall(caller, other, wantsScreen, privateContext, c).callable == c.callable
  ensures freshCall(caller, other, wantsScreen, privateContext, c).supportStaffed == c.supportStaffed
  ensures freshCall(caller, other, wantsScreen, privateContext, c).caller == caller
{
}

lemma placeCall_ensures(c: Call, callee: string, wantsScreen: bool, privateContext: string, by_: CallDevice)
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysNoDedicatedAgentPhoneNumber(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysDeliveredRingBelongsToACall(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysSeniorInEveryLiveCall(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysRingStopsAt60s(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysAtMostFourPeople(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysMissedCallFromSomeoneCallable(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysMediaStateBelongsToPeopleInCall(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysQuietRingIsAnIncomingRing(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysCountersAndCountdownValid(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysViewersMaySee(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysShareOnlyInLiveCall(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysOneHandOnTheScreen(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysProtectedSurfaceRedactsVideo(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysKillTeardownUnder150Ms(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepCallIdMonotonic(c, placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepRingDeliveredOnlyByServer(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepLiveOnlyAfterObservedJoin(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepAddRecordsWhoAddedWhom(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepEndingCallEndsShare(c, placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepQuietHoursRingQuietly(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepAskingToJoinRingsNobody(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepSeniorTouchReturnsControl(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepControlBackEndsTheCheck(c, placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepGraceAsksBeforeGoingOn(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepScreenChangeKeepsCall(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canPlaceCall(c, callee, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "placeCall", placeCall(c, callee, wantsScreen, privateContext, by_).state))
{
  if inv(c) && canPlaceCall(c, callee, by_) {
    var after := placeCall(c, callee, wantsScreen, privateContext, by_).state;
    FreshCallView(seniorId, callee, wantsScreen, privateContext, c);
    CallExcludeMembers([callee], seniorId);
    assert after.callable == c.callable && after.supportStaffed == c.supportStaffed;
    forall p | p in after.people ensures p == seniorId || mayBeInCall(after, p) {
      if p != seniorId {
        assert p in ProofLib.Filter((set_x: string) => !((set_x in [seniorId])), [callee]);
        ProofLib.FilterMember((set_x: string) => !((set_x in [seniorId])), [callee], p);
        assert p == callee;
      }
    }
    assert seniorId in after.people;
  }
}

lemma ringFromPhone_ensures(c: Call, who: string, wantsScreen: bool, privateContext: string, by_: CallDevice)
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysNoDedicatedAgentPhoneNumber(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysDeliveredRingBelongsToACall(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysSeniorInEveryLiveCall(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysRingStopsAt60s(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysAtMostFourPeople(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysMissedCallFromSomeoneCallable(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysMediaStateBelongsToPeopleInCall(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysQuietRingIsAnIncomingRing(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysCountersAndCountdownValid(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysViewersMaySee(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysShareOnlyInLiveCall(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysOneHandOnTheScreen(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysProtectedSurfaceRedactsVideo(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysKillTeardownUnder150Ms(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepCallIdMonotonic(c, ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepRingDeliveredOnlyByServer(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepLiveOnlyAfterObservedJoin(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepAddRecordsWhoAddedWhom(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepEndingCallEndsShare(c, ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepQuietHoursRingQuietly(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepAskingToJoinRingsNobody(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepSeniorTouchReturnsControl(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepControlBackEndsTheCheck(c, ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepGraceAsksBeforeGoingOn(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepScreenChangeKeepsCall(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
  ensures (inv(c) ==> canRingFromPhone(c, who, wantsScreen, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "ringFromPhone", ringFromPhone(c, who, wantsScreen, privateContext, by_).state))
{
  if inv(c) && canRingFromPhone(c, who, wantsScreen, by_) {
    var after := ringFromPhone(c, who, wantsScreen, privateContext, by_).state;
    FreshCallView(who, who, wantsScreen, privateContext, c);
    CallExcludeMembers([who], seniorId);
    assert after.callable == c.callable && after.supportStaffed == c.supportStaffed;
    forall p | p in after.people ensures p == seniorId || mayBeInCall(after, p) {
      if p != seniorId {
        assert p in ProofLib.Filter((set_x: string) => !((set_x in [seniorId])), [who]);
        ProofLib.FilterMember((set_x: string) => !((set_x in [seniorId])), [who], p);
        assert p == who;
      }
    }
    assert seniorId in after.people;
  }
}

lemma InvitePersonView(c: Call, who: string, person: string, by_: CallDevice)
  ensures invitePerson(c, who, person, by_).state.people == c.people + ProofLib.Filter((set_x: string) => !((set_x in c.people)), [person])
  ensures invitePerson(c, who, person, by_).state.joinAsked == ProofLib.Filter((set_x: string) => !((set_x in [person])), c.joinAsked)
{
}

lemma invitePerson_ensures(c: Call, who: string, person: string, by_: CallDevice)
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysNoDedicatedAgentPhoneNumber(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysDeliveredRingBelongsToACall(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysSeniorInEveryLiveCall(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysRingStopsAt60s(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysAtMostFourPeople(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysMissedCallFromSomeoneCallable(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysMediaStateBelongsToPeopleInCall(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysQuietRingIsAnIncomingRing(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysCountersAndCountdownValid(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysViewersMaySee(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysShareOnlyInLiveCall(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysOneHandOnTheScreen(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysProtectedSurfaceRedactsVideo(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysKillTeardownUnder150Ms(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepCallIdMonotonic(c, invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepRingDeliveredOnlyByServer(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepLiveOnlyAfterObservedJoin(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepAddRecordsWhoAddedWhom(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepEndingCallEndsShare(c, invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepQuietHoursRingQuietly(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepAskingToJoinRingsNobody(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepSeniorTouchReturnsControl(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepControlBackEndsTheCheck(c, invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepGraceAsksBeforeGoingOn(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepScreenChangeKeepsCall(c, "invitePerson", invitePerson(c, who, person, by_).state))
  ensures (inv(c) ==> canInvitePerson(c, who, person, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "invitePerson", invitePerson(c, who, person, by_).state))
{
  if inv(c) && canInvitePerson(c, who, person, by_) {
    InvitePersonView(c, who, person, by_);
    CallUnionMembers(c.people, [person]);
    CallExcludeMembers(c.joinAsked, person);
  }
}

lemma ExpireInviteView(c: Call, person: string, by_: CallDevice)
  ensures expireInvite(c, person, by_).people == ProofLib.Filter((set_x: string) => !((set_x in [person])), c.people)
  ensures expireInvite(c, person, by_).micOff == ProofLib.Filter((set_x: string) => !((set_x in [person])), c.micOff)
  ensures expireInvite(c, person, by_).camOff == ProofLib.Filter((set_x: string) => !((set_x in [person])), c.camOff)
{
}

lemma expireInvite_ensures(c: Call, person: string, by_: CallDevice)
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysNoDedicatedAgentPhoneNumber(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysDeliveredRingBelongsToACall(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysSeniorInEveryLiveCall(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysRingStopsAt60s(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysAtMostFourPeople(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysMissedCallFromSomeoneCallable(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysMediaStateBelongsToPeopleInCall(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysQuietRingIsAnIncomingRing(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysCountersAndCountdownValid(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysViewersMaySee(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysShareOnlyInLiveCall(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysOneHandOnTheScreen(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysProtectedSurfaceRedactsVideo(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysKillTeardownUnder150Ms(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepCallIdMonotonic(c, expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepRingDeliveredOnlyByServer(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepLiveOnlyAfterObservedJoin(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepAddRecordsWhoAddedWhom(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepEndingCallEndsShare(c, expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepQuietHoursRingQuietly(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepAskingToJoinRingsNobody(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepSeniorTouchReturnsControl(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepControlBackEndsTheCheck(c, expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepGraceAsksBeforeGoingOn(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepScreenChangeKeepsCall(c, "expireInvite", expireInvite(c, person, by_)))
  ensures (inv(c) ==> canExpireInvite(c, person, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "expireInvite", expireInvite(c, person, by_)))
{
  if inv(c) && canExpireInvite(c, person, by_) {
    var after := expireInvite(c, person, by_);
    ExpireInviteView(c, person, by_);
    CallExcludeMembers(c.people, person);
    CallExcludeMembers(c.micOff, person);
    CallExcludeMembers(c.camOff, person);
    assert person != seniorId;
    assert seniorId in c.people;
    ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.people, seniorId);
    assert seniorId in after.people;
    forall p | p in after.people ensures p == seniorId || mayBeInCall(after, p) {
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.people, p);
    }
    forall p | p in after.joined ensures p in after.people {
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.people, p);
    }
    forall p | p in after.micOff ensures p in after.people {
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.micOff, p);
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.people, p);
    }
    forall p | p in after.camOff ensures p in after.people {
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.camOff, p);
      ProofLib.FilterMember((set_x: string) => !((set_x in [person])), c.people, p);
    }
  }
}

lemma DeclineCallView(c: Call, who: string, by_: CallDevice, remaining: seq<string>)
  requires remaining == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.people)
  ensures !(who == seniorId || !(exists p :: p in remaining && p != seniorId)) ==>
    declineCall(c, who, by_) == c.(people := remaining, micOff := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.micOff), camOff := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.camOff))
  ensures (who == seniorId || !(exists p :: p in remaining && p != seniorId)) ==>
    declineCall(c, who, by_) == endedCall(EndReason.Declined, c)
{
}

lemma DeclineCallKeptFacts(c: Call, who: string, by_: CallDevice, remaining: seq<string>)
  requires remaining == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.people)
  requires inv(c) && canDeclineCall(c, who, by_)
  requires !(who == seniorId || !(exists p :: p in remaining && p != seniorId))
  ensures alwaysOnlyCircleMembersCanRingOrJoin(declineCall(c, who, by_))
  ensures alwaysMediaStateBelongsToPeopleInCall(declineCall(c, who, by_))
  ensures alwaysJoinRequestsWaitOutsideTheCall(declineCall(c, who, by_))
{
  var after := declineCall(c, who, by_);
  DeclineCallView(c, who, by_, remaining);
  ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, seniorId);
  assert seniorId in after.people;
  forall p | p in after.people ensures p == seniorId || mayBeInCall(after, p) {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, p);
  }
  forall p | p in after.joined ensures p in after.people {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, p);
  }
  forall p | p in after.micOff ensures p in after.people {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.micOff, p);
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, p);
  }
  forall p | p in after.camOff ensures p in after.people {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.camOff, p);
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, p);
  }
  forall p | p in after.joinAsked ensures p in after.callable && !(p in after.people) {
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, p);
  }
}

lemma declineCall_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysSeniorInEveryLiveCall(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysRingStopsAt60s(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysAtMostFourPeople(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysCountersAndCountdownValid(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysViewersMaySee(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysShareOnlyInLiveCall(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysOneHandOnTheScreen(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysKillTeardownUnder150Ms(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepCallIdMonotonic(c, declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepEndingCallEndsShare(c, declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepQuietHoursRingQuietly(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepControlBackEndsTheCheck(c, declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepScreenChangeKeepsCall(c, "declineCall", declineCall(c, who, by_)))
  ensures (inv(c) ==> canDeclineCall(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "declineCall", declineCall(c, who, by_)))
{
  if inv(c) && canDeclineCall(c, who, by_) {
    var remaining := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.people);
    DeclineCallView(c, who, by_, remaining);
    if !(who == seniorId || !(exists p :: p in remaining && p != seniorId)) {
      DeclineCallKeptFacts(c, who, by_, remaining);
    }
  }
}

lemma SetMicView(c: Call, who: string, on: bool, by_: CallDevice)
  ensures setMic(c, who, on, by_).micOff == (if on then ProofLib.Filter((set_x: string) => !((set_x in [who])), c.micOff) else (c.micOff + ProofLib.Filter((set_x: string) => !((set_x in c.micOff)), [who])))
{
}

lemma setMic_ensures(c: Call, who: string, on: bool, by_: CallDevice)
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysNoDedicatedAgentPhoneNumber(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysDeliveredRingBelongsToACall(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysSeniorInEveryLiveCall(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysRingStopsAt60s(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysAtMostFourPeople(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysMissedCallFromSomeoneCallable(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysMediaStateBelongsToPeopleInCall(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysQuietRingIsAnIncomingRing(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysCountersAndCountdownValid(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysViewersMaySee(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysShareOnlyInLiveCall(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysOneHandOnTheScreen(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysProtectedSurfaceRedactsVideo(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysKillTeardownUnder150Ms(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepCallIdMonotonic(c, setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepRingDeliveredOnlyByServer(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepLiveOnlyAfterObservedJoin(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepAddRecordsWhoAddedWhom(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepEndingCallEndsShare(c, setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepQuietHoursRingQuietly(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepAskingToJoinRingsNobody(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepSeniorTouchReturnsControl(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepControlBackEndsTheCheck(c, setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepGraceAsksBeforeGoingOn(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepScreenChangeKeepsCall(c, "setMic", setMic(c, who, on, by_)))
  ensures (inv(c) ==> canSetMic(c, who, on, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "setMic", setMic(c, who, on, by_)))
{
  if inv(c) && canSetMic(c, who, on, by_) {
    SetMicView(c, who, on, by_);
    CallExcludeMembers(c.micOff, who);
    CallUnionMembers(c.micOff, [who]);
  }
}

lemma SetCameraView(c: Call, who: string, on: bool, by_: CallDevice)
  ensures setCamera(c, who, on, by_).camOff == (if on then ProofLib.Filter((set_x: string) => !((set_x in [who])), c.camOff) else (c.camOff + ProofLib.Filter((set_x: string) => !((set_x in c.camOff)), [who])))
{
}

lemma setCamera_ensures(c: Call, who: string, on: bool, by_: CallDevice)
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysNoDedicatedAgentPhoneNumber(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysDeliveredRingBelongsToACall(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysSeniorInEveryLiveCall(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysRingStopsAt60s(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysAtMostFourPeople(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysMissedCallFromSomeoneCallable(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysMediaStateBelongsToPeopleInCall(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysQuietRingIsAnIncomingRing(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysCountersAndCountdownValid(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysViewersMaySee(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysShareOnlyInLiveCall(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysOneHandOnTheScreen(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysProtectedSurfaceRedactsVideo(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysKillTeardownUnder150Ms(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepCallIdMonotonic(c, setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepRingDeliveredOnlyByServer(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepLiveOnlyAfterObservedJoin(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepAddRecordsWhoAddedWhom(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepEndingCallEndsShare(c, setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepQuietHoursRingQuietly(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepAskingToJoinRingsNobody(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepSeniorTouchReturnsControl(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepControlBackEndsTheCheck(c, setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepGraceAsksBeforeGoingOn(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepScreenChangeKeepsCall(c, "setCamera", setCamera(c, who, on, by_)))
  ensures (inv(c) ==> canSetCamera(c, who, on, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "setCamera", setCamera(c, who, on, by_)))
{
  if inv(c) && canSetCamera(c, who, on, by_) {
    SetCameraView(c, who, on, by_);
    CallExcludeMembers(c.camOff, who);
    CallUnionMembers(c.camOff, [who]);
  }
}

lemma LinkChangedView(c: Call, who: string, good: bool, by_: CallDevice)
  ensures linkChanged(c, who, good, by_).reconnecting == (if good then ProofLib.Filter((set_x: string) => !((set_x in [who])), c.reconnecting) else (c.reconnecting + ProofLib.Filter((set_x: string) => !((set_x in c.reconnecting)), [who])))
{
}

lemma linkChanged_ensures(c: Call, who: string, good: bool, by_: CallDevice)
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysNoDedicatedAgentPhoneNumber(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysDeliveredRingBelongsToACall(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysSeniorInEveryLiveCall(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysRingStopsAt60s(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysAtMostFourPeople(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysMissedCallFromSomeoneCallable(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysMediaStateBelongsToPeopleInCall(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysQuietRingIsAnIncomingRing(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysCountersAndCountdownValid(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysViewersMaySee(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysShareOnlyInLiveCall(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysOneHandOnTheScreen(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysProtectedSurfaceRedactsVideo(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysKillTeardownUnder150Ms(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepCallIdMonotonic(c, linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepRingDeliveredOnlyByServer(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepLiveOnlyAfterObservedJoin(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepAddRecordsWhoAddedWhom(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepEndingCallEndsShare(c, linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepQuietHoursRingQuietly(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepAskingToJoinRingsNobody(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepSeniorTouchReturnsControl(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepControlBackEndsTheCheck(c, linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepGraceAsksBeforeGoingOn(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepScreenChangeKeepsCall(c, "linkChanged", linkChanged(c, who, good, by_)))
  ensures (inv(c) ==> canLinkChanged(c, who, good, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "linkChanged", linkChanged(c, who, good, by_)))
{
  if inv(c) && canLinkChanged(c, who, good, by_) {
    LinkChangedView(c, who, good, by_);
    CallExcludeMembers(c.reconnecting, who);
    CallUnionMembers(c.reconnecting, [who]);
  }
}

lemma ConfirmBiometricView(c: Call, who: string, by_: CallDevice)
  ensures confirmBiometric(c, who, by_).steppedUp == c.steppedUp + ProofLib.Filter((set_x: string) => !((set_x in c.steppedUp)), [who])
{
}

lemma confirmBiometric_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysSeniorInEveryLiveCall(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysRingStopsAt60s(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysAtMostFourPeople(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysCountersAndCountdownValid(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysViewersMaySee(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysShareOnlyInLiveCall(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysOneHandOnTheScreen(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysKillTeardownUnder150Ms(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepCallIdMonotonic(c, confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepEndingCallEndsShare(c, confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepQuietHoursRingQuietly(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepControlBackEndsTheCheck(c, confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepScreenChangeKeepsCall(c, "confirmBiometric", confirmBiometric(c, who, by_)))
  ensures (inv(c) ==> canConfirmBiometric(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "confirmBiometric", confirmBiometric(c, who, by_)))
{
  if inv(c) && canConfirmBiometric(c, who, by_) {
    ConfirmBiometricView(c, who, by_);
    CallUnionMembers(c.steppedUp, [who]);
  }
}

lemma GiveBackControlView(c: Call, who: string, by_: CallDevice)
  ensures giveBackControl(c, who, by_).steppedUp == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.steppedUp)
{
}

lemma giveBackControl_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysSeniorInEveryLiveCall(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysRingStopsAt60s(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysAtMostFourPeople(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysCountersAndCountdownValid(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysViewersMaySee(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysShareOnlyInLiveCall(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysOneHandOnTheScreen(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysKillTeardownUnder150Ms(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepCallIdMonotonic(c, giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepEndingCallEndsShare(c, giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepQuietHoursRingQuietly(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepControlBackEndsTheCheck(c, giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepScreenChangeKeepsCall(c, "giveBackControl", giveBackControl(c, who, by_)))
  ensures (inv(c) ==> canGiveBackControl(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "giveBackControl", giveBackControl(c, who, by_)))
{
  if inv(c) && canGiveBackControl(c, who, by_) {
    GiveBackControlView(c, who, by_);
    CallExcludeMembers(c.steppedUp, who);
  }
}

lemma SfuJoinedView(c: Call, who: string, by_: CallDevice)
  ensures sfuJoined(c, who, by_).joined == c.joined + ProofLib.Filter((set_x: string) => !((set_x in c.joined)), [who])
{
}

lemma sfuJoined_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysSeniorInEveryLiveCall(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysRingStopsAt60s(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysAtMostFourPeople(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysCountersAndCountdownValid(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysViewersMaySee(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysShareOnlyInLiveCall(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysOneHandOnTheScreen(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysKillTeardownUnder150Ms(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepCallIdMonotonic(c, sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepEndingCallEndsShare(c, sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepQuietHoursRingQuietly(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepControlBackEndsTheCheck(c, sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepScreenChangeKeepsCall(c, "sfuJoined", sfuJoined(c, who, by_)))
  ensures (inv(c) ==> canSfuJoined(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "sfuJoined", sfuJoined(c, who, by_)))
{
  if inv(c) && canSfuJoined(c, who, by_) {
    SfuJoinedView(c, who, by_);
    CallUnionMembers(c.joined, [who]);
  }
}

lemma StartSharingView(c: Call, viewerIds: seq<string>, by_: CallDevice)
  ensures startSharing(c, viewerIds, by_).viewers == (if c.sharePhase.Sharing? then (c.viewers + ProofLib.Filter((set_x: string) => !((set_x in c.viewers)), viewerIds)) else viewerIds)
{
}

lemma startSharing_ensures(c: Call, viewerIds: seq<string>, by_: CallDevice)
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysNoDedicatedAgentPhoneNumber(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysDeliveredRingBelongsToACall(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysSeniorInEveryLiveCall(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysRingStopsAt60s(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysAtMostFourPeople(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysMissedCallFromSomeoneCallable(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysMediaStateBelongsToPeopleInCall(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysQuietRingIsAnIncomingRing(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysCountersAndCountdownValid(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysViewersMaySee(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysShareOnlyInLiveCall(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysOneHandOnTheScreen(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysProtectedSurfaceRedactsVideo(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysKillTeardownUnder150Ms(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepCallIdMonotonic(c, startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepRingDeliveredOnlyByServer(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepLiveOnlyAfterObservedJoin(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepAddRecordsWhoAddedWhom(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepEndingCallEndsShare(c, startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepQuietHoursRingQuietly(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepAskingToJoinRingsNobody(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepSeniorTouchReturnsControl(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepControlBackEndsTheCheck(c, startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepGraceAsksBeforeGoingOn(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepScreenChangeKeepsCall(c, "startSharing", startSharing(c, viewerIds, by_)))
  ensures (inv(c) ==> canStartSharing(c, viewerIds, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "startSharing", startSharing(c, viewerIds, by_)))
{
  if inv(c) && canStartSharing(c, viewerIds, by_) {
    StartSharingView(c, viewerIds, by_);
    CallUnionMembers(c.viewers, viewerIds);
  }
}

lemma StopSeeingView(c: Call, who: string, by_: CallDevice)
  ensures |ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0 ==> stopSeeing(c, who, by_) == stopSharing(c, CallDevice.Tablet)
  ensures |ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| != 0 ==>
    stopSeeing(c, who, by_) == c.(viewers := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers), steppedUp := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.steppedUp), controller := (if (c.controller == who) then seniorId else c.controller), graceSteps := (if (c.controller == who) then handBack(c) else c.graceSteps))
{
}

lemma stopSeeing_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysSeniorInEveryLiveCall(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysRingStopsAt60s(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysAtMostFourPeople(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysCountersAndCountdownValid(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysViewersMaySee(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysShareOnlyInLiveCall(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysOneHandOnTheScreen(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysKillTeardownUnder150Ms(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepCallIdMonotonic(c, stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepEndingCallEndsShare(c, stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepQuietHoursRingQuietly(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepControlBackEndsTheCheck(c, stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepScreenChangeKeepsCall(c, "stopSeeing", stopSeeing(c, who, by_)))
  ensures (inv(c) ==> canStopSeeing(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "stopSeeing", stopSeeing(c, who, by_)))
{
  if inv(c) && canStopSeeing(c, who, by_) {
    var after := stopSeeing(c, who, by_);
    StopSeeingView(c, who, by_);
    CallExcludeMembers(c.viewers, who);
    CallExcludeMembers(c.steppedUp, who);
    if |ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| != 0 {
      forall p | p in after.steppedUp ensures p in after.viewers && mayHelp(after, p) {
        assert p in c.steppedUp && p != who;
        assert mayHelp(c, p);
      }
    }
  }
}

lemma WithoutPersonEnds(who: string, reason: EndReason, c: Call, joinedNow: seq<string>)
  requires joinedNow == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined)
  requires (who == seniorId || !(exists p :: p in joinedNow && p != seniorId))
  ensures withoutPerson(who, reason, c) == endedCall(reason, c)
{
}

lemma WithoutPersonKeeps(who: string, reason: EndReason, c: Call, joinedNow: seq<string>)
  requires joinedNow == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined)
  requires !(who == seniorId || !(exists p :: p in joinedNow && p != seniorId))
  ensures withoutPerson(who, reason, c) == c.(people := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.people), joined := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined), micOff := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.micOff), camOff := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.camOff), reconnecting := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.reconnecting), viewers := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then [] else ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)), steppedUp := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then [] else ProofLib.Filter((set_x: string) => !((set_x in [who])), c.steppedUp)), controller := (if (((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) || (c.controller == who)) then seniorId else c.controller), graceSteps := (if (((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) || (c.controller == who)) then handBack(c) else c.graceSteps), graceHelpMayTap := (c.graceHelpMayTap && (who != graceHelpId)), sharePhase := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then SharePhase.NotSharing else c.sharePhase), shareAskedBy := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then "" else c.shareAskedBy), shareWaitSec := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then 0 else c.shareWaitSec), countdownLeft := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then 0 else c.countdownLeft), videoRedacted := (if ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) then false else c.videoRedacted))
{
}

lemma WithoutPersonSteps(who: string, reason: EndReason, c: Call)
  ensures withoutPerson(who, reason, c).callId == c.callId
  ensures withoutPerson(who, reason, c).viewportEpoch == c.viewportEpoch
  ensures withoutPerson(who, reason, c).graceSteps == c.graceSteps || withoutPerson(who, reason, c).graceSteps == handBack(c)
  ensures !handBack(c).StepsRunning? || c.graceSteps.StepsRunning?
{
  var joinedNow := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined);
  if (who == seniorId || !(exists p :: p in joinedNow && p != seniorId)) {
    WithoutPersonEnds(who, reason, c, joinedNow);
  } else {
    WithoutPersonKeeps(who, reason, c, joinedNow);
  }
}

lemma WithoutPersonInv(who: string, reason: EndReason, c: Call)
  requires inv(c) && c.phase.Live? && who in c.joined
  ensures inv(withoutPerson(who, reason, c))
{
  var after := withoutPerson(who, reason, c);
  var joinedNow := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined);
  if (who == seniorId || !(exists p :: p in joinedNow && p != seniorId)) {
    WithoutPersonEnds(who, reason, c, joinedNow);
  } else {
    WithoutPersonKeeps(who, reason, c, joinedNow);
    WithoutPersonKeptInv(who, reason, c, joinedNow);
  }
}

lemma WithoutPersonKeptInv(who: string, reason: EndReason, c: Call, joinedNow: seq<string>)
  requires joinedNow == ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined)
  requires inv(c) && c.phase.Live? && who in c.joined && !(who == seniorId || !(exists p :: p in joinedNow && p != seniorId))
  ensures inv(withoutPerson(who, reason, c))
{
  var after := withoutPerson(who, reason, c);
  WithoutPersonKeeps(who, reason, c, joinedNow);
  var gone := ((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who)));
  var back := (((c.sharePhase.Sharing? && (|ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers)| == 0)) || ((c.sharePhase.ShareAsked? || c.sharePhase.ShareCountdown?) && (c.shareAskedBy == who))) || (c.controller == who));
  assert who != seniorId;
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.people) <==> (x in c.people && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.people, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined) <==> (x in c.joined && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.joined, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.micOff) <==> (x in c.micOff && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.micOff, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.camOff) <==> (x in c.camOff && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.camOff, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.reconnecting) <==> (x in c.reconnecting && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.reconnecting, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.viewers) <==> (x in c.viewers && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.viewers, x); }
  forall x ensures x in ProofLib.Filter((set_x: string) => !((set_x in [who])), c.steppedUp) <==> (x in c.steppedUp && x != who) { ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.steppedUp, x); }
  forall p | p in after.people ensures p == seniorId || mayBeInCall(after, p) { assert p in c.people; }
  forall p | p in after.joined ensures p in after.people { assert p in c.joined; }
  forall p | p in after.micOff ensures p in after.people { assert p in c.micOff; }
  forall p | p in after.camOff ensures p in after.people { assert p in c.camOff; }
  forall p | p in after.reconnecting ensures p in after.joined { assert p in c.reconnecting; }
  forall p | p in after.viewers ensures p in after.joined && maySee(after, p) { assert p in c.viewers && p != who; }
  forall p | p in after.steppedUp ensures p in after.viewers && mayHelp(after, p) {
    assert !gone && p in c.steppedUp && p != who;
    assert p in c.viewers && mayHelp(c, p);
  }
  if after.controller != seniorId {
    assert !back && c.controller != who && c.controller in c.viewers && c.controller in c.steppedUp;
    assert after.controller in after.viewers && after.controller in after.steppedUp;
    assert mayHelp(c, c.controller);
  }
  assert seniorId in after.joined;
  assert seniorId in after.people;
  if !c.sharePhase.Sharing? {
    assert |c.viewers| == 0;
    ProofLib.FilterNil((set_x: string) => !((set_x in [who])), c.viewers);
  }
  assert alwaysOnlyCircleMembersCanRingOrJoin(after);
  assert alwaysSeniorInEveryLiveCall(after);
  assert alwaysMediaStateBelongsToPeopleInCall(after);
  assert alwaysJoinRequestsWaitOutsideTheCall(after);
  assert alwaysCountersAndCountdownValid(after);
  assert alwaysViewersMaySee(after);
  assert alwaysShareOnlyInLiveCall(after);
  assert alwaysActiveTakeoverRequiresExplicitAuthority(after);
  assert alwaysOneHandOnTheScreen(after);
  assert alwaysGraceHelpTapsOnlyAfterHerYes(after);
}

lemma lawSomeoneWhoLeftIsNotNamed_ensures(c: Call, who: string)
  ensures (lawSomeoneWhoLeftIsNotNamed(c, who) == true)
{
  var joinedNow := ProofLib.Filter((set_x: string) => !((set_x in [who])), c.joined);
  if (who == seniorId || !(exists p :: p in joinedNow && p != seniorId)) {
    WithoutPersonEnds(who, EndReason.HungUp, c, joinedNow);
  } else {
    WithoutPersonKeeps(who, EndReason.HungUp, c, joinedNow);
    ProofLib.FilterMember((set_x: string) => !((set_x in [who])), c.joined, who);
    ProofLib.FilterMember((set_x: string) => !((set_x in [seniorId])), joinedNow, who);
  }
}

lemma leaveCall_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysSeniorInEveryLiveCall(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysRingStopsAt60s(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysAtMostFourPeople(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysCountersAndCountdownValid(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysViewersMaySee(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysShareOnlyInLiveCall(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysOneHandOnTheScreen(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysKillTeardownUnder150Ms(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepCallIdMonotonic(c, leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepEndingCallEndsShare(c, leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepQuietHoursRingQuietly(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepControlBackEndsTheCheck(c, leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepScreenChangeKeepsCall(c, "leaveCall", leaveCall(c, who, by_)))
  ensures (inv(c) ==> canLeaveCall(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "leaveCall", leaveCall(c, who, by_)))
{
  if inv(c) && canLeaveCall(c, who, by_) {
    WithoutPersonInv(who, EndReason.HungUp, c);
    WithoutPersonSteps(who, EndReason.HungUp, c);
  }
}

lemma reconnectExpired_ensures(c: Call, who: string, by_: CallDevice)
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysNoDedicatedAgentPhoneNumber(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysDeliveredRingBelongsToACall(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysSeniorInEveryLiveCall(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysRingStopsAt60s(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysAtMostFourPeople(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysMissedCallFromSomeoneCallable(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysMediaStateBelongsToPeopleInCall(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysQuietRingIsAnIncomingRing(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysCountersAndCountdownValid(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysViewersMaySee(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysShareOnlyInLiveCall(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysOneHandOnTheScreen(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysProtectedSurfaceRedactsVideo(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysKillTeardownUnder150Ms(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepCallIdMonotonic(c, reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepRingDeliveredOnlyByServer(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepLiveOnlyAfterObservedJoin(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepAddRecordsWhoAddedWhom(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepEndingCallEndsShare(c, reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepQuietHoursRingQuietly(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepAskingToJoinRingsNobody(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepSeniorTouchReturnsControl(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepControlBackEndsTheCheck(c, reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepGraceAsksBeforeGoingOn(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepScreenChangeKeepsCall(c, "reconnectExpired", reconnectExpired(c, who, by_)))
  ensures (inv(c) ==> canReconnectExpired(c, who, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "reconnectExpired", reconnectExpired(c, who, by_)))
{
  if inv(c) && canReconnectExpired(c, who, by_) {
    WithoutPersonInv(who, EndReason.Dropped, c);
    WithoutPersonSteps(who, EndReason.Dropped, c);
  }
}

lemma TickShareStarts(c: Call, elapsedSec: int, by_: CallDevice)
  requires inv(c) && canTickShare(c, elapsedSec, by_) && c.sharePhase.ShareCountdown? && elapsedSec >= c.countdownLeft
  ensures tickShare(c, elapsedSec, by_) == c.(sharePhase := SharePhase.Sharing, viewers := [c.shareAskedBy], controller := seniorId, steppedUp := [], shareAskedBy := "", shareWaitSec := 0, countdownLeft := 0, viewportEpoch := (c.viewportEpoch + 1), videoRedacted := isProtectedScreen(c.screen))
  ensures inv(tickShare(c, elapsedSec, by_))
{
  var after := tickShare(c, elapsedSec, by_);
  assert c.phase.Live?;
  assert c.controller == seniorId;
  assert |c.viewers| == 0;
  assert c.shareAskedBy in c.joined && maySee(c, c.shareAskedBy);
  assert after.viewers == [c.shareAskedBy];
  forall p | p in after.viewers ensures p in after.joined && maySee(after, p) { }
}

lemma TickShareCountsDown(c: Call, elapsedSec: int, by_: CallDevice)
  requires inv(c) && canTickShare(c, elapsedSec, by_) && c.sharePhase.ShareCountdown? && elapsedSec < c.countdownLeft
  ensures tickShare(c, elapsedSec, by_) == c.(countdownLeft := (c.countdownLeft - elapsedSec))
  ensures inv(c.(countdownLeft := (c.countdownLeft - elapsedSec)))
{
}

lemma TickShareAskWaits(c: Call, elapsedSec: int, by_: CallDevice)
  requires inv(c) && canTickShare(c, elapsedSec, by_) && c.sharePhase.ShareAsked? && c.shareWaitSec + elapsedSec < shareAskTimeoutSec
  ensures tickShare(c, elapsedSec, by_) == c.(shareWaitSec := (c.shareWaitSec + elapsedSec))
  ensures inv(c.(shareWaitSec := (c.shareWaitSec + elapsedSec)))
{
}

lemma TickShareAskLapses(c: Call, elapsedSec: int, by_: CallDevice)
  requires inv(c) && canTickShare(c, elapsedSec, by_) && c.sharePhase.ShareAsked? && c.shareWaitSec + elapsedSec >= shareAskTimeoutSec
  ensures tickShare(c, elapsedSec, by_) == c.(sharePhase := SharePhase.NotSharing, shareAskedBy := "", shareWaitSec := 0, countdownLeft := 0)
  ensures inv(c.(sharePhase := SharePhase.NotSharing, shareAskedBy := "", shareWaitSec := 0, countdownLeft := 0))
{
  assert |c.viewers| == 0;
}

lemma tickShare_ensures(c: Call, elapsedSec: int, by_: CallDevice)
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysOnlyCircleMembersCanRingOrJoin(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysNoDedicatedAgentPhoneNumber(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysDeliveredRingBelongsToACall(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysSeniorInEveryLiveCall(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysRingStopsAt60s(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysLetHerKnowOnlyAfterConfirmedPush(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysAtMostFourPeople(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysMissedCallFromSomeoneCallable(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysMediaStateBelongsToPeopleInCall(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysQuietRingIsAnIncomingRing(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysJoinRequestsWaitOutsideTheCall(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysCountersAndCountdownValid(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysViewersMaySee(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysShareOnlyInLiveCall(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysActiveTakeoverRequiresExplicitAuthority(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysOneHandOnTheScreen(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysProtectedSurfaceRedactsVideo(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysKillTeardownUnder150Ms(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> alwaysGraceHelpTapsOnlyAfterHerYes(tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepCallIdMonotonic(c, tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepRingDeliveredOnlyByServer(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepLiveOnlyAfterObservedJoin(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepAddRecordsWhoAddedWhom(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepMissedCallStaysUntilTheyTalk(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepEndingCallEndsShare(c, tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepQuietHoursRingQuietly(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepOnlyThePrimaryRingsOutLoud(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepAskingToJoinRingsNobody(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepShareNeedsSeniorTapOrManagedCountdown(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepSeniorTouchReturnsControl(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepControlBackEndsTheCheck(c, tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepGraceAsksBeforeGoingOn(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepProtectedSurfaceBlocksInputInjection(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepSeniorKillSwitchEndsSessionImmediately(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepScreenChangeKeepsCall(c, "tickShare", tickShare(c, elapsedSec, by_)))
  ensures (inv(c) ==> canTickShare(c, elapsedSec, by_) ==> stepGraceHelpTapsOnlyByHerTap(c, "tickShare", tickShare(c, elapsedSec, by_)))
{
  if inv(c) && canTickShare(c, elapsedSec, by_) {
    if c.sharePhase.ShareCountdown? && elapsedSec >= c.countdownLeft {
      TickShareStarts(c, elapsedSec, by_);
    } else if c.sharePhase.ShareCountdown? {
      TickShareCountsDown(c, elapsedSec, by_);
    } else if c.shareWaitSec + elapsedSec < shareAskTimeoutSec {
      TickShareAskWaits(c, elapsedSec, by_);
    } else {
      TickShareAskLapses(c, elapsedSec, by_);
    }
  }
}
