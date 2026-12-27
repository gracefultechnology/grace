lemma advanceDaysSupply_ensures(m: Medicines, medId: string, daysElapsed: int, by_: MedActor)
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> alwaysEveryMedicineIsWellFormed(advanceDaysSupply(m, medId, daysElapsed, by_)))
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> alwaysDrugLookupStripsPatientIdentity(advanceDaysSupply(m, medId, daysElapsed, by_)))
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(advanceDaysSupply(m, medId, daysElapsed, by_)))
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> alwaysOnlyATapRequestsARefill(advanceDaysSupply(m, medId, daysElapsed, by_)))
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(advanceDaysSupply(m, medId, daysElapsed, by_)))
  ensures (inv(m) ==> canAdvanceDaysSupply(m, medId, daysElapsed, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, advanceDaysSupply(m, medId, daysElapsed, by_)))
{
  if inv(m) && canAdvanceDaysSupply(m, medId, daysElapsed, by_) {
    var a := advanceDaysSupply(m, medId, daysElapsed, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma countSupplyDays_ensures(m: Medicines, today: int, by_: MedActor)
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> alwaysEveryMedicineIsWellFormed(countSupplyDays(m, today, by_)))
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> alwaysDrugLookupStripsPatientIdentity(countSupplyDays(m, today, by_)))
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(countSupplyDays(m, today, by_)))
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> alwaysOnlyATapRequestsARefill(countSupplyDays(m, today, by_)))
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(countSupplyDays(m, today, by_)))
  ensures (inv(m) ==> canCountSupplyDays(m, today, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, countSupplyDays(m, today, by_)))
{
  if inv(m) && canCountSupplyDays(m, today, by_) {
    var a := countSupplyDays(m, today, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma correctSupply_ensures(m: Medicines, medId: string, daysSupply: int, by_: MedActor)
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> alwaysEveryMedicineIsWellFormed(correctSupply(m, medId, daysSupply, by_)))
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> alwaysDrugLookupStripsPatientIdentity(correctSupply(m, medId, daysSupply, by_)))
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(correctSupply(m, medId, daysSupply, by_)))
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> alwaysOnlyATapRequestsARefill(correctSupply(m, medId, daysSupply, by_)))
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(correctSupply(m, medId, daysSupply, by_)))
  ensures (inv(m) ==> canCorrectSupply(m, medId, daysSupply, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, correctSupply(m, medId, daysSupply, by_)))
{
  if inv(m) && canCorrectSupply(m, medId, daysSupply, by_) {
    var a := correctSupply(m, medId, daysSupply, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma requestPharmacyRefill_ensures(m: Medicines, medId: string, fulfilment: Fulfilment, by_: MedActor)
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> alwaysEveryMedicineIsWellFormed(requestPharmacyRefill(m, medId, fulfilment, by_)))
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> alwaysDrugLookupStripsPatientIdentity(requestPharmacyRefill(m, medId, fulfilment, by_)))
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(requestPharmacyRefill(m, medId, fulfilment, by_)))
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> alwaysOnlyATapRequestsARefill(requestPharmacyRefill(m, medId, fulfilment, by_)))
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(requestPharmacyRefill(m, medId, fulfilment, by_)))
  ensures (inv(m) ==> canRequestPharmacyRefill(m, medId, fulfilment, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, requestPharmacyRefill(m, medId, fulfilment, by_)))
{
  if inv(m) && canRequestPharmacyRefill(m, medId, fulfilment, by_) {
    var a := requestPharmacyRefill(m, medId, fulfilment, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma reportPharmacyResponse_ensures(m: Medicines, medId: string, observedCopay: int, confirmationRef: string, by_: MedActor)
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> alwaysEveryMedicineIsWellFormed(reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> alwaysDrugLookupStripsPatientIdentity(reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> alwaysOnlyATapRequestsARefill(reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
  ensures (inv(m) ==> canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_)))
{
  if inv(m) && canReportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_) {
    var a := reportPharmacyResponse(m, medId, observedCopay, confirmationRef, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma resolveEscalatedRefill_ensures(m: Medicines, medId: string, confirmationRef: string, by_: MedActor)
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> alwaysEveryMedicineIsWellFormed(resolveEscalatedRefill(m, medId, confirmationRef, by_)))
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> alwaysDrugLookupStripsPatientIdentity(resolveEscalatedRefill(m, medId, confirmationRef, by_)))
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(resolveEscalatedRefill(m, medId, confirmationRef, by_)))
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> alwaysOnlyATapRequestsARefill(resolveEscalatedRefill(m, medId, confirmationRef, by_)))
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(resolveEscalatedRefill(m, medId, confirmationRef, by_)))
  ensures (inv(m) ==> canResolveEscalatedRefill(m, medId, confirmationRef, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, resolveEscalatedRefill(m, medId, confirmationRef, by_)))
{
  if inv(m) && canResolveEscalatedRefill(m, medId, confirmationRef, by_) {
    var a := resolveEscalatedRefill(m, medId, confirmationRef, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma completeRefill_ensures(m: Medicines, medId: string, by_: MedActor)
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> alwaysEveryMedicineIsWellFormed(completeRefill(m, medId, by_)))
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> alwaysDrugLookupStripsPatientIdentity(completeRefill(m, medId, by_)))
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(completeRefill(m, medId, by_)))
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> alwaysOnlyATapRequestsARefill(completeRefill(m, medId, by_)))
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(completeRefill(m, medId, by_)))
  ensures (inv(m) ==> canCompleteRefill(m, medId, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, completeRefill(m, medId, by_)))
{
  if inv(m) && canCompleteRefill(m, medId, by_) {
    var a := completeRefill(m, medId, by_);
    assert |a.meds| == |m.meds|;
    forall y | y in a.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
      var i :| 0 <= i < |a.meds| && a.meds[i] == y;
      assert m.meds[i] in m.meds;
    }
    if m.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.rxCui == m.lastDrugLookupQuery;
      var i :| 0 <= i < |m.meds| && m.meds[i] == x;
      assert a.meds[i] in a.meds;
    }
  }
}

lemma RemovalKeepsEveryOtherMedicine(m: Medicines, medId: string, by_: MedActor)
  ensures forall y :: y in removeMedicine(m, medId, by_).meds <==> (y in m.meds && y.medId != medId)
  decreases |m.meds|
{
  reveal Std.Collections.Seq.Filter();
  if |m.meds| > 0 {
    RemovalKeepsEveryOtherMedicine(m.(meds := m.meds[1..]), medId, by_);
    assert m.meds == [m.meds[0]] + m.meds[1..];
  }
}

lemma removeMedicine_ensures(m: Medicines, medId: string, by_: MedActor)
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> alwaysEveryMedicineIsWellFormed(removeMedicine(m, medId, by_)))
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> alwaysDrugLookupStripsPatientIdentity(removeMedicine(m, medId, by_)))
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> alwaysNoDosageModificationOrClinicalDiagnosis(removeMedicine(m, medId, by_)))
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> alwaysOnlyATapRequestsARefill(removeMedicine(m, medId, by_)))
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> alwaysAutoRefillRespectsSevenDayWindowAndSafety(removeMedicine(m, medId, by_)))
  ensures (inv(m) ==> canRemoveMedicine(m, medId, by_) ==> stepRefillAskedOnlyAtSevenDaysOrLess(m, removeMedicine(m, medId, by_)))
{
  if inv(m) && canRemoveMedicine(m, medId, by_) {
    var a := removeMedicine(m, medId, by_);
    RemovalKeepsEveryOtherMedicine(m, medId, by_);
    forall y | y in a.meds
      ensures y in m.meds
      ensures medicineIsSound(y) && refillWasTapped(y) && refillIsSafe(y)
      ensures (y.refillStatus.RefillIdle? || y.refillStatus.RefillCompleted?) || (exists b :: b in m.meds && ((b.medId == y.medId) && (((b.refillStatus.RefillRequested? || b.refillStatus.RefillHumanEscalated?) || b.refillStatus.RefillReady?) || (b.daysSupplyRemaining <= 7))))
    {
    }
    if a.lastDrugLookupQuery != "" {
      var x :| x in m.meds && x.medId != medId && x.rxCui == m.lastDrugLookupQuery;
      assert x in a.meds;
    }
  }
}
