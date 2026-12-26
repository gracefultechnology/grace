lemma lawInteractionPreservesAssistant_ensures(a: app__assistant_Assistant, input: Interaction, by_: app__conversation_ConversationActor)
  ensures (lawInteractionPreservesAssistant(a, input, by_) == true)
{
  hide *;
  reveal lawInteractionPreservesAssistant, canInteract, interact, app__assistant_validAssistant, app__assistant_inv;
  if app__assistant_validAssistant(a) && canInteract(a, input, by_) {
    match input {
      case DismissGuidance(revision) => app__assistant_dismissGuidance_ensures(a, revision, by_);
      case ShowGuidance(revision) => app__assistant_showGuidance_ensures(a, revision, by_);
      case TypeIntoChat => app__assistant_chooseType_ensures(a, by_);
      case StopVoice => app__assistant_stopVoice_ensures(a, by_);
      case EditDraft(text) => app__assistant_editDraft_ensures(a, text, by_);
      case SendDraft(revision) => app__assistant_sendDraft_ensures(a, revision, by_);
      case ChooseAnswer(token, text) => app__assistant_chooseAnswer_ensures(a, token, text, by_);
      case ReadEarlier(position) => app__assistant_readEarlier_ensures(a, position, by_);
      case ReadLatest => app__assistant_readLatest_ensures(a, by_);
      case RepeatReply(audible) => app__assistant_repeatReply_ensures(a, audible, by_);
      case PauseSpeech => app__assistant_pauseSpeech_ensures(a, by_);
      case ResumeSpeech => app__assistant_resumeSpeech_ensures(a, by_);
      case BargeIn(token, spoken, owner) => app__assistant_bargeIn_ensures(a, token, spoken, owner, by_);
      case Resize(expanded) => app__assistant_resize_ensures(a, expanded, by_);
      case ShowChat => app__assistant_showChat_ensures(a, by_);
      case DismissKeyboard => app__assistant_dismissKeyboard_ensures(a, by_);
      case FocusWebsite => app__assistant_focusWebsite_ensures(a, by_);
      case Hear(token, text, owner) => app__assistant_hear_ensures(a, token, text, owner, by_);
      case Respond(token, text, isQuestion, answers, audible) => app__assistant_respond_ensures(a, token, text, isQuestion, answers, audible, by_);
      case FinishSpeech(token, played) => app__assistant_finishSpeech_ensures(a, token, played, by_);
      case ServiceFailure(token, text) => app__assistant_serviceFailure_ensures(a, token, text, by_);
      case SpeechFailure(token, failure) => app__assistant_speechFailure_ensures(a, token, failure, by_);
      case TellLostWords(token, lostIn, failure) => app__assistant_tellLostWords_ensures(a, token, lostIn, failure, by_);
      case Silence(token) => app__assistant_silence_ensures(a, token, by_);
      case UnusableSpeech(token, text, owner, audible) => app__assistant_unusableSpeech_ensures(a, token, text, owner, audible, by_);
      case HostTurn(turnOrigin) => app__assistant_hostTurn_ensures(a, turnOrigin, by_);
      case KeepHeard(token, text) => app__assistant_keepHeard_ensures(a, token, text, by_);
      case AnswerAgain(token) => app__assistant_answerAgain_ensures(a, token, by_);
      case WaitToSend(revision) => app__assistant_waitToSend_ensures(a, revision, by_);
      case RemoveWaiting(position, text) => app__assistant_removeWaiting_ensures(a, position, text, by_);
      case ForgetOutage(token) => app__assistant_forgetOutage_ensures(a, token, by_);
    }
  }
}
