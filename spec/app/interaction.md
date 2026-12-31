# Conversation and window interactions

This is a pure dispatcher over the existing [assistant](./assistant.md).
It owns no second conversation, task, keyboard or window state. The
[workspace](./workspace.md) uses it to expose the complete conversation UI
while coordinating browser observations, payment and wake timers.

## Story: Use the same conversation through every input and window control

> As a person using Grace, I can type, speak, read, repeat and move between
> window and keyboard presentations without losing the current conversation.

### Each interaction uses the existing guarded assistant operation

User controls and trusted service results have distinct variants and retain
their original actor checks; a turn the host starts is a trusted service
variant, and the same variant carries the person's Ask Grace as her own turn.
Grace's cloud agent and speech service produce replies and speech results. The
trusted tablet runtime also reports local microphone failures, and reports each
speech failure by its kind so the conversation writes that kind's sentence. No model on the
tablet recognises or speaks. Runtime text is never a user choice. A complete
human utterance keeps its audio provenance and current generation. Open,
Close, Talk, privacy removal, task replacement and a new conversation have
their own coordinated workspace routes. Pause and Resume act on Grace's
speech only; stopping the website task is the workspace's Stop.
Every interaction preserves the assistant's rules, including those for
visible work, current guidance, completion and conversation offers.

```quint
import assistant as A from "./assistant"
import conversation as C from "./conversation"

type Interaction = TypeIntoChat | StopVoice | ReadLatest | ShowChat | DismissKeyboard | FocusWebsite
  | PauseSpeech | ResumeSpeech | RepeatReply({ audible: bool })
  | EditDraft({ text: str }) | SendDraft({ revision: int }) | ChooseAnswer({ token: int, text: str })
  | ReadEarlier({ position: int }) | Resize({ expanded: bool })
  | Hear({ token: int, text: str, owner: C::AudioOwner })
  | BargeIn({ token: int, spoken: int, owner: C::AudioOwner })
  | Respond({ token: int, text: str, isQuestion: bool, answers: List[str], audible: bool }) | FinishSpeech({ token: int, played: bool })
  | ServiceFailure({ token: int, text: str }) | SpeechFailure({ token: int, failure: C::SpeechFailure }) | Silence({ token: int })
  | TellLostWords({ token: int, lostIn: int, failure: C::SpeechFailure })
  | UnusableSpeech({ token: int, text: str, owner: C::AudioOwner, audible: bool })
  | DismissGuidance({ revision: int }) | ShowGuidance({ revision: int })
  | HostTurn({ turnOrigin: C::TurnOrigin })
  | KeepHeard({ token: int, text: str }) | AnswerAgain({ token: int })
  | WaitToSend({ revision: int }) | RemoveWaiting({ position: int, text: str }) | ForgetOutage({ token: int })

pure def canInteract(a: A::Assistant, input: Interaction, by: C::ConversationActor): bool = match input {
  | DismissGuidance(data) => A::canDismissGuidance(a, data.revision, by)
  | ShowGuidance(data) => A::canShowGuidance(a, data.revision, by)
  | TypeIntoChat => A::canChooseType(a, by)
  | StopVoice => A::canStopVoice(a, by)
  | EditDraft(data) => A::canEditDraft(a, data.text, by)
  | SendDraft(data) => A::canSendDraft(a, data.revision, by)
  | ChooseAnswer(data) => A::canChooseAnswer(a, data.token, data.text, by)
  | ReadEarlier(data) => A::canReadEarlier(a, data.position, by)
  | ReadLatest => A::canReadLatest(a, by)
  | RepeatReply(data) => A::canRepeatReply(a, data.audible, by)
  | PauseSpeech => A::canPauseSpeech(a, by)
  | ResumeSpeech => A::canResumeSpeech(a, by)
  | BargeIn(data) => A::canBargeIn(a, data.token, data.spoken, data.owner, by)
  | Resize(data) => A::canResize(a, data.expanded, by)
  | ShowChat => A::canShowChat(a, by)
  | DismissKeyboard => A::canDismissKeyboard(a, by)
  | FocusWebsite => A::canFocusWebsite(a, by)
  | Hear(data) => A::canHear(a, data.token, data.text, data.owner, by)
  | Respond(data) => A::canRespond(a, data.token, data.text, data.isQuestion, data.answers, by)
  | FinishSpeech(data) => A::canFinishSpeech(a, data.token, data.played, by)
  | ServiceFailure(data) => A::canServiceFailure(a, data.token, data.text, by)
  | SpeechFailure(data) => A::canSpeechFailure(a, data.token, data.failure, by)
  | TellLostWords(data) => A::canTellLostWords(a, data.token, data.lostIn, data.failure, by)
  | Silence(data) => A::canSilence(a, data.token, by)
  | UnusableSpeech(data) => A::canUnusableSpeech(a, data.token, data.text, data.owner, by)
  | HostTurn(data) => A::canHostTurn(a, data.turnOrigin, by)
  | KeepHeard(data) => A::canKeepHeard(a, data.token, data.text, by)
  | AnswerAgain(data) => A::canAnswerAgain(a, data.token, by)
  | WaitToSend(data) => A::canWaitToSend(a, data.revision, by)
  | RemoveWaiting(data) => A::canRemoveWaiting(a, data.position, data.text, by)
  | ForgetOutage(data) => A::canForgetOutage(a, data.token, by)
}
pure def interact(a: A::Assistant, input: Interaction, by: C::ConversationActor): A::Assistant = match input {
  | DismissGuidance(data) => A::dismissGuidance(a, data.revision, by)
  | ShowGuidance(data) => A::showGuidance(a, data.revision, by)
  | TypeIntoChat => A::chooseType(a, by)
  | StopVoice => A::stopVoice(a, by)
  | EditDraft(data) => A::editDraft(a, data.text, by)
  | SendDraft(data) => A::sendDraft(a, data.revision, by)
  | ChooseAnswer(data) => A::chooseAnswer(a, data.token, data.text, by)
  | ReadEarlier(data) => A::readEarlier(a, data.position, by)
  | ReadLatest => A::readLatest(a, by)
  | RepeatReply(data) => A::repeatReply(a, data.audible, by)
  | PauseSpeech => A::pauseSpeech(a, by)
  | ResumeSpeech => A::resumeSpeech(a, by)
  | BargeIn(data) => A::bargeIn(a, data.token, data.spoken, data.owner, by)
  | Resize(data) => A::resize(a, data.expanded, by)
  | ShowChat => A::showChat(a, by)
  | DismissKeyboard => A::dismissKeyboard(a, by)
  | FocusWebsite => A::focusWebsite(a, by)
  | Hear(data) => A::hear(a, data.token, data.text, data.owner, by)
  | Respond(data) => A::respond(a, data.token, data.text, data.isQuestion, data.answers, data.audible, by)
  | FinishSpeech(data) => A::finishSpeech(a, data.token, data.played, by)
  | ServiceFailure(data) => A::serviceFailure(a, data.token, data.text, by)
  | SpeechFailure(data) => A::speechFailure(a, data.token, data.failure, by)
  | TellLostWords(data) => A::tellLostWords(a, data.token, data.lostIn, data.failure, by)
  | Silence(data) => A::silence(a, data.token, by)
  | UnusableSpeech(data) => A::unusableSpeech(a, data.token, data.text, data.owner, data.audible, by)
  | HostTurn(data) => A::hostTurn(a, data.turnOrigin, by)
  | KeepHeard(data) => A::keepHeard(a, data.token, data.text, by)
  | AnswerAgain(data) => A::answerAgain(a, data.token, by)
  | WaitToSend(data) => A::waitToSend(a, data.revision, by)
  | RemoveWaiting(data) => A::removeWaiting(a, data.position, data.text, by)
  | ForgetOutage(data) => A::forgetOutage(a, data.token, by)
}
pure def lawInteractionPreservesAssistant(a: A::Assistant, input: Interaction, by: C::ConversationActor): bool =
  A::validAssistant(a) and canInteract(a, input, by) implies A::validAssistant(interact(a, input, by))
```

### The workspace can distinguish new requests, changed geometry and local reading

Submitting human content supersedes prior conversational intent. Layout and
keyboard ownership alter the observed browser geometry. Draft editing and
reading alone do not submit a new request. A turn the host starts submits
nothing but, like a request, needs Grace's reasoning. A voice ending stops or repeats Grace's
speech, ends listening, or tells her that listening ended while Grace was
thinking, without a turn of hers. Type and stopping voice must preserve an already
submitted response while muting it; stopping voice is distinct from stopping
the entire website task. Whether a reply is spoken follows the person's voice
output setting, never the host's word: `withAudible` puts that setting into a
Respond, Repeat or UnusableSpeech before it is applied.

```quint
pure def needsCurrentGuidance(input: Interaction): bool = match input {
  | DismissGuidance(_) => true
  | ShowGuidance(_) => true
  | _ => false
}
pure def submitsContent(input: Interaction): bool = match input {
  | SendDraft(data) => true
  | ChooseAnswer(data) => true
  | Hear(data) => true
  | _ => false
}
pure def changesGeometry(input: Interaction): bool = match input {
  | TypeIntoChat => true
  | SendDraft(data) => true
  | Resize(data) => true
  | ShowChat => true
  | DismissKeyboard => true
  | FocusWebsite => true
  | _ => false
}
pure def isVoiceEnding(input: Interaction): bool = match input {
  | StopVoice => true
  | PauseSpeech => true
  | ResumeSpeech => true
  | RepeatReply(data) => true
  | BargeIn(data) => true
  | FinishSpeech(data) => true
  | ServiceFailure(data) => true
  | SpeechFailure(data) => true
  | TellLostWords(data) => true
  | Silence(data) => true
  | UnusableSpeech(data) => true
  | _ => false
}
pure def needsReasoning(input: Interaction): bool = match input {
  | SendDraft(data) => true
  | ChooseAnswer(data) => true
  | Hear(data) => true
  | Respond(data) => true
  | HostTurn(data) => true
  | AnswerAgain(data) => true
  | _ => false
}
pure def targetsWebsite(input: Interaction): bool = match input {
  | FocusWebsite => true
  | _ => false
}
pure def withAudible(input: Interaction, audible: bool): Interaction = match input {
  | Respond(data) => Respond({ token: data.token, text: data.text, isQuestion: data.isQuestion, answers: data.answers, audible: audible })
  | RepeatReply(data) => RepeatReply({ audible: audible })
  | UnusableSpeech(data) => UnusableSpeech({ token: data.token, text: data.text, owner: data.owner, audible: audible })
  | _ => input
}
pure val aValues = {
  val opened = A::open(A::initial, C::ConversationUser)
  val guided = A::publishGuidance(A::beginTask(opened, "task", "Choose the control", C::ConversationUser),
    A::exampleReport, C::ConversationRuntime)
  Set(A::initial, opened, A::talk(opened, C::ConversationUser), guided, A::dismissGuidance(guided, 1, C::ConversationUser))
}

pure val inputValues = Set(DismissGuidance({ revision: 1 }), ShowGuidance({ revision: 2 }),
  DismissGuidance({ revision: 0 }), ShowGuidance({ revision: 0 }), TypeIntoChat, StopVoice, ReadLatest, RepeatReply({ audible: true }), RepeatReply({ audible: false }),
  PauseSpeech, ResumeSpeech, ShowChat, DismissKeyboard, FocusWebsite,
  EditDraft({ text: "Hello" }), EditDraft({ text: "" }), SendDraft({ revision: 1 }), SendDraft({ revision: 0 }),
  ChooseAnswer({ token: 1, text: "Yes" }), ChooseAnswer({ token: 2, text: "Please explain" }),
  ReadEarlier({ position: 0 }), Resize({ expanded: true }), Resize({ expanded: false }),
  Hear({ token: 1, text: "Hello", owner: C::HumanAudio }), Hear({ token: 1, text: "Hello", owner: C::GraceAudio }),
  Hear({ token: 2, text: "And ring Anne", owner: C::HumanAudio }), BargeIn({ token: 2, spoken: 0, owner: C::HumanAudio }),
  Respond({ token: 1, text: "How can I help?", isQuestion: true, answers: List(), audible: true }),
  Respond({ token: 1, text: "Shall I explain?", isQuestion: true, answers: List("Yes", "Please explain"), audible: false }),
  Respond({ token: 2, text: "Here is the explanation.", isQuestion: false, answers: List(), audible: true }),
  Respond({ token: 2, text: "Pay it?", isQuestion: true, answers: List("Yes"), audible: true }),
  BargeIn({ token: 1, spoken: 2, owner: C::HumanAudio }),
  FinishSpeech({ token: 1, played: true }), FinishSpeech({ token: 2, played: false }),
  ServiceFailure({ token: 1, text: "Voice is unavailable." }), SpeechFailure({ token: 1, failure: C::ServiceBusy }),
  SpeechFailure({ token: 0, failure: C::MicrophoneProblem }), Silence({ token: 1 }),
  TellLostWords({ token: 0, lostIn: 0, failure: C::ServiceBusy }),
  UnusableSpeech({ token: 1, text: "Maybe", owner: C::HumanAudio, audible: true }), UnusableSpeech({ token: 2, text: "Call Anne", owner: C::HumanAudio, audible: false }),
  HostTurn({ turnOrigin: C::PageEvent }), HostTurn({ turnOrigin: C::HerRequest }),
  KeepHeard({ token: 0, text: "And remind me" }), AnswerAgain({ token: 0 }),
  WaitToSend({ revision: 1 }), RemoveWaiting({ position: 0, text: "Hello" }), ForgetOutage({ token: 0 }))
```

## Story: Grace knows what is on my screen, and nothing private on it

> As Margaret, I want Grace to know in one line what I am looking at
> ("Rides: ride to Dr. Patel, Friday at 9:20 am, not booked yet."), so she
> can help with it, without ever being told a password, a card number, or a
> medicine name on a screen I keep private.

### Grace's description of the screen never carries a password or card number, or a medicine name on a protected screen

With every turn the host gives Grace one line describing the screen and the
full rules only of the app on it, with the rules every app shares: Grace
never submits, an app that is not connected says Not set up, and nothing is
called done before its result is seen. The line is built from what the
screen shows, through this check: a password or card number never goes in
it, and a medicine name goes in only while the screen is not protected (as
[handoffs](./handoffs.md) names protected screens).

```quint
type ScreenDetail = PasswordDetail | CardNumberDetail | MedicineName | OrdinaryDetail
pure def mayDescribe(detail: ScreenDetail, protectedScreen: bool): bool =
  if (detail == PasswordDetail or detail == CardNumberDetail) false
  else if (detail == MedicineName) not(protectedScreen)
  else true
pure def lawNoPasswordOrCardEverReachesGrace(detail: ScreenDetail, protectedScreen: bool): bool =
  (detail == PasswordDetail or detail == CardNumberDetail) implies not(mayDescribe(detail, protectedScreen))
pure def lawAProtectedScreenNamesNoMedicine(detail: ScreenDetail): bool =
  detail == MedicineName implies not(mayDescribe(detail, true))
```
