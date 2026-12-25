lemma BillForms(bills: seq<KeptBill>, owner: string, billKey: string)
  ensures oneRecordEach(bills) == !(exists b :: b in bills && !(|ProofLib.Filter((other: KeptBill) => (other.key == b.key), bills)| == 1))
  ensures billAt(BillList(owner, bills), billKey) == (if ((0 <= 0) && (0 < |ProofLib.Filter((b: KeptBill) => (b.key == billKey), bills)|)) then ProofLib.Filter((b: KeptBill) => (b.key == billKey), bills)[0] else noBill)
{
}

lemma OneRecordMeansDistinct(bills: seq<KeptBill>)
  requires oneRecordEach(bills)
  ensures forall i, j :: 0 <= i < |bills| && 0 <= j < |bills| && i != j ==> bills[i].key != bills[j].key
{
  BillForms(bills, "", "");
  forall i, j | 0 <= i < |bills| && 0 <= j < |bills| && i != j
    ensures bills[i].key != bills[j].key
  {
    var b := bills[i];
    assert b in bills;
    assert |ProofLib.Filter((other: KeptBill) => (other.key == b.key), bills)| == 1;
    ProofLib.FilterCountOneIffUnique((other: KeptBill) => (other.key == b.key), bills, (x: KeptBill) => x.key, i);
  }
}

lemma DistinctMeansOneRecord(bills: seq<KeptBill>)
  requires forall i, j :: 0 <= i < |bills| && 0 <= j < |bills| && i != j ==> bills[i].key != bills[j].key
  ensures oneRecordEach(bills)
{
  BillForms(bills, "", "");
  forall b | b in bills
    ensures |ProofLib.Filter((other: KeptBill) => (other.key == b.key), bills)| == 1
  {
    var i :| 0 <= i < |bills| && bills[i] == b;
    ProofLib.FilterOne((other: KeptBill) => (other.key == b.key), bills, i);
  }
}

lemma BillAtIsKept(list: BillList, billKey: string)
  ensures billAt(list, billKey) == noBill || (billAt(list, billKey) in list.bills && billAt(list, billKey).key == billKey)
{
  BillForms(list.bills, list.owner, billKey);
  if 0 < |ProofLib.Filter((b: KeptBill) => (b.key == billKey), list.bills)| {
    ProofLib.FilterMember((b: KeptBill) => (b.key == billKey), list.bills, ProofLib.Filter((b: KeptBill) => (b.key == billKey), list.bills)[0]);
  }
}

lemma SameBillIsKept(list: BillList, mention: BillFound)
  ensures sameBillAs(list, mention) == noBill || sameBillAs(list, mention) in list.bills
{
  var same := ProofLib.Filter((b: KeptBill) => (billMatch(b, mention).SameBill?), list.bills);
  assert sameBillAs(list, mention) == (if ((0 <= 0) && (0 < |same|)) then same[0] else noBill);
  if 0 < |same| {
    ProofLib.FilterMember((b: KeptBill) => (billMatch(b, mention).SameBill?), list.bills, same[0]);
  }
}

lemma WithBillShape(bills: seq<KeptBill>, bill: KeptBill)
  ensures (exists b :: b in bills && b.key == bill.key) ==> (|withBill(bills, bill)| == |bills| &&
    forall i :: 0 <= i < |bills| ==> withBill(bills, bill)[i] == (if bills[i].key == bill.key then bill else bills[i]))
  ensures !(exists b :: b in bills && b.key == bill.key) ==> withBill(bills, bill) == bills + [bill]
  ensures forall b :: b in withBill(bills, bill) ==> b == bill || b in bills
{
}

lemma WithBillKeepsInv(list: BillList, bill: KeptBill)
  requires inv(list)
  requires wholeBill(bill)
  ensures inv(BillList(list.owner, withBill(list.bills, bill)))
{
  var after := withBill(list.bills, bill);
  WithBillShape(list.bills, bill);
  OneRecordMeansDistinct(list.bills);
  if exists b :: b in list.bills && b.key == bill.key {
    assert forall i :: 0 <= i < |list.bills| ==> after[i].key == list.bills[i].key;
  } else {
    assert forall i :: 0 <= i < |list.bills| ==> list.bills[i] in list.bills;
    assert forall i :: 0 <= i < |list.bills| ==> after[i] == list.bills[i];
    assert after[|list.bills|] == bill;
  }
  DistinctMeansOneRecord(after);
}

lemma ChangedBillKeepsInv(list: BillList, billKey: string, changed: KeptBill)
  requires inv(list) && billKey != "" && billAt(list, billKey).key == billKey
  requires changed.key == billKey && wholeBill(changed)
  ensures inv(BillList(list.owner, withBill(list.bills, changed)))
  ensures |withBill(list.bills, changed)| == |list.bills|
{
  BillAtIsKept(list, billKey);
  assert billAt(list, billKey) in list.bills;
  WithBillKeepsInv(list, changed);
  WithBillShape(list.bills, changed);
}

lemma openBills_ensures(list: BillList, owner: string, savedBills: seq<KeptBill>, by_: BillActor)
  ensures (inv(list) ==> canOpenBills(list, owner, savedBills, by_) ==> alwaysEveryBillIsWhole(openBills(list, owner, savedBills, by_)))
  ensures (inv(list) ==> canOpenBills(list, owner, savedBills, by_) ==> alwaysOneRecordForEachBill(openBills(list, owner, savedBills, by_)))
  ensures (inv(list) ==> canOpenBills(list, owner, savedBills, by_) ==> stepOnlyHerAnswerAddsABill(list, "openBills", openBills(list, owner, savedBills, by_)))
{
}

lemma answerBill_ensures(list: BillList, mention: BillFound, hers: bool, by_: BillActor)
  ensures (inv(list) ==> canAnswerBill(list, mention, hers, by_) ==> alwaysEveryBillIsWhole(answerBill(list, mention, hers, by_)))
  ensures (inv(list) ==> canAnswerBill(list, mention, hers, by_) ==> alwaysOneRecordForEachBill(answerBill(list, mention, hers, by_)))
  ensures (inv(list) ==> canAnswerBill(list, mention, hers, by_) ==> stepOnlyHerAnswerAddsABill(list, "answerBill", answerBill(list, mention, hers, by_)))
{
  if inv(list) && canAnswerBill(list, mention, hers, by_) {
    SameBillIsKept(list, mention);
    WithBillKeepsInv(list, billFrom(sameBillAs(list, mention), mention, hers));
  }
}

lemma recordResult_ensures(list: BillList, billKey: string, dueDay: int, result: app__commitment_Outcome, reference: string, by_: BillActor)
  ensures (inv(list) ==> canRecordResult(list, billKey, dueDay, result, reference, by_) ==> alwaysEveryBillIsWhole(recordResult(list, billKey, dueDay, result, reference, by_)))
  ensures (inv(list) ==> canRecordResult(list, billKey, dueDay, result, reference, by_) ==> alwaysOneRecordForEachBill(recordResult(list, billKey, dueDay, result, reference, by_)))
  ensures (inv(list) ==> canRecordResult(list, billKey, dueDay, result, reference, by_) ==> stepOnlyHerAnswerAddsABill(list, "recordResult", recordResult(list, billKey, dueDay, result, reference, by_)))
{
  if inv(list) && canRecordResult(list, billKey, dueDay, result, reference, by_) {
    BillAtIsKept(list, billKey);
    ChangedBillKeepsInv(list, billKey, billAt(list, billKey).(result := result, reference := reference));
  }
}

lemma sayPaid_ensures(list: BillList, billKey: string, by_: BillActor)
  ensures (inv(list) ==> canSayPaid(list, billKey, by_) ==> alwaysEveryBillIsWhole(sayPaid(list, billKey, by_)))
  ensures (inv(list) ==> canSayPaid(list, billKey, by_) ==> alwaysOneRecordForEachBill(sayPaid(list, billKey, by_)))
  ensures (inv(list) ==> canSayPaid(list, billKey, by_) ==> stepOnlyHerAnswerAddsABill(list, "sayPaid", sayPaid(list, billKey, by_)))
{
  if inv(list) && canSayPaid(list, billKey, by_) {
    BillAtIsKept(list, billKey);
    ChangedBillKeepsInv(list, billKey, billAt(list, billKey).(saidPaid := true));
  }
}

lemma keepReminder_ensures(list: BillList, billKey: string, reminder: string, today: int, by_: BillActor)
  ensures (inv(list) ==> canKeepReminder(list, billKey, reminder, today, by_) ==> alwaysEveryBillIsWhole(keepReminder(list, billKey, reminder, today, by_)))
  ensures (inv(list) ==> canKeepReminder(list, billKey, reminder, today, by_) ==> alwaysOneRecordForEachBill(keepReminder(list, billKey, reminder, today, by_)))
  ensures (inv(list) ==> canKeepReminder(list, billKey, reminder, today, by_) ==> stepOnlyHerAnswerAddsABill(list, "keepReminder", keepReminder(list, billKey, reminder, today, by_)))
{
  if inv(list) && canKeepReminder(list, billKey, reminder, today, by_) {
    BillAtIsKept(list, billKey);
    ChangedBillKeepsInv(list, billKey, billAt(list, billKey).(reminder := reminder));
  }
}

lemma dropReminder_ensures(list: BillList, billKey: string, by_: BillActor)
  ensures (inv(list) ==> canDropReminder(list, billKey, by_) ==> alwaysEveryBillIsWhole(dropReminder(list, billKey, by_)))
  ensures (inv(list) ==> canDropReminder(list, billKey, by_) ==> alwaysOneRecordForEachBill(dropReminder(list, billKey, by_)))
  ensures (inv(list) ==> canDropReminder(list, billKey, by_) ==> stepOnlyHerAnswerAddsABill(list, "dropReminder", dropReminder(list, billKey, by_)))
{
  if inv(list) && canDropReminder(list, billKey, by_) {
    BillAtIsKept(list, billKey);
    ChangedBillKeepsInv(list, billKey, billAt(list, billKey).(reminder := ""));
  }
}
