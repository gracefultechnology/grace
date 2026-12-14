lemma recordVendorQuote_ensures(s: Services, jobId: string, proId: string, priceKind: PriceKind, priceCents: int, priceHiCents: int, slot: int, evidenceRef: string, by_: HomeActor)
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysNoAddressReleasedBeforeSetUp(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysAddressWithheldUntilVendorApproved(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysBookedHasEvidence(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysCancellingWaitsForTheCall(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
  ensures (inv(s) ==> canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "recordVendorQuote", recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_)))
{
  if inv(s) && canRecordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_) {
    var a := recordVendorQuote(s, jobId, proId, priceKind, priceCents, priceHiCents, slot, evidenceRef, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma recordNoQuote_ensures(s: Services, jobId: string, proId: string, saidNo: bool, by_: HomeActor)
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysNoAddressReleasedBeforeSetUp(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysAddressWithheldUntilVendorApproved(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysBookedHasEvidence(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysCancellingWaitsForTheCall(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(recordNoQuote(s, jobId, proId, saidNo, by_)))
  ensures (inv(s) ==> canRecordNoQuote(s, jobId, proId, saidNo, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "recordNoQuote", recordNoQuote(s, jobId, proId, saidNo, by_)))
{
  if inv(s) && canRecordNoQuote(s, jobId, proId, saidNo, by_) {
    var a := recordNoQuote(s, jobId, proId, saidNo, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma askAPerson_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysBookedHasEvidence(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(askAPerson(s, jobId, by_)))
  ensures (inv(s) ==> canAskAPerson(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "askAPerson", askAPerson(s, jobId, by_)))
{
  if inv(s) && canAskAPerson(s, jobId, by_) {
    var a := askAPerson(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma releaseAddressAndDispatch_ensures(s: Services, jobId: string, proId: string, by_: HomeActor)
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysAddressWithheldUntilVendorApproved(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysBookedHasEvidence(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysCancellingWaitsForTheCall(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(releaseAddressAndDispatch(s, jobId, proId, by_)))
  ensures (inv(s) ==> canReleaseAddressAndDispatch(s, jobId, proId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "releaseAddressAndDispatch", releaseAddressAndDispatch(s, jobId, proId, by_)))
{
  if inv(s) && canReleaseAddressAndDispatch(s, jobId, proId, by_) {
    var a := releaseAddressAndDispatch(s, jobId, proId, by_);
    AskOfSound(s, jobId, proId);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma approveVendorQuote_ensures(s: Services, jobId: string, proId: string, by_: HomeActor)
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysAddressWithheldUntilVendorApproved(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysBookedHasEvidence(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysCancellingWaitsForTheCall(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(approveVendorQuote(s, jobId, proId, by_)))
  ensures (inv(s) ==> canApproveVendorQuote(s, jobId, proId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "approveVendorQuote", approveVendorQuote(s, jobId, proId, by_)))
{
  if inv(s) && canApproveVendorQuote(s, jobId, proId, by_) {
    var a := approveVendorQuote(s, jobId, proId, by_);
    AskOfSound(s, jobId, proId);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma requestHireCoSign_ensures(s: Services, jobId: string, proId: string, by_: HomeActor)
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysAddressWithheldUntilVendorApproved(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysBookedHasEvidence(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysCancellingWaitsForTheCall(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(requestHireCoSign(s, jobId, proId, by_)))
  ensures (inv(s) ==> canRequestHireCoSign(s, jobId, proId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "requestHireCoSign", requestHireCoSign(s, jobId, proId, by_)))
{
  if inv(s) && canRequestHireCoSign(s, jobId, proId, by_) {
    var a := requestHireCoSign(s, jobId, proId, by_);
    AskOfSound(s, jobId, proId);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma recordBookingResult_ensures(s: Services, jobId: string, agreed: bool, evidenceRef: string, newPriceCents: int, newSlot: int, by_: HomeActor)
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysNoAddressReleasedBeforeSetUp(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysAddressWithheldUntilVendorApproved(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysBookedHasEvidence(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysCancellingWaitsForTheCall(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
  ensures (inv(s) ==> canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "recordBookingResult", recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_)))
{
  if inv(s) && canRecordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_) {
    var a := recordBookingResult(s, jobId, agreed, evidenceRef, newPriceCents, newSlot, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma markArrived_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysBookedHasEvidence(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(markArrived(s, jobId, by_)))
  ensures (inv(s) ==> canMarkArrived(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "markArrived", markArrived(s, jobId, by_)))
{
  if inv(s) && canMarkArrived(s, jobId, by_) {
    var a := markArrived(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma completeService_ensures(s: Services, jobId: string, invoiceRef: string, by_: HomeActor)
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysNoAddressReleasedBeforeSetUp(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysAddressWithheldUntilVendorApproved(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysBookedHasEvidence(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysCancellingWaitsForTheCall(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(completeService(s, jobId, invoiceRef, by_)))
  ensures (inv(s) ==> canCompleteService(s, jobId, invoiceRef, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "completeService", completeService(s, jobId, invoiceRef, by_)))
{
  if inv(s) && canCompleteService(s, jobId, invoiceRef, by_) {
    var a := completeService(s, jobId, invoiceRef, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma reportNoShow_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysBookedHasEvidence(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(reportNoShow(s, jobId, by_)))
  ensures (inv(s) ==> canReportNoShow(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "reportNoShow", reportNoShow(s, jobId, by_)))
{
  if inv(s) && canReportNoShow(s, jobId, by_) {
    var a := reportNoShow(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma recordCancelResult_ensures(s: Services, jobId: string, confirmed: bool, by_: HomeActor)
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysNoAddressReleasedBeforeSetUp(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysAddressWithheldUntilVendorApproved(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysBookedHasEvidence(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysCancellingWaitsForTheCall(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(recordCancelResult(s, jobId, confirmed, by_)))
  ensures (inv(s) ==> canRecordCancelResult(s, jobId, confirmed, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "recordCancelResult", recordCancelResult(s, jobId, confirmed, by_)))
{
  if inv(s) && canRecordCancelResult(s, jobId, confirmed, by_) {
    var a := recordCancelResult(s, jobId, confirmed, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma observeHomeProblem_ensures(s: Services, kind: shared__careCircle_HazardKind, open: bool, by_: HomeActor)
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysNoAddressReleasedBeforeSetUp(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysAddressWithheldUntilVendorApproved(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysBookedHasEvidence(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysCancellingWaitsForTheCall(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(observeHomeProblem(s, kind, open, by_)))
  ensures (inv(s) ==> canObserveHomeProblem(s, kind, open, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "observeHomeProblem", observeHomeProblem(s, kind, open, by_)))
{
  if inv(s) && canObserveHomeProblem(s, kind, open, by_) {
    var a := observeHomeProblem(s, kind, open, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma markNoneFound_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysBookedHasEvidence(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(markNoneFound(s, jobId, by_)))
  ensures (inv(s) ==> canMarkNoneFound(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "markNoneFound", markNoneFound(s, jobId, by_)))
{
  if inv(s) && canMarkNoneFound(s, jobId, by_) {
    var a := markNoneFound(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma offerOtherPrices_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysBookedHasEvidence(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(offerOtherPrices(s, jobId, by_)))
  ensures (inv(s) ==> canOfferOtherPrices(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "offerOtherPrices", offerOtherPrices(s, jobId, by_)))
{
  if inv(s) && canOfferOtherPrices(s, jobId, by_) {
    var a := offerOtherPrices(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma cancelService_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysBookedHasEvidence(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(cancelService(s, jobId, by_)))
  ensures (inv(s) ==> canCancelService(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "cancelService", cancelService(s, jobId, by_)))
{
  if inv(s) && canCancelService(s, jobId, by_) {
    var a := cancelService(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma declineVendorQuote_ensures(s: Services, jobId: string, by_: HomeActor)
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysNoAddressReleasedBeforeSetUp(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysTrustedProsCheckedBeforeGooglePlaces(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysAddressWithheldUntilVendorApproved(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysBookedHasEvidence(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysCancellingWaitsForTheCall(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> alwaysHazardKeepsTheFixingTradesJobUrgent(declineVendorQuote(s, jobId, by_)))
  ensures (inv(s) ==> canDeclineVendorQuote(s, jobId, by_) ==> stepHomeProblemFollowsTheCareCircle(s, "declineVendorQuote", declineVendorQuote(s, jobId, by_)))
{
  if inv(s) && canDeclineVendorQuote(s, jobId, by_) {
    var a := declineVendorQuote(s, jobId, by_);
    forall y | y in a.jobs
      ensures (!(y.searchedPlaces) || y.trustedChecked)
      ensures (a.setUp || !y.addressReleased)
      ensures (onlyATapHired(y) && addressOnlyAfterATap(y))
      ensures bookedWasObserved(y)
      ensures cancellingOnlyAHiredVisit(y)
      ensures (!((isOpenJob(y.phase) && fixingTrade(a.openProblems, y.category))) || y.urgent)
    {
      var i :| 0 <= i < |a.jobs| && a.jobs[i] == y;
      if i < |s.jobs| {
        assert s.jobs[i] in s.jobs;
      }
    }
    forall y | y in a.asks
      ensures askIsSound(y)
    {
      var i :| 0 <= i < |a.asks| && a.asks[i] == y;
      if i < |s.asks| {
        assert s.asks[i] in s.asks;
      }
    }
  }
}

lemma AskOfSound(s: Services, jobId: string, proId: string)
  requires alwaysTrustedProsCheckedBeforeGooglePlaces(s)
  ensures (proId != "" && askOf(s, jobId, proId).proId == proId) ==> (askIsSound(askOf(s, jobId, proId)) && askOf(s, jobId, proId).status.Priced? && askOf(s, jobId, proId).jobId == jobId)
{
  var f := ProofLib.Filter((a: ProAsk) => (((a.jobId == jobId) && (a.proId == proId)) && a.status.Priced?), s.asks);
  if |f| > 0 {
    ProofLib.FilterMember((a: ProAsk) => (((a.jobId == jobId) && (a.proId == proId)) && a.status.Priced?), s.asks, f[0]);
  }
}

lemma lawGasPausesEveryTrade_ensures(category: Category)
  ensures (lawGasPausesEveryTrade(category) == true)
{
  var gas := shared__careCircle_HazardKind.GasSmell;
  var water := shared__careCircle_HazardKind.WaterWontStop;
  var smoke := shared__careCircle_HazardKind.SmokeOrSparks;
  assert gas in [gas];
  assert gas in [gas, water];
  assert water in [water, smoke];
  assert smoke in [water, smoke];
  assert !shared__careCircle_tradeFixes(gas, visitTradeOf(category));
  if category.Plumber? {
    assert !shared__careCircle_tradeFixes(smoke, visitTradeOf(category));
  } else {
    assert !shared__careCircle_tradeFixes(water, visitTradeOf(category));
  }
  assert forall k :: k in [water] ==> k == water;
  assert forall k :: k in [smoke] ==> k == smoke;
}
