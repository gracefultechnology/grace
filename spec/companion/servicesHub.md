# Companion co-sign and caregiver bookings

The Companion has no Services tab and never starts a vendor request on its own. A ride, delivery order, service hire or bill payment reaches it as a **Needs you** row and a sheet: the route or cart, the price, and one button, **Approve** for a co-sign. The one request a caregiver starts is a ride from a calendar event's **Getting there** row. Grace prepares and points but never submits: only a person's own tap (the senior's on her tablet, or a caregiver's on the Companion) submits a ride, order, hire or payment. A vendor that is not set up says "Not set up" and offers no button, and nothing shows as booked or paid until the vendor's own result has been observed. Spend above the household threshold needs the `PrimaryCaregiver`'s co-sign, and the senior's street address is withheld from home-service vendors until the `PrimaryCaregiver` approved the quote.

## Story: Track active concierge requests and inspect itemized quotes

> As a caregiver or older adult, I want to follow active rides, groceries,
> refills, appointments, handyman quotes, and bill payments and inspect every
> itemized quote before any money is spent or a vendor is dispatched.

### Every concierge task moves from request to an inspected itemized quote before execution

A concierge request names one of the six service domains (`RideTrip`, `GroceryOrder`, `RxRefill`, `ClinicBooking`, `HomeHandyman`, `BillPayment`), and only a domain whose vendor is set up can be requested. The concierge engine attaches a non-negative itemized quote with at least one line item. Quotes within the household threshold for non-handyman domains enter `QuoteReady`; quotes exceeding the household spend threshold or requesting a `HomeHandyman` enter `AwaitingCoSign`. Neither the senior nor the caregiver may approve a quote before inspecting its itemized breakdown.

```quint
type ServicesActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeEngine
type ServiceDomain = RideTrip | GroceryOrder | RxRefill | ClinicBooking | HomeHandyman | BillPayment
type ServicePhase = IdleService | Requested | QuoteReady | AwaitingCoSign | ApprovedExecution | Dispatched | CompletedService | RejectedService | VendorFailed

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
  etaMinutes: int,
  configured: Set[ServiceDomain],
  approvedBy: ServicesActor,
  vendorRef: str,
  forEventRef: str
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
  etaMinutes: 0,
  configured: Set(),
  approvedBy: ConciergeEngine,
  vendorRef: "",
  forEventRef: ""
}

pure def isActivePhase(phase: ServicePhase): bool =
  phase == Requested or phase == QuoteReady or phase == AwaitingCoSign or phase == ApprovedExecution or phase == Dispatched

pure def isSubmittedPhase(phase: ServicePhase): bool =
  phase == ApprovedExecution or phase == Dispatched or phase == CompletedService

pure def canSetSpendThreshold(s: ServicesHub, thresholdCents: int, by: ServicesActor): bool =
  (by == PrimaryCaregiver or by == SeniorOwner) and s.phase == IdleService and thresholdCents >= 0

pure def setSpendThreshold(s: ServicesHub, thresholdCents: int, by: ServicesActor): ServicesHub =
  { ...s, spendThresholdCents: thresholdCents }

pure def canRequestService(s: ServicesHub, domain: ServiceDomain, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor) and
  not(isActivePhase(s.phase)) and s.configured.contains(domain)

pure def freshRequest(domain: ServiceDomain, eventRef: str, s: ServicesHub): ServicesHub =
  { ...s,
    phase: Requested,
    domain: domain,
    quotedCents: 0,
    quoteItemCount: 0,
    quoteInspected: false,
    caregiverCoSigned: false,
    vendorApproved: false,
    addressReleasedToVendor: false,
    etaMinutes: 0,
    approvedBy: ConciergeEngine,
    vendorRef: "",
    forEventRef: eventRef }

pure def requestService(s: ServicesHub, domain: ServiceDomain, by: ServicesActor): ServicesHub =
  freshRequest(domain, "", s)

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
  { ...s, phase: ApprovedExecution, caregiverCoSigned: by == PrimaryCaregiver, approvedBy: by }

pure def canCoSignApprove(s: ServicesHub, by: ServicesActor): bool =
  by == PrimaryCaregiver and s.phase == AwaitingCoSign and s.quoteInspected

pure def coSignApprove(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s,
    phase: ApprovedExecution,
    caregiverCoSigned: true,
    vendorApproved: s.domain == HomeHandyman,
    approvedBy: by }

pure def canRejectQuote(s: ServicesHub, by: ServicesActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and
  (s.phase == QuoteReady or s.phase == AwaitingCoSign)

pure def rejectQuote(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s,
    phase: RejectedService,
    caregiverCoSigned: false,
    vendorApproved: false,
    addressReleasedToVendor: false }

pure def canDispatchService(s: ServicesHub, etaMinutes: int, vendorRef: str, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == ApprovedExecution and etaMinutes >= 0 and vendorRef != "" and
  (s.domain != HomeHandyman or s.vendorApproved)

pure def dispatchService(s: ServicesHub, etaMinutes: int, vendorRef: str, by: ServicesActor): ServicesHub =
  { ...s,
    phase: Dispatched,
    etaMinutes: etaMinutes,
    vendorRef: vendorRef,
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
  ((s.phase == IdleService or s.phase == Requested or s.phase == RejectedService or s.phase == VendorFailed) implies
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

pure def lawUnapprovedHandymanCannotDispatch(s: ServicesHub, etaMinutes: int, vendorRef: str): bool =
  (s.domain == HomeHandyman and not(s.vendorApproved)) implies not(canDispatchService(s, etaMinutes, vendorRef, ConciergeEngine))
```

### Co-signed orders, handyman approval, routine rides and quote rejections are reachable

```quint
pure val thresholdCentsValues = Set(-100, 0, 5000, 10000)
pure val quotedCentsValues = Set(-50, 2500, 4000, 8500)
pure val itemCountValues = Set(0, 1, 2, 4)
pure val etaMinutesValues = Set(-1, 0, 3, 8, 15, 20)
pure val vendorRefValues = Set("", "UB-88213")
pure val eventRefValues = Set("", "ev-patel")
pure val allSetUp: Set[ServiceDomain] = Set(RideTrip, GroceryOrder, RxRefill, ClinicBooking, HomeHandyman, BillPayment)
pure val sValues = Set(initial, { ...initial, configured: allSetUp },
  { ...initial, configured: allSetUp, phase: ApprovedExecution, domain: HomeHandyman, vendorApproved: false })

pure def sometimesHighSpendCoSignedAndCompleted(s: ServicesHub): bool =
  s.phase == CompletedService and s.quotedCents > s.spendThresholdCents and s.caregiverCoSigned

pure def sometimesHandymanDispatchedAfterApproval(s: ServicesHub): bool =
  s.phase == Dispatched and s.domain == HomeHandyman and s.addressReleasedToVendor and s.vendorApproved

pure def sometimesQuoteRejected(s: ServicesHub): bool =
  s.phase == RejectedService

pure def sometimesRideWithinThresholdCompleted(s: ServicesHub): bool =
  s.phase == CompletedService and s.domain == RideTrip and s.quotedCents <= s.spendThresholdCents

pure val eval_witness_sometimesHighSpendCoSignedAndCompleted = (
  ("setVendorConfigured", GroceryOrder, true, ConciergeEngine),
  ("requestService", GroceryOrder, SeniorOwner),
  ("presentQuote", 8500, 4, ConciergeEngine),
  ("inspectQuote", PrimaryCaregiver),
  ("coSignApprove", PrimaryCaregiver),
  ("dispatchService", 15, "UB-88213", ConciergeEngine),
  ("completeService", ConciergeEngine))

pure val eval_witness_sometimesHandymanDispatchedAfterApproval = (
  ("setVendorConfigured", HomeHandyman, true, ConciergeEngine),
  ("requestService", HomeHandyman, PrimaryCaregiver),
  ("presentQuote", 4000, 2, ConciergeEngine),
  ("inspectQuote", PrimaryCaregiver),
  ("coSignApprove", PrimaryCaregiver),
  ("dispatchService", 20, "UB-88213", ConciergeEngine))

pure val eval_witness_sometimesRideWithinThresholdCompleted = (
  ("setVendorConfigured", RideTrip, true, ConciergeEngine),
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("dispatchService", 8, "UB-88213", ConciergeEngine),
  ("updateLiveEta", 3, ConciergeEngine),
  ("completeService", ConciergeEngine))

pure val eval_witness_sometimesQuoteRejected = (
  ("setVendorConfigured", BillPayment, true, ConciergeEngine),
  ("requestService", BillPayment, SeniorOwner),
  ("presentQuote", 8500, 1, ConciergeEngine),
  ("rejectQuote", PrimaryCaregiver))

pure val eval_witness_canUpdateLiveEta = (
  ("setVendorConfigured", RideTrip, true, ConciergeEngine),
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("dispatchService", 8, "UB-88213", ConciergeEngine),
  ("updateLiveEta", 3, ConciergeEngine))
```

## Story: Book a ride from an event and see only what really happened

> As a caregiver, I want to book Mom's ride from her appointment's Getting
> there row with my own tap, see "Not set up" instead of a button when there is
> no ride service, and never see "Booked" or "Paid" before the vendor has
> actually confirmed it.

### A request needs a vendor that is set up, and a vendor that is not set up offers no request and no submit

The household's vendors are set up or not, one per service domain; only the concierge engine, which holds the vendor keys, records that. While a request is under way its domain's vendor stays set up. A domain whose vendor is not set up shows "Not set up" and offers no request button and no Approve.

```quint
pure def canSetVendorConfigured(s: ServicesHub, domain: ServiceDomain, on: bool, by: ServicesActor): bool =
  by == ConciergeEngine and on != s.configured.contains(domain) and
  not(isActivePhase(s.phase) and s.domain == domain)

pure def setVendorConfigured(s: ServicesHub, domain: ServiceDomain, on: bool, by: ServicesActor): ServicesHub =
  { ...s, configured: if (on) s.configured.union(Set(domain)) else s.configured.exclude(Set(domain)) }

pure def vendorStatusWords(s: ServicesHub, domain: ServiceDomain): str =
  if (s.configured.contains(domain)) "Set up" else "Not set up"

pure def alwaysNotSetUpVendorOffersNoSubmit(s: ServicesHub): bool =
  isActivePhase(s.phase) implies s.configured.contains(s.domain)

pure def lawNotSetUpVendorRefusesRequests(s: ServicesHub, domain: ServiceDomain, eventRef: str, by: ServicesActor): bool =
  not(s.configured.contains(domain)) implies
    (not(canRequestService(s, domain, by)) and
      (domain == RideTrip implies not(canRequestRideForEvent(s, eventRef, by))))
```

### Only a person's own tap submits a ride, order, hire or payment

A request moves to sending only from the Approve of the senior on her tablet or of the primary caregiver on the Companion: never from Grace or the concierge engine, which prepare the quote and report the vendor's answer. A caregiver books a ride from a calendar event's Getting there row with their own tap; that request names the event and then goes through the same quote and Approve.

```quint
pure def canRequestRideForEvent(s: ServicesHub, eventRef: str, by: ServicesActor): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and eventRef != "" and
  not(isActivePhase(s.phase)) and s.configured.contains(RideTrip)

pure def requestRideForEvent(s: ServicesHub, eventRef: str, by: ServicesActor): ServicesHub =
  freshRequest(RideTrip, eventRef, s)

pure def alwaysSubmitOnlyOnPersonTap(s: ServicesHub): bool =
  (isSubmittedPhase(s.phase) implies (s.approvedBy == SeniorOwner or s.approvedBy == PrimaryCaregiver)) and
  (s.forEventRef != "" implies s.domain == RideTrip)

pure def stepSubmitOnlyFromApprove(before: ServicesHub, via: str, after: ServicesHub): bool =
  (after.phase == ApprovedExecution and before.phase != ApprovedExecution) implies
    (via == "approveWithinThreshold" or via == "coSignApprove")

pure def lawEngineNeverSubmits(s: ServicesHub): bool =
  not(canApproveWithinThreshold(s, ConciergeEngine)) and not(canCoSignApprove(s, ConciergeEngine))
```

### Nothing shows as booked or paid until the vendor's result is observed

After an Approve the sheet says "Sending". It says booked, on its way or done only once the concierge engine reports the vendor's own reference; a vendor failure shows as failed with Retry, never as success.

```quint
pure def canFailSubmission(s: ServicesHub, by: ServicesActor): bool =
  by == ConciergeEngine and s.phase == ApprovedExecution

pure def failSubmission(s: ServicesHub, by: ServicesActor): ServicesHub =
  { ...s, phase: VendorFailed, caregiverCoSigned: false, vendorApproved: false, addressReleasedToVendor: false }

pure def alwaysConfirmedOnlyFromVendorResult(s: ServicesHub): bool =
  ((s.phase == Dispatched or s.phase == CompletedService) implies s.vendorRef != "") and
  (s.phase == ApprovedExecution or s.phase == VendorFailed implies s.vendorRef == "")

pure def stepBookedOnlyFromDispatch(before: ServicesHub, via: str, after: ServicesHub): bool =
  (after.phase == Dispatched and before.phase != Dispatched) implies via == "dispatchService"
```

### A ride booked from an event, a vendor failure and a not-set-up vendor are reachable

```quint
pure def sometimesRideForEventBooked(s: ServicesHub): bool =
  s.phase == Dispatched and s.forEventRef != "" and s.approvedBy == PrimaryCaregiver and s.vendorRef != ""

pure def sometimesVendorFailedAfterApprove(s: ServicesHub): bool =
  s.phase == VendorFailed

pure def sometimesVendorSetUpThenRemoved(s: ServicesHub): bool =
  s.phase == CompletedService and not(s.configured.contains(s.domain))

pure val eval_witness_sometimesRideForEventBooked = (
  ("setVendorConfigured", RideTrip, true, ConciergeEngine),
  ("requestRideForEvent", "ev-patel", PrimaryCaregiver),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", PrimaryCaregiver),
  ("approveWithinThreshold", PrimaryCaregiver),
  ("dispatchService", 8, "UB-88213", ConciergeEngine))

pure val eval_witness_sometimesVendorFailedAfterApprove = (
  ("setVendorConfigured", RideTrip, true, ConciergeEngine),
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("failSubmission", ConciergeEngine))

pure val eval_witness_sometimesVendorSetUpThenRemoved = (
  ("setVendorConfigured", RideTrip, true, ConciergeEngine),
  ("requestService", RideTrip, SeniorOwner),
  ("presentQuote", 2500, 1, ConciergeEngine),
  ("inspectQuote", SeniorOwner),
  ("approveWithinThreshold", SeniorOwner),
  ("dispatchService", 8, "UB-88213", ConciergeEngine),
  ("completeService", ConciergeEngine),
  ("setVendorConfigured", RideTrip, false, ConciergeEngine))
```
