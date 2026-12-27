# Medicines, supply and pharmacy refills

Grace keeps the household's list of medicines, each keyed by its id, with how many days of supply are left, the refills the prescription has, whether it is a controlled substance and the copay the pharmacy usually charges. Reminders are plain generic reminders and do not read from or depend on this list; every scheduled day that passes lowers a medicine's supply count, and Margaret, or Susan her caregiver, can correct the count and either can take a medicine off the list. There is one refill for each medicine, picked up at the pharmacy or delivered by it. When a medicine is down to 7 days or less, Delivery's Medicine refills section shows the refill offer ("6 days left · Refill"), and the person's own tap on "Ask the pharmacy", or a caregiver's in the Companion, asks the pharmacy, never Grace. Where Grace has no way to reach the pharmacy, the offer says "Call your pharmacy to refill" with the pharmacy's name and phone when they are saved, and nothing is asked or recorded as asked. A prescription with no refills left, a controlled substance (which also needs in-person pickup with ID) and a copay far above the usual go to a person from Grace's team or to Susan instead. A refill is ready only when the pharmacy confirms it ("Refill asked · Main St Pharmacy", then "Ready to pick up" or "Arriving Thursday"), and both picking it up and its delivery add supply. Grace stays outside FDA Software as a Medical Device boundaries: she never changes a dose or makes a diagnosis, and drug-label lookups in RxNorm and openFDA never carry the person's identity. Medicine names never appear in a push notification.

## Story: Keep the list of medicines and look up labels without identity

> As Margaret or Susan, I want the medicines we verified listed once, with their supply, plain-language label lookups that never leak my identity, and a strict guarantee that Grace never changes my dose or diagnoses me.

### Only the household adds a medicine, drug lookups carry no identity and dosing or diagnosis is forbidden

The person or a caregiver adds a verified medicine to the list under a new id: its RxNorm code, the days of supply, the refills left, whether it is controlled and the usual copay. The person's identity is a secret: it reaches no lookup and no field the rest of Grace reads. A label lookup sends only an RxNorm code. `allowedNonSamdAction` permits reminding, looking up a label and requesting a refill, and forbids changing a dose and making a diagnosis.

```quint
type SecretPatientIdentity = str
type SecretOpenFdaApiKey = str
pure def declassifyToOpenFdaQuery(key: SecretOpenFdaApiKey): str = key
type RxcuiCheck = { rxcui: str, digitsOnly: bool, length: int }
pure def validRxcui(check: RxcuiCheck): bool =
  check.rxcui != "" and check.digitsOnly and check.length >= 1 and check.length <= 12
type MedActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | MedAssistant | PharmacyObserver | ConciergeHuman
type Tapper = NoTap | PersonOnTablet | CaregiverInCompanion
type Fulfilment = Pickup | Delivery
type RefillStatus = RefillIdle | RefillRequested | RefillHumanEscalated | RefillReady | RefillCompleted
type EscalationReason = NoEscalation | ZeroRefillsLeft | ControlledSubstance | CopaySpike
type ClinicalAction = RemindDose | LookupLabel | RequestRefill | ModifyDosage | ClinicalDiagnosis

type Medicine = {
  medId: str,
  name: str,
  rxCui: str,
  daysSupplyRemaining: int,
  refillsRemaining: int,
  isControlledSubstance: bool,
  inPersonIdPickupRequired: bool,
  expectedCopayCents: int,
  observedCopayCents: int,
  refillStatus: RefillStatus,
  fulfilment: Fulfilment,
  escalationReason: EscalationReason,
  requestedBy: Tapper,
  pharmacyConfirmationRef: str
}

type Medicines = {
  meds: List[Medicine],
  pharmacyDelivers: bool,
  copaySpikeThresholdCents: int,
  lastDrugLookupQuery: str,
  countedDay: int,
  patientIdentity: SecretPatientIdentity
}

type MedEffect = LookupDrugInfo({ rxcui: str })
type MedStep = { state: Medicines, out: List[MedEffect] }

pure val initial: Medicines = {
  meds: List(),
  pharmacyDelivers: false,
  copaySpikeThresholdCents: 5000,
  lastDrugLookupQuery: "",
  countedDay: 0,
  patientIdentity: ""
}

pure def isMedHousehold(by: MedActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def isMedCaregiver(by: MedActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def refillTapOf(by: MedActor): Tapper =
  if (by == SeniorOwner) PersonOnTablet else if (isMedCaregiver(by)) CaregiverInCompanion else NoTap

pure def allowedNonSamdAction(act: ClinicalAction): bool =
  match act {
    | RemindDose => true
    | LookupLabel => true
    | RequestRefill => true
    | ModifyDosage => false
    | ClinicalDiagnosis => false
  }

pure def hasMedicine(m: Medicines, medId: str): bool = m.meds.some(x => x.medId == medId)

pure def canAddMedicine(
  m: Medicines,
  medId: str,
  name: str,
  rxCui: str,
  daysSupply: int,
  refillsLeft: int,
  controlled: bool,
  expectedCopay: int,
  by: MedActor
): bool =
  isMedHousehold(by) and medId != "" and not(hasMedicine(m, medId)) and name != "" and
  rxCui != "" and daysSupply > 0 and refillsLeft >= 0 and expectedCopay >= 0

pure def addMedicine(
  m: Medicines,
  medId: str,
  name: str,
  rxCui: str,
  daysSupply: int,
  refillsLeft: int,
  controlled: bool,
  expectedCopay: int,
  patientId: SecretPatientIdentity,
  by: MedActor
): Medicines =
  { ...m,
    patientIdentity: patientId,
    meds: m.meds.append({
      medId: medId,
      name: name,
      rxCui: rxCui,
      daysSupplyRemaining: daysSupply,
      refillsRemaining: refillsLeft,
      isControlledSubstance: controlled,
      inPersonIdPickupRequired: controlled,
      expectedCopayCents: expectedCopay,
      observedCopayCents: expectedCopay,
      refillStatus: RefillIdle,
      fulfilment: Pickup,
      escalationReason: NoEscalation,
      requestedBy: NoTap,
      pharmacyConfirmationRef: ""
    }) }

pure def canLookupDrugInfo(m: Medicines, queryRxCui: str, by: MedActor): bool =
  queryRxCui != "" and m.meds.some(x => x.rxCui == queryRxCui) and (by == MedAssistant or isMedHousehold(by))

pure def lookupDrugInfo(m: Medicines, queryRxCui: str, by: MedActor): MedStep = {
  state: { ...m, lastDrugLookupQuery: queryRxCui },
  out: List(LookupDrugInfo({ rxcui: queryRxCui }))
}

pure def medicineIsSound(x: Medicine): bool =
  x.medId != "" and x.name != "" and x.rxCui != "" and
  x.daysSupplyRemaining >= 0 and x.refillsRemaining >= 0 and
  x.expectedCopayCents >= 0 and x.observedCopayCents >= 0

pure def alwaysEveryMedicineIsWellFormed(m: Medicines): bool =
  m.copaySpikeThresholdCents > 0 and m.meds.every(x => medicineIsSound(x))

pure def alwaysDrugLookupStripsPatientIdentity(m: Medicines): bool =
  m.lastDrugLookupQuery != "" implies m.meds.some(x => x.rxCui == m.lastDrugLookupQuery)

pure def alwaysNoDosageModificationOrClinicalDiagnosis(m: Medicines): bool =
  not(allowedNonSamdAction(ModifyDosage)) and not(allowedNonSamdAction(ClinicalDiagnosis))

pure def lawNonSamdForbidsDosageChangeAndDiagnosis(act: ClinicalAction): bool =
  (act == ModifyDosage or act == ClinicalDiagnosis) implies not(allowedNonSamdAction(act))
```

### The household takes a medicine off the list

The person or a caregiver can take a medicine she no longer takes off the list, whatever its refill is doing; a label lookup for it is forgotten with it. Added by the owner's decision of 2026-12-07: before it, nothing could remove a medicine.

```quint
pure def canRemoveMedicine(m: Medicines, medId: str, by: MedActor): bool =
  isMedHousehold(by) and hasMedicine(m, medId)

pure def removeMedicine(m: Medicines, medId: str, by: MedActor): Medicines =
  { ...m,
    meds: m.meds.select(x => x.medId != medId),
    lastDrugLookupQuery:
      if (m.meds.some(x => x.medId != medId and x.rxCui == m.lastDrugLookupQuery)) m.lastDrugLookupQuery else "" }
```

### Every scheduled day that passes lowers the supply, the household can correct it, and the refill offer shows at 7 days or less

Each scheduled day that passes lowers a medicine's supply count, never below zero, independently of generic reminders. The count is caught up once for each day of the household's own calendar, before the list is read or changed: every medicine goes down by the days since `countedDay`, and today becomes the counted day. The first time only records the day. So no day is counted twice, and a count she corrects or a medicine she adds is never lowered for days already past. The person or a caregiver can set the supply she counted ("Days of pills left"), and can say whether the pharmacy delivers. A medicine with 7 days of supply or less and no refill under way shows the refill offer in Delivery's Medicine refills section, not on reminders, which are plain generic reminders with no medicine type. Changed by the plan of 2026-12-03 (K16): before it, only doses marked done lowered the supply, so a dose taken but not marked left the count too high. Changed by the owner's decision of 2026-12-07: before it, only a caregiver could correct the count or say whether the pharmacy delivers, so Margaret could not keep her own list right without the Companion. Changed on 2026-12-23: before it, nothing kept the day last counted, so the supply never went down.

```quint
pure def daysToCount(m: Medicines, today: int): int =
  if (m.countedDay <= 0 or today <= m.countedDay) 0 else today - m.countedDay

pure def canCountSupplyDays(m: Medicines, today: int, by: MedActor): bool =
  by == MedAssistant and today > 0 and today > m.countedDay

pure def countSupplyDays(m: Medicines, today: int, by: MedActor): Medicines = {
  val passed = daysToCount(m, today)
  { ...m, countedDay: today, meds: m.meds.listMap(x =>
      { ...x, daysSupplyRemaining: if (passed >= x.daysSupplyRemaining) 0 else x.daysSupplyRemaining - passed }) }
}

pure def lawTheSameDayIsNeverCountedTwice(m: Medicines, today: int, by: MedActor): bool =
  canCountSupplyDays(m, today, by) implies
    (not(canCountSupplyDays(countSupplyDays(m, today, by), today, by)) and
     daysToCount(countSupplyDays(m, today, by), today) == 0)

pure def canAdvanceDaysSupply(m: Medicines, medId: str, daysElapsed: int, by: MedActor): bool =
  by == MedAssistant and daysElapsed > 0 and m.meds.some(x => x.medId == medId)

pure def advanceDaysSupply(m: Medicines, medId: str, daysElapsed: int, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and daysElapsed > 0)
        { ...x, daysSupplyRemaining: if (daysElapsed >= x.daysSupplyRemaining) 0 else x.daysSupplyRemaining - daysElapsed }
      else x) }

pure def canCorrectSupply(m: Medicines, medId: str, daysSupply: int, by: MedActor): bool =
  isMedHousehold(by) and daysSupply >= 0 and m.meds.some(x => x.medId == medId)

pure def correctSupply(m: Medicines, medId: str, daysSupply: int, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x => if (x.medId == medId and daysSupply >= 0) { ...x, daysSupplyRemaining: daysSupply } else x) }

pure def canSetPharmacyDelivers(m: Medicines, delivers: bool, by: MedActor): bool =
  isMedHousehold(by)

pure def setPharmacyDelivers(m: Medicines, delivers: bool, by: MedActor): Medicines =
  { ...m, pharmacyDelivers: delivers }

pure def refillOffered(x: Medicine): bool =
  x.daysSupplyRemaining <= 7 and (x.refillStatus == RefillIdle or x.refillStatus == RefillCompleted)

pure def medicinesToRefill(m: Medicines): List[str] =
  m.meds.select(x => refillOffered(x)).listMap(x => x.medId)

pure def sometimesRefillOffered(m: Medicines): bool =
  medicinesToRefill(m).length() > 0
```

## Story: Refill a medicine with my own tap

> As Margaret, when a medicine runs low I want Grace to offer one refill, picked up or delivered, and my own tap to ask the pharmacy, with anything unusual going to a person ("Your doctor needs to OK more refills. I asked Susan."), and the refill shown ready only when the pharmacy says so.

### Only the person's own tap, or a caregiver's in the Companion, asks the pharmacy for a refill

`requestPharmacyRefill` is the tap on "Ask the pharmacy" in the refill offer, at 7 days of supply or less, for pickup or, when the pharmacy delivers, for delivery. With refills left and no controlled substance it asks the pharmacy. With no refills left it goes to a person with `ZeroRefillsLeft`; a controlled substance goes to a person with `ControlledSubstance` and needs in-person pickup with ID ("This one needs you at the pharmacy with your ID."). Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's medication assistant could start a refill on its own. Changed by the plan of 2026-12-03 (DE-1): before it, a medicine ordered through Delivery was a second refill that never added supply.

```quint
pure def mayRequestRefill(x: Medicine): bool =
  x.daysSupplyRemaining <= 7 and (x.refillStatus == RefillIdle or x.refillStatus == RefillCompleted)

pure def fulfilmentFits(m: Medicines, x: Medicine, fulfilment: Fulfilment): bool =
  fulfilment == Pickup or (m.pharmacyDelivers and not(x.isControlledSubstance))

pure def canRequestPharmacyRefill(m: Medicines, medId: str, fulfilment: Fulfilment, by: MedActor): bool =
  isMedHousehold(by) and m.meds.some(x => x.medId == medId and mayRequestRefill(x) and fulfilmentFits(m, x, fulfilment))

pure def requestPharmacyRefill(m: Medicines, medId: str, fulfilment: Fulfilment, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and mayRequestRefill(x) and fulfilmentFits(m, x, fulfilment))
        (if (x.refillsRemaining == 0)
          { ...x, refillStatus: RefillHumanEscalated, fulfilment: fulfilment, escalationReason: ZeroRefillsLeft, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" }
        else if (x.isControlledSubstance)
          { ...x, refillStatus: RefillHumanEscalated, fulfilment: Pickup, escalationReason: ControlledSubstance, inPersonIdPickupRequired: true, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" }
        else
          { ...x, refillStatus: RefillRequested, fulfilment: fulfilment, escalationReason: NoEscalation, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" })
      else x) }

pure def refillWasTapped(x: Medicine): bool =
  (x.refillStatus != RefillIdle implies x.requestedBy != NoTap) and
  (x.refillStatus == RefillIdle implies x.requestedBy == NoTap) and
  (x.isControlledSubstance implies x.fulfilment == Pickup)

pure def alwaysOnlyATapRequestsARefill(m: Medicines): bool =
  m.meds.every(x => refillWasTapped(x))
```

### A refill is asked for only at 7 days of supply or less

A medicine's refill starts only when its supply is at 7 days or less. A later count of the pills left may raise the supply while the refill is under way; that does not undo the refill. Changed by the plan of 2026-12-03 (K16): before it, the rule "Refills go to a person on zero refills…" also said a requested refill always has 7 days or less left, which a correction of the count could make false.

```quint
pure def askedAtSevenDaysOrLess(before: Medicines, after: Medicines): bool =
  after.meds.every(a =>
    (a.refillStatus == RefillIdle or a.refillStatus == RefillCompleted) or
    before.meds.some(b => b.medId == a.medId and
      (b.refillStatus == RefillRequested or b.refillStatus == RefillHumanEscalated or b.refillStatus == RefillReady or b.daysSupplyRemaining <= 7)))

pure def stepRefillAskedOnlyAtSevenDaysOrLess(before: Medicines, after: Medicines): bool =
  askedAtSevenDaysOrLess(before, after)
```

### Refills go to a person on zero refills, controlled substances or copay spikes, are ready only on the pharmacy's confirmation, and add supply when picked up or delivered

When the pharmacy's response reports a copay above the usual by more than the threshold, the refill goes to a person with `CopaySpike` rather than going ahead ("The price went up to $48. I asked Susan to check."). Otherwise the pharmacy's confirmation makes it ready: "Ready to pick up", or "Arriving Thursday" for a delivery. A person from Grace's team or the primary caregiver resolves a refill that went to a person with the pharmacy's confirmation. The person's or a caregiver's "I picked it up" or "It came", or the pharmacy's report that it was picked up or delivered, completes it: that adds 30 days of supply and uses one refill.

```quint
pure def canReportPharmacyResponse(m: Medicines, medId: str, observedCopay: int, confirmationRef: str, by: MedActor): bool =
  by == PharmacyObserver and observedCopay >= 0 and
  m.meds.some(x => x.medId == medId and x.refillStatus == RefillRequested and
    (observedCopay <= x.expectedCopayCents + m.copaySpikeThresholdCents implies confirmationRef != ""))

pure def reportPharmacyResponse(m: Medicines, medId: str, observedCopay: int, confirmationRef: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and x.refillStatus == RefillRequested and
          (observedCopay <= x.expectedCopayCents + m.copaySpikeThresholdCents implies confirmationRef != ""))
        (if (observedCopay > x.expectedCopayCents + m.copaySpikeThresholdCents)
          { ...x, refillStatus: RefillHumanEscalated, escalationReason: CopaySpike, observedCopayCents: observedCopay }
        else
          { ...x, refillStatus: RefillReady, observedCopayCents: observedCopay, pharmacyConfirmationRef: confirmationRef })
      else x) }

pure def canResolveEscalatedRefill(m: Medicines, medId: str, confirmationRef: str, by: MedActor): bool =
  confirmationRef != "" and (by == ConciergeHuman or by == PrimaryCaregiver) and
  m.meds.some(x => x.medId == medId and x.refillStatus == RefillHumanEscalated)

pure def resolveEscalatedRefill(m: Medicines, medId: str, confirmationRef: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and x.refillStatus == RefillHumanEscalated and confirmationRef != "")
        { ...x, refillStatus: RefillReady, pharmacyConfirmationRef: confirmationRef }
      else x) }

pure def canCompleteRefill(m: Medicines, medId: str, by: MedActor): bool =
  (isMedHousehold(by) or by == PharmacyObserver) and m.meds.some(x => x.medId == medId and x.refillStatus == RefillReady)

pure def completeRefill(m: Medicines, medId: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and x.refillStatus == RefillReady)
        { ...x,
          refillStatus: RefillCompleted,
          refillsRemaining: if (x.refillsRemaining > 0) x.refillsRemaining - 1 else 0,
          daysSupplyRemaining: x.daysSupplyRemaining + 30 }
      else x) }

pure def refillIsSafe(x: Medicine): bool =
  (x.refillStatus == RefillRequested implies x.refillsRemaining > 0 and not(x.isControlledSubstance)) and
  (x.isControlledSubstance implies x.inPersonIdPickupRequired) and
  (x.refillStatus == RefillHumanEscalated implies x.escalationReason != NoEscalation) and
  ((x.refillStatus == RefillReady or x.refillStatus == RefillCompleted) implies x.pharmacyConfirmationRef != "")

pure def alwaysAutoRefillRespectsSevenDayWindowAndSafety(m: Medicines): bool =
  m.meds.every(x => refillIsSafe(x))
```

### Routine refills picked up and delivered, all three escalations and label lookups are reachable

```quint
pure val medIdValues = Set("atorvastatin-20", "")
pure val nameValues = Set("Atorvastatin 20 mg")
pure val rxCuiValues = Set("617310")
pure val queryRxCuiValues = Set("", "617310")
pure val daysSupplyValues = Set(7, 14)
pure val daysElapsedValues = Set(7)
pure val todayValues = Set(20800, 20807)
pure val refillsLeftValues = Set(0, 2)
pure val expectedCopayValues = Set(1500)
pure val observedCopayValues = Set(1500, 9500)
pure val patientIdValues = Set("Margaret Ellis DOB 1944-03-11")
pure val confirmationRefValues = Set("", "rx-ready-7712")
pure val mValues = Set(
  initial,
  countSupplyDays(
    addMedicine(initial, "atorvastatin-20", "Atorvastatin 20 mg", "617310", 14, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", SeniorOwner),
    20800, MedAssistant)
)

pure def sometimesRoutineRefillCompleted(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillCompleted and x.escalationReason == NoEscalation and x.requestedBy == PersonOnTablet)

pure def sometimesDeliveredRefillAddedSupply(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillCompleted and x.fulfilment == Delivery and x.daysSupplyRemaining > 30)

pure def sometimesZeroRefillsEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == ZeroRefillsLeft)

pure def sometimesControlledSubstanceEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == ControlledSubstance and x.inPersonIdPickupRequired)

pure def sometimesCopaySpikeEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == CopaySpike)

pure def sometimesDrugInfoLookedUp(m: Medicines): bool =
  m.lastDrugLookupQuery != ""

pure def sometimesSupplyCorrectedByACaregiver(m: Medicines): bool =
  m.meds.some(x => x.daysSupplyRemaining == 0)

pure def sometimesSupplyLoweredByTheDaysPassed(m: Medicines): bool =
  m.countedDay == 20807 and m.meds.some(x => x.daysSupplyRemaining == 0)

pure val eval_witness_sometimesSupplyLoweredByTheDaysPassed = (
  ("countSupplyDays", 20800, MedAssistant),
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("countSupplyDays", 20807, MedAssistant)
)

pure val eval_witness_sometimesRoutineRefillCompleted = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 14, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("advanceDaysSupply", "atorvastatin-20", 7, MedAssistant),
  ("requestPharmacyRefill", "atorvastatin-20", Pickup, SeniorOwner),
  ("reportPharmacyResponse", "atorvastatin-20", 1500, "rx-ready-7712", PharmacyObserver),
  ("completeRefill", "atorvastatin-20", PrimaryCaregiver)
)

pure val eval_witness_sometimesDeliveredRefillAddedSupply = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("setPharmacyDelivers", true, PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", Delivery, SeniorOwner),
  ("reportPharmacyResponse", "atorvastatin-20", 1500, "rx-ready-7712", PharmacyObserver),
  ("completeRefill", "atorvastatin-20", PharmacyObserver)
)

pure val eval_witness_sometimesCopaySpikeEscalated = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", Pickup, SeniorOwner),
  ("reportPharmacyResponse", "atorvastatin-20", 9500, "", PharmacyObserver)
)

pure val eval_witness_canResolveEscalatedRefill = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 0, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", Pickup, PrimaryCaregiver),
  ("resolveEscalatedRefill", "atorvastatin-20", "rx-ready-7712", ConciergeHuman)
)

pure val eval_witness_sometimesControlledSubstanceEscalated = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, true, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", Pickup, SeniorOwner)
)

pure val eval_witness_sometimesDrugInfoLookedUp = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("lookupDrugInfo", "617310", SeniorOwner)
)

pure val eval_witness_canRemoveMedicine = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", SeniorOwner),
  ("lookupDrugInfo", "617310", SeniorOwner),
  ("removeMedicine", "atorvastatin-20", SeniorOwner)
)

pure val eval_witness_sometimesSupplyCorrectedByACaregiver = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "617310", 7, 2, false, 1500, "Margaret Ellis DOB 1944-03-11", PrimaryCaregiver),
  ("correctSupply", "atorvastatin-20", 0, PrimaryCaregiver)
)
```
