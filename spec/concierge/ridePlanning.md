# Rides: Grace sets a ride up, the person's own tap books it

Rides work like a very simple car service for an older adult. She picks where to go (an appointment, a saved place or somewhere else), now or later, sees the times and the fare, and books the ride with one tap of her own. Grace may find the place, work out when to leave, fetch the fare from the ride service and point at the button, but she never books, retries or cancels a ride herself. A caregiver can book or co-sign a ride from the Companion with her own tap. Every ride goes to a ride service that has signed a HIPAA business associate agreement (Uber Health or Lyft Concierge), the driver sees only a pickup note, and what the ride is for stays private. Live progress (a driver on the way, the car at the door, the trip, the arrival, no car coming) comes only from the ride service's own reports, so Grace never claims a car is coming or has arrived before the service says so. A ride linked to a calendar appointment shows on that appointment, and the Home card shows the one ride that matters most right now.

Times are minutes on one clock. Money is in cents. The list of rides holds every ride the household has set up, each keyed by its id.

## Story: A caregiver sets up rides

> As a caregiver, I want to connect the ride service, set the fare limit and say how my mother gets in a car, so that she never has to configure anything and Grace never pretends rides work before they do.

### Rides say they are not set up until a caregiver connects a ride service

Until a caregiver connects Uber Health or Lyft Concierge, no ride can be set up, and the Home card says "Not set up". Only a caregiver sets the fare limit, whether she approves every ride and the person's mobility.

```quint
type SecretMedicalNote = str
type RideActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | RideOrchestrator | DriverWebhook
type RideTap = NoTap | PersonTap | CaregiverTap
type Mobility = Standard | WheelchairAccessible | DoorThroughDoor
type RideProvider = UberHealth | LyftConcierge
type TripPurpose = MedicalAppointment | Errand
type WhenMode = Now | PickupAt | ArriveBy
type ReturnMode = NoReturn | ReturnAt | ReturnWhenReady
type Leg = Outbound | RideHome
type RidePhase = Quoting | Quoted | AwaitingCoSign | Requested | DriverAssigned | CarHere | OnTrip | Arrived | Cancelled | NoCarCame
type VendorRideEvent = CarArrived | PickedUp | DroppedOff | NoDriverFound | DriverCancelled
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
  requestedBy: RideTap,
  returnAuthorizedBy: RideTap,
  cancelledBy: RideTap,
  vendorRef: str,
  driverCancelled: bool,
  noLongerFits: bool,
  rideHomeId: str,
  attempts: int,
  driverNote: str,
  privateMedicalNote: SecretMedicalNote
}
type Rides = {
  rides: List[Ride],
  vendors: Set[RideProvider],
  fareCapCents: int,
  coSignAll: bool,
  mobility: Mobility,
  clock: int
}

pure val initial: Rides = {
  rides: List(),
  vendors: Set(),
  fareCapCents: 5000,
  coSignAll: false,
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

pure def tapOf(by: RideActor): RideTap =
  if (by == SeniorOwner) PersonTap else if (isRideCaregiver(by)) CaregiverTap else NoTap

pure def ridesSetUp(rs: Rides): bool = rs.vendors.size() > 0

pure def canSetUpRideVendor(rs: Rides, provider: RideProvider, by: RideActor): bool =
  isRideCaregiver(by) and not(rs.vendors.contains(provider))

pure def setUpRideVendor(rs: Rides, provider: RideProvider, by: RideActor): Rides =
  { ...rs, vendors: rs.vendors.union(Set(provider)) }

pure def canConfigureRides(rs: Rides, fareCapCents: int, coSignAll: bool, mobility: Mobility, by: RideActor): bool =
  isRideCaregiver(by) and fareCapCents >= 0

pure def configureRides(rs: Rides, fareCapCents: int, coSignAll: bool, mobility: Mobility, by: RideActor): Rides =
  { ...rs, fareCapCents: fareCapCents, coSignAll: coSignAll, mobility: mobility }

pure def alwaysNoRideBeforeSetUp(rs: Rides): bool =
  (not(ridesSetUp(rs)) implies rs.rides.length() == 0) and rs.fareCapCents >= 0 and rs.clock >= 0
```

## Story: Book a ride

> As an older adult, I want to pick where I am going and when, see the pickup time, the arrival time and about what it costs, and book the ride with one tap of my own. When Grace sets a ride up for me from my calendar, I still decide.

### Grace and the household may set a ride up, which leaves it waiting for the ride service's price

Grace, the person or a caregiver can set up a ride to a named place: now, picked up at a time, or there by a time. For an appointment Grace works out the pickup from the arrival time, the travel time, a check-in lead and a boarding buffer for the person's mobility. A ride for a medical appointment always plans a way home. The driver sees only the pickup note; what the visit is for is kept private. A new ride needs an id no other ride has.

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
  (by == RideOrchestrator or isRideTapper(by)) and ridesSetUp(rs) and
  id != "" and not(hasRide(rs, id)) and destination != "" and travelMin > 0 and
  pickupMin >= rs.clock and
  (purpose == MedicalAppointment implies returnMode != NoReturn) and
  (returnMode == ReturnAt implies returnAtMin > pickupMin + travelMin)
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
    driverCancelled: false,
    noLongerFits: false,
    rideHomeId: "",
    attempts: 0,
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

### The fare shown is the ride service's own quote, and a co-sign is needed over the limit

Only a quote from a connected ride service moves a ride from getting a price to quoted, with a fare, a fare range, the fare home, minutes until pickup, the service's quote reference and when the quote expires. A ride needs a caregiver's co-sign when she approves every ride, or when the top of the fare range, with the fare home if the ride plans one, is over the fare limit.

```quint
pure def needsCoSign(rs: Rides, r: Ride, fareMaxCents: int, returnFareCents: int): bool =
  rs.coSignAll or fareMaxCents + (if (r.returnMode == NoReturn) 0 else returnFareCents) > rs.fareCapCents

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

pure def fareWasShown(r: Ride): bool =
  (r.phase != Quoting and not(r.phase == Cancelled and r.quote.quoteRef == "")) implies
    r.quote.quoteRef != "" and r.quote.fareCents > 0 and r.quote.fareMaxCents >= r.quote.fareCents

pure def alwaysRequestedFareWasShown(rs: Rides): bool =
  rs.rides.every(r => fareWasShown(r))
```

### Only the person's own tap, or a caregiver's in the Companion, books a ride

`dispatchOutbound` is the tap on Book ride. It needs a quoted ride whose quote has not expired and still fits its appointment. Grace and the ride service can never book it. When a co-sign is needed, the person's tap asks the caregiver instead, and only the caregiver's own tap books it. A ride home at a set time is booked by the same tap, which is recorded on the ride. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's ride orchestrator could dispatch a ride at or under the fare limit with no tap at all.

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

pure def canDispatchOutbound(rs: Rides, id: str, by: RideActor): bool =
  rs.rides.some(r => r.id == id and tapMayBook(r, rs.clock, by))

pure def dispatchOutbound(rs: Rides, id: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and tapMayBook(r, rs.clock, by))
        { ...r,
          phase: Requested,
          requestedBy: tapOf(by),
          returnAuthorizedBy: if (r.returnMode == ReturnAt) tapOf(by) else NoTap,
          caregiverDeclined: false,
          attempts: r.attempts + 1 }
      else r) }

pure def onlyATapBooked(r: Ride): bool =
  (isBookedPhase(r.phase) or r.phase == NoCarCame) implies r.requestedBy != NoTap

pure def coSignedWhenNeeded(r: Ride): bool =
  ((isBookedPhase(r.phase) or r.phase == NoCarCame) and r.coSignNeeded) implies r.requestedBy == CaregiverTap

pure def alwaysOnlyATapBooksARide(rs: Rides): bool =
  rs.rides.every(r => onlyATapBooked(r) and coSignedWhenNeeded(r) and r.attempts >= 0 and
    (r.returnAuthorizedBy != NoTap implies r.returnMode == ReturnAt and r.requestedBy != NoTap))
```

### A ride is cancelled only by a person's tap, never automatically

The person or a caregiver can cancel a ride that has not picked her up yet, and a ride whose car never came. Nothing else cancels a ride: a moved appointment or an expired quote waits for a decision, because cancelling can cost a fee.

```quint
pure def isCancellable(p: RidePhase): bool =
  p == Quoting or p == Quoted or p == AwaitingCoSign or p == Requested or
  p == DriverAssigned or p == CarHere or p == NoCarCame

pure def canCancelRide(rs: Rides, id: str, by: RideActor): bool =
  isRideTapper(by) and rs.rides.some(r => r.id == id and isCancellable(r.phase))

pure def cancelRide(rs: Rides, id: str, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and isCancellable(r.phase)) { ...r, phase: Cancelled, cancelledBy: tapOf(by), liveEtaMin: 0 } else r) }

pure def alwaysCancelledOnlyByATap(rs: Rides): bool =
  rs.rides.every(r => r.phase == Cancelled implies r.cancelledBy != NoTap)
```

## Story: A caregiver co-signs a ride

> As a caregiver, when my mother asks for a ride over the fare limit, I want to see the same ride she saw and book it with my own tap, or decline it so that she is told.

### A caregiver's decline returns the ride to her with the decline shown

Declining a ride waiting for the caregiver returns it to quoted with the decline recorded, so the tablet can say the caregiver said no; nothing is booked. Asking again clears it. (The caregiver's own tap that books the ride is `dispatchOutbound`, above.)

```quint
pure def declinedOnlyWhileQuoted(r: Ride): bool =
  r.caregiverDeclined implies (r.phase == Quoted or r.phase == Cancelled)

pure def alwaysDeclineLeavesTheRideUnbooked(rs: Rides): bool =
  rs.rides.every(r => declinedOnlyWhileQuoted(r))
```

## Story: Ride day

> As an older adult, on the day of my ride I want to see who is coming, in what car and how soon, and be told when the car is at the door, and I want none of that said before the ride service says it.

### The ride service's reports alone move a booked ride through the car coming, the car here, the trip and the arrival

After the person's tap, the ride service first accepts the request with its own reference. Then only its reports move the ride: a driver assigned (with first name, car and plate), the car at the door, picked up, dropped off, or no car (no driver found, or the driver cancelled). Grace never infers any of these from a time or an estimate.

```quint
pure def vendorNextPhase(p: RidePhase, vendorEvent: VendorRideEvent): RidePhase =
  match vendorEvent {
    | CarArrived => if (p == DriverAssigned) CarHere else p
    | PickedUp => if (p == DriverAssigned or p == CarHere) OnTrip else p
    | DroppedOff => if (p == OnTrip) Arrived else p
    | NoDriverFound => if (p == Requested or p == DriverAssigned or p == CarHere) NoCarCame else p
    | DriverCancelled => if (p == Requested or p == DriverAssigned or p == CarHere) NoCarCame else p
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
  (vendorEvent == NoDriverFound or vendorEvent == DriverCancelled or r.vendorRef != "")

pure def canReportRideEvent(rs: Rides, id: str, vendorEvent: VendorRideEvent, by: RideActor): bool =
  by == DriverWebhook and rs.rides.some(r => r.id == id and eventFits(r, vendorEvent))

pure def reportRideEvent(rs: Rides, id: str, vendorEvent: VendorRideEvent, by: RideActor): Rides =
  { ...rs, rides: rs.rides.listMap(r =>
      if (r.id == id and eventFits(r, vendorEvent))
        { ...r,
          phase: vendorNextPhase(r.phase, vendorEvent),
          liveEtaMin: if (vendorEvent == CarArrived or vendorEvent == PickedUp) r.liveEtaMin else 0,
          driverCancelled: vendorEvent == DriverCancelled }
      else r) }

pure def isVendorPhase(p: RidePhase): bool =
  p == DriverAssigned or p == CarHere or p == OnTrip or p == Arrived or p == NoCarCame

pure def liveRideIsKnown(r: Ride): bool =
  ((r.phase == DriverAssigned or r.phase == CarHere or r.phase == OnTrip or r.phase == Arrived) implies r.vendorRef != "") and
  ((r.phase == DriverAssigned or r.phase == CarHere or r.phase == OnTrip) implies r.driver.firstName != "" and r.driver.plate != "") and
  r.liveEtaMin >= 0

pure def alwaysLiveRideCameFromTheService(rs: Rides): bool =
  rs.rides.every(r => liveRideIsKnown(r))

pure def stepLivePhasesOnlyFromTheService(before: Rides, via: str, after: Rides): bool =
  via == "assignDriver" or via == "reportRideEvent" or
  after.rides.every(a => not(isVendorPhase(a.phase)) or before.rides.some(b => b.id == a.id and b.phase == a.phase))
```

## Story: The ride home

> As an older adult, after my appointment I want a ride home, at the time I chose when I booked or when I say I am ready, and never one I did not ask for.

### The ride home is requested by the tap that booked it, or by the person's or caregiver's own tap when she is ready

Once the outbound ride has arrived, its ride home is requested at most once, as its own ride from the appointment back home with the fare home that was shown. For a ride home at a set time, the tap that booked the outbound ride already asked for it, and Grace sends it once that time comes. For a ride home when she is ready, it takes the person's or caregiver's own tap, or the ride service's report that the rider said she is ready in its own text or call.

```quint
pure def homeIsDue(r: Ride, clock: int, by: RideActor): bool =
  r.leg == Outbound and r.phase == Arrived and r.rideHomeId == "" and r.returnMode != NoReturn and
  ((isRideTapper(by)) or
   (by == DriverWebhook and r.returnMode == ReturnWhenReady) or
   (by == RideOrchestrator and r.returnMode == ReturnAt and r.returnAuthorizedBy != NoTap and clock >= r.returnAtMin))

pure def homeTapOf(r: Ride, by: RideActor): RideTap =
  if (isRideTapper(by)) tapOf(by) else if (by == DriverWebhook) PersonTap else r.returnAuthorizedBy

pure def rideHomeFor(r: Ride, homeId: str, by: RideActor): Ride =
  { ...r,
    id: homeId,
    leg: RideHome,
    returnOf: r.id,
    pickup: r.destination,
    destination: r.pickup,
    whenMode: Now,
    returnMode: NoReturn,
    returnAtMin: 0,
    phase: Requested,
    quote: { ...r.quote, fareCents: r.quote.returnFareCents, fareMaxCents: r.quote.returnFareCents, returnFareCents: 0 },
    driver: noDriver,
    liveEtaMin: 0,
    preparedByGrace: false,
    coSignNeeded: false,
    caregiverDeclined: false,
    requestedBy: homeTapOf(r, by),
    returnAuthorizedBy: NoTap,
    cancelledBy: NoTap,
    vendorRef: "",
    driverCancelled: false,
    noLongerFits: false,
    rideHomeId: "",
    attempts: 1 }

pure def canTriggerReadyToGoHome(rs: Rides, id: str, homeId: str, by: RideActor): bool =
  homeId != "" and not(hasRide(rs, homeId)) and rs.rides.some(r => r.id == id and homeIsDue(r, rs.clock, by))

pure def triggerReadyToGoHome(rs: Rides, id: str, homeId: str, by: RideActor): Rides = {
  val home = rs.rides.select(r => r.id == id and homeIsDue(r, rs.clock, by)).listMap(r => rideHomeFor(r, homeId, by))
  { ...rs,
    rides: rs.rides.listMap(r => if (r.id == id and homeIsDue(r, rs.clock, by)) { ...r, rideHomeId: homeId } else r).concat(home) }
}

pure def homeLegIsLinked(r: Ride): bool =
  (r.leg == RideHome implies r.returnOf != "" and r.returnMode == NoReturn and r.rideHomeId == "") and
  (r.leg == Outbound implies r.returnOf == "") and
  (r.rideHomeId != "" implies r.leg == Outbound and r.phase == Arrived and r.returnMode != NoReturn)

pure def alwaysRideHomeFollowsTheArrival(rs: Rides): bool =
  rs.rides.every(r => homeLegIsLinked(r))
```

## Story: No car came

> As an older adult, when no car comes or the driver cancels, I want to be told plainly, see a new price, and decide myself whether to try again.

### After no car came Grace may fetch a new price, and trying again is a new tap

When the ride service reports no driver or a cancelled driver, the ride shows that no car came. Grace may re-quote it, from the same service or the second one, which clears the old booking and leaves it waiting for a price; it is booked again only by a new tap. Grace also re-quotes a quote that expired or a ride that no longer fits its appointment, with the new time. Changed by DEC 21: before it, failover moved a stalled ride straight to the next provider and dispatched it.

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
          driverCancelled: false,
          noLongerFits: false }
      else r) }

pure def canAdvanceRideClock(rs: Rides, minutes: int, by: RideActor): bool =
  by == RideOrchestrator and minutes > 0

pure def advanceRideClock(rs: Rides, minutes: int, by: RideActor): Rides =
  { ...rs, clock: rs.clock + minutes }

pure def noCarIsNeverSuccess(r: Ride): bool =
  r.driverCancelled implies r.phase == NoCarCame or r.phase == Cancelled

pure def alwaysNoCarCameIsShownAsIs(rs: Rides): bool =
  rs.rides.every(r => noCarIsNeverSuccess(r))
```

## Story: The appointment moved

> As an older adult, when my appointment moves or is cancelled, I want Grace to tell me my ride no longer fits and let me change the time or cancel it, without changing anything on her own.

### A moved appointment flags its rides and changes nothing else

When the linked calendar appointment moves or is deleted, Grace flags each of its rides that has not picked the person up yet as no longer fitting. The ride keeps its phase: a booked ride stays booked until a person cancels it, and a quoted one cannot be booked until Grace re-quotes it with the new time.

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

> As an older adult, I want the Rides card on Home to show the one ride that matters now, in plain words, and each appointment to show the ride booked for it.

### The Home card shows the most urgent ride, and each appointment shows its own ride

The card shows, most urgent first: the car at the door, no car came, a ride that no longer fits, waiting for the caregiver, the caregiver said no, on the way, a car coming, a booked ride, there, Grace's offer and getting a price. With nothing to show it says there is no ride, and before set-up it says rides are not set up. An appointment's ride is the latest of its outbound rides that is not cancelled.

```quint
type RideGlanceKind =
  GlanceNotSetUp | GlanceIdle | GlanceGettingPrice | GlanceOffer | GlanceArrived | GlanceBooked | GlanceCarComing
  | GlanceOnTheWay | GlanceCaregiverSaidNo | GlanceWaitingForCaregiver | GlanceDoesNotFit | GlanceNoCar | GlanceCarHere
type RideGlance = { kind: RideGlanceKind, rideId: str, minutes: int, rank: int }

pure def glanceOf(r: Ride): RideGlance =
  if (r.phase == CarHere) { kind: GlanceCarHere, rideId: r.id, minutes: 0, rank: 12 }
  else if (r.phase == NoCarCame) { kind: GlanceNoCar, rideId: r.id, minutes: 0, rank: 11 }
  else if (r.noLongerFits and r.phase != Cancelled) { kind: GlanceDoesNotFit, rideId: r.id, minutes: r.pickupMin, rank: 10 }
  else if (r.phase == AwaitingCoSign) { kind: GlanceWaitingForCaregiver, rideId: r.id, minutes: r.pickupMin, rank: 9 }
  else if (r.phase == Quoted and r.caregiverDeclined) { kind: GlanceCaregiverSaidNo, rideId: r.id, minutes: 0, rank: 8 }
  else if (r.phase == OnTrip) { kind: GlanceOnTheWay, rideId: r.id, minutes: r.liveEtaMin, rank: 7 }
  else if (r.phase == DriverAssigned) { kind: GlanceCarComing, rideId: r.id, minutes: r.liveEtaMin, rank: 6 }
  else if (r.phase == Requested) { kind: GlanceBooked, rideId: r.id, minutes: r.pickupMin, rank: 5 }
  else if (r.phase == Arrived) { kind: GlanceArrived, rideId: r.id, minutes: 0, rank: 4 }
  else if (r.phase == Quoted) { kind: GlanceOffer, rideId: r.id, minutes: r.pickupMin, rank: 3 }
  else if (r.phase == Quoting) { kind: GlanceGettingPrice, rideId: r.id, minutes: r.pickupMin, rank: 2 }
  else { kind: GlanceIdle, rideId: "", minutes: 0, rank: 0 }

pure def rideGlance(rs: Rides): RideGlance =
  if (not(ridesSetUp(rs))) { kind: GlanceNotSetUp, rideId: "", minutes: 0, rank: 0 }
  else rs.rides.foldl({ kind: GlanceIdle, rideId: "", minutes: 0, rank: 0 }, (best, r) =>
    if (glanceOf(r).rank > best.rank) glanceOf(r) else best)

pure def rideForEvent(rs: Rides, calendarRef: str): str =
  rs.rides.foldl("", (found, r) =>
    if (calendarRef != "" and r.calendarRef == calendarRef and r.leg == Outbound and r.phase != Cancelled) r.id else found)

pure def sometimesHomeShowsTheCarAtTheDoor(rs: Rides): bool =
  rideGlance(rs).kind == GlanceCarHere
```

## Rides people book, co-sign, ride home in, retry and cancel are all reachable

### Each kind of ride is reachable

```quint
pure val idValues = Set("ride-1", "ride-2")
pure val homeIdValues = Set("ride-1-home")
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
pure val minutesValues = Set(30, 700)

pure def sometimesPersonBookedRideArrives(rs: Rides): bool =
  rs.rides.some(r => r.phase == Arrived and r.requestedBy == PersonTap and r.preparedByGrace)

pure def sometimesCoSignedRideArrives(rs: Rides): bool =
  rs.rides.some(r => r.phase == Arrived and r.coSignNeeded and r.requestedBy == CaregiverTap)

pure def sometimesRideHomeRequestedWhenReady(rs: Rides): bool =
  rs.rides.some(r => r.leg == RideHome and r.phase == Requested and r.requestedBy == PersonTap)

pure def sometimesNoCarRetriedWithANewTap(rs: Rides): bool =
  rs.rides.some(r => r.attempts > 1 and r.phase == Requested)

pure def sometimesCaregiverDeclined(rs: Rides): bool =
  rs.rides.some(r => r.caregiverDeclined)

pure def sometimesRideNoLongerFits(rs: Rides): bool =
  rs.rides.some(r => r.noLongerFits and r.phase == Requested)

pure def sometimesRideCancelledByTap(rs: Rides): bool =
  rs.rides.some(r => r.phase == Cancelled and r.cancelledBy == PersonTap)

pure val eval_witness_sometimesPersonBookedRideArrives = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", CarArrived, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook)
)

pure val eval_witness_sometimesHomeShowsTheCarAtTheDoor = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", CarArrived, DriverWebhook)
)

pure val eval_witness_sometimesCoSignedRideArrives = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 6200, 6800, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("askCaregiverToBook", "ride-1", SeniorOwner),
  ("dispatchOutbound", "ride-1", PrimaryCaregiver),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook)
)

pure val eval_witness_sometimesRideHomeRequestedWhenReady = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("acceptRequest", "ride-1", "uh-trip-9", DriverWebhook),
  ("assignDriver", "ride-1", "Maria", "Silver Camry", "7KLM204", 6, DriverWebhook),
  ("reportRideEvent", "ride-1", PickedUp, DriverWebhook),
  ("reportRideEvent", "ride-1", DroppedOff, DriverWebhook),
  ("triggerReadyToGoHome", "ride-1", "ride-1-home", SeniorOwner)
)

pure val eval_witness_sometimesNoCarRetriedWithANewTap = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("setUpRideVendor", LyftConcierge, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("reportRideEvent", "ride-1", NoDriverFound, DriverWebhook),
  ("requoteRide", "ride-1", 600, RideOrchestrator),
  ("quoteRide", "ride-1", LyftConcierge, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner)
)

pure val eval_witness_sometimesCaregiverDeclined = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 6200, 6800, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("askCaregiverToBook", "ride-1", SeniorOwner),
  ("declineRide", "ride-1", PrimaryCaregiver)
)

pure val eval_witness_sometimesRideNoLongerFits = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", MedicalAppointment, "Dr. Patel", "evt-patel", ArriveBy, 600, 20, ReturnWhenReady, 720, "Side door, walker", "Cardiology follow-up", RideOrchestrator),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 1200, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("markNoLongerFits", "evt-patel", RideOrchestrator)
)

pure val eval_witness_sometimesRideCancelledByTap = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("cancelRide", "ride-1", SeniorOwner)
)

pure val eval_witness_canRequoteRide = (
  ("setUpRideVendor", UberHealth, PrimaryCaregiver),
  ("prepareRide", "ride-1", Errand, "Dr. Patel", "", Now, 600, 20, NoReturn, 720, "Side door, walker", "Cardiology follow-up", SeniorOwner),
  ("quoteRide", "ride-1", UberHealth, 2400, 2600, 0, 6, "uh-est-1", 900, RideOrchestrator),
  ("dispatchOutbound", "ride-1", SeniorOwner),
  ("reportRideEvent", "ride-1", DriverCancelled, DriverWebhook),
  ("requoteRide", "ride-1", 600, RideOrchestrator)
)
```
