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
  if exists b :: b in ds.orders && b.id == orderId && b.phase.AwaitingCoSign? && b.revision == rev && b.coSignNeeded {
    var b :| b in ds.orders && b.id == orderId && b.phase.AwaitingCoSign? && b.revision == rev && b.coSignNeeded;
    var i :| 0 <= i < |ds.orders| && ds.orders[i] == b;
    assert after.orders[i].id == orderId;
    assert orderSheetOf(after.orders[i]).WaitingForHerTap?;
    assert after.orders[i] in after.orders;
  }
}
