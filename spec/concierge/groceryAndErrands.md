# Delivery: groceries, medicine and meals ordered by the person's own tap

Delivery reorders the household's usual groceries, a medicine refill or a meal. Grace builds a reviewable cart from the staples that are due and what the person says ("add bananas"), picks a delivery window around the calendar, and opens the store's own page with the cart filled. On that page every real button is the person's: Grace reads the store, total and window aloud and points, and the person taps. A caregiver's co-sign is needed when the cart is over the household's spending limit or holds a restricted item; her approval re-enables Order, and the person still taps, unless the caregiver places the order herself with her own tap in the Companion. An order counts as placed only when Grace sees the store's confirmation, and it moves on only on the store's own messages or the person's answer to "Did it come?". Clinical dietary notes stay inside Grace and never reach a store. The Home card shows the most urgent order in one line.

Times are minutes on one clock. Money is in cents. Each order is keyed by its id; at most one order of each kind is open at a time.

## Story: A caregiver sets up stores and the spending limit

> As a caregiver, I want to connect the grocery store, the pharmacy and a restaurant, set the spending limit and how substitutions work, and list the staples my mother buys, so that she never configures anything.

### Delivery says not set up until a caregiver connects a store, and only a caregiver sets the limit

A kind of delivery (groceries, medicine or meals) can be ordered only after a caregiver connects a store for it. Only a caregiver sets the spending limit and the substitution policy, and lists the staples with how often each is bought.

```quint
type SecretClinicalNote = str
type GroceryActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | GroceryAgent | MerchantObserver
type OrderTap = NoTap | PersonTap | CaregiverTap
type DeliveryKind = Groceries | Medicine | Meals
type GroceryChannel = InstacartList | KrogerCart | PharmacySite | MealSite
type SubstitutionPolicy = AllowSimilar | ContactSenior | RefundIfUnavailable
type Evidence = NoEvidence | ConfirmationPage | VendorMessage | PersonSaidYes
type OrderProblem = NoProblem | ItemsMissing | NotArrived
type OrderPhase = Reviewing | AwaitingCoSign | AtCheckout | Placed | OnTheWay | Unobserved | Delivered | Problem | Cancelled
type DeliveryOrder = {
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  revision: int,
  phase: OrderPhase,
  coSignNeeded: bool,
  coSignedBy: OrderTap,
  coSignedRevision: int,
  caregiverDeclined: bool,
  tappedBy: OrderTap,
  deliveryNote: str,
  clinicalNote: SecretClinicalNote,
  receiptRef: str,
  evidence: Evidence,
  problem: OrderProblem,
  missingItems: int,
  windowEnd: int
}
type Staple = { name: str, everyDays: int, lastDelivered: int }
type Deliveries = {
  orders: List[DeliveryOrder],
  storesSetUp: Set[DeliveryKind],
  spendCapCents: int,
  substitution: SubstitutionPolicy,
  staples: List[Staple],
  clock: int
}

pure val initial: Deliveries = {
  orders: List(),
  storesSetUp: Set(),
  spendCapCents: 12000,
  substitution: AllowSimilar,
  staples: List(),
  clock: 0
}

pure def isGroceryCaregiver(by: GroceryActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isListMember(by: GroceryActor): bool =
  by == SeniorOwner or isGroceryCaregiver(by)

pure def orderTapOf(by: GroceryActor): OrderTap =
  if (by == SeniorOwner) PersonTap else if (isGroceryCaregiver(by)) CaregiverTap else NoTap

pure def canSetUpStore(d: Deliveries, kind: DeliveryKind, by: GroceryActor): bool =
  isGroceryCaregiver(by) and not(d.storesSetUp.contains(kind))

pure def setUpStore(d: Deliveries, kind: DeliveryKind, by: GroceryActor): Deliveries =
  { ...d, storesSetUp: d.storesSetUp.union(Set(kind)) }

pure def canConfigureGroceryPolicy(d: Deliveries, spendCapCents: int, policy: SubstitutionPolicy, by: GroceryActor): bool =
  spendCapCents > 0 and isGroceryCaregiver(by)

pure def configureGroceryPolicy(d: Deliveries, spendCapCents: int, policy: SubstitutionPolicy, by: GroceryActor): Deliveries =
  { ...d, spendCapCents: spendCapCents, substitution: policy }

pure def canSetStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): bool =
  isGroceryCaregiver(by) and stapleName != "" and everyDays > 0 and not(d.staples.some(s => s.name == stapleName))

pure def setStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): Deliveries =
  { ...d, staples: d.staples.append({ name: stapleName, everyDays: everyDays, lastDelivered: d.clock }) }

pure def alwaysPositiveSpendCapAndValidCounts(d: Deliveries): bool =
  d.spendCapCents > 0 and d.clock >= 0 and d.staples.every(s => s.name != "" and s.everyDays > 0)
```

## Story: Restock the usual

> As an older adult, I want Grace to notice when my usual groceries are due, show me a cart I can tap items out of or add to by voice, and order it with my own taps on the store's page.

### Grace may build and change a cart, which only reviews it

Grace, the person or a caregiver can build a cart for a kind of delivery whose store is connected, when no order of that kind is open: its items, its total (exact when the store prices it, an estimate otherwise), whether it holds a restricted item and a delivery note for the store. Any change to the cart makes a new revision and clears an earlier co-sign. The clinical note travels with the cart inside Grace only; the store gets the delivery note. A cart needs a co-sign when it is over the spending limit or holds a restricted item.

```quint
pure def channelFits(kind: DeliveryKind, channel: GroceryChannel): bool =
  match kind {
    | Groceries => channel == InstacartList or channel == KrogerCart
    | Medicine => channel == PharmacySite
    | Meals => channel == MealSite
  }

pure def isOpenOrder(p: OrderPhase): bool =
  p != Delivered and p != Problem and p != Cancelled

pure def hasOrder(d: Deliveries, id: str): bool = d.orders.some(o => o.id == id)

pure def canBuildReviewableCart(
  d: Deliveries,
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  deliveryNote: str,
  by: GroceryActor
): bool =
  (by == GroceryAgent or isListMember(by)) and d.storesSetUp.contains(kind) and channelFits(kind, channel) and
  id != "" and not(hasOrder(d, id)) and not(d.orders.some(o => o.kind == kind and isOpenOrder(o.phase))) and
  itemCount > 0 and totalCents > 0 and deliveryNote != ""

pure def buildReviewableCart(
  d: Deliveries,
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  deliveryNote: str,
  clinicalNote: SecretClinicalNote,
  by: GroceryActor
): Deliveries =
  { ...d, orders: d.orders.append({
      id: id,
      kind: kind,
      channel: channel,
      itemCount: itemCount,
      totalCents: totalCents,
      totalKnown: totalKnown,
      restricted: restricted,
      revision: 1,
      phase: Reviewing,
      coSignNeeded: restricted or totalCents > d.spendCapCents,
      coSignedBy: NoTap,
      coSignedRevision: 0,
      caregiverDeclined: false,
      tappedBy: NoTap,
      deliveryNote: deliveryNote,
      clinicalNote: clinicalNote,
      receiptRef: "",
      evidence: NoEvidence,
      problem: NoProblem,
      missingItems: 0,
      windowEnd: 0
    }) }

pure def cartMayChange(o: DeliveryOrder): bool =
  o.phase == Reviewing or o.phase == AwaitingCoSign

pure def canChangeCart(d: Deliveries, id: str, itemCount: int, totalCents: int, restricted: bool, by: GroceryActor): bool =
  (by == GroceryAgent or isListMember(by)) and itemCount > 0 and totalCents > 0 and
  d.orders.some(o => o.id == id and cartMayChange(o))

pure def changeCart(d: Deliveries, id: str, itemCount: int, totalCents: int, restricted: bool, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and cartMayChange(o))
        { ...o,
          itemCount: itemCount,
          totalCents: totalCents,
          restricted: restricted,
          revision: o.revision + 1,
          phase: Reviewing,
          coSignNeeded: restricted or totalCents > d.spendCapCents,
          coSignedBy: NoTap,
          coSignedRevision: 0,
          caregiverDeclined: false }
      else o) }

pure def cartIsSound(o: DeliveryOrder): bool =
  o.itemCount > 0 and o.totalCents > 0 and o.revision >= 1 and o.deliveryNote != "" and channelFits(o.kind, o.channel) and
  (o.restricted implies o.coSignNeeded) and o.missingItems >= 0 and
  (o.coSignedBy != NoTap implies o.coSignedRevision == o.revision) and
  (o.coSignedBy == NoTap implies o.coSignedRevision == 0)

pure def alwaysCartIsSound(d: Deliveries): bool =
  d.orders.every(o => cartIsSound(o))
```

### Only the person's own tap, or a caregiver's in the Companion, starts checkout

`submitGroceryCart` is the tap on Order. It opens the store's page with the cart filled, where the person taps each real button; Grace taps none. When the cart needs a co-sign, the person's tap asks the caregiver instead, and Order is enabled again only by the caregiver's approval of that exact revision, or the caregiver places it herself. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's grocery agent could submit an approved cart.

```quint
pure def coSignHolds(o: DeliveryOrder, by: GroceryActor): bool =
  not(o.coSignNeeded) or isGroceryCaregiver(by) or (o.coSignedBy == CaregiverTap and o.coSignedRevision == o.revision)

pure def canSubmitGroceryCart(d: Deliveries, id: str, by: GroceryActor): bool =
  isListMember(by) and d.orders.some(o => o.id == id and o.phase == Reviewing and coSignHolds(o, by))

pure def submitGroceryCart(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Reviewing and coSignHolds(o, by)) { ...o, phase: AtCheckout, tappedBy: orderTapOf(by) } else o) }

pure def isTappedPhase(p: OrderPhase): bool =
  p == AtCheckout or p == Placed or p == OnTheWay or p == Unobserved or p == Delivered or p == Problem

pure def onlyATapOrdered(o: DeliveryOrder): bool =
  (isTappedPhase(o.phase) implies o.tappedBy != NoTap) and
  ((isTappedPhase(o.phase) and o.coSignNeeded) implies
    (o.tappedBy == CaregiverTap or (o.coSignedBy == CaregiverTap and o.coSignedRevision == o.revision)))

pure def alwaysOnlyATapPlaces(d: Deliveries): bool =
  d.orders.every(o => onlyATapOrdered(o))
```

### An order counts as placed only on the store's confirmation, and moves on only on what is observed

The store's confirmation page, with its order number and delivery window, moves an order from checkout to placed. If the person leaves the page without placing it, it stays at checkout. Then only the store's own messages move it on the way, delivered, with items missing, or cancelled on the store's page. When nothing is seen by an hour after the window's end, Grace asks "Did it come?", and the person's or a caregiver's answer is the observation. A delivered grocery order marks the staples delivered.

```quint
pure def canConfirmGroceryOrder(d: Deliveries, id: str, receiptRef: str, windowEnd: int, by: GroceryActor): bool =
  by == MerchantObserver and receiptRef != "" and windowEnd > d.clock and
  d.orders.some(o => o.id == id and o.phase == AtCheckout)

pure def confirmGroceryOrder(d: Deliveries, id: str, receiptRef: str, windowEnd: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == AtCheckout)
        { ...o, phase: Placed, receiptRef: receiptRef, evidence: ConfirmationPage, windowEnd: windowEnd }
      else o) }

pure def canObserveOnTheWay(d: Deliveries, id: str, by: GroceryActor): bool =
  by == MerchantObserver and d.orders.some(o => o.id == id and o.phase == Placed)

pure def observeOnTheWay(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Placed) { ...o, phase: OnTheWay, evidence: VendorMessage } else o) }

pure def awaitsDelivery(p: OrderPhase): bool =
  p == Placed or p == OnTheWay or p == Unobserved

pure def deliveredStaples(d: Deliveries, kind: DeliveryKind): List[Staple] =
  if (kind == Groceries) d.staples.listMap(s => { ...s, lastDelivered: d.clock }) else d.staples

pure def canObserveDelivered(d: Deliveries, id: str, missingItems: int, by: GroceryActor): bool =
  by == MerchantObserver and missingItems >= 0 and d.orders.some(o => o.id == id and awaitsDelivery(o.phase))

pure def observeDelivered(d: Deliveries, id: str, missingItems: int, by: GroceryActor): Deliveries = {
  val groceries = d.orders.some(o => o.id == id and awaitsDelivery(o.phase) and o.kind == Groceries)
  { ...d,
    staples: if (groceries) deliveredStaples(d, Groceries) else d.staples,
    orders: d.orders.listMap(o =>
      if (o.id == id and awaitsDelivery(o.phase))
        { ...o,
          phase: if (missingItems > 0) Problem else Delivered,
          problem: if (missingItems > 0) ItemsMissing else NoProblem,
          missingItems: missingItems,
          evidence: VendorMessage }
      else o) }
}

pure def canMarkUnobserved(d: Deliveries, id: str, by: GroceryActor): bool =
  by == GroceryAgent and d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == OnTheWay) and d.clock >= o.windowEnd + 60)

pure def markUnobserved(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == OnTheWay) and d.clock >= o.windowEnd + 60) { ...o, phase: Unobserved } else o) }

pure def canAnswerDidItCome(d: Deliveries, id: str, came: bool, by: GroceryActor): bool =
  isListMember(by) and d.orders.some(o => o.id == id and o.phase == Unobserved)

pure def answerDidItCome(d: Deliveries, id: str, came: bool, by: GroceryActor): Deliveries = {
  val groceries = d.orders.some(o => o.id == id and o.phase == Unobserved and o.kind == Groceries)
  { ...d,
    staples: if (came and groceries) deliveredStaples(d, Groceries) else d.staples,
    orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Unobserved)
        { ...o,
          phase: if (came) Delivered else Problem,
          evidence: if (came) PersonSaidYes else o.evidence,
          problem: if (came) NoProblem else NotArrived }
      else o) }
}

pure def canObserveOrderCancelled(d: Deliveries, id: str, by: GroceryActor): bool =
  by == MerchantObserver and d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == OnTheWay))

pure def observeOrderCancelled(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == OnTheWay)) { ...o, phase: Cancelled } else o) }

pure def canAdvanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): bool =
  by == GroceryAgent and minutes > 0

pure def advanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): Deliveries =
  { ...d, clock: d.clock + minutes }

pure def statusWasObserved(o: DeliveryOrder): bool =
  ((o.phase == Placed or o.phase == OnTheWay or o.phase == Unobserved or o.phase == Delivered or o.phase == Problem) implies
    o.receiptRef != "" and o.evidence != NoEvidence and o.windowEnd > 0) and
  (o.phase == AtCheckout implies o.receiptRef == "") and
  (o.phase == Problem implies o.problem != NoProblem) and
  (o.phase == Delivered implies o.problem == NoProblem)

pure def alwaysConfirmedOrderHasReceipt(d: Deliveries): bool =
  d.orders.every(o => statusWasObserved(o))
```

## Story: Over the limit

> As a caregiver, I want any order over our spending limit or with a restricted item to wait for my approval of that exact cart, and I want to be able to say no so that my mother is told.

### A co-sign covers one revision of the cart, and a decline returns it to the person

The person's tap on Ask asks the caregiver about the current revision, which is not yet co-signed. The caregiver approves that revision, which re-enables Order for the person, or declines it, which returns it with the decline shown. Approval never places the order.

```quint
pure def canRequestCoSign(d: Deliveries, id: str, by: GroceryActor): bool =
  by == SeniorOwner and
  d.orders.some(o => o.id == id and o.phase == Reviewing and o.coSignNeeded and not(o.coSignedBy == CaregiverTap and o.coSignedRevision == o.revision))

pure def requestCoSign(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Reviewing and o.coSignNeeded and not(o.coSignedBy == CaregiverTap and o.coSignedRevision == o.revision))
        { ...o, phase: AwaitingCoSign, caregiverDeclined: false }
      else o) }

pure def canApproveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): bool =
  isGroceryCaregiver(by) and d.orders.some(o => o.id == id and o.phase == AwaitingCoSign and o.revision == rev)

pure def approveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == AwaitingCoSign and o.revision == rev)
        { ...o, phase: Reviewing, coSignedBy: CaregiverTap, coSignedRevision: rev, caregiverDeclined: false }
      else o) }

pure def canDeclineGroceryCart(d: Deliveries, id: str, by: GroceryActor): bool =
  isGroceryCaregiver(by) and d.orders.some(o => o.id == id and o.phase == AwaitingCoSign)

pure def declineGroceryCart(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == AwaitingCoSign) { ...o, phase: Reviewing, caregiverDeclined: true } else o) }

pure def coSignOnlyWhenNeeded(o: DeliveryOrder): bool =
  (o.phase == AwaitingCoSign implies o.coSignNeeded and o.coSignedBy == NoTap and not(o.caregiverDeclined)) and
  (o.caregiverDeclined implies o.coSignedBy == NoTap)

pure def alwaysOrderOverCapRequiresCaregiverApproval(d: Deliveries): bool =
  d.orders.every(o => coSignOnlyWhenNeeded(o))
```

### The person or a caregiver can cancel an order before the store has it

Before the store confirms an order, the person or a caregiver can cancel it. After that, cancelling happens on the store's page, by the person's tap, and only the store's confirmation of it cancels the order here.

```quint
pure def canCancelGroceryOrder(d: Deliveries, id: str, by: GroceryActor): bool =
  isListMember(by) and d.orders.some(o => o.id == id and (o.phase == Reviewing or o.phase == AwaitingCoSign or o.phase == AtCheckout))

pure def cancelGroceryOrder(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Reviewing or o.phase == AwaitingCoSign or o.phase == AtCheckout)) { ...o, phase: Cancelled } else o) }
```

## Story: See delivery on Home

> As an older adult, I want the Delivery card to tell me in one line what matters now: finish my order, did it come, waiting for my daughter, on the way, delivered, or time to restock.

### The Home card shows the most urgent order, or a restock suggestion

Most urgent first: an order left at the store's checkout or with a problem, "Did it come?", waiting for the caregiver, the caregiver's answer, placed or on the way, delivered, a cart being reviewed, then "Time to restock?" when a staple is due within a day. Before any store is connected it says not set up, and otherwise "Nothing on the way".

```quint
type DeliveryGlanceKind =
  DeliveryNotSetUp | NothingOnTheWay | TimeToRestock | CartReady | DeliveredHere | OrderedNow | OnTheWayNow
  | CaregiverSaidYes | CaregiverSaidNo | WaitingForCaregiver | DidItCome | ProblemWithOrder | FinishYourOrder
type DeliveryGlance = { kind: DeliveryGlanceKind, orderId: str, rank: int }

pure def restockDue(d: Deliveries): bool =
  d.storesSetUp.contains(Groceries) and d.staples.some(s => s.lastDelivered + s.everyDays * 1440 <= d.clock + 1440)

pure def deliveryGlanceOf(o: DeliveryOrder): DeliveryGlance =
  if (o.phase == AtCheckout) { kind: FinishYourOrder, orderId: o.id, rank: 12 }
  else if (o.phase == Problem) { kind: ProblemWithOrder, orderId: o.id, rank: 11 }
  else if (o.phase == Unobserved) { kind: DidItCome, orderId: o.id, rank: 10 }
  else if (o.phase == AwaitingCoSign) { kind: WaitingForCaregiver, orderId: o.id, rank: 9 }
  else if (o.phase == Reviewing and o.caregiverDeclined) { kind: CaregiverSaidNo, orderId: o.id, rank: 8 }
  else if (o.phase == Reviewing and o.coSignedBy == CaregiverTap and o.coSignedRevision == o.revision) { kind: CaregiverSaidYes, orderId: o.id, rank: 7 }
  else if (o.phase == OnTheWay) { kind: OnTheWayNow, orderId: o.id, rank: 6 }
  else if (o.phase == Placed) { kind: OrderedNow, orderId: o.id, rank: 5 }
  else if (o.phase == Delivered) { kind: DeliveredHere, orderId: o.id, rank: 4 }
  else if (o.phase == Reviewing) { kind: CartReady, orderId: o.id, rank: 3 }
  else { kind: NothingOnTheWay, orderId: "", rank: 0 }

pure def deliveryGlance(d: Deliveries): DeliveryGlance =
  if (d.storesSetUp.size() == 0) { kind: DeliveryNotSetUp, orderId: "", rank: 0 }
  else d.orders.foldl(
    if (restockDue(d)) { kind: TimeToRestock, orderId: "", rank: 2 } else { kind: NothingOnTheWay, orderId: "", rank: 0 },
    (best, o) => if (deliveryGlanceOf(o).rank > best.rank) deliveryGlanceOf(o) else best)

pure def sometimesHomeSuggestsARestock(d: Deliveries): bool =
  deliveryGlance(d).kind == TimeToRestock
```

## Orders placed, co-signed, confirmed by the person, missing items and cancelled are reachable

### Each kind of order is reachable

```quint
pure val idValues = Set("order-1", "order-2")
pure val itemCountValues = Set(3, 12)
pure val totalCentsValues = Set(6500, 15000)
pure val deliveryNoteValues = Set("Leave bags inside screened porch")
pure val clinicalNoteValues = Set("Type 2 diabetes low-glycemic diet")
pure val spendCapCentsValues = Set(12000)
pure val receiptRefValues = Set("instacart-ord-4421")
pure val windowEndValues = Set(240)
pure val missingItemsValues = Set(0, 2)
pure val stapleNameValues = Set("milk")
pure val everyDaysValues = Set(7)
pure val minutesValues = Set(60, 10080)
pure val revValues = Set(1, 2)

pure def sometimesUnderCapDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and not(o.coSignNeeded) and o.tappedBy == PersonTap and o.evidence == VendorMessage)

pure def sometimesOverCapCoSignedDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.coSignNeeded and o.coSignedBy == CaregiverTap and o.tappedBy == PersonTap)

pure def sometimesPersonSaidItCame(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.evidence == PersonSaidYes)

pure def sometimesMedicineDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.kind == Medicine)

pure def sometimesCaregiverDeclinedOrder(d: Deliveries): bool =
  d.orders.some(o => o.caregiverDeclined)

pure def sometimesItemsMissing(d: Deliveries): bool =
  d.orders.some(o => o.phase == Problem and o.problem == ItemsMissing)

pure def sometimesGroceryCancelled(d: Deliveries): bool =
  d.orders.some(o => o.phase == Cancelled)

pure val eval_witness_sometimesUnderCapDelivered = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeOnTheWay", "order-1", MerchantObserver),
  ("observeDelivered", "order-1", 0, MerchantObserver)
)

pure val eval_witness_sometimesOverCapCoSignedDelivered = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, 12, 15000, true, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("approveGroceryCart", "order-1", 1, PrimaryCaregiver),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 0, MerchantObserver)
)

pure val eval_witness_sometimesPersonSaidItCame = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("markUnobserved", "order-1", GroceryAgent),
  ("answerDidItCome", "order-1", true, SeniorOwner)
)

pure val eval_witness_sometimesMedicineDelivered = (
  ("setUpStore", Medicine, PrimaryCaregiver),
  ("buildReviewableCart", "order-2", Medicine, PharmacySite, 3, 6500, true, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", SeniorOwner),
  ("submitGroceryCart", "order-2", SeniorOwner),
  ("confirmGroceryOrder", "order-2", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-2", 0, MerchantObserver)
)

pure val eval_witness_sometimesCaregiverDeclinedOrder = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, 12, 15000, true, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("declineGroceryCart", "order-1", PrimaryCaregiver)
)

pure val eval_witness_sometimesItemsMissing = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 2, MerchantObserver)
)

pure val eval_witness_sometimesHomeSuggestsARestock = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("setStaple", "milk", 7, PrimaryCaregiver),
  ("advanceDeliveryClock", 10080, GroceryAgent)
)

pure val eval_witness_sometimesGroceryCancelled = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("cancelGroceryOrder", "order-1", SeniorOwner)
)
```
