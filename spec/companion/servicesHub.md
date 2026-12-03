# Companion co-sign sheet, Getting there rides and Mom's services

The Companion keeps no requests of its own. Rides, deliveries and services live in the concierge's [ride](../concierge/ridePlanning.md), [delivery](../concierge/groceryAndErrands.md) and [services](../concierge/homeServices.md) records, and what Susan sees on her phone are views of them: a **Needs you** row and the co-sign sheet when something waits on her OK, the status line under it, and the **Mom's services** group on My page. The Companion never starts a vendor request on its own; the one exception is a ride she books from an appointment's Getting there row, which the ride records hold like any other ride.

The co-sign sheet shows the total large, then two to four item lines, and for a home service the address only once the hire is approved. It has **Approve**, which asks for Face ID above Susan's limit, **Video call Mom**, and **Not now**, which tells Mom's tablet "Susan said not now". When Grace sends the request herself (a ride, a hire), Susan's Approve sends it, since Mom already chose it with her tap; when the last button sits on someone else's page (a store's Check out, an agency's form), Approve only lets Mom tap it there. Grace drafts, reads back and points, and never submits anything. A vendor that is not set up says "Not set up", and nothing reads booked or ordered until the vendor's own reference has been seen.

## Story: OK what Mom asked for from my phone, and see only what really happened

> As Susan, I want a request that needs my OK to reach me as one row and one
> sheet with the price and what it is for, to approve it, call Mom about it or
> say not now, and to see "Booked" or "Ordered" only once the company itself
> confirmed it.

### The sheet's status line follows the record, and says booked or ordered only with the vendor's reference

A ride, an order or a hire waiting on the caregiver reads "Needs your OK", unless the caregiver already said not now. A ride or hire on its way to the company reads "Sending…" until the company's reference arrives, then "Booked · #88213". An order the caregiver approved reads "Waiting for Mom to check out" until her own tap on the store's page, then "Sending…" until the store's receipt is seen, then "Ordered · arriving 2–4 pm". A ride where no car came reads "Didn't go through · Try again". Anything else shows no sheet.

```quint
import ridePlanning as RP from "../concierge/ridePlanning"
import groceryAndErrands as GE from "../concierge/groceryAndErrands"
import homeServices as HS from "../concierge/homeServices"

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

pure def orderSheet(phase: GE::OrderPhase, receiptRef: str, declined: bool): SheetStatus =
  if (phase == GE::AwaitingCoSign) (if (declined) NoSheet else NeedsYourOk)
  else if (phase == GE::AtCheckout) WaitingForHerTap
  else if (orderPlaced(phase)) (if (receiptRef != "") Ordered else Sending)
  else NoSheet

pure def hireSheet(phase: HS::JobPhase, bookedEvidence: str, declined: bool): SheetStatus =
  if (phase == HS::AwaitingCoSign) (if (declined) NoSheet else NeedsYourOk)
  else if (phase == HS::Booking) Sending
  else if (phase == HS::Booked or phase == HS::Done) (if (bookedEvidence != "") Booked else Sending)
  else NoSheet

pure def rideSheetOf(r: RP::Ride): SheetStatus = rideSheet(r.phase, r.vendorRef, r.caregiverDeclined)
pure def orderSheetOf(o: GE::DeliveryOrder): SheetStatus = orderSheet(o.phase, o.receiptRef, o.caregiverDeclined)
pure def hireSheetOf(j: HS::Job): SheetStatus = hireSheet(j.phase, j.bookedEvidence, j.caregiverDeclined)

pure def lawRideBookedOnlyWithTheCompanysReference(phase: RP::RidePhase, vendorRef: str, declined: bool): bool =
  (rideSheet(phase, vendorRef, declined) == Booked implies vendorRef != "") and
  (rideSheet(phase, vendorRef, declined) == NeedsYourOk implies (phase == RP::AwaitingCoSign and not(declined)))

pure def lawOrderedOnlyWithTheStoresReceipt(phase: GE::OrderPhase, receiptRef: str, declined: bool): bool =
  (orderSheet(phase, receiptRef, declined) == Ordered implies receiptRef != "") and
  (orderSheet(phase, receiptRef, declined) == NeedsYourOk implies (phase == GE::AwaitingCoSign and not(declined)))

pure def lawHireBookedOnlyWithTheProsConfirmation(phase: HS::JobPhase, bookedEvidence: str, declined: bool): bool =
  (hireSheet(phase, bookedEvidence, declined) == Booked implies bookedEvidence != "") and
  (hireSheet(phase, bookedEvidence, declined) == NeedsYourOk implies (phase == HS::AwaitingCoSign and not(declined)))

pure val vendorRefValues = Set("", "uh-trip-9")
pure val receiptRefValues = Set("", "kr-5521")
pure val bookedEvidenceValues = Set("", "pro-confirm-1")
```

### Approve sends a ride or a hire, but only reopens the last button for her on a store's or an agency's page

Susan's Approve is the submitting tap for what Grace sends herself, a ride or a hire. For an order or an application whose last button is on a store's or agency's page, Approve only lets Mom tap Check out or Go to the agency site there; Mom's tablet then says "Susan said yes. Tap Check out when you're ready." Approve asks for Face ID when the total is above Susan's limit for that kind.

```quint
type OkFor = ARide | AHire | AnOrder | AnApplication

pure def approveSends(k: OkFor): bool = k == ARide or k == AHire

pure def approveNeedsFaceId(totalCents: int, limitCents: int): bool = totalCents > limitCents

pure def lawApproveOnlyReopensThirdPartyButtons(k: OkFor): bool =
  ((k == AnOrder or k == AnApplication) implies not(approveSends(k))) and
  ((k == ARide or k == AHire) implies approveSends(k))

pure def lawFaceIdAboveTheLimit(totalCents: int, limitCents: int): bool =
  approveNeedsFaceId(totalCents, limitCents) iff totalCents > limitCents

pure val totalCentsValues = Set(2400, 5000, 8500)
pure val limitCentsValues = Set(5000)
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

Nothing on the Companion starts an order, a hire or an application. The one request a caregiver starts is a ride booked from an appointment's Getting there row.

```quint
pure def companionMayStart(k: OkFor, fromAppointment: bool): bool = k == ARide and fromAppointment

pure def lawCompanionStartsOnlyRidesToAppointments(k: OkFor, fromAppointment: bool): bool =
  companionMayStart(k, fromAppointment) implies (k == ARide and fromAppointment)
```

## Story: See Mom's services and my spending limits on My page

> As Susan, I want one group on My page that says for each of Mom's services
> whether it is connected or not set up, and one screen where I say how much
> Mom may spend before I am asked.

### Each of Mom's services reads Connected or Not set up from its own records

The **Mom's services** group lists Ride service, Stores and pharmacy, Usual groceries, Services (People Susan trusts) and Benefits access, each "Connected" when its records are set up and "Not set up" otherwise, followed by Spending limits.

```quint
type MomsService = RideService | StoresAndPharmacy | UsualGroceries | HomeServicesRow | BenefitsAccess

pure def connectedWords(connected: bool): str = if (connected) "Connected" else "Not set up"

pure def serviceConnected(s: MomsService, rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services, benefitsAccess: bool): bool =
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

"Ask me before Mom spends more than" shows the ride, delivery and services caps from their records (at first $50, $120 and $150) and **Ask me every time**, which is on only when both the ride and delivery records ask every time.

```quint
type SpendingLimits = { ridesCents: int, deliveryCents: int, servicesCents: int, askEveryTime: bool }

pure def spendingLimits(rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services): SpendingLimits =
  { ridesCents: rs.fareCapCents, deliveryCents: ds.spendCapCents, servicesCents: ss.serviceCapCents,
    askEveryTime: rs.askEveryTime and ds.askEveryTime }

pure def lawLimitsComeFromTheirRecords(rs: RP::Rides, ds: GE::Deliveries, ss: HS::Services): bool =
  spendingLimits(rs, ds, ss) ==
    { ridesCents: rs.fareCapCents, deliveryCents: ds.spendCapCents, servicesCents: ss.serviceCapCents,
      askEveryTime: rs.askEveryTime and ds.askEveryTime }

pure val rsValues = Set(RP::initial)
pure val dsValues = Set(GE::initial)
pure val ssValues = Set(HS::initial)
```
