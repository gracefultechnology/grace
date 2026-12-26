# My bills

The one list on her tablet of the bills she said are hers, whether an email or the
company's own website told Grace about each. It keeps the company,
its website, the last four digits of the account, the due day, the amount when it
was read, her answer, her reminder and how the payment ended. It never keeps an
email's words or a whole account number. What a bill's own amounts mean is the
[bill kind's](./billKind.md), how a payment ends is the
[commitment's](./commitment.md), and her reminders are the
[calendar's](./calendar.md).

## Story: Grace keeps one record of each of my bills

> As Margaret, I want Grace to remember each bill once, even when three emails
> and the website all mention it, so that I never pay it twice and Grace can
> tell me whether I paid the electric bill.

### Two mentions are the same bill only when the website, the account and the due day all agree

A bill is known by the company's own website, the last digits of the account and
the day it is due. When all three are shown and agree, two mentions are one bill:
the reminder that comes a week after the bill joins it, and next month's bill does
not. A different website, account or due day is a different bill. When one of them
is not shown, it may be the same bill, and Grace never treats that as the same:
she keeps it apart and says so. An amount is never what makes two bills one.

```quint
import billKind as BK from "./billKind"
import commitment as CM from "./commitment"

type BillFound = { ref: str, payee: str, site: str, account: str, dueDay: int, amount: BK::Balance, paysItself: bool }
type KeptBill = {
  key: str, sources: List[str], payee: str, site: str, account: str, dueDay: int, amount: BK::Balance, amountsDiffer: bool, paysItself: bool,
  hers: bool, reminder: str, result: CM::Outcome, reference: str, saidPaid: bool
}
type BillMatch = SameBill | MaybeSameBill | OtherBill
pure def billMatch(kept: KeptBill, mention: BillFound): BillMatch =
  if (kept.sources.includes(mention.ref)) SameBill
  else if (kept.site != mention.site or
    (kept.account != "" and mention.account != "" and kept.account != mention.account) or
    (kept.dueDay > 0 and mention.dueDay > 0 and kept.dueDay != mention.dueDay)) OtherBill
  else if (kept.account != "" and mention.account != "" and kept.dueDay > 0 and mention.dueDay > 0) SameBill
  else MaybeSameBill
pure def lawAnotherWebsiteIsAnotherBill(kept: KeptBill, mention: BillFound): bool =
  (kept.site != mention.site and not(kept.sources.includes(mention.ref))) implies billMatch(kept, mention) == OtherBill
pure def lawNextMonthIsAnotherBill(kept: KeptBill, mention: BillFound): bool =
  (kept.dueDay > 0 and mention.dueDay > 0 and kept.dueDay != mention.dueDay and not(kept.sources.includes(mention.ref))) implies
    billMatch(kept, mention) == OtherBill
pure def lawAnUnshownAccountIsNeverTheSameBill(kept: KeptBill, mention: BillFound): bool =
  ((kept.account == "" or mention.account == "") and not(kept.sources.includes(mention.ref))) implies
    billMatch(kept, mention) != SameBill
```

### A bill is kept only on her own answer, and each bill once

Nothing is written down when Grace only sees a bill. Her Yes to "Is this your
bill?" keeps it as hers; her Not now keeps that answer for that one email, so
Grace does not ask about it again. A second mention of the same bill joins the
one already kept. If the two show different amounts, neither is kept, because
the website has the right one, and no later mention brings an amount back. The list belongs to the person signed in when she
answered; another account on the tablet sees its own, and an account the tablet
[could not read](./setup.md) leaves the open list as it is.

Until the tablet has read the list, no question about a bill is asked and nothing
is kept. A saved list that cannot be read whole is left as it is, and nothing is
kept in its place. The tablet reads it again when she opens Grace or goes to
another place on the tablet.

```quint
type BillActor = BillPerson | BillHost
type BillList = { owner: str, bills: List[KeptBill] }
pure val initial: BillList = { owner: "", bills: List() }
pure def billsAreRead(list: BillList): bool = list.owner != ""
pure val unreadAmount: BK::Balance = { known: false, amount: 0 }
pure val noBill: KeptBill = {
  key: "", sources: List(), payee: "", site: "", account: "", dueDay: 0, amount: unreadAmount, amountsDiffer: false, paysItself: false,
  hers: false, reminder: "", result: CM::NotSubmitted, reference: "", saidPaid: false
}
pure def billAt(list: BillList, billKey: str): KeptBill = list.bills.select(b => b.key == billKey).nthOr(0, noBill)
pure def sameBillAs(list: BillList, mention: BillFound): KeptBill =
  list.bills.select(b => billMatch(b, mention) == SameBill).nthOr(0, noBill)
pure def alikeBills(list: BillList, mention: BillFound): List[KeptBill] =
  list.bills.select(b => b.hers and billMatch(b, mention) == MaybeSameBill)
pure def amountsDisagree(kept: KeptBill, mentioned: BK::Balance): bool =
  kept.amountsDiffer or (kept.amount.known and mentioned.known and kept.amount.amount != mentioned.amount)
pure def agreedAmount(kept: KeptBill, mentioned: BK::Balance): BK::Balance =
  if (amountsDisagree(kept, mentioned)) unreadAmount
  else if (kept.amount.known) kept.amount
  else mentioned
pure def billFrom(kept: KeptBill, mention: BillFound, hers: bool): KeptBill =
  if (kept.key == "") {
    ...noBill, key: mention.ref, sources: List(mention.ref), payee: mention.payee, site: mention.site, account: mention.account,
    dueDay: mention.dueDay, amount: mention.amount, paysItself: mention.paysItself, hers: hers
  } else {
    ...kept, sources: if (kept.sources.includes(mention.ref)) kept.sources else kept.sources.append(mention.ref),
    amount: agreedAmount(kept, mention.amount), amountsDiffer: amountsDisagree(kept, mention.amount), paysItself: kept.paysItself or mention.paysItself,
    hers: kept.hers or hers, reminder: if (mention.paysItself) "" else kept.reminder
  }
pure def withBill(bills: List[KeptBill], bill: KeptBill): List[KeptBill] =
  if (bills.some(b => b.key == bill.key)) bills.listMap(b => if (b.key == bill.key) bill else b)
  else bills.append(bill)
pure def wholeBill(b: KeptBill): bool =
  b.key != "" and b.site != "" and b.dueDay >= 0 and (b.reminder != "" implies (b.hers and not(b.paysItself))) and
  (b.saidPaid implies b.hers) and (b.result != CM::NotSubmitted implies b.hers) and
  (b.amountsDiffer implies not(b.amount.known))
pure def oneRecordEach(bills: List[KeptBill]): bool =
  bills.every(b => bills.select(other => other.key == b.key).length() == 1)
pure def canOpenBills(list: BillList, owner: str, savedBills: List[KeptBill], by: BillActor): bool =
  by == BillHost and savedBills.every(b => wholeBill(b)) and oneRecordEach(savedBills)
pure def openBills(list: BillList, owner: str, savedBills: List[KeptBill], by: BillActor): BillList =
  { owner: owner, bills: savedBills }
pure def canAnswerBill(list: BillList, mention: BillFound, hers: bool, by: BillActor): bool =
  by == BillPerson and list.owner != "" and mention.ref != "" and mention.site != "" and mention.dueDay >= 0
pure def answerBill(list: BillList, mention: BillFound, hers: bool, by: BillActor): BillList =
  { ...list, bills: withBill(list.bills, billFrom(sameBillAs(list, mention), mention, hers)) }
pure def alwaysEveryBillIsWhole(list: BillList): bool = list.bills.every(b => wholeBill(b))
pure def alwaysOneRecordForEachBill(list: BillList): bool = oneRecordEach(list.bills)
pure def stepOnlyHerAnswerAddsABill(before: BillList, via: str, after: BillList): bool =
  (after.bills.length() != before.bills.length()) implies (via == "answerBill" or via == "openBills")
pure def lawGraceNeverAnswersForHer(list: BillList, mention: BillFound, hers: bool): bool =
  not(canAnswerBill(list, mention, hers, BillHost))
pure def lawDifferentAmountsKeepNeither(kept: KeptBill, mention: BillFound, hers: bool): bool =
  (kept.key != "" and kept.amount.known and mention.amount.known and kept.amount.amount != mention.amount.amount) implies
    not(billFrom(kept, mention, hers).amount.known)
pure def lawNoLaterMentionBringsAnAmountBack(kept: KeptBill, mention: BillFound, hers: bool): bool =
  (kept.key != "" and kept.amountsDiffer) implies
    (billFrom(kept, mention, hers).amountsDiffer and not(billFrom(kept, mention, hers).amount.known))
```

### The website says how a payment ended, and her own word is kept apart as hers

When Grace saw the company's website say how a payment ended, the bill keeps that
result and its number. A result never goes back to nothing sent, and it is never
recorded on a bill with another due day. When she says
"I paid it", the bill keeps that as her word and leaves the website's result as it
was, so Grace says "You told me you paid it", never that the company has it.

```quint
pure def canRecordResult(list: BillList, billKey: str, dueDay: int, result: CM::Outcome, reference: str, by: BillActor): bool =
  by == BillHost and billKey != "" and billAt(list, billKey).key == billKey and billAt(list, billKey).hers and result != CM::NotSubmitted and
  not(BK::anotherDueDay(billAt(list, billKey).dueDay, dueDay))
pure def recordResult(list: BillList, billKey: str, dueDay: int, result: CM::Outcome, reference: str, by: BillActor): BillList =
  { ...list, bills: withBill(list.bills, { ...billAt(list, billKey), result: result, reference: reference }) }
pure def canSayPaid(list: BillList, billKey: str, by: BillActor): bool =
  by == BillPerson and billKey != "" and billAt(list, billKey).key == billKey and billAt(list, billKey).hers and not(billAt(list, billKey).saidPaid)
pure def sayPaid(list: BillList, billKey: str, by: BillActor): BillList =
  { ...list, bills: withBill(list.bills, { ...billAt(list, billKey), saidPaid: true }) }
type PayAnswer = PaidOnRecord | PaidInHerWords | PaymentOnItsWay | PaymentNotSure | PaymentFailed | NoPaymentKnown
pure def payAnswer(kept: KeptBill): PayAnswer =
  if (kept.result == CM::Completed or kept.result == CM::Accepted) PaidOnRecord
  else if (kept.result == CM::Pending or kept.result == CM::Scheduled) PaymentOnItsWay
  else if (kept.saidPaid) PaidInHerWords
  else if (kept.result == CM::Unknown) PaymentNotSure
  else if (kept.result == CM::VerifiedFailure or kept.result == CM::Returned) PaymentFailed
  else NoPaymentKnown
pure def mayBePaid(kept: KeptBill): bool =
  val answer = payAnswer(kept)
  answer != NoPaymentKnown and answer != PaymentFailed
pure def lawHerWordIsNeverTheWebsites(kept: KeptBill): bool =
  payAnswer(kept) == PaidOnRecord implies (kept.result == CM::Completed or kept.result == CM::Accepted)
pure def lawAResultStaysOffABillWithAnotherDueDay(list: BillList, billKey: str, dueDay: int, reference: str): bool =
  BK::anotherDueDay(billAt(list, billKey).dueDay, dueDay) implies not(canRecordResult(list, billKey, dueDay, CM::Completed, reference, BillHost))
pure def lawOnlySheSaysSheHasPaid(list: BillList, billKey: str): bool = not(canSayPaid(list, billKey, BillHost))
```

### Grace says she has no record of a bill only when she was told every bill

Grace is told the bills of hers that matter for the answer first: those of a
company she just named, then those not paid yet, then the latest. When some are
left out, Grace is told so. She then never says there is no record of a bill, and
asks which company and which month it was. While the list is not read, Grace is
told that she could not look at the bills, so she says that, and not that there
is no record.

```quint
pure def tellsEveryBill(billsKept: int, billsTold: int): bool = billsTold >= billsKept
pure def mayDenyABill(list: BillList, billsKept: int, billsTold: int): bool =
  billsAreRead(list) and tellsEveryBill(billsKept, billsTold)
pure def lawALeftOutBillIsNeverDenied(billsKept: int, billsTold: int): bool =
  billsTold < billsKept implies not(tellsEveryBill(billsKept, billsTold))
pure def lawNoBillIsDeniedBeforeTheListIsRead(list: BillList, billsKept: int, billsTold: int): bool =
  mayDenyABill(list, billsKept, billsTold) implies list.owner != ""
pure val billsKeptValues = Set(0, 12, 13, 40)
pure val billsToldValues = Set(0, 12, 30)
```

### A bill she checked on the company's website is kept too, so its payment is remembered

When she is on the company's website and says "Yes, that's right" to what its bill
page shows, that bill is hers and joins the same list, if the page showed the day
it is due. An email about that bill then finds it there, with how its payment
ended. Without a due day nothing is kept, because no later bill could be told from
it. A bill already kept stays as it was, except that two amounts that differ leave
neither. When she asked for help with one bill and the website shows the bill of
another month, that is another bill: it is kept beside the first with its own due
day, and what she chooses, pays and hears belongs to it, not to the first.

```quint
pure def billOf(list: BillList, ref: str): KeptBill = list.bills.select(b => b.sources.includes(ref)).nthOr(0, noBill)
pure def keepsWebsiteBill(list: BillList, mention: BillFound): bool =
  val kept = billOf(list, mention.ref)
  mention.dueDay > 0 and
    (kept.key == "" or
      (kept.dueDay == mention.dueDay and kept.amount.known and mention.amount.known and kept.amount.amount != mention.amount.amount))
pure def lawAWebsiteBillNeedsItsDueDay(list: BillList, mention: BillFound): bool =
  mention.dueDay == 0 implies not(keepsWebsiteBill(list, mention))
```

## Story: See a bill that came by email, and say if it is mine

> As Margaret, I want an email that is really a bill to say so in one line, with
> the amount and the day it is due, and to ask me if it is mine, so that Grace can
> help me with it and a cheat's email never gets that help.

### An email is only read, never obeyed: what it says cannot choose where, whom or how much she pays

Under the open email Grace shows who sent it, the amount and the due day. Each of
the two is shown only when the email gives exactly one, else that line is left
out. Yes keeps the bill as hers and starts nothing. A bill that takes itself from
her account says "This one is paid automatically" and is never offered for payment
or a reminder. A receipt shows nothing. Not now takes the question away for that
email.

An email whose sender check failed, that Gmail put in Spam, or whose website is
one or two letters away from a company she uses shows only a caution: "This may
not be a real bill. Don't pay it from this email." No question and no button.
When the sender could not be checked, Grace says so beside the question, and when
it may be the same as another bill of hers, she says that too.
The check is read only from the verdict the mail service itself gives. An address,
a note or quoted words inside its answer that look like a passed check count for
nothing, and two verdicts or one that is not clear count as not checked.

```quint
type SenderCheck = SenderPassed | SenderFailed | SenderNotChecked
type BillEmail = { isBill: bool, saysPaid: bool, spam: bool, sender: SenderCheck, lookalike: bool, mention: BillFound }
type BillOffered = NothingOffered | CautionOnly | PaysItself | AskIfHers | HerBill | LookFirst
pure def billOffered(list: BillList, mail: BillEmail): BillOffered =
  val kept = sameBillAs(list, mail.mention)
  val alikeIsPaid = alikeBills(list, mail.mention).some(b => mayBePaid(b))
  if (not(mail.isBill) or mail.mention.site == "") NothingOffered
  else if (mail.spam or mail.sender == SenderFailed or mail.lookalike) CautionOnly
  else if (mail.saysPaid) NothingOffered
  else if (mail.mention.paysItself or kept.paysItself) PaysItself
  else if (not(billsAreRead(list))) NothingOffered
  else if (kept.key != "") {
    if (mayBePaid(kept) or (kept.hers and alikeIsPaid)) LookFirst
    else if (kept.hers) HerBill
    else if (kept.sources.includes(mail.mention.ref)) NothingOffered
    else AskIfHers
  }
  else if (alikeIsPaid) LookFirst
  else AskIfHers
pure def shownAmount(list: BillList, mention: BillFound): BK::Balance = agreedAmount(sameBillAs(list, mention), mention.amount)
pure def lawADoubtfulEmailOnlyWarns(list: BillList, mail: BillEmail): bool =
  (mail.isBill and mail.mention.site != "" and (mail.spam or mail.sender == SenderFailed or mail.lookalike)) implies
    billOffered(list, mail) == CautionOnly
pure def lawNoBillIsAskedAboutBeforeTheListIsRead(list: BillList, mail: BillEmail): bool =
  list.owner == "" implies Set(NothingOffered, CautionOnly, PaysItself).contains(billOffered(list, mail))
pure def lawAnEmailAloneNeverMakesABillHers(list: BillList, mail: BillEmail): bool =
  billOffered(list, mail) == HerBill implies sameBillAs(list, mail.mention).hers
```

### Help me pay opens an address from her own Home shortcuts, never one from the email

On a bill she said is hers, Help me pay this bill opens the company's website from
a shortcut on her Home, and only when its registered domain
is the sender's. When Grace's window is closed, the same tap opens it small, so
Grace takes her to the website from there. When Grace's service is out of reach,
the tap opens the website itself. While Grace is on her way the button waits. When the website can't be opened,
Grace says so under the bill: "Grace couldn't open the website. Try again." The email's own link is never opened by it. When she has none,
there is no button: Grace shows the website the email came from and says "To pay,
ask me to open the company by its name." A bill that is paid, on its way or not sure
yet has no button either. It says what Grace knows and tells her to look at the
company's website first, and so does an email that may be that same bill.

```quint
pure def offersHelpWithBill(list: BillList, mail: BillEmail, hasHerAddress: bool): bool =
  billOffered(list, mail) == HerBill and hasHerAddress
pure def lawNoHelpWithoutHerOwnAddress(list: BillList, mail: BillEmail): bool = not(offersHelpWithBill(list, mail, false))
pure def lawNoSecondPaymentIsOffered(list: BillList, mail: BillEmail, hasHerAddress: bool): bool =
  (mayBePaid(sameBillAs(list, mail.mention)) or alikeBills(list, mail.mention).some(b => mayBePaid(b))) implies
    not(offersHelpWithBill(list, mail, hasHerAddress))
```

## Story: Remind me before my bill is due

> As Margaret, I want to tap Remind me on a bill that is mine and hear about it a
> few days before it is due, and no more once it is paid.

### A reminder comes three days before, once, only on her tap, and ends when the bill is paid

A bill of hers with a due day still ahead offers "Remind me 3 days before", or
"Remind me on the day" when it is due within three days. Her tap adds one ordinary reminder at 9:00
am, which she can change or delete under Reminders like any other, and
nobody in the family is told. A bill has one reminder at most. A bill that is
paid, on its way, not sure yet, or that takes itself has no offer, and when a
payment is recorded or she says she paid it, its reminder is taken away.

```quint
pure val daysBefore: int = 3
pure def billReminderDay(dueDay: int, today: int): int = if (dueDay - daysBefore > today) dueDay - daysBefore else dueDay
pure def offersBillReminder(kept: KeptBill, today: int): bool =
  kept.key != "" and kept.hers and not(kept.paysItself) and kept.reminder == "" and not(mayBePaid(kept)) and kept.dueDay > today
pure def canKeepReminder(list: BillList, billKey: str, reminder: str, today: int, by: BillActor): bool =
  by == BillPerson and reminder != "" and billKey != "" and billAt(list, billKey).key == billKey and offersBillReminder(billAt(list, billKey), today)
pure def keepReminder(list: BillList, billKey: str, reminder: str, today: int, by: BillActor): BillList =
  { ...list, bills: withBill(list.bills, { ...billAt(list, billKey), reminder: reminder }) }
pure def canDropReminder(list: BillList, billKey: str, by: BillActor): bool =
  by == BillHost and billKey != "" and billAt(list, billKey).key == billKey and billAt(list, billKey).reminder != ""
pure def dropReminder(list: BillList, billKey: str, by: BillActor): BillList =
  { ...list, bills: withBill(list.bills, { ...billAt(list, billKey), reminder: "" }) }
pure def reminderIsOver(kept: KeptBill): bool = kept.reminder != "" and mayBePaid(kept)
pure def lawAReminderNeverComesAfterTheDueDay(dueDay: int, today: int): bool =
  dueDay > today implies (billReminderDay(dueDay, today) > today and billReminderDay(dueDay, today) <= dueDay)
pure def lawAPaidBillIsNotReminded(kept: KeptBill, today: int): bool = mayBePaid(kept) implies not(offersBillReminder(kept, today))
pure def lawOnlyHerTapAddsAReminder(list: BillList, billKey: str, reminder: str, today: int): bool =
  not(canKeepReminder(list, billKey, reminder, today, BillHost))
```

### Bills are kept, joined, reminded, paid and told apart

```quint
pure def sometimesABillIsHers(list: BillList): bool = list.bills.some(b => b.hers)
pure def sometimesABillIsReminded(list: BillList): bool = list.bills.some(b => b.reminder != "")
pure def sometimesTwoMentionsAreOneBill(list: BillList): bool = list.bills.some(b => b.sources.length() > 1)
pure def sometimesAPaymentIsRecorded(list: BillList): bool = list.bills.some(b => payAnswer(b) == PaidOnRecord)
pure def sometimesSheSaysItIsPaid(list: BillList): bool = list.bills.some(b => payAnswer(b) == PaidInHerWords)
pure val weight_answerBill = 6
pure val weight_keepReminder = 3
pure val weight_recordResult = 2
pure val weight_sayPaid = 2
pure val weight_openBills = 1
pure val waterMention: BillFound = {
  ref: "mail-1", payee: "City Water", site: "citywater.example", account: "4417", dueDay: 40, amount: { known: true, amount: 6420 }, paysItself: false
}
pure val waterBill: KeptBill = billFrom(noBill, waterMention, true)
pure val mentionValues = Set(waterMention, { ...waterMention, ref: "mail-2" }, { ...waterMention, ref: "mail-3", dueDay: 70 },
  { ...waterMention, ref: "mail-4", account: "", amount: { known: false, amount: 0 } }, { ...waterMention, ref: "mail-5", amount: { known: true, amount: 7000 } },
  { ...waterMention, ref: "mail-6", site: "power.example", account: "", dueDay: 0, paysItself: true }, { ...waterMention, ref: "walkthrough-1", account: "" }, { ...waterMention, ref: "", site: "" })
pure val keptValues = Set(noBill, waterBill, { ...waterBill, hers: false }, { ...waterBill, reminder: "reminder-1" },
  { ...waterBill, result: CM::Completed, reference: "WP-1" }, { ...waterBill, result: CM::Unknown }, { ...waterBill, saidPaid: true },
  { ...waterBill, account: "" }, { ...waterBill, dueDay: 0 }, { ...waterBill, paysItself: true }, { ...waterBill, result: CM::Returned },
  { ...waterBill, amount: unreadAmount, amountsDiffer: true })
pure val savedBillsValues = Set(List(), List(waterBill), List(waterBill, billFrom(noBill, { ...waterMention, ref: "mail-3", dueDay: 70 }, true)),
  List(waterBill, waterBill), List(noBill))
pure val listValues = Set(initial, { owner: "margaret", bills: List() }, { owner: "margaret", bills: List(waterBill) },
  { owner: "margaret", bills: List({ ...waterBill, result: CM::Completed, reference: "WP-1" }) },
  { owner: "margaret", bills: List(waterBill, { ...waterBill, key: "walkthrough-1", sources: List("walkthrough-1"), account: "", result: CM::Completed, reference: "WP-1" }) },
  { owner: "margaret", bills: List({ ...waterBill, hers: false }) }, { owner: "margaret", bills: List({ ...waterBill, account: "", saidPaid: true }) })
pure val mailValues = {
  val email = { isBill: true, saysPaid: false, spam: false, sender: SenderPassed, lookalike: false, mention: waterMention }
  Set(email, { ...email, isBill: false }, { ...email, saysPaid: true }, { ...email, spam: true }, { ...email, sender: SenderFailed },
    { ...email, sender: SenderNotChecked }, { ...email, lookalike: true }, { ...email, mention: { ...waterMention, paysItself: true } },
    { ...email, mention: { ...waterMention, ref: "mail-2" } })
}
pure val billKeyValues = Set("mail-1", "mail-2", "mail-3", "missing")
pure val ownerValues = Set("margaret", "walter", "")
pure val todayValues = Set(0, 36, 38, 40, 41)
pure val dueDayValues = Set(0, 37, 40, 70)
pure val reminderValues = Set("", "reminder-1")
pure val referenceValues = Set("", "WP-1")
```
