# Companion Services hub and caregiver co-sign

The Services tab of the Caregiver Companion App (`apps/companion`) is the household's Concierge Hub for tracking active and past concierge tasks across rides, groceries, prescription refills, clinic appointments, home handyman services, and bill pay. Caregivers and seniors inspect itemized spend quotes before execution, any spend above the household threshold requires `PrimaryCaregiver` co-sign approval, and the senior's street address is strictly withheld from home-service vendors until a vetted quote is explicitly approved by the `PrimaryCaregiver`.

## Story: Track active concierge requests and inspect itemized quotes

> As a caregiver or older adult using the Services hub, I want to follow active rides, groceries, refills, appointments, handyman quotes, and bill payments and inspect every itemized quote before any money is spent or a vendor is dispatched.

### Every concierge task moves from request to an inspected itemized quote before execution

A concierge request names one of the six service domains (`RideTrip`, `GroceryOrder`, `RxRefill`, `ClinicBooking`, `HomeHandyman`, `BillPayment`). The concierge engine attaches a non-negative itemized quote with at least one line item. Quotes within the household threshold for non-handyman domains enter `QuoteReady`; quotes exceeding the household spend threshold or requesting a `HomeHandyman` enter `AwaitingCoSign`. Neither the senior nor the caregiver may approve a quote before inspecting its itemized breakdown.

```quint
type ServicesActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeEngine
type ServiceDomain = RideTrip | GroceryOrder | RxRefill | ClinicBooking | HomeHandyman | BillPayment
type ServicePhase = IdleService | Requested | QuoteReady | AwaitingCoSign | ApprovedExecution | Dispatched | CompletedService | RejectedService

type ServicesHub = {
  spendThresholdCents: int,
  phase: ServicePhase,
  domain: ServiceDomain,
  quotedCents: int,
  quoteItemCount: int,
  quoteInspected: bool,
  caregiverCoSigned: bool,
  vendorApproved: bool,
  addressReleasedToVendor: bool,
  etaMinutes: int
}

pure val initial: ServicesHub = {
  spendThresholdCents: 5000,
  phase: IdleService,
  domain: RideTrip,
  quotedCents: 0,
  quoteItemCount: 0,
  quoteInspected: false,
  caregiverCoSigned: false,
  vendorApproved: false,
  addressReleasedToVendor: false,
  etaMinutes: 0
}

pure def canSetSpendThreshold(s: ServicesHub, thresholdCents: int, by: ServicesActor): bool =
  (by == PrimaryCaregiver or by == SeniorOwner) and s.phase == IdleService and thresholdCents >= 0

pure def setSpendThreshold(s: ServicesHub, thresholdCents: int, by: ServicesActor): ServicesHub =
  { ...s, spendThresholdCents: thresholdCents }

pure def canRequestService(s: ServicesHub, domain: ServiceDomain, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and
  (s.phase == IdleService or s.phase == CompletedService or s.phase == RejectedService)

pure def requestService(s: ServicesHub, domain: ServiceDomain, by: ServicesActor): ServicesHub =
  { ...s,
    phase: Requested,
    domain: domain,
    quotedCents: 0,
    quoteItemCount: 0,
    quoteInspected: false,
    caregiverCoSigned: false,
    vendorApproved: false,
    addressReleasedToVendor: false,
    etaMinutes: 0 }

pure def canPresentQuote(s: ServicesHub, quotedCents: int, itemCount: int, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == Requested and quotedCents >= 0 and itemCount > 0

pure def presentQuote(s: ServicesHub, quotedCents: int, itemCount: int, by: ServicesActor): ServicesHub = {
  val needsCoSign = quotedCents > s.spendThresholdCents or s.domain == HomeHandyman
  { ...s,
    quotedCents: quotedCents,
    quoteItemCount: itemCount,
    quoteInspected: false,
    phase: if (needsCoSign) AwaitingCoSign else QuoteReady }
}

pure def canInspectQuote(s: ServicesHub, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and
  (s.phase == QuoteReady or s.phase == AwaitingCoSign) and not(s.quoteInspected)

pure def inspectQuote(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s, quoteInspected: true }

pure def alwaysExecutionRequiresInspectedQuote(s: ServicesHub): bool =
  (s.phase == ApprovedExecution or s.phase == Dispatched or s.phase == CompletedService) implies
    (s.quoteInspected and s.quoteItemCount > 0)
```

## Story: Enforce caregiver co-sign above spend thresholds and protect home-service addresses

> As a primary caregiver, I want to co-sign any concierge quote above our household spend cap and approve every home-service vendor before the senior's street address is ever released.

### Spend above threshold requires PrimaryCaregiver co-sign and rejects unapproved vendor address release

Routine non-handyman quotes at or below `spendThresholdCents` may be approved after inspection by either the senior or the `PrimaryCaregiver`. Any quote above `spendThresholdCents` — and every `HomeHandyman` vendor quote — can be approved solely by `PrimaryCaregiver` co-sign. Either the senior or `PrimaryCaregiver` may reject a pending quote. Dispatch updates live ETA telemetry and releases the senior's address to a `HomeHandyman` vendor only after `vendorApproved` is true. Discovered by the proof: every `QuoteReady` or `AwaitingCoSign` state retains at least one quoted line item (`quoteItemCount > 0`) with `vendorApproved` still false, and `vendorApproved` implies `caregiverCoSigned`, so approval and dispatch preserve inspected-quote and caregiver co-sign guarantees inductively.

```quint
pure def canApproveWithinThreshold(s: ServicesHub, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and
  s.phase == QuoteReady and s.quoteInspected and
  s.quotedCents <= s.spendThresholdCents and s.domain != HomeHandyman

pure def approveWithinThreshold(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s, phase: ApprovedExecution, caregiverCoSigned: by == PrimaryCaregiver }

pure def canCoSignApprove(s: ServicesHub, by: ServicesActor): bool =
  by == PrimaryCaregiver and s.phase == AwaitingCoSign and s.quoteInspected

pure def coSignApprove(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s,
    phase: ApprovedExecution,
    caregiverCoSigned: true,
    vendorApproved: s.domain == HomeHandyman }

pure def canRejectQuote(s: ServicesHub, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and
  (s.phase == QuoteReady or s.phase == AwaitingCoSign)

pure def rejectQuote(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s,
    phase: RejectedService,
    caregiverCoSigned: false,
    vendorApproved: false,
    addressReleasedToVendor: false }

pure def canDispatchService(s: ServicesHub, etaMinutes: int, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == ApprovedExecution and etaMinutes >= 0 and
  (s.domain != HomeHandyman or s.vendorApproved)

pure def dispatchService(s: ServicesHub, etaMinutes: int, by: ServicesActor): ServicesHub =
  { ...s,
    phase: Dispatched,
    etaMinutes: etaMinutes,
    addressReleasedToVendor: s.domain == HomeHandyman }

pure def canUpdateLiveEta(s: ServicesHub, etaMinutes: int, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == Dispatched and etaMinutes >= 0

pure def updateLiveEta(s: ServicesHub, etaMinutes: int, by: ServicesActor): ServicesHub =
  { ...s, etaMinutes: etaMinutes }

pure def canCompleteService(s: ServicesHub, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == Dispatched

pure def completeService(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s, phase: CompletedService, etaMinutes: 0 }

pure def alwaysSpendAboveThresholdRequiresCaregiverCoSign(s: ServicesHub): bool =
  ((s.phase == ApprovedExecution or s.phase == Dispatched or s.phase == CompletedService) and
    s.quotedCents > s.spendThresholdCents) implies s.caregiverCoSigned

pure def alwaysHandymanAddressWithheldUntilApproved(s: ServicesHub): bool =
  (s.domain == HomeHandyman and s.addressReleasedToVendor) implies (s.vendorApproved and s.caregiverCoSigned)

pure def alwaysServicesStateConsistent(s: ServicesHub): bool =
  s.spendThresholdCents >= 0 and s.quotedCents >= 0 and s.quoteItemCount >= 0 and s.etaMinutes >= 0 and
  (s.vendorApproved implies s.caregiverCoSigned) and
  ((s.phase == IdleService or s.phase == Requested or s.phase == RejectedService) implies
    (not(s.addressReleasedToVendor) and not(s.vendorApproved))) and
  (s.phase == QuoteReady implies
    (s.quoteItemCount > 0 and s.quotedCents <= s.spendThresholdCents and s.domain != HomeHandyman and
      not(s.addressReleasedToVendor) and not(s.vendorApproved))) and
  (s.phase == AwaitingCoSign implies
    (s.quoteItemCount > 0 and not(s.addressReleasedToVendor) and not(s.vendorApproved)))

pure def stepCoSignOnlyGrantedOnApproval(before: ServicesHub, via: str, after: ServicesHub): bool =
  (after.caregiverCoSigned and not(before.caregiverCoSigned)) implies
    (via == "coSignApprove" or via == "approveWithinThreshold")

pure def lawSeniorAloneCannotCoSignHighSpend(s: ServicesHub): bool =
  not(canCoSignApprove(s, SeniorOwner))

pure def lawUnapprovedHandymanCannotDispatch(s: ServicesHub, etaMinutes: int): bool =
  (s.domain == HomeHandyman and not(s.vendorApproved)) implies not(canDispatchService(s, etaMinutes, ConciergeEngine))
```

### Co-signed orders, handyman approval, routine rides and quote rejections are reachable

```quint
pure val thresholdCentsValues = Set(-100, 0, 5000, 10000)
pure val quotedCentsValues = Set(-50, 2500, 4000, 8500)
pure val itemCountValues = Set(0, 1, 2, 4)
pure val etaMinutesValues = Set(-1, 0, 3, 8, 15, 20)
pure val sValues = Set(initial, { ...initial, phase: ApprovedExecution, domain: HomeHandyman, vendorApproved: false })

pure def sometimesHighSpendCoSignedAndCompleted(s: ServicesHub): bool =
  s.phase == CompletedService and s.quotedCents > s.spendThresholdCents and s.caregiverCoSigned

pure def sometimesHandymanDispatchedAfterApproval(s: ServicesHub): bool =
  s.phase == Dispatched and s.domain == HomeHandyman and s.addressReleasedToVendor and s.vendorApproved

pure def sometimesQuoteRejected(s: ServicesHub): bool =
  s.phase == RejectedService

pure def sometimesRideWithinThresholdCompleted(s: ServicesHub): bool =
  s.phase == CompletedService and s.domain == RideTrip and s.quotedCents <= s.spendThresholdCents

pure val eval_witness_sometimesHighSpendCoSignedAndCompleted = (
  ("requestService", GroceryOrder, SeniorOwner),
  ("presentQuote", 8500, 4, ConciergeEngine),
  ("inspectQuote", PrimaryCaregiver),
  ("coSignApprove", PrimaryCaregiver),
  ("dispatchService", 15, ConciergeEngine),
  ("completeService", ConciergeEngine))

pure val eval_witness_sometimesHandymanDispatchedAfterApproval = (
  ("requestService", HomeHandyman, PrimaryCaregiver),
  ("presentQuote", 4000, 2, ConciergeEngine),
  ("inspectQuote", PrimaryCaregiver),
  ("coSignApprove", PrimaryCaregiver),
  ("dispatchService", 20, ConciergeEngine))

pure val eval_witness_sometimesRideWithinThresholdCompleted = (
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("dispatchService", 8, ConciergeEngine),
  ("updateLiveEta", 3, ConciergeEngine),
  ("completeService", ConciergeEngine))

pure val eval_witness_sometimesQuoteRejected = (
  ("requestService", BillPayment, SeniorOwner),
  ("presentQuote", 8500, 1, ConciergeEngine),
  ("rejectQuote", PrimaryCaregiver))

pure val eval_witness_canUpdateLiveEta = (
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("dispatchService", 8, ConciergeEngine),
  ("updateLiveEta", 3, ConciergeEngine))
```
