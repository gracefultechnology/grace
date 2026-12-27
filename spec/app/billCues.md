# Cues on bill payment pages and other websites

While Margaret pays a bill on the provider's website, Grace marks the one thing on the page she should look at or tap next, as the prototype does (`prototype/grace.js` `nextStep` and `drawGuide`). This library decides which mark that is from what the page shows now; the shell finds the targets on the page, draws the mark there and never taps for her. It holds no state: the person's answer to the fill offer is the [preparation's](./prep.md), and the verified outcome is the [commitment's](./commitment.md).

## Story: See on the page what to look at or tap next

> As Margaret paying my card bill, I want Grace to ring the box, button or figure she is talking about, with a few words when it is my turn to tap, so I always know where to look, and I want the green done mark only once my payment has really gone through.

### A cue rings one target on the page now, as a ring, a labelled ring, a green check or Grace's working ring

The targets are the ones a card payment passes through: the user name and password boxes, Sign in, the balance, Pay card, the amount, the payment date, the account it is paid from, Continue, the summary to check, Submit payment and the confirmation number. A point is the ring alone, for something to look at. An instruction adds a label of a few words beside the ring, for something to tap or type into. A confirm is the green check of something done. Grace's working ring marks the box she is typing into, with no label. A cue is drawn only on a target the page shows now. Only a box, a button or a choice is tapped, so only those get the tap labels the prototype gives them; the balance, the summary and the confirmation number are figures to look at. Only a target that carries an amount, a date or a confirmation number may carry a detail line under its label.

One reply marks one thing, and it is drawn the same way however the reply reached her: from the tablet's own Grace or from the cloud. The mark belongs to that reply. If Margaret speaks, types or taps an answer, closes Grace or opens another page before it is drawn, it is not drawn, so an old mark never appears beside a newer answer. When she cancels or ends the task, the mark goes at once, even while Grace is still reading a slow page, and what Grace was about to mark is not drawn. Grace is told before her next answer what she named and could not mark.

```quint
import prep as P from "./prep"
import commitment as CM from "./commitment"

type BillTarget =
  UsernameBox | PasswordBox | SignInButton | Balance | PayCard | AmountChoice
  | PayDate | PayFrom | ContinueButton | Summary | SubmitPayment | ConfirmationNumber
type CueKind = Point | Instruction | Confirm | Working
type Cue = NoCue | ShowCue({ target: BillTarget, kind: CueKind, title: str, detail: str })
type Filling = NotFilling | FillingIn({ target: BillTarget })
type PageView = {
  shown: List[BillTarget], mentions: List[BillTarget],
  usernameTyped: bool, passwordTyped: bool, amountChosen: bool, dateTyped: bool,
  filling: Filling, fillBy: P::FillBy, outcomeVerified: bool, expanded: bool, helping: bool
}
type GraceGuide = NoGuide | GuideAt({ named: BillTarget, asked: CueKind, words: str, figure: str })

pure def tapTarget(t: BillTarget): bool =
  t == UsernameBox or t == PasswordBox or t == SignInButton or t == PayCard or t == AmountChoice or
  t == PayDate or t == PayFrom or t == ContinueButton or t == SubmitPayment
pure def typedInto(t: BillTarget): bool = t == UsernameBox or t == PasswordBox or t == PayDate
pure def carriesFigure(t: BillTarget): bool =
  t == Balance or t == AmountChoice or t == PayDate or t == ConfirmationNumber
pure def titleOf(t: BillTarget): str =
  if (typedInto(t)) "Tap here, then type"
  else if (t == SignInButton) "Tap Sign in"
  else if (t == Balance) "Statement balance"
  else if (t == PayCard) "Tap Pay card"
  else if (t == AmountChoice) "Tap an amount"
  else if (t == PayFrom) "Choose the account"
  else if (t == ContinueButton) "Tap Continue"
  else if (t == Summary) "Check these details"
  else if (t == SubmitPayment) "Tap Submit payment"
  else "Confirmation number"
pure def onPage(v: PageView, t: BillTarget): bool = v.shown.includes(t)
pure def cueAt(t: BillTarget, kind: CueKind, title: str, detail: str): Cue =
  ShowCue({
    target: t, kind: kind,
    title: if (kind == Point or kind == Working) "" else title,
    detail: if (kind == Point or kind == Working or not(carriesFigure(t))) "" else detail
  })
pure def drawnOn(v: PageView, cue: Cue): bool = match cue {
  | NoCue => true
  | ShowCue(c) => onPage(v, c.target)
}
type ReplyMoment = { herTurnIsTheSame: bool, pageIsTheSame: bool, graceIsThinking: bool, graceIsOpen: bool }
pure def replyMayMark(replyMoment: ReplyMoment): bool =
  replyMoment.herTurnIsTheSame and replyMoment.pageIsTheSame and not(replyMoment.graceIsThinking) and replyMoment.graceIsOpen
pure def lawAnOldReplyMarksNothing(replyMoment: ReplyMoment): bool =
  (not(replyMoment.herTurnIsTheSame) or not(replyMoment.pageIsTheSame) or replyMoment.graceIsThinking) implies not(replyMayMark(replyMoment))
pure val quietReply: ReplyMoment = { herTurnIsTheSame: true, pageIsTheSame: true, graceIsThinking: false, graceIsOpen: true }
pure val replyMomentValues = Set(
  quietReply, { ...quietReply, herTurnIsTheSame: false }, { ...quietReply, pageIsTheSame: false },
  { ...quietReply, graceIsThinking: true }, { ...quietReply, graceIsOpen: false }
)
pure def lawACueIsOnlyDrawnOnTheCurrentPage(v: PageView, guide: GraceGuide): bool = drawnOn(v, pickCue(v, guide))
pure def lawADetailOnlyGoesWithAFigure(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => c.detail != "" implies carriesFigure(c.target)
}
pure def lawAPointIsTheRingAlone(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => (c.kind == Point or c.kind == Working) implies (c.title == "" and c.detail == "")
}
pure def lawOnlyATapTargetIsLabelledToTap(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => (c.kind == Instruction and guide == NoGuide) implies tapTarget(c.target)
}
```

### Of two buttons with the same name, the ring goes to the one in the form she is filling in, or to neither

A page may carry the same button twice, such as a Sign in at the top of the page and another under the password box. Grace rings the one in the form that holds the boxes and choices Margaret is filling in. When the form does not decide it, she rings the one that is on the screen. When two with the same words are still equal she rings neither: Grace is told before her next answer that she could not mark it, and says in words where the button is. Nothing else is ringed in its place: the page still shows that step, so a "Pay bill" link in the menu is never ringed because two "Pay now" buttons cannot be told apart.

One step may also have two buttons with different words, such as "Pay bill" in the menu and "Make a payment" on the page, or "Next" beside "Review payment". Grace rings the one she tells Margaret by its own words to tap. When she names neither, the form decides, then the screen, then the one that comes first on the page. Two links with the same words that lead to the same address count as one button. A second button never changes whose tap it is: each of them is Margaret's, and a bill the page lets her pay stays one she can pay.

```quint
type NamedButton = { nodeId: str, name: str, toldToTap: bool, inHerForm: bool, onScreen: bool }
pure val noButton: NamedButton = { nodeId: "", name: "", toldToTap: false, inHerForm: false, onScreen: false }
pure def buttonsSheIsTold(namedButtons: List[NamedButton]): List[NamedButton] = {
  val told = namedButtons.select(b => b.toldToTap)
  if (told.length() > 0) told else namedButtons
}
pure def nearestButtons(namedButtons: List[NamedButton]): List[NamedButton] = {
  val inForm = namedButtons.select(b => b.inHerForm)
  val near = if (inForm.length() > 0) inForm else namedButtons
  val seen = near.select(b => b.onScreen)
  if (seen.length() > 0) seen else near
}
pure def buttonToRing(namedButtons: List[NamedButton]): str = {
  val nearest = nearestButtons(namedButtons)
  val chosen = nearest.nthOr(0, noButton)
  if (nearest.select(b => b.name == chosen.name).length() == 1) chosen.nodeId else ""
}
pure def buttonForTheStep(namedButtons: List[NamedButton]): str = buttonToRing(buttonsSheIsTold(namedButtons))
pure def ringedCue(v: PageView, guide: GraceGuide, unclearButtons: List[BillTarget]): Cue =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => NoCue
  | ShowCue(c) => if (unclearButtons.includes(c.target)) NoCue else cue
}
pure def lawTheButtonInHerFormIsTheOneRung(formButton: NamedButton, otherButton: NamedButton): bool =
  (formButton.inHerForm and not(otherButton.inHerForm)) implies
    (buttonToRing(List(otherButton, formButton)) == formButton.nodeId and buttonToRing(List(formButton, otherButton)) == formButton.nodeId)
pure def lawTwoEqualButtonsAreNeverRung(formButton: NamedButton, otherButton: NamedButton): bool =
  (formButton.name == otherButton.name and formButton.inHerForm == otherButton.inHerForm and formButton.onScreen == otherButton.onScreen) implies
    buttonToRing(List(formButton, otherButton)) == ""
pure def lawOfTwoNamesForOneStepTheFirstIsRung(formButton: NamedButton, otherButton: NamedButton): bool =
  (formButton.name != otherButton.name and formButton.inHerForm == otherButton.inHerForm and formButton.onScreen == otherButton.onScreen) implies
    buttonToRing(List(formButton, otherButton)) == formButton.nodeId
pure def lawTheButtonGraceTellsHerToTapIsTheOneRung(formButton: NamedButton, otherButton: NamedButton): bool =
  (formButton.toldToTap and not(otherButton.toldToTap)) implies
    (buttonForTheStep(List(otherButton, formButton)) == formButton.nodeId and buttonForTheStep(List(formButton, otherButton)) == formButton.nodeId)
pure def lawAButtonAloneIsRung(formButton: NamedButton): bool = buttonToRing(List(formButton)) == formButton.nodeId
pure def lawAButtonThatCannotBeToldApartIsNotRung(v: PageView, guide: GraceGuide, unclearButtons: List[BillTarget]): bool =
  val cue = ringedCue(v, guide, unclearButtons)
  match cue {
  | NoCue => true
  | ShowCue(c) => not(unclearButtons.includes(c.target))
}
pure def lawNothingIsRungInPlaceOfAnUnclearButton(v: PageView, guide: GraceGuide, unclearButtons: List[BillTarget]): bool = {
  val cue = ringedCue(v, guide, unclearButtons)
  cue == NoCue or cue == pickCue(v, guide)
}
pure val headerButton: NamedButton = { nodeId: "header-sign-in", name: "sign in", toldToTap: false, inHerForm: false, onScreen: true }
pure val signInOfTheForm: NamedButton = { ...headerButton, nodeId: "form-sign-in", inHerForm: true }
pure val formButtonValues = Set(
  headerButton, signInOfTheForm, { ...signInOfTheForm, onScreen: false }, { ...headerButton, nodeId: "menu", name: "log in" },
  { ...headerButton, nodeId: "menu", name: "log in", toldToTap: true }
)
pure val otherButtonValues = Set(headerButton, { ...headerButton, onScreen: false }, { ...signInOfTheForm, nodeId: "next", name: "next" })
pure val unclearButtonsValues: Set[List[BillTarget]] = Set(List(), List(SubmitPayment), List(SignInButton, ContinueButton))
```

### Green means the payment is done, and nothing else turns green

The green check is drawn only once the payment's outcome is verified: the commitment is resolved with a positive result whose reference is saved (`doneOutcome`, the same test as the task's Done status in [the task view](./taskBridge.md)). Until then a confirm Grace asks for is drawn as the cue that target would have without it: a labelled ring on something to tap, a plain ring on a figure (`prototype/grace.js` `drawGuide`). No other cue is green.

```quint
pure def doneOutcome(c: CM::Commitment): bool =
  c.stage == CM::Resolved and CM::positiveOutcome(c.result) and c.reference != "" and not(CM::outcomeNeedsSave(c))
pure def asAsked(v: PageView, t: BillTarget, kind: CueKind, title: str, detail: str): Cue =
  if (kind == Confirm and not(v.outcomeVerified))
    (if (tapTarget(t)) cueAt(t, Instruction, titleOf(t), detail) else cueAt(t, Point, "", ""))
  else if (kind == Working) cueAt(t, Point, "", "")
  else cueAt(t, kind, if (title == "") titleOf(t) else title, detail)
pure def lawGreenOnlyAfterAVerifiedOutcome(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => c.kind == Confirm implies v.outcomeVerified
}
```

### When Grace names nothing, the cue is the obvious next step of the page

Grace's reply may name a target on the page. When it names none, or names one the page does not show, the cue is the page's next step (`prototype/grace.js` `nextStep`): on the sign-in page the first empty box, then Sign in, or Continue where the page asks for the user name alone and the password comes on the next page; on the card page the balance, or Pay card once Grace speaks of paying it and not of the bill; on the payment form the amount until one is chosen, then the date until it is typed, then Continue; on the review page the summary, or Submit payment once Grace speaks of it; after the payment the confirmation number. A box or a button gets its tap label; a figure gets the ring alone. While Grace's window is expanded the page is hidden, and while she is helping with no task, or on another company's website she opened during the bill, the page is not a step of the bill, so in those cases only a target she names is marked. Sign in is never marked while the password box is empty: Grace points at the password box instead.

```quint
pure def asksForHerNameFirst(v: PageView): bool =
  onPage(v, UsernameBox) and not(v.usernameTyped) and not(onPage(v, AmountChoice))
pure def pageNext(v: PageView): List[BillTarget] =
  if (onPage(v, ConfirmationNumber)) List(ConfirmationNumber)
  else if (onPage(v, SubmitPayment))
    (if (v.mentions.includes(SubmitPayment)) List(SubmitPayment) else List(Summary))
  else if (onPage(v, PasswordBox) or onPage(v, SignInButton) or asksForHerNameFirst(v))
    (if (onPage(v, UsernameBox) and not(v.usernameTyped)) List(UsernameBox)
     else if (onPage(v, PasswordBox) and not(v.passwordTyped)) List(PasswordBox)
     else List(SignInButton))
  else if (onPage(v, AmountChoice) or onPage(v, PayDate) or onPage(v, ContinueButton))
    (if (onPage(v, AmountChoice) and not(v.amountChosen)) List(AmountChoice)
     else if (onPage(v, PayDate) and not(v.dateTyped)) List(PayDate)
     else List(ContinueButton))
  else if (onPage(v, PayCard))
    (if (v.mentions.includes(PayCard) and not(v.mentions.includes(Balance))) List(PayCard) else List(Balance))
  else List()
pure def defaultCue(v: PageView): Cue =
  val steps = pageNext(v)
  val t = steps.nthOr(0, Balance)
  if (v.expanded or not(v.helping) or steps.length() == 0 or not(onPage(v, t))) NoCue
  else if (tapTarget(t)) cueAt(t, Instruction, titleOf(t), "")
  else cueAt(t, Point, "", "")
pure def signInTooEarly(v: PageView, t: BillTarget): bool =
  t == SignInButton and onPage(v, PasswordBox) and not(v.passwordTyped)
pure def lawNeverSignInBeforeThePassword(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => not(signInTooEarly(v, c.target))
}
pure def lawAnEmptyUserNameIsMarkedBeforeContinue(v: PageView): bool =
  asksForHerNameFirst(v) implies pickCue(v, NoGuide) != cueAt(ContinueButton, Instruction, titleOf(ContinueButton), "")
pure def lawAnExpandedWindowOrNoTaskMarksOnlyWhatGraceNamed(v: PageView): bool =
  ((v.expanded or not(v.helping)) and v.filling == NotFilling) implies pickCue(v, NoGuide) == NoCue
```

### Grace's working ring follows only the person's yes to the fill offer

Grace types the amount and date only after "Yes, fill it in" ([the preparation](./prep.md), "The person's answer to the fill offer decides whether Grace may fill the task's form"). While she types into a box after that yes, her working ring marks that box and nothing else is marked. After "No, I'll do it" she never shows a working ring: she points at the amount until one is chosen, then at the date until it is typed, then at Continue, and waits.

```quint
pure def graceFills(t: BillTarget): bool = t == AmountChoice or t == PayDate
pure def pickCue(v: PageView, guide: GraceGuide): Cue =
  val filling = v.filling
  match filling {
  | FillingIn(f) =>
      if (v.fillBy == P::GraceFills and graceFills(f.target) and onPage(v, f.target)) cueAt(f.target, Working, "", "")
      else NoCue
  | NotFilling => match guide {
      | NoGuide => defaultCue(v)
      | GuideAt(g) =>
          if (onPage(v, g.named) and not(signInTooEarly(v, g.named))) asAsked(v, g.named, g.asked, g.words, g.figure)
          else defaultCue(v)
    }
}
pure def lawWorkingOnlyAfterTheirYes(v: PageView, guide: GraceGuide): bool =
  val cue = pickCue(v, guide)
  match cue {
  | NoCue => true
  | ShowCue(c) => c.kind == Working implies (v.fillBy == P::GraceFills and v.filling == FillingIn({ target: c.target }))
}
pure def lawTheirOwnFormIsPointedAtAmountThenDate(v: PageView): bool =
  (v.fillBy == P::PersonFills and v.filling == NotFilling and not(v.expanded) and v.helping and onPage(v, AmountChoice) and
    not(onPage(v, SubmitPayment)) and not(onPage(v, ConfirmationNumber)) and not(onPage(v, PasswordBox)) and not(onPage(v, SignInButton))) implies
    pickCue(v, NoGuide) == (if (not(v.amountChosen)) cueAt(AmountChoice, Instruction, titleOf(AmountChoice), "")
      else if (onPage(v, PayDate) and not(v.dateTyped)) cueAt(PayDate, Instruction, titleOf(PayDate), "")
      else if (onPage(v, ContinueButton)) cueAt(ContinueButton, Instruction, titleOf(ContinueButton), "")
      else NoCue)

pure val signInView: PageView = {
  shown: List(UsernameBox, PasswordBox, SignInButton), mentions: List(),
  usernameTyped: true, passwordTyped: false, amountChosen: false, dateTyped: false,
  filling: NotFilling, fillBy: P::NotAsked, outcomeVerified: false, expanded: false, helping: true
}
pure val formView: PageView = {
  ...signInView, shown: List(AmountChoice, PayDate, PayFrom, ContinueButton), fillBy: P::PersonFills
}
pure val vValues = Set(
  signInView, { ...signInView, passwordTyped: true }, { ...signInView, usernameTyped: false }, { ...signInView, helping: false },
  { ...signInView, shown: List(UsernameBox, ContinueButton) }, { ...signInView, shown: List(UsernameBox, ContinueButton), usernameTyped: false },
  { ...signInView, shown: List(Balance, PayCard), mentions: List(PayCard) },
  { ...signInView, shown: List(Balance, PayCard), mentions: List(PayCard, Balance), expanded: true },
  formView, { ...formView, amountChosen: true }, { ...formView, amountChosen: true, dateTyped: true },
  { ...formView, fillBy: P::GraceFills, filling: FillingIn({ target: AmountChoice }) },
  { ...formView, fillBy: P::PersonFills, filling: FillingIn({ target: PayDate }) },
  { ...formView, shown: List(Summary, SubmitPayment), mentions: List(SubmitPayment) },
  { ...formView, shown: List(SubmitPayment) },
  { ...formView, shown: List(ConfirmationNumber), outcomeVerified: true },
  { ...formView, shown: List(ConfirmationNumber) }
)
pure val guideValues = Set(
  NoGuide,
  GuideAt({ named: SignInButton, asked: Instruction, words: "Tap Sign in", figure: "" }),
  GuideAt({ named: ConfirmationNumber, asked: Confirm, words: "Confirmation number", figure: "RP-20419" }),
  GuideAt({ named: SubmitPayment, asked: Confirm, words: "All done", figure: "today" }),
  GuideAt({ named: Balance, asked: Point, words: "Statement balance", figure: "$84.12" }),
  GuideAt({ named: AmountChoice, asked: Working, words: "", figure: "" }),
  GuideAt({ named: Summary, asked: Instruction, words: "", figure: "$84.12" })
)
```

## Story: Pay my bill with my own taps while Grace keeps pace

> As Margaret paying my card bill, I want to tap every button on the bank's page myself, and I want Grace to tell me the next step as soon as each page opens, so the payment is mine and I never wait for her to catch up.

### Only the person presses the bill page's buttons

Sign in, Pay card, Continue and Submit payment are Margaret's taps (`prototype/grace.js` `nextStep`, "Margaret's taps are hers"). Grace points at them and waits: a step of hers that would press one is refused and changes nothing on the page, and she never offers to press one for her. What Grace may do there is type the amount and the date, and only after "Yes, fill it in".

Grace may point at the final button on a bill; only Margaret presses it. The final button is the one on the bill's own website whose own words send the payment, such as Submit payment, Pay now, Confirm and pay or Pay $84.20. Another button that happens to be on a page showing a balance, such as Print or Set up AutoPay, is not it, and neither is a button on another website she visits after the bill: Grace says nothing about an OK there, and points at one that commits her only after a review she said yes to. Grace points at the final button when Margaret has said yes to the read-back, or, while no review is open, when there is nobody who has to give an OK ([guardrails](../concierge/billPayGuardrails.md), "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"). With an active caregiver and no OK recorded she draws no ring there and says "Check with Susan before you tap Submit payment.", with that caregiver's name. When she cannot check, she draws no ring and says "I can't check right now whether this bill needs an OK." She draws no ring there either when the page shows another amount, day, account or fee than Margaret chose, or an amount of money the tablet cannot place ([the bill](./billKind.md), "Grace reads back a payment only when the website's own review shows exactly what she chose"). Margaret can still tap the button herself.

```quint
pure def personPresses(t: BillTarget): bool =
  t == SignInButton or t == PayCard or t == ContinueButton or t == SubmitPayment
pure def graceMayPress(t: BillTarget): bool = not(personPresses(t)) and not(typedInto(t) and t != PayDate)
pure def mayRingFinalButton(reviewed: bool, sendsTheBill: bool, reviewOpen: bool, nobodyToAsk: bool, pageDiffers: bool): bool =
  reviewed or (sendsTheBill and not(reviewOpen) and nobodyToAsk and not(pageDiffers))
pure def lawNoFinalRingOnAPaymentSheDidNotChoose(sendsTheBill: bool, reviewOpen: bool, nobodyToAsk: bool): bool =
  not(mayRingFinalButton(false, sendsTheBill, reviewOpen, nobodyToAsk, true))
pure def lawNoFinalRingWhileAnOkMayBeMissing(reviewed: bool, sendsTheBill: bool, reviewOpen: bool, nobodyToAsk: bool, pageDiffers: bool): bool =
  (not(reviewed) and (reviewOpen or not(nobodyToAsk))) implies not(mayRingFinalButton(reviewed, sendsTheBill, reviewOpen, nobodyToAsk, pageDiffers))
pure def lawOnlyTheBillsOwnFinalButtonIsRungWithoutAReview(reviewed: bool, sendsTheBill: bool, reviewOpen: bool, nobodyToAsk: bool, pageDiffers: bool): bool =
  (not(reviewed) and not(sendsTheBill)) implies not(mayRingFinalButton(reviewed, sendsTheBill, reviewOpen, nobodyToAsk, pageDiffers))
pure def lawSubmitPaymentIsHers(t: BillTarget): bool =
  t == SubmitPayment implies (personPresses(t) and not(graceMayPress(t)))
pure def lawGraceNeverTypesHerSignIn(t: BillTarget): bool =
  (t == UsernameBox or t == PasswordBox) implies not(graceMayPress(t))
pure val tValues = Set(
  UsernameBox, PasswordBox, SignInButton, Balance, PayCard, AmountChoice,
  PayDate, PayFrom, ContinueButton, Summary, SubmitPayment, ConfirmationNumber
)
```

### Grace says the next step when the person's tap opens a new page

While Margaret pays a bill, a page of the bill's website that finishes loading starts a turn of Grace's that is not in Margaret's name ([the conversation](./conversation.md), "A turn may start without her words, marked with where it came from"), so Grace says the one next step on that page without being asked, as the prototype does after each of Margaret's taps (`prototype/grace.js` `pageLoaded`). The turn starts only while Grace's chat is open and she is quiet. If Margaret speaks, types or taps an answer after the page loaded, her turn answers it and the page starts none. A page that loads while no bill is under way starts no turn, and a page turn asks for no action and gives no consent. This holds however Grace is connected: on the tablet, where Grace answers from the tablet itself, as in a browser. The task itself goes on without a pause when the page is the next one of the bill's own website ([the workspace](./workspace.md), "Her own tap that opens the next page of the task's website keeps the task going").

```quint
type PageMoment = { billUnderWay: bool, newPage: bool, chatOpen: bool, graceQuiet: bool, sheSpokeSince: bool }
pure def pageStartsTurn(m: PageMoment): bool =
  m.billUnderWay and m.newPage and m.chatOpen and m.graceQuiet and not(m.sheSpokeSince)
pure def lawNoBillNoPageTurn(m: PageMoment): bool = not(m.billUnderWay) implies not(pageStartsTurn(m))
pure def lawHerWordsComeFirst(m: PageMoment): bool = m.sheSpokeSince implies not(pageStartsTurn(m))
pure val quietNewPage: PageMoment = { billUnderWay: true, newPage: true, chatOpen: true, graceQuiet: true, sheSpokeSince: false }
pure val mValues = Set(
  quietNewPage, { ...quietNewPage, billUnderWay: false }, { ...quietNewPage, newPage: false },
  { ...quietNewPage, chatOpen: false }, { ...quietNewPage, graceQuiet: false }, { ...quietNewPage, sheSpokeSince: true }
)
```

### A bill ends only on a recorded outcome or on her own words

A bill stays under way while Margaret signs in, reads or asks for other help on its page. It ends when the website's outcome for it is recorded, or when she says so: by "I paid it" or "I'll do it later", which Grace offers in the chat while the bill's page is in view, by ending the task, or by asking for another kind of task ([the preparation](./prep.md), "Asking for another kind of task on the same page ends this preparation and begins that one"). Her answer is sent as her own message and the task ends as one she put down. If that message cannot be sent, Grace says that the task has ended and that she did not hear the answer, and a message Margaret was still writing is kept. It is never a website result: nothing is recorded as paid and nothing turns green. "I paid it" is kept beside that bill as her own word ([my bills](./bills.md)). Grace has no way to call a bill done herself, and the words of the task's goal are evidence of nothing. Once a bill has ended, by any of these, its rings, its page turns and its rules end with it.

```quint
type BillEnding = OutcomeRecorded | ShePaidIt | SheWillPayLater | SheEndsTheTask | SheAsksForAnotherTask | GraceThinksItIsDone
pure def herWordsEndTheBill(ending: BillEnding): bool =
  ending == ShePaidIt or ending == SheWillPayLater or ending == SheEndsTheTask or ending == SheAsksForAnotherTask
pure def endsTheBill(ending: BillEnding): bool = ending == OutcomeRecorded or herWordsEndTheBill(ending)
pure def isAWebsiteResult(ending: BillEnding): bool = ending == OutcomeRecorded
pure val billAnswers: List[BillEnding] = List(ShePaidIt, SheWillPayLater)
pure def billAnswerWords(ending: BillEnding): str =
  if (ending == ShePaidIt) "I paid it" else if (ending == SheWillPayLater) "I'll do it later" else ""
pure def lawGraceNeverEndsABill(ending: BillEnding): bool = ending == GraceThinksItIsDone implies not(endsTheBill(ending))
pure def lawHerWordsAreNeverAWebsiteResult(ending: BillEnding): bool = herWordsEndTheBill(ending) implies not(isAWebsiteResult(ending))
pure def lawTheOfferedAnswersEndTheBill(ending: BillEnding): bool =
  billAnswers.includes(ending) implies (herWordsEndTheBill(ending) and billAnswerWords(ending) != "")
```

## Story: Guide me on any website with the same clear rings

> As Margaret, I want the same help on YouTube, Spotify, Instacart, Uber,
> TaskRabbit, Facebook, Instagram, Wikipedia and websites I choose. I want
> Grace to point to the next step and wait for me to sign in or commit.

### Grace points at observed controls and leaves sign-in and consequential actions to me

A cue refers to a single enabled, visible node in the current document. An
ambiguous label is insufficient. An expanded conversation hides cues. Grace
brings an offscreen target into view before pointing to it. A violet ring
points to an interactive control or marks a figure for reading. Instructions
belong to interactive controls. When Grace tries a step and finds that it is
the person's to do, such as typing a password, she rings that control with
"Tap here", or "Tap here, then type" for a box. This holds on the tablet, where
the step begins with the person's tap on "Continue walkthrough", as in a
browser. Only a verified outcome for this task can produce a green mark. A working ring requires permission to fill an ordinary
field. Passwords, codes and card details never take that route.

Sign-in, sign-out and verification are personal, including two-step login.
The same applies to paying, ordering, clearing a cart, requesting or cancelling
a ride or service, submitting comments, posting, sharing and deleting. Grace
can help review terms and show which control to tap. A new page resumes an
active guided conversation only while chat is open, Grace is quiet and the
person has not spoken since the page loaded. After she signs in or taps
herself and the website opens its next page, the task goes on without a pause,
and Grace says and rings the one next step there. A page of another website
pauses the task, and so does any page change while a payment, booking or order
is under review ([the workspace](./workspace.md), "Her own tap that opens the
next page of the task's website keeps the task going").

```quint
type SiteControlKind = SiteRead | SiteInput | SiteOrdinaryAction | SiteSignInField | SiteAuthAction | SiteCommitAction
type SiteElement = { nodeId: str, kind: SiteControlKind, label: str, visible: bool, inViewport: bool }
type SitePageView = {
  elements: List[SiteElement], fillingNodeId: str, fillConsented: bool, outcomeVerified: bool, expanded: bool
}
type SiteGuideRequest = NoSiteGuide | PointSiteNode({ nodeId: str, asked: CueKind, words: str })
type SiteCue =
  | NoSiteCue
  | ShowSiteCue({ nodeId: str, kind: CueKind, words: str })
  | ScrollToSiteNode({ nodeId: str, words: str })
type UniversalPageMoment = { guideActive: bool, newPage: bool, chatOpen: bool, graceQuiet: bool, sheSpokeSince: bool }

pure val emptySiteElement: SiteElement = { nodeId: "", kind: SiteRead, label: "", visible: false, inViewport: false }

pure def sitePersonOnlyTap(controlKind: SiteControlKind): bool =
  controlKind == SiteAuthAction or controlKind == SiteCommitAction

pure def siteGraceMayFill(controlKind: SiteControlKind): bool =
  controlKind == SiteInput

pure def siteGraceMayTap(controlKind: SiteControlKind): bool =
  controlKind == SiteOrdinaryAction

pure def siteElementNamed(siteView: SitePageView, nodeId: str): SiteElement =
  val matches = siteView.elements.select(el => el.nodeId == nodeId)
  if (matches.length() == 1) matches.nthOr(0, emptySiteElement) else emptySiteElement

pure def observedVisibleNode(siteView: SitePageView, nodeId: str): bool = {
  val el = siteElementNamed(siteView, nodeId)
  nodeId != "" and el.nodeId == nodeId and el.visible
}

pure def observedInViewportNode(siteView: SitePageView, nodeId: str): bool = {
  val el = siteElementNamed(siteView, nodeId)
  nodeId != "" and el.nodeId == nodeId and el.visible and el.inViewport
}

pure def siteCueForGuide(siteView: SitePageView, nodeId: str, asked: CueKind, words: str): SiteCue = {
  val el = siteElementNamed(siteView, nodeId)
  if (not(observedVisibleNode(siteView, nodeId))) NoSiteCue
  else if (not(observedInViewportNode(siteView, nodeId)))
    ScrollToSiteNode({ nodeId: nodeId, words: if (el.kind == SiteRead) "" else words })
  else if (asked == Working) ShowSiteCue({ nodeId: nodeId, kind: Point, words: "" })
  else if (asked == Confirm and not(siteView.outcomeVerified)) (
    if (el.kind == SiteRead) ShowSiteCue({ nodeId: nodeId, kind: Point, words: "" })
    else ShowSiteCue({ nodeId: nodeId, kind: Instruction, words: words })
  )
  else if (asked == Instruction and el.kind == SiteRead)
    ShowSiteCue({ nodeId: nodeId, kind: Point, words: "" })
  else ShowSiteCue({
    nodeId: nodeId,
    kind: asked,
    words: if (asked == Point) "" else words
  })
}

pure def pickSiteCue(siteView: SitePageView, siteGuide: SiteGuideRequest): SiteCue =
  if (siteView.expanded) NoSiteCue
  else if (siteView.fillingNodeId != "") (
    if (siteView.fillConsented and observedVisibleNode(siteView, siteView.fillingNodeId) and
        siteGraceMayFill(siteElementNamed(siteView, siteView.fillingNodeId).kind)) (
      if (observedInViewportNode(siteView, siteView.fillingNodeId))
        ShowSiteCue({ nodeId: siteView.fillingNodeId, kind: Working, words: "" })
      else
        ScrollToSiteNode({ nodeId: siteView.fillingNodeId, words: "" })
    )
    else NoSiteCue
  )
  else match siteGuide {
    | NoSiteGuide => NoSiteCue
    | PointSiteNode(g) => siteCueForGuide(siteView, g.nodeId, g.asked, g.words)
  }

pure def universalPageStartsTurn(um: UniversalPageMoment): bool =
  um.guideActive and um.newPage and um.chatOpen and um.graceQuiet and not(um.sheSpokeSince)

pure def lawSiteCueOnlyOnObservedVisibleNode(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  match cue {
    | NoSiteCue => true
    | ShowSiteCue(c) => observedInViewportNode(siteView, c.nodeId)
    | ScrollToSiteNode(s) => observedVisibleNode(siteView, s.nodeId) and not(observedInViewportNode(siteView, s.nodeId))
  }
}

pure def isScrollCueFor(cue: SiteCue, nodeId: str): bool = match cue {
  | ScrollToSiteNode(s) => s.nodeId == nodeId
  | _ => false
}

pure def lawExpandedWindowHidesSiteCue(siteView: SitePageView, siteGuide: SiteGuideRequest): bool =
  siteView.expanded implies pickSiteCue(siteView, siteGuide) == NoSiteCue

pure def lawOffscreenObservedNodeRequestsScroll(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  (not(siteView.expanded) and siteView.fillingNodeId == "") implies (match siteGuide {
    | NoSiteGuide => true
    | PointSiteNode(g) =>
        (observedVisibleNode(siteView, g.nodeId) and not(observedInViewportNode(siteView, g.nodeId))) implies
          isScrollCueFor(cue, g.nodeId)
  })
}

pure def lawSitePointIsRingAlone(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  match cue {
    | ShowSiteCue(c) => c.kind == Point implies c.words == ""
    | _ => true
  }
}

pure def lawOnlyInteractiveSiteNodesGetTapInstruction(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  match cue {
    | ShowSiteCue(c) => c.kind == Instruction implies siteElementNamed(siteView, c.nodeId).kind != SiteRead
    | _ => true
  }
}

pure def lawSiteGreenOnlyAfterVerifiedOutcome(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  match cue {
    | ShowSiteCue(c) => c.kind == Confirm implies siteView.outcomeVerified
    | _ => true
  }
}

pure def lawSiteWorkingOnlyOnConsentedNonSecretInput(siteView: SitePageView, siteGuide: SiteGuideRequest): bool = {
  val cue = pickSiteCue(siteView, siteGuide)
  match cue {
    | ShowSiteCue(c) =>
        c.kind == Working implies (
          siteView.fillConsented and
          siteView.fillingNodeId == c.nodeId and
          siteGraceMayFill(siteElementNamed(siteView, c.nodeId).kind) and
          c.words == ""
        )
    | _ => true
  }
}

pure def lawAuthAndCommitAreAlwaysPersonsTap(controlKind: SiteControlKind): bool =
  ((controlKind == SiteAuthAction or controlKind == SiteCommitAction) implies (sitePersonOnlyTap(controlKind) and not(siteGraceMayTap(controlKind)) and not(siteGraceMayFill(controlKind)))) and
  (controlKind == SiteSignInField implies (not(siteGraceMayFill(controlKind)) and not(siteGraceMayTap(controlKind))))

pure def lawUniversalPageTurnNeedsActiveGuideAndSilence(um: UniversalPageMoment): bool =
  (not(um.guideActive) implies not(universalPageStartsTurn(um))) and
  (um.sheSpokeSince implies not(universalPageStartsTurn(um)))

pure val sampleSiteElements: List[SiteElement] = List(
  { nodeId: "search-box", kind: SiteInput, label: "Search", visible: true, inViewport: true },
  { nodeId: "below-fold-note", kind: SiteInput, label: "Delivery note", visible: true, inViewport: false },
  { nodeId: "play-btn", kind: SiteOrdinaryAction, label: "Play", visible: true, inViewport: true },
  { nodeId: "password-box", kind: SiteSignInField, label: "Password", visible: true, inViewport: true },
  { nodeId: "sign-in-btn", kind: SiteAuthAction, label: "Sign in", visible: true, inViewport: true },
  { nodeId: "pay-btn", kind: SiteCommitAction, label: "Place order", visible: true, inViewport: true },
  { nodeId: "below-fold-pay", kind: SiteCommitAction, label: "Confirm booking", visible: true, inViewport: false },
  { nodeId: "order-total", kind: SiteRead, label: "$42.10", visible: true, inViewport: true },
  { nodeId: "hidden-btn", kind: SiteOrdinaryAction, label: "Hidden", visible: false, inViewport: false }
)

pure val baseSiteView: SitePageView = {
  elements: sampleSiteElements, fillingNodeId: "", fillConsented: false, outcomeVerified: false, expanded: false
}

pure val siteViewValues = Set(
  baseSiteView,
  { ...baseSiteView, elements: sampleSiteElements.append(sampleSiteElements.nth(0)) },
  { ...baseSiteView, expanded: true },
  { ...baseSiteView, expanded: true, fillingNodeId: "search-box", fillConsented: true },
  { ...baseSiteView, outcomeVerified: true },
  { ...baseSiteView, fillingNodeId: "search-box", fillConsented: true },
  { ...baseSiteView, fillingNodeId: "below-fold-note", fillConsented: true },
  { ...baseSiteView, fillingNodeId: "search-box", fillConsented: false },
  { ...baseSiteView, fillingNodeId: "password-box", fillConsented: true },
  { ...baseSiteView, fillingNodeId: "pay-btn", fillConsented: true }
)

pure val siteGuideValues = Set(
  NoSiteGuide,
  PointSiteNode({ nodeId: "sign-in-btn", asked: Instruction, words: "Tap Sign in" }),
  PointSiteNode({ nodeId: "pay-btn", asked: Instruction, words: "Tap Place order" }),
  PointSiteNode({ nodeId: "below-fold-pay", asked: Instruction, words: "Tap Confirm booking" }),
  PointSiteNode({ nodeId: "pay-btn", asked: Confirm, words: "Order placed" }),
  PointSiteNode({ nodeId: "order-total", asked: Instruction, words: "Tap total" }),
  PointSiteNode({ nodeId: "order-total", asked: Confirm, words: "Order total" }),
  PointSiteNode({ nodeId: "search-box", asked: Working, words: "Typing" }),
  PointSiteNode({ nodeId: "hidden-btn", asked: Instruction, words: "Tap" })
)

pure val controlKindValues = Set(SiteRead, SiteInput, SiteOrdinaryAction, SiteSignInField, SiteAuthAction, SiteCommitAction)
pure val umValues = Set(
  { guideActive: true, newPage: true, chatOpen: true, graceQuiet: true, sheSpokeSince: false },
  { guideActive: false, newPage: true, chatOpen: true, graceQuiet: true, sheSpokeSince: false },
  { guideActive: true, newPage: true, chatOpen: true, graceQuiet: true, sheSpokeSince: true },
  { guideActive: true, newPage: false, chatOpen: true, graceQuiet: true, sheSpokeSince: false }
)
```

### The ring comes back on the same control when she returns to the page

Margaret may make Grace larger, open the keyboard to type to her, look at
another tab or go Home, and come back to the page. Grace then looks at the
page again and rings the same control with the same words, wherever it now
is on the page. She says nothing, and a paused task stays paused. The ring comes back only while it still answers Margaret's last words: a newer
answer, a page that loaded again or moved on, the end of the task or closing
Grace forgets it. It stays away while the keyboard is open or Grace is
thinking, from a box Margaret has filled in since, and from a control that is
gone, that Grace may no longer read or that she may no longer point at. A ring
Margaret dismissed on the page stays dismissed.

```quint
type RingReturn = {
  pageIsTheSame: bool, taskIsTheSame: bool, answerIsTheSame: bool, pageIsInView: bool,
  graceIsThinking: bool, keyboardIsOpen: bool, controlIsTheSame: bool, filledSince: bool
}
pure def ringIsRemembered(ringReturn: RingReturn): bool =
  ringReturn.pageIsTheSame and ringReturn.taskIsTheSame and ringReturn.answerIsTheSame
pure def ringMayComeBack(ringReturn: RingReturn): bool =
  ringIsRemembered(ringReturn) and ringReturn.pageIsInView and not(ringReturn.graceIsThinking) and not(ringReturn.keyboardIsOpen)
pure def ringComesBack(ringReturn: RingReturn): bool =
  ringMayComeBack(ringReturn) and ringReturn.controlIsTheSame and not(ringReturn.filledSince)
pure def lawARingOfAnOlderAnswerNeverComesBack(ringReturn: RingReturn): bool =
  (not(ringReturn.answerIsTheSame) or not(ringReturn.pageIsTheSame) or not(ringReturn.taskIsTheSame)) implies not(ringComesBack(ringReturn))
pure def lawABoxSheFilledIsNotRungAgain(ringReturn: RingReturn): bool = ringReturn.filledSince implies not(ringComesBack(ringReturn))
pure def lawARingComesBackOnlyOnItsOwnControl(ringReturn: RingReturn): bool = ringComesBack(ringReturn) implies ringReturn.controlIsTheSame
pure val backOnThePage: RingReturn = {
  pageIsTheSame: true, taskIsTheSame: true, answerIsTheSame: true, pageIsInView: true,
  graceIsThinking: false, keyboardIsOpen: false, controlIsTheSame: true, filledSince: false
}
pure val ringReturnValues = Set(
  backOnThePage, { ...backOnThePage, pageIsTheSame: false }, { ...backOnThePage, taskIsTheSame: false },
  { ...backOnThePage, answerIsTheSame: false }, { ...backOnThePage, pageIsInView: false }, { ...backOnThePage, graceIsThinking: true },
  { ...backOnThePage, keyboardIsOpen: true }, { ...backOnThePage, controlIsTheSame: false }, { ...backOnThePage, filledSince: true }
)
```

## Story: Say or tap Continue and get the next step

> As Margaret who has just signed in, or who stopped for a while, I want to
> say "Continue" or tap it and have Grace carry on from the page in front of
> me, so that I never have to explain where we were.

### Continue, said or tapped, puts the task back to work and gets the one next step

While Grace waits for a step of Margaret's, or a website task is paused, the
chat shows "I'm done — continue" or "Continue task". When she taps it, or says
or types "Continue" or "I'm done" and nothing more, the task goes on: Grace
looks at the page as it is now, then says and rings the one next step there.
She presses nothing for it, and one Continue gets one answer. A tap starts a
turn of Grace's that is not in Margaret's name. While Grace is still speaking,
the tap waits, and the turn starts as soon as she has finished. It is
forgotten only when Margaret has spoken, typed or stopped Grace since, because
her own turn is then the answer, or when she has closed the chat. When only the
voice service fails while Grace speaks, the tap still counts, and the next step
comes in writing. Her words are a turn of hers as always. When a reminder is on
the screen too, "I'm done" is [about the task, not the reminder](./calendar.md).
With more in them, such as "Continue to the payment", with an offered answer
still waiting, or with no task waiting, they are an ordinary request and the task stays as it was. A
task that may not go on now, such as with no internet, stays paused.

```quint
type GoOn = { taskWaits: bool, tapped: bool, onlySaysGoOn: bool, answersWait: bool }
pure val goOnWords: List[str] = List(
  "continue", "please continue", "continue please", "continue task", "carry on", "go on", "keep going", "i'm done", "i am done", "i'm done continue"
)
pure def putsTheTaskToWork(goOn: GoOn): bool =
  goOn.taskWaits and (goOn.tapped or (goOn.onlySaysGoOn and not(goOn.answersWait)))
type GoneOn = { chatOpen: bool, graceQuiet: bool, sheSpokeSince: bool }
pure def continueStands(goneOn: GoneOn): bool = goneOn.chatOpen and not(goneOn.sheSpokeSince)
pure def continueStartsTurn(goneOn: GoneOn): bool = continueStands(goneOn) and goneOn.graceQuiet
pure def continueWaits(goneOn: GoneOn): bool = continueStands(goneOn) and not(goneOn.graceQuiet)
pure def lawContinueChangesNothingWithoutATask(goOn: GoOn): bool = not(goOn.taskWaits) implies not(putsTheTaskToWork(goOn))
pure def lawSayingContinueDoesWhatTheTapDoes(goOn: GoOn): bool =
  (goOn.onlySaysGoOn and not(goOn.answersWait)) implies
    putsTheTaskToWork({ ...goOn, tapped: false }) == putsTheTaskToWork({ ...goOn, tapped: true })
pure def lawHerOwnTurnAnswersAContinue(goneOn: GoneOn): bool = goneOn.sheSpokeSince implies not(continueStartsTurn(goneOn))
pure def lawAContinueWaitsUntilGraceIsQuiet(goneOn: GoneOn): bool =
  (goneOn.chatOpen and not(goneOn.sheSpokeSince) and not(goneOn.graceQuiet)) implies
    (continueWaits(goneOn) and not(continueStartsTurn(goneOn)) and continueStartsTurn({ ...goneOn, graceQuiet: true }))
pure val saidContinue: GoOn = { taskWaits: true, tapped: false, onlySaysGoOn: true, answersWait: false }
pure val goOnValues = Set(
  saidContinue, { ...saidContinue, taskWaits: false }, { ...saidContinue, answersWait: true },
  { ...saidContinue, onlySaysGoOn: false }, { ...saidContinue, onlySaysGoOn: false, tapped: true }
)
pure val wentOn: GoneOn = { chatOpen: true, graceQuiet: true, sheSpokeSince: false }
pure val goneOnValues = Set(wentOn, { ...wentOn, chatOpen: false }, { ...wentOn, graceQuiet: false }, { ...wentOn, sheSpokeSince: true })
```
