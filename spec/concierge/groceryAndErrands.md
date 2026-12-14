# Delivery: groceries and meals ordered by the person's own tap

Delivery reorders the household's usual groceries or a meal. Grace builds a reviewable cart from the staples that are due and what the person says ("add bananas"), picks a delivery window around the calendar, and opens the store's own page with the cart filled when the person taps "Check out at Hillside Market". On that page every real button is the person's: Grace reads the store, total and window aloud and points ("You tap Place order there."), and the person taps. Susan, her caregiver, is asked first when the cart is over the delivery spending limit, holds a restricted item, or she asked to be asked every time; her Approve re-enables Check out, and the person still taps, because the last button is on the store's page, which only the tablet opens. An order counts as placed only when Grace sees the store's confirmation, and it moves on only on the store's own messages or the person's answer to "Did your groceries come?". A medicine refill is not a delivery order: the Delivery Medicine tile opens the one refill in [Medicines](./medicationsAndRefills.md). A kind shows only once a store is set up for it, by the person on her tablet or by a caregiver helping from her phone. Clinical dietary notes stay inside Grace and never reach a store. The Delivery glance (accessible via voice, saved route, and Companion while the Instacart shortcut holds the Delivery quarter tile on the active 7/8-stop Home track in `prototype/layer/core.js`) shows the most urgent order in one line, and nothing that ended before today.

Times are minutes on one clock, and a day is 1440 minutes. Money is in cents. Each order is keyed by its id; at most one order of each kind is open at a time.

## Story: Set up stores and the spending limit

> As Margaret, I want to choose the store Grace orders groceries from, set how much an order may cost before Susan is asked, say what the shopper does when an item is out, and keep the list of staples I buy, on my own tablet, so that groceries work the way I want; Susan can do the same from her phone when she helps.

### Delivery says Not set up until someone sets up a store, and the person or a caregiver sets the limit

A kind of delivery (groceries or meals) can be ordered, and shows its tile, only after a store is set up for it, with one of the ways Grace orders from that kind of store (an Instacart list or a Kroger cart for groceries, the restaurant's own site for meals), and that store stays the one Grace uses for that kind; with none set up the Home card says "Not set up" with "Tap to set up groceries." The person on her tablet, or a caregiver from her phone, sets the store, the delivery spending limit, whether the caregiver is asked before every order ("Ask every time"), and what the shopper does when an item is out ("Pick something similar", "Ask Susan", "Skip it and refund"), and adds and removes the staples with how often each is bought. Changed by the owner's decision of 2026-12-07: before it, only a caregiver could set any of this up, so that the person never set anything up, and the store was recorded without the way Grace orders from it.

```quint
type SecretClinicalNote = str
type SecretGroceryApiKey = str
pure def declassifyClinicalNotePresent(note: SecretClinicalNote): bool = note != ""
pure def declassifyToGroceryHeader(key: SecretGroceryApiKey): str = key
type GroceryActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | GroceryAgent | MerchantObserver
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type DeliveryKind = Groceries | Meals
type GroceryChannel = InstacartList | KrogerCart | MealSite
type SubstitutionPolicy = PickSimilar | AskCaregiver | SkipAndRefund
type ArrivalAnswer = AllCame | NoneCame | SomeMissing
type Evidence = NoEvidence | ConfirmationPage | VendorMessage | PersonSaidYes
type OrderProblem = NoProblem | ItemsMissing | NotArrived
type OrderPhase = Reviewing | AwaitingCoSign | AtCheckout | Placed | OnTheWay | Unobserved | Delivered | Problem | Settled | Cancelled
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
  coSignedBy: Tapper,
  coSignedRevision: int,
  caregiverDeclined: bool,
  tappedBy: Tapper,
  deliveryNote: str,
  clinicalNote: SecretClinicalNote,
  receiptRef: str,
  evidence: Evidence,
  problem: OrderProblem,
  missingItems: int,
  windowEnd: int,
  endedAt: int
}
type Staple = { name: str, everyDays: int, lastDelivered: int }
type Deliveries = {
  orders: List[DeliveryOrder],
  storesSetUp: Set[DeliveryKind],
  storeChannels: Set[GroceryChannel],
  spendCapCents: int,
  askEveryTime: bool,
  substitution: SubstitutionPolicy,
  staples: List[Staple],
  clock: int
}

pure val initial: Deliveries = {
  orders: List(),
  storesSetUp: Set(),
  storeChannels: Set(),
  spendCapCents: 12000,
  askEveryTime: false,
  substitution: PickSimilar,
  staples: List(),
  clock: 0
}

pure def isGroceryCaregiver(by: GroceryActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isListMember(by: GroceryActor): bool =
  by == SeniorOwner or isGroceryCaregiver(by)

pure def orderTapOf(by: GroceryActor): Tapper =
  if (by == SeniorOwner) PersonOnTablet else if (isGroceryCaregiver(by)) CaregiverInCompanion else NoTap

pure def channelFits(kind: DeliveryKind, channel: GroceryChannel): bool =
  match kind {
    | Groceries => channel == InstacartList or channel == KrogerCart
    | Meals => channel == MealSite
  }

pure def canSetUpStore(d: Deliveries, kind: DeliveryKind, channel: GroceryChannel, by: GroceryActor): bool =
  isListMember(by) and channelFits(kind, channel) and not(d.storeChannels.exists(c => channelFits(kind, c)))

pure def setUpStore(d: Deliveries, kind: DeliveryKind, channel: GroceryChannel, by: GroceryActor): Deliveries =
  { ...d, storesSetUp: d.storesSetUp.union(Set(kind)), storeChannels: d.storeChannels.union(Set(channel)) }

pure def canConfigureGroceryPolicy(d: Deliveries, spendCapCents: int, askEveryTime: bool, policy: SubstitutionPolicy, by: GroceryActor): bool =
  spendCapCents > 0 and isListMember(by)

pure def configureGroceryPolicy(d: Deliveries, spendCapCents: int, askEveryTime: bool, policy: SubstitutionPolicy, by: GroceryActor): Deliveries =
  { ...d, spendCapCents: spendCapCents, askEveryTime: askEveryTime, substitution: policy }

pure def canSetStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): bool =
  isListMember(by) and stapleName != "" and everyDays > 0 and not(d.staples.some(s => s.name == stapleName))

pure def setStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): Deliveries =
  { ...d, staples: d.staples.append({ name: stapleName, everyDays: everyDays, lastDelivered: d.clock }) }

pure def canRemoveStaple(d: Deliveries, stapleName: str, by: GroceryActor): bool =
  isListMember(by) and d.staples.some(s => s.name == stapleName)

pure def removeStaple(d: Deliveries, stapleName: str, by: GroceryActor): Deliveries =
  { ...d, staples: d.staples.select(s => s.name != stapleName) }

pure def alwaysPositiveSpendCapAndValidCounts(d: Deliveries): bool =
  d.spendCapCents > 0 and d.clock >= 0 and d.staples.every(s => s.name != "" and s.everyDays > 0)
```

## Story: Restock the usual

> As Margaret, I want Grace to notice when my usual groceries are due ("Milk, eggs and 4 more are due"), show me a cart I can tap items out of or add to by voice, and order it with my own taps on the store's page.

### Grace may build and change a cart, which only reviews it

Grace, the person or a caregiver can build a cart for a kind of delivery whose store is set up, through the way Grace orders from that store, when no order of that kind is open: its items, its total, whether it holds a restricted item and a delivery note for the store that the person writes. The total is exact when the store priced it; until a store prices the cart it is not known and carries no amount (zero), and the tablet shows the items and how many of each, never a made-up price. Any change to the cart makes a new revision and clears an earlier OK. The clinical note travels with the cart inside Grace only; the store gets the delivery note. A cart needs the caregiver's OK when its known total is over the delivery limit, it holds a restricted item, or she asked to be asked every time; a total not known yet is over no limit. Changed by the owner's decision of 2026-12-07: before it, every cart carried an amount, which the tablet made up from fixed prices, and could be built through a way of ordering that was never set up.

```quint
pure def isOpenOrder(p: OrderPhase): bool =
  p != Delivered and p != Problem and p != Settled and p != Cancelled

pure def cartNeedsOk(d: Deliveries, totalCents: int, restricted: bool): bool =
  d.askEveryTime or restricted or totalCents > d.spendCapCents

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
  d.storeChannels.contains(channel) and
  id != "" and not(hasOrder(d, id)) and not(d.orders.some(o => o.kind == kind and isOpenOrder(o.phase))) and
  itemCount > 0 and totalCents >= 0 and (totalKnown implies totalCents > 0) and deliveryNote != ""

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
      coSignNeeded: cartNeedsOk(d, totalCents, restricted),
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
      windowEnd: 0,
      endedAt: 0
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
          coSignNeeded: cartNeedsOk(d, totalCents, restricted),
          coSignedBy: NoTap,
          coSignedRevision: 0,
          caregiverDeclined: false }
      else o) }

pure def cartIsSound(o: DeliveryOrder): bool =
  o.itemCount > 0 and o.totalCents >= 0 and (o.totalKnown implies o.totalCents > 0) and o.revision >= 1 and o.deliveryNote != "" and channelFits(o.kind, o.channel) and
  (o.restricted implies o.coSignNeeded) and o.missingItems >= 0 and o.endedAt >= 0 and
  (o.coSignedBy != NoTap implies o.coSignedRevision == o.revision) and
  (o.coSignedBy == NoTap implies o.coSignedRevision == 0)

pure def alwaysCartIsSound(d: Deliveries): bool =
  d.orders.every(o => cartIsSound(o))
```

### Only the person's own tap starts checkout, on the store's page on her tablet

`submitGroceryCart` is the person's tap on "Check out at Hillside Market". It opens the store's page with the cart filled, where the person taps each real button, Place order included; Grace taps none, and neither does the caregiver, whose phone does not show the store's page. When the cart needs the caregiver's OK, the person's tap ("Ask Susan to OK it") asks her instead, and Check out is enabled again only by the caregiver's Approve of that exact revision ("Susan said yes. Tap Check out when you're ready."). Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's grocery agent could submit an approved cart. Changed by the plan of 2026-12-03 (XC-2): before it, the caregiver could also check out herself from the Companion, though the store's last button is only on the tablet.

```quint
pure def coSignHolds(o: DeliveryOrder): bool =
  not(o.coSignNeeded) or (o.coSignedBy == CaregiverInCompanion and o.coSignedRevision == o.revision)

pure def canSubmitGroceryCart(d: Deliveries, id: str, by: GroceryActor): bool =
  by == SeniorOwner and d.orders.some(o => o.id == id and o.phase == Reviewing and coSignHolds(o))

pure def submitGroceryCart(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Reviewing and coSignHolds(o)) { ...o, phase: AtCheckout, tappedBy: orderTapOf(by) } else o) }

pure def isTappedPhase(p: OrderPhase): bool =
  p == AtCheckout or p == Placed or p == OnTheWay or p == Unobserved or p == Delivered or p == Problem or p == Settled

pure def onlyATapOrdered(o: DeliveryOrder): bool =
  (isTappedPhase(o.phase) implies o.tappedBy == PersonOnTablet) and
  ((isTappedPhase(o.phase) and o.coSignNeeded) implies
    (o.coSignedBy == CaregiverInCompanion and o.coSignedRevision == o.revision))

pure def alwaysOnlyATapPlaces(d: Deliveries): bool =
  d.orders.every(o => onlyATapOrdered(o))
```

### An order counts as placed only on the store's confirmation, and moves on only on what is observed

The store's confirmation page, with its order number and delivery window, moves an order from checkout to placed; before it, an order has no order number (discovered by the proof: without it, starting checkout could not be shown to leave no order number on the order). If the person leaves the page without placing it, it stays at checkout ("Finish your order"). Then only the store's own messages move it on the way, delivered, with items missing, or cancelled on the store's page. When nothing is seen by an hour after the window's end, Grace asks "Did your groceries come?", and the person's or a caregiver's answer (Yes, No, or "Some are missing") is the observation. A delivered grocery order marks the staples delivered. The time an order came, or was found wanting, is kept so the card shows it for that day only.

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
          evidence: VendorMessage,
          endedAt: d.clock }
      else o) }
}

pure def canMarkUnobserved(d: Deliveries, id: str, by: GroceryActor): bool =
  by == GroceryAgent and d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == OnTheWay) and d.clock >= o.windowEnd + 60)

pure def markUnobserved(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == OnTheWay) and d.clock >= o.windowEnd + 60) { ...o, phase: Unobserved } else o) }

pure def problemFor(answer: ArrivalAnswer): OrderProblem =
  match answer {
    | AllCame => NoProblem
    | NoneCame => NotArrived
    | SomeMissing => ItemsMissing
  }

pure def canAnswerDidItCome(d: Deliveries, id: str, answer: ArrivalAnswer, by: GroceryActor): bool =
  isListMember(by) and d.orders.some(o => o.id == id and o.phase == Unobserved)

pure def answerDidItCome(d: Deliveries, id: str, answer: ArrivalAnswer, by: GroceryActor): Deliveries = {
  val groceries = d.orders.some(o => o.id == id and o.phase == Unobserved and o.kind == Groceries)
  { ...d,
    staples: if (answer != NoneCame and groceries) deliveredStaples(d, Groceries) else d.staples,
    orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Unobserved)
        { ...o,
          phase: if (answer == AllCame) Delivered else Problem,
          evidence: if (answer == AllCame) PersonSaidYes else o.evidence,
          problem: problemFor(answer),
          endedAt: d.clock }
      else o) }
}

pure def canObserveOrderCancelled(d: Deliveries, id: str, by: GroceryActor): bool =
  by == MerchantObserver and d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == OnTheWay))

pure def observeOrderCancelled(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == OnTheWay)) { ...o, phase: Cancelled, endedAt: d.clock } else o) }

pure def canAdvanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): bool =
  by == GroceryAgent and minutes > 0

pure def advanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): Deliveries =
  { ...d, clock: d.clock + minutes }

pure def statusWasObserved(o: DeliveryOrder): bool =
  ((o.phase == Placed or o.phase == OnTheWay or o.phase == Unobserved or o.phase == Delivered or o.phase == Problem or o.phase == Settled) implies
    o.receiptRef != "" and o.evidence != NoEvidence and o.windowEnd > 0) and
  ((o.phase == Reviewing or o.phase == AwaitingCoSign or o.phase == AtCheckout) implies o.receiptRef == "") and
  ((o.phase == Problem or o.phase == Settled) implies o.problem != NoProblem) and
  (o.phase == Delivered implies o.problem == NoProblem)

pure def alwaysConfirmedOrderHasReceipt(d: Deliveries): bool =
  d.orders.every(o => statusWasObserved(o))
```

### A problem with an order is settled by the person's Got it or the store's refund

An order with items missing or that never came shows "Problem with your order" until the person or a caregiver taps "Got it", or the store reports that it refunded the order. Settling it changes nothing at the store; it only takes the problem off the card. Changed by the plan of 2026-12-03 (RI-3): before it, nothing led out of a problem, and one missing item pinned "Problem with order" to the card for good.

```quint
pure def canSettleProblem(d: Deliveries, id: str, by: GroceryActor): bool =
  (isListMember(by) or by == MerchantObserver) and d.orders.some(o => o.id == id and o.phase == Problem)

pure def settleProblem(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Problem) { ...o, phase: Settled, endedAt: d.clock } else o) }

pure def sometimesProblemSettled(d: Deliveries): bool =
  d.orders.some(o => o.phase == Settled)
```

## Story: Over the limit

> As Susan, I want any order over our delivery limit or with a restricted item to wait for my Approve of that exact cart, and I want to be able to say not now so that Margaret is told.

### An OK covers one revision of the cart, and Not now returns it to the person

The person's tap on "Ask Susan to OK it" asks the caregiver about the current revision, when no OK is on it. The caregiver's Approve of that revision re-enables Check out for the person, or Not now returns it with "Susan said not now" shown. Approve never places the order, because the last button is on the store's page.

```quint
pure def canRequestCoSign(d: Deliveries, id: str, by: GroceryActor): bool =
  by == SeniorOwner and
  d.orders.some(o => o.id == id and o.phase == Reviewing and o.coSignNeeded and o.coSignedBy == NoTap)

pure def requestCoSign(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Reviewing and o.coSignNeeded and o.coSignedBy == NoTap)
        { ...o, phase: AwaitingCoSign, caregiverDeclined: false }
      else o) }

pure def canApproveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): bool =
  isGroceryCaregiver(by) and d.orders.some(o => o.id == id and o.phase == AwaitingCoSign and o.revision == rev)

pure def approveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == AwaitingCoSign and o.revision == rev)
        { ...o, phase: Reviewing, coSignedBy: CaregiverInCompanion, coSignedRevision: rev, caregiverDeclined: false }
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
      if (o.id == id and (o.phase == Reviewing or o.phase == AwaitingCoSign or o.phase == AtCheckout)) { ...o, phase: Cancelled, endedAt: d.clock } else o) }
```

## Story: See delivery on Home

> As Margaret, I want the Delivery card to tell me in one line what matters now: finish my order, a problem, did it come, waiting for Susan, arriving, came today, ready to check out, or what is due to restock, and nothing from another day.

### The Home card shows the most urgent order under way or one that ended today, or what is due

Most urgent first: "Finish your order" (left at the store's checkout), "Problem with your order", "Did your groceries come?", "Waiting for Susan", "Susan said not now", "Arriving 2–4 pm" (placed or on the way), "Came at 3:12 pm" (only on the day it came), "Ready to check out" (a cart being reviewed, with or without Susan's yes), then, when a staple is due within a day, how many are due ("Milk, eggs and 4 more are due"). Before any store is set up it says "Not set up" with "Tap to set up groceries.", and otherwise "Nothing on the way". Changed by the owner's decision of 2026-12-07: before it, the not-set-up line sent the person to her caregiver ("Susan can set this up from her phone.").

```quint
type DeliveryGlanceKind =
  DeliveryNotSetUp | NothingOnTheWay | RestockDue | ReadyToCheckOut | CameToday | Arriving
  | CaregiverSaidNo | WaitingForCaregiver | DidItCome | ProblemWithOrder | FinishYourOrder
type DeliveryGlance = { kind: DeliveryGlanceKind, orderId: str, dueCount: int, rank: int }

pure val nothingGlance: DeliveryGlance = { kind: NothingOnTheWay, orderId: "", dueCount: 0, rank: 0 }

pure def stapleDue(d: Deliveries, s: Staple): bool =
  s.lastDelivered + s.everyDays * 1440 <= d.clock + 1440

pure def dueStaples(d: Deliveries): int =
  if (d.storesSetUp.contains(Groceries)) d.staples.select(s => stapleDue(d, s)).length() else 0

pure def deliveryGlanceOf(o: DeliveryOrder, clock: int): DeliveryGlance =
  if (o.phase == AtCheckout) { kind: FinishYourOrder, orderId: o.id, dueCount: 0, rank: 10 }
  else if (o.phase == Problem) { kind: ProblemWithOrder, orderId: o.id, dueCount: 0, rank: 9 }
  else if (o.phase == Unobserved) { kind: DidItCome, orderId: o.id, dueCount: 0, rank: 8 }
  else if (o.phase == AwaitingCoSign) { kind: WaitingForCaregiver, orderId: o.id, dueCount: 0, rank: 7 }
  else if (o.phase == Reviewing and o.caregiverDeclined) { kind: CaregiverSaidNo, orderId: o.id, dueCount: 0, rank: 6 }
  else if (o.phase == Placed or o.phase == OnTheWay) { kind: Arriving, orderId: o.id, dueCount: 0, rank: 5 }
  else if (o.phase == Delivered and o.endedAt / 1440 == clock / 1440) { kind: CameToday, orderId: o.id, dueCount: 0, rank: 4 }
  else if (o.phase == Reviewing) { kind: ReadyToCheckOut, orderId: o.id, dueCount: 0, rank: 3 }
  else nothingGlance

pure def deliveryGlance(d: Deliveries): DeliveryGlance = {
  val due = dueStaples(d)
  if (d.storesSetUp.size() == 0) { kind: DeliveryNotSetUp, orderId: "", dueCount: 0, rank: 0 }
  else d.orders.foldl(
    if (due > 0) { kind: RestockDue, orderId: "", dueCount: due, rank: 2 } else nothingGlance,
    (best, o) => if (deliveryGlanceOf(o, d.clock).rank > best.rank) deliveryGlanceOf(o, d.clock) else best)
}

pure def cardLineIsCurrent(o: DeliveryOrder, clock: int): bool =
  deliveryGlanceOf(o, clock).rank > 0 implies (isOpenOrder(o.phase) or o.phase == Problem or o.endedAt / 1440 == clock / 1440)

pure def alwaysCardShowsOnlyAnOrderUnderWayOrToday(d: Deliveries): bool =
  d.orders.every(o => cardLineIsCurrent(o, d.clock))

pure def sometimesHomeSuggestsARestock(d: Deliveries): bool =
  deliveryGlance(d).kind == RestockDue
```

## Orders placed, approved, confirmed by the person, missing items, settled and cancelled are reachable

### Each kind of order is reachable

```quint
pure val idValues = Set("order-1", "order-2")
pure val itemCountValues = Set(3, 12)
pure val totalCentsValues = Set(0, 6500, 15000)
pure val deliveryNoteValues = Set("Leave bags inside screened porch")
pure val clinicalNoteValues = Set("Type 2 diabetes low-glycemic diet")
pure val spendCapCentsValues = Set(12000)
pure val receiptRefValues = Set("instacart-ord-4421")
pure val windowEndValues = Set(240)
pure val missingItemsValues = Set(0, 2)
pure val stapleNameValues = Set("milk")
pure val everyDaysValues = Set(7)
pure val minutesValues = Set(60, 1440, 10080)
pure val revValues = Set(1, 2)

pure def sometimesUnderCapDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and not(o.coSignNeeded) and o.tappedBy == PersonOnTablet and o.evidence == VendorMessage)

pure def sometimesOverCapCoSignedDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.coSignNeeded and o.coSignedBy == CaregiverInCompanion and o.tappedBy == PersonOnTablet)

pure def sometimesPersonSaidItCame(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.evidence == PersonSaidYes)

pure def sometimesPersonSaidSomeAreMissing(d: Deliveries): bool =
  d.orders.some(o => o.phase == Problem and o.problem == ItemsMissing and o.evidence == ConfirmationPage)

pure def sometimesMealDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.kind == Meals)

pure def sometimesCaregiverDeclinedOrder(d: Deliveries): bool =
  d.orders.some(o => o.caregiverDeclined)

pure def sometimesItemsMissing(d: Deliveries): bool =
  d.orders.some(o => o.phase == Problem and o.problem == ItemsMissing)

pure def sometimesGroceryCancelled(d: Deliveries): bool =
  d.orders.some(o => o.phase == Cancelled)

pure def sometimesDeliveryLeftTheCardNextDay(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered) and deliveryGlance(d).rank < 4

pure val eval_witness_sometimesUnderCapDelivered = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeOnTheWay", "order-1", MerchantObserver),
  ("observeDelivered", "order-1", 0, MerchantObserver)
)

pure val eval_witness_sometimesOverCapCoSignedDelivered = (
  ("setUpStore", Groceries, KrogerCart, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, 12, 15000, true, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("approveGroceryCart", "order-1", 1, PrimaryCaregiver),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 0, MerchantObserver)
)

pure val eval_witness_sometimesPersonSaidItCame = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("markUnobserved", "order-1", GroceryAgent),
  ("answerDidItCome", "order-1", AllCame, SeniorOwner)
)

pure val eval_witness_sometimesPersonSaidSomeAreMissing = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("markUnobserved", "order-1", GroceryAgent),
  ("answerDidItCome", "order-1", SomeMissing, SeniorOwner)
)

pure val eval_witness_sometimesMealDelivered = (
  ("setUpStore", Meals, MealSite, PrimaryCaregiver),
  ("buildReviewableCart", "order-2", Meals, MealSite, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", SeniorOwner),
  ("submitGroceryCart", "order-2", SeniorOwner),
  ("confirmGroceryOrder", "order-2", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-2", 0, MerchantObserver)
)

pure val eval_witness_sometimesCaregiverDeclinedOrder = (
  ("setUpStore", Groceries, KrogerCart, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, 12, 15000, true, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("declineGroceryCart", "order-1", PrimaryCaregiver)
)

pure val eval_witness_sometimesItemsMissing = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 2, MerchantObserver)
)

pure val eval_witness_sometimesProblemSettled = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 2, MerchantObserver),
  ("settleProblem", "order-1", SeniorOwner)
)

pure val eval_witness_sometimesHomeSuggestsARestock = (
  ("setUpStore", Groceries, InstacartList, SeniorOwner),
  ("setStaple", "milk", 7, SeniorOwner),
  ("advanceDeliveryClock", 10080, GroceryAgent)
)

pure val eval_witness_sometimesDeliveryLeftTheCardNextDay = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", 240, MerchantObserver),
  ("observeDelivered", "order-1", 0, MerchantObserver),
  ("advanceDeliveryClock", 1440, GroceryAgent)
)

pure val eval_witness_sometimesGroceryCancelled = (
  ("setUpStore", Groceries, InstacartList, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, 3, 6500, false, false, "Leave bags inside screened porch", "Type 2 diabetes low-glycemic diet", GroceryAgent),
  ("cancelGroceryOrder", "order-1", SeniorOwner)
)
```
