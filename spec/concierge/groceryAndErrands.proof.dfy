lemma changeCart_ensures(d: Deliveries, id: string, itemCount: int, totalCents: int, restricted: bool, by_: GroceryActor)
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysPositiveSpendCapAndValidCounts(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysCartIsSound(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysOnlyATapPlaces(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysConfirmedOrderHasReceipt(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(changeCart(d, id, itemCount, totalCents, restricted, by_)))
{
  if inv(d) && canChangeCart(d, id, itemCount, totalCents, restricted, by_) {
    var a := changeCart(d, id, itemCount, totalCents, restricted, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma submitGroceryCart_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysCartIsSound(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysOnlyATapPlaces(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(submitGroceryCart(d, id, by_)))
{
  if inv(d) && canSubmitGroceryCart(d, id, by_) {
    var a := submitGroceryCart(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma confirmGroceryOrder_ensures(d: Deliveries, id: string, receiptRef: string, windowEnd: int, by_: GroceryActor)
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysPositiveSpendCapAndValidCounts(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysCartIsSound(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysOnlyATapPlaces(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysConfirmedOrderHasReceipt(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(confirmGroceryOrder(d, id, receiptRef, windowEnd, by_)))
{
  if inv(d) && canConfirmGroceryOrder(d, id, receiptRef, windowEnd, by_) {
    var a := confirmGroceryOrder(d, id, receiptRef, windowEnd, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma observeOnTheWay_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeOnTheWay(d, id, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysCartIsSound(observeOnTheWay(d, id, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysOnlyATapPlaces(observeOnTheWay(d, id, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(observeOnTheWay(d, id, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeOnTheWay(d, id, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeOnTheWay(d, id, by_)))
{
  if inv(d) && canObserveOnTheWay(d, id, by_) {
    var a := observeOnTheWay(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma observeDelivered_ensures(d: Deliveries, id: string, missingItems: int, by_: GroceryActor)
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeDelivered(d, id, missingItems, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysCartIsSound(observeDelivered(d, id, missingItems, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysOnlyATapPlaces(observeDelivered(d, id, missingItems, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysConfirmedOrderHasReceipt(observeDelivered(d, id, missingItems, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeDelivered(d, id, missingItems, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeDelivered(d, id, missingItems, by_)))
{
  if inv(d) && canObserveDelivered(d, id, missingItems, by_) {
    var a := observeDelivered(d, id, missingItems, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma markUnobserved_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysCartIsSound(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysOnlyATapPlaces(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(markUnobserved(d, id, by_)))
{
  if inv(d) && canMarkUnobserved(d, id, by_) {
    var a := markUnobserved(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma answerDidItCome_ensures(d: Deliveries, id: string, answer: ArrivalAnswer, by_: GroceryActor)
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysPositiveSpendCapAndValidCounts(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysCartIsSound(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysOnlyATapPlaces(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysConfirmedOrderHasReceipt(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(answerDidItCome(d, id, answer, by_)))
{
  if inv(d) && canAnswerDidItCome(d, id, answer, by_) {
    var a := answerDidItCome(d, id, answer, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma observeOrderCancelled_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysCartIsSound(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysOnlyATapPlaces(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeOrderCancelled(d, id, by_)))
{
  if inv(d) && canObserveOrderCancelled(d, id, by_) {
    var a := observeOrderCancelled(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma settleProblem_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysCartIsSound(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysOnlyATapPlaces(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(settleProblem(d, id, by_)))
{
  if inv(d) && canSettleProblem(d, id, by_) {
    var a := settleProblem(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma requestCoSign_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysCartIsSound(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysOnlyATapPlaces(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(requestCoSign(d, id, by_)))
{
  if inv(d) && canRequestCoSign(d, id, by_) {
    var a := requestCoSign(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma approveGroceryCart_ensures(d: Deliveries, id: string, rev: int, by_: GroceryActor)
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysPositiveSpendCapAndValidCounts(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysCartIsSound(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysOnlyATapPlaces(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysConfirmedOrderHasReceipt(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(approveGroceryCart(d, id, rev, by_)))
{
  if inv(d) && canApproveGroceryCart(d, id, rev, by_) {
    var a := approveGroceryCart(d, id, rev, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma declineGroceryCart_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysCartIsSound(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysOnlyATapPlaces(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(declineGroceryCart(d, id, by_)))
{
  if inv(d) && canDeclineGroceryCart(d, id, by_) {
    var a := declineGroceryCart(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma cancelGroceryOrder_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysCartIsSound(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysOnlyATapPlaces(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(cancelGroceryOrder(d, id, by_)))
{
  if inv(d) && canCancelGroceryOrder(d, id, by_) {
    var a := cancelGroceryOrder(d, id, by_);
    forall y | y in a.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |a.staples| && a.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in a.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.orders| && a.orders[i] == y;
      if i < |d.orders| {
        assert d.orders[i] in d.orders;
      }
    }
  }
}

lemma removeStaple_ensures(d: Deliveries, stapleName: string, by_: GroceryActor)
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysPositiveSpendCapAndValidCounts(removeStaple(d, stapleName, by_)))
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysCartIsSound(removeStaple(d, stapleName, by_)))
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysOnlyATapPlaces(removeStaple(d, stapleName, by_)))
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysConfirmedOrderHasReceipt(removeStaple(d, stapleName, by_)))
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(removeStaple(d, stapleName, by_)))
  ensures (inv(d) ==> canRemoveStaple(d, stapleName, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(removeStaple(d, stapleName, by_)))
{
  if inv(d) && canRemoveStaple(d, stapleName, by_) {
    removeStapleKeepsOnlyListedStaples(d, stapleName, by_);
  }
}

lemma removeStapleKeepsOnlyListedStaples(d: Deliveries, stapleName: string, by_: GroceryActor)
  ensures forall y :: y in removeStaple(d, stapleName, by_).staples ==> y in d.staples
  decreases |d.staples|
{
  reveal Std.Collections.Seq.Filter();
  if |d.staples| > 0 {
    var rest := d.(staples := d.staples[1..]);
    removeStapleKeepsOnlyListedStaples(rest, stapleName, by_);
    assert forall y :: y in rest.staples ==> y in d.staples;
  }
}
