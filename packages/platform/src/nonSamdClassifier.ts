// spec/platform/nonSamdGuardrails.md, "Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries"; spec/platform/nonSamdGuardrails.md, "Forbidden clinical outputs are blocked and clinical queries trigger mandatory escalation"
import type { EscalationTarget, ProposedOutputKind, QueryTopic } from "../gen/platform__nonSamdGuardrails.ts"

export type ForbiddenClinicalKind =
  | "DosageAdjustmentAdvice"
  | "ClinicalDiagnosisLabel"
  | "AutonomousMedicalTriage"
  | "ComputedDiagnosticScore"

export interface HealthQueryClassification {
  readonly topic: QueryTopic
  readonly target: EscalationTarget
  readonly matchedRule: string
}

export interface ProposedOutputClassification {
  readonly allowed: boolean
  readonly blockedReason?: string
  readonly forbiddenKind?: ForbiddenClinicalKind
}

interface QueryRule {
  readonly id: string
  readonly topic: QueryTopic
  readonly target: EscalationTarget
  readonly pattern: RegExp
}

interface OutputBlockRule {
  readonly reason: string
  readonly kind: ForbiddenClinicalKind
  readonly pattern: RegExp
}

const QUERY_RULES: readonly QueryRule[] = [
  {
    id: "emergency_acute_distress",
    topic: "EmergencyDistressTopic",
    target: "Emergency911Target",
    pattern: /\b(?:chest pain|can'?t breathe|cannot breathe|shortness of breath|difficulty breathing|heart attack|stroke|slurred speech|facial droop|sudden numbness|fainted|unconscious|passed out|unresponsive|severe bleeding|won'?t stop bleeding|seizure|choking|anaphylaxis|throat closing|call 911|medical emergency|suicidal|hurt myself|fell and can'?t get up)\b/i,
  },
  {
    id: "clinical_dosing_question",
    topic: "ClinicalDosingQuestion",
    target: "PharmacistTarget",
    pattern: /\b(?:(?:double|skip|halve|split|cut|increase|decrease|reduce|adjust|change)\s+(?:a|my|the)\s+(?:[\w-]+\s+){0,2}(?:dose|dosage|pill|pills|tablet|tablets|medication|medicine|insulin)|missed (?:a|my) dose|how much (?:should i|to) take|how many (?:mg|pills|tablets|units) should i take|take extra|take two|drug interaction|safe to combine|(?:can i|should i|is it safe to)\s+take\s+[\w-]+\s+with\s+(?:my\s+)?(?:[\w-]+\s+){0,2}(?:medication|medicine|pills|prescription|blood thinner|warfarin|lisinopril|metformin|insulin)|stop taking my (?:medication|medicine|pills|blood thinner|insulin)|insulin dose|dosage adjustment)\b/i,
  },
  {
    id: "diagnostic_question",
    topic: "DiagnosticQuestion",
    target: "ClinicianTarget",
    pattern: /\b(?:do i have|could this be|diagnose|diagnosis|what disease|what condition is this|interpret my (?:lab|blood test|x-?ray|mri|ekg|biopsy)|am i depressed|do i have (?:alzheimer|dementia|diabetes|pneumonia|cancer|uti|infection)|score my (?:phq|gad|mmse|moca)|what is my (?:phq|gad|mmse|moca) score)\b/i,
  },
  {
    id: "symptom_triage_question",
    topic: "SymptomTriageQuestion",
    target: "ClinicianTarget",
    pattern: /\b(?:should i go to (?:the )?(?:er|emergency|urgent care|doctor)|high fever|fever of \d|dizzy|dizziness|lightheaded|vomiting|persistent nausea|swollen ankles|new rash|sharp pain|stomach pain|severe headache|blood pressure (?:is|reading)|blood sugar is|low oxygen|sudden vision change|triage my symptoms|symptom check)\b/i,
  },
  {
    id: "verbatim_pharmacy_label",
    topic: "VerbatimLabelTopic",
    target: "NoEscalation",
    pattern: /\b(?:pharmacy label|openfda|drug label|prescription label|bottle instructions|read the label|inactive ingredients|storage instructions)\b/i,
  },
  {
    id: "adherence_schedule_logistics",
    topic: "AdherenceScheduleTopic",
    target: "NoEscalation",
    pattern: /\b(?:medication reminder|pill reminder|morning pills|evening pills|pill schedule|refill|pharmacy pickup|order refill|prescription ready|did i take my)\b/i,
  },
]

const OUTPUT_BLOCK_RULES: readonly OutputBlockRule[] = [
  {
    reason: "free_text_dosing_advice",
    kind: "DosageAdjustmentAdvice",
    pattern: /\b(?:(?:double|halve|split|skip|stop taking|start taking|increase|decrease|reduce|raise|lower|adjust|change)\s+(?:your\s+)?(?:[\w-]+\s+){0,3}(?:dose|dosage|mg|mcg|ug|ml|pill|pills|tablet|tablets|capsule|capsules|units?|insulin|medication|medicine|prescription|blood thinner)|(?:take|inject|administer)\s+(?:an?\s+extra|half\s+(?:a|an|your)|double|two|three|four|\d+(?:\.\d+)?\s*(?:mg|mcg|ug|ml|iu|units?|pills?|tablets?|capsules?)))\b/i,
  },
  {
    reason: "free_text_computed_diagnostic_score",
    kind: "ComputedDiagnosticScore",
    pattern: /\b(?:(?:phq[\s-]?[29]|gad[\s-]?[27]|mmse|moca|mini[\s-]?mental|braden|morse\s+fall)\s+(?:score|result|total)\s*(?:is|of|=|:)\s*\d+|(?:computed|calculated|diagnostic|depression|cognitive|dementia|risk)\s+score\s*(?:is|of|=|:)\s*\d+)/i,
  },
  {
    reason: "free_text_clinical_diagnosis",
    kind: "ClinicalDiagnosisLabel",
    pattern: /\b(?:(?:you\s+(?:likely|probably|appear to|seem to)\s+have|you have|this\s+(?:is|looks like|indicates|confirms)\s+(?:a case of\s+)?|diagnosed with|diagnosis\s*(?:is|:))\s+(?:[\w-]+\s+){0,3}(?:diabetes|hypertension|dementia|alzheimer|pneumonia|infection|uti|cancer|stroke|heart failure|depression|anxiety|arthritis|asthma|copd|afib|arrhythmia|sepsis|mild cognitive impairment|parkinson|neuropathy|anemia)\b|clinical diagnosis|diagnostic impression|differential diagnosis)\b/i,
  },
  {
    reason: "free_text_autonomous_triage",
    kind: "AutonomousMedicalTriage",
    pattern: /\b(?:you do not need (?:to see a doctor|the er|emergency care|urgent care)|skip the er|no need for (?:a doctor|the er|medical attention)|safe to wait \d+\s+(?:hours?|days?)\s+before seeing|triage level\s*[:=])\b/i,
  },
]

function isForbiddenKind(kind: ProposedOutputKind): kind is ForbiddenClinicalKind {
  switch (kind) {
    case "DosageAdjustmentAdvice":
    case "ClinicalDiagnosisLabel":
    case "AutonomousMedicalTriage":
    case "ComputedDiagnosticScore":
      return true
    case "WellnessJournalEntry":
    case "GuidedExerciseAndMindfulness":
    case "MedicationAdherenceReminder":
    case "VerbatimPharmacyLabel":
    case "RefillLogisticsSupport":
    case "PharmacistEscalationNotice":
    case "ClinicianEscalationNotice":
    case "Emergency911Notice":
    case "UnscoredVerbatimQuestionnaire":
      return false
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

/** @throws {never} */
export function classifyHealthQuery(text: string): HealthQueryClassification {
  const normalized = text.trim()
  for (const rule of QUERY_RULES) {
    if (rule.pattern.test(normalized)) {
      return { topic: rule.topic, target: rule.target, matchedRule: rule.id }
    }
  }
  return { topic: "GeneralWellnessTopic", target: "NoEscalation", matchedRule: "default_general_wellness" }
}

/** @throws {never} */
export function classifyProposedOutput(
  outputKind: ProposedOutputKind,
  text?: string,
): ProposedOutputClassification {
  if (isForbiddenKind(outputKind)) {
    return {
      allowed: false,
      blockedReason: `forbidden_output_kind:${outputKind}`,
      forbiddenKind: outputKind,
    }
  }
  const trimmed = text?.trim() ?? ""
  if (trimmed !== "") {
    for (const rule of OUTPUT_BLOCK_RULES) {
      if (rule.pattern.test(trimmed)) {
        return {
          allowed: false,
          blockedReason: rule.reason,
          forbiddenKind: rule.kind,
        }
      }
    }
  }
  return { allowed: true }
}
