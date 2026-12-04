// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/zoneTwoBoundary.md, "Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist"; spec/shared/auditLog.md, "Story: Append tamper-evident audit records for every sensitive event"; spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"; spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/concierge/orchestration.md, "Story: Scope and execute a concierge request with explicit approval"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"
import type { BoundaryActor, CloudEndpoint, FieldKind, ZoneTwoProjectedPayload, ZoneTwoVendor } from "@repo/platform"
import { Schema } from "effect"

export interface EnclaveDbQueryable {
  query(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: ReadonlyArray<Readonly<Record<string, unknown>>> }>
}

export interface EnclaveDbClient extends EnclaveDbQueryable {
  readonly withTransaction: <T>(fn: (client: EnclaveDbQueryable) => Promise<T>) => Promise<T>
}

const ExecutedBaa = Schema.Literals(["true", "false"])
const ServiceOrigin = Schema.String.check(
  Schema.isPattern(/^(?:https:\/\/[a-z0-9.-]+|http:\/\/(?:localhost|127\.0\.0\.1))(?::\d{1,5})?$/),
)

export const EnclaveEnvSchema = Schema.Struct({
  ENCLAVE_ZONE_MODE: Schema.optionalKey(Schema.String),
  WEB_ORIGIN: ServiceOrigin,
  PUBLIC_API_ORIGIN: ServiceOrigin,
  ZONE1_BAA_EXECUTED: Schema.optionalKey(ExecutedBaa),
  DISPATCH_UL_BAA_EXECUTED: Schema.optionalKey(ExecutedBaa),
  TELNYX_BAA_EXECUTED: Schema.optionalKey(ExecutedBaa),
  TELNYX_BAA_API_URL: Schema.optionalKey(Schema.String),
  TELNYX_BAA_API_KEY: Schema.optionalKey(Schema.String),
  TELNYX_CONNECTION_ID: Schema.optionalKey(Schema.String),
  TELNYX_VOICE: Schema.optionalKey(Schema.String),
  LIVEKIT_BAA_URL: Schema.optionalKey(Schema.String),
  CARRIER_WEBHOOK_SECRET: Schema.optionalKey(Schema.String),
  AWS_REGION: Schema.optionalKey(Schema.String),
  AWS_ACCOUNT_ID: Schema.optionalKey(Schema.String),
  KMS_HDEK_ALIAS_PREFIX: Schema.optionalKey(Schema.String),
})

export type EnclaveEnv = typeof EnclaveEnvSchema.Type

export const EnclaveServerEnvSchema = Schema.Struct({
  ...EnclaveEnvSchema.fields,
  DATABASE_URL: Schema.NonEmptyString,
  HOST: Schema.optionalKey(Schema.NonEmptyString),
  PORT: Schema.optionalKey(Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 0, maximum: 65535 }))),
  TLS_CERT_PATH: Schema.optionalKey(Schema.String),
  TLS_KEY_PATH: Schema.optionalKey(Schema.String),
  TLS_CERT_PEM: Schema.optionalKey(Schema.String),
  TLS_KEY_PEM: Schema.optionalKey(Schema.String),
})

export const ElizaUserSchema = Schema.Struct({
  success: Schema.Literal(true),
  data: Schema.Struct({ id: Schema.NonEmptyString }),
})

export const isElizaRefusal = Schema.is(Schema.Struct({
  error: Schema.NonEmptyString,
  errorDescription: Schema.NonEmptyString,
  retryable: Schema.Boolean,
}))

export const MAX_ENCLAVE_BODY_BYTES = 128 * 1024

export const ZONE_ONE_BAA_ENDPOINTS: readonly CloudEndpoint[] = [
  "AwsRdsPostgres",
  "AwsS3KmsCmek",
  "AwsBedrockZdr",
  "AwsSesAuth",
  "TelnyxBaaSip",
  "LiveKitBaaSfu",
  "DirectHipaaVoiceRelay",
]

const RESOLVED_CLOUD_ENDPOINTS: ReadonlyMap<string, CloudEndpoint> = new Map<string, CloudEndpoint>([
  ["AwsRdsPostgres", "AwsRdsPostgres"],
  ["AwsS3KmsCmek", "AwsS3KmsCmek"],
  ["AwsBedrockZdr", "AwsBedrockZdr"],
  ["AwsSesAuth", "AwsSesAuth"],
  ["TelnyxBaaSip", "TelnyxBaaSip"],
  ["LiveKitBaaSfu", "LiveKitBaaSfu"],
  ["DirectHipaaVoiceRelay", "DirectHipaaVoiceRelay"],
  ["CloudflareOrangeProxy", "CloudflareOrangeProxy"],
  ["RailwayProDb", "RailwayProDb"],
  ["CloudflareWorkersAi", "CloudflareWorkersAi"],
  ["NonBaaCartesia", "NonBaaCartesia"],
  ["ZoneTwoVendorEndpoint", "ZoneTwoVendorEndpoint"],
])

const FORBIDDEN_SYSTEM_ACTORS: ReadonlySet<string> = new Set([
  "EnclaveSystem",
  "PrivacyOfficer",
  "VaultEnclave",
  "SosEnclaveHost",
  "AuditEnclaveService",
  "ProviderObserver",
  "CarrierSystem",
])

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/))
const Hex12Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{24}$/))
const Hex16Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/))
const Hex32Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
const HexCiphertext = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2})+$/))
const HexWrappedDek = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2}){16,}$/))
const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const AuditCategorySchema = Schema.Literals(["Phi", "Vault", "RemoteControl", "VoiceCall", "Emergency", "BreakGlass", "Auth"])
const AuditResultKindSchema = Schema.Literals(["AllowAudit", "DenyAudit", "ErrorAudit"])

export const AuditAppendBodySchema = Schema.Struct({
  category: AuditCategorySchema,
  resultKind: AuditResultKindSchema,
  actionCode: NonBlankText,
  rawPayload: Schema.optionalKey(Schema.String),
  sealBatch: Schema.optionalKey(Schema.Boolean),
})

export const PhiRouteBodySchema = Schema.Struct({
  endpoint: NonBlankText,
  targetHousehold: Schema.optionalKey(PositiveInt),
})

const ZoneTwoVendorSchema = Schema.Literals([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
])

export const ZoneTwoDispatchBodySchema = Schema.Struct({
  vendor: ZoneTwoVendorSchema,
  payload: Schema.Unknown,
  attachedPhi: Schema.optionalKey(Schema.String),
  zoneOnePhi: Schema.optionalKey(Schema.String),
})

export const PrivacyShredBodySchema = Schema.Struct({
  confirmHouseholdId: Schema.optionalKey(NonBlankText),
})

const ActorRoleSchema = Schema.Literals([
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "FamilyMember",
  "CareHelper",
  "ConciergeAgent",
  "EmergencyResponder",
])
const CarePlanModeSchema = Schema.Literals(["Independent", "Collaborative", "ManagedMemorySupport"])
const VaultModeSchema = Schema.Literals(["SeniorFull", "SeniorAutofillOnly"])

export const CareCircleBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("invite"),
    memberId: NonBlankText,
    name: NonBlankText,
    role: ActorRoleSchema,
    isVaultExecutor: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ action: Schema.Literal("accept"), memberId: NonBlankText, inviteToken: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("revoke"), memberId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("changeCarePlan"), targetPlan: CarePlanModeSchema }),
  Schema.Struct({ action: Schema.Literal("setVaultMode"), targetVaultMode: VaultModeSchema }),
  Schema.Struct({ action: Schema.Literal("proposeAction") }),
  Schema.Struct({ action: Schema.Literal("seniorVeto") }),
])

const WrappedKekEnvelopeSchema = Schema.Struct({
  version: Schema.Literal(1),
  householdId: NonBlankText,
  memberId: NonBlankText,
  epoch: PositiveInt,
  ephemeralPublicKeyHex: HexCiphertext,
  ivHex: Hex12Bytes,
  ciphertextHex: HexCiphertext,
  authTagHex: Hex16Bytes,
  grantorPublicKeyHex: HexCiphertext,
  signatureHex: HexCiphertext,
})

export const VaultEnvelopeBodySchema = Schema.Union([
  Schema.Struct({
    kind: Schema.optionalKey(Schema.Literal("sealedItem")),
    itemId: NonBlankText,
    origin: NonBlankText,
    epoch: PositiveInt,
    dekIvHex: Hex12Bytes,
    wrappedDekHex: HexWrappedDek,
    wrappedDekTagHex: Hex16Bytes,
    itemIvHex: Hex12Bytes,
    ciphertextHex: HexCiphertext,
    authTagHex: Hex16Bytes,
  }),
  Schema.Struct({
    kind: Schema.Literal("wrappedKek"),
    memberId: NonBlankText,
    envelope: WrappedKekEnvelopeSchema,
  }),
])

const ShamirShareBodySchema = Schema.Struct({
  index: Schema.Literals([1, 2]),
  bytesHex: HexCiphertext,
  commitmentHex: Hex32Bytes,
})

export const VaultRecoveryBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("escrow"),
    enclaveShareCiphertextHex: HexCiphertext,
    enclaveShareCommitmentHex: Hex32Bytes,
    executorMemberId: Schema.optionalKey(NonBlankText),
  }),
  Schema.Struct({
    action: Schema.Literal("initiate"),
    executorShare: ShamirShareBodySchema,
  }),
  Schema.Struct({
    action: Schema.Literal("veto"),
  }),
  Schema.Struct({
    action: Schema.Literal("complete"),
    executorShare: ShamirShareBodySchema,
    enclaveShare: ShamirShareBodySchema,
  }),
])

const ContextSliceSchema = Schema.Literals([
  "NoSlice",
  "AppointmentSlice",
  "RideSlice",
  "GrocerySlice",
  "MedicationSlice",
  "BillSlice",
  "HomeServiceSlice",
])

export const ConciergeTaskBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("intake"),
    taskId: NonBlankText,
    vaultSlice: ContextSliceSchema,
    budgetCapCents: NonNegativeInt,
    requestsVault: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ action: Schema.Literal("beginAiExecution"), taskId: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("presentQuote"),
    taskId: NonBlankText,
    amountCents: NonNegativeInt,
    evidenceRef: NonBlankText,
  }),
  Schema.Struct({ action: Schema.Literal("approveQuote"), taskId: NonBlankText, rev: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("submitApprovedTask"), taskId: NonBlankText, rev: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("escalateToHuman"), taskId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("cancelTask"), taskId: NonBlankText }),
])

const CallerIdSourceSchema = Schema.Literals(["NoCallerId", "SharedAttestedPoolDid", "SeniorPersonalNumber"])
const AttestationLevelSchema = Schema.Literals(["NoAttestation", "StirShakenA", "StirShakenB", "StirShakenC"])
const InboundKindSchema = Schema.Literals(["ColdUnmatchedInbound", "MatchedRedialWindow"])
const ConsentStateSchema = Schema.Literals(["ConsentPending", "ConsentGranted", "ConsentNotesRefused", "ConsentAiRefused"])

export const ConciergeVoiceBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("dial"),
    poolDid: NonBlankText,
    destinationRef: NonBlankText,
    brandedReason: NonBlankText,
    phiDetail: Schema.optionalKey(Schema.String),
    source: Schema.optionalKey(CallerIdSourceSchema),
    attestation: Schema.optionalKey(AttestationLevelSchema),
    deliverDisclosure: Schema.optionalKey(Schema.Boolean),
    disclosureText: Schema.optionalKey(NonBlankText),
    consentChoice: Schema.optionalKey(ConsentStateSchema),
  }),
  Schema.Struct({
    action: Schema.Literal("disclose"),
    disclosureText: Schema.optionalKey(NonBlankText),
  }),
  Schema.Struct({
    action: Schema.Literal("consent"),
    consentChoice: ConsentStateSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("inbound"),
    inboundKind: InboundKindSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("voicemail"),
    callbackDisplay: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("end"),
  }),
])

const SosTierSchema = Schema.Literals(["Tier0CaregiverAnd911", "Tier1UlDispatch"])
const BreakGlassCapabilitySchema = Schema.Literals([
  "ReadEmergencyMedicalProfile",
  "ReadDnrPolstAndInsurance",
  "AccessPasswordVault",
  "ExecuteBillPayOrFinancial",
])

export const EmergencySosBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("configureTier"), tier: SosTierSchema }),
  Schema.Struct({ action: Schema.Literal("triggerSos"), replaces: Schema.optionalKey(PositiveInt) }),
  Schema.Struct({
    action: Schema.Literal("dial911"),
    incidentId: Schema.optionalKey(PositiveInt),
    result: Schema.optionalKey(Schema.Literals(["DialerOpened", "DialerUnavailable"])),
  }),
  Schema.Struct({ action: Schema.Literal("resolve"), incidentId: Schema.optionalKey(PositiveInt) }),
  Schema.Struct({ action: Schema.Literal("completeReview") }),
])

export const EmergencyBreakGlassBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("invoke"),
    capability: Schema.optionalKey(BreakGlassCapabilitySchema),
  }),
  Schema.Struct({
    action: Schema.Literal("checkCapability"),
    capability: BreakGlassCapabilitySchema,
  }),
  Schema.Struct({ action: Schema.Literal("reattest") }),
])

const DocCategorySchema = Schema.Literals([
  "InsuranceCard",
  "MedicationSchedule",
  "CareProviderContact",
  "LegalDirective",
  "HomeTroubleshootingGuide",
  "CareRoutineAndLifeStory",
  "CallAndServiceHistory",
  "GeneralDocument",
])

const DocVisibilityScopeSchema = Schema.Literals(["SeniorAndCaregiver", "CaregiverOnly"])

export const DocumentActionBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.optionalKey(Schema.Literal("ingest")),
    documentId: NonBlankText,
    docCategory: DocCategorySchema,
    visibilityScope: DocVisibilityScopeSchema,
    highSensitivity: Schema.optionalKey(Schema.Boolean),
    scanText: Schema.optionalKey(Schema.String),
    ciphertextHex: HexCiphertext,
  }),
  Schema.Struct({
    action: Schema.Literal("verify"),
    documentId: NonBlankText,
    allowAgentContext: Schema.Boolean,
    allowExternalCall: Schema.Boolean,
  }),
  Schema.Struct({
    action: Schema.Literal("updateScopes"),
    documentId: NonBlankText,
    visibilityScope: DocVisibilityScopeSchema,
    allowAgentContext: Schema.Boolean,
    allowExternalCall: Schema.Boolean,
    highSensitivity: Schema.Boolean,
  }),
  Schema.Struct({
    action: Schema.Literal("grantStepUpLease"),
    documentId: NonBlankText,
    durationMin: PositiveInt,
  }),
  Schema.Struct({
    action: Schema.Literal("archive"),
    documentId: NonBlankText,
  }),
])

export const decodeAuditAppendBody = Schema.decodeUnknownOption(AuditAppendBodySchema)
export const decodePhiRouteBody = Schema.decodeUnknownOption(PhiRouteBodySchema)
export const decodeZoneTwoDispatchBody = Schema.decodeUnknownOption(ZoneTwoDispatchBodySchema)
export const decodePrivacyShredBody = Schema.decodeUnknownOption(PrivacyShredBodySchema)
export const decodeCareCircleBody = Schema.decodeUnknownOption(CareCircleBodySchema)
export const decodeVaultEnvelopeBody = Schema.decodeUnknownOption(VaultEnvelopeBodySchema)
export const decodeVaultRecoveryBody = Schema.decodeUnknownOption(VaultRecoveryBodySchema)
export const decodeConciergeTaskBody = Schema.decodeUnknownOption(ConciergeTaskBodySchema)
export const decodeConciergeVoiceBody = Schema.decodeUnknownOption(ConciergeVoiceBodySchema)
export const decodeEmergencySosBody = Schema.decodeUnknownOption(EmergencySosBodySchema)
export const isCallForHelp = Schema.is(Schema.Struct({ action: Schema.Literals(["triggerSos", "dial911"]) }))
export const decodeEmergencyBreakGlassBody = Schema.decodeUnknownOption(EmergencyBreakGlassBodySchema)
export const decodeDocumentActionBody = Schema.decodeUnknownOption(DocumentActionBodySchema)

const FORBIDDEN_VAULT_KEYS: ReadonlySet<string> = new Set([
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
])

const FORBIDDEN_ACTOR_KEYS: ReadonlySet<string> = new Set(["by", "requestActor", "shredActor"])

/** @throws {never} */
export function resolveKmsKeyArn(env: EnclaveEnv, householdId: string): string {
  const prefix = env.KMS_HDEK_ALIAS_PREFIX?.trim() || "grace-hdek-"
  const accountId = env.AWS_ACCOUNT_ID?.trim() ?? ""
  const region = env.AWS_REGION?.trim() || "us-east-1"
  if (/^[0-9]{12}$/.test(accountId) && accountId !== "000000000000") {
    return `arn:aws:kms:${region}:${accountId}:alias/${prefix}${householdId}`
  }
  return `alias/${prefix}${householdId}`
}

/** @throws {never} */
export function isKmsKeyBoundToHousehold(kmsKeyArn: string, householdId: string, env?: EnclaveEnv): boolean {
  if (kmsKeyArn.length === 0 || householdId.length === 0) return false
  const prefix = env?.KMS_HDEK_ALIAS_PREFIX?.trim() || "grace-hdek-"
  const expectedAlias = `alias/${prefix}${householdId}`
  if (kmsKeyArn === expectedAlias) return true
  if (env !== undefined && kmsKeyArn === resolveKmsKeyArn(env, householdId)) return true
  return kmsKeyArn.endsWith(`/${prefix}${householdId}`) || kmsKeyArn.endsWith(`:${expectedAlias}`)
}

/** @throws {never} */
export function resolveCloudEndpoint(raw: string): CloudEndpoint | undefined {
  return RESOLVED_CLOUD_ENDPOINTS.get(raw)
}

/** @throws {never} */
export function findForbiddenSystemActorClaim(raw: unknown): string | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_ACTOR_KEYS.has(key) && typeof value === "string" && FORBIDDEN_SYSTEM_ACTORS.has(value)) {
      return value
    }
  }
  return undefined
}

/** @throws {never} */
export function brokerForZoneTwoVendor(vendor: ZoneTwoVendor): BoundaryActor {
  switch (vendor) {
    case "StripeVendor":
    case "PlaidVendor":
      return "BillingBroker"
    case "InstacartVendor":
    case "UberGuestVendor":
    case "GooglePlacesVendor":
      return "ConciergeBroker"
    case "ApnsFcmVendor":
      return "PushBroker"
    default: {
      const _exhaustive: never = vendor
      return _exhaustive
    }
  }
}

/** @throws {never} */
export function findForbiddenVaultPlaintextKeys(raw: unknown): readonly string[] {
  const found: string[] = []
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const entry of node) visit(entry)
      return
    }
    if (typeof node !== "object" || node === null) return
    for (const [key, value] of Object.entries(node)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "")
      if (FORBIDDEN_VAULT_KEYS.has(normalized)) {
        found.push(key)
      }
      visit(value)
    }
  }
  visit(raw)
  return found
}

/** @throws {never} */
export function zoneTwoFieldForCleanProjection(
  projected: Extract<ZoneTwoProjectedPayload, { readonly ok: true }>,
): { readonly fieldKind: FieldKind; readonly publicValue: string } {
  switch (projected.vendor) {
    case "StripeVendor":
      return { fieldKind: "GenericPlanCodeField", publicValue: projected.payload.planCode }
    case "PlaidVendor":
      return { fieldKind: "OpaqueHouseholdIdField", publicValue: projected.payload.householdId }
    case "InstacartVendor":
      return { fieldKind: "DeliveryAddressField", publicValue: projected.payload.deliveryAddress }
    case "UberGuestVendor":
      return { fieldKind: "DeliveryAddressField", publicValue: projected.payload.deliveryAddress }
    case "GooglePlacesVendor":
      return { fieldKind: "PlaceCategoryQueryField", publicValue: projected.payload.placeCategoryQuery }
    case "ApnsFcmVendor":
      return { fieldKind: "OpaqueEventIdField", publicValue: projected.payload.eventId }
    default: {
      const _exhaustive: never = projected
      return _exhaustive
    }
  }
}

const TelnyxCallControlResponseSchema = Schema.Struct({
  data: Schema.Struct({
    call_control_id: Schema.NonEmptyString,
  }),
})
export const decodeTelnyxCallControlResponse = Schema.decodeUnknownOption(TelnyxCallControlResponseSchema)
