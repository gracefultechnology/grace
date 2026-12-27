lemma HistoryKeepsNewest(c: Conversation)
  ensures |sentHistory(c)| == (if |c.messages| < historyMessages then |c.messages| else historyMessages)
  ensures |c.messages| > 0 ==> sentHistory(c)[|sentHistory(c)| - 1] == c.messages[|c.messages| - 1]
  decreases |c.messages|
{
  if |c.messages| > 0 {
    var earlier := c.(messages := c.messages[..|c.messages| - 1]);
    var last := c.messages[|c.messages| - 1];
    assert c.messages == earlier.messages + [last];
    HistoryKeepsNewest(earlier);
    ProofLib.FoldLeftAppend((kept: seq<Message>, m: Message) => ((if (|kept| < historyMessages) then kept else kept[1..]) + [m]), [], earlier.messages, last);
  }
}

lemma lawHistoryWindowIsBounded_ensures(c: Conversation)
  ensures (lawHistoryWindowIsBounded(c) == true)
{
  HistoryKeepsNewest(c);
}

lemma WaitingLeftNonEmpty(position: int, texts: seq<string>)
  requires forall t :: t in texts ==> t != ""
  ensures forall t :: t in waitingLeft(position, texts).kept ==> t != ""
  decreases |texts|
{
  if |texts| == 0 {
    assert texts == [];
  } else {
    var earlier := texts[..|texts| - 1];
    var last := texts[|texts| - 1];
    assert texts == earlier + [last];
    assert last in texts;
    forall t | t in earlier
      ensures t != ""
    {
      var i :| 0 <= i < |earlier| && earlier[i] == t;
      assert texts[i] == t;
      assert t in texts;
    }
    WaitingLeftNonEmpty(position, earlier);
    ProofLib.FoldLeftAppend(
      (taken: WaitingLeft, text: string) => WaitingLeft((taken.index + 1), (if (taken.index == position) then taken.kept else (taken.kept + [text]))),
      WaitingLeft(0, []),
      earlier,
      last
    );
    var prev := waitingLeft(position, earlier);
    assert waitingLeft(position, texts).kept == (if prev.index == position then prev.kept else prev.kept + [last]);
  }
}

lemma removeWaiting_ensures(c: Conversation, position: int, text: string, by_: ConversationActor)
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysListeningHasAnActiveExchange(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysAnswersBelongToTheQuestion(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysPausedMicrophoneIsOff(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysInterruptionsMarkMessages(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysRecognitionRetriesAreBounded(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysReadingPositionExists(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysGenerationsAreNonnegative(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysMessagesHaveContent(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> alwaysTheOutageIsTheTabletsOwn(removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepTypeKeepsPendingResponse(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepAJoinedRequestIsStillOneRequest(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepSpeakingNeverOpensTheMicrophone(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepOnlyMovingOnLeavesTheSubject(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepOnlyHerTurnStartsAnExchange(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepSubjectsNeverReturn(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepRepeatNeverOpensListening(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepPauseKeepsTheReply(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepSilenceNeverAnswers(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepTranscriptIsRetained(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepDraftSurvivesModeChanges(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepReadingIsNotPulledAway(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepPrivateRemovalCancelsOutput(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepOnlyTalkOpensTheMicrophone(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepKeptWordsAreNeverSent(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepTheOutageIsNotInTheTranscript(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepWaitingMessagesStayUntilSentOrRemoved(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepAnsweringAgainSendsWhatWaited(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepSpeechFailureStopsVoice(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepTellingOfLostWordsChangesNothingElse(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepReplyPartsWaitForTheWholeReply(c, "removeWaiting", removeWaiting(c, position, text, by_)))
  ensures (inv(c) ==> canRemoveWaiting(c, position, text, by_) ==> stepHostTurnsNeverSpeakForHer(c, "removeWaiting", removeWaiting(c, position, text, by_)))
{
  if inv(c) && canRemoveWaiting(c, position, text, by_) {
    WaitingLeftNonEmpty(position, c.waiting);
  }
}

lemma answerAgain_ensures(c: Conversation, token: int, by_: ConversationActor)
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysListeningHasAnActiveExchange(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysAnswersBelongToTheQuestion(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysPausedMicrophoneIsOff(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysInterruptionsMarkMessages(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysRecognitionRetriesAreBounded(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysReadingPositionExists(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysGenerationsAreNonnegative(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysMessagesHaveContent(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> alwaysTheOutageIsTheTabletsOwn(answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepTypeKeepsPendingResponse(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepAJoinedRequestIsStillOneRequest(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepSpeakingNeverOpensTheMicrophone(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepOnlyMovingOnLeavesTheSubject(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepOnlyHerTurnStartsAnExchange(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepSubjectsNeverReturn(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepRepeatNeverOpensListening(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepPauseKeepsTheReply(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepSilenceNeverAnswers(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepTranscriptIsRetained(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepDraftSurvivesModeChanges(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepReadingIsNotPulledAway(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepPrivateRemovalCancelsOutput(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepOnlyTalkOpensTheMicrophone(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepKeptWordsAreNeverSent(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepTheOutageIsNotInTheTranscript(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepWaitingMessagesStayUntilSentOrRemoved(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepAnsweringAgainSendsWhatWaited(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepSpeechFailureStopsVoice(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepTellingOfLostWordsChangesNothingElse(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepReplyPartsWaitForTheWholeReply(c, "answerAgain", answerAgain(c, token, by_)))
  ensures (inv(c) ==> canAnswerAgain(c, token, by_) ==> stepHostTurnsNeverSpeakForHer(c, "answerAgain", answerAgain(c, token, by_)))
{
  if inv(c) && canAnswerAgain(c, token, by_) {
    var after := answerAgain(c, token, by_);
    var added := seq(|c.waiting|, i requires 0 <= i < |c.waiting| => Message(MessageAuthor.HumanMessage, c.waiting[i]));
    assert after.messages == c.messages + added;
    forall m | m in after.messages
      ensures m.text != ""
    {
      if m in c.messages {
        assert m.text != "";
      } else {
        assert m in added;
        var i :| 0 <= i < |c.waiting| && added[i] == m;
        assert c.waiting[i] in c.waiting;
      }
    }
  }
}

lemma ARefusedVoiceIsHerNewestMessage(c: Conversation, failure: SpeechFailure)
  requires !toldByTablet(speechFailureText(failure))
  ensures nthOr0_app__conversation(speechFailure(c, c.generation, failure, ConversationRuntime).messages, |speechFailure(c, c.generation, failure, ConversationRuntime).messages| - 1, emptyHumanMessage) == Message(GraceMessage, speechFailureText(failure))
{
}

lemma ARefusalForTheAccountIsNotAnOutage()
  ensures !toldByTablet(speechFailureText(SignedOut))
  ensures !toldByTablet(speechFailureText(NoAllowance))
{
}

lemma lawARefusedVoiceReadsTheAccountAgain_ensures(c: Conversation)
  ensures (lawARefusedVoiceReadsTheAccountAgain(c) == true)
{
  ARefusalForTheAccountIsNotAnOutage();
  ARefusedVoiceIsHerNewestMessage(c, SignedOut);
  ARefusedVoiceIsHerNewestMessage(c, NoAllowance);
}
