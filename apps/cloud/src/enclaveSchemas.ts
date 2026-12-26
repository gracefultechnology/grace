// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/zoneTwoBoundary.md, "Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist"; spec/shared/auditLog.md, "Story: Append tamper-evident audit records for every sensitive event"; spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"; spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/concierge/orchestration.md, "Story: Scope and execute a concierge request with explicit approval"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"
import type { BoundaryActor, CloudEndpoint, FieldKind, ZoneTwoProjectedPayload, ZoneTwoVendor } from "@repo/platform"
import { Schema } from "effect"
import { readsReminder } from "../gen/app__calendar.ts"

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
  Schema.isPattern(/^(?:https:\/\/[a-z0-9.-]+|http:\/\/(?:localhost|127\.0\.0\.1)|capacitor:\/\/localhost)(?::\d{1,5})?$/),
)

export const EnclaveEnvSchema = Schema.Struct({
  ENCLAVE_ZONE_MODE: Schema.optionalKey(Schema.String),
  WEB_ORIGIN: ServiceOrigin,
  PUBLIC_API_ORIGIN: ServiceOrigin,
  APP_ORIGIN: Schema.optionalKey(ServiceOrigin),
  COMPANION_ORIGIN: Schema.optionalKey(ServiceOrigin),
  ENCLAVE_SYSTEM_SECRET: Schema.optionalKey(Schema.String),
  ZONE1_BAA_EXECUTED: Schema.optionalKey(ExecutedBaa),
  TELNYX_BAA_EXECUTED: Schema.optionalKey(ExecutedBaa),
  TELNYX_BAA_API_URL: Schema.optionalKey(Schema.String),
  TELNYX_BAA_API_KEY: Schema.optionalKey(Schema.String),
  TELNYX_CONNECTION_ID: Schema.optionalKey(Schema.String),
  TELNYX_POOL_DID: Schema.optionalKey(Schema.String),
  TELNYX_VOICE: Schema.optionalKey(Schema.String),
  TELNYX_FROM_NUMBER: Schema.optionalKey(Schema.String),
  LIVEKIT_BAA_URL: Schema.optionalKey(Schema.String),
  LIVEKIT_API_KEY: Schema.optionalKey(Schema.String),
  LIVEKIT_API_SECRET: Schema.optionalKey(Schema.String),
  GRACE_ENABLE_VIDEO_CALLING: Schema.optionalKey(Schema.String),
  GRACE_ENABLE_REMOTE_CONTROL: Schema.optionalKey(Schema.String),
  CARRIER_WEBHOOK_SECRET: Schema.optionalKey(Schema.String),
  AWS_REGION: Schema.optionalKey(Schema.String),
  AWS_ACCOUNT_ID: Schema.optionalKey(Schema.String),
  AWS_ACCESS_KEY_ID: Schema.optionalKey(Schema.String),
  AWS_SECRET_ACCESS_KEY: Schema.optionalKey(Schema.String),
  AWS_SESSION_TOKEN: Schema.optionalKey(Schema.String),
  KMS_HDEK_ALIAS_PREFIX: Schema.optionalKey(Schema.String),
  KMS_ENDPOINT_URL: Schema.optionalKey(Schema.String),
  KMS_API_KEY: Schema.optionalKey(Schema.String),
  S3_ENDPOINT_URL: Schema.optionalKey(Schema.String),
  S3_API_KEY: Schema.optionalKey(Schema.String),
  S3_PHI_BUCKET: Schema.optionalKey(Schema.String),
  STRIPE_API_URL: Schema.optionalKey(Schema.String),
  STRIPE_API_KEY: Schema.optionalKey(Schema.String),
  APNS_ORIGIN: Schema.optionalKey(Schema.String),
  APNS_AUTH_TOKEN: Schema.optionalKey(Schema.String),
  APNS_BUNDLE_ID: Schema.optionalKey(Schema.String),
  FCM_ORIGIN: Schema.optionalKey(Schema.String),
  FCM_PROJECT_ID: Schema.optionalKey(Schema.String),
  FCM_AUTH_TOKEN: Schema.optionalKey(Schema.String),
  RXNAV_BASE_URL: Schema.optionalKey(Schema.String),
  OPENFDA_BASE_URL: Schema.optionalKey(Schema.String),
  OPENFDA_API_KEY: Schema.optionalKey(Schema.String),
  UBER_HEALTH_API_URL: Schema.optionalKey(Schema.String),
  UBER_HEALTH_API_KEY: Schema.optionalKey(Schema.String),
  LYFT_HEALTHCARE_API_URL: Schema.optionalKey(Schema.String),
  LYFT_HEALTHCARE_API_KEY: Schema.optionalKey(Schema.String),
  GROCERY_API_URL: Schema.optionalKey(Schema.String),
  GROCERY_API_KEY: Schema.optionalKey(Schema.String),
  CHECKBOOK_API_URL: Schema.optionalKey(Schema.String),
  CHECKBOOK_API_KEY: Schema.optionalKey(Schema.String),
  PLAID_API_URL: Schema.optionalKey(Schema.String),
  PLAID_API_KEY: Schema.optionalKey(Schema.String),
  GOOGLE_PLACES_API_URL: Schema.optionalKey(Schema.String),
  GOOGLE_PLACES_API_KEY: Schema.optionalKey(Schema.String),
  CONCIERGE_HTTP_TIMEOUT_MS: Schema.optionalKey(Schema.String),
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
  ["BlooioSms", "BlooioSms"],
])

const FORBIDDEN_SYSTEM_ACTORS: ReadonlySet<string> = new Set([
  "EnclaveSystem",
  "PrivacyOfficer",
  "VaultEnclave",
  "AuditEnclaveService",
  "ProviderObserver",
  "CarrierSystem",
  "CallServer",
  "DocEnclavePipeline",
  "PharmacyObserver",
  "DriverWebhook",
  "MerchantObserver",
  "IdentityProvider",
  "TicketRouter",
  "CareCircleRelay",
  "ConciergeBroker",
  "BillingBroker",
  "PushBroker",
  "EnclaveAttester",
  "TheftSupport",
  "ProactiveScheduler",
  "ReleaseUpdater",
  "GraceRuntime",
  "B2bProgramAdmin",
  "CalleeParty",
  "ConciergeHuman",
  "BillSystem",
])

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/))
const Hex12Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{24}$/))
const Hex16Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/))
const Hex32Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
const HexCiphertext = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2})+$/))
const HexWrappedDek = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2}){16,}$/))
const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const AuditCategorySchema = Schema.Literals(["Phi", "Vault", "RemoteControl", "VoiceCall", "Auth"])
const AuditResultKindSchema = Schema.Literals(["AllowAudit", "DenyAudit", "ErrorAudit"])

export const AuditAppendBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("extendRetention"),
    targetDays: PositiveInt,
  }),
  Schema.Struct({
    category: AuditCategorySchema,
    resultKind: AuditResultKindSchema,
    actionCode: NonBlankText,
    rawPayload: Schema.optionalKey(Schema.String),
    sealBatch: Schema.optionalKey(Schema.Boolean),
  }),
])

export const PhiRouteBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("rotateHdek"),
  }),
  Schema.Struct({
    endpoint: NonBlankText,
    targetHousehold: Schema.optionalKey(PositiveInt),
  }),
])

const ZoneTwoVendorSchema = Schema.Literals([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
])

export const PushPlatformSchema = Schema.Literals(["apns", "fcm", "apns_voip"])
export type PushPlatform = typeof PushPlatformSchema.Type

export const ZoneTwoDispatchBodySchema = Schema.Struct({
  vendor: ZoneTwoVendorSchema,
  payload: Schema.Unknown,
  attachedPhi: Schema.optionalKey(Schema.String),
  zoneOnePhi: Schema.optionalKey(Schema.String),
  pushToken: Schema.optionalKey(NonBlankText),
  pushPlatform: Schema.optionalKey(PushPlatformSchema),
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
])
const CarePlanModeSchema = Schema.Literals(["Independent", "Collaborative", "ManagedMemorySupport"])
const VaultModeSchema = Schema.Literals(["SeniorFull", "SeniorAutofillOnly"])
const HazardKindSchema = Schema.Literals(["GasSmell", "WaterWontStop", "SmokeOrSparks"])
const AlertConcernSchema = Schema.Literals(["HomeProblem", "HelpAsked"])

export const CareCircleBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literals(["invite", "inviteMember"]),
    memberId: NonBlankText,
    name: NonBlankText,
    role: ActorRoleSchema,
    isVaultExecutor: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ action: Schema.Literal("accept"), memberId: NonBlankText, inviteToken: NonBlankText }),
  Schema.Struct({ action: Schema.Literals(["revoke", "revokeMember"]), memberId: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("editHouseholdParity"),
    section: Schema.Literals(["ManageSavedDetails", "ManageTabletAccessibility", "ManagePhotos", "ManageAboutHer"]),
    data: Schema.Record(Schema.String, Schema.Unknown),
  }),
  Schema.Struct({ action: Schema.Literal("changeCarePlan"), targetPlan: CarePlanModeSchema }),
  Schema.Struct({ action: Schema.Literal("requestManagedPlan") }),
  Schema.Struct({ action: Schema.Literal("declineManagedPlan") }),
  Schema.Struct({ action: Schema.Literal("setVaultMode"), targetVaultMode: VaultModeSchema }),
  Schema.Struct({ action: Schema.Literal("proposeAction") }),
  Schema.Struct({ action: Schema.Literal("seniorVeto") }),
  Schema.Struct({ action: Schema.Literal("pairCompanion"), memberId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("setVideoCallingEnabled"), on: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setRemoteControlEnabled"), on: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setScreenView"), memberId: NonBlankText, allowed: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setScreenControl"), memberId: NonBlankText, allowed: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setPhoto"), memberId: NonBlankText, hash: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("offerSeniorPhoto"), hash: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("answerSeniorPhoto"), use: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("chooseCallsHer"), memberId: NonBlankText, word: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("reportHomeHazard"), kind: HazardKindSchema }),
  Schema.Struct({ action: Schema.Literal("askSusanForHelp") }),
  Schema.Struct({ action: Schema.Literal("confirmSusanAlert"), concern: AlertConcernSchema, number: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("susanAlertTimedOut"), concern: AlertConcernSchema }),
  Schema.Struct({ action: Schema.Literal("susanAlertOffline"), concern: AlertConcernSchema }),
  Schema.Struct({ action: Schema.Literal("susanAlertBackOnline"), concern: AlertConcernSchema }),
  Schema.Struct({ action: Schema.Literal("closeHomeHazard") }),
  Schema.Struct({ action: Schema.Literal("closeHelpAlert") }),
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
  Schema.Struct({
    action: Schema.Literal("observeProviderOutcome"),
    taskId: NonBlankText,
    confirmed: Schema.Boolean,
    confirmationRef: Schema.String,
  }),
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
    action: Schema.Literal("enterHoldMonitor"),
  }),
  Schema.Struct({
    action: Schema.Literal("advanceHoldTick"),
    minutes: PositiveInt,
  }),
  Schema.Struct({
    action: Schema.Literal("resumeFromHold"),
  }),
  Schema.Struct({
    action: Schema.Literal("escalateCallToHuman"),
  }),
  Schema.Struct({
    action: Schema.Literal("bridgeWarmConference"),
    participantRef: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("voicemail"),
    callbackDisplay: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("end"),
  }),
])

export const CallingBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("syncCircle") }),
  Schema.Struct({ action: Schema.Literal("sfuJoined"), who: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("joinCall") }),
  Schema.Struct({ action: Schema.Literal("tickRing"), elapsedSec: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("confirmMissedPush") }),
  Schema.Struct({ event: Schema.Unknown }),
])

const LiveKitWebhookParticipantSchema = Schema.Struct({
  identity: Schema.String,
})

export const LiveKitWebhookEventSchema = Schema.Struct({
  event: NonBlankText,
  room: Schema.optionalKey(Schema.Struct({
    name: Schema.String,
    metadata: Schema.optionalKey(Schema.String),
  })),
  participant: Schema.optionalKey(LiveKitWebhookParticipantSchema),
})
export type LiveKitWebhookEvent = typeof LiveKitWebhookEventSchema.Type

export const LiveKitRoomMetadataSchema = Schema.Struct({
  householdId: NonBlankText,
})

export const LiveKitWebhookClaimsSchema = Schema.Struct({
  iss: NonBlankText,
  sha256: NonBlankText,
  exp: Schema.optionalKey(Schema.Number),
  nbf: Schema.optionalKey(Schema.Number),
})

const RideProviderSchema = Schema.Literals(["UberHealth", "LyftConcierge"])
const MobilitySchema = Schema.Literals(["Standard", "WheelchairAccessible", "DoorThroughDoor"])
const RiderPhoneSchema = Schema.Literals(["NoRiderPhone", "Landline", "MobilePhone"])
const TripPurposeSchema = Schema.Literals(["MedicalAppointment", "Errand"])
const WhenModeSchema = Schema.Literals(["Now", "PickupAt", "ArriveBy"])
const ReturnModeSchema = Schema.Literals(["NoReturn", "ReturnAt", "ReturnWhenReady"])
const VendorRideEventSchema = Schema.Literals(["CarArrived", "PickedUp", "DroppedOff", "NoDriverFound", "DriverCancelled", "RequestRefused"])

export const ConciergeRidesBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setUpRideVendor"), provider: RideProviderSchema }),
  Schema.Struct({
    action: Schema.Literal("configureRides"),
    fareCapCents: NonNegativeInt,
    askEveryTime: Schema.Boolean,
    mobility: MobilitySchema,
    riderPhone: RiderPhoneSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("prepareRide"),
    id: NonBlankText,
    purpose: TripPurposeSchema,
    destination: NonBlankText,
    calendarRef: Schema.String,
    whenMode: WhenModeSchema,
    whenMin: NonNegativeInt,
    travelMin: NonNegativeInt,
    returnMode: ReturnModeSchema,
    returnAtMin: NonNegativeInt,
    driverNote: Schema.String,
    medicalNote: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    action: Schema.Literal("quoteRide"),
    id: NonBlankText,
    provider: RideProviderSchema,
    fareCents: NonNegativeInt,
    fareMaxCents: NonNegativeInt,
    returnFareCents: NonNegativeInt,
    pickupEtaMin: NonNegativeInt,
    quoteRef: NonBlankText,
    expiresAt: PositiveInt,
  }),
  Schema.Struct({
    action: Schema.Literal("requestProviderQuote"),
    id: NonBlankText,
    provider: RideProviderSchema,
    pickup: Schema.Struct({
      latitude: Schema.Number,
      longitude: Schema.Number,
      address: NonBlankText,
    }),
    dropoff: Schema.Struct({
      latitude: Schema.Number,
      longitude: Schema.Number,
      address: NonBlankText,
    }),
    pickupAt: Schema.optionalKey(PositiveInt),
  }),
  Schema.Struct({ action: Schema.Literal("askCaregiverToBook"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("declineRide"), id: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("bookRide"),
    id: NonBlankText,
    pickup: Schema.optionalKey(
      Schema.Struct({
        latitude: Schema.Number,
        longitude: Schema.Number,
        address: NonBlankText,
      }),
    ),
    dropoff: Schema.optionalKey(
      Schema.Struct({
        latitude: Schema.Number,
        longitude: Schema.Number,
        address: NonBlankText,
      }),
    ),
    rider: Schema.optionalKey(
      Schema.Struct({
        firstName: NonBlankText,
        phone: NonBlankText,
      }),
    ),
  }),
  Schema.Struct({
    action: Schema.Literal("assignDriver"),
    id: NonBlankText,
    firstName: NonBlankText,
    carModel: NonBlankText,
    plate: NonBlankText,
    etaMin: NonNegativeInt,
  }),
  Schema.Struct({ action: Schema.Literal("reportRideEvent"), id: NonBlankText, vendorEvent: VendorRideEventSchema }),
  Schema.Struct({ action: Schema.Literal("cancelRide"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("requoteRide"), id: NonBlankText, whenMin: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("markNoLongerFits"), calendarRef: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("advanceRideClock"), minutes: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("triggerReadyToGoHome"), id: NonBlankText, homeId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("riderSaidReady"), id: NonBlankText, homeId: NonBlankText, vendorRef: NonBlankText }),
])

const DeliveryKindSchema = Schema.Literals(["Groceries", "Meals"])
const GroceryChannelSchema = Schema.Literals(["InstacartList", "KrogerCart", "MealSite"])
const SubstitutionPolicySchema = Schema.Literals(["PickSimilar", "AskCaregiver", "SkipAndRefund"])
const ArrivalAnswerSchema = Schema.Literals(["AllCame", "NoneCame", "SomeMissing"])

export const ConciergeGroceryBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setUpStore"), kind: DeliveryKindSchema, channel: GroceryChannelSchema }),
  Schema.Struct({
    action: Schema.Literal("configureGroceryPolicy"),
    spendCapCents: NonNegativeInt,
    askEveryTime: Schema.Boolean,
    policy: SubstitutionPolicySchema,
  }),
  Schema.Struct({ action: Schema.Literal("setStaple"), stapleName: NonBlankText, everyDays: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("removeStaple"), stapleName: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("buildReviewableCart"),
    id: NonBlankText,
    kind: DeliveryKindSchema,
    channel: GroceryChannelSchema,
    itemCount: PositiveInt,
    totalCents: NonNegativeInt,
    totalKnown: Schema.Boolean,
    restricted: Schema.Boolean,
    deliveryNote: NonBlankText,
    clinicalNote: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    action: Schema.Literal("changeCart"),
    id: NonBlankText,
    itemCount: PositiveInt,
    totalCents: NonNegativeInt,
    restricted: Schema.Boolean,
  }),
  Schema.Struct({ action: Schema.Literal("requestCoSign"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("approveGroceryCart"), id: NonBlankText, rev: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("declineGroceryCart"), id: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("submitGroceryCart"),
    id: NonBlankText,
    deliveryAddress: Schema.optionalKey(NonBlankText),
    itemSkus: Schema.optionalKey(Schema.Array(NonBlankText)),
  }),
  Schema.Struct({
    action: Schema.Literal("createShoppingListLink"),
    id: NonBlankText,
    title: NonBlankText,
    items: Schema.Array(
      Schema.Struct({
        name: NonBlankText,
        quantity: PositiveInt,
        unit: Schema.optionalKey(NonBlankText),
      }),
    ),
    linkbackUrl: Schema.optionalKey(NonBlankText),
  }),
  Schema.Struct({ action: Schema.Literal("confirmGroceryOrder"), id: NonBlankText, receiptRef: NonBlankText, windowEnd: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("observeOnTheWay"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("observeDelivered"), id: NonBlankText, missingItems: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("markUnobserved"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("answerDidItCome"), id: NonBlankText, answer: ArrivalAnswerSchema }),
  Schema.Struct({ action: Schema.Literal("settleProblem"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("cancelGroceryOrder"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("observeOrderCancelled"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("advanceDeliveryClock"), minutes: PositiveInt }),
])

const FulfilmentSchema = Schema.Literals(["Pickup", "Delivery"])
const ClinicalActionSchema = Schema.Literals(["RemindDose", "LookupLabel", "RequestRefill", "ModifyDosage", "ClinicalDiagnosis"])

export const ConciergeMedicationsBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("addMedicine"),
    medId: NonBlankText,
    name: NonBlankText,
    rxCui: NonBlankText,
    daysSupply: PositiveInt,
    refillsLeft: NonNegativeInt,
    controlled: Schema.Boolean,
    expectedCopay: NonNegativeInt,
    patientId: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    action: Schema.Literal("evaluateMedicationGuidance"),
    clinicalAction: ClinicalActionSchema,
    queryText: NonBlankText,
    responseText: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({ action: Schema.Literal("lookupDrugInfo"), queryRxCui: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("searchDrugs"), term: NonBlankText.check(Schema.isMaxLength(80)) }),
  Schema.Struct({ action: Schema.Literal("advanceDaysSupply"), medId: NonBlankText, daysElapsed: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("correctSupply"), medId: NonBlankText, daysSupply: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("setPharmacyDelivers"), delivers: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("removeMedicine"), medId: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("requestPharmacyRefill"),
    medId: NonBlankText,
    fulfilment: FulfilmentSchema,
    ivrCall: Schema.optionalKey(
      Schema.Struct({
        poolDid: NonBlankText,
        pharmacyRef: NonBlankText,
      }),
    ),
  }),
  Schema.Struct({
    action: Schema.Literal("reportPharmacyResponse"),
    medId: NonBlankText,
    observedCopay: NonNegativeInt,
    confirmationRef: NonBlankText,
  }),
  Schema.Struct({ action: Schema.Literal("resolveEscalatedRefill"), medId: NonBlankText, confirmationRef: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("completeRefill"), medId: NonBlankText }),
])

export const ConciergeBillPayBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("configureBillPolicy"),
    autoLimitCents: NonNegativeInt,
    askEveryTime: Schema.Boolean,
    carePlan: CarePlanModeSchema,
  }),
  Schema.Struct({
    action: Schema.Literal("evaluateBill"),
    payeeRef: NonBlankText,
    amountCents: PositiveInt,
    rollingAvgCents: Schema.optionalKey(NonNegativeInt),
    usePlaidRollingAvg: Schema.optionalKey(Schema.Boolean),
    payeeVerified: Schema.Boolean,
    portalSupported: Schema.Boolean,
    preferDigitalCheck: Schema.Boolean,
    fundingTokenRef: NonBlankText,
  }),
  Schema.Struct({ action: Schema.Literal("evaluateWebsiteBill"), payeeRef: NonBlankText, amountCents: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("seniorApproveBill") }),
  Schema.Struct({ action: Schema.Literal("caregiverCoSignBill"), websiteRequestId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("dispatchPayment") }),
  Schema.Struct({ action: Schema.Literal("confirmBillPayment"), confirmationRef: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("haltBillPayment"), websiteRequestId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("createPlaidLinkToken") }),
  Schema.Struct({ action: Schema.Literal("exchangePlaidPublicToken"), publicToken: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("syncPlaidTransactions"),
    itemRef: NonBlankText,
    cursor: Schema.optionalKey(Schema.String),
  }),
])

const HomeServiceCategorySchema = Schema.Literals(["Plumber", "Cleaner", "Handyman", "YardWork", "Electrician", "Errands"])
const PriceKindSchema = Schema.Literals(["FixedPrice", "PriceRange", "VisitFee"])
const UsPhoneNumber = Schema.String.check(Schema.isPattern(/^\+1[2-9]\d{2}[2-9]\d{6}$/))

export const ConciergeHomeServicesBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setUpServices"), homeAddress: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("setServiceCap"), serviceCapCents: NonNegativeInt, askEveryTime: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("addTrustedPro"), proId: NonBlankText, phone: UsPhoneNumber }),
  Schema.Struct({ action: Schema.Literal("askForHelp"), jobId: NonBlankText, category: HomeServiceCategorySchema, summary: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("requestQuotes"),
    jobId: NonBlankText,
    category: HomeServiceCategorySchema,
    summary: NonBlankText,
  }),
  Schema.Struct({ action: Schema.Literal("checkTrustedPros"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("searchGooglePlaces"), jobId: NonBlankText, categoryQuery: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("getPlaceDetails"), jobId: NonBlankText, placeId: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("placeVendorQuoteCall"),
    jobId: NonBlankText,
    proId: NonBlankText,
    businessName: NonBlankText,
    source: Schema.Literals(["TrustedPro", "PlacesSearch", "DeskFound"]),
    poolDid: UsPhoneNumber,
    destinationRef: UsPhoneNumber,
  }),
  Schema.Struct({
    action: Schema.Literal("recordVendorQuote"),
    jobId: NonBlankText,
    proId: NonBlankText,
    priceKind: PriceKindSchema,
    priceCents: NonNegativeInt,
    priceHiCents: NonNegativeInt,
    slot: PositiveInt,
    evidenceRef: NonBlankText,
  }),
  Schema.Struct({ action: Schema.Literal("recordNoQuote"), jobId: NonBlankText, proId: NonBlankText, saidNo: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("markNoneFound"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("askAPerson"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("requestHireCoSign"), jobId: NonBlankText, proId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("approveVendorQuote"), jobId: NonBlankText, proId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("declineVendorQuote"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("releaseAddressAndDispatch"), jobId: NonBlankText, proId: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("recordBookingResult"),
    jobId: NonBlankText,
    agreed: Schema.Boolean,
    evidenceRef: Schema.String,
    newPriceCents: NonNegativeInt,
    newSlot: NonNegativeInt,
  }),
  Schema.Struct({ action: Schema.Literal("markArrived"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("completeService"), jobId: NonBlankText, invoiceRef: Schema.String }),
  Schema.Struct({ action: Schema.Literal("reportNoShow"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("offerOtherPrices"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("cancelService"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("recordCancelResult"), jobId: NonBlankText, confirmed: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("observeHomeProblem"), kind: HazardKindSchema, open: Schema.Boolean }),
])

const VaultTargetSchema = Schema.Literals(["TaskContextVault", "SharedPasswordVault"])

const IsoTimestamp = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/),
  Schema.makeFilter((text: string) => Number.isFinite(Date.parse(text))),
)

const AgentPostureEvidenceSchema = Schema.Struct({
  fido2CredentialId: NonBlankText,
  authenticatorDataHex: HexCiphertext,
  clientDataHashHex: Hex32Bytes,
  fido2SignatureHex: HexCiphertext,
  vdiSessionId: NonBlankText,
  vdiPostureDigestHex: Hex32Bytes,
  verifiedAtIso: IsoTimestamp,
})

export const ConciergeHumanDeskBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("verifyAgentPosture"),
    agentId: NonBlankText,
    fido2Ok: Schema.Boolean,
    vdiOk: Schema.Boolean,
    evidence: Schema.optionalKey(AgentPostureEvidenceSchema),
  }),
  Schema.Struct({ action: Schema.Literal("claimEscalatedTicket"), ticketId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("grantJitTaskContext") }),
  Schema.Struct({ action: Schema.Literal("requestPasswordVaultAccess") }),
  Schema.Struct({ action: Schema.Literal("evaluateAccess"), target: VaultTargetSchema, reqAgent: NonBlankText, reqTicket: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("reassignTicket"), newAgentId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("closeTicket") }),
  Schema.Struct({ action: Schema.Literal("revokePosture") }),
  Schema.Struct({ action: Schema.Literal("resetClosedSession") }),
])

export const CompanionSyncAreaSchema = Schema.Literals(["digest", "calendar", "services", "notifications", "pairing", "media", "stations"])
export type CompanionSyncArea = typeof CompanionSyncAreaSchema.Type

export const CompanionSyncBodySchema = Schema.Struct({
  action: Schema.optionalKey(NonBlankText),
  expectedRevision: Schema.optionalKey(NonNegativeInt),
  data: Schema.Record(Schema.String, Schema.Unknown),
})

const StationStreamUrl = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/))

export const CompanionStationsDataSchema = Schema.Struct({
  stations: Schema.Array(Schema.Struct({
    id: NonBlankText,
    name: NonBlankText,
    genre: Schema.String,
    streamUrl: StationStreamUrl,
    addedBy: Schema.String,
  })).check(Schema.isMinLength(1)),
  onTablet: Schema.optionalKey(Schema.Array(NonBlankText)),
})

export const CompanionShowSchema = Schema.Struct({
  id: NonBlankText,
  title: NonBlankText,
  url: StationStreamUrl,
  addedBy: Schema.optionalKey(Schema.String),
})

export const CompanionPairingBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("lookupInvite"),
    code: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("lookupInvite"),
    data: Schema.Struct({ code: NonBlankText }),
  }),
  CompanionSyncBodySchema,
])

export const CompanionPushTokenBodySchema = Schema.Struct({
  deviceId: NonBlankText,
  platform: PushPlatformSchema,
  token: NonBlankText,
})

const ReminderDay = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((day: string) => new Date(`${day}T00:00:00Z`).toJSON() === `${day}T00:00:00.000Z`),
)
const ReminderDeadline = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/),
  Schema.makeFilter((text: string) => Number.isFinite(Date.parse(text))),
)

export const ReminderItemSchema = Schema.Struct({
  id: NonBlankText,
  title: NonBlankText,
  timeIso: NonBlankText,
  startDate: Schema.optionalKey(ReminderDay),
  countsFrom: Schema.optionalKey(NonNegativeInt),
  outcomeDate: Schema.optionalKey(ReminderDay),
  recurrence: Schema.optionalKey(Schema.Literals(["Daily", "OnDays", "Once"])),
  notes: Schema.optionalKey(Schema.String),
  photoRef: Schema.optionalKey(Schema.String),
  tellFamily: Schema.optionalKey(Schema.Boolean),
  days: Schema.optionalKey(Schema.Array(NonBlankText)),
  done: Schema.optionalKey(Schema.Boolean),
  outcome: Schema.optionalKey(Schema.Literals(["Done", "Skipped", "Reminded", "Missed", "Upcoming", "Snoozed"])),
  markedByCaregiver: Schema.optionalKey(Schema.Boolean),
  history: Schema.optionalKey(Schema.Record(ReminderDay, Schema.Literals(["Done", "Skipped", "Missed"]))),
  snoozedUntilIso: Schema.optionalKey(Schema.String),
  snoozes: Schema.optionalKey(NonNegativeInt),
})
export type ReminderItem = typeof ReminderItemSchema.Type

const RemindersStateDocSchema = Schema.Struct({
  reminders: Schema.Array(ReminderItemSchema),
})
export const decodeRemindersStateDoc = Schema.decodeUnknownOption(RemindersStateDocSchema)

export function clockMinutes(text: string): number | undefined {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(text.trim())
  if (!match) return undefined
  const hour = Number(match[1])
  const minutes = Number(match[2] ?? 0)
  const period = match[3]?.toLowerCase()
  if (hour > 23 || minutes > 59 || (!period && match[2] === undefined) || (period && (hour < 1 || hour > 12))) return undefined
  return (period ? (hour % 12) + (period === "pm" ? 12 : 0) : hour) * 60 + minutes
}

// spec/app/calendar.md, "The household keeps only a reminder the tablet can read, and never writes over a list it cannot read"
const ReminderWriteSchema = ReminderItemSchema.check(Schema.makeFilter((item: ReminderItem) =>
  readsReminder(
    Schema.is(ReminderDeadline)(item.timeIso) ? 0 : clockMinutes(item.timeIso) ?? -1,
    item.recurrence ?? "Daily",
    (item.days ?? []).map(Number),
  ) && (item.snoozedUntilIso === undefined || Schema.is(ReminderDeadline)(item.snoozedUntilIso)),
))

export const RemindersBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("upsert"),
    reminder: ReminderWriteSchema,
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
  Schema.Struct({
    action: Schema.Literal("complete"),
    id: NonBlankText,
    outcomeDate: Schema.optionalKey(ReminderDay),
    answeredAt: Schema.optionalKey(ReminderDeadline),
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
  Schema.Struct({
    action: Schema.Literal("skip"),
    id: NonBlankText,
    outcomeDate: Schema.optionalKey(ReminderDay),
    answeredAt: Schema.optionalKey(ReminderDeadline),
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
  Schema.Struct({
    action: Schema.Literal("snooze"),
    id: NonBlankText,
    outcomeDate: Schema.optionalKey(ReminderDay),
    snoozedUntilIso: ReminderDeadline,
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
  Schema.Struct({
    action: Schema.Literal("remove"),
    id: NonBlankText,
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
  Schema.Struct({
    action: Schema.Literal("replaceAll"),
    reminders: Schema.Array(ReminderWriteSchema),
    expectedRevision: Schema.optionalKey(NonNegativeInt),
  }),
])

const EnrichmentCarePlanTierSchema = Schema.Literals(["IndependentTier", "CollaborativeTier", "ManagedMemorySupport"])
const EnrichmentModuleSchema = Schema.Literals([
  "GamesModule",
  "RadioAndMusicModule",
  "AudiobooksAndPodcastsModule",
  "LifeStoryMemoirModule",
  "UtilityToolboxModule",
])

export const WellnessBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setQuietHours"), active: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setProactiveOptOut"), optedOut: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("offerCheckIn") }),
  Schema.Struct({ action: Schema.Literal("snoozeCheckIn") }),
  Schema.Struct({ action: Schema.Literal("completeCheckIn") }),
  Schema.Struct({ action: Schema.Literal("resetDailyCheckIns") }),
  Schema.Struct({ action: Schema.Literal("setCarePlanTier"), tier: EnrichmentCarePlanTierSchema }),
  Schema.Struct({ action: Schema.Literal("toggleModule"), modKind: EnrichmentModuleSchema, enable: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("openModule"), modKind: EnrichmentModuleSchema }),
  Schema.Struct({ action: Schema.Literal("closeModule") }),
  Schema.Struct({ action: Schema.Literal("applyApprovedTileChange"), nextCount: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("attemptCallOverlay"), modKind: EnrichmentModuleSchema }),
])

const DevicePlatformSchema = Schema.Literals(["StockAndroidTablet", "AospGraceTablet", "CompanionIos", "CompanionAndroid"])
const AttestationKindSchema = Schema.Literals([
  "AttestNone",
  "PlayIntegrityVerified",
  "AppleAppAttestVerified",
  "AospKeyAttestAvbVerified",
  "AttestFailed",
])

const DeviceAttestationEvidenceSchema = Schema.Struct({
  nonce: NonBlankText,
  token: NonBlankText,
  certificateChainSha256Hex: Hex32Bytes,
  signatureHex: HexCiphertext,
  verifiedBootDigestHex: Schema.optionalKey(Hex32Bytes),
  issuedAtIso: ReminderDeadline,
})

export const DeviceHardeningBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("enroll"), deviceId: Schema.optionalKey(NonBlankText), platform: DevicePlatformSchema }),
  Schema.Struct({
    action: Schema.Literal("issueAttestedLease"),
    deviceId: Schema.optionalKey(NonBlankText),
    att: AttestationKindSchema,
    avbOk: Schema.Boolean,
    evidence: Schema.optionalKey(DeviceAttestationEvidenceSchema),
  }),
  Schema.Struct({ action: Schema.Literal("failAttestation"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("unlockVault"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("startRemoteControl"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("advanceIdle"), deviceId: Schema.optionalKey(NonBlankText), deltaSec: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("recordActivity"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("remoteLockStolen"), deviceId: Schema.optionalKey(NonBlankText), offlineSpan: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("destroyHardwareKeystore"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("eraseLocalFiles"), deviceId: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("destroyKeystoreThenErase"), deviceId: Schema.optionalKey(NonBlankText) }),
])

export const ComplianceB2bBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("setChannel"),
    channel: Schema.Literals(["ConsumerD2c", "B2bClinicianProgram"]),
  }),
  Schema.Struct({
    action: Schema.Literal("export"),
    questionnaireId: NonBlankText,
    requestedScored: Schema.optionalKey(Schema.Boolean),
  }),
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
    allowExternalCall: Schema.optionalKey(Schema.Boolean),
    highSensitivity: Schema.optionalKey(Schema.Boolean),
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
export const decodeConciergeTaskBody = Schema.decodeUnknownOption(ConciergeTaskBodySchema)
export const decodeConciergeVoiceBody = Schema.decodeUnknownOption(ConciergeVoiceBodySchema)
export const isUrgentHomeAlert = Schema.is(Schema.Struct({ action: Schema.Literals(["reportHomeHazard", "askSusanForHelp"]) }))
const HouseholdFileIdSchema = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9-]{8,64}$/))
const Sha256HexSchema = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
const AnnouncedFileFields = {
  action: Schema.Literal("announce"),
  mediaId: HouseholdFileIdSchema,
  name: NonBlankText.check(Schema.isMaxLength(200)),
  contentType: Schema.String,
  bytes: Schema.Int,
  sha256: Sha256HexSchema,
}

export const MediaBodySchema = Schema.Union([
  Schema.Struct({ ...AnnouncedFileFields, kind: Schema.Literal("HouseholdPhoto") }),
  Schema.Struct({ ...AnnouncedFileFields, kind: Schema.Literal("HouseholdPaper"), words: Schema.String }),
  Schema.Struct({
    action: Schema.Literal("received"),
    mediaId: HouseholdFileIdSchema,
    deviceId: NonBlankText.check(Schema.isMaxLength(128)),
    sha256: Sha256HexSchema,
  }),
])

export const isHouseholdFileId = Schema.is(HouseholdFileIdSchema)
export const decodeMediaBody = Schema.decodeUnknownOption(MediaBodySchema)
export const decodeDocumentActionBody = Schema.decodeUnknownOption(DocumentActionBodySchema)
export const decodeCallingBody = Schema.decodeUnknownOption(CallingBodySchema)
export const decodeLiveKitWebhookEvent = Schema.decodeUnknownOption(LiveKitWebhookEventSchema)
export const decodeLiveKitWebhookClaims = Schema.decodeUnknownOption(LiveKitWebhookClaimsSchema)
export const decodeLiveKitRoomMetadata = Schema.decodeUnknownOption(LiveKitRoomMetadataSchema)
export const decodeConciergeRidesBody = Schema.decodeUnknownOption(ConciergeRidesBodySchema)
export const decodeConciergeGroceryBody = Schema.decodeUnknownOption(ConciergeGroceryBodySchema)
export const decodeConciergeMedicationsBody = Schema.decodeUnknownOption(ConciergeMedicationsBodySchema)
export const decodeConciergeBillPayBody = Schema.decodeUnknownOption(ConciergeBillPayBodySchema)
export const decodeConciergeHomeServicesBody = Schema.decodeUnknownOption(ConciergeHomeServicesBodySchema)
export const ProviderAdapterNameSchema = Schema.Literals([
  "Checkbook",
  "UberHealth",
  "LyftConcierge",
  "Instacart",
  "GroceryMerchant",
])
export type ProviderAdapterName = typeof ProviderAdapterNameSchema.Type

export const ProviderEventBodySchema = Schema.Struct({
  provider: ProviderAdapterNameSchema,
  eventId: NonBlankText,
  providerRef: NonBlankText,
  operationKey: Schema.optionalKey(NonBlankText),
  eventType: NonBlankText,
  status: NonBlankText,
  occurredAt: NonBlankText,
  evidence: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
})

export const ConciergeOperationsBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("reconcile"),
    operationId: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("markStaleUncertain"),
    operationId: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("resolveManual"),
    operationId: NonBlankText,
    confirmed: Schema.Boolean,
    providerRef: Schema.optionalKey(Schema.String),
    evidenceRef: NonBlankText,
  }),
])

export const decodeConciergeHumanDeskBody = Schema.decodeUnknownOption(ConciergeHumanDeskBodySchema)
export const decodeConciergeOperationsBody = Schema.decodeUnknownOption(ConciergeOperationsBodySchema)
export const decodeProviderEventBody = Schema.decodeUnknownOption(ProviderEventBodySchema)
export const decodeCompanionSyncBody = Schema.decodeUnknownOption(CompanionSyncBodySchema)
export const decodeCompanionStationsData = Schema.decodeUnknownOption(CompanionStationsDataSchema)
export const decodeCompanionShow = Schema.decodeUnknownOption(CompanionShowSchema)
export const decodeCompanionPairingBody = Schema.decodeUnknownOption(CompanionPairingBodySchema)
export const decodeCompanionPushTokenBody = Schema.decodeUnknownOption(CompanionPushTokenBodySchema)
export const decodeRemindersBody = Schema.decodeUnknownOption(RemindersBodySchema)
export const decodeWellnessBody = Schema.decodeUnknownOption(WellnessBodySchema)
export const decodeDeviceHardeningBody = Schema.decodeUnknownOption(DeviceHardeningBodySchema)
export const decodeComplianceB2bBody = Schema.decodeUnknownOption(ComplianceB2bBodySchema)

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
