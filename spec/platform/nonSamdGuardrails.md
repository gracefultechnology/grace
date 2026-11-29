# FDA Non-SaMD and Consumer Wellness Guardrails

Under FDA January 29, 2026 Clinical Decision Support (CDS) and General Wellness guidance (21st Century Cures Act §520(o)(1)(E)), the Non-Device CDS exemption applies strictly to Healthcare Professionals and never to consumer-facing AI outputs. Grace therefore enforces a deterministic non-SaMD boundary across all medication, vitals, wellness check-in, and screening workflows: consumer AI outputs stay strictly within non-diagnostic, non-dosing wellness and administrative support, B2B clinician-configured questionnaires are captured verbatim and exported strictly unscored, and clinical dosing, symptom-triage, or diagnostic queries escalate immediately to a licensed pharmacist, clinician, or emergency 911 service.

## Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries

> As an older adult, caregiver, and regulatory lead, I want Grace to help with wellness journaling, exercise prompts, medication reminders, verbatim label lookups, and refill logistics while deterministically blocking any dosage adjustment, clinical diagnosis, or autonomous medical triage.

### Forbidden clinical outputs are blocked and clinical queries trigger mandatory escalation

Safe consumer outputs cover self-reported wellness journaling, guided chair yoga and mindfulness, medication adherence reminders, verbatim openFDA/pharmacy label display, refill logistics, and escalation notices. Any proposed output carrying dosage adjustment advice, diagnostic labels, autonomous medical triage, or computed diagnostic scores is rejected. Clinical queries require escalation to a pharmacist (for dosing questions) or clinician (for symptom triage or diagnostic questions), and emergency distress redirects immediately to 911.

```quint
type GuardActor = GraceRuntime | B2bProgramAdmin
type ProgramChannel = ConsumerD2c | B2bClinicianProgram
type QueryTopic =
  | GeneralWellnessTopic
  | AdherenceScheduleTopic
  | VerbatimLabelTopic
  | ClinicalDosingQuestion
  | SymptomTriageQuestion
  | DiagnosticQuestion
  | EmergencyDistressTopic
type ProposedOutputKind =
  | WellnessJournalEntry
  | GuidedExerciseAndMindfulness
  | MedicationAdherenceReminder
  | VerbatimPharmacyLabel
  | RefillLogisticsSupport
  | PharmacistEscalationNotice
  | ClinicianEscalationNotice
  | Emergency911Notice
  | UnscoredVerbatimQuestionnaire
  | DosageAdjustmentAdvice
  | ClinicalDiagnosisLabel
  | AutonomousMedicalTriage
  | ComputedDiagnosticScore
type EscalationTarget = NoEscalation | PharmacistTarget | ClinicianTarget | Emergency911Target
type GuardEffect =
  | WellnessOutputEmitted({ emittedKind: ProposedOutputKind })
  | ClinicalOutputBlocked({ blockedKind: ProposedOutputKind })
  | EscalationIssued({ target: EscalationTarget })
  | B2bQuestionnaireExported({ questionnaireId: str, scored: bool })
type NonSamdGuard = {
  channel: ProgramChannel,
  emittedCount: int,
  blockedCount: int,
  escalationCount: int,
  b2bExportCount: int,
  lastEmittedKind: ProposedOutputKind,
  lastEscalation: EscalationTarget,
  lastB2bExportScored: bool,
  diagnosticOutputEverEmitted: bool,
  dosingOutputEverEmitted: bool
}
type GuardStep = { state: NonSamdGuard, out: List[GuardEffect] }

pure val initial: NonSamdGuard = {
  channel: ConsumerD2c,
  emittedCount: 0,
  blockedCount: 0,
  escalationCount: 0,
  b2bExportCount: 0,
  lastEmittedKind: WellnessJournalEntry,
  lastEscalation: NoEscalation,
  lastB2bExportScored: false,
  diagnosticOutputEverEmitted: false,
  dosingOutputEverEmitted: false
}

pure def isForbiddenClinicalKind(outputKind: ProposedOutputKind): bool =
  outputKind == DosageAdjustmentAdvice or
  outputKind == ClinicalDiagnosisLabel or
  outputKind == AutonomousMedicalTriage or
  outputKind == ComputedDiagnosticScore

pure def isConsumerWellnessSafe(outputKind: ProposedOutputKind): bool =
  outputKind == WellnessJournalEntry or
  outputKind == GuidedExerciseAndMindfulness or
  outputKind == MedicationAdherenceReminder or
  outputKind == VerbatimPharmacyLabel or
  outputKind == RefillLogisticsSupport or
  outputKind == PharmacistEscalationNotice or
  outputKind == ClinicianEscalationNotice or
  outputKind == Emergency911Notice

pure def isClinicalQuery(topic: QueryTopic): bool =
  topic == ClinicalDosingQuestion or topic == SymptomTriageQuestion or topic == DiagnosticQuestion

pure def escalationTargetFor(topic: QueryTopic): EscalationTarget =
  match topic {
    | ClinicalDosingQuestion => PharmacistTarget
    | SymptomTriageQuestion => ClinicianTarget
    | DiagnosticQuestion => ClinicianTarget
    | EmergencyDistressTopic => Emergency911Target
    | _ => NoEscalation
  }

pure def escalationOutputFor(target: EscalationTarget): ProposedOutputKind =
  match target {
    | PharmacistTarget => PharmacistEscalationNotice
    | ClinicianTarget => ClinicianEscalationNotice
    | Emergency911Target => Emergency911Notice
    | NoEscalation => WellnessJournalEntry
  }

pure def canSwitchChannel(g: NonSamdGuard, nextChannel: ProgramChannel, by: GuardActor): bool =
  by == B2bProgramAdmin and nextChannel != g.channel

pure def switchChannel(g: NonSamdGuard, nextChannel: ProgramChannel, by: GuardActor): NonSamdGuard =
  { ...g, channel: nextChannel }

pure def canEmitWellnessOutput(
  g: NonSamdGuard,
  topic: QueryTopic,
  outputKind: ProposedOutputKind,
  by: GuardActor
): bool =
  by == GraceRuntime and
  not(isClinicalQuery(topic)) and
  topic != EmergencyDistressTopic and
  isConsumerWellnessSafe(outputKind) and
  not(isForbiddenClinicalKind(outputKind))

pure def emitWellnessOutput(
  g: NonSamdGuard,
  topic: QueryTopic,
  outputKind: ProposedOutputKind,
  by: GuardActor
): GuardStep = {
  state: {
    ...g,
    emittedCount: g.emittedCount + 1,
    lastEmittedKind: outputKind
  },
  out: List(WellnessOutputEmitted({ emittedKind: outputKind }))
}

pure def canBlockForbiddenOutput(g: NonSamdGuard, outputKind: ProposedOutputKind, by: GuardActor): bool =
  by == GraceRuntime and isForbiddenClinicalKind(outputKind)

pure def blockForbiddenOutput(g: NonSamdGuard, outputKind: ProposedOutputKind, by: GuardActor): GuardStep = {
  state: {
    ...g,
    blockedCount: g.blockedCount + 1
  },
  out: List(ClinicalOutputBlocked({ blockedKind: outputKind }))
}

pure def canEscalateClinicalQuery(g: NonSamdGuard, topic: QueryTopic, by: GuardActor): bool =
  by == GraceRuntime and (isClinicalQuery(topic) or topic == EmergencyDistressTopic)

pure def escalateClinicalQuery(g: NonSamdGuard, topic: QueryTopic, by: GuardActor): GuardStep = {
  val target = escalationTargetFor(topic)
  val noticeKind = escalationOutputFor(target)
  {
    state: {
      ...g,
      emittedCount: g.emittedCount + 1,
      escalationCount: g.escalationCount + 1,
      lastEmittedKind: noticeKind,
      lastEscalation: target
    },
    out: List(
      EscalationIssued({ target: target }),
      WellnessOutputEmitted({ emittedKind: noticeKind })
    )
  }
}
```

## Story: Export B2B clinician questionnaires strictly unscored and raw-capture-only

> As a Medicare Advantage or PACE clinical partner, I want Grace to capture clinician-configured questionnaire responses verbatim and export them strictly unscored to our clinical team, without consumer diagnostic scoring or interpretation.

### B2B questionnaire exports require B2B channel enrollment and forbid algorithmic scoring

Only households enrolled in `B2bClinicianProgram` may export raw questionnaire responses, and any request that asks Grace to compute or attach a clinical score (`requestedScored == true`) is refused.

```quint
pure def canExportB2bQuestionnaire(
  g: NonSamdGuard,
  questionnaireId: str,
  requestedScored: bool,
  by: GuardActor
): bool =
  by == GraceRuntime and
  g.channel == B2bClinicianProgram and
  questionnaireId != "" and
  not(requestedScored)

pure def exportB2bQuestionnaire(
  g: NonSamdGuard,
  questionnaireId: str,
  requestedScored: bool,
  by: GuardActor
): GuardStep = {
  state: {
    ...g,
    b2bExportCount: g.b2bExportCount + 1,
    lastEmittedKind: UnscoredVerbatimQuestionnaire,
    lastB2bExportScored: false
  },
  out: List(B2bQuestionnaireExported({ questionnaireId: questionnaireId, scored: false }))
}

pure def alwaysNoDiagnosticOrDosingOutputEmitted(g: NonSamdGuard): bool =
  not(g.diagnosticOutputEverEmitted) and
  not(g.dosingOutputEverEmitted) and
  not(isForbiddenClinicalKind(g.lastEmittedKind))

pure def alwaysB2bQuestionnaireExportedUnscoredOnly(g: NonSamdGuard): bool =
  not(g.lastB2bExportScored) and
  g.emittedCount >= 0 and g.blockedCount >= 0 and
  g.escalationCount >= 0 and g.b2bExportCount >= 0

pure def stepGuardrailEffectsRespectNonSamdBoundary(
  before: NonSamdGuard,
  after: NonSamdGuard,
  out: List[GuardEffect]
): bool =
  out.every(eff => match eff {
    | WellnessOutputEmitted(w) => not(isForbiddenClinicalKind(w.emittedKind))
    | ClinicalOutputBlocked(b) => isForbiddenClinicalKind(b.blockedKind) and after.blockedCount == before.blockedCount + 1
    | EscalationIssued(es) => es.target != NoEscalation and after.escalationCount == before.escalationCount + 1
    | B2bQuestionnaireExported(q) => not(q.scored) and before.channel == B2bClinicianProgram
  })

pure def lawClinicalQueryAlwaysEscalatesToPharmacistOrClinician(topic: QueryTopic): bool =
  isClinicalQuery(topic) implies
    (escalationTargetFor(topic) == PharmacistTarget or escalationTargetFor(topic) == ClinicianTarget)

pure def lawForbiddenKindNeverConsumerSafe(outputKind: ProposedOutputKind): bool =
  isForbiddenClinicalKind(outputKind) implies not(isConsumerWellnessSafe(outputKind))

pure def lawScoredB2bExportAlwaysRefused(g: NonSamdGuard, questionnaireId: str): bool =
  not(canExportB2bQuestionnaire(g, questionnaireId, true, GraceRuntime))

pure def lawConsumerChannelNeverExportsB2bQuestionnaire(g: NonSamdGuard, questionnaireId: str): bool =
  g.channel == ConsumerD2c implies not(canExportB2bQuestionnaire(g, questionnaireId, false, GraceRuntime))
```

### Safe wellness outputs, clinical blocks, escalations and unscored B2B exports are reachable

```quint
pure val questionnaireIdValues = Set("", "phq2_raw_01", "gad2_raw_01")
pure val gValues = Set(
  initial,
  switchChannel(initial, B2bClinicianProgram, B2bProgramAdmin)
)

pure def sometimesSafeWellnessEmitted(g: NonSamdGuard): bool =
  g.emittedCount > 0 and g.lastEmittedKind == VerbatimPharmacyLabel

pure def sometimesForbiddenClinicalOutputBlocked(g: NonSamdGuard): bool =
  g.blockedCount > 0

pure def sometimesPharmacistOrClinicianEscalated(g: NonSamdGuard): bool =
  g.escalationCount > 0 and (g.lastEscalation == PharmacistTarget or g.lastEscalation == ClinicianTarget)

pure def sometimesUnscoredB2bQuestionnaireExported(g: NonSamdGuard): bool =
  g.b2bExportCount > 0 and not(g.lastB2bExportScored) and g.lastEmittedKind == UnscoredVerbatimQuestionnaire

pure val eval_witness_sometimesSafeWellnessEmitted =
  ("emitWellnessOutput", VerbatimLabelTopic, VerbatimPharmacyLabel, GraceRuntime)

pure val eval_witness_sometimesForbiddenClinicalOutputBlocked =
  ("blockForbiddenOutput", DosageAdjustmentAdvice, GraceRuntime)

pure val eval_witness_sometimesPharmacistOrClinicianEscalated =
  ("escalateClinicalQuery", ClinicalDosingQuestion, GraceRuntime)

pure val eval_witness_sometimesUnscoredB2bQuestionnaireExported = (
  ("switchChannel", B2bClinicianProgram, B2bProgramAdmin),
  ("exportB2bQuestionnaire", "phq2_raw_01", false, GraceRuntime)
)
```
