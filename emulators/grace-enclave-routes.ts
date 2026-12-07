import { Option } from "effect";
import { asRecord, asString, type ParsedRequest } from "vibestack/emulate";
import {
  CALL_SERVER_ONLY_EVENTS,
  CALLING_EVENT_TYPES,
  GENESIS_AUDIT_HASH_HEX,
  MIN_WORM_RETENTION_DAYS,
  RECOVERY_DELAY_HOURS,
  ZONE_ONE_BAA_ENDPOINTS,
  computeMerkleRoot,
  decodeAuditAppendBody,
  decodeB2bQuestionnaireBody,
  decodeBenefitsBody,
  decodeCallingBody,
  decodeCareCircleBody,
  decodeCompanionPairingBody,
  decodeCompanionPushTokenBody,
  decodeCompanionSyncBody,
  decodeConciergeBillPayBody,
  decodeConciergeGroceryBody,
  decodeConciergeHomeServicesBody,
  decodeConciergeHumanDeskBody,
  decodeConciergeMedicationsBody,
  decodeConciergeRidesBody,
  decodeConciergeTaskBody,
  decodeConciergeVoiceBody,
  decodeDeviceHardeningBody,
  decodeDocumentActionBody,
  decodePhiRouteBody,
  decodePrivacyShredBody,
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
  mintLiveKitToken,
  projectForZoneTwo,
  sha256Hex,
  signAwsSigV4Headers,
  verifyAuditChain,
  type ActorRole,
  type AuditActor,
  type AuditCategory,
  type AuditResultKind,
  type CarePlanMode,
  type ChainedAuditRecord,
  type DocCategory,
  type DocVisibilityScope,
  type EnclaveCallerRole,
  type PushPlatform,
  type VaultMode,
} from "./grace-enclave-schemas.ts";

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
  readonly deviceId?: string;
  readonly voip: boolean;
}

export interface EnclaveCircleMember {
  readonly memberId: string;
  readonly name: string;
  readonly role: ActorRole;
  status: "InvitedMember" | "ActiveMember" | "RevokedMember";
  access: "CallOnly" | "SeeScreen" | "HelpOnScreen";
  callsHer: string;
  benefitsAccess: boolean;
  photoHash: string;
  isVaultExecutor: boolean;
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
  calling: Record<string, unknown>;
  benefits: {
    facts: Record<string, unknown>;
    cases: Record<string, unknown>[];
    catalog: Record<string, unknown>[];
    alreadyHas: string[];
    notForMe: string[];
    editorAccess: boolean;
    today: number;
    catalogLoaded: boolean;
  };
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
  conciergeTasks: Record<string, Record<string, unknown>>;
  conciergeVoice: Record<string, unknown>;
  conciergeVoiceHistory: Record<string, unknown>[];
  conciergeVerticals: Record<string, Record<string, unknown>>;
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
  readonly namespace?: string;
}

function nsHeaders(namespace?: string): Readonly<Record<string, string>> {
  return namespace ? { "x-vibestack-namespace": namespace } : {};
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

const COMPANION_AREAS = new Set(["digest", "calendar", "services", "notifications", "pairing", "media"]);
const CARE_HELPER_BLOCKED_COMPANION_AREAS = new Set(["pairing", "notifications", "services"]);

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

function auditedDeny(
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

function parseBodyOrReject<A>(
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
    const body = JSON.stringify({ KeyId: hh.kmsKeyArn, PendingWindowInDays: 7 });
    const signed = signAwsSigV4Headers({
      method: "POST",
      url: kmsUrl,
      service: "kms",
      body,
      extraHeaders: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "TrentService.ScheduleKeyDeletion",
      },
    });
    const kmsRes = await fetch(kmsUrl, { method: "POST", headers: { ...signed, ...ns }, body });
    if (!kmsRes.ok) return { ok: false };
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

async function forwardZoneTwoPush(
  options: GraceEnclaveEmulatorOptions,
  platform: PushPlatform,
  token: string,
  payload: Record<string, unknown>,
  namespace?: string,
): Promise<{ readonly target: string | null; readonly status: number | null; readonly ok: boolean }> {
  const ns = nsHeaders(namespace);
  if (platform === "fcm") {
    if (!options.fcmOrigin) return { target: null, status: null, ok: true };
    const url = new URL("/v1/projects/grace-emu/messages:send", options.fcmOrigin);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: "Bearer emu-fcm-oauth-token",
        "content-type": "application/json",
        ...ns,
      },
      body: JSON.stringify({
        message: {
          token,
          data: {
            eventId: asString(payload.eventId) ?? "",
            category: asString(payload.category) ?? "",
          },
        },
      }),
    });
    return { target: url.toString(), status: res.status, ok: res.ok };
  }
  if (!options.apnsOrigin) return { target: null, status: null, ok: true };
  const url = new URL(`/3/device/${encodeURIComponent(token)}`, options.apnsOrigin);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: "Bearer emu-apns-token",
      "content-type": "application/json",
      "apns-topic": platform === "apns_voip" ? "technology.graceful.companion.voip" : "technology.graceful.companion",
      "apns-push-type": platform === "apns_voip" ? "voip" : "alert",
      ...ns,
    },
    body: JSON.stringify({
      aps: { alert: asString(payload.category) ?? "notification", "content-available": 1 },
      eventId: asString(payload.eventId) ?? "",
      category: asString(payload.category) ?? "",
    }),
  });
  return { target: url.toString(), status: res.status, ok: res.ok };
}

async function forwardZoneTwoVendor(
  ctx: RouteContext,
  vendor: "StripeVendor" | "PlaidVendor" | "InstacartVendor" | "UberGuestVendor" | "GooglePlacesVendor" | "ApnsFcmVendor",
  projectedPayload: Record<string, unknown>,
  extras: { readonly targetPath?: string; readonly pushToken?: string; readonly pushPlatform?: PushPlatform },
): Promise<{ readonly target: string | null; readonly status: number | null; readonly ok: boolean }> {
  const { options, hh, namespace } = ctx;
  const ns = nsHeaders(namespace);
  if (vendor === "ApnsFcmVendor") {
    if (extras.pushToken) {
      const platform: PushPlatform = extras.pushPlatform ?? (options.apnsOrigin ? "apns" : "fcm");
      return forwardZoneTwoPush(options, platform, extras.pushToken, projectedPayload, namespace);
    }
    if (hh.pushTokens.length > 0) {
      let last: { readonly target: string | null; readonly status: number | null; readonly ok: boolean } = { target: null, status: null, ok: true };
      for (const entry of hh.pushTokens) {
        const res = await forwardZoneTwoPush(options, entry.platform, entry.token, projectedPayload, namespace);
        last = res;
        if (!res.ok) return res;
      }
      return last;
    }
    return { target: null, status: null, ok: true };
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
    return { target: targetUrl.toString(), status: res.status, ok: res.ok };
  } catch {
    return { target: targetUrl.toString(), status: null, ok: false };
  }
}

export function handleHealthRoute(ctx: RouteContext): boolean {
  if (ctx.req.method !== "GET" || ctx.req.pathname !== "/api/product/enclave/health") return false;
  ctx.reply(200, {
    status: "ok",
    zoneMode: "two-zone-hipaa",
    enclaveHostZone: "zone-1-aws-alb",
    householdId: ctx.hh.householdId,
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

function purgeHouseholdPhi(hh: EnclaveHouseholdState): void {
  hh.hdekStatus = "HdekDestroyed";
  hh.documents = {};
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
  hh.conciergeVoice = {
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
  hh.conciergeVoiceHistory = [];
  hh.conciergeVerticals = {
    rides: { trips: [] },
    grocery: { orders: [] },
    medications: { meds: [] },
    "bill-pay": { payments: [], rollingAvgCents: 0 },
    "home-services": { searches: [], jobs: [] },
    "human-desk": { tickets: [], verified: false },
  };
  hh.companion = {
    digest: { revision: 0, data: {} },
    calendar: { revision: 0, data: {} },
    services: { revision: 0, data: {} },
    notifications: { revision: 0, data: {} },
    pairing: { revision: 0, data: {} },
    media: { revision: 0, data: {} },
  };
  hh.benefits = {
    facts: {},
    cases: [],
    catalog: [],
    alreadyHas: [],
    notForMe: [],
    editorAccess: false,
    today: 1,
    catalogLoaded: false,
  };
  hh.calling = {
    callId: 0,
    configured: false,
    phase: "NoCall",
    endReason: "NotEnded",
    withWhom: "",
    wantsScreen: false,
    ringSec: 0,
    joined: [],
    seniorAnswered: false,
    sharePhase: "NotSharing",
    missedNotified: false,
  };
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

function circleSnapshot(hh: EnclaveHouseholdState) {
  const knownIds = Object.keys(hh.circleMembers);
  const roles: Record<string, ActorRole> = {};
  const statuses: Record<string, string> = {};
  const members = knownIds.map((memberId) => {
    const m = hh.circleMembers[memberId];
    roles[memberId] = m.role;
    statuses[memberId] = m.status;
    return {
      memberId,
      role: m.role,
      status: m.status,
      person: {
        id: m.memberId,
        name: m.name,
        access: m.access,
        callsHer: m.callsHer,
        benefitsAccess: m.benefitsAccess,
        photoHash: m.photoHash,
      },
    };
  });
  return {
    householdId: hh.householdId,
    carePlan: hh.carePlan,
    vaultMode: hh.vaultMode,
    members,
    state: {
      carePlan: hh.carePlan,
      vaultMode: hh.vaultMode,
      revision: hh.circleRevision,
      knownIds,
      roles,
      statuses,
      ...hh.circleExtras,
    },
  };
}

function applyCircleMutation(ctx: RouteContext, body: ReturnType<typeof decodeCareCircleBody> extends Option.Option<infer T> ? T : never): { readonly ok: boolean; readonly issuedInvite?: { readonly memberId: string; readonly inviteToken: string } } {
  const { hh, session, state } = ctx;
  const role = session.actorRole;
  const seniorOnly = new Set([
    "declineManagedPlan",
    "seniorVeto",
    "setBenefitsAccess",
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
  if ((body.action === "revoke" || body.action === "closeHomeHazard" || body.action === "closeHelpAlert") && !isHouseholdAdmin(role)) return { ok: false };
  if (body.action === "proposeAction" && role !== "PrimaryCaregiver" && role !== "CaregiverEditor" && role !== "SystemService") return { ok: false };
  if (body.action === "invite" && body.isVaultExecutor === true && body.role === "ConciergeAgent") return { ok: false };

  hh.circleRevision += 1;
  switch (body.action) {
    case "invite": {
      const inviteToken = `inv_${sha256Hex(`${hh.householdId}:${body.memberId}:${String(hh.circleRevision)}`).slice(0, 24)}`;
      hh.circleMembers[body.memberId] = {
        memberId: body.memberId,
        name: body.name,
        role: body.role,
        status: "InvitedMember",
        access: "CallOnly",
        callsHer: "Margaret",
        benefitsAccess: false,
        photoHash: "",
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
      member.status = "ActiveMember";
      const inv = state.invites[body.inviteToken];
      if (inv) inv.used = true;
      return { ok: true };
    }
    case "revoke": {
      const member = hh.circleMembers[body.memberId];
      if (member) member.status = "RevokedMember";
      hh.vaultEpoch += 1;
      return { ok: true };
    }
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
    case "setAccess": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.access = body.level;
      return { ok: true };
    }
    case "setBenefitsAccess": {
      const m = hh.circleMembers[body.memberId];
      if (m) m.benefitsAccess = body.on;
      return { ok: true };
    }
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
    case "pairCompanion":
    case "proposeAction":
    case "seniorVeto":
      return { ok: true };
  }
}

async function buildLiveKitMetadata(hh: EnclaveHouseholdState, session: EnclaveSessionInfo, options: GraceEnclaveEmulatorOptions) {
  const phase = asString(hh.calling.phase);
  if (phase !== "Ringing" && phase !== "Live") return undefined;
  const callId = typeof hh.calling.callId === "number" ? hh.calling.callId : 1;
  const roomName = `grace-${hh.householdId}-call-${String(callId)}`;
  const url = options.livekitOrigin ?? "wss://livekit.enclave.invalid";
  const token = await mintLiveKitToken({
    roomName,
    identity: session.memberId,
    apiKey: options.livekitApiKey,
    apiSecret: options.livekitApiSecret,
  });
  return { url, roomName, token };
}

async function ensureLiveKitMetadata(
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  namespace?: string,
) {
  const livekit = await buildLiveKitMetadata(hh, session, options);
  if (livekit && options.livekitOrigin) {
    await fetch(new URL("/twirp/livekit.RoomService/CreateRoom", options.livekitOrigin), {
      method: "POST",
      headers: {
        authorization: `Bearer ${livekit.token}`,
        "content-type": "application/json",
        ...nsHeaders(namespace),
      },
      body: JSON.stringify({ name: livekit.roomName }),
    }).catch(() => undefined);
  }
  return livekit;
}

function callingGlanceFor(calling: Record<string, unknown>) {
  const phase = asString(calling.phase) ?? "NoCall";
  const withWhom = asString(calling.withWhom) ?? "";
  if (phase === "Live") return { tag: "OnCallWith", onCallWho: withWhom };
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

export async function handleCareCallingBenefitsRoutes(ctx: RouteContext): Promise<boolean> {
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
          error: "care_circle_rejected",
          action: body.action,
        });
      }
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `circle.${body.action}`);
      const snap = circleSnapshot(hh);
      reply(body.action === "invite" ? 201 : 200, {
        householdId,
        action: body.action,
        ...(result.issuedInvite ?? {}),
        carePlan: snap.carePlan,
        vaultMode: snap.vaultMode,
        members: snap.members,
        state: snap.state,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/calling") {
    if (req.method === "GET") {
      const livekit = await buildLiveKitMetadata(hh, session, options);
      reply(200, {
        householdId,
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
          if (phase !== "Ringing" && phase !== "Live") {
            return auditedDeny(ctx, "RemoteControl", "calling.joinCall.rejected", 403, { error: "calling_rejected" });
          }
          const who = session.actorRole === "SeniorOwner"
            ? "senior"
            : session.actorRole === "ConciergeAgent"
              ? "graceHelp"
              : session.memberId;
          const joined = Array.isArray(hh.calling.joined) ? [...(hh.calling.joined as string[])] : [];
          if (who !== "senior" && (hh.calling.seniorAnswered === true || hh.calling.caller === "senior") && !joined.includes("senior")) {
            joined.push("senior");
          }
          if (!joined.includes(who)) joined.push(who);
          hh.calling.joined = joined;
          if (who === "senior") hh.calling.seniorAnswered = true;
          hh.calling.phase = "Live";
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
        if (body.action === "sfuJoined") {
          const joined = Array.isArray(hh.calling.joined) ? [...(hh.calling.joined as string[])] : [];
          if (!joined.includes(body.who)) joined.push(body.who);
          hh.calling.joined = joined;
          hh.calling.phase = "Live";
        } else if (body.action === "tickRing") {
          hh.calling.ringSec = body.elapsedSec;
        } else if (body.action === "confirmMissedPush") {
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
      if (eventType === "placeCall" || eventType === "ringFromPhone") {
        hh.calling.callId = (typeof hh.calling.callId === "number" ? hh.calling.callId : 0) + 1;
        hh.calling.phase = "Ringing";
        hh.calling.caller = eventType === "placeCall" ? "senior" : (asString(rawEvent?.who) ?? session.memberId);
        hh.calling.seniorAnswered = eventType === "placeCall";
        hh.calling.withWhom = asString(rawEvent?.callee) ?? asString(rawEvent?.who) ?? "susan";
        hh.calling.wantsScreen = rawEvent?.wantsScreen === true;
      } else if (eventType === "answerCall") {
        hh.calling.phase = "Live";
        hh.calling.seniorAnswered = true;
      } else if (eventType === "cancelCall" || eventType === "declineCall" || eventType === "leaveCall") {
        hh.calling.phase = "Ended";
        hh.calling.endReason = eventType === "declineCall" ? "Declined" : "HungUp";
      } else if (eventType === "startSharing") {
        hh.calling.sharePhase = "Sharing";
      } else if (eventType === "stopSharing" || eventType === "seniorKillSwitch") {
        hh.calling.sharePhase = "NotSharing";
      }
      const livekit = await ensureLiveKitMetadata(hh, session, options, ctx.namespace);
      return replyCallingState(resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "calling.event", livekit);
    }
  }

  if (req.pathname === "/api/product/enclave/benefits") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "benefits.role_denied", 403, { error: "benefits_access_denied" });
    }
    const activeCasesCount = () => hh.benefits.cases.filter((item) => item.phase !== "Withdrawn").length;
    const buildGlance = () => ({
      caseCount: activeCasesCount(),
      factCount: Object.keys(hh.benefits.facts).length,
      mayQualifyCount: hh.benefits.catalog.length,
    });
    if (req.method === "GET") {
      reply(200, {
        connected: true,
        activeCases: activeCasesCount(),
        householdId,
        glance: buildGlance(),
        nextQuestion: null,
        state: hh.benefits,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeBenefitsBody);
      if (!body) return true;
      if (body.action === "setFact" || body.action === "proposeFact") {
        hh.benefits.facts[body.key] = body.value;
      } else if (body.action === "prepareCase") {
        const existingIdx = hh.benefits.cases.findIndex((item) => item.caseId === body.caseId);
        const catEntry = hh.benefits.catalog.find((item) => item.programId === body.programId);
        const programName = asString(catEntry?.programName) ?? body.programId;
        const nextCase = { caseId: body.caseId, programId: body.programId, programName, phase: "Prepared" };
        if (existingIdx >= 0) hh.benefits.cases[existingIdx] = nextCase;
        else hh.benefits.cases.push(nextCase);
      } else if (body.action === "withdrawCase") {
        hh.benefits.cases = hh.benefits.cases.filter((item) => item.caseId !== body.caseId);
      } else if (body.action === "observeDay") {
        hh.benefits.today = body.day;
      } else if (body.action === "syncEditorAccess") {
        hh.benefits.editorAccess = body.on;
      } else if (body.action === "markAlreadyHas" && !hh.benefits.alreadyHas.includes(body.programId)) {
        hh.benefits.alreadyHas.push(body.programId);
      } else if (body.action === "sayNotForMe" && !hh.benefits.notForMe.includes(body.programId)) {
        hh.benefits.notForMe.push(body.programId);
      } else if (body.action === "loadCatalog") {
        if (Array.isArray(body.cat)) {
          hh.benefits.catalog = body.cat.filter((entry): entry is Record<string, unknown> => asRecord(entry) !== undefined);
        }
        hh.benefits.catalogLoaded = true;
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `benefits.${body.action}`);
      reply(200, {
        connected: true,
        activeCases: activeCasesCount(),
        householdId,
        action: body.action,
        glance: buildGlance(),
        nextQuestion: null,
        state: hh.benefits,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}

export function handleVaultRoutes(ctx: RouteContext): boolean {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/vault/envelopes") {
    if (session.actorRole === "ConciergeAgent" || session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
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
      if (body.action === "verify") {
        if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "CaregiverEditor" && session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Phi", `documents.verify.role_denied.${session.actorRole}`, 403, {
            error: "document_transition_denied",
            action: "verify",
            actorRole: session.actorRole,
          });
        }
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
        existing.visibilityScope = body.visibilityScope;
        existing.agentContextAllowed = body.allowAgentContext;
        existing.externalCallShareable = body.allowExternalCall ?? existing.externalCallShareable;
        existing.highSensitivity = body.highSensitivity ?? existing.highSensitivity;
      } else if (body.action === "grantStepUpLease") {
        if (session.actorRole !== "PrimaryCaregiver" && session.actorRole !== "SystemService") {
          return auditedDeny(ctx, "Phi", `documents.grantStepUpLease.role_denied.${session.actorRole}`, 403, {
            error: "document_transition_denied",
            action: "grantStepUpLease",
          });
        }
        existing.stepUpLeaseRemainingMin = Math.min(15, body.durationMin);
        existing.stepUpLeaseUntil = new Date(1764000000000 + existing.stepUpLeaseRemainingMin * 60_000).toISOString();
      } else {
        existing.quarantineStatus = "ArchivedDoc";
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

  return false;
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

function decodeVerticalBody(vertical: string, ctx: RouteContext): { readonly action: string; readonly raw: Record<string, unknown> } | undefined {
  switch (vertical) {
    case "rides": {
      const v = parseBodyOrReject(ctx, decodeConciergeRidesBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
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
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    case "human-desk": {
      const v = parseBodyOrReject(ctx, decodeConciergeHumanDeskBody);
      return v ? { action: v.action, raw: v as unknown as Record<string, unknown> } : undefined;
    }
    default:
      return undefined;
  }
}

type VerticalExtraResult = {
  readonly errorStatus?: number;
  readonly errorBody?: Record<string, unknown>;
  readonly extra: Record<string, unknown>;
};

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
  const { options, hh, namespace } = ctx;
  const ns = nsHeaders(namespace);
  const extra: Record<string, unknown> = {};
  if (decoded.action === "evaluateBill") {
    let rollingAvgCents =
      typeof decoded.raw.rollingAvgCents === "number"
        ? decoded.raw.rollingAvgCents
        : typeof vState.rollingAvgCents === "number"
          ? vState.rollingAvgCents
          : 14250;
    const needsPlaid = decoded.raw.usePlaidRollingAvg === true || decoded.raw.rollingAvgCents === undefined;
    if (needsPlaid && options.checkbookPlaidOrigin) {
      try {
        const plaidRes = await fetch(`${options.checkbookPlaidOrigin}/v1/rolling-average`, {
          method: "POST",
          headers: { authorization: "Bearer emu-plaid-key", "content-type": "application/json", ...ns },
          body: JSON.stringify({ householdId: hh.householdId }),
        });
        if (plaidRes.ok) {
          const plaidJson = asRecord((await plaidRes.json()) as unknown);
          const avg = plaidJson?.rollingAverageCents ?? plaidJson?.rolling_average_cents;
          if (typeof avg === "number" && Number.isFinite(avg)) rollingAvgCents = avg;
        }
      } catch {
        extra.upstreamFallback = true;
      }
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
  const payeeRef = asString(pending?.payeeRef) ?? "Pacific Power";
  const amountCents = typeof pending?.amountCents === "number" ? pending.amountCents : 8420;
  const portalSupported = pending?.portalSupported !== false;
  const preferDigitalCheck = pending?.preferDigitalCheck === true;
  const fundingTokenRef = asString(pending?.fundingTokenRef) ?? "fund-emu-1";
  const railPath = portalSupported
    ? "/v3/payment/portal"
    : preferDigitalCheck
      ? "/v3/check/digital"
      : "/v3/check/physical";
  const rail = portalSupported ? "OnlinePortal" : preferDigitalCheck ? "DigitalCheck" : "PhysicalCheck";
  let paymentRef = `cb-portal-${String((Array.isArray(vState.payments) ? vState.payments.length : 0) + 1)}`;
  let status = "dispatched";
  if (options.checkbookPlaidOrigin) {
    try {
      const upRes = await fetch(`${options.checkbookPlaidOrigin}${railPath}`, {
        method: "POST",
        headers: { authorization: "Bearer emu-checkbook-key", "content-type": "application/json", ...ns },
        body: JSON.stringify({ payeeRef, amountCents, fundingTokenRef }),
      });
      if (upRes.ok) {
        const upJson = asRecord((await upRes.json()) as unknown);
        const ref = asString(upJson?.paymentRef) ?? asString(upJson?.id) ?? asString(upJson?.check_id);
        if (ref) paymentRef = ref;
        const upStatus = asString(upJson?.status);
        if (upStatus) status = upStatus;
      }
    } catch {
      extra.upstreamFallback = true;
    }
  }
  const receipt = { paymentRef, payeeRef, amountCents, rail, status };
  const payments = Array.isArray(vState.payments) ? [...(vState.payments as unknown[]), receipt] : [receipt];
  vState.payments = payments;
  extra.receipt = receipt;
  extra.paymentRef = paymentRef;
  extra.confirmationRef = paymentRef;
  extra.rollingAvgCents = typeof vState.rollingAvgCents === "number" ? vState.rollingAvgCents : 14250;
  extra.out = [];
  return { extra };
}

async function buildConciergeVerticalExtra(
  vertical: string,
  decoded: { readonly action: string; readonly raw: Record<string, unknown> },
  vState: Record<string, unknown>,
  reqBody: unknown,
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
  if (vertical === "rides" && decoded.action === "bookRide") {
    const provider = asString(asRecord(reqBody)?.provider) ?? "UberHealth";
    const origin = provider === "LyftConcierge" ? options.lyftHealthcareOrigin : options.uberHealthOrigin;
    let tripRef = provider === "LyftConcierge" ? `lyft-trip-${asString(decoded.raw.id) ?? "1"}` : `uber-trip-${asString(decoded.raw.id) ?? "1"}`;
    if (origin) {
      try {
        const upstream = await fetch(`${origin}/v1/trips`, {
          method: "POST",
          headers: { authorization: "Bearer emu-ride-key", "content-type": "application/json", ...ns },
          body: JSON.stringify({ provider, rideId: decoded.raw.id }),
        });
        if (upstream.ok) {
          const upJson = asRecord((await upstream.json()) as unknown);
          const ref = asString(upJson?.tripRef) ?? asString(upJson?.id);
          if (ref) tripRef = ref;
        }
      } catch {
        extra.upstreamFallback = true;
      }
    }
    const trips = Array.isArray(vState.trips) ? [...(vState.trips as unknown[]), { id: decoded.raw.id, tripRef, provider }] : [{ id: decoded.raw.id, tripRef, provider }];
    vState.trips = trips;
    extra.tripRef = tripRef;
    extra.glance = { activeCount: trips.length };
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
      try {
        const upstream = await fetch(`${options.groceryOrigin}/v1/orders`, {
          method: "POST",
          headers: { authorization: "Bearer emu-grocery-key", "content-type": "application/json", ...ns },
          body: JSON.stringify({
            householdId: hh.householdId,
            channel: "InstacartList",
            deliveryAddress,
            itemSkus,
          }),
        });
        if (upstream.ok) {
          const upJson = asRecord((await upstream.json()) as unknown);
          const ref = asString(upJson?.orderRef) ?? asString(upJson?.order_id) ?? asString(upJson?.id);
          if (ref) orderRef = ref;
        }
      } catch {
        extra.upstreamFallback = true;
      }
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
    const jobs = Array.isArray(vState.jobs) && vState.jobs.length > 0 ? vState.jobs : [{ jobId: asString(decoded.raw.jobId) ?? "job-1", status: "open" }];
    vState.jobs = jobs;
    extra.candidates = candidates;
    extra.glance = { openJobCount: jobs.length };
    return { extra };
  }
  if (vertical === "home-services" && decoded.action === "requestQuotes") {
    const jobId = asString(decoded.raw.jobId) ?? "job-1";
    const proId = asString(decoded.raw.proId) ?? `${(asString(decoded.raw.category) ?? "pro").toLowerCase()}-1`;
    const priceCents = typeof decoded.raw.priceCents === "number" ? decoded.raw.priceCents : 12000;
    const priceKind = asString(decoded.raw.priceKind) ?? "PriceRange";
    const priceHiCents = priceKind === "PriceRange" ? priceCents + 2500 : priceCents;
    const slot = typeof decoded.raw.slot === "number" ? decoded.raw.slot : 1;
    extra.candidates = [{ vendorId: proId, displayName: proId, category: asString(decoded.raw.category) ?? "Plumber", ratingTenths: 48 }];
    extra.call = { receipt: { callRef: `emu-quote-${jobId}`, poolDid: "+18005550100", attestation: "StirShakenA", brandedReason: "Home Service Quote Request" } };
    extra.quote = { proId, priceKind, priceCents, priceHiCents, slot };
  }
  return { extra };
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
      try {
        const dialRes = await fetch(`${options.telnyxOrigin}/v2/calls`, {
          method: "POST",
          headers: telnyxHeaders,
          body: JSON.stringify({
            connection_id: "conn-emu-1",
            from: body.poolDid,
            to: body.destinationRef,
            record: "none",
          }),
        });
        if (dialRes.ok) {
          const dialJson = asRecord((await dialRes.json()) as unknown);
          const dataRec = asRecord(dialJson?.data);
          const ccid = asString(dataRec?.call_control_id);
          if (ccid) callRef = ccid;
        }
      } catch {
        callRef = undefined;
      }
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
          try {
            const plaidRes = await fetch(`${options.checkbookPlaidOrigin}/v1/rolling-average`, {
              method: "POST",
              headers: { authorization: "Bearer emu-plaid-key", "content-type": "application/json", ...nsHeaders(ctx.namespace) },
              body: JSON.stringify({ householdId }),
            });
            if (plaidRes.ok) {
              const plaidJson = asRecord((await plaidRes.json()) as unknown);
              const avg = plaidJson?.rollingAverageCents ?? plaidJson?.rolling_average_cents;
              if (typeof avg === "number" && Number.isFinite(avg)) vState.rollingAvgCents = avg;
            }
          } catch {
            vState.rollingAvgCents = typeof vState.rollingAvgCents === "number" ? vState.rollingAvgCents : 14250;
          }
        }
        const rollingAvgCents = typeof vState.rollingAvgCents === "number" ? vState.rollingAvgCents : 14250;
        vState.rollingAvgCents = rollingAvgCents;
        reply(200, { householdId, vertical, rollingAvgCents, state: vState });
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
      vState.lastAction = decoded.action;
      vState.lastPayload = decoded.raw;
      const outcome = await buildConciergeVerticalExtra(vertical, decoded, vState, req.body, ctx);
      if (outcome.errorStatus !== undefined && outcome.errorBody !== undefined) {
        return auditedDeny(ctx, "Phi", `concierge.${vertical}.${decoded.action}.failed`, outcome.errorStatus, outcome.errorBody);
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.${vertical}.${decoded.action}`);
      reply(200, {
        householdId,
        vertical,
        action: decoded.action,
        state: vState,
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

export function handleCompanionAndPlatformRoutes(ctx: RouteContext): boolean {
  if (handlePlatformComplianceRoutes(ctx)) return true;
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.method === "POST" && req.pathname === "/api/product/enclave/companion/push-token") {
    if (session.actorRole === "ConciergeAgent") {
      return auditedDeny(ctx, "Auth", "companion.push_token.role_denied", 403, { error: "forbidden_actor" });
    }
    const body = parseBodyOrReject(ctx, decodeCompanionPushTokenBody);
    if (!body) return true;
    hh.pushTokens = [
      ...hh.pushTokens.filter((t) => !(t.memberId === session.memberId && t.platform === body.platform)),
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
      householdId,
      registered: true,
      deviceId: body.deviceId,
      platform: body.platform,
      memberId: session.memberId,
      auditSeq: record.seq,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/companion/pairing/lookup") {
    const code = asString(asRecord(req.body)?.code) ?? "";
    replyInviteLookup(code, ctx.state, reply);
    return true;
  }

  const companionPrefix = "/api/product/enclave/companion/";
  if (req.pathname.startsWith(companionPrefix)) {
    const area = req.pathname.slice(companionPrefix.length);
    if (!COMPANION_AREAS.has(area)) return false;
    const recordArea = hh.companion[area];
    if (!recordArea) return false;
    if (session.actorRole === "ConciergeAgent") {
      return auditedDeny(ctx, "Auth", `companion.${area}.role_denied`, 403, { error: "companion_sync_denied", area });
    }
    if (req.method === "GET") {
      if (area === "digest") {
        const seniorName =
          typeof recordArea.data.seniorName === "string" && recordArea.data.seniorName.trim().length > 0
            ? recordArea.data.seniorName
            : "Margaret Hill";
        const online = typeof recordArea.data.online === "boolean" ? recordArea.data.online : true;
        const batteryPct =
          typeof recordArea.data.batteryPct === "number" && Number.isFinite(recordArea.data.batteryPct)
            ? recordArea.data.batteryPct
            : 92;
        const enrichedData = { seniorName, online, batteryPct, ...recordArea.data };
        reply(200, { seniorName, online, batteryPct, householdId, area, revision: recordArea.revision, data: enrichedData });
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
      if (
        (session.actorRole === "CareHelper" || session.actorRole === "FamilyMember") &&
        CARE_HELPER_BLOCKED_COMPANION_AREAS.has(area)
      ) {
        return auditedDeny(ctx, "Auth", `companion.${area}.write.role_denied`, 403, {
          error: "forbidden_actor",
          area,
          actorRole: session.actorRole,
        });
      }
      const body = parseBodyOrReject(ctx, decodeCompanionSyncBody);
      if (!body) return true;
      if (body.expectedRevision !== undefined && body.expectedRevision !== recordArea.revision) {
        reply(409, {
          error: "companion_sync_conflict",
          area,
          expectedRevision: body.expectedRevision,
          currentRevision: recordArea.revision,
        });
        return true;
      }
      recordArea.revision += 1;
      recordArea.data = { ...recordArea.data, ...body.data };
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `companion.${area}.${body.action ?? "sync"}`);
      if (area === "media") {
        const mediaId =
          typeof recordArea.data.id === "string" && recordArea.data.id.trim().length > 0
            ? recordArea.data.id
            : `media-${String(record.seq)}`;
        const tabletReported = typeof recordArea.data.tabletReported === "boolean" ? recordArea.data.tabletReported : false;
        reply(200, { id: mediaId, tabletReported, householdId, area, revision: recordArea.revision, data: recordArea.data, auditSeq: record.seq });
        return true;
      }
      reply(200, { householdId, area, revision: recordArea.revision, data: recordArea.data, auditSeq: record.seq });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/reminders") {
    if (req.method === "GET") {
      reply(200, { householdId, revision: hh.remindersRevision, reminders: Object.values(hh.reminders) });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeRemindersBody);
      if (!body) return true;
      if (body.expectedRevision !== undefined && body.expectedRevision !== hh.remindersRevision) {
        return auditedDeny(ctx, "Phi", `reminders.${body.action}.conflict`, 409, {
          error: "reminders_conflict",
          expectedRevision: body.expectedRevision,
          currentRevision: hh.remindersRevision,
        });
      }
      if (body.action === "upsert") {
        hh.reminders[body.reminder.id] = { ...body.reminder };
      } else if (body.action === "complete") {
        const existing = hh.reminders[body.id];
        if (existing) hh.reminders[body.id] = { ...existing, done: true };
      } else if (body.action === "snooze") {
        const existing = hh.reminders[body.id];
        if (existing) hh.reminders[body.id] = { ...existing, snoozedUntilIso: body.snoozedUntilIso };
      } else if (body.action === "remove") {
        delete hh.reminders[body.id];
      } else {
        hh.reminders = {};
        for (const item of body.reminders) {
          hh.reminders[item.id] = { ...item };
        }
      }
      hh.remindersRevision += 1;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `reminders.${body.action}`);
      reply(200, {
        householdId,
        action: body.action,
        revision: hh.remindersRevision,
        reminders: Object.values(hh.reminders),
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}
