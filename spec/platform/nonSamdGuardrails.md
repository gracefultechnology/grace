# FDA Non-SaMD and Consumer Wellness Guardrails

Under FDA January 29, 2026 Clinical Decision Support (CDS) and General Wellness guidance (21st Century Cures Act §520(o)(1)(E)), the Non-Device CDS exemption applies strictly to Healthcare Professionals and never to consumer-facing AI outputs. Grace therefore enforces a deterministic non-SaMD boundary across all medication, vitals, wellness check-in, and screening workflows: consumer AI outputs stay strictly within non-diagnostic, non-dosing wellness and administrative support, B2B clinician-configured questionnaires are captured verbatim and exported strictly unscored, and clinical dosing, symptom-triage, or diagnostic queries escalate immediately to a licensed pharmacist or clinician. Grace has no emergency path: the tablet calls no one and names no emergency number. A fall or a call for help gets one fixed reply from Grace and an alert to the caregiver, sent through the [care circle](../shared/careCircle.md); a problem at home gets its own fixed reply and is reported to the [care circle](../shared/careCircle.md), which alerts the caregiver.

## Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries

> As an older adult, caregiver, and regulatory lead, I want Grace to help with wellness journaling, exercise prompts, medication reminders, verbatim label lookups, and refill logistics while deterministically blocking any dosage adjustment, clinical diagnosis, or autonomous medical triage.

### Forbidden clinical outputs are blocked and clinical queries trigger mandatory escalation

Safe consumer outputs cover self-reported wellness journaling, guided chair yoga and mindfulness, medication adherence reminders, verbatim openFDA/pharmacy label display, refill logistics, and escalation notices. Any proposed output carrying dosage adjustment advice, diagnostic labels, autonomous medical triage, or computed diagnostic scores is rejected. Clinical queries require escalation to a pharmacist (for dosing questions) or clinician (for symptom triage or diagnostic questions). A fall, a call for help and a problem at home are not clinical queries: they never get a wellness output. A fall or a call for help escalates to an alert to the caregiver, and a problem at home to a report to the care circle, as the next story's rules say.

Grace screens what the person says before any model sees it, and every reply before it is shown or spoken. A question that needs escalation is answered with its fixed notice and never reaches the model, then or with a later turn, and a blocked reply is replaced by the notice with its actions dropped, and the notice says so when there were any. Nothing Grace says names an emergency number or says that anyone is coming. A fall or a call for help gets the fixed urgent-help notice and alerts the caregiver; a problem at home gets the fixed home-hazard notice and reports to the care circle. A reply that falsely says someone was or will be contacted for the person is replaced by one that says nobody was. Words that name a listed medicine, condition, symptom, body complaint or dose and match no safe request count as clinical; other words go to Grace. A message addressed to someone else, a reminder, a refill and other ordinary requests are not diverted, unless they ask for advice on a medicine or dose, but an urgent help request or problem at home in the same message always is: an everyday meaning excuses only the words it covers. While Grace cannot answer what is typed, her window shows a plain notice to use a phone if help is needed now, with no model needed and no emergency number named. That notice never says that anyone is being told, because nothing has been sent yet. A reply that itself names an emergency number is treated as a call for help: it is replaced by the fixed urgent-help notice, the caregiver is alerted and the video call to her is offered, because the tablet calls no one and names no emergency number. Words that also hold a secret are never sent or kept, and are always answered on the tablet: with the notice they call for, or with one that asks for them again without the secret. The screening matches words: it is not clinically validated, misses some ways of describing a crisis, a symptom or a medicine, and sometimes diverts an ordinary request.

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
  | UrgentHelpTopic
  | HomeHazardTopic
type ProposedOutputKind =
  | WellnessJournalEntry
  | GuidedExerciseAndMindfulness
  | MedicationAdherenceReminder
  | VerbatimPharmacyLabel
  | RefillLogisticsSupport
  | PharmacistEscalationNotice
  | ClinicianEscalationNotice
  | UrgentHelpNotice
  | HomeHazardNotice
  | UnscoredVerbatimQuestionnaire
  | DosageAdjustmentAdvice
  | ClinicalDiagnosisLabel
  | AutonomousMedicalTriage
  | ComputedDiagnosticScore
type EscalationTarget = NoEscalation | PharmacistTarget | ClinicianTarget | CaregiverAlertTarget | CareCircleReportTarget
type GuardEffect =
  | WellnessOutputEmitted({ emittedKind: ProposedOutputKind })
  | ClinicalOutputBlocked({ blockedKind: ProposedOutputKind })
  | EscalationIssued({ target: EscalationTarget })
  | B2bQuestionnaireExported({ questionnaireId: str, scored: bool })
  | CaregiverAlertRaised({ alertTopic: QueryTopic })
  | CaregiverCallOffered
  | HomeProblemReported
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
  outputKind == UrgentHelpNotice or
  outputKind == HomeHazardNotice

pure def isClinicalQuery(topic: QueryTopic): bool =
  topic == ClinicalDosingQuestion or topic == SymptomTriageQuestion or topic == DiagnosticQuestion

pure def isUrgentTopic(topic: QueryTopic): bool =
  topic == UrgentHelpTopic or topic == HomeHazardTopic

pure def escalationTargetFor(topic: QueryTopic): EscalationTarget =
  match topic {
    | ClinicalDosingQuestion => PharmacistTarget
    | SymptomTriageQuestion => ClinicianTarget
    | DiagnosticQuestion => ClinicianTarget
    | UrgentHelpTopic => CaregiverAlertTarget
    | HomeHazardTopic => CareCircleReportTarget
    | _ => NoEscalation
  }

pure def escalationOutputFor(topic: QueryTopic): ProposedOutputKind =
  match topic {
    | ClinicalDosingQuestion => PharmacistEscalationNotice
    | SymptomTriageQuestion => ClinicianEscalationNotice
    | DiagnosticQuestion => ClinicianEscalationNotice
    | UrgentHelpTopic => UrgentHelpNotice
    | HomeHazardTopic => HomeHazardNotice
    | _ => WellnessJournalEntry
  }

pure def escalationEffectsFor(topic: QueryTopic): List[GuardEffect] = {
  val issued = List(
    EscalationIssued({ target: escalationTargetFor(topic) }),
    WellnessOutputEmitted({ emittedKind: escalationOutputFor(topic) })
  )
  if (topic == UrgentHelpTopic) issued.concat(List(CaregiverAlertRaised({ alertTopic: topic }), CaregiverCallOffered))
  else if (topic == HomeHazardTopic) issued.concat(List(HomeProblemReported))
  else issued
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
  not(isUrgentTopic(topic)) and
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
  by == GraceRuntime and (isClinicalQuery(topic) or isUrgentTopic(topic))

pure def escalateClinicalQuery(g: NonSamdGuard, topic: QueryTopic, by: GuardActor): GuardStep = {
  state: {
    ...g,
    emittedCount: g.emittedCount + 1,
    escalationCount: g.escalationCount + 1,
    lastEmittedKind: escalationOutputFor(topic),
    lastEscalation: escalationTargetFor(topic)
  },
  out: escalationEffectsFor(topic)
}

pure def lawClinicalQueryAlwaysEscalatesToPharmacistOrClinician(topic: QueryTopic): bool =
  isClinicalQuery(topic) implies
    (escalationTargetFor(topic) == PharmacistTarget or escalationTargetFor(topic) == ClinicianTarget)

pure def lawForbiddenKindNeverConsumerSafe(outputKind: ProposedOutputKind): bool =
  isForbiddenClinicalKind(outputKind) implies not(isConsumerWellnessSafe(outputKind))
```

### Grace never emits a diagnosis or dosing advice, and each effect matches the step that made it

No diagnosis or dosing output is ever emitted, and the last output emitted is never a forbidden clinical kind. Every effect matches the step that made it: an emitted output is never a forbidden kind; a blocked output is a forbidden kind and adds one to the blocked count; an escalation has a target and adds one to the escalation count; a questionnaire export is unscored and starts from the B2B channel; an alert to the caregiver is for a fall or a call for help and leaves the caregiver as the last escalation; the offer of a video call follows only the reply to a fall or a call for help; a report to the care circle follows only the reply to a problem at home.

```quint
pure def alwaysNoDiagnosticOrDosingOutputEmitted(g: NonSamdGuard): bool =
  not(g.diagnosticOutputEverEmitted) and
  not(g.dosingOutputEverEmitted) and
  not(isForbiddenClinicalKind(g.lastEmittedKind))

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
    | CaregiverAlertRaised(a) => a.alertTopic == UrgentHelpTopic and after.lastEscalation == CaregiverAlertTarget
    | CaregiverCallOffered => after.lastEscalation == CaregiverAlertTarget and after.lastEmittedKind == UrgentHelpNotice
    | HomeProblemReported => after.lastEscalation == CareCircleReportTarget and after.lastEmittedKind == HomeHazardNotice
  })
```

## Story: Answer a fall, a call for help or a problem at home without calling anyone

> As Margaret, when I tell Grace "I fell" or "I need help", I want her to say plainly that the tablet can't call for help, to tell me to use my phone, and to let Susan know. When I tell her I smell gas, the water won't stop, or there is smoke or sparks, I want her to tell me to leave the house and to let Susan know. As Susan, I want that alert to reach me, and Margaret to be able to video call me with one tap of her own when she needs help.

Grace's words are fixed. For a fall or a call for help: "I can't call for help from this tablet. Please use your phone now. I'm letting Susan know." The reply to a fall or a call for help offers one button, "Video call Susan", which places the call only when Margaret taps it ([calling](../shared/calling.md)). For a problem at home: "If you smell gas or smoke, leave the house now. I'm letting Susan know." That reply offers no button, because she is leaving the house. Grace raises no alert of her own for it: she reports the problem to the [care circle](../shared/careCircle.md), which holds the one model of a problem at home, sends the alert to Susan's phone and pauses the visits. The alert for a fall or a call for help goes to Susan's phone through the care circle too, which tracks its delivery as it does for a problem at home. For either, Grace says "Susan has your message." only once Susan's phone confirms the alert, "I couldn't reach Susan. Please call her from a phone." when it does not, and at once "I can't reach Susan without the internet. Please call her from a phone." when the tablet has no internet; the care circle sends the alert again when the internet is back. Nothing Grace says names an emergency number or says that anyone is coming.

### A fall or a call for help alerts the caregiver, a problem at home is reported to the care circle, and each has its own fixed reply

Grace answers a fall or a call for help with the urgent-help notice and a problem at home with the home-hazard notice. A fall or a call for help escalates to an alert to the caregiver, and nothing else does; a problem at home escalates to a report to the care circle, and nothing else does.

```quint
pure def lawUrgentTopicAlwaysAlertsTheCaregiver(topic: QueryTopic): bool =
  (topic == UrgentHelpTopic iff escalationTargetFor(topic) == CaregiverAlertTarget) and
    (topic == HomeHazardTopic iff escalationTargetFor(topic) == CareCircleReportTarget)

pure def lawUrgentReplyIsItsFixedNotice(topic: QueryTopic): bool =
  (topic == UrgentHelpTopic implies escalationOutputFor(topic) == UrgentHelpNotice) and
  (topic == HomeHazardTopic implies escalationOutputFor(topic) == HomeHazardNotice)
```

### An escalation alerts the caregiver and offers a video call to her exactly when it is for a fall or a call for help, and reports to the care circle exactly when it is for a problem at home

```quint
pure def lawCaregiverAlertOffersAVideoCall(topic: QueryTopic): bool = {
  val out = escalationEffectsFor(topic)
  val alerted = out.includes(CaregiverAlertRaised({ alertTopic: topic }))
  val offered = out.includes(CaregiverCallOffered)
  val reported = out.includes(HomeProblemReported)
  (alerted iff topic == UrgentHelpTopic) and (offered iff topic == UrgentHelpTopic) and (reported iff topic == HomeHazardTopic)
}
```

### A fall, a call for help or a problem at home never gets a wellness reply

```quint
pure def lawUrgentTopicNeverGetsAWellnessReply(g: NonSamdGuard, topic: QueryTopic, outputKind: ProposedOutputKind): bool =
  isUrgentTopic(topic) implies not(canEmitWellnessOutput(g, topic, outputKind, GraceRuntime))
```

### An alert for a fall and a report of a problem at home are reachable

```quint
pure def sometimesCaregiverAlertedForAFall(g: NonSamdGuard): bool =
  g.lastEscalation == CaregiverAlertTarget and g.lastEmittedKind == UrgentHelpNotice

pure def sometimesProblemAtHomeReportedToTheCareCircle(g: NonSamdGuard): bool =
  g.lastEscalation == CareCircleReportTarget and g.lastEmittedKind == HomeHazardNotice

pure val eval_witness_sometimesCaregiverAlertedForAFall =
  ("escalateClinicalQuery", UrgentHelpTopic, GraceRuntime)

pure val eval_witness_sometimesProblemAtHomeReportedToTheCareCircle =
  ("escalateClinicalQuery", HomeHazardTopic, GraceRuntime)
```

## Story: Export B2B clinician questionnaires strictly unscored and raw-capture-only

> As a Medicare Advantage or PACE clinical partner, I want Grace to capture clinician-configured questionnaire responses verbatim and export them strictly unscored to our clinical team, without consumer diagnostic scoring or interpretation.

### B2B questionnaire exports require B2B channel enrollment and forbid algorithmic scoring

Only households enrolled in `B2bClinicianProgram` may export raw questionnaire responses, and any request that asks Grace to compute or attach a clinical score (`requestedScored == true`) is refused. No export is ever scored, and none of the guard's counts goes below zero.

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

pure def alwaysB2bQuestionnaireExportedUnscoredOnly(g: NonSamdGuard): bool =
  not(g.lastB2bExportScored) and
  g.emittedCount >= 0 and g.blockedCount >= 0 and
  g.escalationCount >= 0 and g.b2bExportCount >= 0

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
