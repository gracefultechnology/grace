# Paying a bill, as one kind of task

What makes a task a bill payment: the facts read from the provider's website, when they are whole, where the bill stands, which payment fits it, what Grace may type for it and which payment she may suggest. The [registry of kinds](./taskKinds.md) is the only reader of a bill's own fields; the [bill preparation](./prep.md) and the [commitment](./commitment.md) never read them. The preparation and its [review](./taskBridge.md) import this library only so that the bill's types can be named.

## Story: Read a bill and judge a payment against it

> As a person paying a bill, I want what Grace read from the provider kept exactly, unknown amounts never taken for zero, and a payment accepted only if it fits that bill.

### A bill's facts keep unknown amounts apart from zero, and whole facts never hold a negative fee

Each balance is known or unknown, so an unknown balance or fee is never zero. Credit balances may be negative; an observed fee is not. The facts name the currency, the due day, whether a payment is already scheduled, whether the provider says nothing is due, whether online payment is allowed and the funding methods it offers, each named. Whole facts have a currency, a due day that is not negative, no unnamed funding method and no negative observed fee.

```quint
import task as T from "./task"
import commitment as CM from "./commitment"
type Balance = { known: bool, amount: int }
type BillFacts = {
  statement: Balance, minimum: Balance, current: Balance, fee: Balance,
  dueDay: int, currency: str, scheduled: bool, nothingDue: bool, paymentAllowed: bool, funding: List[str]
}
pure def validBill(facts: BillFacts): bool =
  facts.currency != "" and facts.dueDay >= 0 and facts.funding.every(f => f != "") and
  (facts.fee.known implies facts.fee.amount >= 0) and
  (facts.nothingDue implies not(facts.minimum.known and facts.minimum.amount > 0))
pure val sampleBill: BillFacts = {
  statement: { known: true, amount: 8420 }, minimum: { known: true, amount: 3500 }, current: { known: true, amount: 11255 },
  fee: { known: true, amount: 0 }, dueDay: 3, currency: "USD", scheduled: false, nothingDue: false, paymentAllowed: true,
  funding: List("bank-ref")
}
pure val factsValues = {
  val unread = {
    statement: { known: false, amount: 0 }, minimum: { known: false, amount: 0 }, current: { known: false, amount: 0 },
    fee: { known: false, amount: 0 }, dueDay: 0, currency: "", scheduled: false, nothingDue: false, paymentAllowed: false,
    funding: List()
  }
  Set(sampleBill,
    { ...sampleBill, fee: { known: true, amount: 25 }, scheduled: true, funding: List("bank-ref", "other-bank") },
    { ...sampleBill, statement: { known: true, amount: 0 }, minimum: { known: true, amount: 0 }, current: { known: true, amount: 0 },
      fee: { known: false, amount: 0 }, dueDay: 0, nothingDue: true, paymentAllowed: false, funding: List() },
    { ...sampleBill, fee: { known: false, amount: 0 } }, { ...sampleBill, funding: List() },
    { ...unread, currency: "USD", minimum: { known: true, amount: 100 }, nothingDue: true },
    { ...unread, currency: "USD", fee: { known: true, amount: -1 } },
    { ...unread, currency: "USD", current: { known: true, amount: -250 }, nothingDue: true },
    unread)
}
pure def lawObservedFeeIsNonnegative(facts: BillFacts): bool =
  validBill(facts) implies (facts.fee.known implies facts.fee.amount >= 0)
```

### Whole facts that say nothing is due never show a positive minimum due

No payment due needs the provider's explicit status; a zero or negative balance alone does not establish it. A positive statement balance or new charges can stand beside it, but a positive minimum due contradicts it, so such a reading is not whole and must be read again or explained.

```quint
pure def lawNoDueIsConsistent(facts: BillFacts): bool =
  validBill(facts) implies (facts.nothingDue implies not(facts.minimum.known and facts.minimum.amount > 0))
```

### A bill is already being paid, has nothing due, can be paid, or cannot be paid online for a stated reason

A scheduled or pending payment means the bill is already under way and is looked into before anything new. Automatic payments that are on for this bill count as a scheduled payment, because a second one would pay it twice. Only a plain statement that they are on counts, such as "AutoPay: On" or "You're enrolled in AutoPay"; an offer to turn them on, an advertisement and the words on a button do not. A bill can be paid online when the provider allows it; otherwise the reason says so. Where the page has not yet shown an account to pay from, the bill can still be read and checked with her, and no amount is offered until it has.

```quint
pure def underWay(facts: BillFacts): bool = facts.scheduled
pure def nothingDue(facts: BillFacts): bool = facts.nothingDue
pure def payable(facts: BillFacts): bool = facts.paymentAllowed
pure def whyNot(facts: BillFacts): str = if (not(facts.paymentAllowed)) "Online payment is unavailable" else ""
```

### A later page changes the bill when it is being paid, nothing is due, or it shows a fee or an amount neither read before nor chosen

The website can say more on its next page. A payment scheduled there, automatic payments that are on, nothing due, a fee not read before, or a due day or a balance other than the one read before is a change to the bill, and what was read before no longer stands. The amount she chose, with its fee, is no change: the next page repeats it. An account to pay from that shows only later adds to the bill and changes nothing she was asked about.

```quint
pure def anotherAmount(held: Balance, shown: Balance, chosen: List[int]): bool =
  held.known and shown.known and shown.amount != held.amount and not(chosen.includes(shown.amount))
pure def anotherDueDay(held: int, shown: int): bool = held > 0 and shown > 0 and held != shown
pure def billMovedOn(held: BillFacts, shown: BillFacts, chosen: List[int]): bool =
  underWay(shown) or nothingDue(shown) or anotherDueDay(held.dueDay, shown.dueDay) or anotherAmount(held.statement, shown.statement, chosen) or
  anotherAmount(held.minimum, shown.minimum, chosen) or anotherAmount(held.current, shown.current, chosen) or
  (shown.fee.known and shown.fee.amount > 0 and shown.fee != held.fee)
pure def addsOnlyFunding(held: BillFacts, shown: BillFacts): bool =
  shown.funding.length() > 0 and shown.funding != held.funding and shown == { ...held, funding: shown.funding }
pure def lawAnAccountShownLaterDoesNotMoveTheBill(facts: BillFacts, funding: str): bool =
  val shown = { ...facts, funding: List(funding) }
  (not(underWay(facts)) and not(nothingDue(facts))) implies not(billMovedOn(facts, shown, List()))
```

### A payment fits a bill only when nothing is scheduled or settled, payment is allowed, and it is valid, in the bill's currency and from one of its funding methods

```quint
pure def payFits(facts: BillFacts, pay: T::Proposal): bool =
  not(facts.scheduled) and not(facts.nothingDue) and facts.paymentAllowed and T::validProposal(pay) and
  pay.currency == facts.currency and facts.funding.includes(pay.funding)
pure def lawAFittingPaymentKeepsTheBillRule(facts: BillFacts, pay: T::Proposal): bool =
  payFits(facts, pay) implies (T::validProposal(pay) and pay.currency == facts.currency and
    facts.funding.includes(pay.funding) and facts.paymentAllowed and not(facts.scheduled))
```

### Grace fills a bill's form with the chosen amount and day only

The fee, currency and funding method are read back from the form, never typed by Grace.

```quint
type FormFill = { amount: int, day: int }
pure def formFill(pay: T::Proposal): FormFill = { amount: pay.amount, day: pay.day }
```

### A payment is suggested only when the statement balance and the fee were observed and one funding method is offered

The suggestion is the statement balance, today, from the one funding method, with the observed fee. An unknown fee does not mean free, so it is never suggested over.

```quint
pure def defaultAvailable(facts: BillFacts, today: int): bool =
  facts.statement.known and facts.statement.amount > 0 and facts.fee.known and facts.fee.amount >= 0 and
  today > 0 and facts.funding.length() == 1
pure def suggestedPay(facts: BillFacts, today: int): T::Proposal =
  { amount: facts.statement.amount, fee: facts.fee.amount, currency: facts.currency, day: today,
    funding: facts.funding.nthOr(0, "") }
pure def lawAnUnknownFeeIsNeverSuggested(facts: BillFacts, today: int): bool =
  not(facts.fee.known) implies not(defaultAvailable(facts, today))
```

### The amounts offered are the statement balance and the minimum due that the page showed

Once Margaret has said the bill looks right, Grace offers the statement balance today or, when it is still ahead, on the due day, and the minimum due today when it is a different amount, each paid from an account the website itself offers. A balance that was not read is never offered, and a bill already being paid, with nothing due or that cannot be paid online offers nothing. She may always choose something else on the page. A fee the page does not state is said to be not shown, and is checked against the website's own review.

```quint
pure def owed(balance: Balance): bool = balance.known and balance.amount > 0
pure def payOn(facts: BillFacts, amount: int, funding: str, day: int): T::Proposal =
  { amount: amount, fee: if (facts.fee.known) facts.fee.amount else 0, currency: facts.currency, day: day, funding: funding }
pure def payChoices(facts: BillFacts, funding: str, today: int): List[T::Proposal] =
  if (not(payable(facts)) or underWay(facts) or nothingDue(facts) or today <= 0 or not(facts.funding.includes(funding))) List()
  else (if (owed(facts.statement)) List(payOn(facts, facts.statement.amount, funding, today)) else List())
    .concat(if (owed(facts.statement) and facts.dueDay > today) List(payOn(facts, facts.statement.amount, funding, facts.dueDay)) else List())
    .concat(if (owed(facts.minimum) and not(owed(facts.statement) and facts.statement.amount == facts.minimum.amount))
      List(payOn(facts, facts.minimum.amount, funding, today)) else List())
pure def lawEveryAmountOfferedFitsTheBill(facts: BillFacts, funding: str, today: int): bool =
  validBill(facts) implies payChoices(facts, funding, today).every(pay => payFits(facts, pay))
pure def lawABillBeingPaidOffersNoPayment(facts: BillFacts, funding: str, today: int): bool =
  (underWay(facts) or nothingDue(facts)) implies payChoices(facts, funding, today) == List()
pure val fundingValues = Set("bank-ref", "other-bank", "")
```

### Grace reads back a payment only when the website's own review shows exactly what she chose

The website's last page before a payment says how much, on which day and from which account, beside one button that sends it. When all three are there and each is what she chose, the tablet itself prepares the read-back from that page; Grace's agent cannot. When the page shows another amount, day, account or fee, it is not what she chose: there is no read-back, Grace points at no button that sends it, and she says what differs. Every sum of money on that page has to be one the tablet can place: what will be paid, a fee or charge under any name, an earlier payment, or a balance. When it cannot place one, or finds two different fees, there is no read-back and no ring either, and Grace asks her to check every amount on the page. She says no fee is shown only when that page itself shows none. When the page leaves one of the three out, keeps it in a box whose words the tablet is not given, or has two such buttons, nothing is guessed and there is no read-back.

```quint
type ReviewShown = { finalButtons: int, amounts: List[int], fee: Balance, unplaced: bool, days: List[int], accounts: List[str] }
type ReviewMatch = NoReviewShown | ReviewMatches | ReviewDiffers | ReviewUnclear
pure def differsFromChoice(pay: T::Proposal, reviewShown: ReviewShown): bool =
  reviewShown.amounts.some(a => a != pay.amount and a != pay.amount + pay.fee) or reviewShown.days.some(d => d != pay.day) or
  reviewShown.accounts.some(a => a != pay.funding) or (reviewShown.fee.known and reviewShown.fee.amount != pay.fee)
pure def reviewMatch(pay: T::Proposal, reviewShown: ReviewShown): ReviewMatch =
  if (reviewShown.finalButtons == 0) NoReviewShown
  else if (differsFromChoice(pay, reviewShown)) ReviewDiffers
  else if (reviewShown.unplaced) ReviewUnclear
  else if (reviewShown.finalButtons == 1 and reviewShown.amounts.length() > 0 and reviewShown.days.length() > 0 and
    reviewShown.accounts.length() > 0) ReviewMatches
  else NoReviewShown
pure def lawOnlyHerOwnChoiceIsReadBack(pay: T::Proposal, reviewShown: ReviewShown): bool =
  reviewMatch(pay, reviewShown) == ReviewMatches implies
    (reviewShown.amounts.every(a => a == pay.amount or a == pay.amount + pay.fee) and reviewShown.days.every(d => d == pay.day) and
      reviewShown.accounts.every(a => a == pay.funding) and reviewShown.finalButtons == 1)
pure def lawAPageThatLeavesOutADetailIsNotReadBack(pay: T::Proposal, reviewShown: ReviewShown): bool =
  (reviewShown.amounts == List() or reviewShown.days == List() or reviewShown.accounts == List()) implies
    reviewMatch(pay, reviewShown) != ReviewMatches
pure def lawMoneyThatCannotBePlacedIsNotReadBack(pay: T::Proposal, reviewShown: ReviewShown): bool =
  reviewShown.unplaced implies reviewMatch(pay, reviewShown) != ReviewMatches
pure val payValues = Set(
  { amount: 8420, fee: 0, currency: "USD", day: 1, funding: "bank-ref" }, { amount: 8420, fee: 25, currency: "USD", day: 1, funding: "bank-ref" },
  { amount: 2500, fee: 0, currency: "USD", day: 2, funding: "other-bank" }
)
pure val sampleReviewShown: ReviewShown = {
  finalButtons: 1, amounts: List(8420), fee: { known: false, amount: 0 }, unplaced: false, days: List(1), accounts: List("bank-ref")
}
pure val reviewShownValues = Set(
  sampleReviewShown, { ...sampleReviewShown, finalButtons: 0 }, { ...sampleReviewShown, finalButtons: 2 },
  { ...sampleReviewShown, amounts: List(8420, 2500) }, { ...sampleReviewShown, amounts: List() },
  { ...sampleReviewShown, days: List(2) }, { ...sampleReviewShown, days: List() },
  { ...sampleReviewShown, accounts: List("other-bank") }, { ...sampleReviewShown, accounts: List() },
  { ...sampleReviewShown, fee: { known: true, amount: 25 } }, { ...sampleReviewShown, unplaced: true }
)
```

### A page proves a payment only by saying so beside a number read from it, and a possible failure is not a failure

After Margaret's own tap, Grace reads the page for its result. It proves the payment when it says the payment went through and shows a confirmation number, and it says neither that the payment is still pending nor that it failed. The number is the one on the page: Grace never makes one up. It must be labelled as the confirmation, reference, receipt, order, booking or transaction number, so a help line's phone number, a date, an account number or an invoice number is never taken for it. A thank-you without a number proves nothing, so the result stays "not sure yet" and Grace says "The page says thank you, but I don't see a confirmation number."

A failure counts only when the page states it, such as "Your payment was declined". "We will email you if it is declined", "Your payment will be declined if the card has expired" and a line about the fee for declined payments are neither a failure nor a payment. When a page both states a failure and shows a payment with its number, Grace is not sure and says so. A page on another website, such as a payment company's receipt, counts only when it also shows the amount she agreed to, and it never proves a failure.

A page that still asks Margaret for a security code, or for an approval on her phone, proves neither that the payment went through nor that it is on its way, even beside a transaction number. "We sent a code to your phone" says nothing about the payment.

A page that lists several payments or orders, such as an account's payment history, proves nothing about this one: an older row may say "Paid" or "Declined" with its own number while this payment is still open. It lists several when it shows different statuses on lines of their own, different numbers under one label, or several rows of a date with an amount. A receipt with one confirmation number, one order number and several amounts is not a list.

A page that says the payment, transfer or approval is still being processed is recorded as pending, with or without a number. A scheduled payment and a booked visit are scheduled. A numbered order that the website is still working on, or that it says could still fail, is accepted and not completed. The same test reads the result of an order, a booking or a cancellation.

```quint
type PageProof = {
  saysDone: bool, saysThanks: bool, saysPending: bool, saysFailed: bool, onlyIf: bool,
  saysScheduled: bool, saysInWork: bool, reference: bool, sameAmount: bool, sameSite: bool,
  asksToVerify: bool, severalShown: bool
}
pure def failureStated(pageProof: PageProof): bool = pageProof.saysFailed and not(pageProof.onlyIf)
pure def provesPayment(pageProof: PageProof): bool =
  pageProof.saysDone and pageProof.reference and not(pageProof.saysPending) and not(failureStated(pageProof)) and
  (pageProof.sameSite or pageProof.sameAmount) and not(pageProof.asksToVerify) and not(pageProof.severalShown)
pure def provesFailure(pageProof: PageProof): bool =
  failureStated(pageProof) and pageProof.sameSite and not(pageProof.saysDone and pageProof.reference) and not(pageProof.severalShown)
pure def provesPending(pageProof: PageProof): bool =
  pageProof.saysPending and pageProof.sameSite and not(failureStated(pageProof)) and
  not(pageProof.asksToVerify) and not(pageProof.severalShown)
pure def thanksWithoutANumber(pageProof: PageProof): bool =
  pageProof.saysThanks and not(pageProof.reference) and not(failureStated(pageProof)) and not(pageProof.saysPending)
pure def pageOutcome(taskKind: T::TaskKind, pageProof: PageProof): CM::Outcome =
  if (provesFailure(pageProof)) CM::VerifiedFailure
  else if (provesPending(pageProof)) CM::Pending
  else if (not(provesPayment(pageProof))) CM::Unknown
  else if (taskKind == T::AppointmentBooking or pageProof.saysScheduled) CM::Scheduled
  else if (pageProof.onlyIf or pageProof.saysInWork) CM::Accepted
  else CM::Completed
pure val noNumberWords = "The page says thank you, but I don't see a confirmation number."
pure val receiptProof: PageProof = {
  saysDone: true, saysThanks: true, saysPending: false, saysFailed: false, onlyIf: false,
  saysScheduled: false, saysInWork: false, reference: true, sameAmount: true, sameSite: true,
  asksToVerify: false, severalShown: false
}
pure val pageProofValues = Set(
  receiptProof, { ...receiptProof, reference: false }, { ...receiptProof, saysPending: true },
  { ...receiptProof, saysFailed: true }, { ...receiptProof, saysFailed: true, onlyIf: true },
  { ...receiptProof, saysFailed: true, onlyIf: true, reference: false },
  { ...receiptProof, saysDone: false, saysThanks: false, saysFailed: true, reference: false },
  { ...receiptProof, sameSite: false }, { ...receiptProof, sameSite: false, sameAmount: false },
  { ...receiptProof, sameSite: false, saysFailed: true }, { ...receiptProof, sameAmount: false },
  { ...receiptProof, saysDone: false, saysThanks: false, reference: false },
  { ...receiptProof, saysScheduled: true }, { ...receiptProof, saysInWork: true },
  { ...receiptProof, saysInWork: true, reference: false },
  { ...receiptProof, saysDone: false, saysPending: true, reference: false },
  { ...receiptProof, saysPending: true, sameSite: false },
  { ...receiptProof, saysPending: true, saysFailed: true },
  { ...receiptProof, asksToVerify: true }, { ...receiptProof, asksToVerify: true, saysPending: true },
  { ...receiptProof, severalShown: true }, { ...receiptProof, severalShown: true, saysPending: true },
  { ...receiptProof, severalShown: true, saysDone: false, saysThanks: false, saysFailed: true, reference: false }
)
pure def lawWithoutANumberNothingIsPaid(pageProof: PageProof): bool =
  not(pageProof.reference) implies not(provesPayment(pageProof))
pure def lawAPageStillAskingToVerifyProvesNoPayment(pageProof: PageProof): bool =
  pageProof.asksToVerify implies (not(provesPayment(pageProof)) and not(provesPending(pageProof)))
pure def lawAListOfPaymentsProvesNothingAboutThisOne(pageProof: PageProof): bool =
  pageProof.severalShown implies
    (not(provesPayment(pageProof)) and not(provesPending(pageProof)) and not(provesFailure(pageProof)))
pure def lawAPossibleFailureIsNotAFailure(pageProof: PageProof): bool = pageProof.onlyIf implies not(provesFailure(pageProof))
pure def lawAnotherSiteProvesOnlyTheSameAmount(pageProof: PageProof): bool =
  not(pageProof.sameSite) implies (not(provesFailure(pageProof)) and (provesPayment(pageProof) implies pageProof.sameAmount))
pure def lawAPageNeverProvesBoth(pageProof: PageProof): bool = not(provesPayment(pageProof) and provesFailure(pageProof))
pure def lawAGoodResultNeedsItsNumber(taskKind: T::TaskKind, pageProof: PageProof): bool =
  CM::positiveOutcome(pageOutcome(taskKind, pageProof)) implies (pageProof.reference and pageProof.saysDone)
pure def lawMixedSignsStayNotSure(taskKind: T::TaskKind, pageProof: PageProof): bool =
  (failureStated(pageProof) and pageProof.saysDone and pageProof.reference) implies
    pageOutcome(taskKind, pageProof) == CM::Unknown
pure def lawAPendingPageIsNeverAGoodResult(taskKind: T::TaskKind, pageProof: PageProof): bool =
  pageProof.saysPending implies not(CM::positiveOutcome(pageOutcome(taskKind, pageProof)))
pure def lawWorkStillUnderWayIsNotCompleted(taskKind: T::TaskKind, pageProof: PageProof): bool =
  (pageProof.onlyIf or pageProof.saysInWork) implies pageOutcome(taskKind, pageProof) != CM::Completed
```
