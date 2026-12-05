lemma answerAgain_ensures(a: Assistant, token: int, by_: app__conversation_ConversationActor)
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysGraceWorksOnlyOnTheVisiblePage(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysGuidanceIsNotAhead(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysDoneMeansVerifiedCompletion(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysConversationRules(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysHiddenIsQuiet(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysTaskContextExists(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysOperationsBelongToWorkingTasks(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysOnlyVerifiedEndpointsClaimCompletion(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysConversationOffersAndInterruptions(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> alwaysReplacementIsComplete(answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> stepShowChatKeepsTheSize(a, "answerAgain", answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> stepClosePreservesTask(a, "answerAgain", answerAgain(a, token, by_)))
  ensures (inv(a) ==> canAnswerAgain(a, token, by_) ==> stepWindowChangesKeepConversation(a, "answerAgain", answerAgain(a, token, by_)))
{
  if inv(a) && canAnswerAgain(a, token, by_) {
    app__conversation_answerAgain_ensures(a.conversation, token, by_);
  }
}

lemma removeWaiting_ensures(a: Assistant, position: int, text: string, by_: app__conversation_ConversationActor)
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysGraceWorksOnlyOnTheVisiblePage(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysGuidanceIsNotAhead(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysDoneMeansVerifiedCompletion(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysConversationRules(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysHiddenIsQuiet(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysTaskContextExists(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysOperationsBelongToWorkingTasks(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysOnlyVerifiedEndpointsClaimCompletion(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysConversationOffersAndInterruptions(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> alwaysReplacementIsComplete(removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> stepShowChatKeepsTheSize(a, "removeWaiting", removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> stepClosePreservesTask(a, "removeWaiting", removeWaiting(a, position, text, by_)))
  ensures (inv(a) ==> canRemoveWaiting(a, position, text, by_) ==> stepWindowChangesKeepConversation(a, "removeWaiting", removeWaiting(a, position, text, by_)))
{
  if inv(a) && canRemoveWaiting(a, position, text, by_) {
    app__conversation_removeWaiting_ensures(a.conversation, position, text, by_);
  }
}
