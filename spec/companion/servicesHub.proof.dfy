lemma lawApprovingAnOrderNeverChecksItOut_ensures(ds: concierge__groceryAndErrands_Deliveries, orderId: string, rev: int)
  ensures (lawApprovingAnOrderNeverChecksItOut(ds, orderId, rev) == true)
{
  var after := concierge__groceryAndErrands_approveGroceryCart(ds, orderId, rev, concierge__groceryAndErrands_GroceryActor.PrimaryCaregiver);
  assert |after.orders| == |ds.orders|;
  forall o | o in after.orders
    ensures !(concierge__groceryAndErrands_isTappedPhase(o.phase)) || (exists b :: b in ds.orders && ((b.id == o.id) && (b.phase == o.phase)))
  {
    var i :| 0 <= i < |after.orders| && after.orders[i] == o;
    assert ds.orders[i] in ds.orders;
  }
  if exists b :: b in ds.orders && b.id == orderId && !concierge__groceryAndErrands_isMealMeChannel(b.channel) && b.phase.AwaitingCoSign? && b.revision == rev && b.coSignNeeded && concierge__groceryAndErrands_quoteStillValid(b, ds.clock) {
    var b :| b in ds.orders && b.id == orderId && !concierge__groceryAndErrands_isMealMeChannel(b.channel) && b.phase.AwaitingCoSign? && b.revision == rev && b.coSignNeeded && concierge__groceryAndErrands_quoteStillValid(b, ds.clock);
    var i :| 0 <= i < |ds.orders| && ds.orders[i] == b;
    assert after.orders[i].id == orderId;
    assert orderSheetOf(after.orders[i]).WaitingForHerTap?;
    assert after.orders[i] in after.orders;
  }
}

lemma lawApprovingAMealMeOrderSubmitsLocked_ensures(ds: concierge__groceryAndErrands_Deliveries, orderId: string, rev: int, quoteHash: string, idempotencyKey: string)
  ensures (lawApprovingAMealMeOrderSubmitsLocked(ds, orderId, rev, quoteHash, idempotencyKey) == true)
{
  if quoteHash != "" && idempotencyKey != "" && (exists b :: b in ds.orders && b.id == orderId && concierge__groceryAndErrands_isMealMeChannel(b.channel) && b.phase.AwaitingCoSign? && b.coSignNeeded && b.revision == rev && b.quoteHash == quoteHash && concierge__groceryAndErrands_quoteStillValid(b, ds.clock) && !b.uncertainLocked) {
    var after := concierge__groceryAndErrands_approveMealMeOrder(ds, orderId, rev, quoteHash, idempotencyKey, concierge__groceryAndErrands_GroceryActor.PrimaryCaregiver);
    var b :| b in ds.orders && b.id == orderId && concierge__groceryAndErrands_isMealMeChannel(b.channel) && b.phase.AwaitingCoSign? && b.coSignNeeded && b.revision == rev && b.quoteHash == quoteHash && concierge__groceryAndErrands_quoteStillValid(b, ds.clock) && !b.uncertainLocked;
    var i :| 0 <= i < |ds.orders| && ds.orders[i] == b;
    assert after.orders[i].id == orderId;
    assert after.orders[i].phase.Submitting?;
    assert after.orders[i].uncertainLocked;
    assert after.orders[i].approvedQuoteHash == quoteHash;
    assert orderSheetOf(after.orders[i]).Sending?;
    assert after.orders[i] in after.orders;
  }
}
