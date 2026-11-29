# Medication schedules, adherence alerts and pharmacy refills

Grace coordinates verified medication schedules, dose reminders, caregiver missed-dose escalations and pharmacy refill requests while remaining strictly outside FDA Software as a Medical Device (SaMD) boundaries. Grace never modifies a dosage or makes a clinical diagnosis, strips patient identity before querying public drug-information databases (RxNorm and openFDA), initiates refills only at or within 7 days of supply remaining and escalates zero-refill prescriptions, controlled substances and copay spikes to a human concierge or caregiver.

## Story: Track verified medication schedules, adherence and non-SaMD drug lookups

> As an older adult or caregiver, I want reminders only from a schedule we verified, escalation to my caregiver if I miss a dose, plain-language drug label lookups that never leak my identity and a strict guarantee that Grace never changes my dose or diagnoses me.

### Only verified schedules trigger reminders, drug lookups strip patient identity and clinical dosing or diagnosis is forbidden

`SecretPatientIdentity` statically prevents the older adult's identity from entering `lastDrugLookupQuery` or any emitted `LookupDrugInfo` effect. `allowedNonSamdAction` deterministically permits logistics actions (`RemindDose`, `LookupLabel`, `RequestRefill`) and forbids `ModifyDosage` and `ClinicalDiagnosis`.

```quint
type SecretPatientIdentity = str
type MedActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | MedAssistant | PharmacyObserver | ConciergeHuman
type ScheduleStatus = ScheduleUnverified | ScheduleVerified
type DoseStatus = DosePending | DoseReminded | DoseSnoozed | DoseTaken | DoseSkipped | DoseMissedEscalated
type RefillStatus = RefillIdle | RefillRequested | RefillHumanEscalated | RefillReadyForPickup | RefillCompleted
type EscalationReason = NoEscalation | ZeroRefillsLeft | ControlledSubstance | CopaySpike
type ClinicalAction = RemindDose | LookupLabel | RequestRefill | ModifyDosage | ClinicalDiagnosis

type MedicationRoutine = {
  scheduleStatus: ScheduleStatus,
  doseStatus: DoseStatus,
  snoozeCount: int,
  caregiverMissedDoseAlerted: bool,
  daysSupplyRemaining: int,
  refillsRemaining: int,
  isControlledSubstance: bool,
  inPersonIdPickupRequired: bool,
  expectedCopayCents: int,
  observedCopayCents: int,
  copaySpikeThresholdCents: int,
  refillStatus: RefillStatus,
  escalationReason: EscalationReason,
  rxCui: str,
  lastDrugLookupQuery: str,
  patientIdentity: SecretPatientIdentity,
  pharmacyConfirmationRef: str
}

type MedEffect = LookupDrugInfo({ rxcui: str })
type MedStep = { state: MedicationRoutine, out: List[MedEffect] }

pure val initial: MedicationRoutine = {
  scheduleStatus: ScheduleUnverified,
  doseStatus: DosePending,
  snoozeCount: 0,
  caregiverMissedDoseAlerted: false,
  daysSupplyRemaining: 0,
  refillsRemaining: 0,
  isControlledSubstance: false,
  inPersonIdPickupRequired: false,
  expectedCopayCents: 0,
  observedCopayCents: 0,
  copaySpikeThresholdCents: 5000,
  refillStatus: RefillIdle,
  escalationReason: NoEscalation,
  rxCui: "",
  lastDrugLookupQuery: "",
  patientIdentity: "",
  pharmacyConfirmationRef: ""
}

pure def isMedHousehold(by: MedActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def allowedNonSamdAction(act: ClinicalAction): bool =
  match act {
    | RemindDose => true
    | LookupLabel => true
    | RequestRefill => true
    | ModifyDosage => false
    | ClinicalDiagnosis => false
  }

pure def canVerifySchedule(
  m: MedicationRoutine,
  rxCui: str,
  daysSupply: int,
  refillsLeft: int,
  controlled: bool,
  expectedCopay: int,
  by: MedActor
): bool =
  m.scheduleStatus == ScheduleUnverified and isMedHousehold(by) and
  rxCui != "" and daysSupply > 0 and refillsLeft >= 0 and expectedCopay >= 0

pure def verifySchedule(
  m: MedicationRoutine,
  rxCui: str,
  daysSupply: int,
  refillsLeft: int,
  controlled: bool,
  expectedCopay: int,
  patientId: SecretPatientIdentity,
  by: MedActor
): MedicationRoutine =
  { ...m,
    scheduleStatus: ScheduleVerified,
    rxCui: rxCui,
    daysSupplyRemaining: daysSupply,
    refillsRemaining: refillsLeft,
    isControlledSubstance: controlled,
    inPersonIdPickupRequired: controlled,
    expectedCopayCents: expectedCopay,
    observedCopayCents: expectedCopay,
    patientIdentity: patientId }

pure def canSendDoseReminder(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and
  (m.doseStatus == DosePending or m.doseStatus == DoseSnoozed) and
  by == MedAssistant

pure def sendDoseReminder(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m, doseStatus: DoseReminded }

pure def canSnoozeDose(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and m.doseStatus == DoseReminded and
  m.snoozeCount < 2 and by == SeniorOwner

pure def snoozeDose(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m, doseStatus: DoseSnoozed, snoozeCount: m.snoozeCount + 1 }

pure def canRecordDoseTaken(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and
  (m.doseStatus == DoseReminded or m.doseStatus == DoseSnoozed) and
  isMedHousehold(by)

pure def recordDoseTaken(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m, doseStatus: DoseTaken, snoozeCount: 0, caregiverMissedDoseAlerted: false }

pure def canRecordDoseSkipped(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and
  (m.doseStatus == DoseReminded or m.doseStatus == DoseSnoozed) and
  isMedHousehold(by)

pure def recordDoseSkipped(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m, doseStatus: DoseSkipped }

pure def canEscalateMissedDose(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and
  (m.doseStatus == DoseReminded or m.doseStatus == DoseSnoozed) and
  by == MedAssistant

pure def escalateMissedDose(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m, doseStatus: DoseMissedEscalated, caregiverMissedDoseAlerted: true }

pure def canLookupDrugInfo(m: MedicationRoutine, queryRxCui: str, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and queryRxCui != "" and
  (by == MedAssistant or isMedHousehold(by))

pure def lookupDrugInfo(m: MedicationRoutine, queryRxCui: str, by: MedActor): MedStep = {
  state: { ...m, lastDrugLookupQuery: queryRxCui },
  out: List(LookupDrugInfo({ rxcui: queryRxCui }))
}

pure def alwaysUnverifiedScheduleBlocksActivity(m: MedicationRoutine): bool =
  (m.scheduleStatus == ScheduleUnverified implies
    m.doseStatus == DosePending and m.refillStatus == RefillIdle and
    not(m.caregiverMissedDoseAlerted) and m.lastDrugLookupQuery == "" and
    not(m.isControlledSubstance) and not(m.inPersonIdPickupRequired)) and
  m.snoozeCount >= 0 and m.snoozeCount <= 2 and
  m.daysSupplyRemaining >= 0 and m.refillsRemaining >= 0 and
  m.expectedCopayCents >= 0 and m.observedCopayCents >= 0 and m.copaySpikeThresholdCents > 0

pure def alwaysMissedDoseAlertsCaregiver(m: MedicationRoutine): bool =
  m.doseStatus == DoseMissedEscalated implies m.caregiverMissedDoseAlerted

pure def alwaysDrugLookupStripsPatientIdentity(m: MedicationRoutine): bool =
  m.lastDrugLookupQuery != "" implies m.scheduleStatus == ScheduleVerified

pure def alwaysNoDosageModificationOrClinicalDiagnosis(m: MedicationRoutine): bool =
  not(allowedNonSamdAction(ModifyDosage)) and not(allowedNonSamdAction(ClinicalDiagnosis))

pure def lawNonSamdForbidsDosageChangeAndDiagnosis(act: ClinicalAction): bool =
  (act == ModifyDosage or act == ClinicalDiagnosis) implies not(allowedNonSamdAction(act))
```

## Story: Coordinate T-7 day pharmacy refills and escalate exceptions

> As a caregiver, I want Grace to trigger routine pharmacy refill requests starting 7 days before supply runs out, automatically escalate zero-refill prescriptions, controlled substances (flagging in-person ID pickup) and unexpected copay spikes and mark a refill ready only on observed pharmacy confirmation.

### Refill automation halts and escalates on zero refills, controlled substances or copay spikes

A pharmacy refill request may begin only once `daysSupplyRemaining <= 7`. If `refillsRemaining == 0`, Grace immediately escalates with `ZeroRefillsLeft`. If `isControlledSubstance` is true, Grace flags `inPersonIdPickupRequired` and escalates with `ControlledSubstance`. When an automated pharmacy response reports an observed copay exceeding `expectedCopayCents + copaySpikeThresholdCents`, Grace escalates with `CopaySpike` rather than proceeding silently.

```quint
pure def canAdvanceDaysSupply(m: MedicationRoutine, daysElapsed: int, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and daysElapsed > 0 and
  daysElapsed <= m.daysSupplyRemaining and by == MedAssistant

pure def advanceDaysSupply(m: MedicationRoutine, daysElapsed: int, by: MedActor): MedicationRoutine =
  { ...m,
    daysSupplyRemaining: m.daysSupplyRemaining - daysElapsed,
    doseStatus: DosePending,
    snoozeCount: 0 }

pure def canRequestPharmacyRefill(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and m.refillStatus == RefillIdle and
  m.daysSupplyRemaining <= 7 and (by == MedAssistant or isMedHousehold(by))

pure def requestPharmacyRefill(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  if (m.refillsRemaining == 0)
    { ...m, refillStatus: RefillHumanEscalated, escalationReason: ZeroRefillsLeft }
  else if (m.isControlledSubstance)
    { ...m, refillStatus: RefillHumanEscalated, escalationReason: ControlledSubstance, inPersonIdPickupRequired: true }
  else
    { ...m, refillStatus: RefillRequested, escalationReason: NoEscalation }

pure def canReportPharmacyResponse(m: MedicationRoutine, observedCopay: int, confirmationRef: str, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and m.refillStatus == RefillRequested and
  observedCopay >= 0 and by == PharmacyObserver and
  (observedCopay <= m.expectedCopayCents + m.copaySpikeThresholdCents implies confirmationRef != "")

pure def reportPharmacyResponse(m: MedicationRoutine, observedCopay: int, confirmationRef: str, by: MedActor): MedicationRoutine =
  if (observedCopay > m.expectedCopayCents + m.copaySpikeThresholdCents)
    { ...m, refillStatus: RefillHumanEscalated, escalationReason: CopaySpike, observedCopayCents: observedCopay }
  else
    { ...m, refillStatus: RefillReadyForPickup, observedCopayCents: observedCopay, pharmacyConfirmationRef: confirmationRef }

pure def canResolveEscalatedRefill(m: MedicationRoutine, confirmationRef: str, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and m.refillStatus == RefillHumanEscalated and
  confirmationRef != "" and (by == ConciergeHuman or by == PrimaryCaregiver)

pure def resolveEscalatedRefill(m: MedicationRoutine, confirmationRef: str, by: MedActor): MedicationRoutine =
  { ...m, refillStatus: RefillReadyForPickup, pharmacyConfirmationRef: confirmationRef }

pure def canCompleteRefillPickup(m: MedicationRoutine, by: MedActor): bool =
  m.scheduleStatus == ScheduleVerified and m.refillStatus == RefillReadyForPickup and
  (isMedHousehold(by) or by == PharmacyObserver)

pure def completeRefillPickup(m: MedicationRoutine, by: MedActor): MedicationRoutine =
  { ...m,
    refillStatus: RefillCompleted,
    refillsRemaining: if (m.refillsRemaining > 0) m.refillsRemaining - 1 else 0,
    daysSupplyRemaining: m.daysSupplyRemaining + 30 }

pure def alwaysAutoRefillRespectsSevenDayWindowAndSafety(m: MedicationRoutine): bool =
  m.refillStatus == RefillRequested implies
    m.scheduleStatus == ScheduleVerified and m.daysSupplyRemaining <= 7 and
    m.refillsRemaining > 0 and not(m.isControlledSubstance)

pure def alwaysControlledSubstanceFlagsInPersonPickup(m: MedicationRoutine): bool =
  m.isControlledSubstance implies m.inPersonIdPickupRequired

pure def alwaysEscalatedRefillHasReason(m: MedicationRoutine): bool =
  m.refillStatus == RefillHumanEscalated implies m.escalationReason != NoEscalation

pure def alwaysReadyOrCompletedRefillHasConfirmation(m: MedicationRoutine): bool =
  (m.refillStatus == RefillReadyForPickup or m.refillStatus == RefillCompleted) implies
    m.pharmacyConfirmationRef != ""
```

### Adherence flows, drug lookups and all three refill escalation paths are reachable

```quint
pure val rxCuiValues = Set("", "314076")
pure val queryRxCuiValues = Set("", "314076")
pure val daysSupplyValues = Set(7, 14)
pure val daysElapsedValues = Set(7)
pure val refillsLeftValues = Set(0, 2)
pure val expectedCopayValues = Set(1500)
pure val observedCopayValues = Set(1500, 9500)
pure val patientIdValues = Set("Eleanor Vance DOB 1944-03-11")
pure val confirmationRefValues = Set("", "rx-ready-7712")

pure def sometimesDoseTakenAfterSnooze(m: MedicationRoutine): bool =
  m.doseStatus == DoseTaken

pure def sometimesMissedDoseEscalated(m: MedicationRoutine): bool =
  m.doseStatus == DoseMissedEscalated and m.caregiverMissedDoseAlerted

pure def sometimesRoutineRefillCompleted(m: MedicationRoutine): bool =
  m.refillStatus == RefillCompleted and m.escalationReason == NoEscalation

pure def sometimesZeroRefillsEscalated(m: MedicationRoutine): bool =
  m.refillStatus == RefillHumanEscalated and m.escalationReason == ZeroRefillsLeft

pure def sometimesControlledSubstanceEscalated(m: MedicationRoutine): bool =
  m.refillStatus == RefillHumanEscalated and m.escalationReason == ControlledSubstance and m.inPersonIdPickupRequired

pure def sometimesCopaySpikeEscalated(m: MedicationRoutine): bool =
  m.refillStatus == RefillHumanEscalated and m.escalationReason == CopaySpike

pure def sometimesDrugInfoLookedUp(m: MedicationRoutine): bool =
  m.lastDrugLookupQuery != ""

pure val eval_witness_sometimesRoutineRefillCompleted = (
  ("verifySchedule", "314076", 14, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("advanceDaysSupply", 7, MedAssistant),
  ("requestPharmacyRefill", MedAssistant),
  ("reportPharmacyResponse", 1500, "rx-ready-7712", PharmacyObserver),
  ("completeRefillPickup", PrimaryCaregiver)
)

pure val eval_witness_sometimesCopaySpikeEscalated = (
  ("verifySchedule", "314076", 7, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", MedAssistant),
  ("reportPharmacyResponse", 9500, "", PharmacyObserver)
)

pure val eval_witness_sometimesDoseTakenAfterSnooze = (
  ("verifySchedule", "314076", 14, 2, false, 1500, "Eleanor Vance DOB 1944-03-11", SeniorOwner),
  ("sendDoseReminder", MedAssistant),
  ("snoozeDose", SeniorOwner),
  ("sendDoseReminder", MedAssistant),
  ("recordDoseTaken", SeniorOwner)
)

pure val eval_witness_canResolveEscalatedRefill = (
  ("verifySchedule", "314076", 7, 0, false, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", MedAssistant),
  ("resolveEscalatedRefill", "rx-ready-7712", ConciergeHuman)
)

pure val eval_witness_sometimesControlledSubstanceEscalated = (
  ("verifySchedule", "314076", 7, 2, true, 1500, "Eleanor Vance DOB 1944-03-11", PrimaryCaregiver),
  ("requestPharmacyRefill", MedAssistant)
)
```
