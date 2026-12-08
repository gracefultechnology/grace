# Delivery: groceries and meals ordered by a person's own tap

Delivery orders groceries or meals through MealMe's direct fulfillment API (`MealMeGrocery`, `MealMeMeals`) or legacy store web pages (`InstacartList`, `KrogerCart`, `MealSite`). Grace recommends deliverable stores deterministically, builds and diffs reviewable carts from household staples, standing-order plans, or spoken/typed requests, fetches itemized quotes with a canonical `quoteHash` and expiry, checks the delivery window against the calendar, and reads the store, itemized total, pre-authorization weight hold, and window aloud. Grace never submits, charges, or auto-places an order.

Under the household spending limit with no restricted item and without "Ask me every time", only the person's own tap on the tablet (`PersonOnTablet`) submits the exact quoted `(orderId, revision, quoteHash)`. When caregiver co-sign is required (over the spending limit, restricted item, or "Ask me every time"), the person taps "Ask Susan to OK it": on direct MealMe channels, the caregiver's own tap on Approve in Companion (`CaregiverInCompanion`) submits that exact `(orderId, revision, quoteHash)` directly (matching Rides and Bill Pay), while on legacy third-party store web pages Approve re-enables Check out on the tablet. Direct submissions enter a durable `Submitting` / `Uncertain` lock (`uncertainLocked == true`) bound to a deterministic `idempotencyKey` so crashes, timeouts, or retries can never double-submit.

An order counts as placed only when Grace observes the provider's confirmation (`receiptRef` and, for MealMe, `mealmeOrderId`), and advances through `StoreAccepted`, `Shopping`, `SubstitutionPending`, `OnTheWay`, `Delivered`, `Problem`, `Settled`, or `Cancelled` only on verified provider observations (`MerchantObserver`) or the person's fallback answer to "Did your groceries come?" an hour past `windowEnd` (`Unobserved`). Recurring standing orders trigger only a reviewable draft with `tappedBy == NoTap` and `approvedQuoteHash == ""`, never a silent charge. A medicine refill is not a delivery order: the Delivery Medicine tile opens the refill in [Medicines](./medicationsAndRefills.md). Clinical dietary notes (`SecretClinicalNote`) and gate/door access codes (`SecretDeliveryAccessCode`) remain Zone-1 secrets; clinical notes never cross to a store, and access codes leave only at MealMe checkout egress. The Home card shows the single most urgent order in one line, and nothing that ended before today.

Times are minutes on one clock, and a day is 1440 minutes. Money is in cents. Each order is keyed by its distinct `id`; at most one order of each kind is open at a time.

## Story: Set up stores, spending limits, staples, and standing order plans

> As Margaret or Susan, I want to connect grocery stores and restaurants, manage household staples, delivery substitution defaults, and standing-order reminders, while keeping the caregiver-controlled spending limit and "Ask me every time" guardrail intact.

### Either the person or a caregiver connects stores, staples, substitution defaults, and standing plans, while only a caregiver sets spending limits

A kind of delivery (`Groceries` or `Meals`) can be ordered, and shows its tile, only after a household member (`SeniorOwner` or a caregiver) connects a store for it; with none connected the Home card says "Not set up". Changed for MealMe self-service onboarding: previously only a caregiver could connect stores and manage staples; now `SeniorOwner` may also connect stores, set staples, update the substitution default, and configure standing-order plans, while only a caregiver may change `spendCapCents` or `askEveryTime` (`configureGroceryPolicy`).

```quint
type SecretClinicalNote = str
type SecretGroceryApiKey = str
type SecretMealMeApiKey = str
type SecretDeliveryAccessCode = str
pure def declassifyClinicalNotePresent(note: SecretClinicalNote): bool = note != ""
pure def declassifyToGroceryHeader(key: SecretGroceryApiKey): str = key
pure def declassifyMealMeApiKeyPresent(key: SecretMealMeApiKey): bool = key != ""
pure def declassifyToMealMeIdTokenHeader(key: SecretMealMeApiKey): str = key
pure def declassifyDeliveryAccessCodePresent(code: SecretDeliveryAccessCode): bool = code != ""
pure def declassifyToMealMeCheckoutDropoff(code: SecretDeliveryAccessCode): str = code

type GroceryActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | GroceryAgent | MerchantObserver
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type DeliveryKind = Groceries | Meals
type GroceryChannel = InstacartList | KrogerCart | MealSite | MealMeGrocery | MealMeMeals
type FulfillmentMode = Delivery | Pickup
type SubstitutionPolicy = PickSimilar | AskMeFirst | AskCaregiver | SkipAndRefund
type SubstitutionResolution = SubPending | SubApproved | SubPickedBackup | SubRefunded
type ArrivalAnswer = AllCame | NoneCame | SomeMissing
type Evidence = NoEvidence | ConfirmationPage | VendorMessage | PersonSaidYes
type OrderProblem = NoProblem | ItemsMissing | NotArrived | StoreRejected | PaymentDeclined
type StorePriority = BestOverall | LowestCost | Fastest | BestMatch
type OrderPhase =
  | Reviewing
  | Quoted
  | AwaitingCoSign
  | AtCheckout
  | Submitting
  | Uncertain
  | Placed
  | StoreAccepted
  | Shopping
  | SubstitutionPending
  | OnTheWay
  | Unobserved
  | Delivered
  | Problem
  | Settled
  | Cancelled
  | Failed

type StoreCandidate = {
  storeId: str,
  matchedItems: int,
  requestedItems: int,
  landedCostCents: int,
  etaMin: int,
  preferenceBoost: int,
  minimumMet: bool
}

type PendingSubstitution = {
  subId: str,
  orderId: str,
  originalItem: str,
  replacementItem: str,
  priceDeltaCents: int,
  expiresAt: int,
  status: SubstitutionResolution
}

type StandingOrderPlan = {
  planId: str,
  kind: DeliveryKind,
  storeId: str,
  cadenceDays: int,
  preferredWindowStartMin: int,
  nextPromptAt: int,
  enabled: bool
}

type DeliveryOrder = {
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  storeId: str,
  fulfillmentMode: FulfillmentMode,
  itemCount: int,
  subtotalCents: int,
  deliveryFeeCents: int,
  serviceFeeCents: int,
  smallOrderFeeCents: int,
  taxCents: int,
  tipCents: int,
  promoDiscountCents: int,
  estWeightBufferCents: int,
  totalCents: int,
  preAuthHoldCents: int,
  minimumMet: bool,
  totalKnown: bool,
  finalTotalCents: int,
  refundedCents: int,
  quoteHash: str,
  quoteExpiresAt: int,
  approvedQuoteHash: str,
  restricted: bool,
  revision: int,
  phase: OrderPhase,
  coSignNeeded: bool,
  coSignedBy: Tapper,
  coSignedRevision: int,
  caregiverDeclined: bool,
  tappedBy: Tapper,
  uncertainLocked: bool,
  attemptCount: int,
  idempotencyKey: str,
  mealmeOrderId: str,
  trackingUrl: str,
  courierEtaMin: int,
  scheduledSlotId: str,
  windowStartMin: int,
  windowEndMin: int,
  windowEnd: int,
  dropoffPreference: str,
  deliveryNote: str,
  clinicalNote: SecretClinicalNote,
  accessCode: SecretDeliveryAccessCode,
  substitutionOverride: SubstitutionPolicy,
  receiptRef: str,
  evidence: Evidence,
  problem: OrderProblem,
  missingItems: int,
  endedAt: int
}

type Staple = { name: str, everyDays: int, lastDelivered: int }

type Deliveries = {
  orders: List[DeliveryOrder],
  substitutions: List[PendingSubstitution],
  standingOrders: List[StandingOrderPlan],
  storesSetUp: Set[DeliveryKind],
  spendCapCents: int,
  askEveryTime: bool,
  substitution: SubstitutionPolicy,
  staples: List[Staple],
  clock: int
}

pure val initial: Deliveries = {
  orders: List(),
  substitutions: List(),
  standingOrders: List(),
  storesSetUp: Set(),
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

pure def isMealMeChannel(channel: GroceryChannel): bool =
  channel == MealMeGrocery or channel == MealMeMeals

pure def canSetUpStore(d: Deliveries, kind: DeliveryKind, by: GroceryActor): bool =
  isListMember(by) and not(d.storesSetUp.contains(kind))

pure def setUpStore(d: Deliveries, kind: DeliveryKind, by: GroceryActor): Deliveries =
  { ...d, storesSetUp: d.storesSetUp.union(Set(kind)) }

pure def canConfigureGroceryPolicy(d: Deliveries, spendCapCents: int, askEveryTime: bool, policy: SubstitutionPolicy, by: GroceryActor): bool =
  spendCapCents > 0 and isGroceryCaregiver(by)

pure def configureGroceryPolicy(d: Deliveries, spendCapCents: int, askEveryTime: bool, policy: SubstitutionPolicy, by: GroceryActor): Deliveries =
  { ...d, spendCapCents: spendCapCents, askEveryTime: askEveryTime, substitution: policy }

pure def canSetSubstitutionPolicy(d: Deliveries, policy: SubstitutionPolicy, by: GroceryActor): bool =
  isListMember(by)

pure def setSubstitutionPolicy(d: Deliveries, policy: SubstitutionPolicy, by: GroceryActor): Deliveries =
  { ...d, substitution: policy }

pure def canSetStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): bool =
  isListMember(by) and stapleName != "" and everyDays > 0 and not(d.staples.some(s => s.name == stapleName))

pure def setStaple(d: Deliveries, stapleName: str, everyDays: int, by: GroceryActor): Deliveries =
  { ...d, staples: d.staples.append({ name: stapleName, everyDays: everyDays, lastDelivered: d.clock }) }

pure def canConfigureStandingOrder(
  d: Deliveries,
  planId: str,
  kind: DeliveryKind,
  storeId: str,
  cadenceDays: int,
  preferredWindowStartMin: int,
  planEnabled: bool,
  by: GroceryActor
): bool =
  isListMember(by) and d.storesSetUp.contains(kind) and planId != "" and storeId != "" and
  cadenceDays > 0 and preferredWindowStartMin >= 0 and preferredWindowStartMin < 1440 and
  not(d.standingOrders.some(p => p.planId == planId))

pure def configureStandingOrder(
  d: Deliveries,
  planId: str,
  kind: DeliveryKind,
  storeId: str,
  cadenceDays: int,
  preferredWindowStartMin: int,
  planEnabled: bool,
  by: GroceryActor
): Deliveries =
  { ...d, standingOrders: d.standingOrders.append({
      planId: planId,
      kind: kind,
      storeId: storeId,
      cadenceDays: cadenceDays,
      preferredWindowStartMin: preferredWindowStartMin,
      nextPromptAt: d.clock + cadenceDays * 1440,
      enabled: planEnabled
    }) }

pure def alwaysPositiveSpendCapAndValidCounts(d: Deliveries): bool =
  d.spendCapCents > 0 and d.clock >= 0 and
  d.staples.every(s => s.name != "" and s.everyDays > 0) and
  d.standingOrders.every(p =>
    p.planId != "" and p.storeId != "" and p.cadenceDays > 0 and
    p.preferredWindowStartMin >= 0 and p.preferredWindowStartMin < 1440) and
  d.substitutions.every(s =>
    s.subId != "" and s.orderId != "" and s.originalItem != "" and s.replacementItem != "")
```

### Store recommendation scores candidates deterministically by match rate, landed cost, ETA, preferences, and order minimum

Candidate stores are scored by a pure integer function over matched items, landed cost, estimated minutes to arrival, household preference boost, and whether the order minimum is met, parameterized by the chosen `StorePriority` (`BestOverall`, `LowestCost`, `Fastest`, `BestMatch`). Meeting the store minimum always strictly improves a candidate's score over failing it.

```quint
pure def matchPct(c: StoreCandidate): int =
  if (c.requestedItems > 0) (c.matchedItems * 100) / c.requestedItems else 0

pure def minPenalty(c: StoreCandidate): int =
  if (c.minimumMet) 0 else 5000

pure def scoreStoreCandidate(c: StoreCandidate, priority: StorePriority): int = {
  val m = matchPct(c)
  val costTerm = c.landedCostCents / 100
  val minPen = minPenalty(c)
  match priority {
    | BestOverall => m * 100 + c.preferenceBoost * 20 - costTerm * 10 - c.etaMin * 5 - minPen
    | LowestCost => m * 40 + c.preferenceBoost * 10 - costTerm * 50 - c.etaMin * 2 - minPen
    | Fastest => m * 40 + c.preferenceBoost * 10 - costTerm * 5 - c.etaMin * 40 - minPen
    | BestMatch => m * 200 + c.preferenceBoost * 25 - costTerm * 5 - c.etaMin * 3 - minPen
  }
}

pure def lawMeetingMinimumImprovesStoreScore(c: StoreCandidate, priority: StorePriority): bool =
  scoreStoreCandidate({ ...c, minimumMet: true }, priority) >
    scoreStoreCandidate({ ...c, minimumMet: false }, priority)
```

## Story: Build, diff, quote, and trigger draft carts without ever silently charging

> As Margaret, I want Grace to notice when my usual groceries or weekly standing plan are due, compare stores, build and edit a reviewable cart, and fetch an itemized quote with exact fees, taxes, tip, and pre-authorization hold before I ever tap to order.

### Grace builds, edits, and quotes carts, and standing orders create only unapproved drafts

Grace, the person, or a caregiver can build a reviewable cart for a connected kind of delivery when no order of that kind is open. Triggering a due `StandingOrderPlan` creates only a `Reviewing` cart with `tappedBy == NoTap`, `approvedQuoteHash == ""`, and `uncertainLocked == false` — never submitting or charging. Any change to the cart increments `revision`, clears the prior quote and approval, and returns to `Reviewing`. Fetching an itemized quote (`quoteGroceryCart`) validates non-negative fees, enforces zero delivery fee and tip on `Pickup`, computes `totalCents` and `preAuthHoldCents = totalCents + estWeightBufferCents`, sets `quoteHash` and `quoteExpiresAt`, clears any earlier approval, and moves the order to `Quoted`.

```quint
pure def channelFits(kind: DeliveryKind, channel: GroceryChannel): bool =
  match kind {
    | Groceries => channel == InstacartList or channel == KrogerCart or channel == MealMeGrocery
    | Meals => channel == MealSite or channel == MealMeMeals
  }

pure def isOpenOrder(p: OrderPhase): bool =
  p != Delivered and p != Problem and p != Settled and p != Cancelled and p != Failed

pure def needsCoSign(d: Deliveries, totalCents: int, restricted: bool): bool =
  d.askEveryTime or restricted or totalCents > d.spendCapCents

pure def cartNeedsOk(d: Deliveries, totalCents: int, restricted: bool): bool =
  needsCoSign(d, totalCents, restricted)

pure def quoteStillValid(o: DeliveryOrder, clock: int): bool =
  o.quoteHash != "" and o.quoteExpiresAt > clock and o.minimumMet and o.totalCents > 0

pure def hasOrder(d: Deliveries, id: str): bool = d.orders.some(o => o.id == id)

pure def makeDraftOrder(
  d: Deliveries,
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  storeId: str,
  fulfillmentMode: FulfillmentMode,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  deliveryNote: str,
  dropoffPreference: str,
  clinicalNote: SecretClinicalNote,
  accessCode: SecretDeliveryAccessCode
): DeliveryOrder = {
  id: id,
  kind: kind,
  channel: channel,
  storeId: storeId,
  fulfillmentMode: fulfillmentMode,
  itemCount: itemCount,
  subtotalCents: totalCents,
  deliveryFeeCents: 0,
  serviceFeeCents: 0,
  smallOrderFeeCents: 0,
  taxCents: 0,
  tipCents: 0,
  promoDiscountCents: 0,
  estWeightBufferCents: 0,
  totalCents: totalCents,
  preAuthHoldCents: totalCents,
  minimumMet: true,
  totalKnown: totalKnown,
  finalTotalCents: 0,
  refundedCents: 0,
  quoteHash: "",
  quoteExpiresAt: 0,
  approvedQuoteHash: "",
  restricted: restricted,
  revision: 1,
  phase: Reviewing,
  coSignNeeded: needsCoSign(d, totalCents, restricted),
  coSignedBy: NoTap,
  coSignedRevision: 0,
  caregiverDeclined: false,
  tappedBy: NoTap,
  uncertainLocked: false,
  attemptCount: 0,
  idempotencyKey: "",
  mealmeOrderId: "",
  trackingUrl: "",
  courierEtaMin: 0,
  scheduledSlotId: "",
  windowStartMin: 0,
  windowEndMin: 0,
  windowEnd: 0,
  dropoffPreference: dropoffPreference,
  deliveryNote: deliveryNote,
  clinicalNote: clinicalNote,
  accessCode: accessCode,
  substitutionOverride: d.substitution,
  receiptRef: "",
  evidence: NoEvidence,
  problem: NoProblem,
  missingItems: 0,
  endedAt: 0
}

pure def canBuildReviewableCart(
  d: Deliveries,
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  storeId: str,
  fulfillmentMode: FulfillmentMode,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  deliveryNote: str,
  dropoffPreference: str,
  by: GroceryActor
): bool =
  (by == GroceryAgent or isListMember(by)) and d.storesSetUp.contains(kind) and channelFits(kind, channel) and
  id != "" and storeId != "" and not(hasOrder(d, id)) and
  not(d.orders.some(o => o.kind == kind and isOpenOrder(o.phase))) and
  itemCount > 0 and totalCents > 0 and deliveryNote != "" and dropoffPreference != ""

pure def buildReviewableCart(
  d: Deliveries,
  id: str,
  kind: DeliveryKind,
  channel: GroceryChannel,
  storeId: str,
  fulfillmentMode: FulfillmentMode,
  itemCount: int,
  totalCents: int,
  totalKnown: bool,
  restricted: bool,
  deliveryNote: str,
  dropoffPreference: str,
  clinicalNote: SecretClinicalNote,
  accessCode: SecretDeliveryAccessCode,
  by: GroceryActor
): Deliveries =
  { ...d, orders: d.orders.append(makeDraftOrder(
      d, id, kind, channel, storeId, fulfillmentMode, itemCount, totalCents, totalKnown,
      restricted, deliveryNote, dropoffPreference, clinicalNote, accessCode)) }

pure def canTriggerStandingOrder(
  d: Deliveries,
  planId: str,
  orderId: str,
  kind: DeliveryKind,
  storeId: str,
  channel: GroceryChannel,
  itemCount: int,
  estTotalCents: int,
  deliveryNote: str,
  dropoffPreference: str,
  by: GroceryActor
): bool =
  (by == GroceryAgent or isListMember(by)) and
  d.storesSetUp.contains(kind) and channelFits(kind, channel) and
  orderId != "" and not(hasOrder(d, orderId)) and
  not(d.orders.some(o => o.kind == kind and isOpenOrder(o.phase))) and
  itemCount > 0 and estTotalCents > 0 and deliveryNote != "" and dropoffPreference != "" and
  d.standingOrders.some(p =>
    p.planId == planId and p.kind == kind and p.storeId == storeId and
    p.enabled and d.clock >= p.nextPromptAt)

pure def triggerStandingOrder(
  d: Deliveries,
  planId: str,
  orderId: str,
  kind: DeliveryKind,
  storeId: str,
  channel: GroceryChannel,
  itemCount: int,
  estTotalCents: int,
  deliveryNote: str,
  dropoffPreference: str,
  clinicalNote: SecretClinicalNote,
  accessCode: SecretDeliveryAccessCode,
  by: GroceryActor
): Deliveries =
  { ...d,
    standingOrders: d.standingOrders.listMap(p =>
      if (p.planId == planId and p.enabled and d.clock >= p.nextPromptAt)
        { ...p, nextPromptAt: d.clock + p.cadenceDays * 1440 }
      else p),
    orders: d.orders.append(makeDraftOrder(
      d, orderId, kind, channel, storeId, Delivery, itemCount, estTotalCents, false,
      false, deliveryNote, dropoffPreference, clinicalNote, accessCode)) }

pure def cartMayChange(o: DeliveryOrder): bool =
  o.phase == Reviewing or o.phase == Quoted or o.phase == AwaitingCoSign or o.phase == Failed

pure def canChangeCart(d: Deliveries, id: str, itemCount: int, totalCents: int, restricted: bool, by: GroceryActor): bool =
  (by == GroceryAgent or isListMember(by)) and itemCount > 0 and totalCents > 0 and
  d.orders.some(o => o.id == id and cartMayChange(o))

pure def changeCart(d: Deliveries, id: str, itemCount: int, totalCents: int, restricted: bool, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and cartMayChange(o))
        { ...o,
          itemCount: itemCount,
          subtotalCents: totalCents,
          deliveryFeeCents: 0,
          serviceFeeCents: 0,
          smallOrderFeeCents: 0,
          taxCents: 0,
          tipCents: 0,
          promoDiscountCents: 0,
          estWeightBufferCents: 0,
          totalCents: totalCents,
          preAuthHoldCents: totalCents,
          totalKnown: false,
          quoteHash: "",
          quoteExpiresAt: 0,
          approvedQuoteHash: "",
          restricted: restricted,
          revision: o.revision + 1,
          phase: Reviewing,
          coSignNeeded: needsCoSign(d, totalCents, restricted),
          coSignedBy: NoTap,
          coSignedRevision: 0,
          caregiverDeclined: false,
          tappedBy: NoTap,
          problem: NoProblem,
          endedAt: 0 }
      else o) }

pure def quoteTotalCents(
  subtotalCents: int,
  deliveryFeeCents: int,
  serviceFeeCents: int,
  smallOrderFeeCents: int,
  taxCents: int,
  tipCents: int,
  promoDiscountCents: int
): int =
  subtotalCents + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + taxCents + tipCents - promoDiscountCents

pure def canQuoteGroceryCart(
  d: Deliveries,
  id: str,
  fulfillmentMode: FulfillmentMode,
  subtotalCents: int,
  deliveryFeeCents: int,
  serviceFeeCents: int,
  smallOrderFeeCents: int,
  taxCents: int,
  tipCents: int,
  promoDiscountCents: int,
  estWeightBufferCents: int,
  minimumMet: bool,
  quoteHash: str,
  quoteExpiresAt: int,
  scheduledSlotId: str,
  windowStartMin: int,
  windowEndMin: int,
  by: GroceryActor
): bool =
  (by == GroceryAgent or isListMember(by)) and
  subtotalCents > 0 and deliveryFeeCents >= 0 and serviceFeeCents >= 0 and smallOrderFeeCents >= 0 and
  taxCents >= 0 and tipCents >= 0 and promoDiscountCents >= 0 and estWeightBufferCents >= 0 and
  quoteTotalCents(subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents) > 0 and
  (fulfillmentMode == Pickup implies (deliveryFeeCents == 0 and tipCents == 0)) and
  quoteHash != "" and quoteExpiresAt > d.clock and
  windowStartMin >= 0 and windowEndMin >= windowStartMin and
  d.orders.some(o => o.id == id and (o.phase == Reviewing or o.phase == Quoted or o.phase == Failed))

pure def quoteGroceryCart(
  d: Deliveries,
  id: str,
  fulfillmentMode: FulfillmentMode,
  subtotalCents: int,
  deliveryFeeCents: int,
  serviceFeeCents: int,
  smallOrderFeeCents: int,
  taxCents: int,
  tipCents: int,
  promoDiscountCents: int,
  estWeightBufferCents: int,
  minimumMet: bool,
  quoteHash: str,
  quoteExpiresAt: int,
  scheduledSlotId: str,
  windowStartMin: int,
  windowEndMin: int,
  by: GroceryActor
): Deliveries = {
  val total = quoteTotalCents(subtotalCents, deliveryFeeCents, serviceFeeCents, smallOrderFeeCents, taxCents, tipCents, promoDiscountCents)
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Reviewing or o.phase == Quoted or o.phase == Failed))
        { ...o,
          fulfillmentMode: fulfillmentMode,
          subtotalCents: subtotalCents,
          deliveryFeeCents: deliveryFeeCents,
          serviceFeeCents: serviceFeeCents,
          smallOrderFeeCents: smallOrderFeeCents,
          taxCents: taxCents,
          tipCents: tipCents,
          promoDiscountCents: promoDiscountCents,
          estWeightBufferCents: estWeightBufferCents,
          totalCents: total,
          preAuthHoldCents: total + estWeightBufferCents,
          minimumMet: minimumMet,
          totalKnown: true,
          quoteHash: quoteHash,
          quoteExpiresAt: quoteExpiresAt,
          approvedQuoteHash: "",
          revision: o.revision + 1,
          phase: Quoted,
          coSignNeeded: needsCoSign(d, total, o.restricted),
          coSignedBy: NoTap,
          coSignedRevision: 0,
          caregiverDeclined: false,
          tappedBy: NoTap,
          scheduledSlotId: scheduledSlotId,
          windowStartMin: windowStartMin,
          windowEndMin: windowEndMin,
          problem: NoProblem,
          endedAt: 0 }
      else o) }
}

pure def cartIsSound(o: DeliveryOrder): bool =
  o.id != "" and o.itemCount > 0 and o.subtotalCents > 0 and o.totalCents > 0 and o.preAuthHoldCents >= o.totalCents and
  o.deliveryFeeCents >= 0 and o.serviceFeeCents >= 0 and o.smallOrderFeeCents >= 0 and
  o.taxCents >= 0 and o.tipCents >= 0 and o.promoDiscountCents >= 0 and o.estWeightBufferCents >= 0 and
  o.finalTotalCents >= 0 and o.refundedCents >= 0 and o.attemptCount >= 0 and o.courierEtaMin >= 0 and
  o.windowStartMin >= 0 and o.windowEndMin >= o.windowStartMin and
  o.revision >= 1 and o.storeId != "" and o.deliveryNote != "" and o.dropoffPreference != "" and
  channelFits(o.kind, o.channel) and
  (o.restricted implies o.coSignNeeded) and o.missingItems >= 0 and o.endedAt >= 0 and
  (o.coSignedBy != NoTap implies o.coSignedRevision == o.revision) and
  (o.coSignedBy == NoTap implies o.coSignedRevision == 0)

pure def alwaysCartIsSound(d: Deliveries): bool =
  d.orders.every(o => cartIsSound(o))
```

### Only a person's tap submits a quote-bound order, and uncertain submissions stay locked against duplicates

Under the spending limit without co-sign, only `SeniorOwner` (`PersonOnTablet`) may submit a valid quoted order: `submitMealMeOrder` transitions a direct MealMe order into `Submitting` with `uncertainLocked = true`, `approvedQuoteHash = quoteHash`, `attemptCount + 1`, and a non-empty `idempotencyKey`; `submitGroceryCart` transitions a legacy store-page order into `AtCheckout` with `approvedQuoteHash = quoteHash`. When co-sign is needed, `SeniorOwner` calls `requestCoSign` (`AwaitingCoSign`): on direct MealMe channels, the caregiver's tap on Approve (`approveMealMeOrder`) binds `(orderId, rev, expectedQuoteHash, idempotencyKey)` and submits directly into `Submitting` (`tappedBy = CaregiverInCompanion`, `uncertainLocked = true`); on legacy store web pages, `approveGroceryCart` records the co-sign and returns the cart to `Quoted` for `SeniorOwner` to tap Check out.

Rule change notice: `alwaysOnlyATapPlaces` was updated for direct MealMe API submission so `CaregiverInCompanion` is permitted as `tappedBy` exclusively when `isMealMeChannel(o.channel) and o.coSignNeeded and o.coSignedBy == CaregiverInCompanion and o.coSignedRevision == o.revision` (matching Rides and Bill Pay). Legacy third-party store web channels still require `tappedBy == PersonOnTablet`, and under-cap orders on every channel require `tappedBy == PersonOnTablet`.

If a MealMe checkout times out or crashes before confirmation, `markOrderUncertain` transitions `Submitting` to `Uncertain` while keeping `uncertainLocked == true`, blocking any duplicate submission (`stepUncertainPreventsDuplicateSubmit`) until `MerchantObserver` reconciles it to `Placed` (`confirmGroceryOrder`) or verified `Failed` (`failGrocerySubmission`).

```quint
pure def coSignHolds(o: DeliveryOrder): bool =
  not(o.coSignNeeded) or (o.coSignedBy == CaregiverInCompanion and o.coSignedRevision == o.revision)

pure def maySubmitOrder(
  d: Deliveries,
  o: DeliveryOrder,
  expectedRevision: int,
  expectedQuoteHash: str,
  by: GroceryActor
): bool =
  not(o.uncertainLocked) and
  o.revision == expectedRevision and
  o.quoteHash == expectedQuoteHash and
  quoteStillValid(o, d.clock) and (
    (by == SeniorOwner and o.phase == Quoted and not(o.coSignNeeded)) or
    (by == SeniorOwner and not(isMealMeChannel(o.channel)) and o.phase == Quoted and coSignHolds(o)) or
    (isGroceryCaregiver(by) and isMealMeChannel(o.channel) and o.phase == AwaitingCoSign and o.coSignNeeded)
  )

pure def canSubmitGroceryCart(d: Deliveries, id: str, by: GroceryActor): bool =
  by == SeniorOwner and
  d.orders.some(o =>
    o.id == id and not(isMealMeChannel(o.channel)) and o.phase == Quoted and
    quoteStillValid(o, d.clock) and coSignHolds(o) and not(o.uncertainLocked))

pure def submitGroceryCart(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and not(isMealMeChannel(o.channel)) and o.phase == Quoted and
          quoteStillValid(o, d.clock) and coSignHolds(o) and not(o.uncertainLocked))
        { ...o, phase: AtCheckout, tappedBy: orderTapOf(by), approvedQuoteHash: o.quoteHash }
      else o) }

pure def canSubmitMealMeOrder(
  d: Deliveries,
  id: str,
  expectedRevision: int,
  expectedQuoteHash: str,
  idempotencyKey: str,
  by: GroceryActor
): bool =
  by == SeniorOwner and expectedQuoteHash != "" and idempotencyKey != "" and
  not(d.orders.some(o => o.id == id and o.uncertainLocked)) and
  d.orders.some(o =>
    o.id == id and isMealMeChannel(o.channel) and o.phase == Quoted and not(o.coSignNeeded) and
    o.revision == expectedRevision and o.quoteHash == expectedQuoteHash and
    quoteStillValid(o, d.clock) and not(o.uncertainLocked))

pure def submitMealMeOrder(
  d: Deliveries,
  id: str,
  expectedRevision: int,
  expectedQuoteHash: str,
  idempotencyKey: str,
  by: GroceryActor
): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and isMealMeChannel(o.channel) and o.phase == Quoted and not(o.coSignNeeded) and
          o.revision == expectedRevision and o.quoteHash == expectedQuoteHash and
          quoteStillValid(o, d.clock) and not(o.uncertainLocked))
        { ...o,
          phase: Submitting,
          tappedBy: PersonOnTablet,
          approvedQuoteHash: expectedQuoteHash,
          uncertainLocked: true,
          attemptCount: o.attemptCount + 1,
          idempotencyKey: idempotencyKey }
      else o) }

pure def canMarkOrderUncertain(d: Deliveries, id: str, by: GroceryActor): bool =
  (by == GroceryAgent or by == MerchantObserver) and
  d.orders.some(o => o.id == id and o.phase == Submitting and o.uncertainLocked)

pure def markOrderUncertain(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Submitting and o.uncertainLocked)
        { ...o, phase: Uncertain }
      else o) }

pure def canFailGrocerySubmission(d: Deliveries, id: str, reason: OrderProblem, by: GroceryActor): bool =
  by == MerchantObserver and (reason == StoreRejected or reason == PaymentDeclined) and
  d.orders.some(o => o.id == id and (o.phase == Submitting or o.phase == Uncertain) and o.uncertainLocked)

pure def failGrocerySubmission(d: Deliveries, id: str, reason: OrderProblem, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Submitting or o.phase == Uncertain) and o.uncertainLocked)
        { ...o,
          phase: Failed,
          uncertainLocked: false,
          approvedQuoteHash: "",
          tappedBy: NoTap,
          coSignedBy: NoTap,
          coSignedRevision: 0,
          caregiverDeclined: false,
          problem: reason,
          endedAt: d.clock }
      else o) }

pure def isTappedPhase(p: OrderPhase): bool =
  p == AtCheckout or p == Submitting or p == Uncertain or p == Placed or
  p == StoreAccepted or p == Shopping or p == SubstitutionPending or
  p == OnTheWay or p == Unobserved or p == Delivered or p == Problem or p == Settled

pure def onlyATapOrdered(o: DeliveryOrder): bool =
  (isTappedPhase(o.phase) implies o.tappedBy != NoTap) and
  ((isTappedPhase(o.phase) and not(o.coSignNeeded)) implies o.tappedBy == PersonOnTablet) and
  ((isTappedPhase(o.phase) and not(isMealMeChannel(o.channel))) implies o.tappedBy == PersonOnTablet) and
  ((isTappedPhase(o.phase) and o.coSignNeeded) implies
    (o.coSignedBy == CaregiverInCompanion and o.coSignedRevision == o.revision)) and
  ((isTappedPhase(o.phase) and o.coSignNeeded and isMealMeChannel(o.channel)) implies
    o.tappedBy == CaregiverInCompanion) and
  ((o.phase == Reviewing or o.phase == Quoted or o.phase == AwaitingCoSign or o.phase == Failed) implies
    o.tappedBy == NoTap)

pure def alwaysOnlyATapPlaces(d: Deliveries): bool =
  d.orders.every(o => onlyATapOrdered(o))

pure def quoteHashBound(o: DeliveryOrder): bool =
  (isTappedPhase(o.phase) implies (o.approvedQuoteHash != "" and o.approvedQuoteHash == o.quoteHash and o.totalCents > 0)) and
  ((o.phase == Reviewing or o.phase == Quoted or o.phase == AwaitingCoSign or o.phase == Failed) implies o.approvedQuoteHash == "") and
  (o.phase == AwaitingCoSign implies o.quoteHash != "")

pure def alwaysQuoteHashBound(d: Deliveries): bool =
  d.orders.every(o => quoteHashBound(o))

pure def uncertainLockSound(o: DeliveryOrder): bool =
  ((o.phase == Submitting or o.phase == Uncertain) iff o.uncertainLocked) and
  (o.uncertainLocked implies (o.attemptCount > 0 and o.idempotencyKey != ""))

pure def alwaysUncertainBlocksDuplicateSubmit(d: Deliveries): bool =
  d.orders.every(o => uncertainLockSound(o))

pure def stepUncertainPreventsDuplicateSubmit(before: Deliveries, after: Deliveries): bool =
  before.orders.every(b =>
    b.uncertainLocked implies
      after.orders.some(a =>
        a.id == b.id and a.attemptCount == b.attemptCount and a.idempotencyKey == b.idempotencyKey and
        a.phase != Reviewing and a.phase != Quoted and a.phase != AwaitingCoSign)) and
  after.orders.every(a =>
    (a.attemptCount > 0 and not(before.orders.some(b => b.id == a.id and b.attemptCount == a.attemptCount))) implies
      not(before.orders.some(b => b.id == a.id and b.uncertainLocked)))

pure def alwaysNoSilentRecurringCharge(d: Deliveries): bool =
  d.orders.every(o =>
    (o.phase == Reviewing implies (o.tappedBy == NoTap and o.approvedQuoteHash == "" and not(o.uncertainLocked))) and
    (isTappedPhase(o.phase) implies (o.tappedBy == PersonOnTablet or o.tappedBy == CaregiverInCompanion)))

pure def stepNoSilentRecurringCharge(before: Deliveries, via: str, after: Deliveries): bool =
  via == "triggerStandingOrder" implies
    after.orders.every(a =>
      before.orders.some(b =>
        b.id == a.id and b.phase == a.phase and b.tappedBy == a.tappedBy and
        b.approvedQuoteHash == a.approvedQuoteHash and b.uncertainLocked == a.uncertainLocked) or
      (a.phase == Reviewing and a.tappedBy == NoTap and a.approvedQuoteHash == "" and
       not(a.uncertainLocked) and a.attemptCount == 0))
```

## Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds

> As Margaret, I want Grace to confirm my order only on real store messages, let me (or Susan when needed) approve or refund live shopper substitutions, ask me if nothing is heard an hour after the window, and let me report missing items for a refund.

### An order counts as placed only on provider confirmation, and moves through shopping, live substitutions, delivery, and refunds only on observed events

Provider confirmation (`confirmGroceryOrder`, by `MerchantObserver`) moves an order from `AtCheckout`, `Submitting`, or `Uncertain` to `Placed`, releases `uncertainLocked`, and records `receiptRef`, `mealmeOrderId` (required for MealMe channels), `trackingUrl`, and `windowEnd`. `MerchantObserver` then advances `Placed` through `StoreAccepted`, `Shopping`, `SubstitutionPending`, `OnTheWay`, `Delivered` (or `Problem` when items are missing), or `Cancelled`. A live substitution (`recordSubstitutionRequest`) creates a `PendingSubstitution` and moves the order to `SubstitutionPending`; `resolveSubstitution` requires a caregiver when the policy is `AskCaregiver` or a non-refund replacement pushes the order over `spendCapCents`, allows `SeniorOwner` or a caregiver otherwise, and allows `GroceryAgent` / `MerchantObserver` to fall back strictly to `SubRefunded` after `expiresAt`. After delivery, `reportOrderIssue` opens a `Problem`, `recordOrderRefund` records an observed provider refund (capped by order total) and settles a `Problem`, and `settleProblem` clears a problem off the Home card.

```quint
pure def canConfirmGroceryOrder(
  d: Deliveries,
  id: str,
  receiptRef: str,
  mealmeOrderId: str,
  trackingUrl: str,
  windowEnd: int,
  by: GroceryActor
): bool =
  by == MerchantObserver and receiptRef != "" and windowEnd > d.clock and
  d.orders.some(o =>
    o.id == id and
    (o.phase == AtCheckout or o.phase == Submitting or o.phase == Uncertain) and
    (isMealMeChannel(o.channel) implies mealmeOrderId != ""))

pure def confirmGroceryOrder(
  d: Deliveries,
  id: str,
  receiptRef: str,
  mealmeOrderId: str,
  trackingUrl: str,
  windowEnd: int,
  by: GroceryActor
): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and
          (o.phase == AtCheckout or o.phase == Submitting or o.phase == Uncertain) and
          (isMealMeChannel(o.channel) implies mealmeOrderId != ""))
        { ...o,
          phase: Placed,
          uncertainLocked: false,
          receiptRef: receiptRef,
          mealmeOrderId: mealmeOrderId,
          trackingUrl: trackingUrl,
          evidence: if (isMealMeChannel(o.channel)) VendorMessage else ConfirmationPage,
          windowEnd: windowEnd }
      else o) }

pure def canObserveStoreAccepted(d: Deliveries, id: str, courierEtaMin: int, by: GroceryActor): bool =
  by == MerchantObserver and courierEtaMin >= 0 and
  d.orders.some(o => o.id == id and o.phase == Placed)

pure def observeStoreAccepted(d: Deliveries, id: str, courierEtaMin: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Placed)
        { ...o, phase: StoreAccepted, evidence: VendorMessage, courierEtaMin: courierEtaMin }
      else o) }

pure def canObserveShopping(d: Deliveries, id: str, courierEtaMin: int, by: GroceryActor): bool =
  by == MerchantObserver and courierEtaMin >= 0 and
  d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == StoreAccepted))

pure def observeShopping(d: Deliveries, id: str, courierEtaMin: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == StoreAccepted))
        { ...o, phase: Shopping, evidence: VendorMessage, courierEtaMin: courierEtaMin }
      else o) }

pure def canRecordSubstitutionRequest(
  d: Deliveries,
  orderId: str,
  subId: str,
  originalItem: str,
  replacementItem: str,
  priceDeltaCents: int,
  expiresAt: int,
  by: GroceryActor
): bool =
  by == MerchantObserver and orderId != "" and subId != "" and originalItem != "" and replacementItem != "" and expiresAt > d.clock and
  not(d.substitutions.some(s => s.subId == subId)) and
  not(d.substitutions.some(s => s.orderId == orderId and s.status == SubPending)) and
  d.orders.some(o => o.id == orderId and (o.phase == StoreAccepted or o.phase == Shopping))

pure def recordSubstitutionRequest(
  d: Deliveries,
  orderId: str,
  subId: str,
  originalItem: str,
  replacementItem: str,
  priceDeltaCents: int,
  expiresAt: int,
  by: GroceryActor
): Deliveries =
  { ...d,
    substitutions: d.substitutions.append({
      subId: subId,
      orderId: orderId,
      originalItem: originalItem,
      replacementItem: replacementItem,
      priceDeltaCents: priceDeltaCents,
      expiresAt: expiresAt,
      status: SubPending
    }),
    orders: d.orders.listMap(o =>
      if (o.id == orderId and (o.phase == StoreAccepted or o.phase == Shopping))
        { ...o, phase: SubstitutionPending, evidence: VendorMessage }
      else o) }

pure def subNeedsCaregiver(d: Deliveries, o: DeliveryOrder, s: PendingSubstitution, resolution: SubstitutionResolution): bool =
  o.substitutionOverride == AskCaregiver or
  (resolution != SubRefunded and o.totalCents + s.priceDeltaCents > d.spendCapCents)

pure def canResolveSubstitution(
  d: Deliveries,
  orderId: str,
  subId: str,
  resolution: SubstitutionResolution,
  by: GroceryActor
): bool =
  resolution != SubPending and
  d.orders.some(o =>
    o.id == orderId and o.phase == SubstitutionPending and
    d.substitutions.some(s =>
      s.subId == subId and s.orderId == orderId and s.status == SubPending and (
        (d.clock >= s.expiresAt and resolution == SubRefunded and (by == GroceryAgent or by == MerchantObserver)) or
        (d.clock < s.expiresAt and (
          if (subNeedsCaregiver(d, o, s, resolution)) isGroceryCaregiver(by)
          else isListMember(by)
        ))
      )))

pure def resolveSubstitution(
  d: Deliveries,
  orderId: str,
  subId: str,
  resolution: SubstitutionResolution,
  by: GroceryActor
): Deliveries =
  { ...d,
    substitutions: d.substitutions.listMap(s =>
      if (s.subId == subId and s.orderId == orderId and s.status == SubPending)
        { ...s, status: resolution }
      else s),
    orders: d.orders.listMap(o =>
      if (o.id == orderId and o.phase == SubstitutionPending)
        { ...o, phase: Shopping }
      else o) }

pure def canObserveOnTheWay(d: Deliveries, id: str, courierEtaMin: int, trackingUrl: str, by: GroceryActor): bool =
  by == MerchantObserver and courierEtaMin >= 0 and
  d.orders.some(o => o.id == id and (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping))

pure def observeOnTheWay(d: Deliveries, id: str, courierEtaMin: int, trackingUrl: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping))
        { ...o,
          phase: OnTheWay,
          evidence: VendorMessage,
          courierEtaMin: courierEtaMin,
          trackingUrl: if (trackingUrl != "") trackingUrl else o.trackingUrl }
      else o) }

pure def awaitsDelivery(p: OrderPhase): bool =
  p == Placed or p == StoreAccepted or p == Shopping or p == OnTheWay or p == Unobserved

pure def deliveredStaples(d: Deliveries, kind: DeliveryKind): List[Staple] =
  if (kind == Groceries) d.staples.listMap(s => { ...s, lastDelivered: d.clock }) else d.staples

pure def canObserveDelivered(d: Deliveries, id: str, missingItems: int, finalTotalCents: int, by: GroceryActor): bool =
  by == MerchantObserver and missingItems >= 0 and finalTotalCents >= 0 and
  d.orders.some(o => o.id == id and awaitsDelivery(o.phase))

pure def observeDelivered(d: Deliveries, id: str, missingItems: int, finalTotalCents: int, by: GroceryActor): Deliveries = {
  val groceries = d.orders.some(o => o.id == id and awaitsDelivery(o.phase) and o.kind == Groceries)
  { ...d,
    staples: if (groceries) deliveredStaples(d, Groceries) else d.staples,
    orders: d.orders.listMap(o =>
      if (o.id == id and awaitsDelivery(o.phase))
        { ...o,
          phase: if (missingItems > 0) Problem else Delivered,
          problem: if (missingItems > 0) ItemsMissing else NoProblem,
          missingItems: missingItems,
          finalTotalCents: if (finalTotalCents > 0) finalTotalCents else o.totalCents,
          evidence: VendorMessage,
          endedAt: d.clock }
      else o) }
}

pure def canMarkUnobserved(d: Deliveries, id: str, by: GroceryActor): bool =
  by == GroceryAgent and
  d.orders.some(o =>
    o.id == id and (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping or o.phase == OnTheWay) and
    d.clock >= o.windowEnd + 60)

pure def markUnobserved(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping or o.phase == OnTheWay) and
          d.clock >= o.windowEnd + 60)
        { ...o, phase: Unobserved }
      else o) }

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

pure def canReportOrderIssue(d: Deliveries, id: str, missingItems: int, by: GroceryActor): bool =
  isListMember(by) and missingItems > 0 and
  d.orders.some(o => o.id == id and o.phase == Delivered)

pure def reportOrderIssue(d: Deliveries, id: str, missingItems: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Delivered)
        { ...o, phase: Problem, problem: ItemsMissing, missingItems: missingItems, endedAt: d.clock }
      else o) }

pure def canRecordOrderRefund(d: Deliveries, id: str, refundCents: int, by: GroceryActor): bool =
  by == MerchantObserver and refundCents > 0 and
  d.orders.some(o =>
    o.id == id and (o.phase == Delivered or o.phase == Problem or o.phase == Settled) and
    o.refundedCents + refundCents <= (if (o.finalTotalCents > 0) o.finalTotalCents else o.totalCents))

pure def recordOrderRefund(d: Deliveries, id: str, refundCents: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and (o.phase == Delivered or o.phase == Problem or o.phase == Settled) and
          o.refundedCents + refundCents <= (if (o.finalTotalCents > 0) o.finalTotalCents else o.totalCents))
        { ...o,
          refundedCents: o.refundedCents + refundCents,
          phase: if (o.phase == Problem) Settled else o.phase,
          endedAt: if (o.phase == Problem) d.clock else o.endedAt }
      else o) }

pure def canObserveOrderCancelled(d: Deliveries, id: str, by: GroceryActor): bool =
  by == MerchantObserver and
  d.orders.some(o =>
    o.id == id and
    (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping or
     o.phase == SubstitutionPending or o.phase == OnTheWay))

pure def observeOrderCancelled(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and
          (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping or
           o.phase == SubstitutionPending or o.phase == OnTheWay))
        { ...o, phase: Cancelled, endedAt: d.clock }
      else o) }

pure def canAdvanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): bool =
  by == GroceryAgent and minutes > 0

pure def advanceDeliveryClock(d: Deliveries, minutes: int, by: GroceryActor): Deliveries =
  { ...d, clock: d.clock + minutes }

pure def isConfirmedPhase(p: OrderPhase): bool =
  p == Placed or p == StoreAccepted or p == Shopping or p == SubstitutionPending or
  p == OnTheWay or p == Unobserved or p == Delivered or p == Problem or p == Settled

pure def isPreConfirmationPhase(p: OrderPhase): bool =
  p == Reviewing or p == Quoted or p == AwaitingCoSign or p == AtCheckout or
  p == Submitting or p == Uncertain or p == Failed

pure def statusWasObserved(o: DeliveryOrder): bool =
  (isConfirmedPhase(o.phase) implies
    o.receiptRef != "" and o.evidence != NoEvidence and o.windowEnd > 0 and
    (isMealMeChannel(o.channel) implies o.mealmeOrderId != "")) and
  (isPreConfirmationPhase(o.phase) implies o.receiptRef == "") and
  ((o.phase == Problem or o.phase == Settled) implies o.problem != NoProblem) and
  (o.phase == Failed implies (o.problem == StoreRejected or o.problem == PaymentDeclined)) and
  (o.phase == Delivered implies o.problem == NoProblem)

pure def alwaysConfirmedOrderHasReceipt(d: Deliveries): bool =
  d.orders.every(o => statusWasObserved(o))
```

### A problem with an order is settled by the person's Got it or the store's refund

An order with items missing or that never came shows "Problem with your order" until the person or a caregiver taps "Got it", or the store reports that it refunded the order. Settling it changes nothing at the store; it only takes the problem off the card.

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

> As Susan, I want any order over our delivery limit or with a restricted item to wait for my Approve of that exact quoted cart, to submit a MealMe order directly on my Approve (or reopen Check out on a legacy store page), and to be able to say not now so that Margaret is told.

### An OK covers one quoted revision, submits MealMe directly or re-enables legacy checkout, and Not now returns it

The person's tap on "Ask Susan to OK it" (`requestCoSign`) asks the caregiver about the current valid quoted revision when no OK is on it. On direct MealMe channels, the caregiver's Approve (`approveMealMeOrder`) binds `(id, rev, expectedQuoteHash, idempotencyKey)` and submits directly into `Submitting` (`uncertainLocked == true`). On legacy third-party web channels, `approveGroceryCart` re-enables Check out on the tablet. `declineGroceryCart` returns the order to `Quoted` with `caregiverDeclined == true`.

```quint
pure def canRequestCoSign(d: Deliveries, id: str, by: GroceryActor): bool =
  by == SeniorOwner and
  d.orders.some(o =>
    o.id == id and o.phase == Quoted and quoteStillValid(o, d.clock) and
    o.coSignNeeded and o.coSignedBy == NoTap and not(o.uncertainLocked))

pure def requestCoSign(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == Quoted and quoteStillValid(o, d.clock) and
          o.coSignNeeded and o.coSignedBy == NoTap and not(o.uncertainLocked))
        { ...o, phase: AwaitingCoSign, caregiverDeclined: false }
      else o) }

pure def canApproveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): bool =
  isGroceryCaregiver(by) and
  d.orders.some(o =>
    o.id == id and not(isMealMeChannel(o.channel)) and o.phase == AwaitingCoSign and
    o.revision == rev and quoteStillValid(o, d.clock))

pure def approveGroceryCart(d: Deliveries, id: str, rev: int, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and not(isMealMeChannel(o.channel)) and o.phase == AwaitingCoSign and
          o.revision == rev and quoteStillValid(o, d.clock))
        { ...o, phase: Quoted, coSignedBy: CaregiverInCompanion, coSignedRevision: rev, caregiverDeclined: false }
      else o) }

pure def canApproveMealMeOrder(
  d: Deliveries,
  id: str,
  rev: int,
  expectedQuoteHash: str,
  idempotencyKey: str,
  by: GroceryActor
): bool =
  isGroceryCaregiver(by) and expectedQuoteHash != "" and idempotencyKey != "" and
  not(d.orders.some(o => o.id == id and o.uncertainLocked)) and
  d.orders.some(o =>
    o.id == id and isMealMeChannel(o.channel) and o.phase == AwaitingCoSign and
    o.coSignNeeded and o.revision == rev and o.quoteHash == expectedQuoteHash and
    quoteStillValid(o, d.clock) and not(o.uncertainLocked))

pure def approveMealMeOrder(
  d: Deliveries,
  id: str,
  rev: int,
  expectedQuoteHash: str,
  idempotencyKey: str,
  by: GroceryActor
): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and isMealMeChannel(o.channel) and o.phase == AwaitingCoSign and
          o.coSignNeeded and o.revision == rev and o.quoteHash == expectedQuoteHash and
          quoteStillValid(o, d.clock) and not(o.uncertainLocked))
        { ...o,
          phase: Submitting,
          coSignedBy: CaregiverInCompanion,
          coSignedRevision: rev,
          caregiverDeclined: false,
          tappedBy: CaregiverInCompanion,
          approvedQuoteHash: expectedQuoteHash,
          uncertainLocked: true,
          attemptCount: o.attemptCount + 1,
          idempotencyKey: idempotencyKey }
      else o) }

pure def canDeclineGroceryCart(d: Deliveries, id: str, by: GroceryActor): bool =
  isGroceryCaregiver(by) and d.orders.some(o => o.id == id and o.phase == AwaitingCoSign)

pure def declineGroceryCart(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and o.phase == AwaitingCoSign) { ...o, phase: Quoted, caregiverDeclined: true } else o) }

pure def coSignOnlyWhenNeeded(o: DeliveryOrder): bool =
  (o.phase == AwaitingCoSign implies o.coSignNeeded and o.coSignedBy == NoTap and not(o.caregiverDeclined)) and
  (o.caregiverDeclined implies o.coSignedBy == NoTap)

pure def alwaysOrderOverCapRequiresCaregiverApproval(d: Deliveries): bool =
  d.orders.every(o => coSignOnlyWhenNeeded(o))
```

### The person or a caregiver can cancel an order before cutoff, never while locked in flight

Before the store accepts the order (any `Reviewing`, `Quoted`, `AwaitingCoSign`, `AtCheckout`, or pre-acceptance MealMe `Placed` order), the person or a caregiver can cancel it. While `uncertainLocked` (`Submitting` or `Uncertain`), client cancellation is blocked until the reconciler resolves the in-flight submission. After store acceptance, only `MerchantObserver` confirms cancellation.

```quint
pure def mayCancelOrderBeforeCutoff(o: DeliveryOrder): bool =
  not(o.uncertainLocked) and (
    o.phase == Reviewing or o.phase == Quoted or o.phase == AwaitingCoSign or
    o.phase == AtCheckout or (o.phase == Placed and isMealMeChannel(o.channel))
  )

pure def canCancelGroceryOrder(d: Deliveries, id: str, by: GroceryActor): bool =
  isListMember(by) and d.orders.some(o => o.id == id and mayCancelOrderBeforeCutoff(o))

pure def cancelGroceryOrder(d: Deliveries, id: str, by: GroceryActor): Deliveries =
  { ...d, orders: d.orders.listMap(o =>
      if (o.id == id and mayCancelOrderBeforeCutoff(o)) { ...o, phase: Cancelled, endedAt: d.clock } else o) }
```

## Story: See delivery on Home

> As Margaret, I want the Delivery card to tell me in one line what matters most right now — checking an uncertain order, a shopper substitution, finishing checkout, a problem, did it come, waiting for Susan, arriving, shopping, came today, ready to check out, or what is due to restock — and nothing that ended before today.

### The Home card shows the most urgent order under way or one that ended today, or what is due

Most urgent first: `CheckingOrderStatus` (`Submitting`/`Uncertain`, rank 13), `SubstitutionAlert` (`SubstitutionPending`, rank 12), `FinishYourOrder` (`AtCheckout`, rank 11), `ProblemWithOrder` (`Problem` or same-day `Failed`, rank 10), `DidItCome` (`Unobserved`, rank 9), `WaitingForCaregiver` (`AwaitingCoSign`, rank 8), `CaregiverSaidNo` (declined `Reviewing`/`Quoted`, rank 7), `Arriving` (`OnTheWay`, rank 6), `PreparingOrder` (`Placed`/`StoreAccepted`/`Shopping`, rank 5), `CameToday` (same-day `Delivered`, rank 4), `ReadyToCheckOut` (`Quoted`/`Reviewing`, rank 3), `RestockDue` (staples due within a day, rank 2), then `NothingOnTheWay` (rank 0) or `DeliveryNotSetUp` when no store is connected.

```quint
type DeliveryGlanceKind =
  | DeliveryNotSetUp
  | NothingOnTheWay
  | RestockDue
  | ReadyToCheckOut
  | CameToday
  | PreparingOrder
  | Arriving
  | CaregiverSaidNo
  | WaitingForCaregiver
  | DidItCome
  | ProblemWithOrder
  | FinishYourOrder
  | SubstitutionAlert
  | CheckingOrderStatus

type DeliveryGlance = { kind: DeliveryGlanceKind, orderId: str, dueCount: int, rank: int }

pure val nothingGlance: DeliveryGlance = { kind: NothingOnTheWay, orderId: "", dueCount: 0, rank: 0 }

pure def stapleDue(d: Deliveries, s: Staple): bool =
  s.lastDelivered + s.everyDays * 1440 <= d.clock + 1440

pure def dueStaples(d: Deliveries): int =
  if (d.storesSetUp.contains(Groceries)) d.staples.select(s => stapleDue(d, s)).length() else 0

pure def deliveryGlanceOf(o: DeliveryOrder, clock: int): DeliveryGlance =
  if (o.phase == Submitting or o.phase == Uncertain) { kind: CheckingOrderStatus, orderId: o.id, dueCount: 0, rank: 13 }
  else if (o.phase == SubstitutionPending) { kind: SubstitutionAlert, orderId: o.id, dueCount: 0, rank: 12 }
  else if (o.phase == AtCheckout) { kind: FinishYourOrder, orderId: o.id, dueCount: 0, rank: 11 }
  else if (o.phase == Problem or (o.phase == Failed and o.endedAt / 1440 == clock / 1440)) { kind: ProblemWithOrder, orderId: o.id, dueCount: 0, rank: 10 }
  else if (o.phase == Unobserved) { kind: DidItCome, orderId: o.id, dueCount: 0, rank: 9 }
  else if (o.phase == AwaitingCoSign) { kind: WaitingForCaregiver, orderId: o.id, dueCount: 0, rank: 8 }
  else if ((o.phase == Reviewing or o.phase == Quoted) and o.caregiverDeclined) { kind: CaregiverSaidNo, orderId: o.id, dueCount: 0, rank: 7 }
  else if (o.phase == OnTheWay) { kind: Arriving, orderId: o.id, dueCount: 0, rank: 6 }
  else if (o.phase == Placed or o.phase == StoreAccepted or o.phase == Shopping) { kind: PreparingOrder, orderId: o.id, dueCount: 0, rank: 5 }
  else if (o.phase == Delivered and o.endedAt / 1440 == clock / 1440) { kind: CameToday, orderId: o.id, dueCount: 0, rank: 4 }
  else if (o.phase == Quoted or o.phase == Reviewing) { kind: ReadyToCheckOut, orderId: o.id, dueCount: 0, rank: 3 }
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

## Orders across MealMe, legacy checkout, uncertain locks, live substitutions, standing plans, and refunds are reachable

### Each lifecycle branch and MealMe flow is reachable

```quint
pure val idValues = Set("order-1", "order-2")
pure val orderIdValues = Set("order-1", "order-2")
pure val storeIdValues = Set("store-safeway", "store-bistro")
pure val planIdValues = Set("plan-weekly")
pure val subIdValues = Set("sub-1")
pure val originalItemValues = Set("Organic Bananas")
pure val replacementItemValues = Set("Conventional Bananas")
pure val itemCountValues = Set(3, 12)
pure val totalCentsValues = Set(6500, 15000)
pure val estTotalCentsValues = Set(6500)
pure val subtotalCentsValues = Set(5500, 13500)
pure val deliveryFeeCentsValues = Set(0, 399)
pure val serviceFeeCentsValues = Set(250)
pure val smallOrderFeeCentsValues = Set(0)
pure val taxCentsValues = Set(351)
pure val tipCentsValues = Set(0, 500)
pure val promoDiscountCentsValues = Set(0, 500)
pure val estWeightBufferCentsValues = Set(300)
pure val finalTotalCentsValues = Set(6500, 15000)
pure val refundCentsValues = Set(1200)
pure val priceDeltaCentsValues = Set(150, 8000)
pure val deliveryNoteValues = Set("Leave bags inside screened porch")
pure val dropoffPreferenceValues = Set("LeaveAtDoor")
pure val clinicalNoteValues = Set("Type 2 diabetes low-glycemic diet")
pure val accessCodeValues = Set("", "gate-4421")
pure val spendCapCentsValues = Set(12000)
pure val receiptRefValues = Set("instacart-ord-4421", "mm-rcpt-8821")
pure val mealmeOrderIdValues = Set("", "mm-ord-8821")
pure val trackingUrlValues = Set("", "https://track.mealme.ai/mm-ord-8821")
pure val quoteHashValues = Set("qh-v2-6500", "qh-v2-15000")
pure val expectedQuoteHashValues = Set("qh-v2-6500", "qh-v2-15000")
pure val idempotencyKeyValues = Set("idem-1", "idem-2")
pure val scheduledSlotIdValues = Set("", "slot-2pm-4pm")
pure val windowStartMinValues = Set(840)
pure val windowEndMinValues = Set(960)
pure val quoteExpiresAtValues = Set(600, 2000)
pure val expiresAtValues = Set(600)
pure val windowEndValues = Set(240, 960)
pure val courierEtaMinValues = Set(0, 25)
pure val missingItemsValues = Set(0, 2)
pure val stapleNameValues = Set("milk")
pure val everyDaysValues = Set(7)
pure val cadenceDaysValues = Set(7)
pure val preferredWindowStartMinValues = Set(840)
pure val minutesValues = Set(60, 1440, 10080)
pure val revValues = Set(1, 2)
pure val expectedRevisionValues = Set(2)
pure val cValues = Set(
  { storeId: "store-safeway", matchedItems: 8, requestedItems: 8, landedCostCents: 6500, etaMin: 40, preferenceBoost: 5, minimumMet: true },
  { storeId: "store-wholefoods", matchedItems: 7, requestedItems: 8, landedCostCents: 7200, etaMin: 55, preferenceBoost: 2, minimumMet: false }
)

pure def sometimesUnderCapDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and not(o.coSignNeeded) and o.tappedBy == PersonOnTablet and o.evidence == VendorMessage)

pure def sometimesOverCapCoSignedDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and o.coSignNeeded and o.coSignedBy == CaregiverInCompanion and o.tappedBy == PersonOnTablet)

pure def sometimesMealMeUnderCapDelivered(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and isMealMeChannel(o.channel) and not(o.coSignNeeded) and o.tappedBy == PersonOnTablet and o.mealmeOrderId != "")

pure def sometimesMealMeOverCapCoSignSubmittedDirectly(d: Deliveries): bool =
  d.orders.some(o => o.phase == Delivered and isMealMeChannel(o.channel) and o.coSignNeeded and o.coSignedBy == CaregiverInCompanion and o.tappedBy == CaregiverInCompanion)

pure def sometimesUncertainRecoveredToPlaced(d: Deliveries): bool =
  d.orders.some(o => o.phase == Placed and isMealMeChannel(o.channel) and not(o.uncertainLocked) and o.attemptCount > 0 and o.mealmeOrderId != "")

pure def sometimesUncertainResolvedToFailed(d: Deliveries): bool =
  d.orders.some(o => o.phase == Failed and not(o.uncertainLocked) and (o.problem == StoreRejected or o.problem == PaymentDeclined))

pure def sometimesLiveSubstitutionResolved(d: Deliveries): bool =
  d.orders.some(o => o.phase == Shopping) and d.substitutions.some(s => s.status == SubApproved)

pure def sometimesStandingOrderDraftedWithoutCharge(d: Deliveries): bool =
  d.standingOrders.length() > 0 and d.orders.some(o => o.phase == Reviewing and o.tappedBy == NoTap and o.approvedQuoteHash == "")

pure def sometimesPostDeliveryIssueRefunded(d: Deliveries): bool =
  d.orders.some(o => o.phase == Settled and o.refundedCents > 0)

pure def sometimesPickupOrderQuoted(d: Deliveries): bool =
  d.orders.some(o => o.phase == Quoted and o.fulfillmentMode == Pickup and o.deliveryFeeCents == 0 and o.tipCents == 0)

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
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("observeOnTheWay", "order-1", 25, "", MerchantObserver),
  ("observeDelivered", "order-1", 0, 6500, MerchantObserver)
)

pure val eval_witness_sometimesOverCapCoSignedDelivered = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, "store-safeway", Delivery, 12, 15000, true, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 13500, 399, 250, 0, 351, 500, 0, 300, true, "qh-v2-15000", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("approveGroceryCart", "order-1", 2, PrimaryCaregiver),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("observeDelivered", "order-1", 0, 15000, MerchantObserver)
)

pure val eval_witness_sometimesMealMeUnderCapDelivered = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver),
  ("observeStoreAccepted", "order-1", 25, MerchantObserver),
  ("observeShopping", "order-1", 25, MerchantObserver),
  ("observeOnTheWay", "order-1", 25, "https://track.mealme.ai/mm-ord-8821", MerchantObserver),
  ("observeDelivered", "order-1", 0, 6500, MerchantObserver)
)

pure val eval_witness_sometimesMealMeOverCapCoSignSubmittedDirectly = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 12, 15000, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 13500, 399, 250, 0, 351, 500, 0, 300, true, "qh-v2-15000", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("approveMealMeOrder", "order-1", 2, "qh-v2-15000", "idem-2", PrimaryCaregiver),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver),
  ("observeDelivered", "order-1", 0, 15000, MerchantObserver)
)

pure val eval_witness_sometimesUncertainRecoveredToPlaced = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("markOrderUncertain", "order-1", GroceryAgent),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver)
)

pure val eval_witness_sometimesUncertainResolvedToFailed = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("markOrderUncertain", "order-1", GroceryAgent),
  ("failGrocerySubmission", "order-1", PaymentDeclined, MerchantObserver)
)

pure val eval_witness_sometimesLiveSubstitutionResolved = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver),
  ("observeShopping", "order-1", 25, MerchantObserver),
  ("recordSubstitutionRequest", "order-1", "sub-1", "Organic Bananas", "Conventional Bananas", 150, 600, MerchantObserver),
  ("resolveSubstitution", "order-1", "sub-1", SubApproved, SeniorOwner)
)

pure val eval_witness_sometimesStandingOrderDraftedWithoutCharge = (
  ("setUpStore", Groceries, SeniorOwner),
  ("configureStandingOrder", "plan-weekly", Groceries, "store-safeway", 7, 840, true, SeniorOwner),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("triggerStandingOrder", "plan-weekly", "order-1", Groceries, "store-safeway", MealMeGrocery, 3, 6500, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent)
)

pure val eval_witness_sometimesPostDeliveryIssueRefunded = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "gate-4421", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver),
  ("observeDelivered", "order-1", 0, 6500, MerchantObserver),
  ("reportOrderIssue", "order-1", 2, SeniorOwner),
  ("recordOrderRefund", "order-1", 1200, MerchantObserver)
)

pure val eval_witness_sometimesPickupOrderQuoted = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Pickup, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Pickup, 5500, 0, 250, 0, 351, 0, 0, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent)
)

pure val eval_witness_sometimesPersonSaidItCame = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("markUnobserved", "order-1", GroceryAgent),
  ("answerDidItCome", "order-1", AllCame, SeniorOwner)
)

pure val eval_witness_sometimesPersonSaidSomeAreMissing = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("advanceDeliveryClock", 10080, GroceryAgent),
  ("markUnobserved", "order-1", GroceryAgent),
  ("answerDidItCome", "order-1", SomeMissing, SeniorOwner)
)

pure val eval_witness_sometimesMealDelivered = (
  ("setUpStore", Meals, PrimaryCaregiver),
  ("buildReviewableCart", "order-2", Meals, MealMeMeals, "store-bistro", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", SeniorOwner),
  ("quoteGroceryCart", "order-2", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-2", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("confirmGroceryOrder", "order-2", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 240, MerchantObserver),
  ("observeDelivered", "order-2", 0, 6500, MerchantObserver)
)

pure val eval_witness_sometimesCaregiverDeclinedOrder = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, KrogerCart, "store-safeway", Delivery, 12, 15000, true, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 13500, 399, 250, 0, 351, 500, 0, 300, true, "qh-v2-15000", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("requestCoSign", "order-1", SeniorOwner),
  ("declineGroceryCart", "order-1", PrimaryCaregiver)
)

pure val eval_witness_sometimesItemsMissing = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("observeDelivered", "order-1", 2, 6500, MerchantObserver)
)

pure val eval_witness_sometimesProblemSettled = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("observeDelivered", "order-1", 2, 6500, MerchantObserver),
  ("settleProblem", "order-1", SeniorOwner)
)

pure val eval_witness_sometimesHomeSuggestsARestock = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("setStaple", "milk", 7, PrimaryCaregiver),
  ("advanceDeliveryClock", 10080, GroceryAgent)
)

pure val eval_witness_sometimesDeliveryLeftTheCardNextDay = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitGroceryCart", "order-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "instacart-ord-4421", "", "", 240, MerchantObserver),
  ("observeDelivered", "order-1", 0, 6500, MerchantObserver),
  ("advanceDeliveryClock", 1440, GroceryAgent)
)

pure val eval_witness_sometimesGroceryCancelled = (
  ("setUpStore", Groceries, PrimaryCaregiver),
  ("buildReviewableCart", "order-1", Groceries, InstacartList, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("cancelGroceryOrder", "order-1", SeniorOwner)
)

pure val eval_witness_canChangeCart = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("changeCart", "order-1", 12, 15000, false, SeniorOwner)
)

pure val eval_witness_canObserveOrderCancelled = (
  ("setUpStore", Groceries, SeniorOwner),
  ("buildReviewableCart", "order-1", Groceries, MealMeGrocery, "store-safeway", Delivery, 3, 6500, false, false, "Leave bags inside screened porch", "LeaveAtDoor", "Type 2 diabetes low-glycemic diet", "", GroceryAgent),
  ("quoteGroceryCart", "order-1", Delivery, 5500, 399, 250, 0, 351, 500, 500, 300, true, "qh-v2-6500", 600, "slot-2pm-4pm", 840, 960, GroceryAgent),
  ("submitMealMeOrder", "order-1", 2, "qh-v2-6500", "idem-1", SeniorOwner),
  ("confirmGroceryOrder", "order-1", "mm-rcpt-8821", "mm-ord-8821", "https://track.mealme.ai/mm-ord-8821", 960, MerchantObserver),
  ("observeOrderCancelled", "order-1", MerchantObserver)
)

pure val eval_witness_canConfigureGroceryPolicy =
  ("configureGroceryPolicy", 12000, false, AskMeFirst, PrimaryCaregiver)

pure val eval_witness_canSetSubstitutionPolicy =
  ("setSubstitutionPolicy", AskMeFirst, SeniorOwner)
```
