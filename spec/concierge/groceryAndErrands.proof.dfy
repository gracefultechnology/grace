lemma changeCart_ensures(d: Deliveries, id: string, itemCount: int, totalCents: int, restricted: bool, by_: GroceryActor)
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysPositiveSpendCapAndValidCounts(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysCartIsSound(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysOnlyATapPlaces(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysQuoteHashBound(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysUncertainBlocksDuplicateSubmit(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysNoSilentRecurringCharge(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysConfirmedOrderHasReceipt(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> stepUncertainPreventsDuplicateSubmit(d, changeCart(d, id, itemCount, totalCents, restricted, by_)))
  ensures (inv(d) ==> canChangeCart(d, id, itemCount, totalCents, restricted, by_) ==> stepNoSilentRecurringCharge(d, "changeCart", changeCart(d, id, itemCount, totalCents, restricted, by_)))
{
  if inv(d) && canChangeCart(d, id, itemCount, totalCents, restricted, by_) {
    var after := changeCart(d, id, itemCount, totalCents, restricted, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma quoteGroceryCart_ensures(d: Deliveries, id: string, fulfillmentMode: FulfillmentMode, subtotalCents: int, deliveryFeeCents: int, serviceFeeCents: int, smallOrderFeeCents: int, taxCents: int, tipCents: int, promoDiscountCents: int, estWeightBufferCents: int, minimumMet: bool, quoteHash: string, quoteExpiresAt: int, scheduledSlotId: string, windowStartMin: int, windowEndMin: int, by_: GroceryActor)
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysPositiveSpendCapAndValidCounts(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysCartIsSound(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysOnlyATapPlaces(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysQuoteHashBound(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysUncertainBlocksDuplicateSubmit(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysNoSilentRecurringCharge(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysConfirmedOrderHasReceipt(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> stepUncertainPreventsDuplicateSubmit(d, quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
  ensures (inv(d) ==> canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) ==> stepNoSilentRecurringCharge(d, "quoteGroceryCart", quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_)))
{
  if inv(d) && canQuoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_) {
    var after := quoteGroceryCart(d, id, fulfillmentMode, subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents, estWeightBufferCents, minimumMet, quoteHash, quoteExpiresAt, scheduledSlotId, windowStartMin, windowEndMin, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma submitGroceryCart_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysCartIsSound(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysOnlyATapPlaces(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysQuoteHashBound(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysNoSilentRecurringCharge(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, submitGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canSubmitGroceryCart(d, id, by_) ==> stepNoSilentRecurringCharge(d, "submitGroceryCart", submitGroceryCart(d, id, by_)))
{
  if inv(d) && canSubmitGroceryCart(d, id, by_) {
    var after := submitGroceryCart(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma submitMealMeOrder_ensures(d: Deliveries, id: string, expectedRevision: int, expectedQuoteHash: string, idempotencyKey: string, by_: GroceryActor)
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysPositiveSpendCapAndValidCounts(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysCartIsSound(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysOnlyATapPlaces(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysQuoteHashBound(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysUncertainBlocksDuplicateSubmit(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysNoSilentRecurringCharge(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysConfirmedOrderHasReceipt(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> stepUncertainPreventsDuplicateSubmit(d, submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) ==> stepNoSilentRecurringCharge(d, "submitMealMeOrder", submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_)))
{
  if inv(d) && canSubmitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_) {
    var after := submitMealMeOrder(d, id, expectedRevision, expectedQuoteHash, idempotencyKey, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma markOrderUncertain_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysCartIsSound(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysOnlyATapPlaces(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysQuoteHashBound(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysNoSilentRecurringCharge(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, markOrderUncertain(d, id, by_)))
  ensures (inv(d) ==> canMarkOrderUncertain(d, id, by_) ==> stepNoSilentRecurringCharge(d, "markOrderUncertain", markOrderUncertain(d, id, by_)))
{
  if inv(d) && canMarkOrderUncertain(d, id, by_) {
    var after := markOrderUncertain(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma failGrocerySubmission_ensures(d: Deliveries, id: string, reason: OrderProblem, by_: GroceryActor)
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysPositiveSpendCapAndValidCounts(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysCartIsSound(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysOnlyATapPlaces(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysQuoteHashBound(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysUncertainBlocksDuplicateSubmit(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysNoSilentRecurringCharge(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysConfirmedOrderHasReceipt(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> stepUncertainPreventsDuplicateSubmit(d, failGrocerySubmission(d, id, reason, by_)))
  ensures (inv(d) ==> canFailGrocerySubmission(d, id, reason, by_) ==> stepNoSilentRecurringCharge(d, "failGrocerySubmission", failGrocerySubmission(d, id, reason, by_)))
{
  if inv(d) && canFailGrocerySubmission(d, id, reason, by_) {
    var after := failGrocerySubmission(d, id, reason, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma confirmGroceryOrder_ensures(d: Deliveries, id: string, receiptRef: string, mealmeOrderId: string, trackingUrl: string, windowEnd: int, by_: GroceryActor)
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysPositiveSpendCapAndValidCounts(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysCartIsSound(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysOnlyATapPlaces(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysQuoteHashBound(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysUncertainBlocksDuplicateSubmit(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysNoSilentRecurringCharge(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysConfirmedOrderHasReceipt(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> stepUncertainPreventsDuplicateSubmit(d, confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
  ensures (inv(d) ==> canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) ==> stepNoSilentRecurringCharge(d, "confirmGroceryOrder", confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_)))
{
  if inv(d) && canConfirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_) {
    var after := confirmGroceryOrder(d, id, receiptRef, mealmeOrderId, trackingUrl, windowEnd, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma observeStoreAccepted_ensures(d: Deliveries, id: string, courierEtaMin: int, by_: GroceryActor)
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysCartIsSound(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysOnlyATapPlaces(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysQuoteHashBound(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysUncertainBlocksDuplicateSubmit(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysNoSilentRecurringCharge(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysConfirmedOrderHasReceipt(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> stepUncertainPreventsDuplicateSubmit(d, observeStoreAccepted(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveStoreAccepted(d, id, courierEtaMin, by_) ==> stepNoSilentRecurringCharge(d, "observeStoreAccepted", observeStoreAccepted(d, id, courierEtaMin, by_)))
{
  if inv(d) && canObserveStoreAccepted(d, id, courierEtaMin, by_) {
    var after := observeStoreAccepted(d, id, courierEtaMin, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma observeShopping_ensures(d: Deliveries, id: string, courierEtaMin: int, by_: GroceryActor)
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysCartIsSound(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysOnlyATapPlaces(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysQuoteHashBound(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysUncertainBlocksDuplicateSubmit(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysNoSilentRecurringCharge(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysConfirmedOrderHasReceipt(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> stepUncertainPreventsDuplicateSubmit(d, observeShopping(d, id, courierEtaMin, by_)))
  ensures (inv(d) ==> canObserveShopping(d, id, courierEtaMin, by_) ==> stepNoSilentRecurringCharge(d, "observeShopping", observeShopping(d, id, courierEtaMin, by_)))
{
  if inv(d) && canObserveShopping(d, id, courierEtaMin, by_) {
    var after := observeShopping(d, id, courierEtaMin, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma recordSubstitutionRequest_ensures(d: Deliveries, orderId: string, subId: string, originalItem: string, replacementItem: string, priceDeltaCents: int, expiresAt: int, by_: GroceryActor)
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysPositiveSpendCapAndValidCounts(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysCartIsSound(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysOnlyATapPlaces(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysQuoteHashBound(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysUncertainBlocksDuplicateSubmit(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysNoSilentRecurringCharge(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysConfirmedOrderHasReceipt(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> stepUncertainPreventsDuplicateSubmit(d, recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
  ensures (inv(d) ==> canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) ==> stepNoSilentRecurringCharge(d, "recordSubstitutionRequest", recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_)))
{
  if inv(d) && canRecordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_) {
    var after := recordSubstitutionRequest(d, orderId, subId, originalItem, replacementItem, priceDeltaCents, expiresAt, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma resolveSubstitution_ensures(d: Deliveries, orderId: string, subId: string, resolution: SubstitutionResolution, by_: GroceryActor)
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysPositiveSpendCapAndValidCounts(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysCartIsSound(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysOnlyATapPlaces(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysQuoteHashBound(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysUncertainBlocksDuplicateSubmit(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysNoSilentRecurringCharge(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysConfirmedOrderHasReceipt(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> stepUncertainPreventsDuplicateSubmit(d, resolveSubstitution(d, orderId, subId, resolution, by_)))
  ensures (inv(d) ==> canResolveSubstitution(d, orderId, subId, resolution, by_) ==> stepNoSilentRecurringCharge(d, "resolveSubstitution", resolveSubstitution(d, orderId, subId, resolution, by_)))
{
  if inv(d) && canResolveSubstitution(d, orderId, subId, resolution, by_) {
    var after := resolveSubstitution(d, orderId, subId, resolution, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma observeOnTheWay_ensures(d: Deliveries, id: string, courierEtaMin: int, trackingUrl: string, by_: GroceryActor)
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysCartIsSound(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysOnlyATapPlaces(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysQuoteHashBound(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysUncertainBlocksDuplicateSubmit(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysNoSilentRecurringCharge(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysConfirmedOrderHasReceipt(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> stepUncertainPreventsDuplicateSubmit(d, observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
  ensures (inv(d) ==> canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) ==> stepNoSilentRecurringCharge(d, "observeOnTheWay", observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_)))
{
  if inv(d) && canObserveOnTheWay(d, id, courierEtaMin, trackingUrl, by_) {
    var after := observeOnTheWay(d, id, courierEtaMin, trackingUrl, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma observeDelivered_ensures(d: Deliveries, id: string, missingItems: int, finalTotalCents: int, by_: GroceryActor)
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysCartIsSound(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysOnlyATapPlaces(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysQuoteHashBound(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysUncertainBlocksDuplicateSubmit(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysNoSilentRecurringCharge(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysConfirmedOrderHasReceipt(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> stepUncertainPreventsDuplicateSubmit(d, observeDelivered(d, id, missingItems, finalTotalCents, by_)))
  ensures (inv(d) ==> canObserveDelivered(d, id, missingItems, finalTotalCents, by_) ==> stepNoSilentRecurringCharge(d, "observeDelivered", observeDelivered(d, id, missingItems, finalTotalCents, by_)))
{
  if inv(d) && canObserveDelivered(d, id, missingItems, finalTotalCents, by_) {
    var after := observeDelivered(d, id, missingItems, finalTotalCents, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma markUnobserved_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysCartIsSound(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysOnlyATapPlaces(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysQuoteHashBound(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysNoSilentRecurringCharge(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, markUnobserved(d, id, by_)))
  ensures (inv(d) ==> canMarkUnobserved(d, id, by_) ==> stepNoSilentRecurringCharge(d, "markUnobserved", markUnobserved(d, id, by_)))
{
  if inv(d) && canMarkUnobserved(d, id, by_) {
    var after := markUnobserved(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma answerDidItCome_ensures(d: Deliveries, id: string, answer: ArrivalAnswer, by_: GroceryActor)
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysPositiveSpendCapAndValidCounts(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysCartIsSound(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysOnlyATapPlaces(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysQuoteHashBound(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysUncertainBlocksDuplicateSubmit(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysNoSilentRecurringCharge(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysConfirmedOrderHasReceipt(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> stepUncertainPreventsDuplicateSubmit(d, answerDidItCome(d, id, answer, by_)))
  ensures (inv(d) ==> canAnswerDidItCome(d, id, answer, by_) ==> stepNoSilentRecurringCharge(d, "answerDidItCome", answerDidItCome(d, id, answer, by_)))
{
  if inv(d) && canAnswerDidItCome(d, id, answer, by_) {
    var after := answerDidItCome(d, id, answer, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma reportOrderIssue_ensures(d: Deliveries, id: string, missingItems: int, by_: GroceryActor)
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysPositiveSpendCapAndValidCounts(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysCartIsSound(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysOnlyATapPlaces(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysQuoteHashBound(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysUncertainBlocksDuplicateSubmit(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysNoSilentRecurringCharge(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysConfirmedOrderHasReceipt(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> stepUncertainPreventsDuplicateSubmit(d, reportOrderIssue(d, id, missingItems, by_)))
  ensures (inv(d) ==> canReportOrderIssue(d, id, missingItems, by_) ==> stepNoSilentRecurringCharge(d, "reportOrderIssue", reportOrderIssue(d, id, missingItems, by_)))
{
  if inv(d) && canReportOrderIssue(d, id, missingItems, by_) {
    var after := reportOrderIssue(d, id, missingItems, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma recordOrderRefund_ensures(d: Deliveries, id: string, refundCents: int, by_: GroceryActor)
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysPositiveSpendCapAndValidCounts(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysCartIsSound(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysOnlyATapPlaces(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysQuoteHashBound(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysUncertainBlocksDuplicateSubmit(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysNoSilentRecurringCharge(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysConfirmedOrderHasReceipt(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> stepUncertainPreventsDuplicateSubmit(d, recordOrderRefund(d, id, refundCents, by_)))
  ensures (inv(d) ==> canRecordOrderRefund(d, id, refundCents, by_) ==> stepNoSilentRecurringCharge(d, "recordOrderRefund", recordOrderRefund(d, id, refundCents, by_)))
{
  if inv(d) && canRecordOrderRefund(d, id, refundCents, by_) {
    var after := recordOrderRefund(d, id, refundCents, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma observeOrderCancelled_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysCartIsSound(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysOnlyATapPlaces(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysQuoteHashBound(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysNoSilentRecurringCharge(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, observeOrderCancelled(d, id, by_)))
  ensures (inv(d) ==> canObserveOrderCancelled(d, id, by_) ==> stepNoSilentRecurringCharge(d, "observeOrderCancelled", observeOrderCancelled(d, id, by_)))
{
  if inv(d) && canObserveOrderCancelled(d, id, by_) {
    var after := observeOrderCancelled(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma settleProblem_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysCartIsSound(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysOnlyATapPlaces(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysQuoteHashBound(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysNoSilentRecurringCharge(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, settleProblem(d, id, by_)))
  ensures (inv(d) ==> canSettleProblem(d, id, by_) ==> stepNoSilentRecurringCharge(d, "settleProblem", settleProblem(d, id, by_)))
{
  if inv(d) && canSettleProblem(d, id, by_) {
    var after := settleProblem(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma requestCoSign_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysCartIsSound(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysOnlyATapPlaces(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysQuoteHashBound(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysNoSilentRecurringCharge(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, requestCoSign(d, id, by_)))
  ensures (inv(d) ==> canRequestCoSign(d, id, by_) ==> stepNoSilentRecurringCharge(d, "requestCoSign", requestCoSign(d, id, by_)))
{
  if inv(d) && canRequestCoSign(d, id, by_) {
    var after := requestCoSign(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma approveGroceryCart_ensures(d: Deliveries, id: string, rev: int, by_: GroceryActor)
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysPositiveSpendCapAndValidCounts(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysCartIsSound(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysOnlyATapPlaces(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysQuoteHashBound(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysUncertainBlocksDuplicateSubmit(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysNoSilentRecurringCharge(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysConfirmedOrderHasReceipt(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> stepUncertainPreventsDuplicateSubmit(d, approveGroceryCart(d, id, rev, by_)))
  ensures (inv(d) ==> canApproveGroceryCart(d, id, rev, by_) ==> stepNoSilentRecurringCharge(d, "approveGroceryCart", approveGroceryCart(d, id, rev, by_)))
{
  if inv(d) && canApproveGroceryCart(d, id, rev, by_) {
    var after := approveGroceryCart(d, id, rev, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma approveMealMeOrder_ensures(d: Deliveries, id: string, rev: int, expectedQuoteHash: string, idempotencyKey: string, by_: GroceryActor)
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysPositiveSpendCapAndValidCounts(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysCartIsSound(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysOnlyATapPlaces(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysQuoteHashBound(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysUncertainBlocksDuplicateSubmit(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysNoSilentRecurringCharge(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysConfirmedOrderHasReceipt(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> stepUncertainPreventsDuplicateSubmit(d, approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
  ensures (inv(d) ==> canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) ==> stepNoSilentRecurringCharge(d, "approveMealMeOrder", approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_)))
{
  if inv(d) && canApproveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_) {
    var after := approveMealMeOrder(d, id, rev, expectedQuoteHash, idempotencyKey, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma declineGroceryCart_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysCartIsSound(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysOnlyATapPlaces(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysQuoteHashBound(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysNoSilentRecurringCharge(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, declineGroceryCart(d, id, by_)))
  ensures (inv(d) ==> canDeclineGroceryCart(d, id, by_) ==> stepNoSilentRecurringCharge(d, "declineGroceryCart", declineGroceryCart(d, id, by_)))
{
  if inv(d) && canDeclineGroceryCart(d, id, by_) {
    var after := declineGroceryCart(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}

lemma cancelGroceryOrder_ensures(d: Deliveries, id: string, by_: GroceryActor)
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysPositiveSpendCapAndValidCounts(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysCartIsSound(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysOnlyATapPlaces(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysQuoteHashBound(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysUncertainBlocksDuplicateSubmit(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysNoSilentRecurringCharge(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysConfirmedOrderHasReceipt(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysOrderOverCapRequiresCaregiverApproval(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> alwaysCardShowsOnlyAnOrderUnderWayOrToday(cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> stepUncertainPreventsDuplicateSubmit(d, cancelGroceryOrder(d, id, by_)))
  ensures (inv(d) ==> canCancelGroceryOrder(d, id, by_) ==> stepNoSilentRecurringCharge(d, "cancelGroceryOrder", cancelGroceryOrder(d, id, by_)))
{
  if inv(d) && canCancelGroceryOrder(d, id, by_) {
    var after := cancelGroceryOrder(d, id, by_);
    forall y | y in after.staples
      ensures ((y.name != "") && (y.everyDays > 0))
    {
      var i :| 0 <= i < |after.staples| && after.staples[i] == y;
      if i < |d.staples| {
        assert d.staples[i] in d.staples;
      }
    }
    forall y | y in after.substitutions
      ensures ((((y.subId != "") && (y.orderId != "")) && (y.originalItem != "")) && (y.replacementItem != ""))
    {
      var i :| 0 <= i < |after.substitutions| && after.substitutions[i] == y;
      if i < |d.substitutions| {
        assert d.substitutions[i] in d.substitutions;
      }
    }
    forall y | y in after.orders
      ensures cartIsSound(y)
      ensures onlyATapOrdered(y)
      ensures quoteHashBound(y)
      ensures uncertainLockSound(y)
      ensures statusWasObserved(y)
      ensures coSignOnlyWhenNeeded(y)
      ensures cardLineIsCurrent(y, after.clock)
      ensures (!(y.phase.Reviewing?) || ((y.tappedBy.NoTap? && (y.approvedQuoteHash == "")) && !(y.uncertainLocked)))
      ensures (!(isTappedPhase(y.phase)) || (y.tappedBy.PersonOnTablet? || y.tappedBy.CaregiverInCompanion?))
      ensures (!(((y.attemptCount > 0) && !((exists b :: b in d.orders && ((b.id == y.id) && (b.attemptCount == y.attemptCount)))))) || !((exists b :: b in d.orders && ((b.id == y.id) && b.uncertainLocked))))
    {
      var i :| 0 <= i < |after.orders| && after.orders[i] == y;
      assert d.orders[i] in d.orders;
    }
    forall b | b in d.orders
      ensures !(b.uncertainLocked) || (exists a :: a in after.orders && ((((((a.id == b.id) && (a.attemptCount == b.attemptCount)) && (a.idempotencyKey == b.idempotencyKey)) && (!a.phase.Reviewing?)) && (!a.phase.Quoted?)) && (!a.phase.AwaitingCoSign?)))
    {
      var i :| 0 <= i < |d.orders| && d.orders[i] == b;
      assert after.orders[i] in after.orders;
    }
  }
}
