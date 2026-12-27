lemma askCaregiverToBook_ensures(rs: Rides, id: string, by_: RideActor)
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysNoRideBeforeSetUp(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysPickupLeavesTimeForTheDoor(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysRequestedFareWasShown(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysOnlyATapBooksARide(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysCancelledOnlyByATap(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysDeclineLeavesTheRideUnbooked(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysLiveRideCameFromTheService(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysRideHomeFollowsTheArrival(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysNoCarCameIsShownAsIs(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysOnlyLinkedRidesStopFitting(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(askCaregiverToBook(rs, id, by_)))
  ensures (inv(rs) ==> canAskCaregiverToBook(rs, id, by_) ==> stepLivePhasesOnlyFromTheService(rs, "askCaregiverToBook", askCaregiverToBook(rs, id, by_)))
{
  if inv(rs) && canAskCaregiverToBook(rs, id, by_) {
    var a := askCaregiverToBook(rs, id, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma declineRide_ensures(rs: Rides, id: string, by_: RideActor)
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysNoRideBeforeSetUp(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysPickupLeavesTimeForTheDoor(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysRequestedFareWasShown(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysOnlyATapBooksARide(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysCancelledOnlyByATap(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysDeclineLeavesTheRideUnbooked(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysLiveRideCameFromTheService(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysRideHomeFollowsTheArrival(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysNoCarCameIsShownAsIs(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysOnlyLinkedRidesStopFitting(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(declineRide(rs, id, by_)))
  ensures (inv(rs) ==> canDeclineRide(rs, id, by_) ==> stepLivePhasesOnlyFromTheService(rs, "declineRide", declineRide(rs, id, by_)))
{
  if inv(rs) && canDeclineRide(rs, id, by_) {
    var a := declineRide(rs, id, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma bookRide_ensures(rs: Rides, id: string, homeId: string, by_: RideActor)
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysNoRideBeforeSetUp(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysPickupLeavesTimeForTheDoor(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysRequestedFareWasShown(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysOnlyATapBooksARide(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysCancelledOnlyByATap(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysDeclineLeavesTheRideUnbooked(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysLiveRideCameFromTheService(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysRideHomeFollowsTheArrival(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysNoCarCameIsShownAsIs(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysOnlyLinkedRidesStopFitting(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(bookRide(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canBookRide(rs, id, homeId, by_) ==> stepLivePhasesOnlyFromTheService(rs, "bookRide", bookRide(rs, id, homeId, by_)))
{
  if inv(rs) && canBookRide(rs, id, homeId, by_) {
    var a := bookRide(rs, id, homeId, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      } else {
        var f := ProofLib.Filter((r: Ride) => (bookingFits(rs, r, id, homeId, by_) && homeLegNeeded(r)), rs.rides);
        ProofLib.FilterMember((r: Ride) => (bookingFits(rs, r, id, homeId, by_) && homeLegNeeded(r)), rs.rides, f[i - |rs.rides|]);
      }
    }
  }
}

lemma cancelRide_ensures(rs: Rides, id: string, by_: RideActor)
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysNoRideBeforeSetUp(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysPickupLeavesTimeForTheDoor(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysRequestedFareWasShown(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysOnlyATapBooksARide(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysCancelledOnlyByATap(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysDeclineLeavesTheRideUnbooked(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysLiveRideCameFromTheService(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysRideHomeFollowsTheArrival(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysNoCarCameIsShownAsIs(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysOnlyLinkedRidesStopFitting(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(cancelRide(rs, id, by_)))
  ensures (inv(rs) ==> canCancelRide(rs, id, by_) ==> stepLivePhasesOnlyFromTheService(rs, "cancelRide", cancelRide(rs, id, by_)))
{
  if inv(rs) && canCancelRide(rs, id, by_) {
    var a := cancelRide(rs, id, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma reportCancelFee_ensures(rs: Rides, id: string, feeCents: int, by_: RideActor)
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysNoRideBeforeSetUp(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysPickupLeavesTimeForTheDoor(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysRequestedFareWasShown(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysOnlyATapBooksARide(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysCancelledOnlyByATap(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysDeclineLeavesTheRideUnbooked(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysLiveRideCameFromTheService(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysRideHomeFollowsTheArrival(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysNoCarCameIsShownAsIs(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysOnlyLinkedRidesStopFitting(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(reportCancelFee(rs, id, feeCents, by_)))
  ensures (inv(rs) ==> canReportCancelFee(rs, id, feeCents, by_) ==> stepLivePhasesOnlyFromTheService(rs, "reportCancelFee", reportCancelFee(rs, id, feeCents, by_)))
{
  if inv(rs) && canReportCancelFee(rs, id, feeCents, by_) {
    var a := reportCancelFee(rs, id, feeCents, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma acceptRequest_ensures(rs: Rides, id: string, vendorRef: string, by_: RideActor)
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysNoRideBeforeSetUp(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysPickupLeavesTimeForTheDoor(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysRequestedFareWasShown(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysOnlyATapBooksARide(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysCancelledOnlyByATap(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysDeclineLeavesTheRideUnbooked(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysLiveRideCameFromTheService(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysRideHomeFollowsTheArrival(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysNoCarCameIsShownAsIs(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysOnlyLinkedRidesStopFitting(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(acceptRequest(rs, id, vendorRef, by_)))
  ensures (inv(rs) ==> canAcceptRequest(rs, id, vendorRef, by_) ==> stepLivePhasesOnlyFromTheService(rs, "acceptRequest", acceptRequest(rs, id, vendorRef, by_)))
{
  if inv(rs) && canAcceptRequest(rs, id, vendorRef, by_) {
    var a := acceptRequest(rs, id, vendorRef, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma assignDriver_ensures(rs: Rides, id: string, firstName: string, carModel: string, plate: string, etaMin: int, by_: RideActor)
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysNoRideBeforeSetUp(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysPickupLeavesTimeForTheDoor(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysRequestedFareWasShown(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysOnlyATapBooksARide(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysCancelledOnlyByATap(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysDeclineLeavesTheRideUnbooked(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysLiveRideCameFromTheService(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysRideHomeFollowsTheArrival(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysNoCarCameIsShownAsIs(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysOnlyLinkedRidesStopFitting(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
  ensures (inv(rs) ==> canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) ==> stepLivePhasesOnlyFromTheService(rs, "assignDriver", assignDriver(rs, id, firstName, carModel, plate, etaMin, by_)))
{
  if inv(rs) && canAssignDriver(rs, id, firstName, carModel, plate, etaMin, by_) {
    var a := assignDriver(rs, id, firstName, carModel, plate, etaMin, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma reportRideEvent_ensures(rs: Rides, id: string, vendorEvent: VendorRideEvent, by_: RideActor)
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysNoRideBeforeSetUp(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysPickupLeavesTimeForTheDoor(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysRequestedFareWasShown(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysOnlyATapBooksARide(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysCancelledOnlyByATap(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysDeclineLeavesTheRideUnbooked(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysLiveRideCameFromTheService(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysRideHomeFollowsTheArrival(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysNoCarCameIsShownAsIs(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysOnlyLinkedRidesStopFitting(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(reportRideEvent(rs, id, vendorEvent, by_)))
  ensures (inv(rs) ==> canReportRideEvent(rs, id, vendorEvent, by_) ==> stepLivePhasesOnlyFromTheService(rs, "reportRideEvent", reportRideEvent(rs, id, vendorEvent, by_)))
{
  if inv(rs) && canReportRideEvent(rs, id, vendorEvent, by_) {
    var a := reportRideEvent(rs, id, vendorEvent, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma triggerReadyToGoHome_ensures(rs: Rides, id: string, homeId: string, by_: RideActor)
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysNoRideBeforeSetUp(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysPickupLeavesTimeForTheDoor(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysRequestedFareWasShown(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysOnlyATapBooksARide(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysCancelledOnlyByATap(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysDeclineLeavesTheRideUnbooked(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysLiveRideCameFromTheService(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysRideHomeFollowsTheArrival(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysNoCarCameIsShownAsIs(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysOnlyLinkedRidesStopFitting(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(triggerReadyToGoHome(rs, id, homeId, by_)))
  ensures (inv(rs) ==> canTriggerReadyToGoHome(rs, id, homeId, by_) ==> stepLivePhasesOnlyFromTheService(rs, "triggerReadyToGoHome", triggerReadyToGoHome(rs, id, homeId, by_)))
{
  if inv(rs) && canTriggerReadyToGoHome(rs, id, homeId, by_) {
    var a := triggerReadyToGoHome(rs, id, homeId, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      } else {
        var f := ProofLib.Filter((r: Ride) => ((r.id == id) && homeIsDue(r, by_)), rs.rides);
        ProofLib.FilterMember((r: Ride) => ((r.id == id) && homeIsDue(r, by_)), rs.rides, f[i - |rs.rides|]);
      }
    }
  }
}

lemma markNoLongerFits_ensures(rs: Rides, calendarRef: string, by_: RideActor)
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysNoRideBeforeSetUp(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysPickupLeavesTimeForTheDoor(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysRequestedFareWasShown(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysOnlyATapBooksARide(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysCancelledOnlyByATap(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysDeclineLeavesTheRideUnbooked(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysLiveRideCameFromTheService(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysRideHomeFollowsTheArrival(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysNoCarCameIsShownAsIs(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysOnlyLinkedRidesStopFitting(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(markNoLongerFits(rs, calendarRef, by_)))
  ensures (inv(rs) ==> canMarkNoLongerFits(rs, calendarRef, by_) ==> stepLivePhasesOnlyFromTheService(rs, "markNoLongerFits", markNoLongerFits(rs, calendarRef, by_)))
{
  if inv(rs) && canMarkNoLongerFits(rs, calendarRef, by_) {
    var a := markNoLongerFits(rs, calendarRef, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma quoteRide_ensures(rs: Rides, id: string, provider: RideProvider, fareCents: int, fareMaxCents: int, returnFareCents: int, pickupEtaMin: int, quoteRef: string, expiresAt: int, by_: RideActor)
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysNoRideBeforeSetUp(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysPickupLeavesTimeForTheDoor(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysRequestedFareWasShown(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysOnlyATapBooksARide(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysCancelledOnlyByATap(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysDeclineLeavesTheRideUnbooked(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysLiveRideCameFromTheService(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysRideHomeFollowsTheArrival(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysNoCarCameIsShownAsIs(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysOnlyLinkedRidesStopFitting(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
  ensures (inv(rs) ==> canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) ==> stepLivePhasesOnlyFromTheService(rs, "quoteRide", quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_)))
{
  if inv(rs) && canQuoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_) {
    var a := quoteRide(rs, id, provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma requoteRide_ensures(rs: Rides, id: string, whenMin: int, by_: RideActor)
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysNoRideBeforeSetUp(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysPickupLeavesTimeForTheDoor(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysRequestedFareWasShown(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysOnlyATapBooksARide(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysCancelledOnlyByATap(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysDeclineLeavesTheRideUnbooked(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysLiveRideCameFromTheService(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysRideHomeFollowsTheArrival(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysNoCarCameIsShownAsIs(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysOnlyLinkedRidesStopFitting(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> alwaysCardShowsOnlyARideUnderWayOrToday(requoteRide(rs, id, whenMin, by_)))
  ensures (inv(rs) ==> canRequoteRide(rs, id, whenMin, by_) ==> stepLivePhasesOnlyFromTheService(rs, "requoteRide", requoteRide(rs, id, whenMin, by_)))
{
  if inv(rs) && canRequoteRide(rs, id, whenMin, by_) {
    var a := requoteRide(rs, id, whenMin, by_);
    forall y | y in a.rides
      ensures (pickupLeavesTimeForTheDoor(y) && appointmentPlansTheWayHome(y))
      ensures fareWasShown(y)
      ensures ((((onlyATapBooked(y) && coSignedWhenNeeded(y)) && returnAgreedByTheSameTap(y)) && (y.attempts >= 0)) && (!((isBookedPhase(y.phase) || y.phase.NoCarCame?)) || (y.attempts > 0)))
      ensures ((!(y.phase.Cancelled?) || (!y.cancelledBy.NoTap?)) && (y.cancelFeeCents >= 0))
      ensures declinedOnlyWhileQuoted(y)
      ensures liveRideIsKnown(y)
      ensures homeLegIsLinked(y)
      ensures noCarIsNeverSuccess(y)
      ensures flagOnlyOnALinkedRide(y)
      ensures cardLineIsCurrent(y, a.clock)
    {
      var i :| 0 <= i < |a.rides| && a.rides[i] == y;
      if i < |rs.rides| {
        assert rs.rides[i] in rs.rides;
      }
    }
  }
}

lemma LookAtItself(f: (Ride, Ride) -> Ride, shown: Ride, row: Ride, mine: seq<Ride>)
  requires forall s, r :: f(s, r) == (if r.id == row.id then rideAfterLook(r, row) else s)
  requires forall r :: r in mine && r.id == row.id ==> r == row
  requires shown.phase == row.phase
  ensures Std.Collections.Seq.FoldLeft(f, shown, mine).phase == row.phase
  decreases |mine|
{
  if |mine| > 0 {
    assert mine[0] in mine;
    assert f(shown, mine[0]).phase == row.phase;
    forall r | r in mine[1..] && r.id == row.id ensures r == row { assert r in mine; }
    LookAtItself(f, f(shown, mine[0]), row, mine[1..]);
  }
}

lemma lawALookAtTheSameRecordChangesNothing_ensures(rs: Rides)
  ensures (lawALookAtTheSameRecordChangesNothing(rs) == true)
{
  if forall r, o :: r in rs.rides && o in rs.rides && o.id == r.id ==> o == r {
    var waiting := (r: Ride) => (awaitsAnswer(r) && !(hasRide(rs, r.id)));
    ProofLib.FilterNone(waiting, rs.rides);
    assert |ProofLib.Filter(waiting, rs.rides)| == 0;
    var after := ridesAfterLook(rs, rs);
    ProofLib.FilterSamePredicate(waiting, (r: Ride) => (awaitsAnswer(r) && !(hasRide(rs, r.id))), rs.rides);
    assert |after| == |rs.rides|;
    forall i | 0 <= i < |rs.rides| ensures after[i].phase == rs.rides[i].phase {
      var row := rs.rides[i];
      assert row in rs.rides;
      var f := (shown: Ride, r: Ride) => (if (r.id == row.id) then rideAfterLook(r, row) else shown);
      LookAtItself(f, row, row, rs.rides);
      ProofLib.FoldLeftPointwise(f, (shown: Ride, r: Ride) => (if (r.id == row.id) then rideAfterLook(r, row) else shown), row, rs.rides, rs.rides);
    }
  }
}

lemma lawAnUnansweredRequestIsNeverTakenBack_ensures(rs: Rides)
  ensures (lawAnUnansweredRequestIsNeverTakenBack(rs) == true)
{
  var none := rs.(rides := []);
  var kept := (r: Ride) => (awaitsAnswer(r) && !(hasRide(none, r.id)));
  ProofLib.FilterSamePredicate(kept, (r: Ride) => awaitsAnswer(r), rs.rides);
  assert ridesAfterLook(rs, none) == [] + ProofLib.Filter(kept, rs.rides);
}
