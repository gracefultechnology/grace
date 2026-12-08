// spec/platform/zoneTwoBoundary.md, "Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist"; spec/platform/zoneTwoBoundary.md, "Only allowlisted non-PHI fields with clean scrubber checks cross into Zone 2"; spec/platform/zoneTwoBoundary.md, "Story: Keep Stripe metadata strictly opaque and fail closed on unlisted fields"
import { Option, Schema } from "effect"
import type { ZoneTwoVendor } from "../gen/platform__zoneTwoBoundary.ts"

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/))

export const StripeProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  planCode: NonBlankText,
})
export type StripeProjection = typeof StripeProjectionSchema.Type

export const PlaidProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
})
export type PlaidProjection = typeof PlaidProjectionSchema.Type

export const InstacartProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  deliveryAddress: NonBlankText,
  itemSkus: Schema.NonEmptyArray(NonBlankText),
})
export type InstacartProjection = typeof InstacartProjectionSchema.Type

export const MealMeProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  deliveryAddress: Schema.optionalKey(NonBlankText),
  storeMenuId: Schema.optionalKey(NonBlankText),
  itemSkus: Schema.optionalKey(Schema.NonEmptyArray(NonBlankText)),
  fulfillmentMode: Schema.optionalKey(Schema.Literals(["Delivery", "Pickup"])),
  deliveryWindow: Schema.optionalKey(NonBlankText),
  tipCents: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  deliveryInstructions: Schema.optionalKey(NonBlankText),
  substitutionPref: Schema.optionalKey(NonBlankText),
  customerOrderId: Schema.optionalKey(NonBlankText),
})
export type MealMeProjection = typeof MealMeProjectionSchema.Type

export const UberGuestProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  deliveryAddress: NonBlankText,
  curbsideMobilityNote: Schema.optionalKey(NonBlankText),
})
export type UberGuestProjection = typeof UberGuestProjectionSchema.Type

export const GooglePlacesProjectionSchema = Schema.Struct({
  placeCategoryQuery: NonBlankText,
})
export type GooglePlacesProjection = typeof GooglePlacesProjectionSchema.Type

export const ApnsFcmProjectionSchema = Schema.Struct({
  eventId: NonBlankText,
  category: NonBlankText,
})
export type ApnsFcmProjection = typeof ApnsFcmProjectionSchema.Type

export type ZoneTwoRefusalReason =
  | "BlockedUnallowlisted"
  | "BlockedPhiDetected"
  | "BlockedEmptyValue"

export type ZoneTwoProjectedPayload =
  | { readonly ok: true; readonly vendor: "StripeVendor"; readonly decision: "DispatchedClean"; readonly payload: StripeProjection }
  | { readonly ok: true; readonly vendor: "PlaidVendor"; readonly decision: "DispatchedClean"; readonly payload: PlaidProjection }
  | { readonly ok: true; readonly vendor: "InstacartVendor"; readonly decision: "DispatchedClean"; readonly payload: InstacartProjection }
  | { readonly ok: true; readonly vendor: "MealMeVendor"; readonly decision: "DispatchedClean"; readonly payload: MealMeProjection }
  | { readonly ok: true; readonly vendor: "UberGuestVendor"; readonly decision: "DispatchedClean"; readonly payload: UberGuestProjection }
  | { readonly ok: true; readonly vendor: "GooglePlacesVendor"; readonly decision: "DispatchedClean"; readonly payload: GooglePlacesProjection }
  | { readonly ok: true; readonly vendor: "ApnsFcmVendor"; readonly decision: "DispatchedClean"; readonly payload: ApnsFcmProjection }
  | { readonly ok: false; readonly vendor: ZoneTwoVendor; readonly decision: ZoneTwoRefusalReason; readonly detail: string }

const ALLOWED_KEYS: Readonly<Record<ZoneTwoVendor, ReadonlySet<string>>> = {
  StripeVendor: new Set(Object.keys(StripeProjectionSchema.fields)),
  PlaidVendor: new Set(Object.keys(PlaidProjectionSchema.fields)),
  InstacartVendor: new Set(Object.keys(InstacartProjectionSchema.fields)),
  MealMeVendor: new Set(Object.keys(MealMeProjectionSchema.fields)),
  UberGuestVendor: new Set(Object.keys(UberGuestProjectionSchema.fields)),
  GooglePlacesVendor: new Set(Object.keys(GooglePlacesProjectionSchema.fields)),
  ApnsFcmVendor: new Set(Object.keys(ApnsFcmProjectionSchema.fields)),
}

const decodeStripeProjection = Schema.decodeUnknownOption(StripeProjectionSchema)
const decodePlaidProjection = Schema.decodeUnknownOption(PlaidProjectionSchema)
const decodeInstacartProjection = Schema.decodeUnknownOption(InstacartProjectionSchema)
const decodeMealMeProjection = Schema.decodeUnknownOption(MealMeProjectionSchema)
const decodeUberGuestProjection = Schema.decodeUnknownOption(UberGuestProjectionSchema)
const decodeGooglePlacesProjection = Schema.decodeUnknownOption(GooglePlacesProjectionSchema)
const decodeApnsFcmProjection = Schema.decodeUnknownOption(ApnsFcmProjectionSchema)

const PHI_KEY_PATTERN = /(?:^|[^a-z])(?:phi|hipaa|dx|rx|rxcui|ndc|icd|mrn|ssn|dob|date of birth|diagnosis|diagnoses|medication|medications|prescription|dosage|symptom|symptoms|clinical|medical|clinic|specialty|doctor|physician|patient|oncology|cardiology|neurology|dementia|alzheimer|condition|allergy|allergies|lab|vitals)(?:$|[^a-z])/i

const CLINICAL_VALUE_PATTERNS: readonly RegExp[] = [
  /\b(?:lisinopril|metformin|warfarin|insulin|atorvastatin|amlodipine|omeprazole|levothyroxine|losartan|gabapentin|hydrochlorothiazide|metoprolol|furosemide|apixaban|eliquis|donepezil|memantine|sertraline|ozempic|semaglutide|oxycodone|morphine|prednisone|albuterol|acetaminophen|ibuprofen|clopidogrel|carvedilol|simvastatin|tamsulosin|amoxicillin)\b/i,
  /\b(?:hypertension|diabetes|dementia|alzheimer|parkinson|cancer|tumor|carcinoma|leukemia|melanoma|chemotherapy|chemo|radiation|stroke|seizure|epilepsy|copd|asthma|arthritis|osteoporosis|pneumonia|sepsis|arrhythmia|afib|atrial fibrillation|heart failure|chf|angina|myocardial|neuropathy|schizophrenia|bipolar|depression|psychosis|delirium|dialysis|renal failure|cirrhosis|hepatitis|biopsy|malignant|metastatic|hospice|palliative|incontinence|uti|infection)\b/i,
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ug|ml|iu|units?)\b/i,
  /\b(?:a1c|hba1c|inr|egfr|spo2|blood pressure|blood sugar|glucose|bp\s+\d{2,3}\/\d{2,3})\b/i,
]

const PHI_VALUE_PATTERNS: readonly RegExp[] = [
  ...CLINICAL_VALUE_PATTERNS,
  /\b(?:oncology|cardiology|neurology|psychiatry|geriatrics|nephrology|endocrinology|pulmonology|rheumatology|hematology|urology|gastroenterology|dermatology|radiology|pathology|memory clinic|memory care|infusion center|cancer center|mental health clinic|rehab clinic|clinic specialty|medical record|clinical note|medical note|health condition)\b/i,
  /\b(?:prescription|medication|dosage|diagnosis|prognosis|rxcui|icd\s*10|mrn|medicare|medicaid|patient id|date of birth|dob)\b/i,
  /\b[A-TV-Z]\d{2}\.\d{1,4}\b/i,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /(?:^|\s)(?:dx|rx|phi)\s+[a-z0-9]/i,
]

const RAW_PHI_PATTERNS: readonly RegExp[] = [
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b[A-TV-Z]\d{2}\.\d{1,4}\b/i,
  /\bbp\s+\d{2,3}\/\d{2,3}\b/i,
  /\b(?:a1c|hba1c|spo2)\b/i,
]

const SECRET_CREDENTIAL_KEY_PATTERN = /(?:^|[^a-z])(?:card\s*pan|card\s*number|cvc|cvv|mealme\s*api\s*key|api\s*key|id\s*token|webhook\s*secret|vault\s*credential|vault\s*password|secret\s*key|access\s*code|gate\s*code)(?:$|[^a-z])/i

const SECRET_CREDENTIAL_VALUE_PATTERNS: readonly RegExp[] = [
  /\b[3-6](?:[ -]?\d){12,18}\b/,
  /(?:^|[^a-z0-9])(?:sk_(?:live|test)_[a-z0-9]{6,}|whsec_[a-z0-9]{6,}|id-token\s*:|mealme[_-]?api[_-]?key|mealme[_-]?webhook[_-]?secret|vault[_-]?credential|bearer\s+[a-z0-9._-]{8,})(?:$|[^a-z0-9])/i,
]

function normalizeTokenText(raw: string): string {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-zA-Z])/g, "$1 $2")
    .replace(/[_:/=-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function containsPhiInUnknown(value: unknown): boolean {
  if (typeof value === "string") return detectPhiLeak(value)
  if (Array.isArray(value)) return value.some((item) => containsPhiInUnknown(item))
  if (isPlainRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      if (PHI_KEY_PATTERN.test(normalizeTokenText(key))) return true
      if (containsPhiInUnknown(entry)) return true
    }
  }
  return false
}

/** @throws {never} */
export function detectSecretCredentialLeak(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed === "") return false
  return SECRET_CREDENTIAL_VALUE_PATTERNS.some((pattern) => pattern.test(trimmed))
}

function containsSecretCredentialInUnknown(value: unknown): boolean {
  if (typeof value === "string") return detectSecretCredentialLeak(value)
  if (Array.isArray(value)) return value.some((item) => containsSecretCredentialInUnknown(item))
  if (isPlainRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      if (SECRET_CREDENTIAL_KEY_PATTERN.test(normalizeTokenText(key))) return true
      if (containsSecretCredentialInUnknown(entry)) return true
    }
  }
  return false
}

function refused(vendor: ZoneTwoVendor, decision: ZoneTwoRefusalReason, detail: string): ZoneTwoProjectedPayload {
  return { ok: false, vendor, decision, detail }
}

/** @throws {never} */
export function mentionsClinicalValue(text: string): boolean {
  return CLINICAL_VALUE_PATTERNS.some((pattern) => pattern.test(text))
}

/** @throws {never} */
export function detectPhiLeak(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed === "") return false
  if (RAW_PHI_PATTERNS.some((pattern) => pattern.test(trimmed))) return true
  const normalized = normalizeTokenText(trimmed)
  return PHI_VALUE_PATTERNS.some((pattern) => pattern.test(normalized))
}

/** @throws {never} */
export function projectForZoneTwo(vendor: ZoneTwoVendor, rawInput: unknown): ZoneTwoProjectedPayload {
  if (!isPlainRecord(rawInput)) {
    return refused(vendor, "BlockedUnallowlisted", "Zone-2 payload must be a plain object")
  }
  const allowlist = ALLOWED_KEYS[vendor]
  const snapshot = Object.create(null) as Record<string, unknown>
  let unallowlistedKey: string | undefined
  for (const key of Object.keys(rawInput)) {
    const value = rawInput[key]
    if (PHI_KEY_PATTERN.test(normalizeTokenText(key)) || containsPhiInUnknown(value)) {
      return refused(vendor, "BlockedPhiDetected", "PHI key or clinical content detected in Zone-2 candidate")
    }
    if (SECRET_CREDENTIAL_KEY_PATTERN.test(normalizeTokenText(key)) || containsSecretCredentialInUnknown(value)) {
      return refused(vendor, "BlockedUnallowlisted", `Secret credential or PAN blocked from ${vendor} Zone-2 payload`)
    }
    if (!allowlist.has(key)) {
      if (unallowlistedKey === undefined) {
        unallowlistedKey = key
      }
      continue
    }
    snapshot[key] = value
  }
  if (unallowlistedKey !== undefined) {
    return refused(vendor, "BlockedUnallowlisted", `Field "${unallowlistedKey}" is not allowlisted for ${vendor}`)
  }
  switch (vendor) {
    case "StripeVendor": {
      const decoded = decodeStripeProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "Stripe projection requires non-blank householdId and planCode")
    }
    case "PlaidVendor": {
      const decoded = decodePlaidProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "Plaid projection requires non-blank householdId")
    }
    case "InstacartVendor": {
      const decoded = decodeInstacartProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "Instacart projection requires non-blank householdId, deliveryAddress, and itemSkus")
    }
    case "MealMeVendor": {
      const decoded = decodeMealMeProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "MealMe projection requires non-blank householdId and valid allowlisted fields")
    }
    case "UberGuestVendor": {
      const decoded = decodeUberGuestProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "Uber Guest projection requires non-blank householdId and deliveryAddress")
    }
    case "GooglePlacesVendor": {
      const decoded = decodeGooglePlacesProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "Google Places projection requires non-blank placeCategoryQuery")
    }
    case "ApnsFcmVendor": {
      const decoded = decodeApnsFcmProjection(snapshot)
      return Option.isSome(decoded)
        ? { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value }
        : refused(vendor, "BlockedEmptyValue", "APNs/FCM projection requires non-blank eventId and category")
    }
    default: {
      const _exhaustive: never = vendor
      return _exhaustive
    }
  }
}
