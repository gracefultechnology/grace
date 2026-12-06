# Companion co-sign sheet, Getting there rides and her services

The Companion keeps no requests of its own. Rides, deliveries and services live in the concierge's [ride](../concierge/ridePlanning.md), [delivery](../concierge/groceryAndErrands.md) and [services](../concierge/homeServices.md) records, and what Susan sees on her phone are views of them: a **Needs you** row and the co-sign sheet when something waits on her OK, the status line under it, and the group of her services on My page, titled with her name as this caregiver calls her and "'s services". The Companion never starts a vendor request on its own; the one exception is a ride she books from an appointment's Getting there row, which the ride records hold like any other ride.

The co-sign sheet shows the total large, then two to four item lines, and for a home service the address only once the hire is approved. It has **Approve**, which asks for Face ID above Susan's limit, **Video call** her (named as this caregiver calls her), and **Not now**, which tells her tablet "Susan said not now". When Grace sends the request herself (a ride, a hire), Susan's Approve sends it, since she already chose it with her tap; when the last button sits on someone else's page (a store's Check out, an agency's form), Approve only lets her tap it there, on her tablet, and the Companion never opens that page. Grace drafts, reads back and points, and never submits anything. A vendor that is not set up says "Not set up", and nothing reads booked or ordered until the vendor's own reference has been seen.

## Story: OK what Margaret asked for from my phone, and see only what really happened

> As Susan, I want a request that needs my OK to reach me as one row and one
> sheet with the price and what it is for, to approve it, call Margaret about it or
> say not now, and to see "Booked" or "Ordered" only once the company itself
> confirmed it.

### The sheet's status line follows the record, and says booked or ordered only with the vendor's reference

A ride, an order or a hire waiting on the caregiver reads "Needs your OK", unless the caregiver already said not now. A ride or hire on its way to the company reads "Sending…" until the company's reference arrives, then "Booked · #88213". An order the caregiver approved, in the revision she approved, reads "Waiting for" her "to check out" (with her name as this caregiver calls her) through her own tap on Check out and her taps on the store's page, and "Ordered · arriving 2–4 pm" once the store's confirmation, with its order number, is seen; the [delivery records](../concierge/groceryAndErrands.md) hold no placed order without it. An order changed after the approval needs a new OK, and shows no sheet until she asks again; an order that never needed the caregiver's OK shows no sheet on her phone. A ride where no car came reads "Didn't go through · Try again". Anything else shows no sheet.

```quint
import ridePlanning as RP from "../concierge/ridePlanning"
import groceryAndErrands as GE from "../concierge/groceryAndErrands"
import homeServices as HS from "../concierge/homeServices"
import careCircle as CC from "../shared/careCircle"
import sharedCalendar as SC from "./sharedCalendar"
import calendar as CAL from "../app/calendar"

type SheetStatus = NoSheet | NeedsYourOk | Sending | WaitingForHerTap | Booked | Ordered | DidntGoThrough

pure def rideUnderWay(phase: RP::RidePhase): bool =
  phase == RP::Requested or phase == RP::DriverAssigned or phase == RP::CarHere or phase == RP::OnTrip or phase == RP::Arrived

pure def rideSheet(phase: RP::RidePhase, vendorRef: str, declined: bool): SheetStatus =
  if (phase == RP::AwaitingCoSign) (if (declined) NoSheet else NeedsYourOk)
  else if (rideUnderWay(phase)) (if (vendorRef != "") Booked else Sending)
  else if (phase == RP::NoCarCame) DidntGoThrough
  else NoSheet

pure def orderPlaced(phase: GE::OrderPhase): bool =
  phase == GE::Placed or phase == GE::OnTheWay or phase == GE::Unobserved or phase == GE::Delivered

pure def orderSheet(phase: GE::OrderPhase, receiptRef: str, declined: bool, approvedThisRevision: bool): SheetStatus =
  if (phase == GE::AwaitingCoSign) (if (declined) NoSheet else NeedsYourOk)
  else if (not(approvedThisRevision)) NoSheet
  else if (phase == GE::Reviewing or phase == GE::AtCheckout) WaitingForHerTap
  else if (orderPlaced(phase) and receiptRef != "") Ordered
  else NoSheet

pure def hireSheet(phase: HS::JobPhase, bookedEvidence: str, declined: bool): SheetStatus =
  if (phase == HS::AwaitingCoSign) (if (declined) NoSheet else NeedsYourOk)
  else if (phase == HS::Booking) Sending
  else if (phase == HS::Booked or phase == HS::Done) (if (bookedEvidence != "") Booked else Sending)
  else NoSheet

pure def rideSheetOf(r: RP::Ride): SheetStatus = rideSheet(r.phase, r.vendorRef, r.caregiverDeclined)
pure def approvedThisRevision(o: GE::DeliveryOrder): bool =
  o.coSignNeeded and o.coSignedBy == GE::CaregiverInCompanion and o.coSignedRevision == o.revision

pure def orderSheetOf(o: GE::DeliveryOrder): SheetStatus = orderSheet(o.phase, o.receiptRef, o.caregiverDeclined, approvedThisRevision(o))
pure def hireSheetOf(j: HS::Job): SheetStatus = hireSheet(j.phase, j.bookedEvidence, j.caregiverDeclined)

pure def lawRideBookedOnlyWithTheCompanysReference(phase: RP::RidePhase, vendorRef: str, declined: bool): bool =
  (rideSheet(phase, vendorRef, declined) == Booked implies vendorRef != "") and
  (rideSheet(phase, vendorRef, declined) == NeedsYourOk implies (phase == RP::AwaitingCoSign and not(declined)))

pure def lawOrderedOnlyWithTheStoresReceipt(phase: GE::OrderPhase, receiptRef: str, declined: bool, approved: bool): bool =
  (orderSheet(phase, receiptRef, declined, approved) == Ordered implies receiptRef != "") and
  (orderSheet(phase, receiptRef, declined, approved) == NeedsYourOk implies (phase == GE::AwaitingCoSign and not(declined))) and
  ((orderSheet(phase, receiptRef, declined, approved) == WaitingForHerTap or orderSheet(phase, receiptRef, declined, approved) == Ordered) implies approved)

pure def lawHireBookedOnlyWithTheProsConfirmation(phase: HS::JobPhase, bookedEvidence: str, declined: bool): bool =
  (hireSheet(phase, bookedEvidence, declined) == Booked implies bookedEvidence != "") and
  (hireSheet(phase, bookedEvidence, declined) == NeedsYourOk implies (phase == HS::AwaitingCoSign and not(declined)))

pure val vendorRefValues = Set("", "uh-trip-9")
pure val receiptRefValues = Set("", "kr-5521")
pure val bookedEvidenceValues = Set("", "pro-confirm-1")
pure val approvedValues = Set(true, false)
```

### Bills and benefits applications follow their own guardrail and benefits records on the co-sign sheet

Bills awaiting Susan's OK read from the household [bill-pay guardrails](../concierge/billPayGuardrails.md) record, and benefits applications read from the household [benefits](../shared/benefits.md) record. Neither keeps a separate local list on the Companion.

```quint
import billPayGuardrails as BP from "../concierge/billPayGuardrails"
import benefits as BEN from "../shared/benefits"

pure def billSheetOf(b: BP::BillPayPolicy): SheetStatus =
  if (b.phase == BP::AwaitingCaregiverCoSign) NeedsYourOk
  else if (b.phase == BP::BillReadyToDispatch) (if (b.serverRecord.channel == BP::OnlinePortal) WaitingForHerTap else Sending)
  else if (b.phase == BP::BillDispatched) Sending
  else if (b.phase == BP::BillConfirmed and b.serverRecord.confirmationRef != "") Booked
  else NoSheet

pure def applicationSheetOf(k: BEN::BenefitCase): SheetStatus =
  if (k.phase == BEN::Ready) NeedsYourOk
  else if (k.phase == BEN::AtAgency) WaitingForHerTap
  else if (k.phase == BEN::Submitted or k.phase == BEN::Approved) Ordered
  else NoSheet
```

### Approve sends a ride or a hire, but only reopens the last button for her on a store's or an agency's page

Susan's Approve is the submitting tap for what Grace sends herself, a ride or a hire. For an order or an application whose last button is on a store's or agency's page, Approve only lets her tap Check out or Go to the agency site there, on her tablet; her tablet then says "Susan said yes. Tap Check out when you're ready." Approving an order never checks it out: the order stays in review, approved for that revision, until her own tap. Approve asks for Face ID when the total is above Susan's limit for that kind, from the spending limits on My page, and never at or below it.

```quint
type OkFor = ARide | AHire | AnOrder | AnApplication

pure def approveSends(k: OkFor): bool = k == ARide or k == AHire

pure def lawApproveOnlyReopensThirdPartyButtons(k: OkFor): bool =
  ((k == AnOrder or k == AnApplication) implies not(approveSends(k))) and
  ((k == ARide or k == AHire) implies approveSends(k))

pure def lawApprovingAnOrderNeverChecksItOut(ds: GE::Deliveries, orderId: str, rev: int): bool =
  GE::approveGroceryCart(ds, orderId, rev, GE::PrimaryCaregiver).orders.every(o =>
    GE::isTappedPhase(o.phase) implies ds.orders.some(b => b.id == o.id and b.phase == o.phase)) and
  (ds.orders.some(b => b.id == orderId and b.phase == GE::AwaitingCoSign and b.revision == rev and b.coSignNeeded) implies
    GE::approveGroceryCart(ds, orderId, rev, GE::PrimaryCaregiver).orders.some(o => o.id == orderId and orderSheetOf(o) == WaitingForHerTap))

pure val orderIdValues = Set("order-1")
pure val revValues = Set(0, 1)
```

### The sheet shows her home address only for a hire that is approved and being booked

A home service's sheet never shows her address while the hire waits for an OK. Once it is booked or being booked and the address was released to the pro, the sheet shows it.

```quint
pure def hirePastApproval(phase: HS::JobPhase): bool =
  phase == HS::Booking or phase == HS::Booked or phase == HS::Done

pure def sheetShowsAddress(phase: HS::JobPhase, addressReleased: bool): bool =
  addressReleased and hirePastApproval(phase)

pure def lawAddressOnlyAfterApproval(phase: HS::JobPhase, addressReleased: bool): bool =
  sheetShowsAddress(phase, addressReleased) implies (phase != HS::AwaitingCoSign and hirePastApproval(phase))
```

### The Companion starts no vendor request except a ride from an appointment's Getting there

Nothing on the Companion starts an order, a hire or an application. The one request a caregiver starts is a ride booked from an appointment's Getting there row, and only where that row offers Book a ride: a car may be needed, a ride service is set up and no ride is linked to the appointment yet.

```quint
pure def companionMayStart(k: OkFor, shown: SC::GettingThereShown): bool = k == ARide and shown == SC::BookARide

pure def lawCompanionStartsOnlyRidesToAppointments(k: OkFor, way: CAL::GettingThere, ridesSetUp: bool, rideId: str, rideVendorRef: str): bool =
  companionMayStart(k, SC::gettingThereShown(way, ridesSetUp, rideId, rideVendorRef)) implies
    (k == ARide and ridesSetUp and rideId == "" and (way == CAL::CarService or way == CAL::NotChosen))

pure val wayValues = Set(CAL::CarService, CAL::NotChosen, CAL::FamilyDrives, CAL::OnMyOwn)
pure val ridesSetUpValues = Set(true, false)
pure val rideIdValues = Set("", "ride-1")
pure val rideVendorRefValues = Set("", "uh-trip-9")
```

## Story: See Margaret's services and my spending limits on My page

> As Susan, I want one group on My page that says for each of Margaret's services
> whether it is connected or not set up, and one screen where I say how much
> Margaret may spend before I am asked.

### Each of her services reads Connected or Not set up from its own records

The group of her services lists Ride service, Stores and pharmacy, Usual groceries, Services (People Susan trusts) and Benefits access, each "Connected" when its records are set up and "Not set up" otherwise, followed by Spending limits.

```quint
type HerService = RideService | StoresAndPharmacy | UsualGroceries | HomeServicesRow | BenefitsAccess

pure def connectedWords(connected: bool): str = if (connected) "Connected" else "Not set up"

pure def serviceConnected(s: HerService, rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services, benefitsAccess: bool): bool =
  match s {
    | RideService => RP::ridesSetUp(rs)
    | StoresAndPharmacy => ds.storesSetUp.size() > 0
    | UsualGroceries => ds.staples.length() > 0
    | HomeServicesRow => ss.setUp
    | BenefitsAccess => benefitsAccess
  }

pure def lawConnectedOnlyWhenSetUp(connected: bool): bool =
  (connectedWords(connected) == "Connected") iff connected
```

### Spending limits are one screen over the ride, delivery and services caps

"Ask me before" her name "spends more than" shows the ride, delivery and services caps from their records (at first $50, $120 and $150) and **Ask me every time**, which sets the ask-every-time switch of all three records (the ride, delivery and services settings) and reads on only when all three ask every time. Approve asks for Face ID when a ride, an order or a hire costs more than its own cap here, never at or below it; an application carries no amount and never asks.

```quint
type SpendingLimits = { ridesCents: int, deliveryCents: int, servicesCents: int, askEveryTime: bool }

pure def spendingLimits(rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services): SpendingLimits =
  { ridesCents: rs.fareCapCents, deliveryCents: ds.spendCapCents, servicesCents: ss.serviceCapCents,
    askEveryTime: rs.askEveryTime and ds.askEveryTime and ss.askEveryTime }

pure def lawLimitsComeFromTheirRecords(rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services): bool =
  spendingLimits(rs, ds, ss) ==
    { ridesCents: rs.fareCapCents, deliveryCents: ds.spendCapCents, servicesCents: ss.serviceCapCents,
      askEveryTime: rs.askEveryTime and ds.askEveryTime and ss.askEveryTime }

pure def capFor(k: OkFor, l: SpendingLimits): int =
  match k {
    | ARide => l.ridesCents
    | AnOrder => l.deliveryCents
    | AHire => l.servicesCents
    | AnApplication => 0
  }

pure def approveNeedsFaceId(k: OkFor, totalCents: int, l: SpendingLimits): bool =
  k != AnApplication and totalCents > capFor(k, l)

pure def lawFaceIdAboveTheLimit(k: OkFor, totalCents: int, rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services): bool = {
  val l = spendingLimits(rs, ds, ss)
  not(approveNeedsFaceId(k, capFor(k, l), l)) and
  ((k == ARide and totalCents > rs.fareCapCents) implies approveNeedsFaceId(k, totalCents, l)) and
  ((k == AnOrder and totalCents > ds.spendCapCents) implies approveNeedsFaceId(k, totalCents, l)) and
  ((k == AHire and totalCents > ss.serviceCapCents) implies approveNeedsFaceId(k, totalCents, l)) and
  (approveNeedsFaceId(k, totalCents, l) implies (k != AnApplication and totalCents > capFor(k, l)))
}

pure val totalCentsValues = Set(2400, 5000, 8500, 13000, 16000)
pure val rsValues = Set(RP::initial)
pure val dsValues = Set(
  GE::initial,
  GE::requestCoSign(
    GE::buildReviewableCart(GE::setUpStore(GE::initial, GE::Groceries, GE::PrimaryCaregiver), "order-1", GE::Groceries,
      GE::KrogerCart, 12, 15000, true, false, "Leave bags inside", "low-glycemic diet", GE::GroceryAgent),
    "order-1", GE::SeniorOwner)
)
pure val ssValues = Set(HS::initial)
```
