# Medicines, supply and pharmacy refills

Grace keeps the household's list of medicines, each keyed by its id, with how many days of supply are left, the refills the prescription has, whether it is a controlled substance and the copay the pharmacy usually charges. Reminders reads this list for its medicine reminders, and each dose marked done lowers the supply. When a medicine is down to 7 days or less, Grace offers a refill; the person's own tap on the offer, or a caregiver's in the Companion, asks the pharmacy, never Grace. A prescription with no refills left, a controlled substance (which also needs in-person pickup with ID) and a copay far above the usual go to a human concierge or the caregiver instead. A refill is ready only when the pharmacy confirms it. Grace stays outside FDA Software as a Medical Device boundaries: she never changes a dose or makes a diagnosis, and drug-label lookups in RxNorm and openFDA never carry the person's identity.

## Story: Keep the list of medicines and look up labels without identity

> As an older adult or caregiver, I want the medicines we verified listed once, with their supply, plain-language label lookups that never leak my identity, and a strict guarantee that Grace never changes my dose or diagnoses me.

### Only the household adds a medicine, drug lookups carry no identity and dosing or diagnosis is forbidden

The person or a caregiver adds a verified medicine to the list under a new id: its RxNorm code, the days of supply, the refills left, whether it is controlled and the usual copay. The person's identity is a secret: it reaches no lookup and no field the rest of Grace reads. A label lookup sends only an RxNorm code. `allowedNonSamdAction` permits reminding, looking up a label and requesting a refill, and forbids changing a dose and making a diagnosis.

```quint
type SecretPatientIdentity = str
type MedActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | MedAssistant | PharmacyObserver | ConciergeHuman
type RefillTap = NoTap | PersonTap | CaregiverTap
type RefillStatus = RefillIdle | RefillRequested | RefillHumanEscalated | RefillReadyForPickup | RefillCompleted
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
  escalationReason: EscalationReason,
  requestedBy: RefillTap,
  pharmacyConfirmationRef: str
}

type Medicines = {
  meds: List[Medicine],
  copaySpikeThresholdCents: int,
  lastDrugLookupQuery: str,
  patientIdentity: SecretPatientIdentity
}

type MedEffect = LookupDrugInfo({ rxcui: str })
type MedStep = { state: Medicines, out: List[MedEffect] }

pure val initial: Medicines = {
  meds: List(),
  copaySpikeThresholdCents: 5000,
  lastDrugLookupQuery: "",
  patientIdentity: ""
}

pure def isMedHousehold(by: MedActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def refillTapOf(by: MedActor): RefillTap =
  if (by == SeniorOwner) PersonTap else if (by == PrimaryCaregiver or by == CaregiverEditor) CaregiverTap else NoTap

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

### Each dose marked done lowers the supply, and the refill offer shows at 7 days or less

Reminders lowers a medicine's supply as its doses are marked done, never below zero. A medicine with 7 days of supply or less and no refill under way shows the refill offer on its reminder and on the Delivery Medicine tile.

```quint
pure def canAdvanceDaysSupply(m: Medicines, medId: str, daysElapsed: int, by: MedActor): bool =
  by == MedAssistant and daysElapsed > 0 and
  m.meds.some(x => x.medId == medId and daysElapsed <= x.daysSupplyRemaining)

pure def advanceDaysSupply(m: Medicines, medId: str, daysElapsed: int, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and daysElapsed > 0 and daysElapsed <= x.daysSupplyRemaining)
        { ...x, daysSupplyRemaining: x.daysSupplyRemaining - daysElapsed }
      else x) }

pure def refillOffered(x: Medicine): bool =
  x.daysSupplyRemaining <= 7 and (x.refillStatus == RefillIdle or x.refillStatus == RefillCompleted)

pure def medicinesToRefill(m: Medicines): List[str] =
  m.meds.select(x => refillOffered(x)).listMap(x => x.medId)

pure def sometimesRefillOffered(m: Medicines): bool =
  medicinesToRefill(m).length() > 0
```

## Story: Refill a medicine with my own tap

> As an older adult, when a medicine runs low I want Grace to offer a refill and my own tap to ask the pharmacy, with anything unusual going to a person, and the refill shown ready only when the pharmacy says so.

### Only the person's own tap, or a caregiver's in the Companion, asks the pharmacy for a refill

`requestPharmacyRefill` is the tap on the refill offer, at 7 days of supply or less. With refills left and no controlled substance it asks the pharmacy. With no refills left it goes to a human with `ZeroRefillsLeft`; a controlled substance goes to a human with `ControlledSubstance` and needs in-person pickup with ID. Changed by the owner's decision of 2026-11-30 (DEC 21): before it, Grace's medication assistant could start a refill on its own.

```quint
pure def mayRequestRefill(x: Medicine): bool =
  x.daysSupplyRemaining <= 7 and (x.refillStatus == RefillIdle or x.refillStatus == RefillCompleted)

pure def canRequestPharmacyRefill(m: Medicines, medId: str, by: MedActor): bool =
  isMedHousehold(by) and m.meds.some(x => x.medId == medId and mayRequestRefill(x))

pure def requestPharmacyRefill(m: Medicines, medId: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and mayRequestRefill(x))
        (if (x.refillsRemaining == 0)
          { ...x, refillStatus: RefillHumanEscalated, escalationReason: ZeroRefillsLeft, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" }
        else if (x.isControlledSubstance)
          { ...x, refillStatus: RefillHumanEscalated, escalationReason: ControlledSubstance, inPersonIdPickupRequired: true, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" }
        else
          { ...x, refillStatus: RefillRequested, escalationReason: NoEscalation, requestedBy: refillTapOf(by), pharmacyConfirmationRef: "" })
      else x) }

pure def refillWasTapped(x: Medicine): bool =
  (x.refillStatus != RefillIdle implies x.requestedBy != NoTap) and
  (x.refillStatus == RefillIdle implies x.requestedBy == NoTap)

pure def alwaysOnlyATapRequestsARefill(m: Medicines): bool =
  m.meds.every(x => refillWasTapped(x))
```

### Refills escalate on zero refills, controlled substances or copay spikes, and are ready only on the pharmacy's confirmation

When the pharmacy's response reports a copay above the usual by more than the threshold, the refill goes to a human with `CopaySpike` rather than going ahead. Otherwise the pharmacy's confirmation makes it ready for pickup. A human concierge or the primary caregiver resolves an escalated refill with the pharmacy's confirmation. Picking it up adds 30 days of supply and uses one refill.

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
          { ...x, refillStatus: RefillReadyForPickup, observedCopayCents: observedCopay, pharmacyConfirmationRef: confirmationRef })
      else x) }

pure def canResolveEscalatedRefill(m: Medicines, medId: str, confirmationRef: str, by: MedActor): bool =
  confirmationRef != "" and (by == ConciergeHuman or by == PrimaryCaregiver) and
  m.meds.some(x => x.medId == medId and x.refillStatus == RefillHumanEscalated)

pure def resolveEscalatedRefill(m: Medicines, medId: str, confirmationRef: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and x.refillStatus == RefillHumanEscalated and confirmationRef != "")
        { ...x, refillStatus: RefillReadyForPickup, pharmacyConfirmationRef: confirmationRef }
      else x) }

pure def canCompleteRefillPickup(m: Medicines, medId: str, by: MedActor): bool =
  (isMedHousehold(by) or by == PharmacyObserver) and m.meds.some(x => x.medId == medId and x.refillStatus == RefillReadyForPickup)

pure def completeRefillPickup(m: Medicines, medId: str, by: MedActor): Medicines =
  { ...m, meds: m.meds.listMap(x =>
      if (x.medId == medId and x.refillStatus == RefillReadyForPickup)
        { ...x,
          refillStatus: RefillCompleted,
          refillsRemaining: if (x.refillsRemaining > 0) x.refillsRemaining - 1 else 0,
          daysSupplyRemaining: x.daysSupplyRemaining + 30 }
      else x) }

pure def refillIsSafe(x: Medicine): bool =
  (x.refillStatus == RefillRequested implies
    x.daysSupplyRemaining <= 7 and x.refillsRemaining > 0 and not(x.isControlledSubstance)) and
  (x.isControlledSubstance implies x.inPersonIdPickupRequired) and
  (x.refillStatus == RefillHumanEscalated implies x.escalationReason != NoEscalation) and
  ((x.refillStatus == RefillReadyForPickup or x.refillStatus == RefillCompleted) implies x.pharmacyConfirmationRef != "")

pure def alwaysAutoRefillRespectsSevenDayWindowAndSafety(m: Medicines): bool =
  m.meds.every(x => refillIsSafe(x))
```

### Routine refills, all three escalations and label lookups are reachable

```quint
pure val medIdValues = Set("atorvastatin-20", "")
pure val nameValues = Set("Atorvastatin 20 mg")
pure val rxCuiValues = Set("314076")
pure val queryRxCuiValues = Set("", "314076")
pure val daysSupplyValues = Set(7, 14)
pure val daysElapsedValues = Set(7)
pure val refillsLeftValues = Set(0, 2)
pure val expectedCopayValues = Set(1500)
pure val observedCopayValues = Set(1500, 9500)
pure val patientIdValues = Set("Eleanor Vance DOB 1944-03-11")
pure val confirmationRefValues = Set("", "rx-ready-7712")

pure def sometimesRoutineRefillCompleted(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillCompleted and x.escalationReason == NoEscalation and x.requestedBy == PersonTap)

pure def sometimesZeroRefillsEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == ZeroRefillsLeft)

pure def sometimesControlledSubstanceEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == ControlledSubstance and x.inPersonIdPickupRequired)

pure def sometimesCopaySpikeEscalated(m: Medicines): bool =
  m.meds.some(x => x.refillStatus == RefillHumanEscalated and x.escalationReason == CopaySpike)

pure def sometimesDrugInfoLookedUp(m: Medicines): bool =
  m.lastDrugLookupQuery != ""

pure val eval_witness_sometimesRoutineRefillCompleted = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "314076", 14, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("advanceDaysSupply", "atorvastatin-20", 7, MedAssistant),
  ("requestPharmacyRefill", "atorvastatin-20", SeniorOwner),
  ("reportPharmacyResponse", "atorvastatin-20", 1500, "rx-ready-7712", PharmacyObserver),
  ("completeRefillPickup", "atorvastatin-20", PrimaryCaregiver)
)

pure val eval_witness_sometimesCopaySpikeEscalated = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "314076", 7, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", SeniorOwner),
  ("reportPharmacyResponse", "atorvastatin-20", 9500, "", PharmacyObserver)
)

pure val eval_witness_canResolveEscalatedRefill = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "314076", 7, 0, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", PrimaryCaregiver),
  ("resolveEscalatedRefill", "atorvastatin-20", "rx-ready-7712", ConciergeHuman)
)

pure val eval_witness_sometimesControlledSubstanceEscalated = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "314076", 7, 2, true, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", "atorvastatin-20", SeniorOwner)
)

pure val eval_witness_sometimesDrugInfoLookedUp = (
  ("addMedicine", "atorvastatin-20", "Atorvastatin 20 mg", "314076", 7, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("lookupDrugInfo", "314076", SeniorOwner)
)
```
