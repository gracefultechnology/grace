import { createHash } from "node:crypto";
import type { EmulatorOptions } from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";

export type AuditCategory = "Phi" | "Vault" | "RemoteControl" | "VoiceCall" | "Auth";
export type AuditResultKind = "AllowAudit" | "DenyAudit" | "ErrorAudit";
export type AuditActor =
  | "AuditSenior"
  | "AuditPrimaryCaregiver"
  | "AuditCaregiver"
  | "AuditConcierge"
  | "AuditEnclaveService";

export type EnclaveActorRole =
  | "SeniorOwner"
  | "PrimaryCaregiver"
  | "CaregiverEditor"
  | "FamilyMember"
  | "CareHelper"
  | "ConciergeAgent";

export type CarePlanMode = "Independent" | "Collaborative" | "ManagedMemorySupport";
export type VaultMode = "SeniorFull" | "SeniorAutofillOnly";
export type AccessLevel = "CallOnly" | "SeeScreen" | "HelpOnScreen";
export type HazardKind = "GasSmell" | "WaterWontStop" | "SmokeOrSparks";
export type AlertConcern = "HomeProblem" | "HelpAsked";
export type MemberStatus = "InvitedMember" | "ActiveMember" | "RevokedMember";
export type DocCategory =
  | "InsuranceCard"
  | "MedicationSchedule"
  | "CareProviderContact"
  | "LegalDirective"
  | "HomeTroubleshootingGuide"
  | "CareRoutineAndLifeStory"
  | "CallAndServiceHistory"
  | "GeneralDocument";
export type DocVisibilityScope = "SeniorAndCaregiver" | "CaregiverOnly";
export type DocStatus = "PendingVerification" | "Verified" | "QuarantinedSecret" | "Archived";
export type ZoneTwoVendor =
  | "StripeVendor"
  | "PlaidVendor"
  | "InstacartVendor"
  | "UberGuestVendor"
  | "GooglePlacesVendor"
  | "ApnsFcmVendor";

export interface EnclaveAuditEntry {
  readonly seq: number;
  readonly householdId: string;
  readonly category: AuditCategory;
  readonly resultKind: AuditResultKind;
  readonly actor: AuditActor;
  readonly actionCode: string;
  readonly timestampIso: string;
  readonly prevHashHex: string;
  readonly entryHashHex: string;
}

export interface EnclaveMerkleBatch {
  readonly batchSeq: number;
  readonly fromSeq: number;
  readonly toSeq: number;
  readonly merkleRootHex: string;
  readonly sealedAtIso: string;
}

export interface EnclaveDocumentRecord {
  readonly documentId: string;
  readonly docCategory: DocCategory;
  versionNumber: number;
  visibilityScope: DocVisibilityScope;
  docStatus: DocStatus;
  quarantineCount: number;
  indexedForRag: boolean;
  agentContextAllowed: boolean;
  externalCallShareable: boolean;
  highSensitivity: boolean;
  stepUpLeaseRemainingMin: number;
  stepUpLeaseUntil: string | null;
  ciphertextHex: string;
  readonly createdAt: string;
}

export interface EnclaveCompanionAreaRecord {
  revision: number;
  data: Readonly<Record<string, unknown>>;
}

export interface EnclaveCirclePerson {
  readonly id: string;
  name: string;
  access: AccessLevel;
  callsHer: string;
  benefitsAccess: boolean;
  companionPaired: boolean;
  photoHash: string;
}

export interface EnclaveCircleMember {
  readonly memberId: string;
  role: EnclaveActorRole;
  status: MemberStatus;
  isVaultExecutor: boolean;
  readonly person: EnclaveCirclePerson;
}

export interface EnclaveInviteRecord {
  readonly code: string;
  readonly tokenHash: string;
  readonly householdId: string;
  readonly memberId: string;
  readonly firstName: string;
  readonly invitedBy: string;
  readonly role: EnclaveActorRole;
  readonly grants: {
    readonly call: boolean;
    readonly screen: boolean;
    readonly help: boolean;
    readonly calendar: boolean;
    readonly alerts: boolean;
  };
  used: boolean;
}

export interface EnclaveVaultRecoveryState {
  escrowed: boolean;
  recoveryPhase: "RecoveryIdle" | "RecoveryPending72h" | "RecoveryVetoed" | "RecoveryCompleted";
  recoveryElapsedHours: number;
  vetoCount: number;
  enclaveShareCiphertextHex: string | null;
  enclaveShareCommitmentHex: string | null;
  executorShareCommitmentHex: string | null;
}

export interface EnclaveVoiceSnapshot {
  phase: "CallIdle" | "Dialing" | "Disclosing" | "ActiveConversation" | "HoldMonitor" | "HumanTransferred" | "VoicemailLeft" | "CallEnded";
  callerIdSource: "NoCallerId" | "SharedAttestedPoolDid" | "SeniorPersonalNumber";
  attestation: "NoAttestation" | "StirShakenA" | "StirShakenB" | "StirShakenC";
  brandedActive: boolean;
  brandedReason: string;
  dedicatedAgentNumberIssued: boolean;
  openingDisclosurePlayed: boolean;
  consent: "ConsentPending" | "ConsentGranted" | "ConsentNotesRefused" | "ConsentAiRefused";
  persistentNotesEnabled: boolean;
  rawAudioRetentionSeconds: number;
  llmActive: boolean;
  holdMinutes: number;
  conferenceBridged: boolean;
  voicemailLeft: boolean;
  voicemailMessage: string;
  inboundRejectedCount: number;
  redialRoutedCount: number;
}

export interface EnclaveVoiceHistoryEntry {
  readonly callSeq: number;
  readonly callRef: string | null;
  readonly state: EnclaveVoiceSnapshot;
}

export interface EnclaveHouseholdState {
  readonly householdId: string;
  readonly ownerHouseholdNum: number;
  hdekStatus: "HdekActive" | "HdekDestroyed";
  hdekVersion: number;
  readonly kmsKeyArn: string;
  retentionDays: number;
  audit: EnclaveAuditEntry[];
  merkleBatches: EnclaveMerkleBatch[];
  vaultEpoch: number;
  circle: {
    carePlan: CarePlanMode;
    vaultMode: VaultMode;
    managedPlanRequested: boolean;
    revision: number;
    pendingProposals: number;
    vetoCount: number;
    seniorPhotoHash: string;
    pendingSeniorPhotoHash: string;
    homeHazard: { readonly kind: HazardKind; readonly open: boolean } | null;
    helpAlert: { readonly status: string; readonly concern: AlertConcern; readonly number?: number } | null;
    members: Record<string, EnclaveCircleMember>;
  };
  calling: Record<string, unknown>;
  benefits: {
    facts: Record<string, unknown>;
    cases: Array<{
      readonly caseId: string;
      readonly programId: string;
      phase: string;
      evidence: string;
      letterSays?: string;
    }>;
    alreadyHas: string[];
    notForMe: string[];
    catalogLoaded: boolean;
    editorAccess: boolean;
    today: number;
  };
  vaultEnvelopes: Record<string, Record<string, unknown>>;
  vaultRecovery: EnclaveVaultRecoveryState;
  documents: Record<string, EnclaveDocumentRecord>;
  conciergeTasks: Record<string, Record<string, unknown>>;
  conciergeVoice: {
    currentCall: EnclaveVoiceSnapshot;
    callSeq: number | null;
    callRef: string | null;
    history: EnclaveVoiceHistoryEntry[];
  };
  conciergeVerticals: Record<string, Record<string, unknown>>;
  companion: Record<string, EnclaveCompanionAreaRecord>;
  zoneTwoStats: {
    dispatchedCount: number;
    blockedCount: number;
    stripeSentCount: number;
    pushSentCount: number;
    lastDecision: string;
    lastSentVendor: string;
    lastSentField: string;
    lastSentValue: string;
  };
  carrierInboundRejected: number;
}

export interface GraceEnclaveEmulatorState {
  households: Record<string, EnclaveHouseholdState>;
  invitesByTokenHash: Record<string, EnclaveInviteRecord>;
  requestCount: number;
}

export interface GraceEnclaveEmulatorOptions extends EmulatorOptions {
  readonly graceCloudOrigin?: string;
  readonly carrierWebhookSecret?: string;
  readonly enclaveSystemSecret?: string;
  readonly allowedOrigins?: readonly string[];
  readonly kmsEndpointUrl?: string;
  readonly kmsApiKey?: string;
  readonly s3EndpointUrl?: string;
  readonly s3ApiKey?: string;
  readonly s3PhiBucket?: string;
  readonly uberHealthOrigin?: string;
  readonly lyftHealthcareOrigin?: string;
  readonly groceryOrigin?: string;
  readonly checkbookPlaidOrigin?: string;
  readonly rxnormOpenfdaOrigin?: string;
  readonly googlePlacesOrigin?: string;
  readonly telnyxOrigin?: string;
  readonly livekitOrigin?: string;
  readonly allowedStaticTokens?: Readonly<Record<string, { readonly id: string; readonly email: string; readonly role?: EnclaveActorRole }>>;
}

export interface EnclaveSessionInfo {
  readonly accountId: string;
  readonly email: string;
  readonly role: EnclaveActorRole;
}

export const GENESIS_AUDIT_HASH_HEX = "0".repeat(64);
export const MIN_WORM_RETENTION_DAYS = 2192;
export const RECOVERY_DELAY_HOURS = 72;

export const ZONE_ONE_BAA_ENDPOINTS = [
  "AwsRdsPostgres",
  "AwsS3KmsCmek",
  "AwsBedrockZdr",
  "AwsSesAuth",
  "TelnyxBaaSip",
  "LiveKitBaaSfu",
  "DirectHipaaVoiceRelay",
] as const;

export const ZONE_ONE_BAA_SET: ReadonlySet<string> = new Set(ZONE_ONE_BAA_ENDPOINTS);

export const KNOWN_CLOUD_ENDPOINTS: ReadonlySet<string> = new Set([
  ...ZONE_ONE_BAA_ENDPOINTS,
  "CloudflareOrangeProxy",
  "RailwayProDb",
  "CloudflareWorkersAi",
  "NonBaaCartesia",
  "ZoneTwoVendorEndpoint",
  "BlooioSms",
]);

export const AUDIT_CATEGORIES: ReadonlySet<AuditCategory> = new Set([
  "Phi",
  "Vault",
  "RemoteControl",
  "VoiceCall",
  "Auth",
]);

export const AUDIT_RESULT_KINDS: ReadonlySet<AuditResultKind> = new Set([
  "AllowAudit",
  "DenyAudit",
  "ErrorAudit",
]);

export const FORBIDDEN_VAULT_KEYS: ReadonlySet<string> = new Set([
  "plaintext",
  "plaintextsecret",
  "password",
  "passphrase",
  "passcode",
  "secret",
  "secretpayload",
  "rawsecret",
  "pan",
  "cardnumber",
  "creditcard",
  "cvv",
  "cvc",
  "pin",
  "ssn",
  "unencrypted",
]);

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function deriveOwnerHouseholdNum(householdId: string): number {
  const digest = sha256Hex(householdId);
  return 1 + (Number.parseInt(digest.slice(0, 8), 16) % 1_000_000);
}

export function canonicalAuditPayload(record: Omit<EnclaveAuditEntry, "entryHashHex">): string {
  return JSON.stringify([
    "grace-audit-v1",
    record.seq,
    record.householdId,
    record.category,
    record.resultKind,
    record.actor,
    record.actionCode,
    record.timestampIso,
    record.prevHashHex,
  ]);
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) return GENESIS_AUDIT_HASH_HEX;
  let level = leafHashes.map((leaf) => sha256Hex(`leaf:${leaf}`));
  while (level.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i] ?? "";
      const right = level[i + 1];
      nextLevel.push(right === undefined ? sha256Hex(`odd:${left}`) : sha256Hex(`node:${left}:${right}`));
    }
    level = nextLevel;
  }
  return level[0] ?? GENESIS_AUDIT_HASH_HEX;
}

export function verifyAuditChainRecords(
  records: readonly EnclaveAuditEntry[],
  expectedRootHex?: string,
): {
  readonly ok: boolean;
  readonly count: number;
  readonly headHashHex: string;
  readonly merkleRootHex: string;
  readonly expectedRootMatched: boolean;
  readonly brokenAtSeq?: number;
  readonly reason?: string;
} {
  let prevHashHex = GENESIS_AUDIT_HASH_HEX;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (!record) continue;
    const expectedSeq = i + 1;
    if (record.seq !== expectedSeq) {
      return {
        ok: false,
        count: records.length,
        headHashHex: prevHashHex,
        merkleRootHex: computeMerkleRoot(records.map((r) => r.entryHashHex)),
        expectedRootMatched: false,
        brokenAtSeq: record.seq,
        reason: `expected_seq_${String(expectedSeq)}`,
      };
    }
    if (record.prevHashHex !== prevHashHex) {
      return {
        ok: false,
        count: records.length,
        headHashHex: prevHashHex,
        merkleRootHex: computeMerkleRoot(records.map((r) => r.entryHashHex)),
        expectedRootMatched: false,
        brokenAtSeq: record.seq,
        reason: "prev_hash_mismatch",
      };
    }
    const recomputed = sha256Hex(canonicalAuditPayload(record));
    if (record.entryHashHex !== recomputed) {
      return {
        ok: false,
        count: records.length,
        headHashHex: prevHashHex,
        merkleRootHex: computeMerkleRoot(records.map((r) => r.entryHashHex)),
        expectedRootMatched: false,
        brokenAtSeq: record.seq,
        reason: "entry_hash_mismatch",
      };
    }
    prevHashHex = record.entryHashHex;
  }
  const merkleRootHex = computeMerkleRoot(records.map((r) => r.entryHashHex));
  if (expectedRootHex !== undefined && merkleRootHex !== expectedRootHex) {
    return {
      ok: false,
      count: records.length,
      headHashHex: prevHashHex,
      merkleRootHex,
      expectedRootMatched: false,
      reason: "merkle_root_mismatch",
    };
  }
  return {
    ok: true,
    count: records.length,
    headHashHex: prevHashHex,
    merkleRootHex,
    expectedRootMatched: true,
  };
}

export function verifyAuditPageRecords(
  anchorHashHex: string,
  afterSeq: number,
  records: readonly EnclaveAuditEntry[],
): { readonly ok: boolean; readonly count: number; readonly headHashHex: string; readonly brokenAtSeq?: number } {
  let prevHashHex = anchorHashHex;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (!record) continue;
    const recomputed = sha256Hex(canonicalAuditPayload({ ...record, prevHashHex }));
    if (record.seq !== afterSeq + i + 1 || record.prevHashHex !== prevHashHex || recomputed !== record.entryHashHex) {
      return { ok: false, count: i, headHashHex: prevHashHex, brokenAtSeq: record.seq };
    }
    prevHashHex = record.entryHashHex;
  }
  return { ok: true, count: records.length, headHashHex: prevHashHex };
}

export function auditActorForRole(role: EnclaveActorRole): AuditActor {
  switch (role) {
    case "SeniorOwner":
      return "AuditSenior";
    case "PrimaryCaregiver":
      return "AuditPrimaryCaregiver";
    case "CaregiverEditor":
    case "FamilyMember":
    case "CareHelper":
      return "AuditCaregiver";
    case "ConciergeAgent":
      return "AuditConcierge";
  }
}

export function appendAudit(
  household: EnclaveHouseholdState,
  input: {
    readonly category: AuditCategory;
    readonly resultKind: AuditResultKind;
    readonly actor: AuditActor;
    readonly actionCode: string;
    readonly sealBatch?: boolean;
  },
): { readonly record: EnclaveAuditEntry; readonly merkleBatch?: EnclaveMerkleBatch } {
  const prev = household.audit.at(-1);
  const seq = (prev?.seq ?? 0) + 1;
  const prevHashHex = prev?.entryHashHex ?? GENESIS_AUDIT_HASH_HEX;
  const timestampIso = new Date(1764000000000 + seq * 1000).toISOString();
  const unsigned = {
    seq,
    householdId: household.householdId,
    category: input.category,
    resultKind: input.resultKind,
    actor: input.actor,
    actionCode: input.actionCode,
    timestampIso,
    prevHashHex,
  };
  const record: EnclaveAuditEntry = {
    ...unsigned,
    entryHashHex: sha256Hex(canonicalAuditPayload(unsigned)),
  };
  household.audit.push(record);
  if (!input.sealBatch) return { record };
  const prevBatch = household.merkleBatches.at(-1);
  const batchSeq = (prevBatch?.batchSeq ?? 0) + 1;
  const merkleBatch: EnclaveMerkleBatch = {
    batchSeq,
    fromSeq: 1,
    toSeq: seq,
    merkleRootHex: computeMerkleRoot(household.audit.map((r) => r.entryHashHex)),
    sealedAtIso: timestampIso,
  };
  household.merkleBatches.push(merkleBatch);
  return { record, merkleBatch };
}

const PHI_KEY_PATTERN = /(?:^|[^a-z])(?:phi|hipaa|dx|rx|rxcui|ndc|icd|mrn|ssn|dob|date of birth|diagnosis|diagnoses|medication|medications|prescription|dosage|symptom|symptoms|clinical|medical|clinic|specialty|doctor|physician|patient|oncology|cardiology|neurology|dementia|alzheimer|condition|allergy|allergies|lab|vitals)(?:$|[^a-z])/i;

const PHI_VALUE_PATTERNS: readonly RegExp[] = [
  /\b(?:lisinopril|metformin|warfarin|insulin|atorvastatin|amlodipine|omeprazole|levothyroxine|losartan|gabapentin|hydrochlorothiazide|metoprolol|furosemide|apixaban|eliquis|donepezil|memantine|sertraline|ozempic|semaglutide|oxycodone|morphine|prednisone|albuterol|acetaminophen|ibuprofen|clopidogrel|carvedilol|simvastatin|tamsulosin|amoxicillin)\b/i,
  /\b(?:hypertension|diabetes|dementia|alzheimer|parkinson|cancer|tumor|carcinoma|leukemia|melanoma|chemotherapy|chemo|radiation|stroke|seizure|epilepsy|copd|asthma|arthritis|osteoporosis|pneumonia|sepsis|arrhythmia|afib|atrial fibrillation|heart failure|chf|angina|myocardial|neuropathy|schizophrenia|bipolar|depression|psychosis|delirium|dialysis|renal failure|cirrhosis|hepatitis|biopsy|malignant|metastatic|hospice|palliative|incontinence|uti|infection)\b/i,
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ug|ml|iu|units?)\b/i,
  /\b(?:a1c|hba1c|inr|egfr|spo2|blood pressure|blood sugar|glucose|bp\s+\d{2,3}\/\d{2,3})\b/i,
  /\b(?:oncology|cardiology|neurology|psychiatry|geriatrics|nephrology|endocrinology|pulmonology|rheumatology|hematology|urology|gastroenterology|dermatology|radiology|pathology|memory clinic|memory care|infusion center|cancer center|mental health clinic|rehab clinic|clinic specialty|medical record|clinical note|medical note|health condition)\b/i,
  /\b(?:prescription|medication|dosage|diagnosis|prognosis|rxcui|icd\s*10|mrn|medicare|medicaid|patient id|date of birth|dob)\b/i,
  /\b[A-TV-Z]\d{2}\.\d{1,4}\b/i,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /(?:^|\s)(?:dx|rx|phi)\s+[a-z0-9]/i,
];

function normalizeTokenText(raw: string): string {
  return raw
    .replace(/([a-z0-9])([A-Z])|([a-zA-Z])(\d)|(\d)([a-zA-Z])/g, "$1$3$5 $2$4$6")
    .replace(/[_:/=\s-]+/g, " ")
    .trim();
}

export function detectPhiLeak(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === "") return false;
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(trimmed) || /\b[A-TV-Z]\d{2}\.\d{1,4}\b/i.test(trimmed)) return true;
  const normalized = normalizeTokenText(trimmed);
  return PHI_VALUE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function containsPhiInUnknown(value: unknown): boolean {
  if (typeof value === "string") return detectPhiLeak(value);
  if (Array.isArray(value)) return value.some((item) => containsPhiInUnknown(item));
  if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (PHI_KEY_PATTERN.test(normalizeTokenText(key))) return true;
      if (containsPhiInUnknown(entry)) return true;
    }
  }
  return false;
}

const ZONE_TWO_ALLOWLIST: Readonly<Record<ZoneTwoVendor, ReadonlySet<string>>> = {
  StripeVendor: new Set(["householdId", "planCode"]),
  PlaidVendor: new Set(["householdId"]),
  InstacartVendor: new Set(["householdId", "deliveryAddress", "itemSkus"]),
  UberGuestVendor: new Set(["householdId", "deliveryAddress", "curbsideMobilityNote"]),
  GooglePlacesVendor: new Set(["placeCategoryQuery"]),
  ApnsFcmVendor: new Set(["eventId", "category"]),
};

const ZONE_TWO_REQUIRED: Readonly<Record<ZoneTwoVendor, readonly string[]>> = {
  StripeVendor: ["householdId", "planCode"],
  PlaidVendor: ["householdId"],
  InstacartVendor: ["householdId", "deliveryAddress", "itemSkus"],
  UberGuestVendor: ["householdId", "deliveryAddress"],
  GooglePlacesVendor: ["placeCategoryQuery"],
  ApnsFcmVendor: ["eventId", "category"],
};

export function projectForZoneTwo(
  vendor: ZoneTwoVendor,
  rawInput: unknown,
):
  | { readonly ok: true; readonly decision: "DispatchedClean"; readonly payload: Record<string, unknown> }
  | { readonly ok: false; readonly decision: "BlockedUnallowlisted" | "BlockedPhiDetected" | "BlockedEmptyValue"; readonly detail: string } {
  if (rawInput === null || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    return { ok: false, decision: "BlockedUnallowlisted", detail: "Zone-2 payload must be a plain object" };
  }
  const allowlist = ZONE_TWO_ALLOWLIST[vendor];
  const record = rawInput as Record<string, unknown>;
  const snapshot: Record<string, unknown> = {};
  let unallowlistedKey: string | undefined;
  for (const [key, value] of Object.entries(record)) {
    if (PHI_KEY_PATTERN.test(normalizeTokenText(key)) || containsPhiInUnknown(value)) {
      return { ok: false, decision: "BlockedPhiDetected", detail: "PHI key or clinical content detected in Zone-2 candidate" };
    }
    if (!allowlist.has(key)) {
      unallowlistedKey ??= key;
      continue;
    }
    snapshot[key] = value;
  }
  if (unallowlistedKey !== undefined) {
    return { ok: false, decision: "BlockedUnallowlisted", detail: `Field "${unallowlistedKey}" is not allowlisted for ${vendor}` };
  }
  for (const required of ZONE_TWO_REQUIRED[vendor]) {
    const val = snapshot[required];
    if (required === "itemSkus") {
      if (!Array.isArray(val) || val.length === 0 || val.some((s) => typeof s !== "string" || s.trim() === "")) {
        return { ok: false, decision: "BlockedEmptyValue", detail: `${vendor} requires non-empty itemSkus` };
      }
    } else if (typeof val !== "string" || val.trim() === "") {
      return { ok: false, decision: "BlockedEmptyValue", detail: `${vendor} requires non-blank ${required}` };
    }
  }
  return { ok: true, decision: "DispatchedClean", payload: snapshot };
}

export function findForbiddenVaultKey(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findForbiddenVaultKey(item);
      if (found) return found;
    }
    return undefined;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_VAULT_KEYS.has(key.toLowerCase())) return key;
      const nested = findForbiddenVaultKey(entry);
      if (nested) return nested;
    }
  }
  return undefined;
}

const SECRET_PATTERNS: readonly { readonly kind: string; readonly pattern: RegExp }[] = [
  { kind: "ssn", pattern: /\b\d{3}-\d{2}-\d{4}\b/ },
  { kind: "card_number", pattern: /\b(?:\d[ -]*?){13,16}\b/ },
  { kind: "password_literal", pattern: /(?:password|passphrase|pin)\s*[:=]\s*\S+/i },
  { kind: "api_secret", pattern: /\b(?:sk_live_|sk_test_|ghp_|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{16,})\b/ },
];

export function scanForLeakedSecrets(text: string): { readonly secretDetected: boolean; readonly matchedKinds: readonly string[] } {
  const matched: string[] = [];
  for (const { kind, pattern } of SECRET_PATTERNS) {
    if (pattern.test(text)) matched.push(kind);
  }
  return { secretDetected: matched.length > 0, matchedKinds: matched };
}

export function defaultVoiceSnapshot(): EnclaveVoiceSnapshot {
  return {
    phase: "CallIdle",
    callerIdSource: "NoCallerId",
    attestation: "NoAttestation",
    brandedActive: false,
    brandedReason: "",
    dedicatedAgentNumberIssued: false,
    openingDisclosurePlayed: false,
    consent: "ConsentPending",
    persistentNotesEnabled: false,
    rawAudioRetentionSeconds: 0,
    llmActive: false,
    holdMinutes: 0,
    conferenceBridged: false,
    voicemailLeft: false,
    voicemailMessage: "",
    inboundRejectedCount: 0,
    redialRoutedCount: 0,
  };
}

function createSeededCircleMembers(
  householdId: string,
  invitesByTokenHash: Record<string, EnclaveInviteRecord>,
  withRichSeed: boolean,
): Record<string, EnclaveCircleMember> {
  const susan = SEED_PHASE2.careCircle.primaryCaregiver;
  const david = SEED_PHASE2.careCircle.helper;
  const senior = SEED_PHASE2.careCircle.senior;
  const pending = SEED_PHASE2.careCircle.pendingInvite;

  const members: Record<string, EnclaveCircleMember> = {
    [senior.memberId]: {
      memberId: senior.memberId,
      role: senior.role,
      status: "ActiveMember",
      isVaultExecutor: false,
      person: {
        id: senior.memberId,
        name: senior.name,
        access: "HelpOnScreen",
        callsHer: "Margaret",
        benefitsAccess: true,
        companionPaired: false,
        photoHash: "",
      },
    },
    [susan.memberId]: {
      memberId: susan.memberId,
      role: susan.role,
      status: "ActiveMember",
      isVaultExecutor: susan.isVaultExecutor,
      person: {
        id: susan.memberId,
        name: susan.name,
        access: susan.access,
        callsHer: susan.callsHer,
        benefitsAccess: susan.benefitsAccess,
        companionPaired: true,
        photoHash: "",
      },
    },
    [david.memberId]: {
      memberId: david.memberId,
      role: david.role,
      status: "ActiveMember",
      isVaultExecutor: david.isVaultExecutor,
      person: {
        id: david.memberId,
        name: david.name,
        access: david.access,
        callsHer: david.callsHer,
        benefitsAccess: david.benefitsAccess,
        companionPaired: true,
        photoHash: "",
      },
    },
  };

  if (withRichSeed) {
    members[pending.memberId] = {
      memberId: pending.memberId,
      role: pending.role,
      status: "InvitedMember",
      isVaultExecutor: false,
      person: {
        id: pending.memberId,
        name: pending.name,
        access: "SeeScreen",
        callsHer: "Aunt Margaret",
        benefitsAccess: false,
        companionPaired: false,
        photoHash: "",
      },
    };
    const inviteCode = householdId === SEED_PHASE2.householdId ? pending.code : `${pending.code}-${householdId}`;
    const tokenHash = sha256Hex(inviteCode);
    invitesByTokenHash[tokenHash] = {
      code: inviteCode,
      tokenHash,
      householdId,
      memberId: pending.memberId,
      firstName: pending.firstName,
      invitedBy: pending.invitedBy,
      role: pending.role,
      grants: { ...pending.grants },
      used: false,
    };
  }
  return members;
}

function createSeededVerticals(withRichSeed: boolean): Record<string, Record<string, unknown>> {
  return {
    rides: {
      provider: "UberHealth",
      fareCapCents: SEED_PHASE2.rides.fareCapCents,
      askEveryTime: true,
      mobility: "Standard",
      riderPhone: "MobilePhone",
      rides: withRichSeed
        ? {
            [SEED_PHASE2.rides.enclaveRideId]: {
              id: SEED_PHASE2.rides.enclaveRideId,
              purpose: "MedicalAppointment",
              destination: SEED_PHASE2.rides.destination,
              calendarRef: "evt-clinic-1",
              whenMode: "PickupAt",
              whenMin: 600,
              travelMin: 20,
              returnMode: "ReturnWhenReady",
              returnAtMin: 0,
              driverNote: "Front porch walkway",
              phase: "Quoted",
              provider: "UberHealth",
              fareCents: 2450,
              tripRef: SEED_PHASE2.rides.uberTripId,
            },
          }
        : {},
    },
    grocery: {
      stores: ["Groceries"],
      spendCapCents: 12000,
      askEveryTime: true,
      policy: "AskCaregiver",
      staples: withRichSeed ? { [SEED_PHASE2.grocery.stapleName]: SEED_PHASE2.grocery.stapleEveryDays } : {},
      carts: withRichSeed
        ? {
            [SEED_PHASE2.grocery.cartId]: {
              id: SEED_PHASE2.grocery.cartId,
              kind: "Groceries",
              channel: SEED_PHASE2.grocery.channel,
              itemCount: 3,
              totalCents: SEED_PHASE2.grocery.totalCents,
              totalKnown: true,
              restricted: false,
              deliveryNote: "Leave inside covered front porch",
              rev: 1,
              phase: "AwaitingApproval",
              orderRef: SEED_PHASE2.grocery.orderId,
            },
          }
        : {},
    },
    medications: {
      medicines: withRichSeed
        ? Object.fromEntries(SEED_PHASE2.medications.map((m) => [m.medId, { ...m, refillStatus: "None" }]))
        : {},
      labels: {},
      guidanceHistory: [],
    },
    "bill-pay": {
      autoLimitCents: 15000,
      askEveryTime: false,
      carePlan: SEED_PHASE2.careCircle.carePlan,
      rollingAverageCents: SEED_PHASE2.billPay.plaidRollingAveragesCents["acct-grace-1"] ?? 14250,
      pendingBill: withRichSeed
        ? {
            payeeRef: SEED_PHASE2.billPay.pendingCoSignPayee,
            amountCents: SEED_PHASE2.billPay.pendingCoSignAmountCents,
            payeeVerified: true,
            portalSupported: true,
            preferDigitalCheck: false,
            fundingTokenRef: "tok-checking-1",
            phase: "AwaitingCaregiverCoSign",
          }
        : null,
      payments: [],
    },
    "home-services": {
      homeAddress: SEED_PHASE2.homeServices.homeAddress,
      serviceCapCents: SEED_PHASE2.homeServices.serviceCapCents,
      askEveryTime: true,
      trustedPros: withRichSeed ? [SEED_PHASE2.homeServices.trustedProId] : [],
      jobs: withRichSeed
        ? {
            [SEED_PHASE2.homeServices.jobId]: {
              jobId: SEED_PHASE2.homeServices.jobId,
              category: SEED_PHASE2.homeServices.category,
              summary: SEED_PHASE2.homeServices.summary,
              phase: "QuoteReady",
              quotes: [
                {
                  proId: SEED_PHASE2.homeServices.trustedProId,
                  priceKind: "FixedPrice",
                  priceCents: 13500,
                  priceHiCents: 13500,
                  slot: 1,
                },
              ],
            },
          }
        : {},
      candidates: [],
    },
    "human-desk": {
      postureVerified: false,
      agentId: null,
      activeTicketId: null,
      jitTaskContextGranted: false,
      passwordVaultRequested: false,
      closed: false,
    },
  };
}

export function createEmptyCompanionAreas(
  digestOverride?: EnclaveCompanionAreaRecord,
): Record<string, EnclaveCompanionAreaRecord> {
  return {
    digest: digestOverride ?? { revision: 0, data: {} },
    calendar: { revision: 0, data: {} },
    services: { revision: 0, data: {} },
    notifications: { revision: 0, data: {} },
    pairing: { revision: 0, data: {} },
    media: { revision: 0, data: {} },
  };
}

export function createSeededHousehold(
  householdId: string,
  invitesByTokenHash: Record<string, EnclaveInviteRecord>,
  withRichSeed: boolean,
): EnclaveHouseholdState {
  const susan = SEED_PHASE2.careCircle.primaryCaregiver;
  const david = SEED_PHASE2.careCircle.helper;
  const senior = SEED_PHASE2.careCircle.senior;
  const members = createSeededCircleMembers(householdId, invitesByTokenHash, withRichSeed);
  const seedDoc = SEED_PHASE2.documents[0];
  const documents: Record<string, EnclaveDocumentRecord> = withRichSeed
    ? {
        [seedDoc.documentId]: {
          documentId: seedDoc.documentId,
          docCategory: seedDoc.docCategory,
          versionNumber: 1,
          visibilityScope: seedDoc.visibilityScope,
          docStatus: "Verified",
          quarantineCount: 0,
          indexedForRag: true,
          agentContextAllowed: true,
          externalCallShareable: false,
          highSensitivity: false,
          stepUpLeaseRemainingMin: 0,
          stepUpLeaseUntil: null,
          ciphertextHex: seedDoc.ciphertextHex,
          createdAt: new Date(1764000000000).toISOString(),
        },
      }
    : {};

  const vaultEnvelopes: Record<string, Record<string, unknown>> = withRichSeed
    ? {
        [SEED_PHASE2.vault.sealedItemId]: {
          kind: "sealedItem",
          itemId: SEED_PHASE2.vault.sealedItemId,
          origin: SEED_PHASE2.vault.origin,
          epoch: SEED_PHASE2.vault.epoch,
          dekIvHex: SEED_PHASE2.vault.dekIvHex,
          wrappedDekHex: SEED_PHASE2.vault.wrappedDekHex,
          wrappedDekTagHex: SEED_PHASE2.vault.wrappedDekTagHex,
          itemIvHex: SEED_PHASE2.vault.itemIvHex,
          ciphertextHex: SEED_PHASE2.vault.ciphertextHex,
          authTagHex: SEED_PHASE2.vault.authTagHex,
        },
      }
    : {};

  const hh: EnclaveHouseholdState = {
    householdId,
    ownerHouseholdNum: deriveOwnerHouseholdNum(householdId),
    hdekStatus: "HdekActive",
    hdekVersion: 1,
    kmsKeyArn: `arn:aws:kms:us-east-1:000000000000:key/hdek-${householdId}`,
    retentionDays: MIN_WORM_RETENTION_DAYS,
    audit: [],
    merkleBatches: [],
    vaultEpoch: 1,
    circle: {
      carePlan: SEED_PHASE2.careCircle.carePlan,
      vaultMode: SEED_PHASE2.careCircle.vaultMode,
      managedPlanRequested: false,
      revision: 1,
      pendingProposals: 0,
      vetoCount: 0,
      seniorPhotoHash: "",
      pendingSeniorPhotoHash: "",
      homeHazard: null,
      helpAlert: null,
      members,
    },
    calling: {
      phase: "Idle",
      activeCall: null,
      screenShare: "Off",
      missedCount: 0,
      callableIds: [susan.memberId, david.memberId],
      seeIds: [susan.memberId],
      helpIds: [susan.memberId],
      primaryCaregiverId: susan.memberId,
    },
    benefits: {
      facts: withRichSeed
        ? {
            Residence: { tag: "Place", stateCode: "OH", countyFips: "39061" },
            MedicareA: { tag: "YesNo", yes: true },
            PaysHeating: { tag: "YesNo", yes: true },
          }
        : {},
      cases: withRichSeed
        ? [{ caseId: SEED_PHASE2.benefits.caseId, programId: SEED_PHASE2.benefits.programId, phase: "Prepared", evidence: "NoEvidence" }]
        : [],
      alreadyHas: [],
      notForMe: [],
      catalogLoaded: true,
      editorAccess: true,
      today: 20261206,
    },
    vaultEnvelopes,
    vaultRecovery: {
      escrowed: withRichSeed,
      recoveryPhase: "RecoveryIdle",
      recoveryElapsedHours: 0,
      vetoCount: 0,
      enclaveShareCiphertextHex: withRichSeed ? SEED_PHASE2.vault.enclaveShareCiphertextHex : null,
      enclaveShareCommitmentHex: withRichSeed ? SEED_PHASE2.vault.enclaveShareCommitmentHex : null,
      executorShareCommitmentHex: null,
    },
    documents,
    conciergeTasks: {},
    conciergeVoice: {
      currentCall: defaultVoiceSnapshot(),
      callSeq: withRichSeed ? 1 : null,
      callRef: withRichSeed ? SEED_PHASE2.voice.telnyxCallControlId : null,
      history: withRichSeed
        ? [
            {
              callSeq: 1,
              callRef: SEED_PHASE2.voice.telnyxCallControlId,
              state: {
                ...defaultVoiceSnapshot(),
                phase: "CallEnded",
                callerIdSource: "SharedAttestedPoolDid",
                attestation: "StirShakenA",
                brandedActive: true,
                brandedReason: "Prescription refill check",
                openingDisclosurePlayed: true,
                consent: "ConsentGranted",
              },
            },
          ]
        : [],
    },
    conciergeVerticals: createSeededVerticals(withRichSeed),
    companion: createEmptyCompanionAreas({
      revision: withRichSeed ? 1 : 0,
      data: withRichSeed ? { seniorName: senior.name, online: true, batteryPct: 92, needsYou: 1 } : {},
    }),
    zoneTwoStats: {
      dispatchedCount: 0,
      blockedCount: 0,
      stripeSentCount: 0,
      pushSentCount: 0,
      lastDecision: "None",
      lastSentVendor: "",
      lastSentField: "",
      lastSentValue: "",
    },
    carrierInboundRejected: 0,
  };

  appendAudit(hh, {
    category: "Auth",
    resultKind: "AllowAudit",
    actor: "AuditEnclaveService",
    actionCode: "enclave.household.initialized",
  });
  if (withRichSeed) {
    appendAudit(hh, {
      category: "Phi",
      resultKind: "AllowAudit",
      actor: "AuditSenior",
      actionCode: "documents.ingested",
      sealBatch: true,
    });
  }

  return hh;
}

export function createInitialEnclaveState(): GraceEnclaveEmulatorState {
  const invitesByTokenHash: Record<string, EnclaveInviteRecord> = {};
  const primary = createSeededHousehold(SEED_PHASE2.householdId, invitesByTokenHash, true);
  const secondary = createSeededHousehold(SEED_PHASE2.secondaryHouseholdId, invitesByTokenHash, true);
  return {
    households: {
      [primary.householdId]: primary,
      [secondary.householdId]: secondary,
    },
    invitesByTokenHash,
    requestCount: 0,
  };
}
