import { randomUUID } from "node:crypto";
import { Option } from "effect";
import { asRecord, asString, NAMESPACE_HEADER, type ParsedRequest } from "vibestack/emulate";
import {
  CALL_SERVER_ONLY_EVENTS,
  CALLING_EVENT_TYPES,
  REMOTE_CONTROL_CALLING_EVENTS,
  DEFAULT_LIVEKIT_API_KEY,
  DEFAULT_LIVEKIT_API_SECRET,
  GENESIS_AUDIT_HASH_HEX,
  MIN_WORM_RETENTION_DAYS,
  RECOVERY_DELAY_HOURS,
  ZONE_ONE_BAA_ENDPOINTS,
  computeMerkleRoot,
  decodeAuditAppendBody,
  decodeB2bQuestionnaireBody,
  decodeCallingBody,
  decodeCareCircleBody,
  decodeCompanionPairingBody,
  decodeCompanionPushTokenBody,
  decodeCompanionShow,
  decodeCompanionSyncBody,
  decodeConciergeBillPayBody,
  decodeConciergeGroceryBody,
  decodeConciergeHomeServicesBody,
  decodeConciergeHumanDeskBody,
  decodeConciergeMedicationsBody,
  decodeConciergeOperationsBody,
  decodeConciergeRidesBody,
  decodeConciergeTaskBody,
  decodeConciergeVoiceBody,
  decodeDeviceHardeningBody,
  decodeDocumentActionBody,
  decodePhiRouteBody,
  decodePrivacyShredBody,
  decodeProviderEventBody,
  decodeRemindersBody,
  decodeVaultEnvelopeBody,
  decodeVaultRecoveryBody,
  decodeWellnessBody,
  decodeZoneTwoDispatchBody,
  detectDocumentSecret,
  detectPhiLeak,
  findForbiddenSystemActorClaim,
  findForbiddenVaultPlaintextKeys,
  hashChainEntry,
  isKnownCloudEndpoint,
  isZoneOneBaaEndpoint,
  liveKitRoomNameForHousehold,
  liveKitTransportFor,
  mintLiveKitToken,
  projectForZoneTwo,
  sha256Hex,
  signAwsSigV4Headers,
  verifyAuditChain,
  verifyLiveKitWebhookAuth,
  verifyProviderEvent,
  type ActorRole,
  type AuditActor,
  type AuditCategory,
  type AuditResultKind,
  type CarePlanMode,
  type ConciergeHomeServicesBodySchema,
  type ConciergeOperationsBodySchema,
  type ConciergeRidesBodySchema,
  type ChainedAuditRecord,
  type DocCategory,
  type DocVisibilityScope,
  type EnclaveCallerRole,
  type PushPlatform,
  type VaultMode,
} from "./grace-enclave-schemas.ts";
import { handleMediaRoutes } from "./grace-enclave-media.ts";

export type EnclaveAuditEntry = ChainedAuditRecord;

export interface EnclaveMerkleBatch {
  readonly batchId: number;
  readonly uptoSeq: number;
  readonly merkleRootHex: string;
  readonly retentionDays: number;
  readonly sealedBy: string;
}

export interface EnclaveDocumentRecord {
  readonly documentId: string;
  readonly docCategory: DocCategory;
  versionNumber: number;
  visibilityScope: DocVisibilityScope;
  agentContextAllowed: boolean;
  externalCallShareable: boolean;
  highSensitivity: boolean;
  indexedForRag: boolean;
  quarantineStatus: "PendingOcr" | "QuarantinedSecret" | "ExtractedUnverified" | "VerifiedDoc" | "ArchivedDoc";
  quarantineCount: number;
  stepUpLeaseUntil: string | null;
  stepUpLeaseRemainingMin: number;
  readonly ciphertextHex: string;
}

export interface EnclaveHouseholdFile {
  readonly mediaId: string;
  readonly sentBy: string;
  readonly kind: "HouseholdPhoto" | "HouseholdPaper";
  readonly name: string;
  readonly contentType: string;
  readonly bytes: number;
  readonly sha256: string;
  state: "MediaExpected" | "MediaAvailable" | "MediaQuarantined";
  contentBase64: string;
  availableAt: string;
  readonly receivedBy: { readonly memberId: string; readonly receivedAt: string }[];
}

export interface EnclaveCompanionAreaRecord {
  revision: number;
  data: Readonly<Record<string, unknown>>;
}

export interface EnclaveInviteRecord {
  readonly code: string;
  readonly householdId: string;
  readonly memberId: string;
  readonly name: string;
  readonly role: ActorRole;
  readonly invitedBy: string;
  readonly firstName: string;
  readonly grants?: {
    readonly call: boolean;
    readonly screen: boolean;
    readonly help: boolean;
    readonly calendar: boolean;
    readonly alerts: boolean;
  };
  used: boolean;
}

export interface EnclavePushTokenRecord {
  readonly memberId: string;
  readonly platform: "apns" | "apns_voip" | "fcm";
  readonly token: string;
  readonly deviceId: string;
  readonly voip: boolean;
}

export interface EnclaveCircleMember {
  readonly memberId: string;
  readonly name: string;
  readonly role: ActorRole;
  status: "InvitedMember" | "WaitingForHerYes" | "ActiveMember" | "RevokedMember";
  callsHer: string;
  photoHash: string;
  hasCompanion: boolean;
  canViewScreen: boolean;
  canControlScreen: boolean;
  isVaultExecutor: boolean;
}

interface DispatchReceipt {
  readonly tripRef: string;
  readonly provider: string;
  readonly pickupTimeMin: number;
  readonly mobilityClass: string;
}

interface EnclaveRide {
  readonly id: string;
  pickupTimeMin: number;
  returnAtMin?: number;
  provider?: string;
  quoteRef?: string;
  amountCents?: number;
  pending?: boolean;
  cancelBy?: string;
  cancelled?: boolean;
  receipt?: DispatchReceipt;
  homeReceipt?: DispatchReceipt;
}

export interface EnclaveHouseholdState {
  readonly householdId: string;
  readonly ownerHouseholdNum: number;
  hdekStatus: "HdekActive" | "HdekShredPending" | "HdekDestroyed";
  readonly kmsKeyArn: string;
  audit: ChainedAuditRecord[];
  sealedSeq: number;
  merkleBatches: EnclaveMerkleBatch[];
  carePlan: CarePlanMode;
  vaultMode: VaultMode;
  vaultEpoch: number;
  circleRevision: number;
  circleMembers: Record<string, EnclaveCircleMember>;
  circleExtras: Record<string, unknown>;
  householdParity: Record<string, unknown>;
  videoCallingEnabled: boolean;
  remoteControlEnabled?: boolean;
  calling: Record<string, unknown>;
  vaultEnvelopes: Record<string, Record<string, unknown>>;
  vaultRecovery: {
    escrowed: boolean;
    recoveryPhase: "RecoveryIdle" | "RecoveryPending72h" | "RecoveryVetoed" | "RecoveryCompleted";
    recoveryElapsedHours: number;
    vetoCount: number;
    enclaveShareCommitmentHex: string | null;
    executorShareCommitmentHex: string | null;
  };
  documents: Record<string, EnclaveDocumentRecord>;
  householdFiles: EnclaveHouseholdFile[];
  conciergeTasks: Record<string, Record<string, unknown>>;
  conciergeVoice: Record<string, unknown>;
  conciergeVoiceHistory: Record<string, unknown>[];
  conciergeVerticals: Record<string, Record<string, unknown>> & { "home-services": HomeServicesState };
  rideDispatch: EnclaveRide[];
  rideState?: RideState;
  providerOperations: RideOperation[];
  providerEventInbox: string[];
  websiteBill?: { memberId: string; requestId: string; expiresAt: number; state: ReturnType<typeof initialBillPolicy> };
  companion: Record<string, EnclaveCompanionAreaRecord>;
  pushTokens: EnclavePushTokenRecord[];
  reminders: Record<string, Record<string, unknown>>;
  remindersRevision: number;
  wellness: Record<string, unknown>;
  wellnessRevision: number;
  deviceHardening: Record<string, unknown>;
  deviceHardeningRevision: number;
  b2bEnrolled: boolean;
  b2bQuestionnaires: Record<string, unknown>[];
  zoneTwoState: {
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
  invites: Record<string, EnclaveInviteRecord>;
  requestCount: number;
}

export interface StaticTokenEntry {
  readonly id: string;
  readonly email: string;
  readonly role?: EnclaveCallerRole;
  readonly memberId?: string;
  readonly isVaultExecutor?: boolean;
}

export interface GraceEnclaveEmulatorOptions {
  readonly port?: number;
  readonly host?: string;
  readonly graceCloudOrigin?: string;
  readonly carrierWebhookSecret?: string;
  readonly systemActorSecret?: string;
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
  readonly livekitApiKey?: string;
  readonly livekitApiSecret?: string;
  readonly videoCallingEnabled?: boolean;
  readonly remoteControlEnabled?: boolean;
  readonly apnsOrigin?: string;
  readonly fcmOrigin?: string;
  readonly stripeOrigin?: string;
  readonly allowedStaticTokens?: Readonly<Record<string, StaticTokenEntry>>;
}

export interface EnclaveSessionInfo {
  readonly accountId: string;
  readonly email: string;
  readonly actorRole: EnclaveCallerRole;
  readonly memberId: string;
  readonly isVaultExecutor: boolean;
}

export type ReplyFn = (status: number, body: unknown) => void;

export interface RouteContext {
  readonly req: ParsedRequest;
  readonly state: GraceEnclaveEmulatorState;
  readonly hh: EnclaveHouseholdState;
  readonly session: EnclaveSessionInfo;
  readonly options: GraceEnclaveEmulatorOptions;
  readonly reply: ReplyFn;
  readonly replyFile: (bytes: Buffer, contentType: string) => void;
  readonly namespace?: string;
}

function nsHeaders(namespace?: string): Readonly<Record<string, string>> {
  return namespace ? { [NAMESPACE_HEADER]: namespace } : {};
}

export function replyInviteLookup(code: string, state: GraceEnclaveEmulatorState, reply: ReplyFn): void {
  const cleanCode = code.trim();
  if (!cleanCode) {
    reply(400, { error: "invalid_request", detail: "missing_invite_code" });
    return;
  }
  const invite = state.invites[cleanCode];
  if (!invite || invite.used) {
    reply(404, { valid: false, status: "invalid" });
    return;
  }
  const seniorDisplayName = invite.invitedBy;
  const grants = invite.grants ?? {
    call: true,
    screen: invite.role !== "FamilyMember",
    help: invite.role === "PrimaryCaregiver",
    calendar: true,
    alerts: true,
  };
  reply(200, {
    valid: true,
    status: "valid",
    inviteId: invite.code,
    code: invite.code,
    householdId: invite.householdId,
    memberId: invite.memberId,
    role: invite.role,
    invitedBy: invite.invitedBy,
    invitedName: invite.name,
    firstName: invite.firstName,
    seniorName: seniorDisplayName,
    seniorDisplayName,
    expiresAt: new Date(1764000000000 + 7 * 86_400_000).toISOString(),
    grants,
  });
}

const WAITING_PAIRING_ACTIONS = new Set(["joinCircle", "skipPhoto", "askAgain", "cancelPairing"]);
const SELF_PAIRING_ACTIONS = new Set(["joinCircle", "removeThisPhone", "photoStored", "skipPhoto", "notificationsAnswered", "skipNotifications", "askAgain", "cancelPairing"]);

export function resolveAuditActor(role: EnclaveCallerRole): AuditActor | undefined {
  switch (role) {
    case "SeniorOwner":
      return "AuditSenior";
    case "PrimaryCaregiver":
      return "AuditPrimaryCaregiver";
    case "CaregiverEditor":
      return "AuditCaregiver";
    case "ConciergeAgent":
      return "AuditConcierge";
    case "SystemService":
      return "AuditEnclaveService";
    case "FamilyMember":
    case "CareHelper":
      return undefined;
  }
}

export function isHouseholdAdmin(role: EnclaveCallerRole): boolean {
  return role === "SeniorOwner" || role === "PrimaryCaregiver" || role === "SystemService";
}

export function serverVideoCallingEnabled(options: GraceEnclaveEmulatorOptions): boolean {
  if (options.videoCallingEnabled !== undefined) return options.videoCallingEnabled;
  const raw = process.env.GRACE_ENABLE_VIDEO_CALLING?.trim().toLowerCase();
  return raw === "true" || raw === "1";
}

export function serverRemoteControlEnabled(options: GraceEnclaveEmulatorOptions): boolean {
  if (!serverVideoCallingEnabled(options)) return false;
  if (options.remoteControlEnabled !== undefined) return options.remoteControlEnabled;
  const raw = process.env.GRACE_ENABLE_REMOTE_CONTROL?.trim().toLowerCase();
  return raw === "true" || raw === "1";
}

// spec/app/calendar.md, "Telling the family is offered only while an alert can reach them"
function familyAlerts(hh: EnclaveHouseholdState) {
  const caregivers = new Set(Object.values(hh.circleMembers).filter((m) =>
    m.role === "PrimaryCaregiver" && m.status === "ActiveMember" && m.hasCompanion).map((m) => m.memberId));
  if (!hh.pushTokens.some((t) => t.platform !== "apns_voip" && caregivers.has(t.memberId))) return "NoPhoneForAlerts";
  return hh.companion["notifications"]?.data["missedRemindersOn"] === false ? "AlertsTurnedOff" : "AlertsOn";
}

export function appendAudit(
  hh: EnclaveHouseholdState,
  category: AuditCategory,
  resultKind: AuditResultKind,
  actor: AuditActor,
  actionCode: string,
  sealBatch = false,
): { readonly record: ChainedAuditRecord; readonly merkleBatch?: EnclaveMerkleBatch } {
  const prev = hh.audit.at(-1);
  const seq = (prev?.seq ?? 0) + 1;
  const prevHashHex = prev?.entryHashHex ?? GENESIS_AUDIT_HASH_HEX;
  const timestampIso = new Date(1764000000000 + seq * 1000).toISOString();
  const record = hashChainEntry(prevHashHex, {
    seq,
    householdId: hh.householdId,
    category,
    resultKind,
    actor,
    actionCode,
    timestampIso,
  });
  hh.audit.push(record);
  if (!sealBatch) return { record };
  const batchId = hh.merkleBatches.length + 1;
  const merkleRootHex = computeMerkleRoot(hh.audit.map((r) => r.entryHashHex));
  const merkleBatch: EnclaveMerkleBatch = {
    batchId,
    uptoSeq: seq,
    merkleRootHex,
    retentionDays: MIN_WORM_RETENTION_DAYS,
    sealedBy: actor,
  };
  hh.sealedSeq = seq;
  hh.merkleBatches.push(merkleBatch);
  return { record, merkleBatch };
}

export function auditedDeny(
  ctx: RouteContext,
  category: AuditCategory,
  actionCode: string,
  status: number,
  payload: Readonly<Record<string, unknown>>,
): true {
  const { record } = appendAudit(ctx.hh, category, "DenyAudit", "AuditEnclaveService", actionCode);
  ctx.reply(status, { ...payload, auditSeq: record.seq });
  return true;
}

export function parseBodyOrReject<A>(
  ctx: RouteContext,
  decode: (input: unknown) => Option.Option<A>,
  detail = "schema_validation_failed",
): A | undefined {
  const claimed = findForbiddenSystemActorClaim(ctx.req.body);
  if (claimed !== undefined) {
    ctx.reply(403, { error: "system_actor_forbidden", claimed });
    return undefined;
  }
  const decoded = decode(ctx.req.body);
  if (Option.isNone(decoded)) {
    ctx.reply(400, { error: "invalid_request", detail });
    return undefined;
  }
  return decoded.value;
}

function checkCiphertextPlaintext(
  ctx: RouteContext,
  category: AuditCategory,
  actionCode: string,
): boolean {
  const forbidden = findForbiddenVaultPlaintextKeys(ctx.req.body);
  if (forbidden.length === 0) return true;
  auditedDeny(ctx, category, actionCode, 400, {
    stored: false,
    error: "plaintext_secret_rejected",
    forbiddenFields: forbidden,
  });
  return false;
}

function parseXmlKeys(xml: string): string[] {
  const keys: string[] = [];
  const pattern = /<Key>([^<]+)<\/Key>/g;
  for (let match = pattern.exec(xml); match !== null; match = pattern.exec(xml)) {
    if (match[1]) keys.push(match[1]);
  }
  return keys;
}

function parseXmlContinuation(xml: string): string | undefined {
  const match = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml);
  return match?.[1];
}

function escapeXml(raw: string): string {
  return raw.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function runSigV4KmsAndS3Shred(
  hh: EnclaveHouseholdState,
  options: GraceEnclaveEmulatorOptions,
  namespace?: string,
): Promise<{ readonly ok: true } | { readonly ok: false }> {
  const ns = nsHeaders(namespace);
  if (options.kmsEndpointUrl) {
    const kmsUrl = new URL("/", options.kmsEndpointUrl);
    for (const [target, fields] of [["CreateKey", {}], ["ScheduleKeyDeletion", { PendingWindowInDays: 7 }]] as const) {
      const body = JSON.stringify({ KeyId: hh.kmsKeyArn, ...fields });
      const signed = signAwsSigV4Headers({
        method: "POST",
        url: kmsUrl,
        service: "kms",
        body,
        extraHeaders: {
          "content-type": "application/x-amz-json-1.1",
          "x-amz-target": `TrentService.${target}`,
        },
      });
      const kmsRes = await fetch(kmsUrl, { method: "POST", headers: { ...signed, ...ns }, body });
      if (!kmsRes.ok) return { ok: false };
    }
  }
  if (options.s3EndpointUrl) {
    const bucket = options.s3PhiBucket ?? "grace-phi-enclave";
    const prefix = `households/${hh.householdId}/`;
    const allKeys: string[] = [];
    let token: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const listUrl = new URL(`/${encodeURIComponent(bucket)}`, options.s3EndpointUrl);
      listUrl.searchParams.set("list-type", "2");
      listUrl.searchParams.set("prefix", prefix);
      if (token) listUrl.searchParams.set("continuation-token", token);
      const listHeaders = signAwsSigV4Headers({ method: "GET", url: listUrl, service: "s3" });
      const listRes = await fetch(listUrl, { method: "GET", headers: { ...listHeaders, ...ns } });
      if (!listRes.ok) return { ok: false };
      const xml = await listRes.text();
      allKeys.push(...parseXmlKeys(xml));
      token = parseXmlContinuation(xml);
      if (!token) break;
    }
    if (allKeys.length > 0) {
      const deleteUrl = new URL(`/${encodeURIComponent(bucket)}?delete`, options.s3EndpointUrl);
      const deleteXml =
        `<Delete>${allKeys.map((k) => `<Object><Key>${escapeXml(k)}</Key></Object>`).join("")}</Delete>`;
      const deleteHeaders = signAwsSigV4Headers({
        method: "POST",
        url: deleteUrl,
        service: "s3",
        body: deleteXml,
        extraHeaders: { "content-type": "application/xml" },
      });
      const delRes = await fetch(deleteUrl, { method: "POST", headers: { ...deleteHeaders, ...ns }, body: deleteXml });
      if (!delRes.ok) return { ok: false };
    }
  }
  return { ok: true };
}

function safeTargetPath(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  return trimmed.startsWith("/") && !trimmed.startsWith("//") ? trimmed : fallback;
}

type ZoneTwoForwardOutcome = {
  readonly target: string | null;
  readonly status: number | null;
  readonly ok: boolean;
  readonly unconfigured?: boolean;
};

async function forwardZoneTwoPush(
  options: GraceEnclaveEmulatorOptions,
  platform: PushPlatform,
  token: string,
  payload: Record<string, unknown>,
  namespace?: string,
): Promise<ZoneTwoForwardOutcome> {
  const ns = nsHeaders(namespace);
  const fcm = platform === "fcm";
  const origin = fcm ? options.fcmOrigin : options.apnsOrigin;
  if (!origin) return { target: null, status: null, ok: true, unconfigured: true };
  const url = new URL(
    fcm ? "/v1/projects/grace-emu/messages:send" : `/3/device/${encodeURIComponent(token)}`,
    origin,
  );
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    return { target: null, status: null, ok: true, unconfigured: true };
  }
  const headers: Record<string, string> = fcm
    ? {
        authorization: "Bearer emu-fcm-oauth-token",
        "content-type": "application/json",
        ...ns,
      }
    : {
        authorization: "Bearer emu-apns-token",
        "content-type": "application/json",
        "apns-topic": platform === "apns_voip" ? "technology.graceful.companion.voip" : "technology.graceful.companion",
        "apns-push-type": platform === "apns_voip" ? "voip" : "alert",
        ...ns,
      };
  const body = fcm
    ? {
        message: {
          token,
          data: {
            eventId: asString(payload.eventId) ?? "",
            category: asString(payload.category) ?? "",
          },
        },
      }
    : {
        aps: { alert: asString(payload.category) ?? "notification", "content-available": 1 },
        eventId: asString(payload.eventId) ?? "",
        category: asString(payload.category) ?? "",
      };
  try {
    const res = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers,
      body: JSON.stringify(body),
    });
    await res.body?.cancel();
    return { target: url.toString(), status: res.status, ok: res.ok };
  } catch {
    return { target: url.toString(), status: null, ok: false };
  }
}

async function forwardZoneTwoVendor(
  ctx: RouteContext,
  vendor: "StripeVendor" | "PlaidVendor" | "InstacartVendor" | "UberGuestVendor" | "GooglePlacesVendor" | "ApnsFcmVendor",
  projectedPayload: Record<string, unknown>,
  extras: { readonly targetPath?: string; readonly pushToken?: string; readonly pushPlatform?: PushPlatform },
): Promise<ZoneTwoForwardOutcome> {
  const { options, hh, namespace } = ctx;
  const ns = nsHeaders(namespace);
  if (vendor === "ApnsFcmVendor") {
    const destinations = extras.pushToken !== undefined
      ? [{ platform: extras.pushPlatform ?? (options.apnsOrigin ? "apns" : "fcm"), token: extras.pushToken }]
      : hh.pushTokens;
    if (destinations.length === 0) {
      return { target: null, status: null, ok: false, unconfigured: true };
    }
    const results = await Promise.all(
      destinations.map((entry) => forwardZoneTwoPush(options, entry.platform, entry.token, projectedPayload, namespace)),
    );
    const configured = results.filter((entry) => !entry.unconfigured);
    if (configured.length === 0) {
      return { target: null, status: null, ok: false, unconfigured: true };
    }
    const failure = configured.find((entry) => !entry.ok);
    if (failure) return failure;
    return configured[0] ?? { target: null, status: null, ok: true };
  }
  let targetUrl: URL | undefined;
  let headers: Record<string, string> = { "content-type": "application/json", ...ns };
  let body: unknown = projectedPayload;
  if (vendor === "StripeVendor" && options.stripeOrigin) {
    targetUrl = new URL(safeTargetPath(extras.targetPath, "/v1/customers"), options.stripeOrigin);
    headers = { ...headers, authorization: "Bearer emu-stripe-key" };
    body = { metadata: projectedPayload };
  } else if (vendor === "PlaidVendor" && options.checkbookPlaidOrigin) {
    targetUrl = new URL(safeTargetPath(extras.targetPath, "/v1/rolling-average"), options.checkbookPlaidOrigin);
    headers = { ...headers, authorization: "Bearer emu-plaid-key" };
  } else if (vendor === "InstacartVendor" && options.groceryOrigin) {
    targetUrl = new URL(safeTargetPath(extras.targetPath, "/v1/orders"), options.groceryOrigin);
    headers = { ...headers, authorization: "Bearer emu-grocery-key" };
  } else if (vendor === "UberGuestVendor" && options.uberHealthOrigin) {
    targetUrl = new URL(safeTargetPath(extras.targetPath, "/v1/trips"), options.uberHealthOrigin);
    headers = { ...headers, authorization: "Bearer emu-uber-health-key" };
  } else if (vendor === "GooglePlacesVendor" && options.googlePlacesOrigin) {
    targetUrl = new URL(safeTargetPath(extras.targetPath, "/v1/places:searchText"), options.googlePlacesOrigin);
    headers = {
      ...headers,
      "x-goog-api-key": "emu-google-places-key",
      "x-goog-fieldmask": "places.id,places.displayName,places.primaryType,places.rating",
    };
    body = { textQuery: asString(projectedPayload.placeCategoryQuery) ?? "" };
  }
  if (!targetUrl) return { target: null, status: null, ok: true };
  try {
    const res = await fetch(targetUrl, { method: "POST", headers, body: JSON.stringify(body) });
    await res.body?.cancel();
    return { target: targetUrl.toString(), status: res.status, ok: res.ok };
  } catch {
    return { target: targetUrl.toString(), status: null, ok: false };
  }
}

export function handleHealthRoute(ctx: RouteContext): boolean {
  if (ctx.req.method !== "GET" || ctx.req.pathname !== "/api/product/enclave/health") return false;
  const self = ctx.hh.circleMembers[ctx.session.memberId];
  const join = self === undefined || self.role === "SeniorOwner" ? undefined : {
    householdId: ctx.hh.householdId,
    memberId: self.memberId,
    role: self.role,
    invitedBy: "Margaret",
    firstName: "Margaret",
    grants: { call: true, screen: self.canViewScreen, help: self.canViewScreen && self.canControlScreen, calendar: true, alerts: self.role === "PrimaryCaregiver" || self.role === "CaregiverEditor" },
  };
  if (self?.status === "WaitingForHerYes") {
    ctx.reply(200, { status: "ok", zoneMode: "two-zone-hipaa", waitingForHerYes: join });
    return true;
  }
  ctx.reply(200, {
    status: "ok",
    zoneMode: "two-zone-hipaa",
    enclaveHostZone: "zone-1-aws-alb",
    householdId: ctx.hh.householdId,
    ...(self?.status === "ActiveMember" && join !== undefined ? { joined: join } : {}),
    actorRole: ctx.session.actorRole,
    hdekStatus: ctx.hh.hdekStatus,
    rlsEnforced: true,
    rlsActiveHousehold: ctx.hh.householdId,
    baaPosture: {
      twoZoneIsolation: true,
      zone1BaaEndpoints: ZONE_ONE_BAA_ENDPOINTS,
      orangeCloudProxyBlocked: true,
      legacyUnattestedSmsRemoved: true,
    },
    wormRetentionMinDays: MIN_WORM_RETENTION_DAYS,
    features: {
      videoCallingEnabled: serverVideoCallingEnabled(ctx.options),
      remoteControlEnabled: serverRemoteControlEnabled(ctx.options),
    },
  });
  return true;
}

export function handleAuditChainRoute(ctx: RouteContext): boolean {
  if (ctx.req.method !== "GET" || ctx.req.pathname !== "/api/product/enclave/audit/chain") return false;
  if (!isHouseholdAdmin(ctx.session.actorRole)) {
    return auditedDeny(ctx, "Auth", "audit.chain.role_denied", 403, { error: "audit_chain_denied" });
  }
  const expectedRoot = ctx.req.query.expectedRoot;
  const afterRaw = ctx.req.query.afterSeq;
  const limitRaw = ctx.req.query.limit;
  if ((afterRaw !== undefined || limitRaw !== undefined) && expectedRoot !== undefined) {
    ctx.reply(400, { error: "invalid_request", detail: "expected_root_not_supported_with_pagination" });
    return true;
  }
  const latestBatch = ctx.hh.merkleBatches.at(-1) ?? null;
  if (afterRaw !== undefined || limitRaw !== undefined) {
    const afterSeq = afterRaw === undefined ? 0 : Number(afterRaw);
    const limit = limitRaw === undefined ? 1000 : Number(limitRaw);
    if (!Number.isSafeInteger(afterSeq) || afterSeq < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
      ctx.reply(400, { error: "invalid_request", detail: "invalid_audit_page" });
      return true;
    }
    const pageRecords = ctx.hh.audit.filter((r) => r.seq > afterSeq).slice(0, limit);
    const fullVerification = verifyAuditChain(ctx.hh.audit);
    const last = pageRecords.at(-1);
    ctx.reply(fullVerification.ok ? 200 : 409, {
      householdId: ctx.hh.householdId,
      verification: {
        ok: fullVerification.ok,
        valid: fullVerification.ok,
        count: pageRecords.length,
        headHashHex: last?.entryHashHex ?? fullVerification.headHashHex,
      },
      retentionMinDays: MIN_WORM_RETENTION_DAYS,
      latestBatch,
      records: pageRecords,
      page: {
        afterSeq,
        limit,
        nextAfterSeq: pageRecords.length === limit && last !== undefined ? last.seq : null,
      },
    });
    return true;
  }
  const verification = verifyAuditChain(ctx.hh.audit, expectedRoot);
  ctx.reply(verification.ok ? 200 : 409, {
    householdId: ctx.hh.householdId,
    verification,
    retentionMinDays: MIN_WORM_RETENTION_DAYS,
    latestBatch,
    records: ctx.hh.audit,
  });
  return true;
}

export function initialCallingState(configured: boolean): EnclaveHouseholdState["calling"] {
  return {
    callId: 0,
    configured,
    videoCallingEnabled: false,
    remoteControlEnabled: false,
    phase: "NoCall",
    endReason: "NotEnded",
    caller: "",
    withWhom: "",
    wantsScreen: false,
    ringSec: 0,
    callable: [],
    seeScreen: [],
    helpOnScreen: [],
    primaryId: "",
    primaryCaregiverId: "",
    people: [],
    joined: [],
    seniorAnswered: false,
    sharePhase: "NotSharing",
    missedNotified: false,
  };
}

export function initialConciergeVoice(): EnclaveHouseholdState["conciergeVoice"] {
  return {
    phase: "CallIdle",
    callerIdSource: "SharedAttestedPoolDid",
    attestation: "StirShakenA",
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

export function initialConciergeVerticals(): EnclaveHouseholdState["conciergeVerticals"] {
  return {
    rides: { trips: [] },
    grocery: { orders: [] },
    medications: { meds: [] },
    "bill-pay": initialBillPolicy(),
    "home-services": initialHomeServices(),
    "human-desk": { tickets: [], verified: false },
  };
}

export function initialCompanionSync(): EnclaveHouseholdState["companion"] {
  return {
    digest: { revision: 0, data: {} },
    calendar: { revision: 0, data: {} },
    services: { revision: 0, data: {} },
    notifications: { revision: 0, data: {} },
    pairing: { revision: 0, data: {} },
    media: { revision: 0, data: {} },
    stations: { revision: 0, data: {} },
  };
}

function purgeHouseholdPhi(hh: EnclaveHouseholdState): void {
  hh.hdekStatus = "HdekDestroyed";
  hh.documents = {};
  hh.householdFiles = [];
  hh.vaultEnvelopes = {};
  hh.vaultRecovery = {
    escrowed: false,
    recoveryPhase: "RecoveryIdle",
    recoveryElapsedHours: 0,
    vetoCount: 0,
    enclaveShareCommitmentHex: null,
    executorShareCommitmentHex: null,
  };
  hh.conciergeTasks = {};
  hh.conciergeVoice = initialConciergeVoice();
  hh.conciergeVoiceHistory = [];
  hh.rideDispatch = [];
  delete hh.rideState;
  hh.providerOperations = [];
  hh.providerEventInbox = [];
  delete hh.websiteBill;
  hh.conciergeVerticals = initialConciergeVerticals();
  hh.companion = initialCompanionSync();
  hh.calling = initialCallingState(false);
  hh.wellness = { quietHours: false, optedOut: false, checkInsToday: 0, activeModule: null };
  hh.wellnessRevision = 0;
  hh.pushTokens = [];
  hh.reminders = {};
  hh.remindersRevision = 0;
  hh.b2bQuestionnaires = [];
  hh.b2bEnrolled = false;
}

export async function handleCoreAndPrivacyRoutes(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, options, reply } = ctx;
  const { householdId } = hh;

  if (req.method === "POST" && req.pathname === "/api/product/enclave/audit") {
    const body = parseBodyOrReject(ctx, decodeAuditAppendBody);
    if (!body) return true;
    if ("action" in body) {
      if (!isHouseholdAdmin(session.actorRole)) {
        return auditedDeny(ctx, "Auth", "audit.extend_retention.role_denied", 403, { error: "audit_retention_denied" });
      }
      if (body.targetDays < MIN_WORM_RETENTION_DAYS) {
        return auditedDeny(ctx, "Auth", "audit.extend_retention.rejected", 403, {
          error: "audit_retention_rejected",
          minRetentionDays: MIN_WORM_RETENTION_DAYS,
        });
      }
      const outcome = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "audit.retention.extended");
      reply(200, {
        householdId,
        action: "extendRetention",
        retentionDays: body.targetDays,
        state: {
          lastSeq: outcome.record.seq,
          sealedSeq: hh.sealedSeq,
          merkleRoots: hh.merkleBatches.map((b) => b.merkleRootHex),
          retentionDays: body.targetDays,
          ephemeralRaw: false,
        },
        auditSeq: outcome.record.seq,
      });
      return true;
    }
    const auditActor = resolveAuditActor(session.actorRole);
    if (!auditActor) {
      return auditedDeny(ctx, "Auth", "audit.append.role_denied", 403, { error: "audit_actor_denied" });
    }
    if (body.sealBatch === true && !isHouseholdAdmin(session.actorRole)) {
      return auditedDeny(ctx, "Auth", "audit.seal_batch.role_denied", 403, { error: "audit_seal_denied" });
    }
    const outcome = appendAudit(hh, body.category, body.resultKind, auditActor, body.actionCode, body.sealBatch === true);
    reply(201, {
      householdId,
      record: outcome.record,
      state: {
        lastSeq: outcome.record.seq,
        sealedSeq: hh.sealedSeq,
        merkleRoots: hh.merkleBatches.map((b) => b.merkleRootHex),
        retentionDays: MIN_WORM_RETENTION_DAYS,
        ephemeralRaw: false,
      },
      ...(outcome.merkleBatch ? { merkleBatch: outcome.merkleBatch } : {}),
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/phi/route") {
    const body = parseBodyOrReject(ctx, decodePhiRouteBody);
    if (!body) return true;
    if ("action" in body) {
      if (!isHouseholdAdmin(session.actorRole)) {
        return auditedDeny(ctx, "Phi", "phi.hdek.rotate.role_denied", 403, { error: "hdek_rotate_denied" });
      }
      hh.vaultEpoch += 1;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "phi.hdek.rotated");
      reply(200, {
        householdId,
        action: "rotateHdek",
        rotated: true,
        hdekVersion: hh.vaultEpoch,
        auditSeq: record.seq,
      });
      return true;
    }
    if (!isKnownCloudEndpoint(body.endpoint)) {
      reply(400, { error: "invalid_request", detail: "unknown_cloud_endpoint" });
      return true;
    }
    const rlsHousehold = body.targetHousehold ?? hh.ownerHouseholdNum;
    const enclaveState = {
      ownerHousehold: hh.ownerHouseholdNum,
      hdekStatus: hh.hdekStatus,
      activePhiStored: hh.hdekStatus === "HdekActive",
      backupsRecoverable: hh.hdekStatus === "HdekActive",
      identityMapPurged: hh.hdekStatus === "HdekDestroyed",
      wormRetentionDays: MIN_WORM_RETENTION_DAYS,
      wormPseudonymizedOnly: true,
    };
    if (rlsHousehold !== hh.ownerHouseholdNum) {
      return auditedDeny(ctx, "Phi", "phi.route.denied.CrossTenantRlsMismatch", 403, {
        admitted: false,
        error: "phi_route_denied",
        reason: "CrossTenantRlsMismatch",
        endpoint: body.endpoint,
        requestedEndpoint: body.endpoint,
        state: enclaveState,
        out: [],
      });
    }
    if (!isZoneOneBaaEndpoint(body.endpoint)) {
      return auditedDeny(ctx, "Phi", "phi.route.denied.NonBaaEndpointBlocked", 403, {
        admitted: false,
        error: "phi_route_denied",
        reason: "NonBaaEndpointBlocked",
        endpoint: body.endpoint,
        requestedEndpoint: body.endpoint,
        state: enclaveState,
        out: [],
      });
    }
    const { record } = appendAudit(hh, "Phi", "AllowAudit", "AuditEnclaveService", `phi.route.admitted.${body.endpoint}`);
    reply(200, {
      admitted: true,
      householdId,
      endpoint: body.endpoint,
      rlsHousehold,
      kmsHousehold: hh.ownerHouseholdNum,
      state: enclaveState,
      out: [],
      auditSeq: record.seq,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/zone2/dispatch") {
    const body = parseBodyOrReject(ctx, decodeZoneTwoDispatchBody);
    if (!body) return true;
    const attachedPhiLeak = typeof body.attachedPhi === "string" && body.attachedPhi.trim().length > 0;
    const projected = projectForZoneTwo(body.vendor, body.payload);
    if (!projected.ok || attachedPhiLeak) {
      const decision = !projected.ok ? projected.decision : "BlockedPhiDetected";
      const detail = !projected.ok ? projected.detail : "Attached PHI blocked at Zone-2 boundary";
      hh.zoneTwoState.blockedCount += 1;
      hh.zoneTwoState.lastDecision = decision;
      return auditedDeny(ctx, "Phi", `zone2.blocked.${body.vendor}.${decision}`, 422, {
        dispatched: false,
        vendor: body.vendor,
        decision,
        detail,
        state: { ...hh.zoneTwoState },
        out: [],
      });
    }
    const forwarded = await forwardZoneTwoVendor(ctx, body.vendor, projected.payload, {
      targetPath: body.targetPath,
      pushToken: body.pushToken,
      pushPlatform: body.pushPlatform,
    });
    if (forwarded.unconfigured) {
      return auditedDeny(ctx, "Phi", `zone2.unconfigured.${body.vendor}`, 503, {
        dispatched: false,
        error: "zone2_target_unconfigured",
        vendor: body.vendor,
        status: null,
      });
    }
    if (!forwarded.ok) {
      const { record } = appendAudit(hh, "Phi", "ErrorAudit", "AuditEnclaveService", `zone2.dispatch_failed.${body.vendor}`);
      reply(502, {
        dispatched: false,
        error: "zone2_upstream_failed",
        vendor: body.vendor,
        target: forwarded.target,
        status: forwarded.status,
        projectedPayload: projected.payload,
        auditSeq: record.seq,
      });
      return true;
    }
    hh.zoneTwoState.dispatchedCount += 1;
    if (body.vendor === "StripeVendor") hh.zoneTwoState.stripeSentCount += 1;
    if (body.vendor === "ApnsFcmVendor") hh.zoneTwoState.pushSentCount += 1;
    hh.zoneTwoState.lastDecision = "DispatchedClean";
    hh.zoneTwoState.lastSentVendor = body.vendor;
    hh.zoneTwoState.lastSentField = Object.keys(projected.payload)[0] ?? "";
    const firstVal = Object.values(projected.payload)[0];
    hh.zoneTwoState.lastSentValue = typeof firstVal === "string" ? firstVal : JSON.stringify(firstVal ?? "");
    const { record } = appendAudit(hh, "Phi", "AllowAudit", "AuditEnclaveService", `zone2.dispatched.${body.vendor}`);
    reply(200, {
      dispatched: true,
      vendor: body.vendor,
      ...(forwarded.target !== null ? { target: forwarded.target, status: forwarded.status } : {}),
      decision: "DispatchedClean",
      projectedPayload: projected.payload,
      state: { ...hh.zoneTwoState },
      out: [],
      auditSeq: record.seq,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/privacy/shred") {
    const body = parseBodyOrReject(ctx, decodePrivacyShredBody);
    if (!body) return true;
    if (!isHouseholdAdmin(session.actorRole)) {
      return auditedDeny(ctx, "Phi", "privacy.hdek.crypto_shred_role_denied", 403, {
        error: "privacy_shred_forbidden",
        actorRole: session.actorRole,
      });
    }
    if (body.confirmHouseholdId !== undefined && body.confirmHouseholdId !== householdId) {
      return auditedDeny(ctx, "Phi", "privacy.hdek.crypto_shred_household_mismatch", 403, {
        error: "privacy_shred_household_mismatch",
      });
    }
    const external = await runSigV4KmsAndS3Shred(hh, options, ctx.namespace);
    if (!external.ok) {
      reply(503, { error: "crypto_shred_unavailable" });
      return true;
    }
    purgeHouseholdPhi(hh);
    const outcome = appendAudit(hh, "Phi", "AllowAudit", "AuditEnclaveService", "privacy.hdek.crypto_shred", true);
    const shreddedState = {
      ownerHousehold: hh.ownerHouseholdNum,
      hdekStatus: "HdekDestroyed" as const,
      activePhiStored: false,
      backupsRecoverable: false,
      identityMapPurged: true,
      wormRetentionDays: MIN_WORM_RETENTION_DAYS,
      wormPseudonymizedOnly: true,
    };
    reply(200, {
      householdId,
      hdekStatus: "HdekDestroyed",
      activePhiStored: false,
      backupsRecoverable: false,
      identityMapPurged: true,
      wormRetentionDays: MIN_WORM_RETENTION_DAYS,
      wormAuditPreserved: true,
      externalShred: { kmsScheduledDeletion: true, s3ObjectsPurged: true },
      auditRecord: outcome.record,
      ...(outcome.merkleBatch ? { merkleBatch: outcome.merkleBatch } : {}),
      state: shreddedState,
      out: [],
    });
    return true;
  }

  return false;
}

function personFor(m: EnclaveCircleMember) {
  return {
    name: m.name,
    photo: m.photoHash.length > 0 ? { tag: "PhotoRef" as const, hash: m.photoHash } : { tag: "NoPhoto" as const },
    hasCompanion: m.hasCompanion,
    canViewScreen: m.canViewScreen,
    canControlScreen: m.canControlScreen,
    callsHer: m.callsHer,
  };
}

function circleSnapshot(hh: EnclaveHouseholdState) {
  const knownIds = Object.keys(hh.circleMembers);
  const roles: Record<string, ActorRole> = {};
  const statuses: Record<string, string> = {};
  const people: Record<string, ReturnType<typeof personFor>> = {};
  const members = knownIds.map((memberId) => {
    const m = hh.circleMembers[memberId];
    roles[memberId] = m.role;
    statuses[memberId] = m.status;
    const person = personFor(m);
    people[memberId] = person;
    return { memberId, role: m.role, status: m.status, person };
  });
  return {
    householdId: hh.householdId,
    carePlan: hh.carePlan,
    vaultMode: hh.vaultMode,
    videoCallingEnabled: hh.videoCallingEnabled,
    remoteControlEnabled: hh.videoCallingEnabled && hh.remoteControlEnabled === true,
    members,
    householdParity: hh.householdParity,
    state: {
      carePlan: hh.carePlan,
      vaultMode: hh.vaultMode,
      videoCallingEnabled: hh.videoCallingEnabled,
      remoteControlEnabled: hh.videoCallingEnabled && hh.remoteControlEnabled === true,
      revision: hh.circleRevision,
      knownIds,
      roles,
      statuses,
      people,
      ...hh.circleExtras,
    },
  };
}

type CircleMutationResult =
  | { readonly ok: true; readonly issuedInvite?: { readonly memberId: string; readonly inviteToken: string } }
  | { readonly ok: false; readonly error?: "feature_disabled" | "remote_control_disabled" };

function maySetScreenAccess(hh: EnclaveHouseholdState, role: EnclaveCallerRole): boolean {
  return role === "SeniorOwner" || (role === "PrimaryCaregiver" && hh.carePlan === "ManagedMemorySupport");
}

function screenAccessTarget(hh: EnclaveHouseholdState, memberId: string): EnclaveCircleMember | undefined {
  const m = hh.circleMembers[memberId];
  if (!m || memberId === "senior" || m.role === "SeniorOwner" || m.role === "ConciergeAgent" || m.status === "RevokedMember") {
    return undefined;
  }
  return m;
}

function applyCircleMutation(ctx: RouteContext, body: ReturnType<typeof decodeCareCircleBody> extends Option.Option<infer T> ? T : never): CircleMutationResult {
  const { hh, session, state, options } = ctx;
  const role = session.actorRole;
  const seniorOnly = new Set([
    "declineManagedPlan",
    "seniorVeto",
    "answerSeniorPhoto",
    "reportHomeHazard",
    "askSusanForHelp",
    "susanAlertTimedOut",
    "susanAlertOffline",
    "susanAlertBackOnline",
  ]);
  const primaryOnly = new Set(["requestManagedPlan", "offerSeniorPhoto", "confirmSusanAlert"]);
  if (seniorOnly.has(body.action) && role !== "SeniorOwner" && role !== "SystemService") return { ok: false };
  if (primaryOnly.has(body.action) && role !== "PrimaryCaregiver" && role !== "SystemService") return { ok: false };
  if ((body.action === "revoke" || body.action === "revokeMember" || body.action === "closeHomeHazard" || body.action === "closeHelpAlert") && !isHouseholdAdmin(role)) return { ok: false };
  if ((body.action === "proposeAction" || body.action === "editHouseholdParity") && role !== "SeniorOwner" && role !== "PrimaryCaregiver" && role !== "CaregiverEditor" && role !== "SystemService") return { ok: false };
  if (body.action === "proposeAction" && role === "SeniorOwner") return { ok: false };
  if ((body.action === "invite" || body.action === "inviteMember") && body.isVaultExecutor === true && body.role === "ConciergeAgent") return { ok: false };
  if (body.action === "setScreenView" || body.action === "setScreenControl") {
    if (!maySetScreenAccess(hh, role)) return { ok: false };
    const target = screenAccessTarget(hh, body.memberId);
    if (!target) return { ok: false };
    if (body.allowed && !serverRemoteControlEnabled(options)) return { ok: false, error: "remote_control_disabled" };
    if (body.action === "setScreenView" && (target.canViewScreen === body.allowed || (body.allowed && !(hh.videoCallingEnabled && hh.remoteControlEnabled === true)))) {
      return { ok: false };
    }
    if (body.action === "setScreenControl" && (target.canControlScreen === body.allowed || (body.allowed && !(hh.videoCallingEnabled && hh.remoteControlEnabled === true)))) {
      return { ok: false };
    }
  }
  if (body.action === "setVideoCallingEnabled") {
    if (role !== "SeniorOwner" && role !== "PrimaryCaregiver") return { ok: false };
    if (body.on && !serverVideoCallingEnabled(options)) return { ok: false, error: "feature_disabled" };
    if (body.on === hh.videoCallingEnabled) return { ok: false };
  }
  if (body.action === "accept") {
    const inv = Object.hasOwn(state.invites, body.inviteToken) ? state.invites[body.inviteToken] : undefined;
    if (hh.circleMembers[body.memberId]?.status !== "InvitedMember" || !inv || inv.used ||
        inv.householdId !== hh.householdId || inv.memberId !== body.memberId) return { ok: false };
  }
  if (body.action === "setRemoteControlEnabled") {
    if (role !== "SeniorOwner" && role !== "PrimaryCaregiver") return { ok: false };
    if (body.on && !serverRemoteControlEnabled(options)) return { ok: false, error: "remote_control_disabled" };
    if (body.on && !hh.videoCallingEnabled) return { ok: false };
    if (body.on === (hh.remoteControlEnabled === true)) return { ok: false };
  }

  hh.circleRevision += 1;
  switch (body.action) {
    case "invite":
    case "inviteMember": {
      const inviteToken = `inv_${sha256Hex(`${hh.householdId}:${body.memberId}:${String(hh.circleRevision)}`).slice(0, 24)}`;
      hh.circleMembers[body.memberId] = {
        memberId: body.memberId,
        name: body.name,
        role: body.role,
        status: "InvitedMember",
        callsHer: "Margaret",
        photoHash: "",
        hasCompanion: false,
        canViewScreen: false,
        canControlScreen: false,
        isVaultExecutor: body.isVaultExecutor === true,
      };
      state.invites[inviteToken] = {
        code: inviteToken,
        householdId: hh.householdId,
        memberId: body.memberId,
        name: body.name,
        role: body.role,
        invitedBy: "Margaret",
        firstName: "Margaret",
        used: false,
      };
      return { ok: true, issuedInvite: { memberId: body.memberId, inviteToken } };
    }
    case "accept": {
      const member = hh.circleMembers[body.memberId];
      if (!member) return { ok: false };
      member.status = "WaitingForHerYes";
      const inv = state.invites[body.inviteToken];
      if (inv) inv.used = true;
      return { ok: true };
    }
    case "revoke":
    case "revokeMember": {
      const member = hh.circleMembers[body.memberId];
      if (member) member.status = "RevokedMember";
      for (const inv of Object.values(state.invites)) {
        if (inv.householdId === hh.householdId && inv.memberId === body.memberId) inv.used = true;
      }
      hh.vaultEpoch += 1;
      return { ok: true };
    }
    case "editHouseholdParity":
      hh.householdParity = { ...hh.householdParity, [body.section]: body.data };
      return { ok: true };
    case "changeCarePlan":
      hh.carePlan = body.targetPlan;
      return { ok: true };
    case "requestManagedPlan":
      hh.circleExtras.managedPlanRequested = true;
      return { ok: true };
    case "declineManagedPlan":
      hh.circleExtras.managedPlanRequested = false;
      return { ok: true };
    case "setVaultMode":
      hh.vaultMode = body.targetVaultMode;
      return { ok: true };
    case "setScreenView": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.canViewScreen = body.allowed;
      hh.circleExtras.lastAccessChange = { memberId: body.memberId, permission: "ScreenViewPermission", allowed: body.allowed, changedBy: role, atRevision: hh.circleRevision };
      return { ok: true };
    }
    case "setScreenControl": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.canControlScreen = body.allowed;
      hh.circleExtras.lastAccessChange = { memberId: body.memberId, permission: "ScreenControlPermission", allowed: body.allowed, changedBy: role, atRevision: hh.circleRevision };
      return { ok: true };
    }
    case "setVideoCallingEnabled":
      hh.videoCallingEnabled = body.on;
      hh.calling.videoCallingEnabled = body.on;
      if (!body.on) {
        hh.remoteControlEnabled = false;
        hh.calling.remoteControlEnabled = false;
      }
      return { ok: true };
    case "setRemoteControlEnabled":
      hh.remoteControlEnabled = body.on && hh.videoCallingEnabled;
      hh.calling.remoteControlEnabled = hh.remoteControlEnabled;
      return { ok: true };
    case "setPhoto": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.photoHash = body.hash;
      return { ok: true };
    }
    case "offerSeniorPhoto":
      hh.circleExtras.proposedSeniorPhoto = body.hash;
      return { ok: true };
    case "answerSeniorPhoto": {
      if (body.use && typeof hh.circleExtras.proposedSeniorPhoto === "string") {
        const senior = hh.circleMembers.senior;
        if (senior) senior.photoHash = hh.circleExtras.proposedSeniorPhoto;
      }
      hh.circleExtras.proposedSeniorPhoto = "";
      return { ok: true };
    }
    case "chooseCallsHer": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.callsHer = body.word;
      return { ok: true };
    }
    case "reportHomeHazard": {
      const open = Array.isArray(hh.circleExtras.openProblems) ? [...(hh.circleExtras.openProblems as string[])] : [];
      if (!open.includes(body.kind)) open.push(body.kind);
      hh.circleExtras.openProblems = open;
      hh.circleExtras.homeHazard = { kind: body.kind, open: true };
      return { ok: true };
    }
    case "closeHomeHazard":
      hh.circleExtras.openProblems = [];
      hh.circleExtras.homeHazard = null;
      return { ok: true };
    case "askSusanForHelp":
      hh.circleExtras.alertsSent = (typeof hh.circleExtras.alertsSent === "number" ? hh.circleExtras.alertsSent : 0) + 1;
      hh.circleExtras.helpAlert = { status: "AlertSending", concern: "HelpAsked" };
      return { ok: true };
    case "confirmSusanAlert":
      hh.circleExtras.helpAlert = { status: "AlertDelivered", concern: body.concern, number: body.number };
      return { ok: true };
    case "susanAlertTimedOut":
      hh.circleExtras.helpAlert = { status: "AlertNotDelivered", concern: body.concern };
      return { ok: true };
    case "susanAlertOffline":
      hh.circleExtras.helpAlert = { status: "AlertNoInternet", concern: body.concern };
      return { ok: true };
    case "susanAlertBackOnline":
      hh.circleExtras.helpAlert = { status: "AlertSending", concern: body.concern };
      return { ok: true };
    case "closeHelpAlert":
      hh.circleExtras.helpAlert = null;
      return { ok: true };
    case "pairCompanion": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.hasCompanion = true;
      return { ok: true };
    }
    case "proposeAction":
    case "seniorVeto":
      return { ok: true };
  }
}

function callingParticipantFor(session: EnclaveSessionInfo): string {
  if (session.actorRole === "SeniorOwner") return "senior";
  if (session.actorRole === "ConciergeAgent") return "graceHelp";
  return session.memberId;
}

function callingList(calling: Record<string, unknown>, key: string): string[] {
  const raw = calling[key];
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
}

function settleCallingPhase(calling: Record<string, unknown>): void {
  const joined = callingList(calling, "joined");
  const phase = asString(calling.phase);
  if ((phase === "Ringing" || phase === "Live") && joined.includes("senior") && joined.some((p) => p !== "senior")) {
    calling.phase = "Live";
  }
}

function endCall(calling: Record<string, unknown>, endReason: string): void {
  calling.phase = "Ended";
  calling.endReason = endReason;
  calling.people = [];
  calling.joined = [];
  calling.sharePhase = "NotSharing";
}

async function buildLiveKitMetadata(hh: EnclaveHouseholdState, session: EnclaveSessionInfo, options: GraceEnclaveEmulatorOptions) {
  const phase = asString(hh.calling.phase);
  if (phase !== "Ringing" && phase !== "Live") return undefined;
  const identity = callingParticipantFor(session);
  if (!callingList(hh.calling, "people").includes(identity)) return undefined;
  const roomName = liveKitRoomNameForHousehold(hh.householdId);
  const url = options.livekitOrigin ?? "wss://livekit.enclave.invalid";
  const remoteControlEnabled = serverRemoteControlEnabled(options);
  const token = await mintLiveKitToken({
    roomName,
    identity,
    apiKey: options.livekitApiKey,
    apiSecret: options.livekitApiSecret,
    canPublishData: remoteControlEnabled,
    canPublishScreenShare: remoteControlEnabled,
  });
  return { url, roomName, token, identity, transport: liveKitTransportFor(url) };
}

async function ensureLiveKitMetadata(
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  namespace?: string,
) {
  const livekit = await buildLiveKitMetadata(hh, session, options);
  if (livekit && options.livekitOrigin) {
    const serviceToken = await mintLiveKitToken({
      roomName: livekit.roomName,
      identity: "grace-enclave",
      apiKey: options.livekitApiKey,
      apiSecret: options.livekitApiSecret,
      video: { roomCreate: true, roomList: true, room: livekit.roomName },
    });
    await fetch(new URL("/twirp/livekit.RoomService/CreateRoom", options.livekitOrigin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${serviceToken}`,
        ...nsHeaders(namespace),
      },
      body: JSON.stringify({ name: livekit.roomName, empty_timeout: 300, max_participants: 4 }),
    }).catch(() => undefined);
  }
  return livekit;
}

function callingGlanceFor(calling: Record<string, unknown>) {
  if (calling.videoCallingEnabled !== true) return { tag: "CallingDisabled" };
  const phase = asString(calling.phase) ?? "NoCall";
  const withWhom = asString(calling.withWhom) ?? "";
  if (phase === "Live") return { tag: "OnCallWith" };
  if (phase === "Ringing") return { tag: "CallingOut", callingWho: withWhom };
  return { tag: "CallableFaces" };
}

function documentPayload(hh: EnclaveHouseholdState, doc: EnclaveDocumentRecord, action: string, auditSeq: number, stored?: boolean) {
  const verified = doc.quarantineStatus === "VerifiedDoc";
  return {
    ...(stored === undefined ? {} : { stored }),
    action,
    householdId: hh.householdId,
    documentId: doc.documentId,
    docCategory: doc.docCategory,
    versionNumber: doc.versionNumber,
    visibilityScope: doc.visibilityScope,
    quarantineStatus: doc.quarantineStatus,
    quarantineCount: doc.quarantineCount,
    indexedForRag: doc.indexedForRag,
    agentContextAllowed: doc.agentContextAllowed,
    externalCallShareable: doc.externalCallShareable,
    highSensitivity: doc.highSensitivity,
    stepUpLeaseRemainingMin: doc.stepUpLeaseRemainingMin,
    stepUpLeaseUntil: doc.stepUpLeaseUntil,
    visibleToSeniorPrompt: verified && doc.visibilityScope === "SeniorAndCaregiver",
    eligibleForAgentRetrieval: verified && doc.agentContextAllowed && (!doc.highSensitivity || doc.stepUpLeaseRemainingMin > 0),
    eligibleForExternalCall: verified && doc.externalCallShareable && !doc.highSensitivity,
    existencePointerOnly: doc.highSensitivity && doc.stepUpLeaseRemainingMin === 0,
    ciphertextOnly: true,
    auditSeq,
  };
}

export async function handleCareCallingRoutes(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, options, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/circle") {
    if (req.method === "GET") {
      reply(200, circleSnapshot(hh));
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeCareCircleBody);
      if (!body) return true;
      const result = applyCircleMutation(ctx, body);
      if (!result.ok) {
        return auditedDeny(ctx, "Auth", `circle.${body.action}.rejected`, 403, {
          error: result.error ?? "care_circle_rejected",
          action: body.action,
        });
      }
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `circle.${body.action}`);
      if (body.action === "accept") {
        reply(200, { householdId, action: body.action, auditSeq: record.seq });
        return true;
      }
      const snap = circleSnapshot(hh);
      reply(body.action === "invite" || body.action === "inviteMember" ? 201 : 200, {
        householdId,
        action: body.action,
        ...(result.issuedInvite ?? {}),
        carePlan: snap.carePlan,
        vaultMode: snap.vaultMode,
        videoCallingEnabled: snap.videoCallingEnabled,
        remoteControlEnabled: snap.remoteControlEnabled,
        members: snap.members,
        householdParity: snap.householdParity,
        state: snap.state,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/calling") {
    const videoCallingEnabled = serverVideoCallingEnabled(options);
    const remoteControlEnabled = serverRemoteControlEnabled(options);
    const features = { videoCallingEnabled, remoteControlEnabled };
    if (!videoCallingEnabled) {
      return auditedDeny(ctx, "RemoteControl", "calling.feature_disabled", 403, { error: "feature_disabled" });
    }
    if (req.method === "GET") {
      const livekit = await buildLiveKitMetadata(hh, session, options);
      reply(200, {
        householdId,
        features,
        glance: callingGlanceFor(hh.calling),
        state: hh.calling,
        ...(livekit ? { livekit } : {}),
      });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeCallingBody);
      if (!body) return true;
      const replyCallingState = (actor: AuditActor, actionCode: string, livekit: Awaited<ReturnType<typeof buildLiveKitMetadata>>) => {
        const { record } = appendAudit(hh, "RemoteControl", "AllowAudit", actor, actionCode);
        reply(200, {
          householdId,
          features,
          glance: callingGlanceFor(hh.calling),
          state: hh.calling,
          out: [],
          ...(livekit ? { livekit } : {}),
          auditSeq: record.seq,
        });
        return true;
      };
      if ("action" in body) {
        if (body.action === "joinCall") {
          const phase = asString(hh.calling.phase);
          const who = callingParticipantFor(session);
          const people = callingList(hh.calling, "people");
          if ((phase !== "Ringing" && phase !== "Live") || !people.includes(who)) {
            return auditedDeny(ctx, "RemoteControl", "calling.joinCall.rejected", 403, { error: "calling_rejected" });
          }
          const joined = callingList(hh.calling, "joined");
          if (who === "senior" && phase === "Ringing" && hh.calling.caller !== "senior") hh.calling.seniorAnswered = true;
          if (who !== "senior" && hh.calling.seniorAnswered === true && people.includes("senior") && !joined.includes("senior")) {
            joined.push("senior");
          }
          if (!joined.includes(who) && (who !== "senior" || hh.calling.seniorAnswered === true)) joined.push(who);
          hh.calling.joined = joined;
          settleCallingPhase(hh.calling);
          const livekit = await ensureLiveKitMetadata(hh, session, options, ctx.namespace);
          return replyCallingState(resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "calling.joinCall", livekit);
        }
        if (session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "RemoteControl", `calling.${body.action}.role_denied`, 403, {
            error: "forbidden_actor",
            action: body.action,
            actorRole: session.actorRole,
          });
        }
        if (body.action === "syncCircle") {
          const members = Object.values(hh.circleMembers);
          const callable = members.filter(
            (m) => hh.videoCallingEnabled && m.memberId !== "senior" && m.status === "ActiveMember" && m.hasCompanion && m.role !== "ConciergeAgent",
          );
          const seeIds = callable.filter((m) => m.canViewScreen).map((m) => m.memberId);
          const helpIds = callable.filter((m) => m.canControlScreen).map((m) => m.memberId);
          const primaryCaregiverId = members.find((m) => m.role === "PrimaryCaregiver" && m.status === "ActiveMember")?.memberId ?? "";
          hh.calling.callable = callable.map((m) => m.memberId);
          hh.calling.seeScreen = seeIds;
          hh.calling.helpOnScreen = helpIds;
          hh.calling.primaryCaregiverId = primaryCaregiverId;
          hh.calling.primaryId = hh.carePlan === "ManagedMemorySupport" && helpIds.includes(primaryCaregiverId) ? primaryCaregiverId : "";
          hh.calling.videoCallingEnabled = hh.videoCallingEnabled;
        } else if (body.action === "sfuJoined") {
          const joined = callingList(hh.calling, "joined");
          if (!joined.includes(body.who)) joined.push(body.who);
          hh.calling.joined = joined;
          settleCallingPhase(hh.calling);
        } else if (body.action === "tickRing") {
          hh.calling.ringSec = body.elapsedSec;
        } else {
          hh.calling.missedNotified = true;
        }
        return replyCallingState("AuditEnclaveService", `calling.${body.action}`, await buildLiveKitMetadata(hh, session, options));
      }
      const rawEvent = asRecord(asRecord(req.body)?.event);
      const eventType = body.event.type;
      if (!CALLING_EVENT_TYPES.has(eventType)) {
        reply(400, { error: "invalid_request", detail: "invalid_calling_event" });
        return true;
      }
      if (CALL_SERVER_ONLY_EVENTS.has(eventType) && session.actorRole !== "SystemService") {
        return auditedDeny(ctx, "RemoteControl", `calling.${eventType}.role_denied`, 403, {
          error: "forbidden_actor",
          action: eventType,
          actorRole: session.actorRole,
        });
      }
      const isRemoteControlRequest =
        REMOTE_CONTROL_CALLING_EVENTS.has(eventType) ||
        ((eventType === "placeCall" || eventType === "ringFromPhone") && rawEvent?.wantsScreen === true);
      if (isRemoteControlRequest && !remoteControlEnabled) {
        return auditedDeny(ctx, "RemoteControl", `calling.${eventType}.remote_control_disabled`, 403, {
          error: "remote_control_disabled",
        });
      }
      if (eventType === "syncVideoCallingEnabled") {
        hh.calling.videoCallingEnabled = rawEvent?.on === true;
      } else if (eventType === "syncRemoteControlEnabled") {
        hh.remoteControlEnabled = rawEvent?.on === true && hh.videoCallingEnabled;
        hh.calling.remoteControlEnabled = hh.remoteControlEnabled;
      } else if (eventType === "placeCall" || eventType === "ringFromPhone") {
        if (!hh.videoCallingEnabled) {
          return auditedDeny(ctx, "RemoteControl", `calling.${eventType}.video_calling_disabled`, 403, { error: "calling_rejected" });
        }
        const other = eventType === "placeCall"
          ? (asString(rawEvent?.callee) ?? asString(rawEvent?.who) ?? "susan")
          : (asString(rawEvent?.who) ?? session.memberId);
        hh.calling.callId = (typeof hh.calling.callId === "number" ? hh.calling.callId : 0) + 1;
        hh.calling.phase = "Ringing";
        hh.calling.endReason = "NotEnded";
        hh.calling.caller = eventType === "placeCall" ? "senior" : other;
        hh.calling.seniorAnswered = eventType === "placeCall";
        hh.calling.withWhom = other;
        hh.calling.wantsScreen = rawEvent?.wantsScreen === true;
        hh.calling.people = ["senior", other];
        hh.calling.joined = [];
      } else if (eventType === "answerCall") {
        hh.calling.seniorAnswered = true;
        settleCallingPhase(hh.calling);
      } else if (eventType === "cancelCall" || eventType === "declineCall" || eventType === "leaveCall") {
        endCall(hh.calling, eventType === "declineCall" ? "Declined" : "HungUp");
      } else if (eventType === "startSharing") {
        hh.calling.sharePhase = "Sharing";
      } else if (eventType === "stopSharing" || eventType === "seniorKillSwitch") {
        hh.calling.sharePhase = "NotSharing";
      }
      const livekit = await ensureLiveKitMetadata(hh, session, options, ctx.namespace);
      return replyCallingState(resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "calling.event", livekit);
    }
  }

  return false;
}

export function handleLiveKitWebhook(
  req: ParsedRequest,
  state: GraceEnclaveEmulatorState,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): boolean {
  if (req.method !== "POST" || req.pathname !== "/api/product/enclave/webhooks/livekit") return false;
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : undefined;
  const verified = verifyLiveKitWebhookAuth({
    authorization,
    rawBody: req.rawBytes,
    apiKey: options.livekitApiKey ?? DEFAULT_LIVEKIT_API_KEY,
    apiSecret: options.livekitApiSecret ?? DEFAULT_LIVEKIT_API_SECRET,
  });
  if (!verified) {
    reply(401, { error: "livekit_webhook_unauthorized" });
    return true;
  }
  const body = asRecord(req.body);
  const event = asString(body?.event) ?? "";
  const roomName = asString(asRecord(body?.room)?.name) ?? "";
  const identity = asString(asRecord(body?.participant)?.identity) ?? "";
  const hh = Object.values(state.households).find((h) => liveKitRoomNameForHousehold(h.householdId) === roomName);
  const known = event === "participant_joined" || event === "participant_left" || event === "room_finished";
  if (!known || !hh || (event !== "room_finished" && identity.length === 0)) {
    reply(200, { ok: true, ignored: true });
    return true;
  }
  const calling = hh.calling;
  const phase = asString(calling.phase);
  if (event === "participant_joined") {
    if (phase === "Ringing" || phase === "Live") {
      const joined = callingList(calling, "joined");
      if (!joined.includes(identity)) joined.push(identity);
      calling.joined = joined;
      settleCallingPhase(calling);
    }
  } else if (event === "participant_left") {
    const joined = callingList(calling, "joined").filter((p) => p !== identity);
    calling.joined = joined;
    if (phase === "Live" && joined.length < 2) endCall(calling, "HungUp");
  } else if (phase !== "Ended") {
    endCall(calling, asString(calling.endReason) === "NotEnded" ? "HungUp" : (asString(calling.endReason) ?? "HungUp"));
  }
  appendAudit(hh, "RemoteControl", "AllowAudit", "AuditEnclaveService", `calling.webhook.${event}`);
  reply(200, { ok: true, handled: event });
  return true;
}

export function handleVaultRoutes(ctx: RouteContext): boolean {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/vault/envelopes") {
    if (session.actorRole !== "SeniorOwner" && session.actorRole !== "PrimaryCaregiver") {
      return auditedDeny(ctx, "Vault", `vault.envelope.actor_denied.${session.actorRole}`, 403, {
        error: "vault_actor_denied",
        actorRole: session.actorRole,
      });
    }
    if (req.method === "GET") {
      reply(200, {
        householdId,
        vaultEpoch: hh.vaultEpoch,
        seniorVaultMode: hh.vaultMode,
        ciphertextOnly: true,
        envelopes: Object.values(hh.vaultEnvelopes),
      });
      return true;
    }
    if (req.method === "POST") {
      if (!checkCiphertextPlaintext(ctx, "Vault", "vault.envelope.plaintext_rejected")) return true;
      const body = parseBodyOrReject(ctx, decodeVaultEnvelopeBody, "ciphertext_envelope_required");
      if (!body) return true;
      if (body.kind === "wrappedKek") {
        if (body.envelope.householdId !== householdId || body.envelope.memberId !== body.memberId) {
          return auditedDeny(ctx, "Vault", "vault.kek_envelope.scope_mismatch", 400, {
            stored: false,
            error: "invalid_wrapped_kek",
            reason: "household_or_member_scope_mismatch",
          });
        }
        const recipient = hh.circleMembers[body.memberId];
        if (!recipient || recipient.status !== "ActiveMember" || (recipient.role !== "SeniorOwner" && recipient.role !== "PrimaryCaregiver")) {
          return auditedDeny(ctx, "Vault", "vault.kek_envelope.recipient_denied", 403, {
            stored: false,
            error: "vault_actor_denied",
            reason: "recipient_not_active_vault_member",
          });
        }
        hh.vaultEnvelopes[`kek:${body.memberId}`] = { kind: "wrappedKek", memberId: body.memberId, envelope: body.envelope };
        const { record } = appendAudit(hh, "Vault", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "vault.kek_envelope.granted");
        reply(201, {
          stored: true,
          kind: "wrappedKek",
          householdId,
          memberId: body.memberId,
          epoch: hh.vaultEpoch,
          ciphertextOnly: true,
          auditSeq: record.seq,
        });
        return true;
      }
      if (body.itemId.startsWith("kek:")) {
        return auditedDeny(ctx, "Vault", "vault.envelope.reserved_id_rejected", 400, {
          stored: false,
          error: "reserved_item_id_prefix",
        });
      }
      if (body.epoch !== hh.vaultEpoch) {
        return auditedDeny(ctx, "Vault", "vault.envelope.epoch_mismatch", 409, {
          stored: false,
          error: "vault_epoch_mismatch",
          expectedEpoch: hh.vaultEpoch,
          providedEpoch: body.epoch,
        });
      }
      hh.vaultEnvelopes[body.itemId] = { ...body, kind: "sealedItem" };
      const { record } = appendAudit(hh, "Vault", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "vault.envelope.ciphertext_stored");
      reply(201, {
        stored: true,
        kind: "sealedItem",
        householdId,
        itemId: body.itemId,
        origin: body.origin,
        vaultEpoch: hh.vaultEpoch,
        ciphertextOnly: true,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/vault/recovery") {
    if (session.actorRole === "ConciergeAgent") {
      return auditedDeny(ctx, "Vault", "vault.recovery.actor_denied.ConciergeAgent", 403, { error: "vault_recovery_rejected" });
    }
    if (req.method === "GET") {
      reply(200, {
        householdId,
        escrowed: hh.vaultRecovery.escrowed,
        recoveryPhase: hh.vaultRecovery.recoveryPhase,
        recoveryElapsedHours: hh.vaultRecovery.recoveryElapsedHours,
        recoveryDelayHours: RECOVERY_DELAY_HOURS,
        vetoCount: hh.vaultRecovery.vetoCount,
        enclaveShareCommitmentHex: hh.vaultRecovery.enclaveShareCommitmentHex,
        executorShareCommitmentHex: hh.vaultRecovery.executorShareCommitmentHex,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeVaultRecoveryBody);
      if (!body) return true;
      if (body.action === "escrow") {
        if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Vault", "vault.recovery.escrow_denied", 403, { error: "vault_recovery_rejected", action: "escrow" });
        }
        hh.vaultRecovery.escrowed = true;
        hh.vaultRecovery.recoveryPhase = "RecoveryIdle";
        hh.vaultRecovery.enclaveShareCommitmentHex = body.enclaveShareCommitmentHex;
        const { record } = appendAudit(hh, "Vault", "AllowAudit", "AuditPrimaryCaregiver", "vault.recovery.escrowed");
        reply(201, {
          householdId,
          action: "escrow",
          recoveryPhase: hh.vaultRecovery.recoveryPhase,
          recoveryDelayHours: RECOVERY_DELAY_HOURS,
          enclaveShareCommitmentHex: body.enclaveShareCommitmentHex,
          auditSeq: record.seq,
        });
        return true;
      }
      if (body.action === "initiate") {
        hh.vaultRecovery.recoveryPhase = "RecoveryPending72h";
        hh.vaultRecovery.recoveryElapsedHours = 0;
        hh.vaultRecovery.executorShareCommitmentHex = body.executorShare.commitmentHex;
        const { record } = appendAudit(hh, "Vault", "AllowAudit", "AuditEnclaveService", "vault.recovery.initiated_72h");
        reply(200, {
          householdId,
          action: "initiate",
          recoveryPhase: hh.vaultRecovery.recoveryPhase,
          recoveryElapsedHours: 0,
          recoveryDelayHours: RECOVERY_DELAY_HOURS,
          vetoCount: hh.vaultRecovery.vetoCount,
          auditSeq: record.seq,
        });
        return true;
      }
      if (body.action === "veto") {
        hh.vaultRecovery.recoveryPhase = "RecoveryVetoed";
        hh.vaultRecovery.recoveryElapsedHours = 0;
        hh.vaultRecovery.vetoCount += 1;
        const { record } = appendAudit(hh, "Vault", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "vault.recovery.vetoed");
        reply(200, {
          householdId,
          action: "veto",
          recoveryPhase: hh.vaultRecovery.recoveryPhase,
          recoveryElapsedHours: 0,
          vetoCount: hh.vaultRecovery.vetoCount,
          auditSeq: record.seq,
        });
        return true;
      }
      const isExecutor =
        session.isVaultExecutor ||
        hh.circleMembers[session.memberId]?.isVaultExecutor === true ||
        session.actorRole === "SystemService";
      if (!isExecutor) {
        return auditedDeny(ctx, "Vault", "vault.recovery.complete_not_executor", 403, {
          error: "vault_recovery_rejected",
          action: "complete",
        });
      }
      if (
        !hh.vaultRecovery.escrowed ||
        hh.vaultRecovery.recoveryPhase !== "RecoveryPending72h" ||
        hh.vaultRecovery.recoveryElapsedHours < RECOVERY_DELAY_HOURS
      ) {
        return auditedDeny(ctx, "Vault", "vault.recovery.complete.rejected", 403, {
          error: "vault_recovery_rejected",
          action: "complete",
          recoveryDelayHours: RECOVERY_DELAY_HOURS,
          elapsedHours: hh.vaultRecovery.recoveryElapsedHours,
        });
      }
      if (
        body.executorShare.commitmentHex !== hh.vaultRecovery.executorShareCommitmentHex ||
        body.enclaveShare.commitmentHex !== hh.vaultRecovery.enclaveShareCommitmentHex
      ) {
        return auditedDeny(ctx, "Vault", "vault.recovery.commitment_mismatch", 403, {
          error: "vault_recovery_commitment_mismatch",
        });
      }
      hh.vaultRecovery.recoveryPhase = "RecoveryCompleted";
      const { record } = appendAudit(hh, "Vault", "AllowAudit", "AuditEnclaveService", "vault.recovery.completed_2of2");
      reply(200, {
        householdId,
        action: "complete",
        recoveryPhase: hh.vaultRecovery.recoveryPhase,
        recoveryElapsedHours: hh.vaultRecovery.recoveryElapsedHours,
        recoveryDelayHours: RECOVERY_DELAY_HOURS,
        recoveredKekFingerprintHex: sha256Hex(`${body.executorShare.bytesHex}:${body.enclaveShare.bytesHex}`),
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}

export function handleDocumentsRoutes(ctx: RouteContext): boolean {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/documents") {
    if (req.method === "GET") {
      reply(200, {
        householdId,
        actorRole: session.actorRole,
        ciphertextOnly: true,
        documents: Object.values(hh.documents).map((doc) => ({
          documentId: doc.documentId,
          docCategory: doc.docCategory,
          versionNumber: doc.versionNumber,
          visibilityScope: doc.visibilityScope,
          agentContextAllowed: doc.agentContextAllowed,
          externalCallShareable: doc.externalCallShareable,
          highSensitivity: doc.highSensitivity,
          indexedForRag: doc.indexedForRag,
          quarantineStatus: doc.quarantineStatus,
          quarantineCount: doc.quarantineCount,
          stepUpLeaseUntil: doc.stepUpLeaseUntil,
          stepUpLeaseRemainingMin: doc.stepUpLeaseRemainingMin,
          ciphertextHex: doc.ciphertextHex,
        })),
      });
      return true;
    }
    if (req.method === "POST") {
      if (!checkCiphertextPlaintext(ctx, "Phi", "documents.plaintext_rejected")) return true;
      const body = parseBodyOrReject(ctx, decodeDocumentActionBody);
      if (!body) return true;
      if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
        return auditedDeny(ctx, "Phi", `documents.actor_denied.${session.actorRole}`, 403, {
          stored: false,
          error: "document_actor_denied",
          actorRole: session.actorRole,
        });
      }
      if (body.action === undefined || body.action === "ingest") {
        const existing = hh.documents[body.documentId];
        if (existing?.quarantineStatus === "QuarantinedSecret") {
          return auditedDeny(ctx, "Phi", "documents.ingest.quarantined_immutable", 403, {
            stored: false,
            error: "document_quarantined_immutable",
            documentId: body.documentId,
          });
        }
        const quarantined = body.scanText !== undefined && detectDocumentSecret(body.scanText);
        const doc: EnclaveDocumentRecord = {
          documentId: body.documentId,
          docCategory: body.docCategory,
          versionNumber: (existing?.versionNumber ?? 0) + 1,
          visibilityScope: body.visibilityScope,
          agentContextAllowed: false,
          externalCallShareable: false,
          highSensitivity: body.highSensitivity === true,
          indexedForRag: false,
          quarantineStatus: quarantined ? "QuarantinedSecret" : "ExtractedUnverified",
          quarantineCount: (existing?.quarantineCount ?? 0) + (quarantined ? 1 : 0),
          stepUpLeaseUntil: null,
          stepUpLeaseRemainingMin: 0,
          ciphertextHex: body.ciphertextHex,
        };
        hh.documents[body.documentId] = doc;
        const { record } = appendAudit(
          hh,
          "Phi",
          "AllowAudit",
          resolveAuditActor(session.actorRole) ?? "AuditEnclaveService",
          quarantined ? "documents.quarantined_secret" : "documents.ingested",
        );
        reply(201, documentPayload(hh, doc, "ingest", record.seq, true));
        return true;
      }
      const existing = hh.documents[body.documentId];
      if (!existing) {
        reply(404, { error: "document_not_found", documentId: body.documentId });
        return true;
      }
      // spec/shared/documentVault.md, "Quarantined secret documents are never indexed and only verified documents enter agent retrieval"
      const refused = () =>
        auditedDeny(ctx, "Phi", `documents.${body.action}.rejected`, 403, {
          error: "document_transition_denied",
          action: body.action,
          documentId: body.documentId,
        });
      if (body.action === "verify") {
        if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "CaregiverEditor" && session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Phi", `documents.verify.role_denied.${session.actorRole}`, 403, {
            error: "document_transition_denied",
            action: "verify",
            actorRole: session.actorRole,
          });
        }
        if (existing.quarantineStatus !== "ExtractedUnverified" || (body.allowExternalCall && !body.allowAgentContext)) return refused();
        existing.quarantineStatus = "VerifiedDoc";
        existing.agentContextAllowed = body.allowAgentContext;
        existing.externalCallShareable = body.allowExternalCall;
        existing.indexedForRag = body.allowAgentContext;
      } else if (body.action === "updateScopes") {
        if (!isHouseholdAdmin(session.actorRole)) {
          return auditedDeny(ctx, "Phi", `documents.updateScopes.role_denied.${session.actorRole}`, 403, {
            error: "document_transition_denied",
            action: "updateScopes",
          });
        }
        const allowExternalCall = body.allowExternalCall ?? existing.externalCallShareable;
        if (existing.quarantineStatus !== "VerifiedDoc" || (allowExternalCall && !body.allowAgentContext)) return refused();
        existing.visibilityScope = body.visibilityScope;
        existing.agentContextAllowed = body.allowAgentContext;
        existing.externalCallShareable = allowExternalCall;
        existing.indexedForRag = body.allowAgentContext;
        existing.highSensitivity = body.highSensitivity ?? existing.highSensitivity;
        if (!existing.highSensitivity) {
          existing.stepUpLeaseRemainingMin = 0;
          existing.stepUpLeaseUntil = null;
        }
      } else if (body.action === "grantStepUpLease") {
        if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Phi", `documents.grantStepUpLease.role_denied.${session.actorRole}`, 403, {
            error: "document_transition_denied",
            action: "grantStepUpLease",
          });
        }
        if (existing.quarantineStatus !== "VerifiedDoc" || !existing.highSensitivity) return refused();
        existing.stepUpLeaseRemainingMin = Math.min(15, body.durationMin);
        existing.stepUpLeaseUntil = new Date(1764000000000 + existing.stepUpLeaseRemainingMin * 60_000).toISOString();
      } else {
        if (existing.quarantineStatus === "ArchivedDoc") return refused();
        existing.quarantineStatus = "ArchivedDoc";
        existing.indexedForRag = false;
        existing.agentContextAllowed = false;
        existing.externalCallShareable = false;
        existing.stepUpLeaseRemainingMin = 0;
        existing.stepUpLeaseUntil = null;
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `documents.${body.action}`);
      reply(200, documentPayload(hh, existing, body.action, record.seq));
      return true;
    }
    if (req.method === "DELETE") {
      const documentId = (req.query.documentId ?? "").trim();
      if (!documentId) {
        reply(400, { error: "invalid_request", detail: "missing_document_id" });
        return true;
      }
      if (!isHouseholdAdmin(session.actorRole)) {
        return auditedDeny(ctx, "Phi", `documents.delete.role_denied.${session.actorRole}`, 403, {
          deleted: false,
          error: "document_actor_denied",
        });
      }
      if (!hh.documents[documentId]) {
        reply(404, { deleted: false, error: "document_not_found", documentId });
        return true;
      }
      delete hh.documents[documentId];
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "documents.deleted");
      reply(200, { deleted: true, householdId, documentId, auditSeq: record.seq });
      return true;
    }
  }

  return handleMediaRoutes(ctx);
}

const SYSTEM_ONLY_VERTICAL_ACTIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  rides: new Set(["assignDriver", "reportRideEvent", "riderSaidReady"]),
  grocery: new Set(["confirmGroceryOrder", "observeOnTheWay", "observeDelivered", "markUnobserved", "observeOrderCancelled"]),
  medications: new Set(["reportPharmacyResponse"]),
  "bill-pay": new Set(["confirmBillPayment"]),
  "home-services": new Set(["recordBookingResult", "recordCancelResult", "observeHomeProblem"]),
  "human-desk": new Set(["verifyAgentPosture", "grantJitTaskContext", "reassignTicket", "revokePosture"]),
};

const CONCIERGE_ONLY_VERTICAL_ACTIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  rides: new Set(["requoteRide", "markNoLongerFits", "advanceRideClock"]),
  "home-services": new Set(["checkTrustedPros", "searchGooglePlaces", "placeVendorQuoteCall", "recordVendorQuote", "markNoneFound"]),
};

type HomeServicesRequest = typeof ConciergeHomeServicesBodySchema.Type;
type HomeServicesState = {
  jobs: ReturnType<typeof askedHomeJob>[];
  asks: unknown[];
  setUp: boolean;
  serviceCapCents: number;
  askEveryTime: boolean;
  trustedPros: string[];
  proPhones: { proId: string; phone: string }[];
  openProblems: string[];
  homeAddress: string;
};

export function askedHomeJob(id: string, category: string, summary: string) {
  return {
    id, category, summary, phase: "Asking", legwork: "GraceCalls", urgent: false, trustedChecked: true, searchedPlaces: false,
    pickedPro: "", pickedSlot: 0, pickedRevision: 0, pickedPriceCents: 0, coSignNeeded: false, coSignedBy: "NoTap", coSignedPro: "",
    coSignedRevision: 0, caregiverDeclined: false, tappedBy: "NoTap", hireTaps: 0, addressReleased: false, bookedEvidence: "",
    completedBy: "NoTap", invoiceRef: "", cancelling: false,
  };
}

export function initialHomeServices(): HomeServicesState {
  return {
    jobs: [], asks: [], setUp: false, serviceCapCents: 15000, askEveryTime: false, trustedPros: [], proPhones: [], openProblems: [], homeAddress: "",
  };
}

// spec/concierge/homeServices.md, "Story: Margaret sets up Services"; spec/concierge/homeServices.md, "Story: Find and hire help"
function projectHomeServices(state: HomeServicesState, req: HomeServicesRequest): boolean {
  if (req.action === "setUpServices") {
    if (state.setUp) return false;
    Object.assign(state, { setUp: true, homeAddress: req.homeAddress });
  } else if (req.action === "setServiceCap") {
    if (req.serviceCapCents <= 0) return false;
    Object.assign(state, { serviceCapCents: req.serviceCapCents, askEveryTime: req.askEveryTime });
  } else if (req.action === "addTrustedPro") {
    if (state.proPhones.some((pro) => pro.proId === req.proId)) return false;
    if (!state.trustedPros.includes(req.proId)) state.trustedPros.push(req.proId);
    state.proPhones.push({ proId: req.proId, phone: req.phone });
  } else if (req.action === "requestQuotes" || req.action === "askForHelp") {
    if (state.jobs.some((job) => job.id === req.jobId || (job.category === req.category && job.phase === "Asking"))) return false;
    state.jobs.push({ ...askedHomeJob(req.jobId, req.category, req.summary), trustedChecked: req.action === "requestQuotes" });
  } else if (req.action === "cancelService") {
    const job = state.jobs.find((item) => item.id === req.jobId && item.phase === "Asking");
    if (!job) return false;
    job.phase = "Cancelled";
  }
  return true;
}

type VerticalBody = {
  readonly action: string;
  readonly raw: Record<string, unknown>;
  readonly ride?: RideRequest;
  readonly home?: HomeServicesRequest;
};

function decodeVerticalBody(vertical: string, ctx: RouteContext): VerticalBody | undefined {
  switch (vertical) {
    case "rides": {
      const v = parseBodyOrReject(ctx, decodeConciergeRidesBody);
      return v ? { action: v.action, raw: v, ride: v } : undefined;
    }
    case "grocery": {
      const v = parseBodyOrReject(ctx, decodeConciergeGroceryBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    case "medications": {
      const v = parseBodyOrReject(ctx, decodeConciergeMedicationsBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    case "bill-pay": {
      const v = parseBodyOrReject(ctx, decodeConciergeBillPayBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    case "home-services": {
      const v = parseBodyOrReject(ctx, decodeConciergeHomeServicesBody);
      return v ? { action: v.action, raw: v, home: v } : undefined;
    }
    case "human-desk": {
      const v = parseBodyOrReject(ctx, decodeConciergeHumanDeskBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    default:
      return undefined;
  }
}

// spec/cloud/enclave.md, "Provider adapter events require the signed provider adapter sender"
function rideOperation(ride: EnclaveRide, key: string, provider: string, action: string) {
  return {
    operationId: key, idempotencyKey: key, correlationId: key, vertical: "rides", subjectId: ride.id,
    action, provider, approvalRevision: 1, amountCents: action === "bookRide" ? ride.amountCents ?? 0 : 0,
    quoteRef: action === "bookRide" ? ride.quoteRef : ride.receipt?.tripRef, phase: "OpDispatching", providerRef: "", attempts: 1, evidenceRef: "",
    statusRank: 0, appliedEvents: 0, ignoredEvents: 0, manuallyResolved: false, evidence: {},
  };
}

type RideOperation = ReturnType<typeof rideOperation> & { lastError?: string };

const providerTypes = {
  Checkbook: /^(check|payment)\./,
  UberHealth: /^(ride|trip|driver|guests\.trips)\./,
  LyftConcierge: /^(ride|trip|driver)\./,
  Instacart: /^(grocery|order|list)\./,
  GroceryMerchant: /^(grocery|order|list)\./,
};

function providerStatus(status: string) {
  const raw = status.trim().toLowerCase();
  if (["accepted", "processing", "dispatched", "in_process"].includes(raw)) return { phase: "OpAccepted", statusRank: 1 };
  if (["arriving", "in_progress", "mailed", "confirmed"].includes(raw)) return { phase: "OpConfirmed", statusRank: 2 };
  if (["paid", "completed", "delivered"].includes(raw)) return { phase: "OpCompleted", statusRank: 3 };
  if (["failed", "returned", "no_drivers_available"].includes(raw)) return { phase: "OpFailed", statusRank: 3 };
  if (["voided", "cancelled", "canceled"].includes(raw)) return { phase: "OpCancelled", statusRank: 3 };
  return undefined;
}

export function handleProviderEvent(req: ParsedRequest, state: GraceEnclaveEmulatorState, secret: string, reply: ReplyFn): void {
  if (!verifyProviderEvent(req.headers, req.pathname, req.rawBytes, secret)) return reply(403, { error: "invalid_provider_event_signature" });
  const decoded = decodeProviderEventBody(req.body);
  if (Option.isNone(decoded)) return reply(400, { error: "invalid_request_body", detail: "schema_validation_failed" });
  const { provider, providerRef, eventId, eventType, operationKey, status } = decoded.value;
  if (!providerTypes[provider].test(eventType.trim().toLowerCase())) return reply(422, { error: "provider_event_type_mismatch", provider, eventType });
  const outcome = providerStatus(status);
  if (!outcome) return reply(422, { error: "unsupported_provider_status", status });
  const matches = Object.values(state.households).flatMap((hh) =>
    hh.providerOperations.filter((op) => op.provider === provider &&
      (operationKey ? op.idempotencyKey === operationKey : op.providerRef === providerRef)).map((operation) => ({ hh, operation })));
  const match = matches.length === 1 ? matches[0] :
    matches.length === 2 && matches[0]?.hh === matches[1]?.hh ? matches.find((row) => row.operation.action === "bookRide") : undefined;
  if (!match) return reply(404, { error: "provider_operation_not_found", provider, providerRef });
  const { hh, operation } = match;
  if (hh.hdekStatus !== "HdekActive") return reply(403, { error: "household_shredded" });
  if (operation.phase === "OpAdmitted" || (operation.providerRef && operation.providerRef !== providerRef)) return reply(409, { error: "provider_operation_transition_rejected", operation });
  const key = JSON.stringify([provider, eventId]);
  const correlationId = operation.correlationId;
  if (hh.providerEventInbox.includes(key)) return reply(200, { ok: true, duplicate: true, applied: false, operation, correlationId });
  hh.providerEventInbox.push(key);
  const applied = observeRide(hh, operation, providerRef, status, outcome, eventId, decoded.value.evidence);
  const { record } = appendAudit(hh, "Phi", "AllowAudit", "AuditEnclaveService", `concierge.provider_event.${applied ? "applied" : "ignored"}`);
  reply(200, { ok: true, duplicate: false, applied, operation, correlationId, auditSeq: record.seq });
}

// spec/concierge/fulfillment.md, "Callbacks and polling apply the same status transitions, ignore duplicates and never regress"
function observeRide(
  hh: EnclaveHouseholdState, operation: RideOperation, providerRef: string, status: string,
  outcome: NonNullable<ReturnType<typeof providerStatus>>, evidenceRef: string, evidence?: Readonly<Record<string, unknown>>,
) {
  const applied = outcome.statusRank > operation.statusRank;
  if (applied) {
    Object.assign(operation, outcome, { evidenceRef, providerRef });
    delete operation.lastError;
    operation.appliedEvents += 1;
  } else {
    operation.ignoredEvents += 1;
  }
  const observed = status.trim().toLowerCase();
  if (applied || (operation.phase === "OpConfirmed" && observed === "in_progress")) {
    projectObservedRide(hh, operation, observed, evidence);
  }
  return applied;
}

// spec/concierge/ridePlanning.md, "Story: Ride day"
function projectObservedRide(hh: EnclaveHouseholdState, operation: RideOperation, observed: string, evidence?: Readonly<Record<string, unknown>>) {
  const { provider, providerRef } = operation;
  if (operation.action === "cancelRide") {
    const ride = hh.rideDispatch.find((item) => item.id === operation.subjectId && item.provider === provider && item.receipt?.tripRef === operation.quoteRef);
    if (ride && ["OpCancelled", "OpConfirmed", "OpFailed"].includes(operation.phase)) {
      ride.pending = false;
      if (operation.phase !== "OpFailed") {
        ride.cancelled = true;
        if (hh.conciergeVerticals.rides) hh.conciergeVerticals.rides.trips = activeTrips(hh);
        for (const row of hh.rideState?.rides ?? []) {
          if ((row.id === ride.id || row.returnOf === ride.id) && ["Requested", "DriverAssigned", "CarHere"].includes(row.phase)) {
            row.phase = "Cancelled";
            row.liveEtaMin = 0;
            row.cancelledBy = ride.cancelBy ?? row.cancelledBy;
          }
        }
      }
    }
    return;
  }
  const ride = hh.rideDispatch.find((item) => item.id === operation.subjectId && item.provider === provider && item.quoteRef === operation.quoteRef);
  if (ride && ride.returnAtMin === undefined) {
    if (ride.pending && !ride.receipt && operation.phase !== "OpFailed" && operation.phase !== "OpCancelled") {
      ride.receipt = { tripRef: providerRef, provider, pickupTimeMin: ride.pickupTimeMin, mobilityClass: "Standard" };
      ride.pending = false;
    }
    if (operation.statusRank === 3) {
      ride.cancelled = true;
      ride.pending = false;
    }
    const target = hh.rideState?.rides.find((row) => row.id === ride.id);
    if (hh.rideState && target && target.quote.provider === provider && target.quote.quoteRef === operation.quoteRef &&
        (target.vendorRef === providerRef || (target.vendorRef === "" && ride.receipt?.tripRef === providerRef))) {
      if ((operation.phase === "OpFailed" || operation.phase === "OpCancelled") && ["Requested", "DriverAssigned", "CarHere"].includes(target.phase)) {
        target.phase = "NoCarCame";
        target.noCarCause = observed === "no_drivers_available" ? "NoDriverAvailable" : ride.receipt ? "DriverWithdrew" : "ServiceRefused";
        target.liveEtaMin = 0;
        target.endedAt = hh.rideState.clock;
      } else {
        target.vendorRef = providerRef;
        if (target.phase === "Requested") {
          const driver = asRecord(evidence?.driver);
          const etaMin = evidence?.etaMin ?? driver?.etaMin ?? 5;
          const firstName = asString(driver?.firstName)?.trim();
          const plate = asString(driver?.plate)?.trim();
          const carModel = asString(driver?.carModel)?.trim();
          if (firstName && plate && carModel && typeof etaMin === "number" && Number.isSafeInteger(etaMin) && etaMin >= 0) {
            target.driver = { firstName, carModel, plate };
            target.liveEtaMin = etaMin;
            target.phase = "DriverAssigned";
          }
        }
        if (observed === "arriving" && target.phase === "DriverAssigned") target.phase = "CarHere";
        if (observed === "in_progress" && (target.phase === "CarHere" || target.phase === "DriverAssigned")) target.phase = "OnTrip";
        if (observed === "completed" && target.phase === "OnTrip") {
          target.phase = "Arrived";
          target.endedAt = hh.rideState.clock;
          target.liveEtaMin = 0;
        }
      }
    }
    const rides = hh.conciergeVerticals.rides;
    if (rides) rides.trips = activeTrips(hh);
  }
}

// spec/concierge/fulfillment.md, "Dispatch sends the stable key once per attempt, and an uncertain attempt is never resent blind"
async function lookupRide(ctx: RouteContext, op: RideOperation, ref: string, key: string) {
  const origin = op.provider === "LyftConcierge" ? ctx.options.lyftHealthcareOrigin : ctx.options.uberHealthOrigin;
  if (!origin) return;
  const suffix = ref ? `/${encodeURIComponent(ref)}` : `?idempotencyKey=${encodeURIComponent(key)}`;
  const headers: Record<string, string> = { authorization: "Bearer emu-ride-key", "x-correlation-id": op.correlationId };
  if (ctx.req.explicitNamespace) headers[NAMESPACE_HEADER] = ctx.req.explicitNamespace;
  try {
    const response = await fetch(`${origin}/v1/trips${suffix}`, { headers, signal: AbortSignal.timeout(5_000) });
    if (ref && response.status === 404) return null;
    if (response.status !== 200) return;
    const payload = asRecord(await response.json() as unknown);
    const matches = ref ? [payload] : payload?.trips;
    if (!Array.isArray(matches)) return;
    if (matches.length === 0) return null;
    if (matches.length !== 1) return;
    const trip = asRecord(matches[0]);
    const tripRef = asString(trip?.tripRef)?.trim();
    const status = asString(trip?.status)?.trim();
    if (!tripRef || !status || trip?.provider !== op.provider || (ref ? tripRef !== ref : trip.idempotencyKey !== key) ||
        (op.action === "bookRide" && trip.quoteRef !== op.quoteRef)) return;
    return { tripRef, status, driver: trip.driver, etaMin: trip.etaMin };
  } catch {
    return;
  }
}

// spec/concierge/ridePlanning.md, "Only the person's own tap, or a caregiver's in the Companion, books a ride, and the ride home with it"
function ridesNotReceived(hh: EnclaveHouseholdState): string[] {
  const readmitted = new Set(hh.providerOperations.filter((op) => op.action === "bookRide" && op.phase === "OpAdmitted").map((op) => op.subjectId));
  return (hh.rideState?.rides ?? [])
    .filter((row) => row.phase === "Requested" && !row.vendorRef && readmitted.has(row.returnOf || row.id))
    .map((row) => row.id);
}

// spec/concierge/fulfillment.md, "Story: Settle uncertain and confirmed outcomes only from observed provider evidence"
// spec/concierge/fulfillment.md, "An operations specialist resolves a stuck operation only with recorded evidence"
async function handleRideOperation(ctx: RouteContext, body: typeof ConciergeOperationsBodySchema.Type): Promise<true> {
  const { hh, reply, session } = ctx;
  const { householdId } = hh;
  const operation = hh.providerOperations.find((item) => item.operationId === body.operationId);
  const respond = (status: number, value: Record<string, unknown>) => {
    reply(status, value);
    return true as const;
  };
  const missing = () => respond(404, { error: "provider_operation_not_found", operationId: body.operationId });
  if (!operation) return missing();
  const reject = () => respond(409, { error: "provider_operation_transition_rejected", operation });
  const actor = resolveAuditActor(session.actorRole) ?? "AuditEnclaveService";
  const success = (action: string, extra: Record<string, unknown> = {}) => {
    const { record } = appendAudit(hh, "Phi", action === "marked_uncertain" ? "ErrorAudit" : "AllowAudit", actor, `concierge.operations.${action}`);
    return respond(200, { householdId, operation, ...extra, auditSeq: record.seq });
  };
  if (body.action === "markStaleUncertain") {
    if (operation.phase !== "OpDispatching") return reject();
    operation.phase = "OpUncertain";
    operation.lastError = "dispatch_stale_after_restart";
    return success("marked_uncertain");
  }
  if (body.action === "resolveManual") {
    const ref = body.providerRef?.trim() || operation.providerRef;
    if (!["OpDispatching", "OpUncertain", "OpAccepted"].includes(operation.phase) ||
        (body.confirmed && (!ref || (operation.providerRef && operation.providerRef !== ref)))) return reject();
    if (body.confirmed) {
      operation.providerRef = ref;
      delete operation.lastError;
    } else {
      operation.lastError = `manual_failed:${body.evidenceRef}`;
    }
    operation.phase = body.confirmed ? "OpConfirmed" : "OpFailed";
    operation.statusRank = body.confirmed ? 2 : 3;
    operation.manuallyResolved = true;
    operation.evidenceRef = body.evidenceRef.trim();
    operation.evidence = { manualResolution: body.confirmed ? "confirmed" : "failed", manualEvidenceRef: operation.evidenceRef };
    projectObservedRide(hh, operation, body.confirmed ? "confirmed" : "failed");
    return success("resolve_manual");
  }
  const terminal = () => respond(200, { householdId, reconciled: false, reason: "already_terminal", operation });
  if (operation.statusRank === 3) return terminal();
  const ride = hh.rideDispatch.find((item) => item.id === operation.subjectId && item.provider === operation.provider);
  if (!ride) return missing();
  const cancel = operation.action === "cancelRide";
  const ref = operation.providerRef || (cancel ? ride.receipt?.tripRef : "") || "";
  const key = operation.idempotencyKey;
  const attempt = operation.attempts;
  const trip = await lookupRide(ctx, operation, ref, key);
  const paired = ride.returnAtMin !== undefined;
  const home = paired ? await lookupRide(ctx, operation, ride.homeReceipt?.tripRef ?? "", key + "-home") : null;
  if (hh.hdekStatus !== "HdekActive" || !hh.providerOperations.includes(operation)) return missing();
  if (operation.statusRank === 3) return terminal();
  if (operation.attempts !== attempt) return reject();
  if (trip === undefined || home === undefined) {
    return auditedDeny(ctx, "Phi", "concierge.operations.reconcile.provider_error", 502, {
      error: "provider_boundary_error", provider: operation.provider, operation: "lookupTrip", detail: "Ride lookup failed",
    });
  }
  if (operation.phase === "OpDispatching") {
    operation.phase = "OpUncertain";
    operation.lastError = "reconciled_from_dispatching";
  }
  if (!trip && !home && !cancel && operation.phase === "OpUncertain" && !operation.providerRef) {
    operation.phase = "OpAdmitted";
    delete operation.lastError;
    ride.pending = false;
    return success("reconcile.not_found_readmitted", { reconciled: true, found: false, readmitted: true });
  }
  if (!trip || (paired && (!home || home.status !== trip.status || home.tripRef === trip.tripRef)) ||
      (cancel && trip.status !== "cancelled")) {
    return respond(200, { householdId, reconciled: false, found: false, operation });
  }
  if (operation.phase === "OpAdmitted" || (operation.providerRef && operation.providerRef !== trip.tripRef)) return reject();
  const outcome = providerStatus(trip.status);
  if (!outcome) return respond(422, { error: "unsupported_provider_status", status: trip.status, operation });
  if (home && !cancel && ride.pending && ride.returnAtMin !== undefined) {
    ride.pending = false;
    ride.cancelled = outcome.statusRank === 3;
    if (!ride.cancelled) {
      const common = { provider: operation.provider, mobilityClass: "Standard" };
      ride.receipt = { ...common, tripRef: trip.tripRef, pickupTimeMin: ride.pickupTimeMin };
      ride.homeReceipt = { ...common, tripRef: home.tripRef, pickupTimeMin: ride.returnAtMin };
      for (const row of hh.rideState?.rides ?? []) {
        if (row.id === ride.id) row.vendorRef = trip.tripRef;
        if (row.returnOf === ride.id) row.vendorRef = home.tripRef;
      }
    }
    if (hh.conciergeVerticals.rides) hh.conciergeVerticals.rides.trips = activeTrips(hh);
  }
  const evidenceRef = `poll:${operation.provider}:${trip.tripRef}:${trip.status}`;
  const applied = observeRide(hh, operation, trip.tripRef, trip.status, outcome, evidenceRef, trip);
  return success("reconcile.observed", { reconciled: true, found: true, applied });
}

function activeTrips(hh: EnclaveHouseholdState) {
  return hh.rideDispatch.flatMap((item) => !item.cancelled && item.receipt ? [
    { id: item.id, ...item.receipt }, ...(item.homeReceipt ? [{ id: `${item.id}-home`, ...item.homeReceipt }] : []),
  ] : []);
}

// spec/concierge/ridePlanning.md, "Story: Susan sets up rides"; spec/concierge/ridePlanning.md, "Story: Book a ride"
type RideRequest = typeof ConciergeRidesBodySchema.Type;
type RideState = {
  vendors: string[];
  riderPhone: string;
  mobility: string;
  fareCapCents: number;
  askEveryTime: boolean;
  clock: number;
  rides: ReturnType<typeof preparedRide>[];
};

function initialRides(): RideState {
  return { vendors: [], riderPhone: "NoRiderPhone", mobility: "Standard", fareCapCents: 5000, askEveryTime: false, clock: 0, rides: [] };
}

function preparedRide(state: RideState, req: Extract<RideRequest, { action: "prepareRide" }>) {
  const { id, purpose, calendarRef, destination, whenMode, whenMin, travelMin, returnMode, driverNote } = req;
  const checkInLeadMin = purpose === "MedicalAppointment" ? 15 : 0;
  const boardingBufferMin = state.mobility === "Standard" ? 5 : 15;
  const pickupMin = whenMode === "Now" ? state.clock : whenMode === "PickupAt" ? whenMin : whenMin - travelMin - checkInLeadMin - boardingBufferMin;
  return {
    id, purpose, calendarRef, destination, whenMode, whenMin, travelMin, returnMode, driverNote,
    pickup: "Home", leg: "Outbound", returnOf: "", mobility: state.mobility, checkInLeadMin, boardingBufferMin, pickupMin,
    returnAtMin: returnMode === "ReturnAt" ? req.returnAtMin : 0, phase: "Quoting",
    quote: { provider: "UberHealth", fareCents: 0, fareMaxCents: 0, returnFareCents: 0, pickupEtaMin: 0, quoteRef: "", expiresAt: 0 },
    driver: { firstName: "", carModel: "", plate: "" }, liveEtaMin: 0, preparedByGrace: false,
    coSignNeeded: false, caregiverDeclined: false, requestedBy: "NoTap", returnAuthorizedBy: "NoTap", cancelledBy: "NoTap",
    vendorRef: "", noCarCause: "NotMissed", noLongerFits: false, rideHomeId: "", attempts: 0, endedAt: 0, cancelFeeCents: 0,
    privateMedicalNote: "",
  };
}

function projectRide(state: RideState, req: RideRequest, caregiver: boolean): boolean {
  if (req.action === "setUpRideVendor") {
    if (!caregiver || state.vendors.includes(req.provider)) return false;
    state.vendors.push(req.provider);
    return true;
  }
  if (req.action === "configureRides") {
    if (!caregiver || req.riderPhone === "NoRiderPhone") return false;
    const { riderPhone, mobility, askEveryTime, fareCapCents } = req;
    Object.assign(state, { riderPhone, mobility, askEveryTime, fareCapCents });
    return true;
  }
  if (!("id" in req) || !state.vendors.length || state.riderPhone === "NoRiderPhone") return false;
  const row = state.rides.find((item) => item.id === req.id);
  if (req.action === "prepareRide") {
    const ready = preparedRide(state, req);
    if (row || ready.pickupMin < state.clock || ready.travelMin <= 0 ||
        (ready.purpose === "MedicalAppointment" && ready.returnMode === "NoReturn") ||
        (ready.returnMode === "ReturnAt" && ready.returnAtMin <= ready.pickupMin + ready.travelMin) ||
        (ready.returnMode === "ReturnWhenReady" && state.riderPhone !== "MobilePhone")) return false;
    state.rides.push(ready);
    return true;
  }
  if (!row) return false;
  // spec/concierge/ridePlanning.md, "Story: The ride home"
  if (req.action === "triggerReadyToGoHome") {
    if (row.leg !== "Outbound" || row.phase !== "Arrived" || row.returnMode !== "ReturnWhenReady" ||
        row.rideHomeId || state.rides.some((item) => item.id === req.homeId)) return false;
    row.rideHomeId = req.homeId;
    const home = preparedRide(state, {
      action: "prepareRide", id: req.homeId, destination: row.pickup, calendarRef: row.calendarRef, purpose: row.purpose,
      whenMode: "Now", whenMin: state.clock, travelMin: row.travelMin, returnMode: "NoReturn", returnAtMin: 0, driverNote: row.driverNote,
    });
    state.rides.push({
      ...home, leg: "RideHome", returnOf: row.id, pickup: row.destination, mobility: row.mobility, boardingBufferMin: row.boardingBufferMin,
    });
    return true;
  }
  if (req.action === "quoteRide") {
    const { provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt } = req;
    if (row.phase !== "Quoting" || !state.vendors.includes(provider) || fareCents <= 0 || fareMaxCents < fareCents ||
        expiresAt <= state.clock || (row.returnMode === "NoReturn") !== (returnFareCents === 0)) return false;
    row.quote = { provider, fareCents, fareMaxCents, returnFareCents, pickupEtaMin, quoteRef, expiresAt };
    row.coSignNeeded = state.askEveryTime || fareMaxCents + returnFareCents > state.fareCapCents;
    row.phase = "Quoted";
    return true;
  }
  const tap = caregiver ? "CaregiverInCompanion" : "PersonOnTablet";
  if (req.action === "cancelRide") {
    if (!["Requested", "DriverAssigned", "CarHere"].includes(row.phase)) return false;
    for (const leg of state.rides) {
      if (leg.id === req.id || leg.returnOf === req.id) Object.assign(leg, { phase: "Cancelled", cancelledBy: tap, liveEtaMin: 0 });
    }
    return true;
  }
  if (req.action !== "bookRide" || row.phase !== "Quoted" || row.quote.expiresAt <= state.clock ||
      row.noLongerFits || (row.coSignNeeded && !caregiver)) return false;
  row.phase = "Requested";
  row.requestedBy = tap;
  row.attempts += 1;
  if (row.returnMode !== "NoReturn") row.returnAuthorizedBy = tap;
  if (row.returnMode === "ReturnAt") {
    row.rideHomeId = `${row.id}-home`;
    if (state.rides.some((leg) => leg.id === row.rideHomeId)) return false;
    const fare = row.quote.returnFareCents;
    state.rides.push({
      ...row, id: row.rideHomeId, leg: "RideHome", returnOf: row.id, rideHomeId: "", pickup: row.destination, destination: row.pickup,
      whenMode: "PickupAt", whenMin: row.returnAtMin, pickupMin: row.returnAtMin, returnMode: "NoReturn", returnAtMin: 0,
      returnAuthorizedBy: "NoTap", quote: { ...row.quote, fareCents: fare, fareMaxCents: fare, returnFareCents: 0 },
    });
  }
  return true;
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
async function dispatchRide(ctx: RouteContext, data: RideRequest, state: Record<string, unknown>): Promise<boolean> {
  const { req, hh, reply, options, session } = ctx;
  const { householdId } = hh;
  const { action } = data;
  const id = "id" in data ? data.id : undefined;
  let ride = hh.rideDispatch.find((item) => item.id === id);
  const denied = () => auditedDeny(ctx, "Phi", `concierge.rides.${action}.rejected`, 409, {
    error: "concierge_vertical_rejected", vertical: "rides", action,
  });
  // spec/concierge/ridePlanning.md, "Story: Susan sets up rides"; spec/concierge/ridePlanning.md, "Story: Ride day"
  const setup = action === "setUpRideVendor" || action === "configureRides";
  const current = hh.rideState ?? initialRides();
  const booking = action === "bookRide" || action === "cancelRide";
  const replay = ride?.pending || (action === "bookRide" ? ride?.receipt !== undefined : ride?.cancelled);
  const notReceived = id !== undefined && ridesNotReceived(hh).includes(id);
  let next = hh.rideState;
  const readyHome = action === "triggerReadyToGoHome";
  if (setup || readyHome || hh.rideState || (action === "prepareRide" && !hh.rideDispatch.length)) {
    const caregiver = session.actorRole === "PrimaryCaregiver" || session.actorRole === "CaregiverEditor";
    if (!caregiver && (setup || session.actorRole !== "SeniorOwner")) {
      return auditedDeny(ctx, "Phi", `concierge.rides.${action}.role_denied`, 403, { error: "concierge_rides_denied", action });
    }
    if (setup || readyHome || action === "prepareRide" || action === "quoteRide" || (booking && !replay)) {
      next = structuredClone(current);
      if (!(notReceived && action === "bookRide") && !projectRide(next, data, caregiver)) return denied();
      if (setup || readyHome) {
        hh.rideState = next;
        const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.rides.${action}`);
        reply(200, { householdId, vertical: "rides", action, state: next, auditSeq: record.seq });
        return true;
      }
    }
  }
  if (!id) return false;
  if (action === "prepareRide" || action === "quoteRide") {
    if (ride?.receipt || ride?.pending) return denied();
    if (!ride) {
      ride = { id, pickupTimeMin: Math.max(1, next?.rides.find((item) => item.id === id)?.pickupMin ?? 15) };
      hh.rideDispatch.push(ride);
    }
    if (next) hh.rideState = next;
    if (action === "prepareRide") {
      ride.pickupTimeMin = Math.max(1, next?.rides.find((item) => item.id === id)?.pickupMin ??
        (data.whenMin - (data.whenMode === "ArriveBy" ? data.travelMin : 0)));
      if (data.returnMode === "ReturnAt") ride.returnAtMin = Number(data.returnAtMin);
      else delete ride.returnAtMin;
    } else {
      ride.provider = String(data.provider);
      ride.quoteRef = String(data.quoteRef);
      ride.amountCents = Number(data.fareCents) + Number(data.returnFareCents ?? 0);
    }
    return false;
  }
  if (action !== "bookRide" && action !== "cancelRide") return false;
  if (session.actorRole !== "SeniorOwner" && session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "CaregiverEditor") {
    return auditedDeny(ctx, "Phi", `concierge.rides.${action}.role_denied`, 403, { error: "concierge_rides_denied", action });
  }
  if (ride && notReceived && action === "cancelRide") {
    hh.rideState = next;
    ride.cancelled = true;
    const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.rides.${action}`);
    reply(200, { householdId, vertical: "rides", action, state: next, result: { cancelled: [] }, auditSeq: record.seq });
    return true;
  }
  const provider = ride?.provider;
  if (!ride || !provider || !ride.quoteRef || (action === "cancelRide" && !ride.receipt) || (action === "bookRide" && ride.cancelled)) return denied();
  const origin = provider === "LyftConcierge" ? options.lyftHealthcareOrigin : options.uberHealthOrigin;
  const rejected = () => auditedDeny(ctx, "Phi", `concierge.rides.${action}.provider_error`, action === "bookRide" ? 422 : 503, {
    error: "concierge_provider_error", reason: "Ride dispatch was not accepted",
  });
  if (!origin) return rejected();
  const key = sha256Hex(JSON.stringify([householdId, id, ride.quoteRef, action]));
  const prior = hh.providerOperations.find((item) => item.operationId === key);
  const operation = prior ?? rideOperation(ride, key, provider, action);
  if (!prior) hh.providerOperations.push(operation);
  else if (prior.phase === "OpAdmitted") {
    if (prior.provider !== provider || (action === "bookRide" && prior.amountCents !== ride.amountCents)) return denied();
    prior.phase = "OpDispatching";
    prior.attempts += 1;
  }
  const uncertain = (deduplicated = false) => {
    if (!deduplicated && operation.phase === "OpDispatching") operation.phase = "OpUncertain";
    if (!deduplicated && action === "bookRide" && next && hh.rideState === current) hh.rideState = next;
    reply(202, {
      householdId, vertical: "rides", action, status: "uncertain_pending", pending: true,
      reconciliationRequired: true, deduplicated, correlationId: key, state: hh.rideState ?? state, operation,
    });
    return true;
  };
  if (ride.pending) return uncertain(true);
  if (operation.phase === "OpFailed") return rejected();
  const refused = () => {
    operation.phase = "OpFailed";
    operation.statusRank = 3;
    return rejected();
  };
  const headers: Record<string, string> = { authorization: "Bearer emu-ride-key", "content-type": "application/json" };
  if (req.explicitNamespace) headers[NAMESPACE_HEADER] = req.explicitNamespace;
  const quoteRef = ride.quoteRef;
  async function send(tripRef: string | undefined, pickupTimeMin: number, suffix: string): Promise<DispatchReceipt | "refused" | "uncertain"> {
    const path = tripRef ? `/v1/trips/${encodeURIComponent(tripRef)}/cancel` : "/v1/trips";
    try {
      const response = await fetch(`${origin}${path}`, {
        method: "POST", headers: { ...headers, "idempotency-key": key + suffix },
        body: JSON.stringify(tripRef ? { tripRef } : { provider, rideId: id, pickupTimeMin, quoteRef }),
        signal: AbortSignal.timeout(5_000),
      });
      if (response.status >= 400 && response.status < 500) return "refused";
      if (!response.ok || response.status === 202) return "uncertain";
      const payload = asRecord(await response.json() as unknown);
      const ref = asString(payload?.tripRef)?.trim();
      if (!ref || payload?.pending === true || payload?.reconciliationRequired === true ||
          payload?.status === "uncertain_pending" || payload?.ok === false || payload?.upstreamFallback === true ||
          (tripRef && (ref !== tripRef || payload?.cancelled !== true))) return "uncertain";
      return { tripRef: ref, provider: String(provider), pickupTimeMin, mobilityClass: asString(payload?.mobilityClass) ?? "Standard" };
    } catch {
      return "uncertain";
    }
  }
  ride.pending = true;
  if (action === "cancelRide") ride.cancelBy = session.actorRole === "SeniorOwner" ? "PersonOnTablet" : "CaregiverInCompanion";
  if (action === "bookRide" && !ride.receipt) {
    const first = await send(undefined, ride.pickupTimeMin, "");
    if (first === "uncertain") return uncertain();
    if (first === "refused") {
      ride.pending = false;
      return refused();
    }
    if (ride.returnAtMin !== undefined) {
      const home = await send(undefined, ride.returnAtMin, "-home");
      if (typeof home === "string" || home.tripRef === first.tripRef) {
        const rollback = await send(first.tripRef, first.pickupTimeMin, "-rollback");
        if (home !== "refused" || typeof rollback === "string") return uncertain();
        ride.pending = false;
        return refused();
      }
      ride.homeReceipt = home;
    }
    ride.receipt = first;
  }
  const receipts = [ride.receipt, ride.homeReceipt].filter((leg): leg is DispatchReceipt => leg !== undefined);
  if (action === "cancelRide" && !ride.cancelled) {
    for (const [index, leg] of receipts.entries()) {
      const cancelled = await send(leg.tripRef, leg.pickupTimeMin, `-${index}`);
      if (cancelled === "uncertain" || (index > 0 && cancelled === "refused")) return uncertain();
      if (cancelled === "refused") {
        ride.pending = false;
        return refused();
      }
    }
    ride.cancelled = true;
  }
  ride.pending = false;
  if (operation.statusRank === 0) {
    operation.providerRef = ride.receipt?.tripRef ?? "";
    operation.phase = "OpAccepted";
    operation.statusRank = 1;
  }
  if (next && !replay) {
    if (action === "bookRide") {
      for (const [index, leg] of receipts.entries()) {
        const row = next.rides.find((item) => item.id === (index === 0 ? id : `${id}-home`));
        if (row) row.vendorRef = leg.tripRef;
      }
    }
    if (hh.rideState !== current) return uncertain();
    hh.rideState = next;
  }
  const trips = activeTrips(hh);
  state.trips = trips;
  state.lastAction = action;
  state.lastPayload = data;
  const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.rides.${action}`);
  const result = action === "cancelRide"
    ? { cancelled: receipts.map(({ tripRef }) => ({ tripRef, cancelled: true })) }
    : { tripRef: ride.receipt?.tripRef, receipt: ride.receipt, ...(ride.homeReceipt ? { homeReceipt: ride.homeReceipt } : {}) };
  reply(200, { householdId, vertical: "rides", action, state: hh.rideState ?? state, operation, correlationId: key, result: { ok: true, ...result },
    glance: { activeCount: trips.length }, auditSeq: record.seq });
  return true;
}

type VerticalExtraResult = {
  readonly pending?: true;
  readonly errorStatus?: number;
  readonly errorBody?: Record<string, unknown>;
  readonly extra: Record<string, unknown>;
};

async function askVendor(url: string, init: RequestInit): Promise<Record<string, unknown> | "refused" | "uncertain"> {
  try {
    const response = await fetch(url, init);
    if (response.status >= 400 && response.status < 500) return "refused";
    if (!response.ok) return "uncertain";
    return asRecord((await response.json()) as unknown) ?? "uncertain";
  } catch {
    return "uncertain";
  }
}

const vendorRefused: VerticalExtraResult = {
  errorStatus: 503,
  errorBody: { error: "concierge_provider_error", reason: "The provider did not accept the request" },
  extra: {},
};
const vendorUncertain: VerticalExtraResult = { pending: true, extra: {} };

async function buildMedicationLookupExtra(
  decoded: { readonly action: string; readonly raw: Record<string, unknown> },
  ctx: RouteContext,
): Promise<VerticalExtraResult> {
  const { options, namespace } = ctx;
  const ns = nsHeaders(namespace);
  const extra: Record<string, unknown> = {};
  const queryRxCui = (asString(decoded.raw.queryRxCui) ?? "").trim();
  let genericName: string | undefined;
  let labelSummary: string | undefined;
  let storageGuidance: string | undefined;
  if (options.rxnormOpenfdaOrigin) {
    try {
      const rxRes = await fetch(
        `${options.rxnormOpenfdaOrigin}/REST/rxcui/${encodeURIComponent(queryRxCui)}/properties.json`,
        { headers: ns },
      );
      if (rxRes.ok) {
        const rxJson = asRecord((await rxRes.json()) as unknown);
        const props = asRecord(rxJson?.properties);
        genericName = asString(props?.name);
      }
      const fdaUrl = new URL("/drug/label.json", options.rxnormOpenfdaOrigin);
      fdaUrl.searchParams.set("search", `openfda.rxcui:"${queryRxCui}"`);
      fdaUrl.searchParams.set("limit", "1");
      const fdaRes = await fetch(fdaUrl, { headers: ns });
      if (fdaRes.ok) {
        const fdaJson = asRecord((await fdaRes.json()) as unknown);
        const firstResult = Array.isArray(fdaJson?.results) ? asRecord(fdaJson.results[0]) : undefined;
        const openfda = asRecord(firstResult?.openfda);
        if (!genericName && Array.isArray(openfda?.generic_name) && typeof openfda.generic_name[0] === "string") {
          genericName = openfda.generic_name[0];
        }
        if (Array.isArray(firstResult?.indications_and_usage) && typeof firstResult.indications_and_usage[0] === "string") {
          labelSummary = firstResult.indications_and_usage[0];
        } else if (Array.isArray(firstResult?.warnings) && typeof firstResult.warnings[0] === "string") {
          labelSummary = firstResult.warnings[0];
        }
        if (Array.isArray(firstResult?.storage_and_handling) && typeof firstResult.storage_and_handling[0] === "string") {
          storageGuidance = firstResult.storage_and_handling[0];
        }
      } else if (fdaRes.status === 404) {
        return { errorStatus: 404, errorBody: { error: "drug_label_not_found", queryRxCui }, extra };
      }
    } catch {
      extra.upstreamFallback = true;
    }
  }
  extra.label = {
    rxcui: queryRxCui,
    genericName: genericName ?? `Medication ${queryRxCui}`,
    labelSummary: labelSummary ?? "Review pharmacy label with your prescribing clinician.",
    storageGuidance: storageGuidance ?? "Store at controlled room temperature away from moisture.",
    source: "RxNormOpenFda" as const,
  };
  extra.out = [];
  return { extra };
}

async function buildBillPayVerticalExtra(
  decoded: { readonly action: string; readonly raw: Record<string, unknown> },
  vState: Record<string, unknown>,
  ctx: RouteContext,
): Promise<VerticalExtraResult> {
  const { options, hh, namespace, session } = ctx;
  const ns = nsHeaders(namespace);
  const extra: Record<string, unknown> = {};
  const rejected = {
    errorStatus: 409,
    errorBody: { error: "concierge_vertical_rejected", vertical: "bill-pay", action: decoded.action },
    extra,
  };
  if (decoded.action === "evaluateBill") {
    if (vState.phase !== "BillIdle" || asRecord(vState.pendingBill)?.uncertain === true) return rejected;
    let rollingAvgCents =
      typeof decoded.raw.rollingAvgCents === "number"
        ? decoded.raw.rollingAvgCents
        : typeof vState.rollingAvgCents === "number" && vState.rollingAvgCents > 0
          ? vState.rollingAvgCents
          : 14250;
    const needsPlaid = decoded.raw.usePlaidRollingAvg === true || decoded.raw.rollingAvgCents === undefined;
    if (needsPlaid && options.checkbookPlaidOrigin) {
      const fetched = await fetchPlaidRollingAverageCents(options.checkbookPlaidOrigin, hh.householdId, ns);
      if (fetched.failed) extra.upstreamFallback = true;
      if (fetched.cents !== undefined) rollingAvgCents = fetched.cents;
    }
    vState.rollingAvgCents = rollingAvgCents;
    vState.pendingBill = {
      payeeRef: asString(decoded.raw.payeeRef) ?? "Utility Co",
      amountCents: typeof decoded.raw.amountCents === "number" ? decoded.raw.amountCents : 8420,
      portalSupported: decoded.raw.portalSupported === true,
      preferDigitalCheck: decoded.raw.preferDigitalCheck === true,
      fundingTokenRef: asString(decoded.raw.fundingTokenRef) ?? "fund-emu-1",
    };
    extra.rollingAvgCents = rollingAvgCents;
    return { extra };
  }
  const pending = asRecord(vState.pendingBill);
  const payeeRef = asString(pending?.payeeRef);
  if (!pending || payeeRef === undefined || typeof pending.amountCents !== "number") return rejected;
  const { amountCents } = pending;
  const portalSupported = pending.portalSupported !== false;
  const isCaregiver = session.actorRole === "PrimaryCaregiver" || session.actorRole === "CaregiverEditor";
  if (session.actorRole !== "SeniorOwner" && (portalSupported || !isCaregiver)) {
    return { errorStatus: 403, errorBody: { error: "concierge_bill_pay_denied", action: decoded.action }, extra };
  }
  if (pending.uncertain === true) return vendorUncertain;
  const preferDigitalCheck = pending.preferDigitalCheck === true;
  const fundingTokenRef = asString(pending.fundingTokenRef) ?? "fund-emu-1";
  const railPath = portalSupported
    ? "/v3/payment/portal"
    : preferDigitalCheck
      ? "/v3/check/digital"
      : "/v3/check/physical";
  const rail = portalSupported ? "OnlinePortal" : preferDigitalCheck ? "DigitalCheck" : "PhysicalCheck";
  let paymentRef = `cb-portal-${String((Array.isArray(vState.payments) ? vState.payments.length : 0) + 1)}`;
  let status = "dispatched";
  if (options.checkbookPlaidOrigin) {
    vState.pendingBill = { ...pending, uncertain: true };
    const upJson = await askVendor(`${options.checkbookPlaidOrigin}${railPath}`, {
      method: "POST",
      headers: { authorization: "Bearer emu-checkbook-key", "content-type": "application/json", ...ns },
      body: JSON.stringify({ payeeRef, amountCents, fundingTokenRef }),
    });
    if (upJson === "refused") {
      vState.pendingBill = pending;
      return vendorRefused;
    }
    const ref = upJson === "uncertain" ? undefined : asString(upJson.paymentRef) ?? asString(upJson.id) ?? asString(upJson.check_id);
    if (upJson === "uncertain" || !ref) return vendorUncertain;
    paymentRef = ref;
    status = asString(upJson.status) ?? status;
  }
  const receipt = { paymentRef, payeeRef, amountCents, rail, status };
  const payments = Array.isArray(vState.payments) ? [...(vState.payments as unknown[]), receipt] : [receipt];
  vState.payments = payments;
  vState.phase = "BillDispatched";
  vState.paidBy = isCaregiver ? "CaregiverInCompanion" : "PersonOnTablet";
  delete vState.pendingBill;
  extra.receipt = receipt;
  extra.paymentRef = paymentRef;
  extra.confirmationRef = paymentRef;
  extra.rollingAvgCents = typeof vState.rollingAvgCents === "number" && vState.rollingAvgCents > 0 ? vState.rollingAvgCents : 14250;
  extra.out = [];
  return { extra };
}

async function buildConciergeVerticalExtra(
  vertical: string,
  decoded: { readonly action: string; readonly raw: Record<string, unknown> },
  vState: Record<string, unknown>,
  ctx: RouteContext,
): Promise<VerticalExtraResult> {
  if (vertical === "medications" && decoded.action === "lookupDrugInfo") {
    return buildMedicationLookupExtra(decoded, ctx);
  }
  if (vertical === "bill-pay" && (decoded.action === "evaluateBill" || decoded.action === "dispatchPayment")) {
    return buildBillPayVerticalExtra(decoded, vState, ctx);
  }
  const { options, hh, namespace } = ctx;
  const ns = nsHeaders(namespace);
  const extra: Record<string, unknown> = {};
  if (vertical === "rides" && decoded.action === "quoteRide") {
    extra.quote = decoded.raw;
    return { extra };
  }
  if (vertical === "grocery" && decoded.action === "submitGroceryCart") {
    const cartId = asString(decoded.raw.id) ?? "cart-1";
    const deliveryAddress = asString(decoded.raw.deliveryAddress) ?? "412 Maple Street, Oakridge, OH 45202";
    const itemSkus = Array.isArray(decoded.raw.itemSkus)
      ? decoded.raw.itemSkus.filter((item): item is string => typeof item === "string")
      : ["sku-milk-2pct"];
    let orderRef = `groc-ord-${cartId}`;
    if (options.groceryOrigin) {
      const upJson = await askVendor(`${options.groceryOrigin}/v1/orders`, {
        method: "POST",
        headers: { authorization: "Bearer emu-grocery-key", "content-type": "application/json", ...ns },
        body: JSON.stringify({
          householdId: hh.householdId,
          channel: "InstacartList",
          deliveryAddress,
          itemSkus,
        }),
      });
      if (upJson === "refused") return vendorRefused;
      const ref = upJson === "uncertain" ? undefined : asString(upJson.orderRef) ?? asString(upJson.order_id) ?? asString(upJson.id);
      if (!ref) return vendorUncertain;
      orderRef = ref;
    }
    const orders = Array.isArray(vState.orders)
      ? [...(vState.orders as unknown[]), { id: cartId, orderRef, deliveryAddress, itemSkus, status: "placed" }]
      : [{ id: cartId, orderRef, deliveryAddress, itemSkus, status: "placed" }];
    vState.orders = orders;
    extra.orderRef = orderRef;
    extra.receiptRef = orderRef;
    extra.out = [];
    return { extra };
  }
  if (vertical === "home-services" && decoded.action === "searchGooglePlaces") {
    const categoryQuery = asString(decoded.raw.categoryQuery) ?? "plumber";
    let candidates: Record<string, unknown>[] = [];
    if (options.googlePlacesOrigin) {
      try {
        const upstream = await fetch(`${options.googlePlacesOrigin}/v1/places:searchText`, {
          method: "POST",
          headers: {
            "x-goog-api-key": "emu-places-key",
            "x-goog-fieldmask": "places.id,places.displayName,places.primaryType,places.rating",
            "content-type": "application/json",
            ...ns,
          },
          body: JSON.stringify({ textQuery: categoryQuery }),
        });
        if (upstream.ok) {
          const upJson = asRecord((await upstream.json()) as unknown);
          if (Array.isArray(upJson?.places)) {
            candidates = upJson.places
              .map((entry, idx) => {
                const place = asRecord(entry);
                if (!place) return undefined;
                const vendorId = asString(place.id) ?? `place-${String(idx + 1)}`;
                const displayNameRec = asRecord(place.displayName);
                const displayName = asString(displayNameRec?.text) ?? asString(place.displayName) ?? vendorId;
                const category = asString(place.primaryType) ?? categoryQuery;
                const ratingNum = typeof place.rating === "number" && Number.isFinite(place.rating) ? place.rating : 4.5;
                const ratingTenths = Math.round(ratingNum * 10);
                return { vendorId, displayName, category, ratingTenths };
              })
              .filter((item): item is { vendorId: string; displayName: string; category: string; ratingTenths: number } => item !== undefined);
          }
        }
      } catch {
        candidates = [];
      }
    }
    extra.candidates = candidates;
    extra.glance = { openJobCount: hh.conciergeVerticals["home-services"].jobs.filter((job) => job.phase === "Asking").length };
    return { extra };
  }
  if (vertical === "home-services" && decoded.action === "requestQuotes") {
    extra.candidates = [];
    extra.searchedPlaces = false;
  }
  return { extra };
}

// spec/concierge/billPayGuardrails.md, "Story: A bill that needs Susan's OK pauses at the review"
export function initialBillPolicy() {
  return {
    phase: "BillIdle", carePlan: "Collaborative", householdAutoLimitCents: 20000, askEveryTime: false,
    rollingAvgCents: 0, payeeVerified: false, portalSupported: true, spikeAnomaly: false, coSignRequired: false,
    seniorApproved: false, caregiverCoSigned: false, paidBy: "NoTap", clientCardBuffer: "",
    serverRecord: { payeeRef: "", fundingTokenRef: "", channel: "OnlinePortal", amountCents: 0, confirmationRef: "" },
  };
}

function websiteReviewFor({ hh, session }: RouteContext) {
  const web = hh.websiteBill;
  if (!web) return undefined;
  if (web.expiresAt <= Date.now()) {
    delete hh.websiteBill;
    return undefined;
  }
  if (session.actorRole === "PrimaryCaregiver" || session.actorRole === "CaregiverEditor" ||
      (session.actorRole === "SeniorOwner" && session.memberId === web.memberId)) {
    return { requestId: web.requestId, expiresAt: web.expiresAt, state: web.state };
  }
  return undefined;
}

// spec/concierge/billPayGuardrails.md, "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"
function householdCaregiver({ hh, session }: RouteContext) {
  if (session.actorRole !== "SeniorOwner") return undefined;
  const active = Object.values(hh.circleMembers).filter((m) => m.status === "ActiveMember");
  const asked = active.find((m) => m.role === "PrimaryCaregiver") ?? active.find((m) => m.role === "CaregiverEditor");
  return asked === undefined ? { answer: "NoCaregiver", name: "" } : { answer: "OkNeeded", name: asked.name };
}

function reviewWebsiteBill(ctx: RouteContext, action: string, data: Record<string, unknown>, state: Record<string, unknown>): boolean {
  const { hh, session, reply } = ctx;
  const vertical = "bill-pay";
  const rejected = (error = "concierge_state_conflict") =>
    auditedDeny(ctx, "Phi", `concierge.bill_pay.website.${action}.rejected`, 409, { error, vertical, action });
  const denied = () => auditedDeny(ctx, "Phi", `concierge.bill_pay.website.${action}.role_denied`, 403, {
    error: "concierge_bill_pay_denied", vertical, action, actorRole: session.actorRole,
  });
  if (action === "configureBillPolicy") {
    if (session.actorRole !== "PrimaryCaregiver") return denied();
    if (Number(data.autoLimitCents) <= 0 || state.phase !== "BillIdle") return rejected("concierge_vertical_rejected");
    state.householdAutoLimitCents = data.autoLimitCents;
    state.carePlan = data.carePlan;
    state.askEveryTime = data.askEveryTime;
    delete hh.websiteBill;
  } else if (action === "evaluateWebsiteBill") {
    if (session.actorRole !== "SeniorOwner") return denied();
    const payeeRef = asString(data.payeeRef) ?? "";
    const origin = URL.parse(payeeRef);
    const amountCents = Number(data.amountCents);
    if (origin?.protocol !== "https:" || origin.origin !== payeeRef || !Number.isSafeInteger(amountCents)) {
      return rejected("concierge_vertical_rejected");
    }
    const ordinary = asRecord(state.serverRecord);
    if (state.phase !== "BillIdle" && (state.phase !== "AwaitingCaregiverCoSign" ||
        ordinary?.payeeRef !== payeeRef || ordinary.amountCents !== amountCents || ordinary.channel !== "OnlinePortal")) return rejected();
    const requestId = randomUUID();
    const base = initialBillPolicy();
    hh.websiteBill = {
      memberId: session.memberId,
      requestId,
      expiresAt: Date.now() + 15 * 60 * 1000,
      state: {
        ...base, phase: "AwaitingCaregiverCoSign", coSignRequired: true,
        carePlan: asString(state.carePlan) ?? base.carePlan, askEveryTime: state.askEveryTime === true,
        householdAutoLimitCents: Number(state.householdAutoLimitCents),
        serverRecord: { ...base.serverRecord, amountCents, payeeRef, fundingTokenRef: "website:" + requestId },
      },
    };
  } else if ((action === "caregiverCoSignBill" || action === "haltBillPayment") && data.websiteRequestId !== undefined) {
    if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "CaregiverEditor") return denied();
    const review = websiteReviewFor(ctx);
    if (!review || data.websiteRequestId !== review.requestId || review.state.phase !== "AwaitingCaregiverCoSign") return rejected();
    review.state.caregiverCoSigned = action === "caregiverCoSignBill";
    review.state.phase = review.state.caregiverCoSigned ? "BillReadyToDispatch" : "BillHalted";
  } else {
    return false;
  }
  const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.bill_pay.${action}`);
  reply(200, { householdId: hh.householdId, vertical, action, state, caregiver: householdCaregiver(ctx), websiteReview: websiteReviewFor(ctx), auditSeq: record.seq });
  return true;
}

async function handleConciergeVoiceRoute(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, options, reply } = ctx;
  const { householdId } = hh;
  if (req.pathname !== "/api/product/enclave/concierge/voice") return false;
  if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
    return auditedDeny(ctx, "VoiceCall", "concierge.voice.role_denied", 403, { error: "forbidden_actor" });
  }
  if (req.method === "GET") {
    reply(200, {
      householdId,
      currentCall: hh.conciergeVoice,
      callSeq: hh.conciergeVoiceHistory.length || null,
      callRef: asString(hh.conciergeVoice.callRef) ?? null,
      history: hh.conciergeVoiceHistory,
    });
    return true;
  }
  if (req.method !== "POST") return false;
  const body = parseBodyOrReject(ctx, decodeConciergeVoiceBody);
  if (!body) return true;
  if (body.action === "inbound") {
    return auditedDeny(ctx, "VoiceCall", "concierge.voice.inbound_forbidden", 403, { error: "outbound_voice_rejected" });
  }
  if (body.action !== "end" && session.actorRole !== "ConciergeAgent" && session.actorRole !== "SystemService") {
    return auditedDeny(ctx, "VoiceCall", `concierge.voice.${body.action}.role_denied`, 403, {
      error: "forbidden_actor",
      action: body.action,
      actorRole: session.actorRole,
    });
  }
  if (body.action === "dial" && detectPhiLeak(body.brandedReason)) {
    return auditedDeny(ctx, "VoiceCall", "concierge.voice.policy_blocked.PhiDetectedInBrandedReason", 422, {
      error: "outbound_voice_policy_blocked",
      violation: "PhiDetectedInBrandedReason",
      detail: "Branded Calling reason must contain zero PHI",
    });
  }
  if (body.action === "voicemail" && detectPhiLeak(body.callbackDisplay)) {
    return auditedDeny(ctx, "VoiceCall", "concierge.voice.policy_blocked.PhiDetectedInVoicemail", 422, {
      error: "outbound_voice_policy_blocked",
      violation: "PhiDetectedInVoicemail",
      detail: "Voicemail callback message must contain zero PHI",
    });
  }
  const voicePhaseMap: Record<string, string> = {
    dial: "Dialing",
    disclose: "Disclosing",
    consent: "ActiveConversation",
    enterHoldMonitor: "HoldMonitor",
    advanceHoldTick: "HoldMonitor",
    resumeFromHold: "ActiveConversation",
    bridgeWarmConference: "WarmConference",
    escalateCallToHuman: "HumanTransferred",
    voicemail: "LeavingVoicemail",
    end: "CallEnded",
  };
  const prevHold = typeof hh.conciergeVoice.holdMinutes === "number" ? hh.conciergeVoice.holdMinutes : 0;
  const ns = nsHeaders(ctx.namespace);
  let callRef = asString(hh.conciergeVoice.callRef);
  if (options.telnyxOrigin) {
    const telnyxHeaders = { authorization: "Bearer emu-telnyx-baa-key", "content-type": "application/json", ...ns };
    if (body.action === "dial") {
      const dialJson = await askVendor(`${options.telnyxOrigin}/v2/calls`, {
        method: "POST",
        headers: telnyxHeaders,
        body: JSON.stringify({
          connection_id: "conn-emu-1",
          from: body.poolDid,
          to: body.destinationRef,
          record: "none",
        }),
      });
      const dialed = typeof dialJson === "string" ? undefined : asString(asRecord(dialJson.data)?.call_control_id);
      if (!dialed) {
        return auditedDeny(ctx, "VoiceCall", "concierge.voice.provider_boundary_blocked", 503, {
          error: "outbound_voice_provider_error",
          reason: "The carrier did not place the call",
        });
      }
      callRef = dialed;
    } else if (callRef && (body.action === "disclose" || body.action === "voicemail")) {
      const text =
        body.action === "disclose"
          ? (body.disclosureText ?? "Hello, this is Grace calling on behalf of our member.")
          : body.callbackDisplay;
      await fetch(`${options.telnyxOrigin}/v2/calls/${encodeURIComponent(callRef)}/actions/speak`, {
        method: "POST",
        headers: telnyxHeaders,
        body: JSON.stringify({ payload: text }),
      }).catch(() => undefined);
    } else if (callRef && body.action === "end") {
      await fetch(`${options.telnyxOrigin}/v2/calls/${encodeURIComponent(callRef)}/actions/hangup`, {
        method: "POST",
        headers: telnyxHeaders,
        body: JSON.stringify({}),
      }).catch(() => undefined);
    }
  }
  const nextCallRef =
    body.action === "dial"
      ? (callRef ?? `emu-call-${String(hh.conciergeVoiceHistory.length + 1)}`)
      : callRef;
  hh.conciergeVoice = {
    ...hh.conciergeVoice,
    phase: voicePhaseMap[body.action] ?? "CallIdle",
    ...(body.action === "dial" ? { callRef: nextCallRef, brandedReason: body.brandedReason, brandedActive: true } : {}),
    ...(body.action === "disclose" ? { openingDisclosurePlayed: true } : {}),
    ...(body.action === "consent" ? { consent: body.consentChoice } : {}),
    ...(body.action === "advanceHoldTick" ? { holdMinutes: prevHold + body.minutes } : {}),
    ...(body.action === "bridgeWarmConference" ? { conferenceBridged: true } : {}),
    ...(body.action === "voicemail" ? { voicemailLeft: true, voicemailMessage: body.callbackDisplay } : {}),
  };
  if (body.action === "dial") hh.conciergeVoiceHistory.unshift({ callSeq: hh.conciergeVoiceHistory.length + 1, callRef: hh.conciergeVoice.callRef, state: { ...hh.conciergeVoice } });
  const { record } = appendAudit(hh, "VoiceCall", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.voice.${body.action}`);
  reply(200, { householdId, action: body.action, ...(nextCallRef ? { callRef: nextCallRef } : {}), state: hh.conciergeVoice, auditSeq: record.seq });
  return true;
}

async function fetchPlaidRollingAverageCents(
  origin: string,
  householdId: string,
  extraHeaders: Record<string, string>,
): Promise<{ readonly cents?: number; readonly failed: boolean }> {
  try {
    const res = await fetch(`${origin}/v1/rolling-average`, {
      method: "POST",
      headers: { authorization: "Bearer emu-plaid-key", "content-type": "application/json", ...extraHeaders },
      body: JSON.stringify({ householdId }),
    });
    if (!res.ok) return { failed: false };
    const json = asRecord((await res.json()) as unknown);
    const avg = json?.rollingAverageCents ?? json?.rolling_average_cents;
    return typeof avg === "number" && Number.isFinite(avg) ? { cents: avg, failed: false } : { failed: false };
  } catch {
    return { failed: true };
  }
}

export async function handleConciergeRoutes(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, options, reply } = ctx;
  const { householdId } = hh;
  if (await handleConciergeVoiceRoute(ctx)) return true;

  if (req.pathname === "/api/product/enclave/concierge/tasks") {
    if (req.method === "GET") {
      reply(200, { householdId, tasks: Object.values(hh.conciergeTasks) });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeConciergeTaskBody);
      if (!body) return true;
      if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
        return auditedDeny(ctx, "Phi", `concierge.task.${body.action}.role_denied`, 403, {
          error: "forbidden_actor",
          taskId: body.taskId,
          action: body.action,
        });
      }
      if (body.action === "observeProviderOutcome" && session.actorRole !== "SystemService") {
        return auditedDeny(ctx, "Phi", "concierge.task.observeProviderOutcome.role_denied", 403, {
          error: "forbidden_actor",
          taskId: body.taskId,
          action: body.action,
          actorRole: session.actorRole,
        });
      }
      const prev = hh.conciergeTasks[body.taskId] ?? { taskId: body.taskId, phase: "Intake", rev: 0 };
      const phaseMap: Record<string, string> = {
        intake: "Scoping",
        beginAiExecution: "AIExecuting",
        presentQuote: "AwaitingApproval",
        approveQuote: "AwaitingApproval",
        submitApprovedTask: "UncertainPending",
        escalateToHuman: "HumanEscalated",
        cancelTask: "Cancelled",
      };
      const nextPhase =
        body.action === "observeProviderOutcome"
          ? body.confirmed
            ? "ObservedComplete"
            : "HumanEscalated"
          : phaseMap[body.action] ?? "Scoping";
      const nextTask = { ...prev, ...body, phase: nextPhase };
      hh.conciergeTasks[body.taskId] = nextTask;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditConcierge", `concierge.task.${body.action}`);
      reply(body.action === "intake" ? 201 : 200, {
        householdId,
        taskId: body.taskId,
        action: body.action,
        state: nextTask,
        out: [],
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/concierge/operations") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "concierge.operations.role_denied", 403, { error: "forbidden_actor" });
    }
    if (req.method === "GET") {
      const vertical = req.query.vertical;
      const filtered = vertical && ["rides", "grocery", "bill-pay", "home-services"].includes(vertical);
      reply(200, { householdId, operations: hh.providerOperations.filter((op) => !filtered || op.vertical === vertical) });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeConciergeOperationsBody);
      if (!body) return true;
      if (body.action === "resolveManual" && session.actorRole !== "SystemService") {
        return auditedDeny(ctx, "Phi", "concierge.operations.resolveManual.role_denied", 403, { error: "forbidden_actor", action: body.action });
      }
      return handleRideOperation(ctx, body);
    }
  }

  const verticalPrefix = "/api/product/enclave/concierge/";
  if (req.pathname.startsWith(verticalPrefix)) {
    const vertical = req.pathname.slice(verticalPrefix.length);
    const vState = hh.conciergeVerticals[vertical];
    if (!vState) return false;
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", `concierge.${vertical}.role_denied`, 403, { error: "forbidden_actor", vertical });
    }
    if (req.method === "GET") {
      if (vertical === "bill-pay") {
        if (options.checkbookPlaidOrigin) {
          const fetched = await fetchPlaidRollingAverageCents(options.checkbookPlaidOrigin, householdId, nsHeaders(ctx.namespace));
          if (fetched.cents !== undefined) vState.rollingAvgCents = fetched.cents;
        }
        const rollingAvgCents = typeof vState.rollingAvgCents === "number" && vState.rollingAvgCents > 0 ? vState.rollingAvgCents : 14250;
        vState.rollingAvgCents = rollingAvgCents;
        reply(200, { householdId, vertical, rollingAvgCents, state: vState, caregiver: householdCaregiver(ctx), websiteReview: websiteReviewFor(ctx) });
        return true;
      }
      if (vertical === "rides" && (hh.rideState || !hh.rideDispatch.length)) {
        const trips = activeTrips(hh);
        reply(200, { householdId, vertical, state: hh.rideState ?? initialRides(), glance: { activeCount: trips.length }, trips, notReceived: ridesNotReceived(hh) });
        return true;
      }
      reply(200, { householdId, vertical, state: vState });
      return true;
    }
    if (req.method === "POST") {
      const decoded = decodeVerticalBody(vertical, ctx);
      if (!decoded) return true;
      const systemOnly = SYSTEM_ONLY_VERTICAL_ACTIONS[vertical];
      if (systemOnly?.has(decoded.action) && session.actorRole !== "SystemService") {
        return auditedDeny(ctx, "Phi", `concierge.${vertical}.${decoded.action}.role_denied`, 403, {
          error: "forbidden_actor",
          vertical,
          action: decoded.action,
          actorRole: session.actorRole,
        });
      }
      const conciergeOnly = CONCIERGE_ONLY_VERTICAL_ACTIONS[vertical];
      if (conciergeOnly?.has(decoded.action) && session.actorRole !== "ConciergeAgent" && session.actorRole !== "SystemService") {
        return auditedDeny(ctx, "Phi", `concierge.${vertical}.${decoded.action}.role_denied`, 403, {
          error: "forbidden_actor",
          vertical,
          action: decoded.action,
          actorRole: session.actorRole,
        });
      }
      if (
        vertical === "medications" &&
        decoded.action === "resolveEscalatedRefill" &&
        session.actorRole !== "ConciergeAgent" &&
        session.actorRole !== "SystemService"
      ) {
        return auditedDeny(ctx, "Phi", "concierge.medications.resolveEscalatedRefill.role_denied", 403, {
          error: "forbidden_actor",
          vertical,
          action: decoded.action,
          actorRole: session.actorRole,
        });
      }
      if (
        vertical === "human-desk" &&
        (decoded.action === "claimEscalatedTicket" || decoded.action === "requestPasswordVaultAccess" || decoded.action === "closeTicket") &&
        session.actorRole !== "ConciergeAgent" &&
        session.actorRole !== "SystemService"
      ) {
        return auditedDeny(ctx, "Auth", `concierge.human_desk.${decoded.action}.role_denied`, 403, {
          error: "forbidden_actor",
          vertical,
          action: decoded.action,
          actorRole: session.actorRole,
        });
      }
      if (decoded.ride && await dispatchRide(ctx, decoded.ride, vState)) return true;
      if (vertical === "bill-pay" && reviewWebsiteBill(ctx, decoded.action, decoded.raw, vState)) return true;
      if (!decoded.home) {
        vState.lastAction = decoded.action;
        vState.lastPayload = decoded.raw;
      } else if (!projectHomeServices(hh.conciergeVerticals["home-services"], decoded.home)) {
        return auditedDeny(ctx, "Phi", `concierge.home_services.${decoded.action}.rejected`, 403, {
          error: "concierge_home_services_rejected",
          action: decoded.action,
        });
      }
      const outcome = await buildConciergeVerticalExtra(vertical, decoded, vState, ctx);
      if (outcome.pending) {
        reply(202, {
          householdId, vertical, action: decoded.action, status: "uncertain_pending", pending: true, reconciliationRequired: true, state: vState,
        });
        return true;
      }
      if (outcome.errorStatus !== undefined && outcome.errorBody !== undefined) {
        return auditedDeny(ctx, "Phi", `concierge.${vertical}.${decoded.action}.failed`, outcome.errorStatus, outcome.errorBody);
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.${vertical}.${decoded.action}`);
      reply(200, {
        householdId,
        vertical,
        action: decoded.action,
        state: vertical === "rides" && hh.rideState ? hh.rideState : vState,
        result: { ok: true, ...outcome.extra },
        ...outcome.extra,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}

function handlePlatformComplianceRoutes(ctx: RouteContext): boolean {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/wellness") {
    if (req.method === "GET") {
      reply(200, { householdId, revision: hh.wellnessRevision, state: hh.wellness });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeWellnessBody);
      if (!body) return true;
      const trustedSystem = session.actorRole === "SystemService";
      const isSchedulerAction = body.action === "offerCheckIn" || body.action === "resetDailyCheckIns";
      if (isSchedulerAction && !trustedSystem) {
        return auditedDeny(ctx, "Phi", `wellness.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      const isPrimaryOnly = body.action === "setCarePlanTier" || body.action === "applyApprovedTileChange" || body.action === "attemptCallOverlay";
      if (isPrimaryOnly && session.actorRole !== "PrimaryCaregiver" && !trustedSystem) {
        return auditedDeny(ctx, "Phi", `wellness.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      const isSeniorOnly =
        body.action === "setProactiveOptOut" ||
        body.action === "snoozeCheckIn" ||
        body.action === "completeCheckIn" ||
        body.action === "openModule" ||
        body.action === "closeModule";
      if (isSeniorOnly && session.actorRole !== "SeniorOwner") {
        return auditedDeny(ctx, "Phi", `wellness.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      if (
        (body.action === "setQuietHours" || body.action === "toggleModule") &&
        session.actorRole !== "SeniorOwner" &&
        session.actorRole !== "PrimaryCaregiver"
      ) {
        return auditedDeny(ctx, "Phi", `wellness.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      hh.wellness = { ...hh.wellness, lastAction: body.action, ...body };
      hh.wellnessRevision += 1;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `wellness.${body.action}`);
      reply(200, { householdId, action: body.action, revision: hh.wellnessRevision, state: hh.wellness, out: [], auditSeq: record.seq });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/device/hardening") {
    if (req.method === "GET") {
      if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
        return auditedDeny(ctx, "Auth", "device.hardening.read.role_denied", 403, { error: "forbidden_actor", action: "read" });
      }
      reply(200, { householdId, deviceId: req.query.deviceId ?? "primary-tablet", revision: hh.deviceHardeningRevision, state: hh.deviceHardening });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeDeviceHardeningBody);
      if (!body) return true;
      const trustedSystem = session.actorRole === "SystemService";
      const isAttesterAction = body.action === "issueAttestedLease" || body.action === "failAttestation";
      if (isAttesterAction && !trustedSystem) {
        return auditedDeny(ctx, "Auth", `device.hardening.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      const isWipeOrLockAdmin =
        body.action === "destroyHardwareKeystore" ||
        body.action === "destroyKeystoreThenErase" ||
        body.action === "remoteLockStolen";
      if (isWipeOrLockAdmin && session.actorRole !== "PrimaryCaregiver" && !trustedSystem) {
        return auditedDeny(ctx, "Auth", `device.hardening.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      if (session.actorRole !== "SeniorOwner" && session.actorRole !== "PrimaryCaregiver" && !trustedSystem) {
        return auditedDeny(ctx, "Auth", `device.hardening.${body.action}.role_denied`, 403, { error: "forbidden_actor", action: body.action });
      }
      const enrolled = body.action === "enroll" ? true : hh.deviceHardening.enrolled;
      hh.deviceHardening = { ...hh.deviceHardening, enrolled, lastAction: body.action, ...body };
      hh.deviceHardeningRevision += 1;
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `device.hardening.${body.action}`);
      reply(200, {
        householdId,
        deviceId: body.deviceId ?? "primary-tablet",
        action: body.action,
        revision: hh.deviceHardeningRevision,
        state: hh.deviceHardening,
        out: [],
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/compliance/b2b-questionnaire") {
    if (req.method === "GET") {
      const questionnaireId = (req.query.questionnaireId ?? "").trim();
      if (questionnaireId.length === 0) {
        reply(400, { error: "invalid_request", detail: "missing_questionnaire_id" });
        return true;
      }
      const scoredRaw = (req.query.requestedScored ?? req.query.scored ?? "false").trim().toLowerCase();
      if (scoredRaw !== "true" && scoredRaw !== "false") {
        reply(400, { error: "invalid_request", detail: "invalid_requested_scored" });
        return true;
      }
      if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.role_denied", 403, { error: "forbidden_actor" });
      }
      const requestedScored = scoredRaw === "true";
      if (!hh.b2bEnrolled || requestedScored) {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.rejected", 403, {
          error: "b2b_questionnaire_export_rejected",
          b2bEnrolled: hh.b2bEnrolled,
          requestedScored,
        });
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "compliance.b2b_questionnaire.exported");
      reply(200, {
        householdId,
        questionnaireId,
        channel: "B2bClinicianProgram",
        scored: false,
        rawCaptureOnly: true,
        exports: hh.b2bQuestionnaires,
        out: [],
        auditSeq: record.seq,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeB2bQuestionnaireBody);
      if (!body) return true;
      if (body.action === "setChannel") {
        if (session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Auth", "compliance.b2b_questionnaire.setChannel.role_denied", 403, {
            error: "forbidden_actor",
            action: "setChannel",
          });
        }
        hh.b2bEnrolled = body.channel === "B2bClinicianProgram";
        const { record } = appendAudit(hh, "Auth", "AllowAudit", "AuditEnclaveService", `compliance.b2b_channel.${body.channel}`);
        reply(200, {
          householdId,
          channel: body.channel,
          b2bEnrolled: hh.b2bEnrolled,
          auditSeq: record.seq,
        });
        return true;
      }
      if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.role_denied", 403, { error: "forbidden_actor" });
      }
      const requestedScored = body.requestedScored === true;
      if (!hh.b2bEnrolled || requestedScored) {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.rejected", 403, {
          error: "b2b_questionnaire_export_rejected",
          b2bEnrolled: hh.b2bEnrolled,
          requestedScored,
        });
      }
      const exported = {
        questionnaireId: body.questionnaireId,
        scored: false,
        rawCaptureOnly: true,
      };
      hh.b2bQuestionnaires.push(exported);
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "compliance.b2b_questionnaire.exported");
      reply(200, {
        householdId,
        channel: "B2bClinicianProgram",
        scored: false,
        rawCaptureOnly: true,
        questionnaireId: body.questionnaireId,
        exports: hh.b2bQuestionnaires,
        out: [],
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}

function registerCompanionPushToken(ctx: RouteContext): boolean {
  const { hh, session, reply } = ctx;
  if (session.actorRole === "ConciergeAgent") {
    return auditedDeny(ctx, "Auth", "companion.push_token.role_denied", 403, { error: "forbidden_actor" });
  }
  const body = parseBodyOrReject(ctx, decodeCompanionPushTokenBody);
  if (!body) return true;
  hh.pushTokens = [
    ...hh.pushTokens.filter((t) => !(t.memberId === session.memberId && t.platform === body.platform && t.deviceId === body.deviceId)),
    {
      memberId: session.memberId,
      platform: body.platform,
      token: body.token,
      deviceId: body.deviceId,
      voip: body.voip === true || body.platform === "apns_voip",
    },
  ];
  const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "companion.push_token.registered");
  reply(200, {
    householdId: hh.householdId,
    registered: true,
    deviceId: body.deviceId,
    platform: body.platform,
    memberId: session.memberId,
    auditSeq: record.seq,
  });
  return true;
}

// spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
function mediaDataToSave(
  { hh, session }: RouteContext,
  action: string | undefined,
  data: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | undefined {
  const stored = hh.companion.media.data;
  const clips: readonly unknown[] = Array.isArray(stored.clips) ? stored.clips : [];
  const savedShows: readonly unknown[] = Array.isArray(stored.shows) ? stored.shows : stored.kind === "VideoShow" ? [stored] : [];
  const shows = savedShows.flatMap((row) => {
    const show = decodeCompanionShow(row);
    return Option.isSome(show) ? [{ addedBy: "Family", ...show.value }] : [];
  });
  const onTablet: readonly unknown[] = Array.isArray(stored.onTablet) ? stored.onTablet : [];
  if (action === "sendVideoShow") {
    const sent = decodeCompanionShow(data);
    if (Option.isNone(sent)) return undefined;
    const { id, title, url } = sent.value;
    const addedBy = hh.circleMembers[session.memberId]?.name.trim() || "Family";
    return { clips, shows: [...shows.filter((show) => show.id !== id), { id, title, url, addedBy }], onTablet: onTablet.filter((held) => held !== id) };
  }
  if (action === "removeMediaItem") {
    const kept = (row: unknown) => typeof row !== "object" || row === null || !("id" in row) || row.id !== data.id;
    return { clips: clips.filter(kept), shows: shows.filter(kept), onTablet: onTablet.filter((held) => held !== data.id) };
  }
  if (action === "confirmOnTablet" && session.actorRole === "SeniorOwner") {
    const held: readonly unknown[] = Array.isArray(data.onTablet) ? data.onTablet : [];
    return { clips, shows, onTablet: shows.map((show) => show.id).filter((id) => held.includes(id)) };
  }
  return clips.length === 0 && shows.length === 0 ? data : { ...data, clips, shows, onTablet };
}

function digestOf(data: Record<string, unknown>) {
  return {
    seniorName: typeof data.seniorName === "string" && data.seniorName.trim().length > 0 ? data.seniorName : "Margaret Hill",
    online: typeof data.online === "boolean" ? data.online : true,
    batteryPct: typeof data.batteryPct === "number" && Number.isFinite(data.batteryPct) ? data.batteryPct : 92,
  };
}

export function handleCompanionAndPlatformRoutes(ctx: RouteContext): boolean {
  if (handlePlatformComplianceRoutes(ctx)) return true;
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.method === "POST" && req.pathname === "/api/product/enclave/companion/push-token") return registerCompanionPushToken(ctx);

  if (req.method === "POST" && req.pathname === "/api/product/enclave/companion/pairing/lookup") {
    const code = asString(asRecord(req.body)?.code) ?? "";
    replyInviteLookup(code, ctx.state, reply);
    return true;
  }

  const companionPrefix = "/api/product/enclave/companion/";
  if (req.pathname.startsWith(companionPrefix)) {
    const area = req.pathname.slice(companionPrefix.length);
    const recordArea = Object.hasOwn(hh.companion, area) ? hh.companion[area] : undefined;
    if (!recordArea) return false;
    const admin = session.actorRole === "SeniorOwner" || session.actorRole === "PrimaryCaregiver";
    const editor = session.actorRole === "CaregiverEditor";
    if (session.actorRole === "ConciergeAgent" || (req.method === "GET" && area === "services" && !editor && !admin)) {
      return auditedDeny(ctx, "Auth", `companion.${area}.role_denied`, 403, { error: "companion_sync_denied", area });
    }
    const self = hh.circleMembers[session.memberId];
    const waiting = self?.status === "WaitingForHerYes";
    if (req.method === "GET") {
      if (area === "pairing" && session.actorRole !== "SeniorOwner") {
        const { action, memberId, yes } = waiting ? recordArea.data : { action: "seniorAnswerJoin", memberId: session.memberId, yes: true };
        const mine = action === "seniorAnswerJoin" && memberId === session.memberId;
        reply(200, { householdId, area, revision: recordArea.revision, data: mine ? { action, memberId, yes } : {} });
        return true;
      }
      if (area === "digest") {
        const digest = digestOf(recordArea.data);
        reply(200, { ...digest, householdId, area, revision: recordArea.revision, data: { ...digest, ...recordArea.data } });
        return true;
      }
      reply(200, { householdId, area, revision: recordArea.revision, data: recordArea.data });
      return true;
    }
    if (req.method === "POST") {
      if (area === "pairing") {
        const decodedPairing = decodeCompanionPairingBody(req.body);
        if (Option.isSome(decodedPairing) && decodedPairing.value.action === "lookupInvite") {
          const code =
            "code" in decodedPairing.value
              ? decodedPairing.value.code
              : "data" in decodedPairing.value && typeof decodedPairing.value.data.code === "string"
                ? decodedPairing.value.data.code
                : "";
          replyInviteLookup(code, ctx.state, reply);
          return true;
        }
      }
      const body = parseBodyOrReject(ctx, decodeCompanionSyncBody);
      if (!body) return true;
      const answersJoin = area === "pairing" &&
        (body.action === "seniorAnswerJoin" || body.data.action === "seniorAnswerJoin" || "yes" in body.data || "seniorAnswered" in body.data);
      if ((answersJoin && session.actorRole !== "SeniorOwner") || (waiting && !WAITING_PAIRING_ACTIONS.has(body.action ?? ""))) {
        return auditedDeny(ctx, "Auth", "companion.pairing.answer.role_denied", 403, { error: "forbidden_actor", area, actorRole: session.actorRole });
      }
      const personal = area === "pairing" && SELF_PAIRING_ACTIONS.has(body.action ?? "");
      const share = area === "media" && session.actorRole === "FamilyMember" && (body.action === "sendPhotoOrClip" || body.action === "sendVideoShow");
      const stationEdit = area === "stations" && (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper");
      if (!admin && !personal && !share && !stationEdit && !(editor && area !== "pairing")) {
        return auditedDeny(ctx, "Auth", `companion.${area}.write.role_denied`, 403, {
          error: "forbidden_actor",
          area,
          actorRole: session.actorRole,
        });
      }
      if (area === "notifications" && body.action === "fireReminderWatch" && body.data.planReceipt !== undefined) {
        const receipt = body.data.planReceipt;
        if (typeof receipt !== "object" || receipt === null || !("reminderRevision" in receipt) || receipt.reminderRevision !== hh.remindersRevision ||
            !("dueMin" in receipt) || typeof receipt.dueMin !== "number" || Math.floor(Date.now() / 60_000) < receipt.dueMin + 62) {
          return auditedDeny(ctx, "Auth", "companion.notifications.watch_conflict", 409, { error: "reminder_watch_conflict" });
        }
      }
      if (body.expectedRevision !== undefined && body.expectedRevision !== recordArea.revision) {
        reply(409, {
          error: "companion_sync_conflict",
          area,
          expectedRevision: body.expectedRevision,
          currentRevision: recordArea.revision,
        });
        return true;
      }
      if (answersJoin && body.data.yes === true) {
        const joining = hh.circleMembers[asString(body.data.memberId) ?? ""];
        if (joining?.status !== "WaitingForHerYes" && joining?.status !== "ActiveMember") {
          return auditedDeny(ctx, "Auth", "companion.pairing.answer_conflict", 409, { error: "companion_join_conflict" });
        }
        joining.status = "ActiveMember";
      } else if (waiting && body.action === "cancelPairing") {
        self.status = "RevokedMember";
      }
      let data = body.data;
      // spec/companion/index.md, "Remove this phone forgets the circle, and the household can end the session"
      let removedDeviceId: string | undefined;
      if (area === "pairing" && body.action === "removeThisPhone") {
        const { deviceId } = body.data;
        if (deviceId !== undefined) {
          if (typeof deviceId !== "string" || !deviceId.trim() || body.data.householdId !== householdId || body.data.memberId !== session.memberId) {
            return auditedDeny(ctx, "Auth", "companion.pairing.device_conflict", 409, { error: "companion_device_conflict" });
          }
          hh.pushTokens = hh.pushTokens.filter((t) => t.memberId !== session.memberId || t.deviceId !== deviceId);
          removedDeviceId = deviceId;
        }
        data = { action: "removeThisPhone" };
      }
      if (area === "calendar") {
        const seen: readonly unknown[] = Array.isArray(recordArea.data.seen) ? recordArea.data.seen : [];
        if (body.action === "sheSawIt") {
          if (session.actorRole !== "SeniorOwner") {
            return auditedDeny(ctx, "Auth", "companion.calendar.receipt.role_denied", 403, { error: "forbidden_actor" });
          }
          const { id, atMin } = body.data;
          const events: readonly unknown[] = Array.isArray(recordArea.data.events) ? recordArea.data.events : [];
          const eligible = events.some((row) => typeof row === "object" && row !== null && "id" in row && row.id === id &&
            "graceTells" in row && row.graceTells === true && (!("visibility" in row) || row.visibility === "SharedWithSenior") &&
            (!("direction" in row) || row.direction === "BothWays" || row.direction === "IntoDayOnly"));
          if (!eligible || typeof id !== "string" || !id || body.expectedRevision !== recordArea.revision ||
              typeof atMin !== "number" || !Number.isInteger(atMin) || atMin < 0 || atMin >= 1440 ||
              seen.some((row) => typeof row === "object" && row !== null && "id" in row && row.id === id)) {
            return auditedDeny(ctx, "Auth", "companion.calendar.receipt.conflict", 409, { error: "calendar_receipt_conflict" });
          }
          data = { seen: [...seen, { id, atMin }] };
        } else if (seen.length || "seen" in data) {
          data = { ...data, seen };
        }
      }
      if (area === "media") {
        const media = mediaDataToSave(ctx, body.action, body.data);
        if (media === undefined) {
          reply(400, { error: "invalid_request", detail: "schema_validation_failed" });
          return true;
        }
        data = media;
      }
      recordArea.revision += 1;
      recordArea.data = body.action === "sheSawIt" && area === "calendar"
        ? { ...recordArea.data, ...data }
        : area === "pairing" && body.action && body.action !== "save" && typeof data.action !== "string"
          ? { ...data, action: body.action }
          : data;
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `companion.${area}.${body.action ?? "sync"}`);
      if (area === "media") {
        const mediaId = typeof body.data.id === "string" && body.data.id.trim() ? body.data.id : `media-${String(record.seq)}`;
        const tabletReported = typeof body.data.tabletReported === "boolean" ? body.data.tabletReported : false;
        reply(200, { id: mediaId, tabletReported, householdId, area, revision: recordArea.revision, data: recordArea.data, auditSeq: record.seq });
        return true;
      }
      reply(200, {
        householdId, area, revision: recordArea.revision, data: recordArea.data, auditSeq: record.seq,
        ...(removedDeviceId === undefined ? {} : { removedDeviceId, memberId: session.memberId }),
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/reminders") {
    if (req.method === "GET") {
      reply(200, { householdId, revision: hh.remindersRevision, serverNowMs: Date.now(), familyAlerts: familyAlerts(hh), reminders: Object.values(hh.reminders) });
      return true;
    }
    if (req.method === "POST") {
      if (session.actorRole === "FamilyMember" || session.actorRole === "ConciergeAgent") {
        return auditedDeny(ctx, "Phi", `reminders.role_denied.${session.actorRole}`, 403, {
          error: "forbidden_actor",
          actorRole: session.actorRole,
        });
      }
      const body = parseBodyOrReject(ctx, decodeRemindersBody);
      if (!body) return true;
      const id = body.action === "replaceAll" ? undefined : body.action === "upsert" ? body.reminder.id : body.id;
      const previous = id !== undefined && Object.hasOwn(hh.reminders, id) ? hh.reminders[id] : undefined;
      const day = body.action === "upsert" ? body.reminder.outcomeDate : "outcomeDate" in body ? body.outcomeDate : undefined;
      const sameDay = day === undefined || day === previous?.outcomeDate;
      const snoozes = sameDay && typeof previous?.snoozes === "number" ? previous.snoozes : 0;
      const priorHistory = previous?.history;
      const known: Record<string, unknown> = typeof priorHistory === "object" && priorHistory !== null ? { ...priorHistory } : {};
      // spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
      const pastDay = day !== undefined && typeof previous?.outcomeDate === "string" && day < previous.outcomeDate ? day : undefined;
      const pastAnswer = pastDay !== undefined && (body.action === "complete" || body.action === "skip") &&
        body.answeredAt !== undefined && known[pastDay] !== "Done" && known[pastDay] !== "Skipped";
      if (
        (body.expectedRevision !== undefined && body.expectedRevision !== hh.remindersRevision) ||
        (pastDay !== undefined && !pastAnswer) ||
        (sameDay && (body.action === "skip" || body.action === "snooze") &&
          (previous?.done === true || previous?.outcome === "Done" || previous?.outcome === "Skipped")) ||
        (body.action === "snooze" && snoozes >= 2)
      ) {
        return auditedDeny(ctx, "Phi", `reminders.${body.action}.conflict`, 409, {
          error: "reminders_conflict",
          expectedRevision: body.expectedRevision,
          currentRevision: hh.remindersRevision,
        });
      }
      const history: Record<string, unknown> = { ...(body.action === "upsert" ? body.reminder.history : {}), ...known };
      if (body.action === "upsert") {
        const reminder = body.reminder;
        const result = reminder.outcome;
        if (day && (result === "Missed" || result === "Done" || result === "Skipped")) history[day] = result;
        const preserve = previous !== undefined && previous.outcomeDate !== undefined && day === undefined &&
          previous.startDate === reminder.startDate && previous.timeIso === reminder.timeIso &&
          previous.recurrence === reminder.recurrence && JSON.stringify(previous.days) === JSON.stringify(reminder.days);
        hh.reminders[reminder.id] = {
          ...(previous?.photoRef ? { photoRef: previous.photoRef } : {}),
          ...(previous?.countsFrom === undefined ? {} : { countsFrom: previous.countsFrom }),
          ...reminder,
          markedByCaregiver: sameDay && previous?.markedByCaregiver === true,
          history,
          tellFamily: reminder.tellFamily ?? false,
          ...(preserve ? {
            outcomeDate: previous.outcomeDate,
            done: previous.done === true,
            outcome: previous.outcome,
            snoozes: previous.snoozes ?? 0,
            snoozedUntilIso: previous.snoozedUntilIso,
          } : {}),
        };
      } else if (body.action === "complete" || body.action === "skip" || body.action === "snooze") {
        if (!previous) return auditedDeny(ctx, "Phi", `reminders.${body.action}.missing`, 404, { error: "reminder_not_found" });
        if (day && body.action !== "snooze") history[day] = body.action === "complete" ? "Done" : "Skipped";
        hh.reminders[body.id] = pastAnswer ? { ...previous, history } : {
          ...previous, history, markedByCaregiver: body.action === "complete" && session.actorRole !== "SeniorOwner",
          outcomeDate: day ?? previous.outcomeDate, done: body.action === "complete",
          outcome: body.action === "snooze" ? undefined : body.action === "complete" ? "Done" : "Skipped",
          snoozedUntilIso: body.action === "snooze" ? body.snoozedUntilIso : undefined,
          snoozes: body.action === "snooze" ? snoozes + 1 : snoozes,
        };
      } else if (body.action === "remove") {
        delete hh.reminders[body.id];
      } else {
        hh.reminders = {};
        for (const item of body.reminders) {
          hh.reminders[item.id] = { ...item, tellFamily: item.tellFamily ?? false };
        }
      }
      hh.remindersRevision += 1;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `reminders.${body.action}`);
      reply(200, {
        householdId,
        action: body.action,
        revision: hh.remindersRevision,
        familyAlerts: familyAlerts(hh),
        reminders: Object.values(hh.reminders),
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}
