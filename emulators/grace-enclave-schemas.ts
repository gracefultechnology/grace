import { createHash, createHmac } from "node:crypto";
import { Option, Schema } from "effect";

export const GENESIS_AUDIT_HASH_HEX = "0".repeat(64);
export const MIN_WORM_RETENTION_DAYS = 2190;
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

export const ALL_CLOUD_ENDPOINTS = [
  ...ZONE_ONE_BAA_ENDPOINTS,
  "CloudflareOrangeProxy",
  "RailwayProDb",
  "CloudflareWorkersAi",
  "NonBaaCartesia",
  "ZoneTwoVendorEndpoint",
] as const;

export type CloudEndpoint = (typeof ALL_CLOUD_ENDPOINTS)[number];

const ZONE_ONE_SET: ReadonlySet<string> = new Set(ZONE_ONE_BAA_ENDPOINTS);
const ALL_ENDPOINT_SET: ReadonlySet<string> = new Set(ALL_CLOUD_ENDPOINTS);

export function isZoneOneBaaEndpoint(endpoint: string): boolean {
  return ZONE_ONE_SET.has(endpoint);
}

export function isKnownCloudEndpoint(endpoint: string): endpoint is CloudEndpoint {
  return ALL_ENDPOINT_SET.has(endpoint);
}

const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/));
const Hex12Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{24}$/));
const Hex16Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/));
const Hex32Bytes = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/));
const HexCiphertext = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2})+$/));
const HexWrappedDek = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{2}){16,}$/));
const PositiveInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));
const NonNegativeInt = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

export const AuditCategorySchema = Schema.Literals(["Phi", "Vault", "RemoteControl", "VoiceCall", "Auth"]);
export type AuditCategory = typeof AuditCategorySchema.Type;
export const AuditResultKindSchema = Schema.Literals(["AllowAudit", "DenyAudit", "ErrorAudit"]);
export type AuditResultKind = typeof AuditResultKindSchema.Type;
export type AuditActor =
  | "AuditSenior"
  | "AuditPrimaryCaregiver"
  | "AuditCaregiver"
  | "AuditConcierge"
  | "AuditEnclaveService";

export const ActorRoleSchema = Schema.Literals([
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "FamilyMember",
  "CareHelper",
  "ConciergeAgent",
]);
export type ActorRole = typeof ActorRoleSchema.Type;
export type EnclaveCallerRole = ActorRole | "SystemService";

export const CarePlanModeSchema = Schema.Literals(["Independent", "Collaborative", "ManagedMemorySupport"]);
export type CarePlanMode = typeof CarePlanModeSchema.Type;
export const VaultModeSchema = Schema.Literals(["SeniorFull", "SeniorAutofillOnly"]);
export type VaultMode = typeof VaultModeSchema.Type;
export const AccessLevelSchema = Schema.Literals(["CallOnly", "SeeScreen", "HelpOnScreen"]);
export type AccessLevel = typeof AccessLevelSchema.Type;
export const HazardKindSchema = Schema.Literals(["GasSmell", "WaterWontStop", "SmokeOrSparks"]);
export type HazardKind = typeof HazardKindSchema.Type;
export const AlertConcernSchema = Schema.Literals(["HomeProblem", "HelpAsked"]);
export type AlertConcern = typeof AlertConcernSchema.Type;

export const AuditAppendBodySchema = Schema.Struct({
  category: AuditCategorySchema,
  resultKind: AuditResultKindSchema,
  actionCode: NonBlankText,
  rawPayload: Schema.optionalKey(Schema.String),
  sealBatch: Schema.optionalKey(Schema.Boolean),
});

export const PhiRouteBodySchema = Schema.Struct({
  endpoint: NonBlankText,
  targetHousehold: Schema.optionalKey(PositiveInt),
});

export const ZoneTwoVendorSchema = Schema.Literals([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
]);
export type ZoneTwoVendor = typeof ZoneTwoVendorSchema.Type;

export const ZoneTwoDispatchBodySchema = Schema.Struct({
  vendor: ZoneTwoVendorSchema,
  payload: Schema.Unknown,
  attachedPhi: Schema.optionalKey(Schema.String),
  zoneOnePhi: Schema.optionalKey(Schema.String),
});

export const PrivacyShredBodySchema = Schema.Struct({
  confirmHouseholdId: Schema.optionalKey(NonBlankText),
});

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
  Schema.Struct({ action: Schema.Literal("requestManagedPlan") }),
  Schema.Struct({ action: Schema.Literal("declineManagedPlan") }),
  Schema.Struct({ action: Schema.Literal("setVaultMode"), targetVaultMode: VaultModeSchema }),
  Schema.Struct({ action: Schema.Literal("proposeAction") }),
  Schema.Struct({ action: Schema.Literal("seniorVeto") }),
  Schema.Struct({ action: Schema.Literal("pairCompanion"), memberId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("setAccess"), memberId: NonBlankText, level: AccessLevelSchema }),
  Schema.Struct({ action: Schema.Literal("setBenefitsAccess"), memberId: NonBlankText, on: Schema.Boolean }),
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
]);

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
});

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
]);

const ShamirShareBodySchema = Schema.Struct({
  index: Schema.Literals([1, 2]),
  bytesHex: HexCiphertext,
  commitmentHex: Hex32Bytes,
});

export const VaultRecoveryBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("escrow"),
    enclaveShareCiphertextHex: HexCiphertext,
    enclaveShareCommitmentHex: Hex32Bytes,
    executorMemberId: Schema.optionalKey(NonBlankText),
  }),
  Schema.Struct({ action: Schema.Literal("initiate"), executorShare: ShamirShareBodySchema }),
  Schema.Struct({ action: Schema.Literal("veto") }),
  Schema.Struct({ action: Schema.Literal("complete"), executorShare: ShamirShareBodySchema, enclaveShare: ShamirShareBodySchema }),
]);

const ContextSliceSchema = Schema.Literals([
  "NoSlice",
  "AppointmentSlice",
  "RideSlice",
  "GrocerySlice",
  "MedicationSlice",
  "BillSlice",
  "HomeServiceSlice",
]);

export const ConciergeTaskBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("intake"),
    taskId: NonBlankText,
    vaultSlice: ContextSliceSchema,
    budgetCapCents: NonNegativeInt,
    requestsVault: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ action: Schema.Literal("beginAiExecution"), taskId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("presentQuote"), taskId: NonBlankText, amountCents: NonNegativeInt, evidenceRef: NonBlankText }),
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
]);

const CallerIdSourceSchema = Schema.Literals(["NoCallerId", "SharedAttestedPoolDid", "SeniorPersonalNumber"]);
const AttestationLevelSchema = Schema.Literals(["NoAttestation", "StirShakenA", "StirShakenB", "StirShakenC"]);
const InboundKindSchema = Schema.Literals(["ColdUnmatchedInbound", "MatchedRedialWindow"]);
const ConsentStateSchema = Schema.Literals(["ConsentPending", "ConsentGranted", "ConsentNotesRefused", "ConsentAiRefused"]);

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
  Schema.Struct({ action: Schema.Literal("disclose"), disclosureText: Schema.optionalKey(NonBlankText) }),
  Schema.Struct({ action: Schema.Literal("consent"), consentChoice: ConsentStateSchema }),
  Schema.Struct({ action: Schema.Literal("inbound"), inboundKind: InboundKindSchema }),
  Schema.Struct({ action: Schema.Literal("voicemail"), callbackDisplay: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("enterHoldMonitor") }),
  Schema.Struct({ action: Schema.Literal("advanceHoldTick"), minutes: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("resumeFromHold") }),
  Schema.Struct({
    action: Schema.Literal("bridgeWarmConference"),
    destinationRef: Schema.optionalKey(NonBlankText),
    livekitRoom: Schema.optionalKey(NonBlankText),
  }),
  Schema.Struct({ action: Schema.Literal("escalateCallToHuman") }),
  Schema.Struct({ action: Schema.Literal("end") }),
]);

export const CALLING_EVENT_TYPES: ReadonlySet<string> = new Set([
  "syncCircle",
  "syncSetUp",
  "placeCall",
  "ringFromPhone",
  "confirmRingDelivered",
  "sfuJoined",
  "tickRing",
  "confirmMissedPush",
  "invitePerson",
  "cancelCall",
  "answerCall",
  "declineCall",
  "leaveCall",
  "expireInvite",
  "setMic",
  "setCamera",
  "linkChanged",
  "reconnectExpired",
  "setQuietHours",
  "ringAnyway",
  "askToJoin",
  "turnDownJoin",
  "askScreen",
  "withdrawAsk",
  "startSharing",
  "refuseShare",
  "tickShare",
  "confirmBiometric",
  "takeControl",
  "giveBackControl",
  "seniorTouch",
  "startGraceSteps",
  "resumeGraceSteps",
  "endGraceSteps",
  "showScreen",
  "advanceViewport",
  "sendScreenMsg",
  "seniorKillSwitch",
  "stopSharing",
  "stopSeeing",
  "letGraceHelpTap",
]);

export const CallingBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("syncCircle") }),
  Schema.Struct({ action: Schema.Literal("sfuJoined"), who: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("tickRing"), elapsedSec: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("confirmMissedPush") }),
  Schema.Struct({
    event: Schema.Struct({
      type: NonBlankText,
    }),
  }),
]);

const BenefitsFieldKeySchema = Schema.Literals([
  "Residence",
  "BirthDay",
  "HouseholdSize",
  "MonthlyIncome",
  "CountableAssets",
  "MedicareA",
  "MedicareB",
  "MedicareD",
  "Medicaid",
  "DisabilityBenefit",
  "DailyHelp",
  "CitizenOrQualified",
  "Homeowner",
  "PaysHeating",
  "Veteran",
]);

const BenefitsFactValueSchema = Schema.Union([
  Schema.Struct({ tag: Schema.Literal("Amount"), lo: NonNegativeInt, hi: NonNegativeInt }),
  Schema.Struct({ tag: Schema.Literal("YesNo"), yes: Schema.Boolean }),
  Schema.Struct({ tag: Schema.Literal("OnDay"), day: Schema.Int }),
  Schema.Struct({ tag: Schema.Literal("Count"), n: PositiveInt }),
  Schema.Struct({ tag: Schema.Literal("Place"), stateCode: NonBlankText, countyFips: Schema.String }),
]);

const BenefitsEvidenceSchema = Schema.Literals(["NoEvidence", "ConfirmationPage", "AgencyEmail", "LetterConfirmed"]);
const BenefitsLetterSaysSchema = Schema.Literals(["SaysApproved", "SaysDenied", "AsksForMore"]);

export const BenefitsBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setFact"), key: BenefitsFieldKeySchema, value: BenefitsFactValueSchema }),
  Schema.Struct({ action: Schema.Literal("proposeFact"), key: BenefitsFieldKeySchema, value: BenefitsFactValueSchema, doc: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("confirmFact"), key: BenefitsFieldKeySchema }),
  Schema.Struct({ action: Schema.Literal("observeDay"), day: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("sayNotForMe"), programId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("prepareCase"), caseId: NonBlankText, programId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("openAgencySite"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("recordTap"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("feeAsked"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("revisePacket"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("recordEvidence"), caseId: NonBlankText, evidence: BenefitsEvidenceSchema }),
  Schema.Struct({ action: Schema.Literal("confirmLetter"), caseId: NonBlankText, says: BenefitsLetterSaysSchema, date: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("answerMoreAsked"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("withdrawCase"), caseId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("syncEditorAccess"), on: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("markAlreadyHas"), programId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("loadCatalog"), cat: Schema.Unknown }),
]);

const RideProviderSchema = Schema.Literals(["UberHealth", "LyftConcierge"]);
const MobilitySchema = Schema.Literals(["Standard", "WheelchairAccessible", "DoorThroughDoor"]);
const RiderPhoneSchema = Schema.Literals(["NoRiderPhone", "Landline", "MobilePhone"]);
const TripPurposeSchema = Schema.Literals(["MedicalAppointment", "Errand"]);
const WhenModeSchema = Schema.Literals(["Now", "PickupAt", "ArriveBy"]);
const ReturnModeSchema = Schema.Literals(["NoReturn", "ReturnAt", "ReturnWhenReady"]);
const VendorRideEventSchema = Schema.Literals(["CarArrived", "PickedUp", "DroppedOff", "NoDriverFound", "DriverCancelled", "RequestRefused"]);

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
    driverNote: NonBlankText,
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
  Schema.Struct({ action: Schema.Literal("askCaregiverToBook"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("declineRide"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("bookRide"), id: NonBlankText }),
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
]);

const DeliveryKindSchema = Schema.Literals(["Groceries", "Meals"]);
const GroceryChannelSchema = Schema.Literals(["InstacartList", "KrogerCart", "MealSite"]);
const SubstitutionPolicySchema = Schema.Literals(["PickSimilar", "AskCaregiver", "SkipAndRefund"]);
const ArrivalAnswerSchema = Schema.Literals(["AllCame", "NoneCame", "SomeMissing"]);

export const ConciergeGroceryBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setUpStore"), kind: DeliveryKindSchema }),
  Schema.Struct({
    action: Schema.Literal("configureGroceryPolicy"),
    spendCapCents: NonNegativeInt,
    askEveryTime: Schema.Boolean,
    policy: SubstitutionPolicySchema,
  }),
  Schema.Struct({ action: Schema.Literal("setStaple"), stapleName: NonBlankText, everyDays: PositiveInt }),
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
  Schema.Struct({ action: Schema.Literal("confirmGroceryOrder"), id: NonBlankText, receiptRef: NonBlankText, windowEnd: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("observeOnTheWay"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("observeDelivered"), id: NonBlankText, missingItems: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("markUnobserved"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("answerDidItCome"), id: NonBlankText, answer: ArrivalAnswerSchema }),
  Schema.Struct({ action: Schema.Literal("settleProblem"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("cancelGroceryOrder"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("observeOrderCancelled"), id: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("advanceDeliveryClock"), minutes: PositiveInt }),
]);

const FulfilmentSchema = Schema.Literals(["Pickup", "Delivery"]);
const ClinicalActionSchema = Schema.Literals(["RemindDose", "LookupLabel", "RequestRefill", "ModifyDosage", "ClinicalDiagnosis"]);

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
  Schema.Struct({ action: Schema.Literal("advanceDaysSupply"), medId: NonBlankText, daysElapsed: PositiveInt }),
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
]);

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
  Schema.Struct({ action: Schema.Literal("seniorApproveBill") }),
  Schema.Struct({ action: Schema.Literal("caregiverCoSignBill") }),
  Schema.Struct({ action: Schema.Literal("dispatchPayment") }),
  Schema.Struct({ action: Schema.Literal("confirmBillPayment"), confirmationRef: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("haltBillPayment") }),
]);

const HomeServiceCategorySchema = Schema.Literals(["Plumber", "Cleaner", "Handyman", "YardWork", "Electrician", "Errands"]);
const PriceKindSchema = Schema.Literals(["FixedPrice", "PriceRange", "VisitFee"]);
const ProSourceSchema = Schema.Literals(["TrustedPro", "GooglePlaces"]);

export const ConciergeHomeServicesBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setUpServices"), homeAddress: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("setServiceCap"), serviceCapCents: NonNegativeInt, askEveryTime: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("addTrustedPro"), proId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("askForHelp"), jobId: NonBlankText, category: HomeServiceCategorySchema, summary: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("checkTrustedPros"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("searchGooglePlaces"), jobId: NonBlankText, categoryQuery: NonBlankText }),
  Schema.Struct({
    action: Schema.Literal("placeVendorQuoteCall"),
    jobId: NonBlankText,
    proId: NonBlankText,
    source: Schema.optionalKey(ProSourceSchema),
    poolDid: NonBlankText,
    destinationRef: NonBlankText,
  }),
  Schema.Struct({
    action: Schema.Literal("recordVendorQuote"),
    jobId: NonBlankText,
    proId: NonBlankText,
    priceKind: PriceKindSchema,
    priceCents: NonNegativeInt,
    priceHiCents: NonNegativeInt,
    slot: PositiveInt,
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
  Schema.Struct({ action: Schema.Literal("completeService"), jobId: NonBlankText, invoiceRef: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("reportNoShow"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("offerOtherPrices"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("cancelService"), jobId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("recordCancelResult"), jobId: NonBlankText, confirmed: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("observeHomeProblem"), kind: HazardKindSchema, open: Schema.Boolean }),
]);

const VaultTargetSchema = Schema.Literals(["TaskContextVault", "SharedPasswordVault"]);

export const ConciergeHumanDeskBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("verifyAgentPosture"), agentId: NonBlankText, fido2Ok: Schema.Boolean, vdiOk: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("claimEscalatedTicket"), ticketId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("grantJitTaskContext") }),
  Schema.Struct({ action: Schema.Literal("requestPasswordVaultAccess") }),
  Schema.Struct({ action: Schema.Literal("evaluateAccess"), target: VaultTargetSchema, reqAgent: NonBlankText, reqTicket: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("reassignTicket"), newAgentId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("closeTicket") }),
  Schema.Struct({ action: Schema.Literal("revokePosture") }),
  Schema.Struct({ action: Schema.Literal("resetClosedSession") }),
]);

export const CompanionSyncBodySchema = Schema.Struct({
  action: Schema.optionalKey(NonBlankText),
  expectedRevision: Schema.optionalKey(NonNegativeInt),
  data: Schema.Record(Schema.String, Schema.Unknown),
});

export const CompanionPushTokenBodySchema = Schema.Struct({
  platform: Schema.Literals(["apns", "fcm"]),
  token: NonBlankText,
  deviceId: Schema.optionalKey(NonBlankText),
  voip: Schema.optionalKey(Schema.Boolean),
});

export const DocCategorySchema = Schema.Literals([
  "InsuranceCard",
  "MedicationSchedule",
  "CareProviderContact",
  "LegalDirective",
  "HomeTroubleshootingGuide",
  "CareRoutineAndLifeStory",
  "CallAndServiceHistory",
  "GeneralDocument",
]);
export type DocCategory = typeof DocCategorySchema.Type;

export const DocVisibilityScopeSchema = Schema.Literals(["SeniorAndCaregiver", "CaregiverOnly"]);
export type DocVisibilityScope = typeof DocVisibilityScopeSchema.Type;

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
]);

export const RemindersBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("upsert"),
    reminderId: NonBlankText,
    title: NonBlankText,
    dueIso: Schema.optionalKey(NonBlankText),
    recurrence: Schema.optionalKey(Schema.String),
    completed: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ action: Schema.Literal("complete"), reminderId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("snooze"), reminderId: NonBlankText, minutes: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("delete"), reminderId: NonBlankText }),
  Schema.Struct({ action: Schema.Literal("sync"), reminders: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)) }),
]);

const EnrichmentModuleSchema = Schema.Literals(["MusicRadio", "VideoClips", "MemoryPrompts", "FamilyPhotos", "DailyCheckIn"]);

export const WellnessBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("setQuietHours"), active: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("setProactiveOptOut"), optedOut: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("offerCheckIn") }),
  Schema.Struct({ action: Schema.Literal("snoozeCheckIn") }),
  Schema.Struct({ action: Schema.Literal("completeCheckIn") }),
  Schema.Struct({ action: Schema.Literal("resetDailyCheckIns") }),
  Schema.Struct({ action: Schema.Literal("setCarePlanTier"), tier: CarePlanModeSchema }),
  Schema.Struct({ action: Schema.Literal("toggleModule"), modKind: EnrichmentModuleSchema, enable: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("openModule"), modKind: EnrichmentModuleSchema }),
  Schema.Struct({ action: Schema.Literal("closeModule") }),
  Schema.Struct({ action: Schema.Literal("applyApprovedTileChange"), nextCount: PositiveInt }),
  Schema.Struct({ action: Schema.Literal("attemptCallOverlay"), modKind: EnrichmentModuleSchema }),
]);

const DevicePlatformSchema = Schema.Literals(["AndroidTablet", "IosCompanion", "AndroidCompanion"]);
const AttestationKindSchema = Schema.Literals(["AndroidKeyAttestation", "AppleAppAttest", "InvalidAttestation"]);

export const DeviceHardeningBodySchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("enroll"), platform: DevicePlatformSchema }),
  Schema.Struct({ action: Schema.Literal("issueAttestedLease"), att: AttestationKindSchema, avbOk: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("failAttestation") }),
  Schema.Struct({ action: Schema.Literal("unlockVault") }),
  Schema.Struct({ action: Schema.Literal("startRemoteControl") }),
  Schema.Struct({ action: Schema.Literal("advanceIdle"), deltaSec: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("recordActivity") }),
  Schema.Struct({ action: Schema.Literal("remoteLockStolen"), offlineSpan: NonNegativeInt }),
  Schema.Struct({ action: Schema.Literal("destroyHardwareKeystore") }),
  Schema.Struct({ action: Schema.Literal("eraseLocalFiles") }),
  Schema.Struct({ action: Schema.Literal("destroyKeystoreThenErase") }),
]);

export const B2bQuestionnaireBodySchema = Schema.Struct({
  questionnaireId: NonBlankText,
  requestedScored: Schema.optionalKey(Schema.Boolean),
  responses: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

export const decodeAuditAppendBody = Schema.decodeUnknownOption(AuditAppendBodySchema);
export const decodePhiRouteBody = Schema.decodeUnknownOption(PhiRouteBodySchema);
export const decodeZoneTwoDispatchBody = Schema.decodeUnknownOption(ZoneTwoDispatchBodySchema);
export const decodePrivacyShredBody = Schema.decodeUnknownOption(PrivacyShredBodySchema);
export const decodeCareCircleBody = Schema.decodeUnknownOption(CareCircleBodySchema);
export const decodeVaultEnvelopeBody = Schema.decodeUnknownOption(VaultEnvelopeBodySchema);
export const decodeVaultRecoveryBody = Schema.decodeUnknownOption(VaultRecoveryBodySchema);
export const decodeConciergeTaskBody = Schema.decodeUnknownOption(ConciergeTaskBodySchema);
export const decodeConciergeVoiceBody = Schema.decodeUnknownOption(ConciergeVoiceBodySchema);
export const decodeCallingBody = Schema.decodeUnknownOption(CallingBodySchema);
export const decodeBenefitsBody = Schema.decodeUnknownOption(BenefitsBodySchema);
export const decodeConciergeRidesBody = Schema.decodeUnknownOption(ConciergeRidesBodySchema);
export const decodeConciergeGroceryBody = Schema.decodeUnknownOption(ConciergeGroceryBodySchema);
export const decodeConciergeMedicationsBody = Schema.decodeUnknownOption(ConciergeMedicationsBodySchema);
export const decodeConciergeBillPayBody = Schema.decodeUnknownOption(ConciergeBillPayBodySchema);
export const decodeConciergeHomeServicesBody = Schema.decodeUnknownOption(ConciergeHomeServicesBodySchema);
export const decodeConciergeHumanDeskBody = Schema.decodeUnknownOption(ConciergeHumanDeskBodySchema);
export const decodeCompanionSyncBody = Schema.decodeUnknownOption(CompanionSyncBodySchema);
export const decodeCompanionPushTokenBody = Schema.decodeUnknownOption(CompanionPushTokenBodySchema);
export const decodeDocumentActionBody = Schema.decodeUnknownOption(DocumentActionBodySchema);
export const decodeRemindersBody = Schema.decodeUnknownOption(RemindersBodySchema);
export const decodeWellnessBody = Schema.decodeUnknownOption(WellnessBodySchema);
export const decodeDeviceHardeningBody = Schema.decodeUnknownOption(DeviceHardeningBodySchema);
export const decodeB2bQuestionnaireBody = Schema.decodeUnknownOption(B2bQuestionnaireBodySchema);

const FORBIDDEN_SYSTEM_ACTORS: ReadonlySet<string> = new Set([
  "EnclaveSystem",
  "PrivacyOfficer",
  "VaultEnclave",
  "AuditEnclaveService",
  "ProviderObserver",
  "CarrierSystem",
  "CallServer",
  "BenefitsEnclave",
]);

const FORBIDDEN_ACTOR_KEYS: ReadonlySet<string> = new Set(["by", "requestActor", "shredActor"]);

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
]);

export function findForbiddenSystemActorClaim(raw: unknown): string | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_ACTOR_KEYS.has(key) && typeof value === "string" && FORBIDDEN_SYSTEM_ACTORS.has(value)) {
      return value;
    }
  }
  return undefined;
}

export function findForbiddenVaultPlaintextKeys(raw: unknown): readonly string[] {
  const found: string[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const entry of node) visit(entry);
      return;
    }
    if (typeof node !== "object" || node === null) return;
    for (const [key, value] of Object.entries(node)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (FORBIDDEN_VAULT_KEYS.has(normalized)) found.push(key);
      visit(value);
    }
  };
  visit(raw);
  return found;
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
];

export function detectPhiLeak(raw: string): boolean {
  const normalized = raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return PHI_VALUE_PATTERNS.some((pattern) => pattern.test(raw) || pattern.test(normalized));
}

export function detectDocumentSecret(raw: string): boolean {
  return (
    /\b\d{3}-\d{2}-\d{4}\b/.test(raw) ||
    /\b(?:\d[ -]*?){13,19}\b/.test(raw) ||
    /\b(?:password|passcode|pin|cvv|secret_key|sk_live_)\b/i.test(raw)
  );
}

const StripeProjectionSchema = Schema.Struct({ householdId: NonBlankText, planCode: NonBlankText });
const PlaidProjectionSchema = Schema.Struct({ householdId: NonBlankText });
const InstacartProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  deliveryAddress: NonBlankText,
  itemSkus: Schema.NonEmptyArray(NonBlankText),
});
const UberGuestProjectionSchema = Schema.Struct({
  householdId: NonBlankText,
  deliveryAddress: NonBlankText,
  curbsideMobilityNote: Schema.optionalKey(NonBlankText),
});
const GooglePlacesProjectionSchema = Schema.Struct({ placeCategoryQuery: NonBlankText });
const ApnsFcmProjectionSchema = Schema.Struct({ eventId: NonBlankText, category: NonBlankText });

const ZONE2_ALLOWED_KEYS: Readonly<Record<ZoneTwoVendor, ReadonlySet<string>>> = {
  StripeVendor: new Set(["householdId", "planCode"]),
  PlaidVendor: new Set(["householdId"]),
  InstacartVendor: new Set(["householdId", "deliveryAddress", "itemSkus"]),
  UberGuestVendor: new Set(["householdId", "deliveryAddress", "curbsideMobilityNote"]),
  GooglePlacesVendor: new Set(["placeCategoryQuery"]),
  ApnsFcmVendor: new Set(["eventId", "category"]),
};

const ZONE2_DECODERS: Readonly<Record<ZoneTwoVendor, (input: unknown) => Option.Option<Record<string, unknown>>>> = {
  StripeVendor: Schema.decodeUnknownOption(StripeProjectionSchema),
  PlaidVendor: Schema.decodeUnknownOption(PlaidProjectionSchema),
  InstacartVendor: Schema.decodeUnknownOption(InstacartProjectionSchema),
  UberGuestVendor: Schema.decodeUnknownOption(UberGuestProjectionSchema),
  GooglePlacesVendor: Schema.decodeUnknownOption(GooglePlacesProjectionSchema),
  ApnsFcmVendor: Schema.decodeUnknownOption(ApnsFcmProjectionSchema),
};

function scanObjectForPhi(node: unknown): boolean {
  if (typeof node === "string") return detectPhiLeak(node);
  if (Array.isArray(node)) return node.some(scanObjectForPhi);
  if (typeof node !== "object" || node === null) return false;
  for (const [k, v] of Object.entries(node)) {
    if (PHI_KEY_PATTERN.test(k) || scanObjectForPhi(v)) return true;
  }
  return false;
}

export type ZoneTwoProjectionOutcome =
  | { readonly ok: true; readonly vendor: ZoneTwoVendor; readonly decision: "DispatchedClean"; readonly payload: Record<string, unknown> }
  | {
      readonly ok: false;
      readonly vendor: ZoneTwoVendor;
      readonly decision: "BlockedPhiDetected" | "BlockedUnallowlisted" | "BlockedEmptyValue";
      readonly detail: string;
    };

export function projectForZoneTwo(vendor: ZoneTwoVendor, rawPayload: unknown): ZoneTwoProjectionOutcome {
  if (typeof rawPayload !== "object" || rawPayload === null || Array.isArray(rawPayload)) {
    return { ok: false, vendor, decision: "BlockedUnallowlisted", detail: "Zone-2 payload must be a JSON object" };
  }
  if (scanObjectForPhi(rawPayload)) {
    return { ok: false, vendor, decision: "BlockedPhiDetected", detail: "PHI detected in Zone-2 payload" };
  }
  const allowedKeys = ZONE2_ALLOWED_KEYS[vendor];
  for (const key of Object.keys(rawPayload)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, vendor, decision: "BlockedUnallowlisted", detail: `Field "${key}" is not allowlisted for ${vendor}` };
    }
  }
  const decoded = ZONE2_DECODERS[vendor](rawPayload);
  if (Option.isNone(decoded)) {
    return { ok: false, vendor, decision: "BlockedEmptyValue", detail: `Missing or empty allowlisted field for ${vendor}` };
  }
  return { ok: true, vendor, decision: "DispatchedClean", payload: decoded.value };
}

export interface ChainedAuditRecord {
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

export interface AuditChainVerification {
  readonly ok: boolean;
  readonly valid: boolean;
  readonly count: number;
  readonly headHashHex: string;
  readonly merkleRootHex: string;
  readonly expectedRootMatched: boolean;
  readonly brokenAtSeq?: number;
  readonly reason?: string;
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

export function canonicalAuditPayload(record: Omit<ChainedAuditRecord, "entryHashHex">): string {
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

export function hashChainEntry(
  prevHashHex: string,
  fields: Omit<ChainedAuditRecord, "prevHashHex" | "entryHashHex">,
): ChainedAuditRecord {
  const unsignedRecord = { ...fields, prevHashHex };
  const entryHashHex = sha256Hex(canonicalAuditPayload(unsignedRecord));
  return { ...unsignedRecord, entryHashHex };
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) return GENESIS_AUDIT_HASH_HEX;
  let level = leafHashes.map((leaf) => sha256Hex(`leaf:${leaf}`));
  while (level.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1];
      nextLevel.push(right === undefined ? sha256Hex(`odd:${left}`) : sha256Hex(`node:${left}:${right}`));
    }
    level = nextLevel;
  }
  return level[0];
}

export function verifyAuditChain(records: readonly ChainedAuditRecord[], expectedRootHex?: string): AuditChainVerification {
  let prevHashHex = GENESIS_AUDIT_HASH_HEX;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    const expectedSeq = i + 1;
    if (record.seq !== expectedSeq || record.prevHashHex !== prevHashHex || record.entryHashHex !== sha256Hex(canonicalAuditPayload(record))) {
      return {
        ok: false,
        valid: false,
        count: records.length,
        headHashHex: prevHashHex,
        merkleRootHex: computeMerkleRoot(records.map((entry) => entry.entryHashHex)),
        expectedRootMatched: false,
        brokenAtSeq: record.seq,
        reason: record.seq !== expectedSeq ? `expected_seq_${String(expectedSeq)}` : "hash_mismatch",
      };
    }
    prevHashHex = record.entryHashHex;
  }
  const merkleRootHex = computeMerkleRoot(records.map((entry) => entry.entryHashHex));
  if (expectedRootHex !== undefined && merkleRootHex !== expectedRootHex) {
    return {
      ok: false,
      valid: false,
      count: records.length,
      headHashHex: prevHashHex,
      merkleRootHex,
      expectedRootMatched: false,
      reason: "merkle_root_mismatch",
    };
  }
  return {
    ok: true,
    valid: true,
    count: records.length,
    headHashHex: prevHashHex,
    merkleRootHex,
    expectedRootMatched: true,
  };
}

export function signAwsSigV4Headers(input: {
  readonly method: string;
  readonly url: URL;
  readonly service: "kms" | "s3";
  readonly region?: string;
  readonly accessKeyId?: string;
  readonly secretAccessKey?: string;
  readonly body?: string;
  readonly extraHeaders?: Readonly<Record<string, string>>;
  readonly nowDate?: Date;
}): Record<string, string> {
  const region = input.region ?? "us-east-1";
  const accessKeyId = input.accessKeyId ?? "AKIAEMULATORGRACE001";
  const secretAccessKey = input.secretAccessKey ?? "emu-aws-secret-key-for-sigv4-signing";
  const now = input.nowDate ?? new Date(1764000000000);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(input.body ?? "");

  const headers: Record<string, string> = {
    host: input.url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(input.extraHeaders ?? {})) {
    headers[k.toLowerCase()] = v;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k].trim()}\n`).join("");
  const signedHeaders = sortedKeys.join(";");
  const queryEntries = [...input.url.searchParams.entries()].sort((a, b) =>
    a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0]),
  );
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  const canonicalRequest = [
    input.method.toUpperCase(),
    input.url.pathname || "/",
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${input.service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, input.service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function mintLiveKitToken(input: {
  readonly roomName: string;
  readonly identity: string;
  readonly apiKey?: string;
  readonly apiSecret?: string;
}): string {
  const apiKey = input.apiKey ?? "emu-livekit-key";
  const apiSecret = input.apiSecret ?? "emu-livekit-secret-for-hs256-jwt";
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: apiKey,
      sub: input.identity,
      iat: nowSec,
      nbf: nowSec,
      exp: nowSec + 3600,
      video: {
        roomJoin: true,
        room: input.roomName,
        canPublish: true,
        canSubscribe: true,
      },
    }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", apiSecret).update(`${header}.${payload}`, "utf8").digest("base64url");
  return `${header}.${payload}.${sig}`;
}
