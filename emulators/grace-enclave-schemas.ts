import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Option, Schema } from "effect";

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

export const ALL_CLOUD_ENDPOINTS = [
  ...ZONE_ONE_BAA_ENDPOINTS,
  "CloudflareOrangeProxy",
  "RailwayProDb",
  "CloudflareWorkersAi",
  "NonBaaCartesia",
  "ZoneTwoVendorEndpoint",
  "BlooioSms",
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
const HazardKindSchema = Schema.Literals(["GasSmell", "WaterWontStop", "SmokeOrSparks"]);
const AlertConcernSchema = Schema.Literals(["HomeProblem", "HelpAsked"]);

const act = <const A extends string, const F extends Schema.Struct.Fields>(action: A, fields: F) =>
  Schema.Struct({ action: Schema.Literal(action), ...fields });
const bare = <const A extends string>(action: A) => Schema.Struct({ action: Schema.Literal(action) });
const opt = Schema.optionalKey;

export const AuditAppendBodySchema = Schema.Union([
  act("extendRetention", { targetDays: PositiveInt }),
  Schema.Struct({
    category: AuditCategorySchema,
    resultKind: AuditResultKindSchema,
    actionCode: NonBlankText,
    rawPayload: Schema.optionalKey(Schema.String),
    sealBatch: Schema.optionalKey(Schema.Boolean),
  }),
]);

export const PhiRouteBodySchema = Schema.Union([
  bare("rotateHdek"),
  Schema.Struct({
    endpoint: NonBlankText,
    targetHousehold: Schema.optionalKey(PositiveInt),
  }),
]);

export const ZoneTwoVendorSchema = Schema.Literals([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
]);
export type ZoneTwoVendor = typeof ZoneTwoVendorSchema.Type;

export const PushPlatformSchema = Schema.Literals(["apns", "apns_voip", "fcm"]);
export type PushPlatform = typeof PushPlatformSchema.Type;
export const ZoneTwoDispatchBodySchema = Schema.Struct({
  vendor: ZoneTwoVendorSchema,
  payload: Schema.Unknown,
  attachedPhi: Schema.optionalKey(Schema.String),
  zoneOnePhi: Schema.optionalKey(Schema.String),
  targetPath: opt(NonBlankText),
  pushToken: opt(NonBlankText),
  pushPlatform: opt(PushPlatformSchema),
});

export const PrivacyShredBodySchema = Schema.Struct({
  confirmHouseholdId: Schema.optionalKey(NonBlankText),
});

export const CareCircleBodySchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literals(["invite", "inviteMember"]),
    memberId: NonBlankText,
    name: NonBlankText,
    role: ActorRoleSchema,
    isVaultExecutor: opt(Schema.Boolean),
  }),
  act("accept", { memberId: NonBlankText, inviteToken: NonBlankText }),
  Schema.Struct({ action: Schema.Literals(["revoke", "revokeMember"]), memberId: NonBlankText }),
  act("editHouseholdParity", {
    section: Schema.Literals(["ManageSavedDetails", "ManageTabletAccessibility", "ManagePhotos", "ManageAboutHer"]),
    data: Schema.Record(Schema.String, Schema.Unknown),
  }),
  act("changeCarePlan", { targetPlan: CarePlanModeSchema }),
  bare("requestManagedPlan"),
  bare("declineManagedPlan"),
  act("setVaultMode", { targetVaultMode: VaultModeSchema }),
  bare("proposeAction"),
  bare("seniorVeto"),
  act("pairCompanion", { memberId: NonBlankText }),
  act("setScreenView", { memberId: NonBlankText, allowed: Schema.Boolean }),
  act("setScreenControl", { memberId: NonBlankText, allowed: Schema.Boolean }),
  act("setVideoCallingEnabled", { on: Schema.Boolean }),
  act("setRemoteControlEnabled", { on: Schema.Boolean }),
  act("setPhoto", { memberId: NonBlankText, hash: NonBlankText }),
  act("offerSeniorPhoto", { hash: NonBlankText }),
  act("answerSeniorPhoto", { use: Schema.Boolean }),
  act("chooseCallsHer", { memberId: NonBlankText, word: NonBlankText }),
  act("reportHomeHazard", { kind: HazardKindSchema }),
  bare("askSusanForHelp"),
  act("confirmSusanAlert", { concern: AlertConcernSchema, number: PositiveInt }),
  act("susanAlertTimedOut", { concern: AlertConcernSchema }),
  act("susanAlertOffline", { concern: AlertConcernSchema }),
  act("susanAlertBackOnline", { concern: AlertConcernSchema }),
  bare("closeHomeHazard"),
  bare("closeHelpAlert"),
]);

const WrappedKekEnvelopeSchema = Schema.Struct({
  version: Schema.Literal(1),
  epoch: PositiveInt,
  householdId: NonBlankText,
  memberId: NonBlankText,
  ivHex: Hex12Bytes,
  authTagHex: Hex16Bytes,
  ciphertextHex: HexCiphertext,
  ephemeralPublicKeyHex: HexCiphertext,
  grantorPublicKeyHex: HexCiphertext,
  signatureHex: HexCiphertext,
});

const SealedItemFields = {
  kind: opt(Schema.Literal("sealedItem")),
  itemId: NonBlankText,
  origin: NonBlankText,
  epoch: PositiveInt,
  dekIvHex: Hex12Bytes,
  wrappedDekHex: HexWrappedDek,
  wrappedDekTagHex: Hex16Bytes,
  itemIvHex: Hex12Bytes,
  ciphertextHex: HexCiphertext,
  authTagHex: Hex16Bytes,
} as const;

export const VaultEnvelopeBodySchema = Schema.Union([
  Schema.Struct(SealedItemFields),
  Schema.Struct({ kind: Schema.Literal("wrappedKek"), memberId: NonBlankText, envelope: WrappedKekEnvelopeSchema }),
]);

const ShamirShareBodySchema = Schema.Struct({
  index: Schema.Literals([1, 2]),
  bytesHex: HexCiphertext,
  commitmentHex: Hex32Bytes,
});

export const VaultRecoveryBodySchema = Schema.Union([
  act("escrow", {
    enclaveShareCiphertextHex: HexCiphertext,
    enclaveShareCommitmentHex: Hex32Bytes,
    executorMemberId: opt(NonBlankText),
  }),
  act("initiate", { executorShare: ShamirShareBodySchema }),
  bare("veto"),
  act("complete", { executorShare: ShamirShareBodySchema, enclaveShare: ShamirShareBodySchema }),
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
  act("intake", { taskId: NonBlankText, vaultSlice: ContextSliceSchema, budgetCapCents: NonNegativeInt, requestsVault: opt(Schema.Boolean) }),
  act("beginAiExecution", { taskId: NonBlankText }),
  act("presentQuote", { taskId: NonBlankText, amountCents: NonNegativeInt, evidenceRef: NonBlankText }),
  act("approveQuote", { taskId: NonBlankText, rev: PositiveInt }),
  act("submitApprovedTask", { taskId: NonBlankText, rev: PositiveInt }),
  act("escalateToHuman", { taskId: NonBlankText }),
  act("observeProviderOutcome", { taskId: NonBlankText, confirmed: Schema.Boolean, confirmationRef: Schema.String }),
  act("cancelTask", { taskId: NonBlankText }),
]);

const CallerIdSourceSchema = Schema.Literals(["NoCallerId", "SharedAttestedPoolDid", "SeniorPersonalNumber"]);
const AttestationLevelSchema = Schema.Literals(["NoAttestation", "StirShakenA", "StirShakenB", "StirShakenC"]);
const InboundKindSchema = Schema.Literals(["ColdUnmatchedInbound", "MatchedRedialWindow"]);
const ConsentStateSchema = Schema.Literals(["ConsentPending", "ConsentGranted", "ConsentNotesRefused", "ConsentAiRefused"]);

export const ConciergeVoiceBodySchema = Schema.Union([
  act("dial", {
    poolDid: NonBlankText,
    destinationRef: NonBlankText,
    brandedReason: NonBlankText,
    phiDetail: opt(Schema.String),
    source: opt(CallerIdSourceSchema),
    attestation: opt(AttestationLevelSchema),
    deliverDisclosure: opt(Schema.Boolean),
    disclosureText: opt(NonBlankText),
    consentChoice: opt(ConsentStateSchema),
  }),
  act("disclose", { disclosureText: opt(NonBlankText) }),
  act("consent", { consentChoice: ConsentStateSchema }),
  act("inbound", { inboundKind: InboundKindSchema }),
  act("voicemail", { callbackDisplay: NonBlankText }),
  bare("enterHoldMonitor"),
  act("advanceHoldTick", { minutes: PositiveInt }),
  bare("resumeFromHold"),
  act("bridgeWarmConference", { participantRef: NonBlankText }),
  bare("escalateCallToHuman"),
  bare("end"),
]);

export const CALLING_EVENT_TYPES: ReadonlySet<string> = new Set([
  "syncCircle",
  "syncVideoCallingEnabled",
  "syncRemoteControlEnabled",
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
  "startManagedShare",
  "approveShare",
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

export const CALL_SERVER_ONLY_EVENTS: ReadonlySet<string> = new Set([
  "syncCircle",
  "syncVideoCallingEnabled",
  "syncRemoteControlEnabled",
  "syncSetUp",
  "confirmRingDelivered",
  "sfuJoined",
  "tickRing",
  "confirmMissedPush",
  "expireInvite",
  "linkChanged",
  "reconnectExpired",
]);

export const REMOTE_CONTROL_CALLING_EVENTS: ReadonlySet<string> = new Set([
  "askScreen",
  "withdrawAsk",
  "startSharing",
  "startManagedShare",
  "approveShare",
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
  "letGraceHelpTap",
]);

export const CallingBodySchema = Schema.Union([
  bare("syncCircle"),
  act("sfuJoined", { who: NonBlankText }),
  bare("joinCall"),
  act("tickRing", { elapsedSec: PositiveInt }),
  bare("confirmMissedPush"),
  Schema.Struct({ event: Schema.Struct({ type: NonBlankText }) }),
]);

const RideProviderSchema = Schema.Literals(["UberHealth", "LyftConcierge"]);
const MobilitySchema = Schema.Literals(["Standard", "WheelchairAccessible", "DoorThroughDoor"]);
const RiderPhoneSchema = Schema.Literals(["NoRiderPhone", "Landline", "MobilePhone"]);
const TripPurposeSchema = Schema.Literals(["MedicalAppointment", "Errand"]);
const WhenModeSchema = Schema.Literals(["Now", "PickupAt", "ArriveBy"]);
const ReturnModeSchema = Schema.Literals(["NoReturn", "ReturnAt", "ReturnWhenReady"]);
const VendorRideEventSchema = Schema.Literals(["CarArrived", "PickedUp", "DroppedOff", "NoDriverFound", "DriverCancelled", "RequestRefused"]);

export const ConciergeRidesBodySchema = Schema.Union([
  act("setUpRideVendor", { provider: RideProviderSchema }),
  act("configureRides", { fareCapCents: NonNegativeInt, askEveryTime: Schema.Boolean, mobility: MobilitySchema, riderPhone: RiderPhoneSchema }),
  act("prepareRide", {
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
    medicalNote: opt(Schema.String),
  }),
  act("quoteRide", {
    id: NonBlankText,
    provider: RideProviderSchema,
    fareCents: NonNegativeInt,
    fareMaxCents: NonNegativeInt,
    returnFareCents: NonNegativeInt,
    pickupEtaMin: NonNegativeInt,
    quoteRef: NonBlankText,
    expiresAt: PositiveInt,
  }),
  act("requestProviderQuote", {
    id: NonBlankText,
    provider: RideProviderSchema,
    pickup: Schema.Struct({ latitude: Schema.Number, longitude: Schema.Number, address: NonBlankText }),
    dropoff: Schema.Struct({ latitude: Schema.Number, longitude: Schema.Number, address: NonBlankText }),
    pickupAt: opt(NonBlankText),
  }),
  act("askCaregiverToBook", { id: NonBlankText }),
  act("declineRide", { id: NonBlankText }),
  act("bookRide", { id: NonBlankText }),
  act("assignDriver", { id: NonBlankText, firstName: NonBlankText, carModel: NonBlankText, plate: NonBlankText, etaMin: NonNegativeInt }),
  act("reportRideEvent", { id: NonBlankText, vendorEvent: VendorRideEventSchema }),
  act("cancelRide", { id: NonBlankText }),
  act("requoteRide", { id: NonBlankText, whenMin: NonNegativeInt }),
  act("markNoLongerFits", { calendarRef: NonBlankText }),
  act("advanceRideClock", { minutes: PositiveInt }),
  act("triggerReadyToGoHome", { id: NonBlankText, homeId: NonBlankText }),
  act("riderSaidReady", { id: NonBlankText, homeId: NonBlankText, vendorRef: NonBlankText }),
]);

const DeliveryKindSchema = Schema.Literals(["Groceries", "Meals"]);
const GroceryChannelSchema = Schema.Literals(["InstacartList", "KrogerCart", "MealSite"]);
const SubstitutionPolicySchema = Schema.Literals(["PickSimilar", "AskCaregiver", "SkipAndRefund"]);
const ArrivalAnswerSchema = Schema.Literals(["AllCame", "NoneCame", "SomeMissing"]);

export const ConciergeGroceryBodySchema = Schema.Union([
  act("setUpStore", { kind: DeliveryKindSchema, channel: GroceryChannelSchema }),
  act("configureGroceryPolicy", { spendCapCents: NonNegativeInt, askEveryTime: Schema.Boolean, policy: SubstitutionPolicySchema }),
  act("setStaple", { stapleName: NonBlankText, everyDays: PositiveInt }),
  act("removeStaple", { stapleName: NonBlankText }),
  act("buildReviewableCart", {
    id: NonBlankText,
    kind: DeliveryKindSchema,
    channel: GroceryChannelSchema,
    itemCount: PositiveInt,
    totalCents: NonNegativeInt,
    totalKnown: Schema.Boolean,
    restricted: Schema.Boolean,
    deliveryNote: NonBlankText,
    clinicalNote: opt(Schema.String),
  }),
  act("changeCart", { id: NonBlankText, itemCount: PositiveInt, totalCents: NonNegativeInt, restricted: Schema.Boolean }),
  act("requestCoSign", { id: NonBlankText }),
  act("approveGroceryCart", { id: NonBlankText, rev: PositiveInt }),
  act("declineGroceryCart", { id: NonBlankText }),
  act("submitGroceryCart", { id: NonBlankText, deliveryAddress: opt(NonBlankText), itemSkus: opt(Schema.Array(NonBlankText)) }),
  act("createShoppingListLink", {
    id: NonBlankText,
    title: NonBlankText,
    items: Schema.Array(Schema.Struct({ name: NonBlankText, quantity: Schema.Number, unit: opt(NonBlankText) })),
    linkbackUrl: opt(NonBlankText),
  }),
  act("confirmGroceryOrder", { id: NonBlankText, receiptRef: NonBlankText, windowEnd: NonNegativeInt }),
  act("observeOnTheWay", { id: NonBlankText }),
  act("observeDelivered", { id: NonBlankText, missingItems: NonNegativeInt }),
  act("markUnobserved", { id: NonBlankText }),
  act("answerDidItCome", { id: NonBlankText, answer: ArrivalAnswerSchema }),
  act("settleProblem", { id: NonBlankText }),
  act("cancelGroceryOrder", { id: NonBlankText }),
  act("observeOrderCancelled", { id: NonBlankText }),
  act("advanceDeliveryClock", { minutes: PositiveInt }),
]);

const FulfilmentSchema = Schema.Literals(["Pickup", "Delivery"]);
const ClinicalActionSchema = Schema.Literals(["RemindDose", "LookupLabel", "RequestRefill", "ModifyDosage", "ClinicalDiagnosis"]);

export const ConciergeMedicationsBodySchema = Schema.Union([
  act("addMedicine", {
    medId: NonBlankText,
    name: NonBlankText,
    rxCui: NonBlankText,
    daysSupply: PositiveInt,
    refillsLeft: NonNegativeInt,
    controlled: Schema.Boolean,
    expectedCopay: NonNegativeInt,
    patientId: opt(Schema.String),
  }),
  act("evaluateMedicationGuidance", { clinicalAction: ClinicalActionSchema, queryText: NonBlankText, responseText: opt(Schema.String) }),
  act("lookupDrugInfo", { queryRxCui: NonBlankText }),
  act("searchDrugs", { term: NonBlankText.check(Schema.isMaxLength(80)) }),
  act("advanceDaysSupply", { medId: NonBlankText, daysElapsed: PositiveInt }),
  act("correctSupply", { medId: NonBlankText, daysSupply: NonNegativeInt }),
  act("setPharmacyDelivers", { delivers: Schema.Boolean }),
  act("removeMedicine", { medId: NonBlankText }),
  act("requestPharmacyRefill", {
    medId: NonBlankText,
    fulfilment: FulfilmentSchema,
    ivrCall: opt(Schema.Struct({ poolDid: NonBlankText, pharmacyRef: NonBlankText })),
  }),
  act("reportPharmacyResponse", { medId: NonBlankText, observedCopay: NonNegativeInt, confirmationRef: NonBlankText }),
  act("resolveEscalatedRefill", { medId: NonBlankText, confirmationRef: NonBlankText }),
  act("completeRefill", { medId: NonBlankText }),
]);

export const ConciergeBillPayBodySchema = Schema.Union([
  act("configureBillPolicy", { autoLimitCents: NonNegativeInt, askEveryTime: Schema.Boolean, carePlan: CarePlanModeSchema }),
  act("evaluateBill", {
    payeeRef: NonBlankText,
    amountCents: PositiveInt,
    rollingAvgCents: opt(NonNegativeInt),
    usePlaidRollingAvg: opt(Schema.Boolean),
    payeeVerified: Schema.Boolean,
    portalSupported: Schema.Boolean,
    preferDigitalCheck: Schema.Boolean,
    fundingTokenRef: NonBlankText,
  }),
  act("evaluateWebsiteBill", { payeeRef: NonBlankText, amountCents: PositiveInt }),
  bare("seniorApproveBill"),
  act("caregiverCoSignBill", { websiteRequestId: opt(NonBlankText) }),
  bare("dispatchPayment"),
  act("confirmBillPayment", { confirmationRef: NonBlankText }),
  act("haltBillPayment", { websiteRequestId: opt(NonBlankText) }),
  bare("createPlaidLinkToken"),
  act("exchangePlaidPublicToken", { publicToken: NonBlankText }),
  act("syncPlaidTransactions", { itemRef: NonBlankText, cursor: opt(NonBlankText) }),
]);

const HomeServiceCategorySchema = Schema.Literals(["Plumber", "Cleaner", "Handyman", "YardWork", "Electrician", "Errands"]);
const PriceKindSchema = Schema.Literals(["FixedPrice", "PriceRange", "VisitFee"]);
const ProSourceSchema = Schema.Literals(["TrustedPro", "PlacesSearch", "DeskFound"]);

const UsPhoneNumber = Schema.String.check(Schema.isPattern(/^\+1[2-9]\d{2}[2-9]\d{6}$/));

export const ConciergeHomeServicesBodySchema = Schema.Union([
  act("setUpServices", { homeAddress: NonBlankText }),
  act("setServiceCap", { serviceCapCents: NonNegativeInt, askEveryTime: Schema.Boolean }),
  act("addTrustedPro", { proId: NonBlankText, phone: UsPhoneNumber }),
  act("askForHelp", { jobId: NonBlankText, category: HomeServiceCategorySchema, summary: NonBlankText }),
  act("requestQuotes", {
    jobId: NonBlankText,
    category: HomeServiceCategorySchema,
    summary: NonBlankText,
  }),
  act("checkTrustedPros", { jobId: NonBlankText }),
  act("searchGooglePlaces", { jobId: NonBlankText, categoryQuery: NonBlankText }),
  act("getPlaceDetails", { jobId: NonBlankText, placeId: NonBlankText }),
  act("placeVendorQuoteCall", { jobId: NonBlankText, proId: NonBlankText, businessName: NonBlankText, source: opt(ProSourceSchema), poolDid: UsPhoneNumber, destinationRef: UsPhoneNumber }),
  act("recordVendorQuote", { jobId: NonBlankText, proId: NonBlankText, priceKind: PriceKindSchema, priceCents: NonNegativeInt, priceHiCents: NonNegativeInt, slot: PositiveInt, evidenceRef: NonBlankText }),
  act("recordNoQuote", { jobId: NonBlankText, proId: NonBlankText, saidNo: Schema.Boolean }),
  act("markNoneFound", { jobId: NonBlankText }),
  act("askAPerson", { jobId: NonBlankText }),
  act("requestHireCoSign", { jobId: NonBlankText, proId: NonBlankText }),
  act("approveVendorQuote", { jobId: NonBlankText, proId: NonBlankText }),
  act("declineVendorQuote", { jobId: NonBlankText }),
  act("releaseAddressAndDispatch", { jobId: NonBlankText, proId: NonBlankText }),
  act("recordBookingResult", { jobId: NonBlankText, agreed: Schema.Boolean, evidenceRef: Schema.String, newPriceCents: NonNegativeInt, newSlot: NonNegativeInt }),
  act("markArrived", { jobId: NonBlankText }),
  act("completeService", { jobId: NonBlankText, invoiceRef: Schema.String }),
  act("reportNoShow", { jobId: NonBlankText }),
  act("offerOtherPrices", { jobId: NonBlankText }),
  act("cancelService", { jobId: NonBlankText }),
  act("recordCancelResult", { jobId: NonBlankText, confirmed: Schema.Boolean }),
  act("observeHomeProblem", { kind: HazardKindSchema, open: Schema.Boolean }),
]);

const VaultTargetSchema = Schema.Literals(["TaskContextVault", "SharedPasswordVault"]);

export const ConciergeHumanDeskBodySchema = Schema.Union([
  act("verifyAgentPosture", { agentId: NonBlankText, fido2Ok: Schema.Boolean, vdiOk: Schema.Boolean }),
  act("claimEscalatedTicket", { ticketId: NonBlankText }),
  bare("grantJitTaskContext"),
  bare("requestPasswordVaultAccess"),
  act("evaluateAccess", { target: VaultTargetSchema, reqAgent: NonBlankText, reqTicket: NonBlankText }),
  act("reassignTicket", { newAgentId: NonBlankText }),
  bare("closeTicket"),
  bare("revokePosture"),
  bare("resetClosedSession"),
]);

// spec/cloud/enclave.md, "Provider adapter events require the signed provider adapter sender"
export const ProviderEventBodySchema = Schema.Struct({
  provider: Schema.Literals(["Checkbook", "UberHealth", "LyftConcierge", "Instacart", "GroceryMerchant"]),
  eventId: NonBlankText, providerRef: NonBlankText, operationKey: opt(NonBlankText),
  eventType: NonBlankText, status: NonBlankText, occurredAt: NonBlankText,
  evidence: opt(Schema.Record(Schema.String, Schema.Unknown)),
});

export function verifyProviderEvent(
  headers: Readonly<Record<string, string | string[] | undefined>>, path: string, bytes: Uint8Array, secret: string,
): boolean {
  const ts = headers["x-grace-system-timestamp"];
  const sig = headers["x-grace-system-signature"];
  if (!secret || headers["x-grace-system-actor"] !== "ProviderAdapter" ||
      typeof ts !== "string" || !/^\d{1,12}$/.test(ts) || Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > 300 ||
      typeof sig !== "string" || !/^(?:sha256=)?[0-9a-f]{64}$/i.test(sig)) return false;
  const expected = hmacSha256(secret, `POST\n${path}\n${ts}\n${sha256Hex(bytes)}`);
  return timingSafeEqual(expected, Buffer.from(sig.replace(/^sha256=/i, ""), "hex"));
}

export const ConciergeOperationsBodySchema = Schema.Union([
  act("reconcile", { operationId: NonBlankText }),
  act("markStaleUncertain", { operationId: NonBlankText }),
  act("resolveManual", { operationId: NonBlankText, confirmed: Schema.Boolean, providerRef: opt(Schema.String), evidenceRef: NonBlankText }),
]);

export const CompanionSyncBodySchema = Schema.Struct({
  action: opt(NonBlankText),
  expectedRevision: opt(NonNegativeInt),
  data: Schema.Record(Schema.String, Schema.Unknown),
});

export const CompanionShowSchema = Schema.Struct({
  id: NonBlankText,
  title: NonBlankText,
  url: Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/)),
  addedBy: opt(Schema.String),
});

export const CompanionPushTokenBodySchema = Schema.Struct({
  platform: PushPlatformSchema,
  token: NonBlankText,
  deviceId: NonBlankText,
  voip: opt(Schema.Boolean),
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
    action: opt(Schema.Literal("ingest")),
    documentId: NonBlankText,
    docCategory: DocCategorySchema,
    visibilityScope: DocVisibilityScopeSchema,
    highSensitivity: opt(Schema.Boolean),
    scanText: opt(Schema.String),
    ciphertextHex: HexCiphertext,
  }),
  act("verify", { documentId: NonBlankText, allowAgentContext: Schema.Boolean, allowExternalCall: Schema.Boolean }),
  act("updateScopes", { documentId: NonBlankText, visibilityScope: DocVisibilityScopeSchema, allowAgentContext: Schema.Boolean, allowExternalCall: opt(Schema.Boolean), highSensitivity: opt(Schema.Boolean) }),
  act("grantStepUpLease", { documentId: NonBlankText, durationMin: PositiveInt }),
  act("archive", { documentId: NonBlankText }),
]);

const HouseholdFileId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9-]{8,64}$/));
const AnnouncedFileFields = {
  mediaId: HouseholdFileId,
  name: NonBlankText.check(Schema.isMaxLength(200)),
  contentType: Schema.String,
  bytes: Schema.Int,
  sha256: Hex32Bytes,
};
export const MediaBodySchema = Schema.Union([
  act("announce", { ...AnnouncedFileFields, kind: Schema.Literal("HouseholdPhoto") }),
  act("announce", { ...AnnouncedFileFields, kind: Schema.Literal("HouseholdPaper"), words: Schema.String }),
  act("received", { mediaId: HouseholdFileId, deviceId: NonBlankText.check(Schema.isMaxLength(128)), sha256: Hex32Bytes }),
]);
export const isHouseholdFileId = Schema.is(HouseholdFileId);

const ReminderDay = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((day: string) => new Date(`${day}T00:00:00Z`).toJSON() === `${day}T00:00:00.000Z`),
);
const ReminderDeadline = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/),
  Schema.makeFilter((text: string) => Number.isFinite(Date.parse(text))),
);

const ReminderItemFields = {
  id: NonBlankText,
  title: NonBlankText,
  timeIso: NonBlankText,
  startDate: opt(ReminderDay),
  countsFrom: opt(NonNegativeInt),
  outcomeDate: opt(ReminderDay),
  recurrence: opt(Schema.Literals(["Daily", "OnDays", "Once"])),
  done: opt(Schema.Boolean),
  snoozedUntilIso: opt(ReminderDeadline),
  notes: opt(Schema.String),
  photoRef: opt(Schema.String),
  tellFamily: opt(Schema.Boolean),
  days: opt(Schema.Array(NonBlankText)),
  outcome: opt(Schema.Literals(["Done", "Skipped", "Reminded", "Missed", "Upcoming", "Snoozed"])),
  markedByCaregiver: opt(Schema.Boolean),
  history: opt(Schema.Record(ReminderDay, Schema.Literals(["Done", "Skipped", "Missed"]))),
  snoozes: opt(NonNegativeInt),
} as const;
export const ReminderItemSchema = Schema.Struct(ReminderItemFields);

export const RemindersBodySchema = Schema.Union([
  act("upsert", { reminder: ReminderItemSchema, expectedRevision: opt(NonNegativeInt) }),
  act("complete", { id: NonBlankText, outcomeDate: opt(ReminderDay), answeredAt: opt(ReminderDeadline), expectedRevision: opt(NonNegativeInt) }),
  act("skip", { id: NonBlankText, outcomeDate: opt(ReminderDay), answeredAt: opt(ReminderDeadline), expectedRevision: opt(NonNegativeInt) }),
  act("snooze", { id: NonBlankText, outcomeDate: opt(ReminderDay), snoozedUntilIso: ReminderDeadline, expectedRevision: opt(NonNegativeInt) }),
  act("remove", { id: NonBlankText, expectedRevision: opt(NonNegativeInt) }),
  act("replaceAll", { reminders: Schema.Array(ReminderItemSchema), expectedRevision: opt(NonNegativeInt) }),
]);

const EnrichmentCarePlanTierSchema = Schema.Literals(["IndependentTier", "CollaborativeTier", "ManagedMemorySupport"]);
const EnrichmentModuleSchema = Schema.Literals([
  "GamesModule",
  "RadioAndMusicModule",
  "AudiobooksAndPodcastsModule",
  "LifeStoryMemoirModule",
  "UtilityToolboxModule",
]);

export const WellnessBodySchema = Schema.Union([
  act("setQuietHours", { active: Schema.Boolean }),
  act("setProactiveOptOut", { optedOut: Schema.Boolean }),
  bare("offerCheckIn"),
  bare("snoozeCheckIn"),
  bare("completeCheckIn"),
  bare("resetDailyCheckIns"),
  act("setCarePlanTier", { tier: EnrichmentCarePlanTierSchema }),
  act("toggleModule", { modKind: EnrichmentModuleSchema, enable: Schema.Boolean }),
  act("openModule", { modKind: EnrichmentModuleSchema }),
  bare("closeModule"),
  act("applyApprovedTileChange", { nextCount: PositiveInt }),
  act("attemptCallOverlay", { modKind: EnrichmentModuleSchema }),
]);

const DevicePlatformSchema = Schema.Literals(["StockAndroidTablet", "AospGraceTablet", "CompanionIos", "CompanionAndroid"]);
const AttestationKindSchema = Schema.Literals([
  "AttestNone",
  "PlayIntegrityVerified",
  "AppleAppAttestVerified",
  "AospKeyAttestAvbVerified",
  "AttestFailed",
]);
const devId = { deviceId: opt(NonBlankText) } as const;

export const DeviceHardeningBodySchema = Schema.Union([
  act("enroll", { ...devId, platform: DevicePlatformSchema }),
  act("issueAttestedLease", { ...devId, att: AttestationKindSchema, avbOk: Schema.Boolean }),
  act("failAttestation", devId),
  act("unlockVault", devId),
  act("startRemoteControl", devId),
  act("advanceIdle", { ...devId, deltaSec: PositiveInt }),
  act("recordActivity", devId),
  act("remoteLockStolen", { ...devId, offlineSpan: NonNegativeInt }),
  act("destroyHardwareKeystore", devId),
  act("eraseLocalFiles", devId),
  act("destroyKeystoreThenErase", devId),
]);

export const CompanionPairingBodySchema = Schema.Union([
  act("lookupInvite", { code: NonBlankText }),
  act("lookupInvite", { data: Schema.Struct({ code: NonBlankText }) }),
  CompanionSyncBodySchema,
]);

export const B2bQuestionnaireBodySchema = Schema.Union([
  act("setChannel", { channel: Schema.Literals(["ConsumerD2c", "B2bClinicianProgram"]) }),
  act("export", { questionnaireId: NonBlankText, requestedScored: opt(Schema.Boolean) }),
]);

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
export const decodeConciergeRidesBody = Schema.decodeUnknownOption(ConciergeRidesBodySchema);
export const decodeConciergeGroceryBody = Schema.decodeUnknownOption(ConciergeGroceryBodySchema);
export const decodeConciergeMedicationsBody = Schema.decodeUnknownOption(ConciergeMedicationsBodySchema);
export const decodeConciergeBillPayBody = Schema.decodeUnknownOption(ConciergeBillPayBodySchema);
export const decodeConciergeHomeServicesBody = Schema.decodeUnknownOption(ConciergeHomeServicesBodySchema);
export const decodeConciergeHumanDeskBody = Schema.decodeUnknownOption(ConciergeHumanDeskBodySchema);
export const decodeProviderEventBody = Schema.decodeUnknownOption(ProviderEventBodySchema);
export const decodeConciergeOperationsBody = Schema.decodeUnknownOption(ConciergeOperationsBodySchema);
export const decodeCompanionShow = Schema.decodeUnknownOption(CompanionShowSchema);
export const decodeCompanionSyncBody = Schema.decodeUnknownOption(CompanionSyncBodySchema);
export const decodeCompanionPairingBody = Schema.decodeUnknownOption(CompanionPairingBodySchema);
export const decodeCompanionPushTokenBody = Schema.decodeUnknownOption(CompanionPushTokenBodySchema);
export const decodeMediaBody = Schema.decodeUnknownOption(MediaBodySchema);
export const decodeDocumentActionBody = Schema.decodeUnknownOption(DocumentActionBodySchema);
export const decodeRemindersBody = Schema.decodeUnknownOption(RemindersBodySchema);
export const decodeWellnessBody = Schema.decodeUnknownOption(WellnessBodySchema);
export const decodeDeviceHardeningBody = Schema.decodeUnknownOption(DeviceHardeningBodySchema);
export const decodeB2bQuestionnaireBody = Schema.decodeUnknownOption(B2bQuestionnaireBodySchema);

const FORBIDDEN_SYSTEM_ACTORS: ReadonlySet<string> = new Set(
  "EnclaveSystem PrivacyOfficer VaultEnclave AuditEnclaveService ProviderObserver CarrierSystem CallServer DocEnclavePipeline PharmacyObserver DriverWebhook MerchantObserver IdentityProvider TicketRouter CareCircleRelay ConciergeBroker BillingBroker PushBroker EnclaveAttester TheftSupport ProactiveScheduler ReleaseUpdater GraceRuntime B2bProgramAdmin CalleeParty ConciergeHuman BillSystem".split(" "),
);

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
  /\b(?:hypertension|diabetes|dementia|alzheimers?|parkinsons?|cancers?|tumors?|carcinomas?|leukemia|melanomas?|chemotherapy|chemo|radiation|stroke|seizures?|epilepsy|copd|asthma|arthritis|osteoporosis|pneumonia|sepsis|arrhythmias?|afib|atrial fibrillation|heart failure|chf|angina|myocardial|neuropathy|schizophrenia|bipolar|depression|psychosis|delirium|dialysis|renal failure|cirrhosis|hepatitis|biops(?:y|ies)|malignant|metastatic|hospice|palliative|incontinence|utis?|infections?)\b/i,
  /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ug|iu)\b/i,
  /(?<!\b(?:building|bldg|apartment|apt|suite|floor|tower|block|service)\W+)\b\d+(?:\.\d+)?\s*(?:units|unit(?!\s*(?:#|\d+[a-z]?\b(?!\s*(?:times|hours?|minutes?|mins?|days?)\b)|[a-z]\b(?!\s+(?:day|night|week|meal)\b))))\b/i,
  /(?<!\b(?:oil|vinegar|milk|juice|water|soda|sauce|broth|stock|wine|beer|shampoo|conditioner|soap|detergent|mouthwash)\W+(?=\d{3}))\b\d+(?:\.\d+)?\s*ml\b/i,
  /\b(?:a1c|hba1c|inr|egfr|spo2|blood pressure|blood sugar|glucose|bp\s+\d{2,3}\/\d{2,3})\b/i,
  /\b(?:oncology|cardiology|neurology|psychiatry|geriatrics|nephrology|endocrinology|pulmonology|rheumatology|hematology|urology|gastroenterology|dermatology|radiology|pathology|memory clinics?|memory care|infusion centers?|cancer centers?|mental health clinics?|rehab clinics?|clinic specialt(?:y|ies)|medical records?|clinical notes?|medical notes?|health conditions?)\b/i,
  /\b(?:prescriptions?|medications?|dosages?|diagnos[ei]s|prognos[ei]s|rxcui|icd\s*10|mrns?|medicare|medicaid|patient ids?|date of birth|dob)\b/i,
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
  const { seq, householdId, category, resultKind, actor, actionCode, timestampIso, prevHashHex } = record;
  return JSON.stringify(["grace-audit-v1", seq, householdId, category, resultKind, actor, actionCode, timestampIso, prevHashHex]);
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

export const DEFAULT_LIVEKIT_API_KEY = "emu-livekit-key";
export const DEFAULT_LIVEKIT_API_SECRET = "emu-livekit-secret-for-hs256-jwt";
const LIVEKIT_TEXT_ENCODER = new TextEncoder();

export async function mintLiveKitToken(input: {
  readonly roomName: string;
  readonly identity: string;
  readonly apiKey?: string;
  readonly apiSecret?: string;
  readonly canPublishData?: boolean;
  readonly canPublishScreenShare?: boolean;
  readonly video?: Readonly<Record<string, unknown>>;
}): Promise<string> {
  const issuer = input.apiKey ?? DEFAULT_LIVEKIT_API_KEY;
  const signingMaterial = input.apiSecret ?? DEFAULT_LIVEKIT_API_SECRET;
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
  const canPublishData = input.canPublishData === true;
  const canPublishSources =
    input.canPublishScreenShare === true
      ? ["camera", "microphone", "screen_share", "screen_share_audio"]
      : ["camera", "microphone"];
  const payload = Buffer.from(
    JSON.stringify({
      iss: issuer,
      sub: input.identity,
      iat: nowSec,
      nbf: nowSec,
      exp: nowSec + 3600,
      video: input.video ?? {
        roomJoin: true,
        room: input.roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData,
        canPublishSources,
      },
    }),
    "utf8",
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const hmacKey = await globalThis.crypto.subtle.importKey(
    "raw",
    LIVEKIT_TEXT_ENCODER.encode(signingMaterial),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign("HMAC", hmacKey, LIVEKIT_TEXT_ENCODER.encode(signingInput));
  const sig = Buffer.from(new Uint8Array(signature)).toString("base64url");
  return `${signingInput}.${sig}`;
}

export function liveKitRoomNameForHousehold(householdId: string): string {
  return `grace-call-${householdId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64)}`;
}

export function liveKitTransportFor(url: string): "emulator" | "livekit" {
  const parsed = URL.parse(url);
  if (parsed === null) return "livekit";
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return loopback || host.endsWith(".invalid") ? "emulator" : "livekit";
}

function parseJwtPart(part: string | undefined): Record<string, unknown> | undefined {
  if (part === undefined || part.length === 0) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

export function verifyLiveKitWebhookAuth(input: {
  readonly authorization: string | undefined;
  readonly rawBody: Uint8Array;
  readonly apiKey: string;
  readonly apiSecret: string;
  readonly nowSec?: number;
}): boolean {
  const header = input.authorization?.trim() ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : header;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [headerB64, payloadB64, sigB64] = parts;
  const jwtHeader = parseJwtPart(headerB64);
  const claims = parseJwtPart(payloadB64);
  if (jwtHeader?.alg !== "HS256" || claims === undefined || sigB64 === undefined) return false;
  const expected = createHmac("sha256", input.apiSecret).update(`${headerB64 ?? ""}.${payloadB64 ?? ""}`).digest();
  const provided = Buffer.from(sigB64, "base64url");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return false;
  if (claims.iss !== input.apiKey) return false;
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= nowSec) return false;
  if (typeof claims.nbf === "number" && claims.nbf > nowSec + 5) return false;
  const bodyHash = createHash("sha256").update(input.rawBody).digest("base64");
  return claims.sha256 === bodyHash;
}
