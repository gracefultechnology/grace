// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/zoneTwoBoundary.md, "Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist"; spec/shared/auditLog.md, "Story: Append tamper-evident audit records for every sensitive event"; spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"; spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/shared/emergencyResponse.md, "Story: Issue 15-minute Emergency Medical Break-Glass strictly barred from vault and billing"; spec/concierge/orchestration.md, "Story: Scope and execute a concierge request with explicit approval"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"
import type { CloudEndpoint, FieldKind, ZoneTwoProjectedPayload } from "@repo/platform"
import { Schema } from "effect"

export interface EnclaveDbClient {
  query(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: ReadonlyArray<Readonly<Record<string, unknown>>> }>
}

export interface EnclaveEnv {
  readonly ENCLAVE_ZONE_MODE?: string
}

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
const AuditActorSchema = Schema.Literals([
  "AuditSenior",
  "AuditPrimaryCaregiver",
  "AuditCaregiver",
  "AuditConcierge",
  "AuditResponder",
  "AuditEnclaveService",
])

export const AuditAppendBodySchema = Schema.Struct({
  category: AuditCategorySchema,
  resultKind: AuditResultKindSchema,
  actionCode: NonBlankText,
  rawPayload: Schema.optionalKey(Schema.String),
  sealBatch: Schema.optionalKey(Schema.Boolean),
  by: AuditActorSchema,
})

const EnclaveActorSchema = Schema.Literals(["HouseholdMember", "CaregiverAdmin", "PrivacyOfficer", "EnclaveSystem"])

export const PhiRouteBodySchema = Schema.Struct({
  rlsHousehold: PositiveInt,
  kmsHousehold: PositiveInt,
  endpoint: NonBlankText,
  baaExecuted: Schema.Boolean,
  by: EnclaveActorSchema,
})

const ZoneTwoVendorSchema = Schema.Literals([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
])

const BoundaryActorSchema = Schema.Literals(["ConciergeBroker", "BillingBroker", "PushBroker"])

const FieldKindSchema = Schema.Literals([
  "OpaqueHouseholdIdField",
  "GenericPlanCodeField",
  "OpaqueEventIdField",
  "GenericPushCategoryField",
  "DeliveryAddressField",
  "CurbsideMobilityNoteField",
  "ItemSkuListField",
  "PlaceCategoryQueryField",
  "MedicalDiagnosisField",
  "MedicationNameField",
  "ClinicSpecialtyField",
  "UnlistedCustomField",
])

export const ZoneTwoDispatchBodySchema = Schema.Struct({
  vendor: ZoneTwoVendorSchema,
  payload: Schema.Unknown,
  fieldKind: Schema.optionalKey(FieldKindSchema),
  publicValue: Schema.optionalKey(Schema.String),
  attachedPhi: Schema.optionalKey(Schema.String),
  zoneOnePhi: Schema.optionalKey(Schema.String),
  by: Schema.optionalKey(BoundaryActorSchema),
})

export const PrivacyShredBodySchema = Schema.Struct({
  targetHousehold: Schema.optionalKey(PositiveInt),
  requestActor: Schema.optionalKey(EnclaveActorSchema),
  shredActor: Schema.optionalKey(EnclaveActorSchema),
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
  Schema.Struct({ action: Schema.Literal("invite"), memberId: NonBlankText, role: ActorRoleSchema, by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("accept"), memberId: NonBlankText, by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("revoke"), memberId: NonBlankText, by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("changeCarePlan"), targetPlan: CarePlanModeSchema, by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("setVaultMode"), targetVaultMode: VaultModeSchema, by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("proposeAction"), by: ActorRoleSchema }),
  Schema.Struct({ action: Schema.Literal("seniorVeto"), by: ActorRoleSchema }),
])

const VaultActorSchema = Schema.Literals([
  "VaultSenior",
  "VaultPrimaryCaregiver",
  "VaultCaregiverEditor",
  "VaultExecutor",
  "VaultConcierge",
  "VaultResponder",
  "VaultEnclave",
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
    by: VaultActorSchema,
  }),
  Schema.Struct({
    kind: Schema.Literal("wrappedKek"),
    memberId: NonBlankText,
    envelope: WrappedKekEnvelopeSchema,
    by: VaultActorSchema,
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
    by: VaultActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("initiate"),
    executorShare: ShamirShareBodySchema,
    by: VaultActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("advance"),
    deltaHours: PositiveInt,
    by: VaultActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("veto"),
    by: VaultActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("complete"),
    executorShare: Schema.optionalKey(ShamirShareBodySchema),
    enclaveShare: Schema.optionalKey(ShamirShareBodySchema),
    by: VaultActorSchema,
  }),
])

const ConciergeActorSchema = Schema.Literals([
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "ConciergeAi",
  "ConciergeHuman",
  "ProviderObserver",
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
    carePlan: CarePlanModeSchema,
    vaultSlice: ContextSliceSchema,
    budgetCapCents: NonNegativeInt,
    requestsVault: Schema.optionalKey(Schema.Boolean),
    by: ConciergeActorSchema,
  }),
  Schema.Struct({ action: Schema.Literal("beginAiExecution"), taskId: NonBlankText, by: ConciergeActorSchema }),
  Schema.Struct({
    action: Schema.Literal("presentQuote"),
    taskId: NonBlankText,
    amountCents: NonNegativeInt,
    evidenceRef: NonBlankText,
    by: ConciergeActorSchema,
  }),
  Schema.Struct({ action: Schema.Literal("approveQuote"), taskId: NonBlankText, rev: PositiveInt, by: ConciergeActorSchema }),
  Schema.Struct({ action: Schema.Literal("submitApprovedTask"), taskId: NonBlankText, rev: PositiveInt, by: ConciergeActorSchema }),
  Schema.Struct({ action: Schema.Literal("escalateToHuman"), taskId: NonBlankText, by: ConciergeActorSchema }),
  Schema.Struct({
    action: Schema.Literal("observeProviderOutcome"),
    taskId: NonBlankText,
    confirmed: Schema.Boolean,
    confirmationRef: Schema.String,
    by: ConciergeActorSchema,
  }),
  Schema.Struct({ action: Schema.Literal("cancelTask"), taskId: NonBlankText, by: ConciergeActorSchema }),
])

const VoiceActorSchema = Schema.Literals([
  "SeniorOwner",
  "PrimaryCaregiver",
  "ConciergeAi",
  "ConciergeHuman",
  "CalleeParty",
  "CarrierSystem",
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
    baaExecuted: Schema.optionalKey(Schema.Boolean),
    enclaveHouseholdId: Schema.optionalKey(PositiveInt),
    kmsHouseholdId: Schema.optionalKey(PositiveInt),
    deliverDisclosure: Schema.optionalKey(Schema.Boolean),
    disclosureText: Schema.optionalKey(NonBlankText),
    consentChoice: Schema.optionalKey(ConsentStateSchema),
    by: VoiceActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("inbound"),
    inboundKind: InboundKindSchema,
    by: VoiceActorSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("voicemail"),
    poolDid: NonBlankText,
    destinationRef: NonBlankText,
    brandedReason: NonBlankText,
    callbackDisplay: NonBlankText,
    by: VoiceActorSchema,
  }),
])

const SosTierSchema = Schema.Literals(["Tier0CaregiverAnd911", "Tier1UlDispatch"])
const EmergencyActorSchema = Schema.Literals([
  "SosSenior",
  "SosPrimaryCaregiver",
  "SosConciergeDualApproved",
  "SosEmergencyResponder",
  "SosEnclaveHost",
])
const BreakGlassCapabilitySchema = Schema.Literals([
  "ReadEmergencyMedicalProfile",
  "ReadDnrPolstAndInsurance",
  "AccessPasswordVault",
  "ExecuteBillPayOrFinancial",
])

export const EmergencySosBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("configureTier"), tier: SosTierSchema, executedBaa: Schema.Boolean, by: EmergencyActorSchema }),
  Schema.Struct({ action: Schema.Literal("triggerSos"), by: EmergencyActorSchema }),
  Schema.Struct({ action: Schema.Literal("dial911"), by: EmergencyActorSchema }),
  Schema.Struct({ action: Schema.Literal("resolve"), by: EmergencyActorSchema }),
  Schema.Struct({ action: Schema.Literal("completeReview"), by: EmergencyActorSchema }),
])

export const EmergencyBreakGlassBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("invoke"),
    by: EmergencyActorSchema,
    capability: Schema.optionalKey(BreakGlassCapabilitySchema),
  }),
  Schema.Struct({
    action: Schema.Literal("checkCapability"),
    capability: BreakGlassCapabilitySchema,
    by: EmergencyActorSchema,
  }),
  Schema.Struct({ action: Schema.Literal("reattest"), by: EmergencyActorSchema }),
  Schema.Struct({ action: Schema.Literal("tick"), elapsedMin: PositiveInt, by: EmergencyActorSchema }),
])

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

/** @throws {never} */
export function resolveCloudEndpoint(raw: string): CloudEndpoint {
  return RESOLVED_CLOUD_ENDPOINTS.get(raw) ?? "ZoneTwoVendorEndpoint"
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

/** @throws {Error} */
export function parseJsonStrict(raw: string): unknown {
  return JSON.parse(raw)
}
