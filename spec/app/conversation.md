# One conversation by voice or typing

The same transcript, draft and reading position serve the prototype's compact
and expanded Grace windows. This model owns the conversation, not website
input or payment approval. The assistant container controls whether its input
events are reachable. Sources: INT 08–11, VOICE 01–05, RESP 02/06 and the new
prototype's composer and Expand/Collapse controls. Hearing her and Grace's
voice are both Grace's cloud speech service (Cartesia, through her Eliza Cloud
account): nothing is recognised or synthesised on the tablet, so speech needs
the internet and the signed-in account. What she attaches to a message, a photo
or a page of a paper, is in [files](./files.md), "Story: Show Grace a photo or
a paper"; it travels beside her words and never becomes part of them.

## Story: Talk or type without losing the conversation

> As an older adult, I want to switch between talking and typing, interrupt
> Grace and read earlier messages without losing my draft or my place.

### A conversation starts ready with its microphone off

`voice` means an explicitly active, unmuted voice exchange; it permits human
barge-in while Grace speaks. `generation` identifies the current response and
speech work. The runtime authenticates `by`; an event cannot supply its own
trusted sender. `exchange` counts the turns she started and `subject` the times
she moved on; unlike `generation`, neither changes when audio or a service
ends, so what a reply offers her is bound to these. Website audio is never
human input. `answers` are the reply
chips Grace offered with her current question, and `interrupted` records how
much of each cut-off reply was spoken.

Every new message goes at the end of the transcript. A reader at the end
follows it; a reader of earlier messages keeps their place and sees that
something new is unread. A message is hers, Grace's, or a line saying what
Grace did. `streamed` counts the parts of the current reply that have arrived,
and `outage` is the tablet's message about a lost connection that blocked
something, or empty, and `waiting` holds her messages waiting to be sent;
neither is part of the transcript. `pieces` counts her last messages that are
one spoken request, and is 0 when the current request was not spoken. `origin` says who started the current turn: the person, with her words or
with an Ask Grace button, or the host for a page event, a report of what was
done elsewhere or Grace's opening line.

Grace is voice-first: the Mic switch is on by default, as in the prototype
(owner decision, November 23). Once the person has agreed to the voice notice
and the microphone is allowed, opening Grace starts listening
([workspace](./workspace.md)). Her written greeting appears before microphone
setup. One speech connection serves the spoken greeting and the answer; in a voice exchange she keeps listening after each reply. While Grace is open, quiet never
turns the microphone off (owner decision, November 30): listening stops after
a second unusable utterance, on a speech failure, when the speech session
ends, or when the person turns the switch off, taps Type or Pause, or closes
Grace; Talk turns it on again. Recognition is in the cloud, so the room's
sound reaches the service for as long as Grace is open with the switch on.
`voice` stays false until listening starts.

```quint
type ConversationActor = ConversationUser | ConversationRuntime
type Turn = Ready | Listening | Thinking | Speaking | Paused
type AudioOwner = HumanAudio | GraceAudio | WebsiteAudio
type MessageAuthor = HumanMessage | GraceMessage | ActionMessage
type TurnOrigin = HerRequest | AskedForHelp | PageEvent | ElsewhereReport | OpeningLine
type Message = { author: MessageAuthor, text: str }
pure val emptyHumanMessage: Message = { author: HumanMessage, text: "" }
type Interruption = { message: int, spoken: int }
type Conversation = {
  voice: bool, turn: Turn, generation: int, unusable: int,
  draft: str, draftRevision: int, messages: List[Message],
  question: bool, answers: List[str], interrupted: List[Interruption],
  atBottom: bool, unread: bool, readingPosition: int,
  streamed: int, pieces: int, origin: TurnOrigin, exchange: int, subject: int,
  outage: str, waiting: List[str]
}
pure val initial: Conversation = {
  voice: false, turn: Ready, generation: 0, unusable: 0,
  draft: "", draftRevision: 0, messages: List(),
  question: false, answers: List(), interrupted: List(),
  atBottom: true, unread: false, readingPosition: 0,
  streamed: 0, pieces: 0, origin: HerRequest, exchange: 0, subject: 0,
  outage: "", waiting: List()
}
pure def appended(author: MessageAuthor, text: str, c: Conversation): Conversation =
  { ...c, messages: c.messages.append({ author: author, text: text }), unread: not(c.atBottom),
    readingPosition: if (c.atBottom) c.messages.length() + 1 else c.readingPosition }
```

### Talk or an enabled human wake phrase explicitly starts a voice exchange

Receiving a typed response, tapping an answer and moving a window never
activate the microphone; opening Grace does only through the workspace's
opening rule, which the host invokes once per opening with the same checks as
Talk. The workspace also invokes this entry
after an authenticated enabled “Hey Grace” detection, including from sleep;
that separate wake lifecycle never grants website or payment authority. The
[wake host](./wake.md) processes the wake phrase locally. Both entry points reset the
consecutive unusable-speech limit and invalidate old response callbacks.

```quint
pure def canTalk(c: Conversation, by: ConversationActor): bool = by == ConversationUser
pure def talk(c: Conversation, by: ConversationActor): Conversation =
  { ...c, voice: true, turn: Listening, generation: c.generation + 1, unusable: 0, outage: "" }

pure def alwaysListeningHasAnActiveExchange(c: Conversation): bool =
  c.turn == Listening implies c.voice
```

### Type and Stop listening end capture and prevent automatic reopening

Type preserves the complete unsent draft. If a submitted message is already
being answered, Type and the Mic switch both keep that pending response and it
arrives with the mic off; neither is cancellation of the submitted message.
Turning the microphone off in the middle of a sentence keeps what she said.
`quiet` is also the container's
operation when closing, pausing or leaving the visible conversation; it is
accepted from a user control or the trusted lifecycle runtime.

```quint
pure def quiet(c: Conversation, by: ConversationActor): Conversation =
  { ...c, voice: false, turn: Ready, generation: c.generation + 1 }

pure def canChooseType(c: Conversation, by: ConversationActor): bool = by == ConversationUser
pure def chooseType(c: Conversation, by: ConversationActor): Conversation =
  if (c.turn == Thinking) { ...c, voice: false } else quiet(c, by)
pure def stepTypeKeepsPendingResponse(before: Conversation, via: str, after: Conversation): bool =
  (via == "chooseType" and before.turn == Thinking) implies
    after.turn == Thinking and after.generation == before.generation and not(after.voice)

pure def canEditDraft(c: Conversation, text: str, by: ConversationActor): bool =
  by == ConversationUser and not(c.voice)
pure def editDraft(c: Conversation, text: str, by: ConversationActor): Conversation =
  { ...c, draft: text, draftRevision: c.draftRevision + 1 }
```

### Send consumes one exact draft once and never submits a website form

Send and IME Send carry the same draft revision. The first consumes it;
repeating that event is refused. Empty input stays a draft, and the view asks
for a message first. Chat messages are not browser effects or payment
approvals. Every submitted message, typed, spoken or tapped, answers and
retires the current question and its chips, and supersedes the older
generation.

```quint
pure def submitted(text: str, c: Conversation): Conversation =
  { ...appended(HumanMessage, text, c), turn: Thinking, generation: c.generation + 1,
    unusable: 0, question: false, answers: List(), streamed: 0, pieces: 0, origin: HerRequest, exchange: c.exchange + 1, outage: "" }
pure def canSendDraft(c: Conversation, revision: int, by: ConversationActor): bool =
  by == ConversationUser and not(c.voice) and c.draft != "" and revision == c.draftRevision
pure def sendDraft(c: Conversation, revision: int, by: ConversationActor): Conversation =
  { ...submitted(c.draft, c), draft: "", draftRevision: c.draftRevision + 1 }
```

### Only a complete human utterance can become a spoken request

Partial recognition and Grace or website audio cannot answer a question.
Receiving the complete utterance interrupts speech and supersedes the older
generation. The downstream domain must interpret every correction before
authorizing any effect; an initial streamed yes has no event here. An utterance
is taken while Grace listens or speaks, and while she thinks about a request
the person spoke and has not begun to answer.

```quint
pure def canHear(c: Conversation, token: int, text: str, owner: AudioOwner, by: ConversationActor): bool =
  by == ConversationRuntime and c.voice and token == c.generation and
  (c.turn == Listening or c.turn == Speaking or joinsRequest(c)) and owner == HumanAudio and text != ""
pure def hear(c: Conversation, token: int, text: str, owner: AudioOwner, by: ConversationActor): Conversation =
  if (joinsRequest(c)) { ...submitted(text, c), pieces: c.pieces + 1, exchange: c.exchange }
  else { ...submitted(text, c), pieces: 1 }
```

### Words she adds before Grace replies join the same request

People pause inside a number, an address or a spelled word, and the cloud
service takes a pause for the end of a statement. What she says next, before
Grace begins to answer, belongs to the same request: it is added to the
transcript as another message of hers, the unfinished answer is dropped, and
Grace answers all of it once, with every piece in the order she said it. What
Grace may do, the private-text check and the check for a call for help all read
the whole request, never only its last piece. When the pieces together hold a
secret, every one of them is removed.

Grace never answers half of what she is saying. As soon as words that add to
the request are heard, the answer under way is dropped, and no reply or step
begins until that statement ends; then Grace answers the whole request.

The request closes as soon as Grace's reply, a step of her work or an action
begins, or `joinLimitMs` after its first piece, so a television or a statement
that never ends cannot keep her from an answer. Words that arrive after that wait
until Grace speaks or listens, and are then a new request: they never cancel,
repeat or approve what Grace has begun, and they never answer a question they were
said before.

Only a request she spoke is added to. When she taps an answer or anything else
starts a turn, words she began before it are dropped with it: the tap is her
answer, so they are neither sent nor kept, and they do not interrupt Grace.

A statement that plainly stops short, such as "My number is", waits
`unfinishedWaitMs` for the rest before it is sent. An answer to Grace's question
never waits.

```quint
pure def thinksAboutWhatSheSaid(c: Conversation): bool = c.voice and c.turn == Thinking and c.pieces > 0
pure def joinsRequest(c: Conversation): bool =
  thinksAboutWhatSheSaid(c) and c.messages.length() > 0 and
  c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage).author == HumanMessage
pure val joinLimitMs = 30000
pure def joinsNow(c: Conversation, replyBegan: bool, sinceFirstMs: int): bool =
  joinsRequest(c) and not(replyBegan) and sinceFirstMs < joinLimitMs
pure def overtaken(c: Conversation, saidIn: int): bool = c.exchange != saidIn and c.pieces == 0
pure def lawATapEndsWhatSheWasSaying(c: Conversation, token: int, text: str, by: ConversationActor): bool =
  canChooseAnswer(c, token, text, by) implies overtaken(chooseAnswer(c, token, text, by), c.exchange)
pure def mayBeginReply(c: Conversation, token: int, adding: bool, sinceFirstMs: int): bool =
  c.turn == Thinking and token == c.generation and not(adding and joinsNow(c, false, sinceFirstMs))
pure def lawGraceNeverAnswersHalfOfWhatSheIsSaying(c: Conversation, token: int, sinceFirstMs: int): bool =
  joinsNow(c, false, sinceFirstMs) implies not(mayBeginReply(c, token, true, sinceFirstMs))
pure def lawAddingWordsCannotHoldTheAnswerForEver(c: Conversation, adding: bool, sinceFirstMs: int): bool =
  (c.turn == Thinking and sinceFirstMs >= joinLimitMs) implies mayBeginReply(c, c.generation, adding, sinceFirstMs)
pure val sinceFirstMsValues = Set(0, 29999, 30000)
pure def requestPieces(c: Conversation): List[str] =
  c.messages.foldl(List(), (kept, m) =>
    if (m.author != HumanMessage) kept
    else (if (kept.length() == 0 or kept.length() < c.pieces) kept else kept.tail()).append(m.text))
pure val unfinishedWaitMs = 1500
pure def stepAJoinedRequestIsStillOneRequest(before: Conversation, via: str, after: Conversation): bool =
  (via == "hear" and before.turn == Thinking) implies
    after.turn == Thinking and after.exchange == before.exchange and after.pieces == before.pieces + 1 and
    after.generation == before.generation + 1 and after.messages.length() == before.messages.length() + 1
pure def sometimesTwoPiecesAreOneRequest(c: Conversation): bool = c.pieces >= 2 and c.turn == Thinking
```

### Grace never hears herself

Her own voice is never the person's. The microphone opens with the tablet's
echo cancellation and noise suppression (Android's voice-communication
capture), so what Grace says through the speaker is removed before it reaches
recognition and the person can still interrupt her by voice. As a backstop,
an utterance that starts while Grace speaks, or within `echoTailMs` after she
finishes, and mostly repeats the words she is saying or just said, is her own
echo: it is discarded and never shown, heard, answered or counted as unusable,
and it does not interrupt her. She is interrupted once the words heard are not
her own. Many answers use the words of the question, and people answer at once,
so after Grace has finished a clear answer is hers, not an echo: "The morning"
right after "Would you like the morning or the afternoon?" is her answer. Only
the last words of the question can still sound in the room, so they are Grace's
until `lastWordsEchoMs` after she finishes, and hers after that. With the switch
off, nothing but the on-device wake phrase detector listens, and it ignores the
microphone while anything plays.

```quint
pure val echoTailMs = 1500
pure val lastWordsEchoMs = 600
type HeardAfterGrace = { sharesHerWords: bool, repeatsLastWords: bool, clearAnswer: bool, speaking: bool, sinceSpokenMs: int }
pure val heardValues: Set[HeardAfterGrace] = tuples(Bool, Bool, Bool, Bool, Set(0, 599, 600, 1500, 1501)).map(((shares, last, clear, talking, since)) =>
  { sharesHerWords: shares, repeatsLastWords: last, clearAnswer: clear, speaking: talking, sinceSpokenMs: since })
pure def isEcho(heard: HeardAfterGrace): bool =
  heard.sharesHerWords and
  (heard.speaking or (heard.sinceSpokenMs <= echoTailMs and
    (not(heard.clearAnswer) or (heard.repeatsLastWords and heard.sinceSpokenMs < lastWordsEchoMs))))
pure def lawAPromptAnswerIsHers(heard: HeardAfterGrace): bool =
  (not(heard.speaking) and heard.clearAnswer and
    (not(heard.repeatsLastWords) or heard.sinceSpokenMs >= lastWordsEchoMs)) implies not(isEcho(heard))
pure def lawHerOwnWordsNeverInterruptGrace(heard: HeardAfterGrace): bool =
  (heard.speaking and heard.sharesHerWords) implies isEcho(heard)
```

### A spoken answer is a clear yes or no or the words of an offered answer

While a question with answer chips waits, a spoken reply answers it only when
it says the words of exactly one chip, or is a clear yes or a clear no and
exactly one chip begins that way. "Right", "that's right", "correct" and
"that's it" are a clear yes when she says nothing else but a thank you or a please;
"that's not right" is not. A no with more in it, such as "No, five not nine" or "No, ring Bob", is a
correction: it is a new request that carries every word of it, never only a no.
A reply that only repeats words of the
question or of a chip, such as "open chase.com" to "Shall I open chase.com?",
or mixes yes and no, is unclear: Grace asks once more and keeps
the chips (as for unusable speech), and never acts on it (PRD: a low-confidence
yes asks again). A reply with other words in it, such as "How much was my Chase
bill last month?", is a new request. So is a report that she needs help now,
such as "I need help", even when every word of it is in Grace's question.
Words that interrupt Grace while she is still saying her
question, or that began before the question was there, are never an answer and
never unclear, whatever they are: she may not have heard the question or its
chips yet, so they are a new request, and Grace is told she was interrupted. That is
only for words she says: a tap on a chip or a typed answer is to a question she can
read, so it always counts. Anything else is a new request in her own words.
Her heard words are what the transcript shows as her message, before Grace does
anything.

```quint
type SpokenReply = SaysOneAnswer | ClearYesOrNo | UnclearAnswer | NewRequest
pure def interruptedLatest(c: Conversation): bool =
  c.interrupted.foldl(false, (found, i) => found or i.message == c.messages.length() - 1)
pure def unclearSpokenAnswer(c: Conversation, reply: SpokenReply): bool =
  c.question and c.answers.length() > 0 and reply == UnclearAnswer and not(interruptedLatest(c))
```

### A tapped answer is one of the offered answers and preserves whether the microphone was active

An answer belongs to the current visible question and current generation, and
sends exactly the words of one chip Grace offered with it (prototype 1302–1303).
The transcript remains authoritative after its transient answer chips vanish.
A chip can be tapped while Grace listens for the answer.

```quint
pure def canChooseAnswer(c: Conversation, token: int, text: str, by: ConversationActor): bool =
  by == ConversationUser and c.question and token == c.generation and text != "" and c.answers.includes(text)
pure def chooseAnswer(c: Conversation, token: int, text: str, by: ConversationActor): Conversation =
  submitted(text, c)
```

### Responses have a written equivalent and only current callbacks change the turn

One `question` slot represents the current meaningful decision, never a queue
of unanswered questions. The language service must make `isQuestion` truthful
and ask only that decision. Every reply is written in the transcript. It is
also spoken when the person's voice output is on (`audible`), whether they
spoke or typed (prototype 1325); with voice output off it is only written.
Speaking never turns the microphone on. In a voice exchange Grace keeps
listening once her spoken reply ends, under the same generation, so the person
can simply go on talking or answer her question; the microphone was already on
so that she could be interrupted. A written-only reply in a voice exchange
keeps listening at once. A reply whose speech was muted or interrupted closes
the microphone and keeps its written answer choices. A reply to a typed
message, Repeat and a paused reply never keep listening; there she answers by
Talk, an answer chip or typing. Grace's single request to say an unusable utterance
again is such a question.

```quint
pure def canRespond(c: Conversation, token: int, text: str, isQuestion: bool, answers: List[str], by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.turn == Thinking and text != "" and
  offersAnswers(answers, isQuestion)
pure def respond(c: Conversation, token: int, text: str, isQuestion: bool, answers: List[str], audible: bool, by: ConversationActor): Conversation =
  { ...appended(GraceMessage, text, c), question: isQuestion, answers: answers,
    turn: if (audible) Speaking else if (c.voice) Listening else Ready, outage: "" }
pure def stepSpeakingNeverOpensTheMicrophone(before: Conversation, via: str, after: Conversation): bool =
  (via == "respond" or via == "repeatReply" or via == "resumeSpeech") implies (after.voice implies before.voice)

pure def canFinishSpeech(c: Conversation, token: int, played: bool, by: ConversationActor): bool =
  by == ConversationRuntime and c.turn == Speaking and token == c.generation
pure def keepsListening(c: Conversation, played: bool): bool = played and c.voice
pure def finishSpeech(c: Conversation, token: int, played: bool, by: ConversationActor): Conversation =
  { ...c, turn: if (keepsListening(c, played)) Listening else Ready, voice: keepsListening(c, played) }
pure def lawAVoiceExchangeKeepsListening(c: Conversation, token: int, text: str, isQuestion: bool, answers: List[str], audible: bool, played: bool, by: ConversationActor): bool =
  val replied = respond(c, token, text, isQuestion, answers, audible, by)
  val finished = finishSpeech(c, token, played, by)
  (canRespond(c, token, text, isQuestion, answers, by) implies
    replied.voice == c.voice and replied.turn == (if (audible) Speaking else if (c.voice) Listening else Ready)) and
  (canFinishSpeech(c, token, played, by) implies
    finished.voice == (played and c.voice) and
    finished.turn == (if (played and c.voice) Listening else Ready) and
    finished.generation == c.generation and finished.question == c.question and finished.answers == c.answers)
```

### She moves on only when Grace answers her own turn about something else

An emergency reply's help must stay within reach until she moves on. She has
moved on only when Grace has answered a later turn of hers about another
subject, or when she closes Grace or starts a new conversation. Another reply,
a turn the host started, Stop, silence, a speech or response failure and asking
Grace to call, text or tell someone are not moving on. The host reports it for the generation it answered, after the reply
is written: a failure, Stop or a newer turn retires that generation, so a turn
Grace never answered moves nothing.

```quint
pure def canMoveOn(c: Conversation, token: int, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.turn != Thinking and
  (c.origin == HerRequest or c.origin == AskedForHelp) and
  c.messages.length() > 0 and c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage).author == GraceMessage
pure def moveOn(c: Conversation, token: int, by: ConversationActor): Conversation = { ...c, subject: c.subject + 1 }
pure def stepOnlyMovingOnLeavesTheSubject(before: Conversation, via: str, after: Conversation): bool =
  after.subject != before.subject implies via == "moveOn" or via == "newConversation"
pure def stepOnlyHerTurnStartsAnExchange(before: Conversation, via: str, after: Conversation): bool =
  after.exchange != before.exchange implies
    via == "sendDraft" or via == "hear" or via == "chooseAnswer" or via == "newConversation" or
    (via == "hostTurn" and after.origin == AskedForHelp)
pure def stepSubjectsNeverReturn(before: Conversation, via: str, after: Conversation): bool =
  after.subject >= before.subject and after.exchange >= before.exchange
pure def sometimesMovedOn(c: Conversation): bool = c.subject > 0 and c.messages.length() > 0
```

### Answer chips come only with a closed question, two or three at a time

The prototype offers 2 to 3 chips, never 1, and only when the reply ends with
a closed question (prototype 1531). A chip for a money decision names the whole
action, such as "Yes, pay $84.20 today", never a bare "Yes"; the language
service owns that wording. An open question offers no chips.

```quint
pure def offersAnswers(answers: List[str], isQuestion: bool): bool =
  answers.length() == 0 or (isQuestion and answers.length() >= 2 and answers.length() <= 3 and answers.every(a => a != ""))
pure def alwaysAnswersBelongToTheQuestion(c: Conversation): bool =
  c.answers.length() == 0 or (c.question and offersAnswers(c.answers, true))
```

### Repeat reads the latest Grace response without turning on a muted microphone

An explicit Repeat speaks while voice output is on, even with capture off. It
ends any voice exchange, so it never listens at its end, even when the reply it
repeats is a question. It is offered
while Grace is ready or already speaking, never while she is listening or a
submitted message still awaits its reply, so it cannot fence that reply out.
The written response remains in the same transcript rather than becoming a new
answer. The host repeats only a reply that a lost connection cut off.

```quint
pure def latestGraceText(c: Conversation): str =
  c.messages.foldl("", (latest, message) => if (message.author == GraceMessage) message.text else latest)
pure def canRepeatReply(c: Conversation, audible: bool, by: ConversationActor): bool =
  audible and latestGraceText(c) != "" and
  (if (by == ConversationUser) c.turn == Ready or c.turn == Speaking
   else c.turn == Ready and not(c.voice) and c.draft == "" and c.outage != "" and c.waiting.length() == 0)
pure def repeatReply(c: Conversation, audible: bool, by: ConversationActor): Conversation =
  { ...c, voice: false, turn: Speaking, generation: c.generation + 1,
    outage: if (by == ConversationRuntime) "" else c.outage }
pure def stepRepeatNeverOpensListening(before: Conversation, via: str, after: Conversation): bool =
  via == "repeatReply" implies not(after.voice) and after.turn == Speaking
```

### Pause stops Grace mid-sentence and Resume carries on from the same place

The header Pause stops Grace's speech and shows that she is paused; Resume
carries on from the same word (prototype 1213–1215, 1741–1744; PRD VOICE 02,
which keeps touch Pause available while muted). Both keep the generation, so
the paused reply stays current and no callback is fenced out. Pausing speech
does not stop or pause the website task; the workspace's Stop does that.
Pause also ends the voice exchange and closes the microphone. Resume finishes
the reply with the microphone off, so a resumed question is answered by Talk,
a chip or typing.

```quint
pure def canPauseSpeech(c: Conversation, by: ConversationActor): bool =
  by == ConversationUser and c.turn == Speaking
pure def pauseSpeech(c: Conversation, by: ConversationActor): Conversation = { ...c, turn: Paused, voice: false }
pure def canResumeSpeech(c: Conversation, by: ConversationActor): bool =
  by == ConversationUser and c.turn == Paused
pure def resumeSpeech(c: Conversation, by: ConversationActor): Conversation = { ...c, turn: Speaking }
pure def stepPauseKeepsTheReply(before: Conversation, via: str, after: Conversation): bool =
  (via == "pauseSpeech" or via == "resumeSpeech") implies
    after.generation == before.generation and after.messages == before.messages and
    (if (via == "pauseSpeech") not(after.voice) else after.voice == before.voice)
pure def alwaysPausedMicrophoneIsOff(c: Conversation): bool = c.turn == Paused implies not(c.voice)
pure def sometimesSpeechPaused(c: Conversation): bool = c.turn == Paused
```

### Barge-in records how much of Grace's reply was spoken

When the person starts talking over Grace in a voice exchange, and the words
heard are not Grace's own echo, the runtime stops her speech and reports how many words of her latest reply were spoken
(prototype 1341–1344; PRD VOICE 02 preserves delivered text). Words she had begun
before a reply appeared are reported the same way, as having heard none of it,
also when that reply was only written. Grace keeps
listening for the complete utterance under the same generation. The written
reply stays whole; the transcript marks where she was cut off, and the
reasoning context learns which part the person did not hear.

```quint
pure def canBargeIn(c: Conversation, token: int, spoken: int, owner: AudioOwner, by: ConversationActor): bool =
  by == ConversationRuntime and c.voice and token == c.generation and
  (c.turn == Speaking or (c.turn == Listening and spoken == 0)) and owner == HumanAudio and spoken >= 0 and c.messages.length() > 0 and
  c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage).author == GraceMessage
pure def bargeIn(c: Conversation, token: int, spoken: int, owner: AudioOwner, by: ConversationActor): Conversation =
  { ...c, turn: Listening, interrupted: c.interrupted.append({ message: c.messages.length() - 1, spoken: spoken }) }
pure def alwaysInterruptionsMarkMessages(c: Conversation): bool =
  c.interrupted.every(i => i.message >= 0 and i.message < c.messages.length() and i.spoken >= 0)
pure def sometimesBargedIn(c: Conversation): bool = c.interrupted.length() > 0
```

### A current speech or response failure leaves a usable typed fallback

A late failure cannot overwrite a newer turn. The runtime provides a plain
failure explanation and offers the existing Talk and Type controls. It can
end a current listening exchange when capture or the speech service fails.
The person can choose when to try again.

```quint
pure def explained(text: str, c: Conversation): Conversation =
  if (toldByTablet(text)) { ...c, outage: text } else appended(GraceMessage, text, c)
pure def canServiceFailure(c: Conversation, token: int, text: str, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and text != "" and
  (c.turn == Thinking or c.turn == Speaking or c.turn == Listening)
pure def serviceFailure(c: Conversation, token: int, text: str, by: ConversationActor): Conversation =
  { ...explained(text, c), voice: false, turn: Ready, generation: c.generation + 1 }
```

### Silence ends listening without creating an answer

The current question and transcript remain available for a deliberate Talk,
Type or tapped response. A timeout is not consent and does not complete work.
Grace does not ask again: the microphone closes quietly, and the question and
its answer chips stay on screen.

```quint
pure def canSilence(c: Conversation, token: int, by: ConversationActor): bool =
  by == ConversationRuntime and c.turn == Listening and token == c.generation
pure def silence(c: Conversation, token: int, by: ConversationActor): Conversation = quiet(c, by)

pure def stepSilenceNeverAnswers(before: Conversation, via: str, after: Conversation): bool =
  via == "silence" implies after.messages == before.messages and after.question == before.question
```

### An unanswered wake phrase gets a notice with capture stopped

The wake timer is fenced by the current listening generation. Its explanation
is a Grace notice, never a human request or approval. The transcript receives
the same notice whether speech output is enabled or muted. The wake host may
play that notice without opening another listening exchange.

```quint
pure def canWakeSilence(c: Conversation, token: int, by: ConversationActor): bool =
  canSilence(c, token, by)
pure def wakeSilence(c: Conversation, token: int, by: ConversationActor): Conversation =
  { ...appended(GraceMessage, "I didn't hear anything. Say Hey Grace whenever you need me.", c),
    voice: false, turn: Ready, generation: c.generation + 1 }
```

### Unusable speech gets one repeat request and then stops listening

Silence, understandable ambiguity and recognition failure are distinct. A
sound with no words in it, such as a cough or a door, is silence: it writes
nothing, asks nothing, counts as nothing and leaves the microphone as it was,
so her next sentence is answered. The first unusable utterance asks once; the
second turns capture off and offers the existing Talk and Type controls. No guessed request is emitted. The repeat
request is a question, so Grace listens for its answer as for any question.
With her voice output off it is only written, and Grace goes on listening at once.
An unclear answer to a question with answer chips is unusable too; Grace then
asks for the answer again and keeps the same chips, so one tap or one clear
word still answers it, and after a second unclear answer the chips stay on
screen with the microphone off. Those retry prompts do not replace the original
question. Words that were heard, such as an unclear answer, stay in the
transcript as her message before Grace asks again, so she sees what Grace heard.

```quint
pure def canUnusableSpeech(c: Conversation, token: int, text: str, owner: AudioOwner, by: ConversationActor): bool =
  by == ConversationRuntime and c.voice and c.turn == Listening and
  token == c.generation and owner == HumanAudio and text != "" and c.unusable < 2
pure def keepsAnswers(c: Conversation): bool = c.question and c.answers.length() > 0
pure def unusablePrompt(text: str): bool =
  text == "I didn't catch your answer. Could you say it again, or tap it?" or
  text == "Tap your answer, or tap Talk to try again." or
  text == "I didn't catch that. Could you say it again?" or
  text == "Use Type, or tap Talk to try again."
pure def currentQuestionText(c: Conversation): str =
  if (keepsAnswers(c))
    c.messages.foldl("", (latest, message) =>
      if (message.author == GraceMessage and not(toldByTablet(message.text)) and not(unusablePrompt(message.text))) message.text else latest)
  else ""
pure def unusableSpeech(c: Conversation, token: int, text: str, owner: AudioOwner, audible: bool, by: ConversationActor): Conversation =
  { ...appended(GraceMessage,
      if (c.unusable == 0)
        (if (keepsAnswers(c)) "I didn't catch your answer. Could you say it again, or tap it?" else "I didn't catch that. Could you say it again?")
      else
        (if (keepsAnswers(c)) "Tap your answer, or tap Talk to try again." else "Use Type, or tap Talk to try again."),
      appended(HumanMessage, text, c)),
    unusable: c.unusable + 1, generation: c.generation + 1,
    voice: c.unusable == 0, turn: if (c.unusable > 0) Ready else if (audible) Speaking else Listening,
    question: c.unusable == 0 or keepsAnswers(c), answers: if (keepsAnswers(c)) c.answers else List() }

pure def alwaysRecognitionRetriesAreBounded(c: Conversation): bool =
  c.unusable >= 0 and c.unusable <= 2 and (c.unusable == 2 implies not(c.voice))
```

### New messages do not pull the reader away from earlier messages

The position is a logical transcript position; the React shell maps it to the
actual scroll anchor. New response moves to the end only when explicitly
selected. Compact/expanded changes must reuse this same state.

```quint
pure def canReadEarlier(c: Conversation, position: int, by: ConversationActor): bool =
  by == ConversationUser and position >= 0 and position <= c.messages.length()
pure def readEarlier(c: Conversation, position: int, by: ConversationActor): Conversation =
  { ...c, atBottom: false, readingPosition: position }

pure def canReadLatest(c: Conversation, by: ConversationActor): bool = by == ConversationUser
pure def readLatest(c: Conversation, by: ConversationActor): Conversation =
  { ...c, atBottom: true, unread: false, readingPosition: c.messages.length() }

pure def alwaysReadingPositionExists(c: Conversation): bool =
  c.readingPosition >= 0 and c.readingPosition <= c.messages.length() and
  (c.atBottom implies c.readingPosition == c.messages.length() and not(c.unread))
pure def alwaysGenerationsAreNonnegative(c: Conversation): bool =
  c.generation >= 0 and c.draftRevision >= 0 and c.exchange >= 0 and c.subject >= 0 and c.pieces >= 0
pure def alwaysMessagesHaveContent(c: Conversation): bool =
  c.messages.every(m => m.text != "") and c.waiting.every(text => text != "")
pure def stepTranscriptIsRetained(before: Conversation, via: str, after: Conversation): bool =
  via == "newConversation" or via == "purgePrivate" or (after.messages.length() >= before.messages.length() and
    before.messages.every(m => after.messages.includes(m)))
pure def stepDraftSurvivesModeChanges(before: Conversation, via: str, after: Conversation): bool =
  (via != "editDraft" and via != "sendDraft" and via != "waitToSend" and via != "keepHeard" and via != "newConversation" and via != "purgePrivate") implies
    after.draft == before.draft and after.draftRevision == before.draftRevision
pure def stepReadingIsNotPulledAway(before: Conversation, via: str, after: Conversation): bool =
  (not(before.atBottom) and via != "readEarlier" and via != "readLatest" and via != "newConversation") implies
    after.readingPosition == before.readingPosition
```

### Detected private content is removed before the conversation continues

DATA 01 requires removing an accidentally captured secret even when detected
after a message was displayed. The trusted privacy boundary identifies a
current transcript position and whether the draft is affected, without
putting the secret in an event. Removal replaces that message and any exact
copies of its text with a fixed
notice, clears an affected draft and cancels pending response, speech and
capture. Detection is external; this transition proves the removal and stale
callback fence. A stale detection must rescan the current transcript rather
than removing the same position in a different conversation. For multiple
affected entries, the adapter applies this operation successively with each
new generation before releasing the conversation for further use. A secret
found in words she is submitting never enters the transcript: the turn is
submitted as the notice and answered in the same step
([workspace](./workspace.md)), so removing it never leaves her without an
answer. Words shown while she talks pass the same check. Sanitized
state replaces any retained prompt/context copy; raw capture buffers and logs
are outside this model and must be scrubbed by the same privacy boundary.

The detection removes a card number with a passing check digit, a security
code, a sign-in code, a PIN, a Social Security number, a Medicare number, a
bank account number, a driver's license or passport number, her mother's maiden
name and a password. It knows them as she says them: “my password for Chase is
Buddy1943”, “my password is sunshine”, “my social is” and nine digits, “the
three digits on the back are” and three digits, with the digits together,
apart, or said as words, and a password spelled one character at a time. A
password or maiden name of several words, such as “Buddy 1943”, “blue horse 42”
or “Van Dyke”, is removed up to the end of that part of the sentence or its first
everyday word. It is not a promise to catch every way of saying one, so nothing in Grace says it is.
A sentence that only talks about one stays as she said it: “my password is not
working”, “my password is getting rejected”, “my password is suddenly not
working”, “my wedding pin is gold”, “I forgot my password”, “my driver's license is expired”, a phone
number, a date, a total, and a word spelled for another reason.

What the tablet tells Grace with each turn, on either path, passes through
the same detection before it leaves the tablet: the screen, the open
website's host, the inbox, the open email and the calendar. The tablet uses
available sender, subject, preview and body text to recognize sign-in mail.
Grace receives only a fixed status when such mail is open. The message
provides no sender, subject, preview, body, attachment details or target
to Grace and cannot satisfy a guided email read. The person can still read
the mail in Email and enter requested information directly on the website.
While a password or sign-in code box on the website has focus, Grace
receives nothing of the page and no ambient inbox, mail account, target or
mail activity information. Other detected private text is
masked before sending. A private box on a website is always told as blank,
and what is in it is removed from the rest of the page: her password, card or
code wherever it stands as a whole, a three-digit code where the page speaks
of a code or a mistake, and a month or another short choice only in that box's
own label and the words beside it. A total such as $115.10 stays readable
when she chooses month 1 or year 15. When on-device PII redaction is enabled
([localPii](./localPii.md)), personal details such as names, emails, phone
numbers and addresses are additionally replaced with stable placeholders by the
tablet's local PII model before outbound cloud requests and restored on
replies; disabling that setting unloads the local PII model while keeping this
deterministic secret detection and removal active. Each thing told keeps to its own line.

```quint
pure val privateNotice = "[Private information removed]"
pure def canPurgePrivate(c: Conversation, token: int, messageIndex: int, purgeDraft: bool, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and
  (messageIndex == -1 or (messageIndex >= 0 and messageIndex < c.messages.length())) and
  (messageIndex >= 0 or purgeDraft)
pure def purgePrivate(c: Conversation, token: int, messageIndex: int, purgeDraft: bool, by: ConversationActor): Conversation =
  val selected = c.messages.nthOr(messageIndex, emptyHumanMessage)
  { ...c, voice: false, turn: Ready, generation: c.generation + 1, question: false, answers: List(),
    messages: c.messages.listMap(m => if (selected.text != "" and m.text == selected.text)
      { author: m.author, text: privateNotice } else m),
    draft: if (purgeDraft) "" else c.draft,
    draftRevision: if (purgeDraft) c.draftRevision + 1 else c.draftRevision }
pure def stepPrivateRemovalCancelsOutput(before: Conversation, via: str, after: Conversation): bool =
  via == "purgePrivate" implies not(after.voice) and after.turn == Ready and
    not(after.question) and after.generation > before.generation and after.messages.length() == before.messages.length()
pure def lawPrivateRemovalClearsSelectedText(c: Conversation, token: int, messageIndex: int, purgeDraft: bool, by: ConversationActor): bool =
  val selected = c.messages.nthOr(messageIndex, emptyHumanMessage)
  val after = purgePrivate(c, token, messageIndex, purgeDraft, by)
  canPurgePrivate(c, token, messageIndex, purgeDraft, by) implies
    (purgeDraft implies after.draft == "") and
    ((selected.text != "" and selected.text != privateNotice) implies after.messages.every(m => m.text != selected.text))
pure def sometimesPrivateContentRemoved(c: Conversation): bool = c.messages.some(m => m.text == privateNotice)
```

### A deliberate new conversation clears the old view but never reuses callback tokens

The containing assistant exposes this only when no unfinished task remains.
Personal memory and provider evidence do not belong to this transcript reset.
On the tablet the agent keeps its own copy of the current conversation. New
conversation and private-content removal each retire that copy, and the next turn
starts an empty one that is told nothing said before.

```quint
pure def canNewConversation(c: Conversation, by: ConversationActor): bool = by == ConversationUser
pure def newConversation(c: Conversation, by: ConversationActor): Conversation =
  { ...initial, generation: c.generation + 1, draftRevision: c.draftRevision + 1,
    exchange: c.exchange + 1, subject: c.subject + 1 }
```

### Talking, typing, interruption and the fallback are reachable

```quint
pure def sometimesListening(c: Conversation): bool = c.turn == Listening
pure def sometimesListeningForAnAnswer(c: Conversation): bool =
  c.voice and c.turn == Listening and c.question and c.unusable == 0
pure def sometimesSpeaking(c: Conversation): bool = c.turn == Speaking
pure def sometimesTypedQuestion(c: Conversation): bool = not(c.voice) and c.question
pure def sometimesUnusableFallback(c: Conversation): bool = c.unusable == 2
pure def sometimesUnreadReply(c: Conversation): bool = c.unread
pure def sometimesDraftSurvivesTalk(c: Conversation): bool = c.voice and c.draft != ""
pure def sometimesAnswersOffered(c: Conversation): bool = c.answers.length() >= 2
pure def sometimesTypedReplySpoken(c: Conversation): bool = not(c.voice) and c.turn == Speaking
```

## Story: Talk with Grace through her cloud voice

> As an older adult, I want Grace to hear me and answer aloud, to know that my
> voice goes to her cloud service, to be told plainly why she cannot talk when
> she cannot, and to see what she did for me even when I was elsewhere.

Grace's hosted chat, transcription and speech synthesis read the shared Eliza
account cache once before contacting the provider. The Worker returns the
response while account validation, rate updates and usage recording proceed in
the background. A recently changed account may make another call before the
cache refreshes. A retry may reach the
provider twice and an interrupted recording of usage can leave a call unbilled.
A personal complimentary grant pays for its verified owner's chat and speech.

### She is told once, before her first Talk, where her voice goes

The sentence is shown before her first Talk and again in Settings. Her words
leave the tablet as she says them, so a spoken password, code or card number
has already been sent even if it is later removed from the transcript: Grace
asks for those to be typed into the website, never spoken. Reply text passes
the same private-text check before it is sent to be spoken, and recognised
words pass it before they become a message. Speech is English, in Grace's one
cloud voice.

```quint
pure val voiceDisclosure = "When you talk to Grace, your voice goes to Grace's cloud service to be understood."
```

### Cloud speech tokens and inference keys leave only to their cloud endpoints

A speech WebSocket lease token and a direct inference API key stay branded as
secrets inside the tablet shell and leave only to authenticate the speech
socket handshake or the inference bearer header.

```quint
type SecretSpeechToken = str
type SecretInferenceKey = str
pure def declassifyToSpeechAuth(token: SecretSpeechToken): str = token
pure def declassifyToInferenceHeader(key: SecretInferenceKey): str = key
```

### Talk and the wake phrase open cloud capture only for the current exchange

Talk or an admitted wake phrase opens one cloud speech session for its
exchange. The session closes when the exchange ends. The tablet starts
recording the moment Talk or the wake phrase opens the exchange, so she can
speak before the session is ready and her first words are not lost. Until the
service says it is listening that audio stays in the tablet's memory, at most
its last eight seconds; it is then sent once, in the order she said it, and it
is erased if the session fails or the exchange ends first. A session that ends
before the service is listening is a busy service, not a normal end, so she is
told to try again. When the connection cannot keep up, her words wait on the
tablet in the same order up to the same limit; past it the service is busy, the
microphone goes off and she is told, or told once Grace has answered if Grace is
thinking. The service takes one minute of sound in a session's first minute.
Sound beyond that, such as words held while it connected, waits on the tablet
and is sent once that minute has passed. Words still waiting on the tablet when Grace's reply begins are
erased, so nothing she said before it can count as its answer. An
exchange has at most one session. If its session is lost while Grace thinks about
a request the person spoke, a new one opens at once and hears what the microphone
recorded meanwhile, so the rest of a number still joins. That happens once until
she adds to the request or Grace answers: if the new one is lost too, the
microphone goes off, so Mic on never shows while the rest of her request is not
being recorded. If Grace is thinking about
anything else, a new one opens when she next listens or speaks. A session
that has ended is closed and revoked in the background, so a quick second Talk
does not wait for it. Her audio is sent only while that exchange is open: while
Grace listens, while Grace thinks about a request the person spoke so that she
can finish it, while Grace speaks with the microphone on so that she can be
interrupted, and while Grace waits for the answer to a question she asked aloud
in it. While Grace thinks about anything else, nothing is sent. No reply, finished speech, failure or turn the host starts turns the
microphone on. To shorten the wait when she opens Grace or taps Talk, the
tablet may prepare one session for the signed-in person who agreed to the voice
notice. Preparation requires Grace in the foreground, a touch in the last two
minutes, an available microphone, and both the speech exchange and Passwords
closed. If the account changes before preparation, the incoming person needs
their own consent. A prepared session opens no audio connection. Only its owner
can use it, for one exchange, while it has enough time left to connect.

```quint
pure val speechMinuteMs: int = 60000
pure def fitsFirstMinute(soundMs: int, sinceOpenedMs: int): bool =
  soundMs <= speechMinuteMs or sinceOpenedMs >= speechMinuteMs
pure def sendsHerVoice(c: Conversation): bool = c.voice and (c.turn == Listening or c.turn == Speaking or thinksAboutWhatSheSaid(c))
pure def lawOnlyASpokenRequestIsHeardWhileGraceThinks(c: Conversation): bool =
  (sendsHerVoice(c) and c.turn == Thinking) implies (c.voice and c.pieces > 0)
pure def stepOnlyTalkOpensTheMicrophone(before: Conversation, via: str, after: Conversation): bool =
  (not(before.voice) and after.voice) implies via == "talk"
pure def needsSession(c: Conversation, live: bool): bool =
  not(live) and (c.turn == Speaking or sendsHerVoice(c))
pure def lawASessionOpensOnlyToHearHerOrSpeak(c: Conversation, live: bool): bool =
  needsSession(c, live) implies
    (not(live) and (c.voice or c.turn == Speaking) and (c.turn != Thinking or thinksAboutWhatSheSaid(c)))
pure def lawHearingHerOrSpeakingWithoutASessionNeedsOne(c: Conversation, live: bool): bool =
  (not(live) and (c.turn == Speaking or sendsHerVoice(c))) implies needsSession(c, live)
```

### A tap on Talk is answered at once, and Mic on shows only once she is being recorded

The Mic switch says it is starting as soon as she taps Talk or says the wake
phrase, before the microphone or the cloud has answered. It says Mic on only
once the tablet is recording her, so words she says after that are kept. A tap
while it is starting does nothing more. A tap on Talk records nothing before
she has been told where her voice goes, and a check of that which does not
answer counts as not told. The wake phrase does not make that check: it records
as soon as it opens the exchange. A microphone that does not open within four
seconds, or within a minute when the tablet must first ask her for permission,
is a microphone problem: she is told, and her next tap tries again.

```quint
type MicSwitch = MicOff | MicStarting | MicOn
pure def micSwitch(opening: bool, voice: bool): MicSwitch =
  if (opening) MicStarting else if (voice) MicOn else MicOff
pure def lawMicOnShowsOnlyOnceSheIsRecorded(opening: bool, voice: bool): bool =
  (micSwitch(opening, voice) == MicOn implies (voice and not(opening))) and
  (opening implies micSwitch(opening, voice) == MicStarting)
pure def microphoneLimitMs(allowed: bool): int = if (allowed) 4000 else 60000
```

### Listening waits for her first word for as long as Grace is open

Quiet does not end listening that Talk, opening Grace or the end of Grace's
spoken reply began: the microphone stays on until she turns it off, taps Type
or Pause, Grace closes or leaves the screen, or the speech session ends. Only
listening that a wake phrase began waits eight seconds for her first word
([wake](./wake.md)). A service that is not ready within twenty seconds is a
ServiceBusy failure, written as its sentence, not a silence. The cloud service
decides when a statement has ended.

```quint
pure val firstWordLimitMs = 8000
```

### Her words show as she says them and are never a request

The words heard so far are shown in the dock while she talks, for the current
exchange only. They live in the host beside the microphone level, never in the
draft or the transcript while she talks, and only the complete utterance
becomes a request. Words that add to a request Grace is still thinking about show
the same way. When the microphone goes off while she talks, they are kept in the
draft.

```quint
pure def showsHeardWords(c: Conversation, token: int, owner: AudioOwner): bool =
  c.voice and (c.turn == Listening or joinsRequest(c)) and token == c.generation and owner == HumanAudio
```

### Words she was saying when the microphone goes off are kept in her draft

She turns the microphone off, starts to type, a website takes the microphone, the
voice service fails or ends, or the connection drops: the words
shown so far and not yet part of a request join the draft, after any words
already there. She can change them and send them; nothing sends them for her. An
answer Grace is already working on goes on, unless the connection dropped. Nothing
is kept when she closes Grace in the middle of a sentence, from the Passwords
card, beside a private field, of words that hold a secret, or from a
conversation she has cleared.

```quint
pure def canKeepHeard(c: Conversation, token: int, text: str, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and (c.turn == Ready or c.turn == Thinking) and
  not(c.voice) and text != ""
pure def keepHeard(c: Conversation, token: int, text: str, by: ConversationActor): Conversation =
  { ...c, draft: text, draftRevision: c.draftRevision + 1 }
pure def stepKeptWordsAreNeverSent(before: Conversation, via: str, after: Conversation): bool =
  via == "keepHeard" implies
    after.messages == before.messages and after.turn == before.turn and after.generation == before.generation and not(after.voice)
```

### Each speech failure has its own written explanation

No internet, signed out, talking that nothing pays for now, the service busy, a
microphone problem, a website using the microphone and sound that cannot play
each have their own sentence. Talking is refused either because today's
talking time is used up, when typing still works, or because the plan does
not pay, when typing does not work either. The voice service does not say
which, so the sentence names no reason and no day, and says that she can try
typing. When the service refuses a reply for the
account or its plan, Grace says only that she could not answer, never the
service's own words. After any of these refusals the tablet reads the account
again, and if the plan is the reason, its own message below the chat
[names it](./setup.md).
Only no internet speaks of the connection; a busy
service never blames hers. Once the service is listening, a session that
expires or is cancelled is a normal end, not a failure, and tells her nothing,
also while Grace is thinking.
A website using the microphone, such as a video visit, ends Grace's listening,
so the two never share it and words meant for the call never reach Grace.

```quint
type SpeechFailure = NoInternet | WifiWithoutInternet | WordsKept | WordsKeptOnWifi | SignedOut | NoAllowance | ServiceBusy | MicrophoneProblem | WebsiteMicrophone | CannotPlay
pure def speechFailureText(failure: SpeechFailure): str = match failure {
  | NoInternet => "Grace needs the internet to talk. Connect to Wi-Fi and she'll be right back."
  | WifiWithoutInternet => "Your Wi-Fi is connected, but the internet isn't coming through. Grace will be right back when it does."
  | WordsKept => "Grace lost the internet. Your words are kept below. Connect to Wi-Fi and she'll be right back."
  | WordsKeptOnWifi => "Grace lost the internet. Your words are kept below. She'll be right back when the internet is."
  | SignedOut => "I can't talk until you sign in to your Grace account again."
  | NoAllowance => "I can't talk out loud right now. You can try typing."
  | ServiceBusy => "My voice service is busy right now. Tap Talk to try again, or type."
  | MicrophoneProblem => "I can't use the microphone. Allow it in Settings, or type."
  | WebsiteMicrophone => "A website is using the microphone, so I've stopped listening. You can still type."
  | CannotPlay => "I can't play sound right now, so my replies stay written here."
}
pure val replyRefused = "I couldn't answer just now."
pure def refusedForAccount(c: Conversation): bool =
  val newest = c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage)
  newest.author == GraceMessage and
    (newest.text == replyRefused or newest.text == speechFailureText(SignedOut) or newest.text == speechFailureText(NoAllowance))
pure def lawARefusedVoiceReadsTheAccountAgain(c: Conversation): bool =
  refusedForAccount(speechFailure(c, c.generation, SignedOut, ConversationRuntime)) and
  refusedForAccount(speechFailure(c, c.generation, NoAllowance, ConversationRuntime))
pure def lawSpeechFailuresAreExplainedDistinctly(failure: SpeechFailure, other: SpeechFailure): bool =
  speechFailureText(failure) != "" and (failure != other implies speechFailureText(failure) != speechFailureText(other))
```

### Offline, the no-internet message offers the tablet's one step

The no-internet message is the tablet's own, written because Grace cannot
answer: it speaks of her by name, in a grey bubble below everything else in
the chat. It tells Wi‑Fi without internet apart from no Wi‑Fi, and says when
her words were kept. It carries the tablet's one step, Connect or, on Wi‑Fi
without internet, Get help, which closes Grace and opens its Settings page.
There is at most one, it shows only while the tablet has no internet, and it
is gone once the internet is back. It is not in the transcript, so Grace never
reads it as her own and Repeat skips it.

```quint
pure def toldByTablet(text: str): bool =
  text == speechFailureText(NoInternet) or text == speechFailureText(WifiWithoutInternet) or
  text == speechFailureText(WordsKept) or text == speechFailureText(WordsKeptOnWifi)
pure def offlineFailure(onWifi: bool, kept: bool): SpeechFailure =
  if (kept) (if (onWifi) WordsKeptOnWifi else WordsKept) else (if (onWifi) WifiWithoutInternet else NoInternet)
pure def lawOfflineFailuresAreToldByTheTablet(onWifi: bool, kept: bool): bool =
  toldByTablet(speechFailureText(offlineFailure(onWifi, kept)))
pure def showsOutage(online: bool, c: Conversation): bool = not(online) and c.outage != ""
pure def alwaysTheOutageIsTheTabletsOwn(c: Conversation): bool = c.outage == "" or toldByTablet(c.outage)
pure def stepTheOutageIsNotInTheTranscript(before: Conversation, via: str, after: Conversation): bool =
  (via == "speechFailure" and after.outage != before.outage) implies after.messages == before.messages
pure def sometimesOutageTold(c: Conversation): bool = c.outage != ""
```

### Without the internet, only something blocked shows the no-internet message, and typed messages wait

The chat says nothing when the connection drops while she and Grace are
quiet, or when Grace is opened without it: the notice on the screen says so.
The message shows when the connection stops something: she sends, taps the
microphone, or a drop cuts off Grace's answer or what she was saying. Send
without a connection puts her words in the chat as a message marked "Waiting
to send", which she can remove. While Grace is ready, a call for help, a problem
at home or a message that holds a secret never waits: the tablet answers it at
once, as it does online. Words she was saying when it dropped join the
draft, after any words already there, and are never sent without her.

```quint
pure def canWaitToSend(c: Conversation, revision: int, by: ConversationActor): bool = canSendDraft(c, revision, by)
pure def waitToSend(c: Conversation, revision: int, by: ConversationActor): Conversation =
  { ...c, waiting: c.waiting.append(c.draft), draft: "", draftRevision: c.draftRevision + 1 }
type WaitingLeft = { index: int, kept: List[str] }
pure def waitingLeft(position: int, texts: List[str]): WaitingLeft =
  texts.foldl({ index: 0, kept: List() }, (taken, text) => {
    index: taken.index + 1,
    kept: if (taken.index == position) taken.kept else taken.kept.append(text)
  })
pure def canRemoveWaiting(c: Conversation, position: int, text: str, by: ConversationActor): bool =
  by == ConversationUser and position >= 0 and position < c.waiting.length() and c.waiting.nthOr(position, "") == text
pure def removeWaiting(c: Conversation, position: int, text: str, by: ConversationActor): Conversation =
  val left = waitingLeft(position, c.waiting).kept
  { ...c, waiting: left, outage: if (left.length() == 0 and not(awaitsAnswer(c))) "" else c.outage }
pure def stepWaitingMessagesStayUntilSentOrRemoved(before: Conversation, via: str, after: Conversation): bool =
  (via != "removeWaiting" and via != "answerAgain" and via != "newConversation") implies
    (after.waiting == before.waiting or (via == "waitToSend" and after.waiting == before.waiting.append(before.draft)))
pure def sometimesMessageWaits(c: Conversation): bool = c.waiting.length() > 0
pure def lawNoInternetKeepsTheDraft(c: Conversation): bool =
  val told = speechFailure(c, c.generation, NoInternet, ConversationRuntime)
  told.draft == c.draft and told.draftRevision == c.draftRevision
pure val positionValues = Set(0, 1)
```

### Back online, waiting messages and a missed question get one answer, or Grace says her cut-off reply again

Once the internet is back, if Grace is open, or when she is next opened, her
waiting messages go together, in order, into the transcript, after a question
still unanswered when the connection dropped, and Grace gives one answer to
all of them. That answer takes the place of her greeting. With nothing to
answer, a reply she was saying stays whole, and she says it again from its
start, unless Margaret has a draft or has said or chosen something since. Then
the tablet's message is forgotten. The microphone is turned back on if the
drop turned it off, also when it went off as a busy service while Grace was
thinking, just before the tablet knew of the drop. An answer picked up this way only answers: the host gives
the turn no request of hers, so it acts on nothing.

```quint
pure def awaitsAnswer(c: Conversation): bool =
  c.outage != "" and c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage).author == HumanMessage and
  c.messages.length() > 0
pure def canAnswerAgain(c: Conversation, token: int, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.turn == Ready and not(c.voice) and
  (c.waiting.length() > 0 or awaitsAnswer(c))
pure def answerAgain(c: Conversation, token: int, by: ConversationActor): Conversation =
  val count = c.messages.length() + c.waiting.length()
  { ...c, messages: c.messages.concat(c.waiting.listMap(text => { author: HumanMessage, text: text })),
    waiting: List(), outage: "", readingPosition: if (c.atBottom) count else c.readingPosition,
    unread: not(c.atBottom),
    turn: Thinking, generation: c.generation + 1, unusable: 0, question: false, answers: List(), streamed: 0, pieces: 0, origin: HerRequest }
pure def stepAnsweringAgainSendsWhatWaited(before: Conversation, via: str, after: Conversation): bool =
  via == "answerAgain" implies
    after.messages.length() == before.messages.length() + before.waiting.length() and
    after.waiting.length() == 0 and after.outage == "" and not(after.voice)
pure def canForgetOutage(c: Conversation, token: int, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.outage != "" and c.waiting.length() == 0 and not(awaitsAnswer(c))
pure def forgetOutage(c: Conversation, token: int, by: ConversationActor): Conversation = { ...c, outage: "" }
```

### Offline, every failure is told as no internet

Grace's voice and replies are in the cloud, so while the tablet is not
connected any failure, whether of listening, of the wake phrase or of a
reply to what she typed or asked help with, is told with the no-internet
sentence, never as a busy service or a misheard word. Online, each failure
keeps its own sentence.

```quint
pure def failureWhile(online: bool, onWifi: bool, failure: SpeechFailure): SpeechFailure =
  if (online) failure else offlineFailure(onWifi, false)
pure def lawOfflineFailuresSpeakOfTheConnection(online: bool, onWifi: bool, failure: SpeechFailure): bool =
  (not(online) implies failureWhile(online, onWifi, failure) == offlineFailure(onWifi, false)) and
  (online implies failureWhile(online, onWifi, failure) == failure)
```

### A speech failure while she talks, Grace speaks, speech is paused or Grace is idle tells her and leaves Type usable

The failure ends capture and any spoken reply, and writes its explanation in
the transcript. The written reply, the draft and the current question stay, and
words she was saying join the draft. It is no act of hers, so a Continue she
tapped before it still counts.
Nothing reopens the microphone by itself. A failure while Grace is thinking is
a response failure, not a speech failure. If the voice service fails then with
words of hers on screen, nothing is written about it: the Mic switch shows off, her
words are in the draft and Grace's answer still comes. With none, a new session
opens. If that fails too, or the connection falls more than eight seconds behind
her, what she was saying is lost: the Mic switch shows off, Grace's answer still
comes, and when it is over the transcript gives the failure's own sentence, which
is a busy service unless she is signed out or has used her allowance. The
sentence waits until Grace has done what her answer says, and it changes nothing
else: a plan Grace offers can still be started, and her question and its choices
stay. If the new session was listening and came to a normal end, the Mic switch
shows off and nothing is written. She is not
told if it ended because she left the screen, or if she has talked, asked
something else or closed Grace since. When the internet turns out to be lost
before she is told, the busy service was the internet: the no-internet message
takes the place of that sentence, and the microphone comes back on with the
connection. That she is signed out or has used her allowance still waits until
the connection is back and Grace has answered. A website using the microphone is
reported only while Grace's microphone is on; with it off there is nothing to
stop.

```quint
pure def canSpeechFailure(c: Conversation, token: int, failure: SpeechFailure, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.turn != Thinking and
  (failure == WebsiteMicrophone implies c.voice)
pure def speechFailure(c: Conversation, token: int, failure: SpeechFailure, by: ConversationActor): Conversation =
  { ...explained(speechFailureText(failure), c), voice: false, turn: Ready, generation: c.generation + 1 }
pure def stepSpeechFailureStopsVoice(before: Conversation, via: str, after: Conversation): bool =
  via == "speechFailure" implies
    not(after.voice) and after.turn == Ready and after.generation > before.generation and after.question == before.question
pure def onlySpeechFailedSince(c: Conversation, now: Conversation): bool =
  now.generation == c.generation + 1 and now.exchange == c.exchange and now.origin == c.origin and
  now.turn == Ready and not(now.voice) and now.messages.length() > c.messages.length()
pure def lawAToldSpeechFailureIsNoActOfHers(c: Conversation, token: int, failure: SpeechFailure, by: ConversationActor): bool =
  (canSpeechFailure(c, token, failure, by) and not(toldByTablet(speechFailureText(failure)))) implies
    onlySpeechFailedSince(c, speechFailure(c, token, failure, by))
pure def lawStopTalkAndHerWordsAreNoSpeechFailure(c: Conversation, text: str, by: ConversationActor): bool =
  not(onlySpeechFailedSince(c, quiet(c, by))) and not(onlySpeechFailedSince(c, talk(c, by))) and
    not(onlySpeechFailedSince(c, submitted(text, c)))
pure def turnsMicOff(c: Conversation, replacedBefore: bool, fellBehind: bool, wordsShown: bool): bool =
  c.voice and c.turn == Thinking and (wordsShown or (thinksAboutWhatSheSaid(c) and (replacedBefore or fellBehind)))
pure def replacesSession(c: Conversation, replacedBefore: bool, fellBehind: bool, wordsShown: bool): bool =
  thinksAboutWhatSheSaid(c) and not(turnsMicOff(c, replacedBefore, fellBehind, wordsShown))
pure def losesHerWords(c: Conversation, replacedBefore: bool, fellBehind: bool, wordsShown: bool, endedNormally: bool): bool =
  turnsMicOff(c, replacedBefore, fellBehind, wordsShown) and (fellBehind or not(wordsShown or endedNormally))
pure def lawALostSessionIsReplacedOnceOrTheMicGoesOff(c: Conversation, replacedBefore: bool, fellBehind: bool, wordsShown: bool): bool =
  thinksAboutWhatSheSaid(c) implies
    (replacesSession(c, replacedBefore, fellBehind, wordsShown) == not(replacedBefore or fellBehind or wordsShown) and
    turnsMicOff(c, replacedBefore, fellBehind, wordsShown) == (replacedBefore or fellBehind or wordsShown))
pure def lawWordsAConnectionCannotCarryAreNeverLostSilently(c: Conversation, replacedBefore: bool, wordsShown: bool, endedNormally: bool): bool =
  thinksAboutWhatSheSaid(c) implies losesHerWords(c, replacedBefore, true, wordsShown, endedNormally)
pure def lawANormalEndTellsHerNothing(c: Conversation, replacedBefore: bool, wordsShown: bool): bool =
  not(losesHerWords(c, replacedBefore, false, wordsShown, true))
pure def tellsOfLostWords(online: bool, c: Conversation, lostIn: int): bool =
  online and c.turn == Ready and not(c.voice) and c.exchange == lostIn and c.outage == ""
pure def canTellLostWords(c: Conversation, token: int, lostIn: int, failure: SpeechFailure, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and tellsOfLostWords(true, c, lostIn) and
  failure != WebsiteMicrophone and not(toldByTablet(speechFailureText(failure)))
pure def tellLostWords(c: Conversation, token: int, lostIn: int, failure: SpeechFailure, by: ConversationActor): Conversation =
  appended(GraceMessage, speechFailureText(failure), c)
pure def stepTellingOfLostWordsChangesNothingElse(before: Conversation, via: str, after: Conversation): bool =
  via == "tellLostWords" implies
    after == { ...before, messages: after.messages, unread: after.unread, readingPosition: after.readingPosition }
pure def lawLostWordsCanBeToldOnceGraceHasAnswered(online: bool, c: Conversation, lostIn: int, failure: SpeechFailure): bool =
  (tellsOfLostWords(online, c, lostIn) and failure != WebsiteMicrophone and not(toldByTablet(speechFailureText(failure)))) implies
    (online and canTellLostWords(c, c.generation, lostIn, failure, ConversationRuntime) and not(awaitsAnswer(c)))
pure def dropExplainsLostWords(c: Conversation, lostIn: int, failure: SpeechFailure): bool =
  c.exchange == lostIn and failure == ServiceBusy
pure def lawADropNeverHidesThatSheIsSignedOutOrOutOfAllowance(c: Conversation, lostIn: int, failure: SpeechFailure): bool =
  (failure == SignedOut or failure == NoAllowance) implies not(dropExplainsLostWords(c, lostIn, failure))
pure def sometimesListeningEndedByFailure(c: Conversation): bool =
  not(c.voice) and c.turn == Ready and c.messages.some(m => m.text == speechFailureText(WebsiteMicrophone))
```

### A streamed reply arrives in order and ends the turn once

The parts of Grace's reply arrive one after another while she is thinking, so
the host can show them and start speaking the first sentence early. A part out
of order, or from a turn that Talk, Stop, a new message or a failure has since
superseded, is refused; choosing Type keeps the turn and its parts. The
transcript receives the whole reply once, with Respond, which ends the turn;
no part arrives after it.

```quint
pure def canReplyPart(c: Conversation, token: int, part: int, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and c.turn == Thinking and part == c.streamed
pure def replyPart(c: Conversation, token: int, part: int, by: ConversationActor): Conversation =
  { ...c, streamed: c.streamed + 1 }
pure def stepReplyPartsWaitForTheWholeReply(before: Conversation, via: str, after: Conversation): bool =
  via == "replyPart" implies
    after.messages == before.messages and after.turn == Thinking and after.generation == before.generation
pure def sometimesReplyStreamed(c: Conversation): bool = c.streamed >= 2 and c.turn != Thinking
```

### A turn may start without her words, marked with where it came from

A page event, a report of what was done on another surface and Grace's
opening line start a turn that is not hers. The tablet writes its greeting immediately on each ordinary chat
opening. Offline it is written only into an empty transcript and never spoken,
so she finds her earlier messages. It says hello for the time of day on an empty
transcript and welcomes her back on every reopening with earlier messages.
The greeting keeps her prior question and answer choices. Her tap on an Ask Grace button, such as
Email's or Settings' "Ask Grace to help" or Home Calendar's "Ask Grace to
add to your calendar.", starts a turn that is hers, marked
`AskedForHelp`: only she can start it, and the host tells Grace what she
asked help with. These other turns add no message in her name, retire an open question
without answering it and start only while Grace is idle with the microphone off. A page
event may also start while Grace is listening, so that once a website Grace opened has
loaded she says what is open and the one next step; it ends that listening. Whether the current turn was hers is what the request
record reads: Ask Grace is a tap of hers, and nothing the host starts is.

```quint
pure def canHostTurn(c: Conversation, origin: TurnOrigin, by: ConversationActor): bool =
  (if (origin == AskedForHelp) by == ConversationUser else by == ConversationRuntime) and
  origin != HerRequest and origin != OpeningLine and
  ((c.turn == Ready and not(c.voice)) or (origin == PageEvent and c.turn == Listening))
pure def hostTurn(c: Conversation, origin: TurnOrigin, by: ConversationActor): Conversation =
  { ...c, turn: Thinking, voice: false, generation: c.generation + 1, streamed: 0, pieces: 0, origin: origin,
    question: false, answers: List(), exchange: if (origin == AskedForHelp) c.exchange + 1 else c.exchange, outage: "" }
pure def stepHostTurnsNeverSpeakForHer(before: Conversation, via: str, after: Conversation): bool =
  via == "hostTurn" implies after.messages == before.messages and after.origin != HerRequest and
    (after.voice implies after.origin == OpeningLine and before.voice)
pure def openingLine(returning: bool, hour: int): str =
  if (returning) "Welcome back. What else can I help with?"
  else if (hour < 12) "Good morning. What can I help with?"
  else if (hour < 17) "Good afternoon. What can I help with?"
  else "Good evening. What can I help with?"
pure def canGreet(c: Conversation, token: int, hour: int, audible: bool, by: ConversationActor): bool =
  by == ConversationRuntime and token == c.generation and hour >= 0 and hour < 24 and c.turn == Ready and not(c.voice)
pure def greet(c: Conversation, token: int, hour: int, audible: bool, by: ConversationActor): Conversation =
  { ...appended(GraceMessage, openingLine(c.messages.length() > 0, hour), c), turn: if (audible) Speaking else Ready,
    generation: c.generation + 1, streamed: 0, pieces: 0, origin: OpeningLine }
pure def sometimesOpeningLine(c: Conversation): bool =
  c.origin == OpeningLine and c.messages.length() == 1 and c.turn != Thinking
pure def sometimesAskedForHelp(c: Conversation): bool = c.origin == AskedForHelp and c.turn == Thinking
```

### A website step she tapped starts one turn when it ends, unless she has moved on

When a step she tapped under Grace's reply ends, the tablet starts one page
event turn that tells Grace how it ended, so Grace says what happened and the
one next step without being asked. Grace is told it was done only when the page
showed it. The turn starts only while Grace's chat is open and she is quiet.
If the person has spoken, typed or tapped something else since her tap, or a
page the step opened has already started its own turn, the step starts none, so
one tap gives one answer. Talk, Type, Stop, a changed draft, leaving the
website and ending the task are all her moving on, even while the step is still
running, and so is her listening coming to an end. A task that Grace pauses
herself, because a step did not work or to look at the page afresh, is not.
When the step turns out to be the person's own, the ring on
that control is the answer and no turn starts. Whatever is not told this way
and was not done is told with her next turn. This turn is not hers: it asks for
no action and gives no consent, and the next step waits for her tap.

```quint
type StepTap = { generation: int, draftRevision: int }
pure def movedOnSince(c: Conversation, stepTap: StepTap): bool =
  c.generation != stepTap.generation or c.draftRevision != stepTap.draftRevision
pure def lawStopTalkTypeAndADraftMoveHerOn(c: Conversation, by: ConversationActor): bool =
  val stepTap = { generation: c.generation, draftRevision: c.draftRevision }
  not(movedOnSince(c, stepTap)) and movedOnSince(quiet(c, by), stepTap) and movedOnSince(talk(c, by), stepTap) and
    movedOnSince(editDraft(c, "", by), stepTap) and (c.turn != Thinking implies movedOnSince(chooseType(c, by), stepTap))
type StepMoment = { ringed: bool, chatOpen: bool, graceQuiet: bool, movedOn: bool }
pure def tappedStepStartsTurn(stepMoment: StepMoment): bool =
  not(stepMoment.ringed) and stepMoment.chatOpen and stepMoment.graceQuiet and not(stepMoment.movedOn)
pure def lawHerNextTurnComesBeforeAStep(stepMoment: StepMoment): bool =
  stepMoment.movedOn implies not(tappedStepStartsTurn(stepMoment))
pure def lawAClosedChatStartsNoStepTurn(stepMoment: StepMoment): bool =
  not(stepMoment.chatOpen) implies not(tappedStepStartsTurn(stepMoment))
pure def lawAStepTurnWaitsForQuiet(stepMoment: StepMoment): bool =
  not(stepMoment.graceQuiet) implies not(tappedStepStartsTurn(stepMoment))
pure val endedStep: StepMoment = { ringed: false, chatOpen: true, graceQuiet: true, movedOn: false }
pure val stepMomentValues = Set(endedStep, { ...endedStep, ringed: true }, { ...endedStep, chatOpen: false },
  { ...endedStep, graceQuiet: false }, { ...endedStep, movedOn: true })
```

### What Grace did is written in the transcript, wherever it was done

When Grace adds an appointment, changes a setting or acts while another
surface is in front, a line saying what she did goes into the transcript
before her words, while she is thinking or idle. It survives a reload and is
cleared by New conversation like any message.

```quint
pure def canRecordAction(c: Conversation, text: str, by: ConversationActor): bool =
  by == ConversationRuntime and text != "" and (c.turn == Thinking or c.turn == Ready)
pure def recordAction(c: Conversation, text: str, by: ConversationActor): Conversation =
  appended(ActionMessage, text, c)
pure def sometimesActionRecorded(c: Conversation): bool = c.messages.some(m => m.author == ActionMessage)
```

### Each turn sends a bounded window of the transcript

The workspace transcript is the conversation she sees and the only record Grace
starts from. On the web each turn sends its last 24 messages: never more than
24, all of them while the transcript is shorter, and always the newest. On the
tablet the agent keeps the current conversation, so each turn sends only the new
words. An answer that fails, times out or cannot be read does not end that
conversation: her next words go to the same one. If the agent has lost it, the
conversation that takes its place is told the same window of screened messages
once, as something already dealt with, and Grace answers her words in it. It counts
as told only once the agent has taken the message that tells it; if the agent
refuses that message, the next one tells it again. When not all of it fits, the
oldest of those messages are left out, never the screen or the health rules. If the
agent is still busy with the answer that failed, Grace ends it and asks once more.
Grace sends the request without an output token limit, so the selected
provider determines the available completion length.

```quint
pure val historyMessages = 24
pure def sentHistory(c: Conversation): List[Message] =
  c.messages.foldl(List(), (kept, m) => (if (kept.length() < historyMessages) kept else kept.tail()).append(m))
pure def lawHistoryWindowIsBounded(c: Conversation): bool =
  val sent = sentHistory(c)
  val count = c.messages.length()
  sent.length() == (if (count < historyMessages) count else historyMessages) and
  sent.nthOr(sent.length() - 1, emptyHumanMessage) == c.messages.nthOr(count - 1, emptyHumanMessage)
```

### A typed reply can be written and not spoken

With voice output off, a reply to a typed message is only written, and Grace
returns to Ready.

```quint
pure def sometimesReplyOnlyWritten(c: Conversation): bool =
  not(c.voice) and c.turn == Ready and c.messages.some(m => m.author == HumanMessage) and
  c.messages.nthOr(c.messages.length() - 1, emptyHumanMessage).author == GraceMessage
```

### A conversation is valid when it meets every rule above

The [assistant](./assistant.md) requires `validConversation` of its conversation, the conjunction of every `always` rule of this spec, rather than repeating them. Whoever adds an `always` rule here adds it to this conjunction too.

```quint
pure def validConversation(c: Conversation): bool =
  alwaysListeningHasAnActiveExchange(c) and alwaysAnswersBelongToTheQuestion(c) and alwaysPausedMicrophoneIsOff(c) and
  alwaysInterruptionsMarkMessages(c) and alwaysRecognitionRetriesAreBounded(c) and alwaysReadingPositionExists(c) and
  alwaysGenerationsAreNonnegative(c) and alwaysMessagesHaveContent(c) and alwaysTheOutageIsTheTabletsOwn(c)
```

### Embedded agent native bridge calls drive only runtime-admitted conversation responses

```quint
import nativeBridge.* from "../kinds/nativeBridge"
pure val embeddedAgentStatusCall: NativeCall = { plugin: "EmbeddedAgent", method: "getStatus", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val embeddedAgentRequestCall: NativeCall = { plugin: "EmbeddedAgent", method: "request", does: "respond", as: senderName(ConversationRuntime), platforms: Set(Android), permissions: Set(Network), machine: reflected }
pure val embeddedAgentStreamCall: NativeCall = { plugin: "EmbeddedAgent", method: "requestStream", does: "respond", as: senderName(ConversationRuntime), platforms: Set(Android), permissions: Set(Network), machine: reflected }
pure val embeddedAgentAbortCall: NativeCall = { plugin: "EmbeddedAgent", method: "abort", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
```
