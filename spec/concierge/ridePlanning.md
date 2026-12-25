# Rides: Grace sets a ride up, the person's own tap books it

Rides work like a very simple car service for an older adult. She picks where to go (her next appointment, a saved place or somewhere else she tells Grace), now or later, sees the pickup time, when she gets there, the ride home and about what it costs, and books with one tap of her own on Book ride. Grace may find the place, work out when to leave, fetch the fare from the ride service and point at the button, but she never books, retries or cancels a ride herself. Susan, her caregiver, can book or approve a ride from the Companion with her own tap. Every ride goes to a ride service that has signed a HIPAA business associate agreement (Uber Health or Lyft Concierge), the driver sees only a pickup note, and what the ride is for stays private. A ride to an appointment books the ride home at the same tap, at a set time by default. Live progress (booking, a car on the way, the car at the door, the trip, the arrival, no car coming) comes only from the ride service's own reports, so Grace never claims a ride is booked, coming or there before the service says so. A ride linked to a calendar appointment shows on that appointment, and the Rides glance (accessible via Calendar, voice, saved route, and Companion while the Uber shortcut holds the Rides quarter tile on the active 7/8-stop Home track in `prototype/layer/core.js`) shows the one ride that matters most right now, and nothing older than today. The tablet places no phone calls: Susan has the driver's number in the Companion.

Times are minutes on one clock, and a day is 1440 minutes. The household's cloud moves the clock: it counts the minutes since 1970 in the household's own time zone, so each day on it is a day of the household's calendar. The tablet keeps its own copy on time the same way. Money is in cents. The list of rides holds every ride the household has set up, each keyed by its id; a ride home is a ride of its own, linked to the ride there.

## Story: Susan sets up rides

> As Susan, I want to connect the ride service, give the driver Margaret's phone number, set how much a ride may cost before I am asked and say how she gets in a car, so that Margaret never has to set anything up and Grace never pretends rides work before they do.

### Rides say Not set up until a caregiver connects a ride service and gives a phone for the driver

Until a caregiver connects Uber Health or Lyft Concierge and gives the phone the driver will call (a mobile or a landline), no ride can be set up, and the Home card says "Not set up" with "Susan can set this up from her phone." Only a caregiver sets that phone, the spending limit for rides, whether she is asked before every ride ("Ask me every time"), and the person's mobility.

```quint
type SecretMedicalNote = str
type SecretUberHealthApiKey = str
type SecretLyftHealthcareApiKey = str
pure def declassifyToUberHealthHeader(key: SecretUberHealthApiKey): str = key
pure def declassifyToLyftHealthcareHeader(key: SecretLyftHealthcareApiKey): str = key
type RideActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | RideOrchestrator | DriverWebhook
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type Mobility = Standard | WheelchairAccessible | DoorThroughDoor
type RiderPhone = NoRiderPhone | Landline | MobilePhone
type RideProvider = UberHealth | LyftConcierge
type TripPurpose = MedicalAppointment | Errand
type WhenMode = Now | PickupAt | ArriveBy
type ReturnMode = NoReturn | ReturnAt | ReturnWhenReady
type Leg = Outbound | RideHome
type RidePhase = Quoting | Quoted | AwaitingCoSign | Requested | DriverAssigned | CarHere | OnTrip | Arrived | Cancelled | NoCarCame
type VendorRideEvent = CarArrived | PickedUp | DroppedOff | NoDriverFound | DriverCancelled | RequestRefused
type NoCarCause = NotMissed | NoDriverAvailable | DriverWithdrew | ServiceRefused
type RideQuote = {
  provider: RideProvider,
  fareCents: int,
  fareMaxCents: int,
  returnFareCents: int,
  pickupEtaMin: int,
  quoteRef: str,
  expiresAt: int
}
type Driver = { firstName: str, carModel: str, plate: str }
type Ride = {
  id: str,
  leg: Leg,
  returnOf: str,
  purpose: TripPurpose,
  calendarRef: str,
  pickup: str,
  destination: str,
  mobility: Mobility,
  whenMode: WhenMode,
  whenMin: int,
  travelMin: int,
  checkInLeadMin: int,
  boardingBufferMin: int,
  pickupMin: int,
  returnMode: ReturnMode,
  returnAtMin: int,
  phase: RidePhase,
  quote: RideQuote,
  driver: Driver,
  liveEtaMin: int,
  preparedByGrace: bool,
  coSignNeeded: bool,
  caregiverDeclined: bool,
  requestedBy: Tapper,
  returnAuthorizedBy: Tapper,
  cancelledBy: Tapper,
  vendorRef: str,
  noCarCause: NoCarCause,
  noLongerFits: bool,
  rideHomeId: str,
  attempts: int,
  endedAt: int,
  cancelFeeCents: int,
  driverNote: str,
  privateMedicalNote: SecretMedicalNote
}
type Rides = {
  rides: List[Ride],
  vendors: Set[RideProvider],
  riderPhone: RiderPhone,
  fareCapCents: int,
  askEveryTime: bool,
  mobility: Mobility,
  clock: int
}

pure val initial: Rides = {
  rides: List(),
  vendors: Set(),
  riderPhone: NoRiderPhone,
  fareCapCents: 5000,
  askEveryTime: false,
  mobility: Standard,
  clock: 0
}

pure val noQuote: RideQuote = {
  provider: UberHealth,
  fareCents: 0,
  fareMaxCents: 0,
  returnFareCents: 0,
  pickupEtaMin: 0,
  quoteRef: "",
  expiresAt: 0
}

pure val noDriver: Driver = { firstName: "", carModel: "", plate: "" }

pure def isRideCaregiver(by: RideActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isRideTapper(by: RideActor): bool =
  by == SeniorOwner or isRideCaregiver(by)

pure def tapOf(by: RideActor): Tapper =
  if (by == SeniorOwner) PersonOnTablet else if (isRideCaregiver(by)) CaregiverInCompanion else NoTap

pure def ridesSetUp(rs: Rides): bool = rs.vendors.size() > 0 and rs.riderPhone != NoRiderPhone

pure def canSetUpRideVendor(rs: Rides, provider: RideProvider, by: RideActor): bool =
  isRideCaregiver(by) and not(rs.vendors.contains(provider))

pure def setUpRideVendor(rs: Rides, provider: RideProvider, by: RideActor): Rides =
  { ...rs, vendors: rs.vendors.union(Set(provider)) }

pure def canConfigureRides(rs: Rides, fareCapCents: int, askEveryTime: bool, mobility: Mobility, riderPhone: RiderPhone, by: RideActor): bool =
  isRideCaregiver(by) and fareCapCents >= 0 and riderPhone != NoRiderPhone

pure def configureRides(rs: Rides, fareCapCents: int, askEveryTime: bool, mobility: Mobility, riderPhone: RiderPhone, by: RideActor): Rides =
  { ...rs, fareCapCents: fareCapCents, askEveryTime: askEveryTime, mobility: mobility, riderPhone: riderPhone }

pure def alwaysNoRideBeforeSetUp(rs: Rides): bool =
  (not(ridesSetUp(rs)) implies rs.rides.length() == 0) and rs.fareCapCents >= 0 and rs.clock >= 0
```

## Story: Book a ride

> As Margaret, I want to pick where I am going and when, see the pickup time, when I get there, my ride home and about what it costs, and book the whole trip with one tap of my own on Book ride. When Grace sets a ride up for me from my calendar, I still decide.

### Grace and the household may set a ride up, which leaves it waiting for the ride service's price

Grace, the person or a caregiver can set up a ride to a named place: now, picked up at a time, or there by a time. For an appointment Grace works out the pickup from the arrival time, the travel time, a check-in lead and a boarding buffer for the person's mobility. A ride to a medical appointment always plans a way home: a ride home at a set time (by default the appointment's end plus 30 minutes, which Grace fills in), or "When I call for it", which is offered only when the driver's phone is a mobile she can text from. The driver sees only the pickup note; what the visit is for is kept private. A new ride needs an id no other ride has.

```quint
pure def boardingBufferFor(mobility: Mobility): int =
  match mobility {
    | Standard => 5
    | WheelchairAccessible => 15
    | DoorThroughDoor => 15
  }

pure def checkInLeadFor(purpose: TripPurpose): int =
  if (purpose == MedicalAppointment) 15 else 0

pure def pickupFor(whenMode: WhenMode, whenMin: int, travelMin: int, checkInLeadMin: int, boardingBufferMin: int, clock: int): int =
  match whenMode {
    | Now => clock
    | PickupAt => whenMin
    | ArriveBy => whenMin - travelMin - checkInLeadMin - boardingBufferMin
  }

pure def hasRide(rs: Rides, id: str): bool = rs.rides.some(r => r.id == id)

pure def returnFits(rs: Rides, purpose: TripPurpose, returnMode: ReturnMode, returnAtMin: int, pickupMin: int, travelMin: int): bool =
  (purpose == MedicalAppointment implies returnMode != NoReturn) and
  (returnMode == ReturnAt implies returnAtMin > pickupMin + travelMin) and
  (returnMode == ReturnWhenReady implies rs.riderPhone == MobilePhone)

pure def canPrepareRide(
  rs: Rides,
  id: str,
  purpose: TripPurpose,
  destination: str,
  calendarRef: str,
  whenMode: WhenMode,
  whenMin: int,
  travelMin: int,
  returnMode: ReturnMode,
  returnAtMin: int,
  by: RideActor
): bool = {
  val pickupMin = pickupFor(whenMode, whenMin, travelMin, checkInLeadFor(purpose), boardingBufferFor(rs.mobility), rs.clock)
  (isRideTapper(by) or (by == RideOrchestrator and graceMayOffer(rs, purpose, calendarRef, pickupMin))) and
  ridesSetUp(rs) and id != "" and not(hasRide(rs, id)) and destination != "" and travelMin > 0 and
  pickupMin >= rs.clock and returnFits(rs, purpose, returnMode, returnAtMin, pickupMin, travelMin)
}

pure def prepareRide(
  rs: Rides,
  id: str,
  purpose: TripPurpose,
  destination: str,
  calendarRef: str,
  whenMode: WhenMode,
  whenMin: int,
  travelMin: int,
  returnMode: ReturnMode,
  returnAtMin: int,
  driverNote: str,
  medicalNote: SecretMedicalNote,
  by: RideActor
): Rides = {
  val checkIn = checkInLeadFor(purpose)
  val buffer = boardingBufferFor(rs.mobility)
  val ride = {
    id: id,
    leg: Outbound,
    returnOf: "",
    purpose: purpose,
    calendarRef: calendarRef,
    pickup: "Home",
    destination: destination,
    mobility: rs.mobility,
    whenMode: whenMode,
    whenMin: whenMin,
    travelMin: travelMin,
    checkInLeadMin: checkIn,
    boardingBufferMin: buffer,
    pickupMin: pickupFor(whenMode, whenMin, travelMin, checkIn, buffer, rs.clock),
    returnMode: returnMode,
    returnAtMin: if (returnMode == ReturnAt) returnAtMin else 0,
    phase: Quoting,
    quote: noQuote,
    driver: noDriver,
    liveEtaMin: 0,
    preparedByGrace: by == RideOrchestrator,
    coSignNeeded: false,
    caregiverDeclined: false,
    requestedBy: NoTap,
    returnAuthorizedBy: NoTap,
    cancelledBy: NoTap,
    vendorRef: "",
    noCarCause: NotMissed,
    noLongerFits: false,
    rideHomeId: "",
    attempts: 0,
    endedAt: 0,
    cancelFeeCents: 0,
    driverNote: driverNote,
    privateMedicalNote: medicalNote
  }
  { ...rs, rides: rs.rides.append(ride) }
}

pure def pickupLeavesTimeForTheDoor(r: Ride): bool =
  r.travelMin > 0 and r.boardingBufferMin == boardingBufferFor(r.mobility) and
  r.checkInLeadMin == checkInLeadFor(r.purpose) and
  (r.whenMode == ArriveBy implies
    r.pickupMin == r.whenMin - r.travelMin - r.checkInLeadMin - r.boardingBufferMin)

pure def appointmentPlansTheWayHome(r: Ride): bool =
  (r.leg == Outbound and r.purpose == MedicalAppointment) implies r.returnMode != NoReturn

pure def alwaysPickupLeavesTimeForTheDoor(rs: Rides): bool =
  rs.rides.every(r => pickupLeavesTimeForTheDoor(r) and appointmentPlansTheWayHome(r))
```

### Grace offers one ride at a time, for an appointment at most three days ahead

Grace sets a ride up on her own only for a medical appointment on the calendar whose pickup is at most three days away, and only while no other ride she offered, and nobody has booked yet, is still waiting for a decision. She fetches its price when the person opens it. The Home card then asks "Ride to Dr. Patel? Friday 9:20 am".

```quint
pure def isOfferPhase(p: RidePhase): bool =
  p == Quoting or p == Quoted or p == AwaitingCoSign

pure def isGraceOffer(r: Ride): bool =
  r.preparedByGrace and r.attempts == 0 and isOfferPhase(r.phase)

pure def graceOfferOpen(rs: Rides): bool = rs.rides.some(r => isGraceOffer(r))

pure def graceMayOffer(rs: Rides, purpose: TripPurpose, calendarRef: str, pickupMin: int): bool =
  purpose == MedicalAppointment and calendarRef != "" and pickupMin <= rs.clock + 3 * 1440 and not(graceOfferOpen(rs))

pure def sometimesGraceOffersARide(rs: Rides): bool =
  graceOfferOpen(rs)
```

### The fare shown is the ride service's own quote, and Susan is asked when it is over the limit

A ride getting a price has no quote yet, and only a quote from a connected ride service moves it to quoted, with a fare, a fare range, the fare home, minutes until pickup, the service's quote reference and when the quote expires. The person sees "About $24" with the range, or "there and back" with both fares. A ride needs a caregiver's OK when she asked to be asked every time, or when the top of the fare range, with the fare home if the ride plans one, is over the rides limit. Discovered by the proof: without "a ride getting a price has no quote yet", a ride cancelled while getting a price could not be shown to have had its fare shown.

```quint
pure def needsCoSign(rs: Rides, r: Ride, fareMaxCents: int, returnFareCents: int): bool =
  rs.askEveryTime or fareMaxCents + (if (r.returnMode == NoReturn) 0 else returnFareCents) > rs.fareCapCents

pure def quoteFits(r: Ride, rs: Rides, provider: RideProvider, fareCents: int, fareMaxCents: int, returnFareCents: int, pickupEtaMin: int, quoteRef: str, expiresAt: int): bool =
  r.phase == Quoting and rs.vendors.contains(provider) and
  fareCents > 0 and fareMaxCents >= fareCents and pickupEtaMin >= 0 and quoteRef != "" and expiresAt > rs.clock and
  (r.returnMode == NoReturn implies returnFareCents == 0) and
  (r.returnMode != NoReturn implies returnFareCents > 0)

pure def canQuoteRide(
  rs: Rides,
  id: str,
  provider: RideProvider,
  fareCents: int,
  fareMaxCents: int,
  returnFareCents: int,
  pickupEtaMin: int,
  quoteRef: str,
  expiresAt: int,
  by: RideActor
): bool =
  by == RideOrchestrator and
  rs.rides.some(r => r.id == id and quoteFits(r, rs, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt))

pure def quoteRide(
  rs: Rides,
  id: str,
  provider: RideProvider,
  fareCents: int,
  fareMaxCents: int,
  returnFareCents: int,
  pickupEtaMin: int,
  quoteRef: str,
  expiresAt: int,
  by: RideActor
): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and quoteFits(r, rs, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt))
        { ...r,
          phase: Quoted,
          quote: {
            provider: provider,
            fareCents: fareCents,
            fareMaxCents: fareMaxCents,
            returnFareCents: returnFareCents,
            pickupEtaMin: pickupEtaMin,
            quoteRef: quoteRef,
            expiresAt: expiresAt
          },
          coSignNeeded: needsCoSign(rs, r, fareMaxCents, returnFareCents),
          caregiverDeclined: false }
      else r) }

pure def isBookedPhase(p: RidePhase): bool =
  p == Requested or p == DriverAssigned or p == CarHere or p == OnTrip or p == Arrived

pure def quoteShown(q: RideQuote, returnMode: ReturnMode): bool =
  q.quoteRef != "" and q.fareCents > 0 and q.fareMaxCents >= q.fareCents and
  (returnMode == NoReturn implies q.returnFareCents == 0) and
  (returnMode != NoReturn implies q.returnFareCents > 0)

pure def fareWasShown(r: Ride): bool =
  ((r.phase != Quoting and not(r.phase == Cancelled and r.quote.quoteRef == "")) implies quoteShown(r.quote, r.returnMode)) and
  (r.phase == Quoting implies r.quote.quoteRef == "")

pure def alwaysRequestedFareWasShown(rs: Rides): bool =
  rs.rides.every(r => fareWasShown(r))
```

### Only the person's own tap, or a caregiver's in the Companion, books a ride, and the ride home with it

`bookRide` is the tap on Book ride. It needs a quoted ride whose quote has not expired and still fits its appointment. Grace and the ride service can never book it. A booking the ride service has not answered yet may be sent again only on such a tap, and only once the service says it never received it; the tablet then says that no car is booked and shows Book ride again. When the caregiver's OK is needed, the person's tap ("Ask Susan to OK it") asks her instead, and the caregiver's own tap on Approve books it, because the person already chose. A ride home at a set time is booked with the ride service by the same tap, as its own ride picked up at that time from the appointment, at the fare home that was shown; a ride home "When I call for it" is agreed to by that tap and booked later. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's ride orchestrator could dispatch a ride at or under the fare limit with no tap at all. Changed by the plan of 2026-12-03 (RI-2): before it, Grace sent the ride home at a set time herself when that time came, at the old price.

```quint
pure def bookableNow(r: Ride, clock: int): bool =
  (r.phase == Quoted or r.phase == AwaitingCoSign) and clock < r.quote.expiresAt and not(r.noLongerFits)

pure def canAskCaregiverToBook(rs: Rides, id: str, by: RideActor): bool =
  by == SeniorOwner and rs.rides.some(r => r.id == id and r.phase == Quoted and r.coSignNeeded and bookableNow(r, rs.clock))

pure def askCaregiverToBook(rs: Rides, id: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and r.phase == Quoted and r.coSignNeeded and bookableNow(r, rs.clock))
        { ...r, phase: AwaitingCoSign, caregiverDeclined: false }
      else r) }

pure def canDeclineRide(rs: Rides, id: str, by: RideActor): bool =
  isRideCaregiver(by) and rs.rides.some(r => r.id == id and r.phase == AwaitingCoSign)

pure def declineRide(rs: Rides, id: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and r.phase == AwaitingCoSign) { ...r, phase: Quoted, caregiverDeclined: true } else r) }

pure def tapMayBook(r: Ride, clock: int, by: RideActor): bool =
  bookableNow(r, clock) and isRideTapper(by) and (r.coSignNeeded implies isRideCaregiver(by))

pure def homeLegNeeded(r: Ride): bool =
  r.leg == Outbound and r.returnMode == ReturnAt and r.rideHomeId == ""

pure def homeIdFits(rs: Rides, r: Ride, homeId: str): bool =
  if (homeLegNeeded(r)) homeId != "" and homeId != r.id and not(hasRide(rs, homeId)) else homeId == ""

pure def bookingFits(rs: Rides, r: Ride, id: str, homeId: str, by: RideActor): bool =
  id != "" and r.id == id and tapMayBook(r, rs.clock, by) and homeIdFits(rs, r, homeId)

pure def scheduledHomeFor(r: Ride, homeId: str, tap: Tapper): Ride =
  { ...r,
    id: homeId,
    leg: RideHome,
    returnOf: r.id,
    pickup: r.destination,
    destination: r.pickup,
    whenMode: PickupAt,
    whenMin: r.returnAtMin,
    pickupMin: r.returnAtMin,
    returnMode: NoReturn,
    returnAtMin: 0,
    phase: Requested,
    quote: { ...r.quote, fareCents: r.quote.returnFareCents, fareMaxCents: r.quote.returnFareCents, returnFareCents: 0 },
    driver: noDriver,
    liveEtaMin: 0,
    preparedByGrace: false,
    caregiverDeclined: false,
    requestedBy: tap,
    returnAuthorizedBy: NoTap,
    cancelledBy: NoTap,
    vendorRef: "",
    noCarCause: NotMissed,
    noLongerFits: false,
    rideHomeId: "",
    attempts: 1,
    endedAt: 0,
    cancelFeeCents: 0 }

pure def canBookRide(rs: Rides, id: str, homeId: str, by: RideActor): bool =
  rs.rides.some(r => bookingFits(rs, r, id, homeId, by))

pure def bookRide(rs: Rides, id: str, homeId: str, by: RideActor): Rides = {
  val homes = rs.rides.select(r => bookingFits(rs, r, id, homeId, by) and homeLegNeeded(r)).listMap(r => scheduledHomeFor(r, homeId, tapOf(by)))
  { ...rs,
    rides: rs.rides.listMap(r =>
      if (bookingFits(rs, r, id, homeId, by))
        { ...r,
          phase: Requested,
          requestedBy: tapOf(by),
          returnAuthorizedBy: if (r.returnMode == NoReturn) NoTap else tapOf(by),
          rideHomeId: if (homeLegNeeded(r)) homeId else r.rideHomeId,
          caregiverDeclined: false,
          attempts: r.attempts + 1 }
      else r).concat(homes) }
}

pure def onlyATapBooked(r: Ride): bool =
  (isBookedPhase(r.phase) or r.phase == NoCarCame) implies r.requestedBy != NoTap

pure def coSignedWhenNeeded(r: Ride): bool =
  ((isBookedPhase(r.phase) or r.phase == NoCarCame) and r.coSignNeeded) implies r.requestedBy == CaregiverInCompanion

pure def returnAgreedByTheSameTap(r: Ride): bool =
  (r.returnAuthorizedBy != NoTap implies r.returnMode != NoReturn and r.returnAuthorizedBy == r.requestedBy) and
  ((r.returnMode != NoReturn and (isBookedPhase(r.phase) or r.phase == NoCarCame)) implies r.returnAuthorizedBy != NoTap)

pure def alwaysOnlyATapBooksARide(rs: Rides): bool =
  rs.rides.every(r => onlyATapBooked(r) and coSignedWhenNeeded(r) and returnAgreedByTheSameTap(r) and r.attempts >= 0 and
    ((isBookedPhase(r.phase) or r.phase == NoCarCame) implies r.attempts > 0))
```

### A ride is cancelled only by a person's tap, never automatically, and cancelling the ride there cancels the ride home

The person or a caregiver can cancel a ride that has not picked her up yet, and a ride whose car never came; cancelling the ride there also cancels its ride home if that has not picked her up. The ride home is cancelled with the ride service first, and each of the two reads cancelled as soon as the service confirms it, so when only one can be cancelled the next tap finishes the other. Nothing else cancels a ride: a moved appointment or an expired quote waits for a decision, because cancelling can cost a fee. The fee is shown ("Cancel ride? Uber may charge $5.") only when the ride service reports one.

```quint
pure def isCancellable(p: RidePhase): bool =
  p == Quoting or p == Quoted or p == AwaitingCoSign or p == Requested or
  p == DriverAssigned or p == CarHere or p == NoCarCame

pure def canCancelRide(rs: Rides, id: str, by: RideActor): bool =
  isRideTapper(by) and rs.rides.some(r => r.id == id and isCancellable(r.phase))

pure def cancelRide(rs: Rides, id: str, by: RideActor): Rides = {
  val going = rs.rides.some(r => r.id == id and isCancellable(r.phase))
  { ...rs, rides: rs.rides.listMap(r =>
      if (going and (r.id == id or (r.leg == RideHome and r.returnOf == id)) and isCancellable(r.phase))
        { ...r, phase: Cancelled, cancelledBy: tapOf(by), liveEtaMin: 0 }
      else r) }
}

pure def canReportCancelFee(rs: Rides, id: str, feeCents: int, by: RideActor): bool =
  by == DriverWebhook and feeCents >= 0 and rs.rides.some(r => r.id == id and r.vendorRef != "" and isCancellable(r.phase))

pure def reportCancelFee(rs: Rides, id: str, feeCents: int, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and r.vendorRef != "" and isCancellable(r.phase)) { ...r, cancelFeeCents: feeCents } else r) }

pure def alwaysCancelledOnlyByATap(rs: Rides): bool =
  rs.rides.every(r => (r.phase == Cancelled implies r.cancelledBy != NoTap) and r.cancelFeeCents >= 0)
```

## Story: Susan approves a ride

> As Susan, when Margaret asks for a ride over the limit, I want to see the same ride she saw and book it with my own tap on Approve, or say not now so that she is told.

### A caregiver's Not now returns the ride to her with that shown

Not now on a ride waiting for the caregiver returns it to quoted with the decline recorded, so the tablet can say "Susan said not now"; nothing is booked. Asking again clears it. (The caregiver's own tap that books the ride is `bookRide`, above.)

```quint
pure def declinedOnlyWhileQuoted(r: Ride): bool =
  r.caregiverDeclined implies (r.phase == Quoted or r.phase == Cancelled)

pure def alwaysDeclineLeavesTheRideUnbooked(rs: Rides): bool =
  rs.rides.every(r => declinedOnlyWhileQuoted(r))
```

## Story: Ride day

> As Margaret, on the day of my ride I want to see who is coming, in what car and how soon, and be told when the car is at the door, and I want none of that said before the ride service says it.

### The ride service's reports alone move a booked ride through booking, the car coming, the car here, the trip and the arrival

After the person's tap the ride shows "Booking your ride…" until the ride service accepts the request with its own reference, or refuses it ("Ride not booked"). Then only its reports move the ride: a driver assigned (with first name, car and plate), the car at the door, picked up, dropped off, or no car (no driver found, or the driver cancelled). A report that the trip is finished is the arrival, also when an earlier report, such as the pickup, never came. Grace never infers any of these from a time or an estimate. The time a ride got there, or found no car, is kept so the card can show it for that day only.

```quint
pure def vendorNextPhase(p: RidePhase, vendorEvent: VendorRideEvent): RidePhase =
  match vendorEvent {
    | CarArrived => if (p == DriverAssigned) CarHere else p
    | PickedUp => if (p == DriverAssigned or p == CarHere) OnTrip else p
    | DroppedOff => if (p == Requested or p == DriverAssigned or p == CarHere or p == OnTrip) Arrived else p
    | NoDriverFound => if (p == Requested or p == DriverAssigned or p == CarHere) NoCarCame else p
    | DriverCancelled => if (p == Requested or p == DriverAssigned or p == CarHere) NoCarCame else p
    | RequestRefused => if (p == Requested) NoCarCame else p
  }

pure def noCarCauseOf(vendorEvent: VendorRideEvent, before: NoCarCause): NoCarCause =
  match vendorEvent {
    | NoDriverFound => NoDriverAvailable
    | DriverCancelled => DriverWithdrew
    | RequestRefused => ServiceRefused
    | CarArrived => before
    | PickedUp => before
    | DroppedOff => before
  }

pure def canAcceptRequest(rs: Rides, id: str, vendorRef: str, by: RideActor): bool =
  by == DriverWebhook and vendorRef != "" and
  rs.rides.some(r => r.id == id and r.phase == Requested and r.vendorRef == "")

pure def acceptRequest(rs: Rides, id: str, vendorRef: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and r.phase == Requested and r.vendorRef == "") { ...r, vendorRef: vendorRef } else r) }

pure def driverFits(r: Ride, firstName: str, plate: str): bool =
  (r.phase == Requested or r.phase == DriverAssigned) and r.vendorRef != "" and firstName != "" and plate != ""

pure def canAssignDriver(rs: Rides, id: str, firstName: str, carModel: str, plate: str, etaMin: int, by: RideActor): bool =
  by == DriverWebhook and etaMin >= 0 and rs.rides.some(r => r.id == id and driverFits(r, firstName, plate))

pure def assignDriver(rs: Rides, id: str, firstName: str, carModel: str, plate: str, etaMin: int, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and driverFits(r, firstName, plate))
        { ...r, phase: DriverAssigned, driver: { firstName: firstName, carModel: carModel, plate: plate }, liveEtaMin: etaMin }
      else r) }

pure def eventFits(r: Ride, vendorEvent: VendorRideEvent): bool =
  vendorNextPhase(r.phase, vendorEvent) != r.phase and
  (if (vendorEvent == RequestRefused) r.vendorRef == ""
   else (vendorEvent == NoDriverFound or vendorEvent == DriverCancelled or r.vendorRef != ""))

pure def canReportRideEvent(rs: Rides, id: str, vendorEvent: VendorRideEvent, by: RideActor): bool =
  by == DriverWebhook and rs.rides.some(r => r.id == id and eventFits(r, vendorEvent))

pure def reportRideEvent(rs: Rides, id: str, vendorEvent: VendorRideEvent, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and eventFits(r, vendorEvent))
        { ...r,
          phase: vendorNextPhase(r.phase, vendorEvent),
          liveEtaMin: if (vendorEvent == CarArrived or vendorEvent == PickedUp) r.liveEtaMin else 0,
          noCarCause: noCarCauseOf(vendorEvent, r.noCarCause),
          endedAt: if (vendorEvent == CarArrived or vendorEvent == PickedUp) r.endedAt else rs.clock }
      else r) }

pure def isVendorPhase(p: RidePhase): bool =
  p == DriverAssigned or p == CarHere or p == OnTrip or p == Arrived or p == NoCarCame

pure def liveRideIsKnown(r: Ride): bool =
  ((r.phase == DriverAssigned or r.phase == CarHere or r.phase == OnTrip or r.phase == Arrived) implies r.vendorRef != "") and
  ((r.phase == DriverAssigned or r.phase == CarHere or r.phase == OnTrip) implies r.driver.firstName != "" and r.driver.plate != "") and
  r.liveEtaMin >= 0 and r.endedAt >= 0

pure def alwaysLiveRideCameFromTheService(rs: Rides): bool =
  rs.rides.every(r => liveRideIsKnown(r))

pure def stepLivePhasesOnlyFromTheService(before: Rides, via: str, after: Rides): bool =
  via == "assignDriver" or via == "reportRideEvent" or
  after.rides.every(a => not(isVendorPhase(a.phase)) or before.rides.some(b => b.id == a.id and b.phase == a.phase))
```

### The tablet follows the household's record of her rides, and never takes back a request still waiting for its answer

The tablet looks at the household's record again and again and shows what it says. It keeps three things until the record catches up: a ride that was asked for and not yet answered, so it cannot be booked twice; a car she has said she is coming out to; and the flag on a ride whose appointment moved, until the ride has a new time. Rides are matched by their ids, which no two rides share.

```quint
pure def awaitsAnswer(r: Ride): bool = r.phase == Requested and r.vendorRef == ""

pure def answeredIn(row: Ride): bool = row.vendorRef != "" or row.phase == Cancelled or row.phase == NoCarCame

pure def rideAfterLook(mine: Ride, row: Ride): Ride =
  if (awaitsAnswer(mine) and not(answeredIn(row))) mine
  else { ...row,
    phase: if (mine.phase == OnTrip and row.phase == CarHere) OnTrip else row.phase,
    noLongerFits: row.noLongerFits or (mine.noLongerFits and mine.whenMin == row.whenMin and mine.calendarRef == row.calendarRef) }

pure def ridesAfterLook(mine: Rides, record: Rides): List[Ride] =
  record.rides.listMap(row =>
      mine.rides.foldl(row, (shown, r) => if (r.id == row.id) rideAfterLook(r, row) else shown))
    .concat(mine.rides.select(r => awaitsAnswer(r) and not(hasRide(record, r.id))))

pure def lawALookAtTheSameRecordChangesNothing(rs: Rides): bool =
  rs.rides.every(r => rs.rides.every(o => o.id == r.id implies o == r)) implies
  ridesAfterLook(rs, rs).listMap(r => r.phase) == rs.rides.listMap(r => r.phase)

pure def lawAnUnansweredRequestIsNeverTakenBack(rs: Rides): bool =
  ridesAfterLook(rs, { ...rs, rides: List() }).listMap(r => r.id) == rs.rides.select(r => awaitsAnswer(r)).listMap(r => r.id) and
  rs.rides.every(r => awaitsAnswer(r) implies awaitsAnswer(rideAfterLook(r, { ...r, phase: Quoted })))
```

## Story: The ride home

> As Margaret, after my appointment I want to get home at the time I chose when I booked, or, if I chose "When I call for it", when I text the ride service or Susan sends it from her phone, and never in a car I did not ask for. The tablet is at home, so nothing about my ride home waits on it.

### A ride home when she is ready is started by her text to the ride service, or gets a new price and a tap

For a ride home "When I call for it", once the ride there has arrived, the ride home is started at most once, as its own ride from the appointment back home. The ride service's report that she texted that she is ready books it at the fare home she was shown, on the tap that agreed to it. Otherwise the person's or a caregiver's tap starts it waiting for a new price, and it is booked like any ride, by a tap on Book ride or the caregiver's Approve. Grace never starts or books a ride home herself. Changed by the plan of 2026-12-03 (RI-2, RI-4): before it, Grace requested a ride home at a set time when it came due, and a tap requested a ride home at once at the old price.

```quint
pure def homeIsDue(r: Ride, by: RideActor): bool =
  r.leg == Outbound and r.phase == Arrived and r.rideHomeId == "" and r.returnMode == ReturnWhenReady and
  (isRideTapper(by) or by == DriverWebhook)

pure def whenReadyHomeFor(r: Ride, homeId: str, clock: int, by: RideActor): Ride = {
  val texted = by == DriverWebhook
  { ...r,
    id: homeId,
    leg: RideHome,
    returnOf: r.id,
    pickup: r.destination,
    destination: r.pickup,
    whenMode: Now,
    whenMin: clock,
    pickupMin: clock,
    returnMode: NoReturn,
    returnAtMin: 0,
    phase: if (texted) Requested else Quoting,
    quote: if (texted) { ...r.quote, fareCents: r.quote.returnFareCents, fareMaxCents: r.quote.returnFareCents, returnFareCents: 0 } else noQuote,
    driver: noDriver,
    liveEtaMin: 0,
    preparedByGrace: false,
    coSignNeeded: if (texted) r.coSignNeeded else false,
    caregiverDeclined: false,
    requestedBy: if (texted) r.returnAuthorizedBy else NoTap,
    returnAuthorizedBy: NoTap,
    cancelledBy: NoTap,
    vendorRef: "",
    noCarCause: NotMissed,
    noLongerFits: false,
    rideHomeId: "",
    attempts: if (texted) 1 else 0,
    endedAt: 0,
    cancelFeeCents: 0 }
}

pure def canTriggerReadyToGoHome(rs: Rides, id: str, homeId: str, by: RideActor): bool =
  id != "" and homeId != "" and not(hasRide(rs, homeId)) and rs.rides.some(r => r.id == id and homeIsDue(r, by))

pure def triggerReadyToGoHome(rs: Rides, id: str, homeId: str, by: RideActor): Rides = {
  val home = rs.rides.select(r => r.id == id and homeIsDue(r, by)).listMap(r => whenReadyHomeFor(r, homeId, rs.clock, by))
  { ...rs,
    rides: rs.rides.listMap(r => if (r.id == id and homeIsDue(r, by)) { ...r, rideHomeId: homeId } else r).concat(home) }
}

pure def homeLegIsLinked(r: Ride): bool =
  (r.leg == RideHome implies r.returnOf != "" and r.returnMode == NoReturn and r.rideHomeId == "" and not(r.preparedByGrace)) and
  (r.leg == Outbound implies r.returnOf == "") and
  (r.rideHomeId != "" implies r.leg == Outbound and r.returnMode != NoReturn and r.attempts > 0)

pure def alwaysRideHomeFollowsTheArrival(rs: Rides): bool =
  rs.rides.every(r => homeLegIsLinked(r))
```

## Story: No car came

> As Margaret, when the ride service cannot take my ride, no car comes or the driver cancels, I want to be told plainly, see a new price ("Get another car · $26"), and decide myself whether to try again.

### After no car came Grace may fetch a new price, and trying again is a new tap

When the ride service refuses the request, reports no driver or reports that the driver cancelled, the ride shows "Ride not booked" or "No car came", with the cause kept. Grace may re-quote it, from the same service or the second one, which clears the old booking and leaves it waiting for a price; it is booked again only by a new tap. Grace also re-quotes a quote that expired or a ride that no longer fits its appointment, with the new time. Changed by DEC 21: before it, failover moved a stalled ride straight to the next provider and dispatched it.

```quint
pure def mayRequote(r: Ride, clock: int): bool =
  r.phase == NoCarCame or
  ((r.phase == Quoted or r.phase == AwaitingCoSign) and (clock >= r.quote.expiresAt or r.noLongerFits))

pure def requoteFits(r: Ride, whenMin: int, clock: int): bool =
  mayRequote(r, clock) and
  pickupFor(r.whenMode, whenMin, r.travelMin, r.checkInLeadMin, r.boardingBufferMin, clock) >= clock and
  (r.returnMode == ReturnAt implies r.returnAtMin > pickupFor(r.whenMode, whenMin, r.travelMin, r.checkInLeadMin, r.boardingBufferMin, clock) + r.travelMin)

pure def canRequoteRide(rs: Rides, id: str, whenMin: int, by: RideActor): bool =
  by == RideOrchestrator and rs.rides.some(r => r.id == id and requoteFits(r, whenMin, rs.clock))

pure def requoteRide(rs: Rides, id: str, whenMin: int, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and requoteFits(r, whenMin, rs.clock))
        { ...r,
          phase: Quoting,
          whenMin: whenMin,
          pickupMin: pickupFor(r.whenMode, whenMin, r.travelMin, r.checkInLeadMin, r.boardingBufferMin, rs.clock),
          quote: noQuote,
          driver: noDriver,
          liveEtaMin: 0,
          coSignNeeded: false,
          caregiverDeclined: false,
          requestedBy: NoTap,
          returnAuthorizedBy: NoTap,
          vendorRef: "",
          noCarCause: NotMissed,
          noLongerFits: false,
          endedAt: 0,
          cancelFeeCents: 0 }
      else r) }

pure def canAdvanceRideClock(rs: Rides, minutes: int, by: RideActor): bool =
  by == RideOrchestrator and minutes > 0

pure def advanceRideClock(rs: Rides, minutes: int, by: RideActor): Rides =
  { ...rs, clock: rs.clock + minutes }

pure def noCarIsNeverSuccess(r: Ride): bool =
  (r.phase == NoCarCame implies r.noCarCause != NotMissed) and
  (r.noCarCause != NotMissed implies (r.phase == NoCarCame or r.phase == Cancelled))

pure def alwaysNoCarCameIsShownAsIs(rs: Rides): bool =
  rs.rides.every(r => noCarIsNeverSuccess(r))
```

## Story: The appointment moved

> As Margaret, when my appointment moves or is cancelled, I want Grace to tell me my ride no longer fits and let me change the time or cancel it, without changing anything on her own.

### A moved appointment flags its rides and changes nothing else

When the linked calendar appointment moves or is deleted, Grace flags each of its rides that has not picked the person up yet, the ride home included, as no longer fitting. The ride keeps its phase: a booked ride stays booked until a person cancels it, and a quoted one cannot be booked until Grace re-quotes it with the new time.

```quint
pure def mayNoLongerFit(r: Ride, calendarRef: str): bool =
  r.calendarRef == calendarRef and
  (r.phase == Quoting or r.phase == Quoted or r.phase == AwaitingCoSign or r.phase == Requested or r.phase == DriverAssigned)

pure def canMarkNoLongerFits(rs: Rides, calendarRef: str, by: RideActor): bool =
  by == RideOrchestrator and calendarRef != "" and rs.rides.some(r => mayNoLongerFit(r, calendarRef) and not(r.noLongerFits))

pure def markNoLongerFits(rs: Rides, calendarRef: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r => if (mayNoLongerFit(r, calendarRef)) { ...r, noLongerFits: true } else r) }

pure def flagOnlyOnALinkedRide(r: Ride): bool =
  r.noLongerFits implies r.calendarRef != ""

pure def alwaysOnlyLinkedRidesStopFitting(rs: Rides): bool =
  rs.rides.every(r => flagOnlyOnALinkedRide(r))
```

## Story: See my ride on Home and on my calendar

> As Margaret, I want the Rides card on Home to show the one ride that matters now, in plain words, never a ride from another day, and each appointment to show the ride booked for it.

### The Home card shows the most urgent ride under way, or one that ended today

The card shows, most urgent first, and never a booked line before the ride service accepted: "Your car is here", "No car came", "Ride not booked", a ride that no longer fits, "Waiting for Susan", "Susan said not now", "On the way · there 9:52 am", "Car in 6 min", "Booking your ride…", a booked ride ("Friday 9:20 am · Dr. Patel"), "Got there 9:48 am", and an offer whose pickup has not passed ("Ride to Dr. Patel? Friday 9:20 am"). "Got there", "No car came" and "Ride not booked" show only on the day they happened. With nothing to show it says "No rides booked" with "Ask Grace for a ride.", and before set-up "Not set up" with "Susan can set this up from her phone." An appointment's ride is the latest of its rides there that is not cancelled.

```quint
type RideGlanceKind =
  GlanceNotSetUp | GlanceIdle | GlanceOffer | GlanceArrived | GlanceBooked | GlanceBooking | GlanceCarComing
  | GlanceOnTheWay | GlanceCaregiverSaidNo | GlanceWaitingForCaregiver | GlanceDoesNotFit | GlanceNotBooked | GlanceNoCar | GlanceCarHere
type RideGlance = { kind: RideGlanceKind, rideId: str, minutes: int, rank: int }

pure val idleGlance: RideGlance = { kind: GlanceIdle, rideId: "", minutes: 0, rank: 0 }

pure def sameDay(a: int, b: int): bool = a / 1440 == b / 1440

pure def isUnderWay(p: RidePhase): bool =
  isOfferPhase(p) or p == Requested or p == DriverAssigned or p == CarHere or p == OnTrip

pure def glanceOf(r: Ride, clock: int): RideGlance =
  if (r.phase == CarHere) { kind: GlanceCarHere, rideId: r.id, minutes: 0, rank: 13 }
  else if (r.phase == NoCarCame and sameDay(r.endedAt, clock) and r.noCarCause != ServiceRefused) { kind: GlanceNoCar, rideId: r.id, minutes: 0, rank: 12 }
  else if (r.phase == NoCarCame and sameDay(r.endedAt, clock)) { kind: GlanceNotBooked, rideId: r.id, minutes: 0, rank: 11 }
  else if (r.noLongerFits and isUnderWay(r.phase)) { kind: GlanceDoesNotFit, rideId: r.id, minutes: r.pickupMin, rank: 10 }
  else if (r.phase == AwaitingCoSign) { kind: GlanceWaitingForCaregiver, rideId: r.id, minutes: r.pickupMin, rank: 9 }
  else if (r.phase == Quoted and r.caregiverDeclined) { kind: GlanceCaregiverSaidNo, rideId: r.id, minutes: 0, rank: 8 }
  else if (r.phase == OnTrip) { kind: GlanceOnTheWay, rideId: r.id, minutes: r.liveEtaMin, rank: 7 }
  else if (r.phase == DriverAssigned) { kind: GlanceCarComing, rideId: r.id, minutes: r.liveEtaMin, rank: 6 }
  else if (r.phase == Requested and r.vendorRef == "") { kind: GlanceBooking, rideId: r.id, minutes: r.pickupMin, rank: 5 }
  else if (r.phase == Requested) { kind: GlanceBooked, rideId: r.id, minutes: r.pickupMin, rank: 4 }
  else if (r.phase == Arrived and sameDay(r.endedAt, clock)) { kind: GlanceArrived, rideId: r.id, minutes: r.endedAt, rank: 3 }
  else if ((r.phase == Quoted or r.phase == Quoting) and r.pickupMin >= clock) { kind: GlanceOffer, rideId: r.id, minutes: r.pickupMin, rank: 2 }
  else idleGlance

pure def rideGlance(rs: Rides): RideGlance =
  if (not(ridesSetUp(rs))) { kind: GlanceNotSetUp, rideId: "", minutes: 0, rank: 0 }
  else rs.rides.foldl(idleGlance, (best, r) =>
    if (glanceOf(r, rs.clock).rank > best.rank) glanceOf(r, rs.clock) else best)

pure def rideForEvent(rs: Rides, calendarRef: str): str =
  rs.rides.foldl("", (found, r) =>
    if (calendarRef != "" and r.calendarRef == calendarRef and r.leg == Outbound and r.phase != Cancelled) r.id else found)

pure def cardLineIsCurrent(r: Ride, clock: int): bool =
  (glanceOf(r, clock).rank > 0 implies (isUnderWay(r.phase) or sameDay(r.endedAt, clock))) and
  (glanceOf(r, clock).kind == GlanceBooked implies r.vendorRef != "")

pure def alwaysCardShowsOnlyARideUnderWayOrToday(rs: Rides): bool =
  rs.rides.every(r => cardLineIsCurrent(r, rs.clock))

pure def sometimesHomeShowsTheCarAtTheDoor(rs: Rides): bool =
  rideGlance(rs).kind == GlanceCarHere

pure def sometimesHomeShowsBookingBeforeTheServiceAccepts(rs: Rides): bool =
  rideGlance(rs).kind == GlanceBooking
```

## Rides people book, approve, ride home in, retry and cancel are all reachable

### Each kind of ride is reachable

```quint
pure val idValues = Set("ride-1", "ride-2")
pure val homeIdValues = Set("", "ride-1-home")
pure val destinationValues = Set("Dr. Patel")
pure val calendarRefValues = Set("", "evt-patel")
pure val whenMinValues = Set(600, 660)
pure val travelMinValues = Set(20)
pure val returnAtMinValues = Set(720)
pure val driverNoteValues = Set("Side door, walker")
pure val medicalNoteValues = Set("Cardiology follow-up")
pure val fareCapCentsValues = Set(5000)
pure val fareCentsValues = Set(2400, 6200)
pure val fareMaxCentsValues = Set(2600, 6800)
pure val returnFareCentsValues = Set(0, 1200)
pure val pickupEtaMinValues = Set(6)
pure val quoteRefValues = Set("uh-est-1")
pure val expiresAtValues = Set(900)
pure val vendorRefValues = Set("uh-trip-9")
pure val firstNameValues = Set("Maria")
pure val carModelValues = Set("Silver Camry")
pure val plateValues = Set("7KLM204")
pure val etaMinValues = Set(6)
pure val feeCentsValues = Set(500)
pure val minutesValues = Set(30, 700, 1440)

pure def sometimesPersonBookedRideArrives(rs: Rides): bool =
  rs.rides.some(r => r.phase == Arrived and r.requestedBy == PersonOnTablet and r.preparedByGrace)

pure def sometimesCoSignedRideArrives(rs: Rides): bool =
  rs.rides.some(r => r.phase == Arrived and r.coSignNeeded and r.requestedBy == CaregiverInCompanion)

pure def sometimesRideHomeBookedAtTheSameTap(rs: Rides): bool =
  rs.rides.some(r => r.leg == RideHome and r.phase == Requested and r.whenMode == PickupAt and r.requestedBy == PersonOnTablet)

pure def sometimesRideHomeStartedByHerText(rs: Rides): bool =
  rs.rides.some(r => r.leg == RideHome and r.phase == Requested and r.whenMode == Now)

pure def sometimesRideHomeWaitsForANewPrice(rs: Rides): bool =
  rs.rides.some(r => r.leg == RideHome and r.phase == Quoting)

pure def sometimesNoCarRetriedWithANewTap(rs: Rides): bool =
  rs.rides.some(r => r.attempts > 1 and r.phase == Requested)

pure def sometimesServiceRefusedTheRide(rs: Rides): bool =
  rideGlance(rs).kind == GlanceNotBooked

pure def sometimesCaregiverDeclined(rs: Rides): bool =
  rs.rides.some(r => r.caregiverDeclined)

pure def sometimesRideNoLongerFits(rs: Rides): bool =
  rs.rides.some(r => r.noLongerFits and r.phase == Requested)

pure def sometimesRideAndRideHomeCancelledByTap(rs: Rides): bool =
  rs.rides.some(r => r.phase == Cancelled and r.cancelledBy == PersonOnTablet and r.leg == RideHome)

pure def sometimesArrivalLeftTheCardNextDay(rs: Rides): bool =
  rs.rides.some(r => r.phase == Arrived) and rideGlance(rs).kind == GlanceIdle

pure val eval_witness_sometimesPersonBookedRideArrives = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, MobilePhone, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", CarArrived, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook)
)

pure val eval_witness_sometimesHomeShowsTheCarAtTheDoor = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnAt, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "ride-1-home", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", CarArrived, DriverWebhook)
)

pure val eval_witness_sometimesHomeShowsBookingBeforeTheServiceAccepts = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner)
)

pure val eval_witness_sometimesCoSignedRideArrives = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, MobilePhone, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 6200, 6800, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("askCaregiverToBook", "ride-1", SeniorOwner),
  ("bookRide", "ride-1", "", PrimaryCaregiver),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook)
)

pure val eval_witness_sometimesRideHomeBookedAtTheSameTap = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnAt, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "ride-1-home", SeniorOwner)
)

pure val eval_witness_sometimesRideHomeStartedByHerText = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, MobilePhone, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook),
  ("triggerReadyToGoHome", "ride-1", "ride-1-home", DriverWebhook)
)

pure val eval_witness_sometimesRideHomeWaitsForANewPrice = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, MobilePhone, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook),
  ("triggerReadyToGoHome", "ride-1", "ride-1-home", PrimaryCaregiver)
)

pure val eval_witness_sometimesNoCarRetriedWithANewTap = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("setUpRideVendor", LyftConcierge, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("reportRideEvent", "ride-1", NoDriverFound, DriverWebhook),
  ("requoteRide", "ride-1", 600, RideOrchestrator),
  ("quoteRide", "ride-1", LyftConcierge, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner)
)

pure val eval_witness_sometimesServiceRefusedTheRide = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("reportRideEvent", "ride-1", RequestRefused, DriverWebhook)
)

pure val eval_witness_sometimesCaregiverDeclined = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnAt, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 6200, 6800, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("askCaregiverToBook", "ride-1", SeniorOwner),
  ("declineRide", "ride-1", PrimaryCaregiver)
)

pure val eval_witness_sometimesRideNoLongerFits = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnAt, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "ride-1-home", SeniorOwner),
  ("markNoLongerFits", "evt-patel", RideOrchestrator)
)

pure val eval_witness_sometimesRideAndRideHomeCancelledByTap = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnAt, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "ride-1-home", SeniorOwner),
  ("cancelRide", "ride-1", SeniorOwner)
)

pure val eval_witness_sometimesArrivalLeftTheCardNextDay = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook),
  ("advanceRideClock", 1440, RideOrchestrator)
)

pure val eval_witness_canRequoteRide = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("reportRideEvent", "ride-1", DriverCancelled, DriverWebhook),
  ("requoteRide", "ride-1", 600, RideOrchestrator)
)

pure val eval_witness_canReportCancelFee = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("configureRides", 5000, false, Standard, Landline, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("bookRide", "ride-1", "", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("reportCancelFee", "ride-1", 500, DriverWebhook)
)
```
