import { Option } from "effect";
import { asRecord, asString, type ParsedRequest } from "vibestack/emulate";
import { MEALME_DEFAULT_API_KEY } from "./mealme-seed.ts";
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
  decodeCompanionPushTokenBody,
  decodeCompanionSyncBody,
  decodeConciergeBillPayBody,
  decodeConciergeGroceryBody,
  decodeConciergeGroceryPaymentMethodBody,
  decodeConciergeGroceryQuoteBody,
  decodeConciergeGrocerySearchBody,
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
  hasRawCardPan,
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
    cases: Record<string, Record<string, unknown>>;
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
  groceryDeliveryPreferences: {
    deliveryAddress: string;
    dropoffPreference: string;
    deliveryNote: string;
    preferredGroceryStoreId: string;
    preferredMealStoreId: string;
    hasAccessCode: boolean;
  };
  groceryAccessCodeSealed: string;
  groceryPaymentMethods: Array<{
    readonly id: string;
    readonly brand: string;
    readonly last4: string;
    readonly expMonth?: number;
    readonly expYear?: number;
    readonly isDefault: boolean;
  }>;
  mealmeWebhookDedupeKeys: Record<string, boolean>;
  companion: Record<string, EnclaveCompanionAreaRecord>;
  pushTokens: EnclavePushTokenRecord[];
  reminders: Record<string, Record<string, unknown>>;
  remindersRevision: number;
  wellness: Record<string, unknown>;
  deviceHardening: Record<string, unknown>;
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
  readonly mealmeOrigin?: string;
  readonly mealmeWebhookSecret?: string;
  readonly checkbookPlaidOrigin?: string;
  readonly rxnormOpenfdaOrigin?: string;
  readonly googlePlacesOrigin?: string;
  readonly telnyxOrigin?: string;
  readonly livekitOrigin?: string;
  readonly livekitApiKey?: string;
  readonly livekitApiSecret?: string;
  readonly apnsOrigin?: string;
  readonly fcmOrigin?: string;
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
): Promise<{ readonly ok: true } | { readonly ok: false }> {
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
    const kmsRes = await fetch(kmsUrl, { method: "POST", headers: signed, body });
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
      const listRes = await fetch(listUrl, { method: "GET", headers: listHeaders });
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
      const delRes = await fetch(deleteUrl, { method: "POST", headers: deleteHeaders, body: deleteXml });
      if (!delRes.ok) return { ok: false };
    }
  }
  return { ok: true };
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
    const external = await runSigV4KmsAndS3Shred(hh, options);
    if (!external.ok) {
      reply(503, { error: "crypto_shred_unavailable" });
      return true;
    }
    hh.hdekStatus = "HdekDestroyed";
    hh.documents = {};
    hh.vaultEnvelopes = {};
    hh.conciergeTasks = {};
    hh.reminders = {};
    hh.remindersRevision = 0;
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

async function ensureLiveKitMetadata(hh: EnclaveHouseholdState, session: EnclaveSessionInfo, options: GraceEnclaveEmulatorOptions) {
  const livekit = await buildLiveKitMetadata(hh, session, options);
  if (livekit && options.livekitOrigin) {
    await fetch(new URL("/twirp/livekit.RoomService/CreateRoom", options.livekitOrigin), {
      method: "POST",
      headers: { "content-type": "application/json" },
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
          const livekit = await ensureLiveKitMetadata(hh, session, options);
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
      const livekit = await ensureLiveKitMetadata(hh, session, options);
      return replyCallingState(resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "calling.event", livekit);
    }
  }

  if (req.pathname === "/api/product/enclave/benefits") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "benefits.role_denied", 403, { error: "benefits_access_denied" });
    }
    const buildGlance = () => ({
      caseCount: Object.keys(hh.benefits.cases).length,
      factCount: Object.keys(hh.benefits.facts).length,
      mayQualifyCount: hh.benefits.catalogLoaded ? 1 : 0,
    });
    if (req.method === "GET") {
      reply(200, {
        connected: true,
        activeCases: Object.keys(hh.benefits.cases).length,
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
        hh.benefits.cases[body.caseId] = { caseId: body.caseId, programId: body.programId, phase: "Prepared" };
      } else if (body.action === "withdrawCase") {
        delete hh.benefits.cases[body.caseId];
      } else if (body.action === "observeDay") {
        hh.benefits.today = body.day;
      } else if (body.action === "syncEditorAccess") {
        hh.benefits.editorAccess = body.on;
      } else if (body.action === "markAlreadyHas" && !hh.benefits.alreadyHas.includes(body.programId)) {
        hh.benefits.alreadyHas.push(body.programId);
      } else if (body.action === "sayNotForMe" && !hh.benefits.notForMe.includes(body.programId)) {
        hh.benefits.notForMe.push(body.programId);
      }
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `benefits.${body.action}`);
      reply(200, {
        connected: true,
        activeCases: Object.keys(hh.benefits.cases).length,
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
  grocery: new Set([
    "confirmGroceryOrder",
    "observeStoreAccepted",
    "observeShopping",
    "recordSubstitutionRequest",
    "observeOnTheWay",
    "observeDelivered",
    "recordOrderRefund",
    "observeOrderCancelled",
    "failGrocerySubmission",
  ]),
  medications: new Set(["reportPharmacyResponse"]),
  "bill-pay": new Set(["confirmBillPayment"]),
  "home-services": new Set(["recordBookingResult", "recordCancelResult", "observeHomeProblem"]),
  "human-desk": new Set(["verifyAgentPosture", "grantJitTaskContext", "reassignTicket", "revokePosture"]),
};

const CONCIERGE_ONLY_VERTICAL_ACTIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  rides: new Set(["requoteRide", "markNoLongerFits", "advanceRideClock"]),
  grocery: new Set(["markUnobserved", "advanceDeliveryClock", "markOrderUncertain"]),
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

async function buildConciergeVerticalExtra(
  vertical: string,
  decoded: { readonly action: string; readonly raw: Record<string, unknown> },
  vState: Record<string, unknown>,
  reqBody: unknown,
  options: RouteContext["options"],
): Promise<Record<string, unknown>> {
  const extra: Record<string, unknown> = {};
  if (vertical === "rides" && decoded.action === "quoteRide") {
    extra.quote = decoded.raw;
    return extra;
  }
  if (vertical === "rides" && decoded.action === "bookRide") {
    const provider = asString(asRecord(reqBody)?.provider) ?? "UberHealth";
    const origin = provider === "LyftConcierge" ? options.lyftHealthcareOrigin : options.uberHealthOrigin;
    let tripRef = provider === "LyftConcierge" ? `lyft-trip-${asString(decoded.raw.id) ?? "1"}` : `uber-trip-${asString(decoded.raw.id) ?? "1"}`;
    if (origin) {
      try {
        const upstream = await fetch(`${origin}/v1/trips`, {
          method: "POST",
          headers: { authorization: "Bearer emu-ride-key", "content-type": "application/json" },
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
    return extra;
  }
  if (vertical === "home-services" && decoded.action === "searchGooglePlaces") {
    const categoryQuery = asString(decoded.raw.categoryQuery) ?? "plumber";
    let candidates: unknown[] = [];
    if (options.googlePlacesOrigin) {
      try {
        const upstream = await fetch(`${options.googlePlacesOrigin}/v1/places:searchText`, {
          method: "POST",
          headers: {
            "x-goog-api-key": "emu-places-key",
            "x-goog-fieldmask": "places.*",
            "content-type": "application/json",
          },
          body: JSON.stringify({ textQuery: categoryQuery }),
        });
        if (upstream.ok) {
          const upJson = asRecord((await upstream.json()) as unknown);
          if (Array.isArray(upJson?.places)) candidates = upJson.places as unknown[];
        }
      } catch {
        candidates = [];
      }
    }
    const jobs = Array.isArray(vState.jobs) && vState.jobs.length > 0 ? vState.jobs : [{ jobId: asString(decoded.raw.jobId) ?? "job-1", status: "open" }];
    vState.jobs = jobs;
    extra.candidates = candidates;
    extra.glance = { openJobCount: jobs.length };
    return extra;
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
  return extra;
}

async function proxyMealMeGet(origin: string, pathname: string, params: URLSearchParams): Promise<Record<string, unknown> | undefined> {
  try {
    const url = new URL(pathname, origin);
    url.search = params.toString();
    const res = await fetch(url, { headers: { "Id-Token": MEALME_DEFAULT_API_KEY } });
    if (!res.ok) return undefined;
    return asRecord((await res.json()) as unknown) ?? undefined;
  } catch {
    return undefined;
  }
}

async function handleConciergeGroceryEmulatorRoutes(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;

  if (req.pathname === "/api/product/enclave/concierge/grocery/payment-methods") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "concierge.grocery.payment_methods.role_denied", 403, { error: "concierge_grocery_denied" });
    }
    if (req.method === "GET") {
      reply(200, { householdId, paymentMethods: hh.groceryPaymentMethods });
      return true;
    }
    if (req.method === "POST") {
      if (session.actorRole === "ConciergeAgent") {
        return auditedDeny(ctx, "Phi", "concierge.grocery.payment_methods.write.role_denied", 403, { error: "concierge_grocery_denied" });
      }
      if (hasRawCardPan(req.body) || findForbiddenVaultPlaintextKeys(req.body).length > 0) {
        return auditedDeny(ctx, "Phi", "concierge.grocery.payment_methods.raw_pan_rejected", 400, {
          error: "raw_pan_rejected",
        });
      }
      const body = parseBodyOrReject(ctx, decodeConciergeGroceryPaymentMethodBody);
      if (!body) return true;
      const shouldDefault = body.setDefault === true || hh.groceryPaymentMethods.length === 0;
      const updated = hh.groceryPaymentMethods
        .filter((pm) => pm.id !== body.paymentMethodId)
        .map((pm) => (shouldDefault ? { ...pm, isDefault: false } : pm));
      updated.unshift({
        id: body.paymentMethodId,
        brand: body.brand,
        last4: body.last4,
        ...(body.expMonth === undefined ? {} : { expMonth: body.expMonth }),
        ...(body.expYear === undefined ? {} : { expYear: body.expYear }),
        isDefault: shouldDefault,
      });
      hh.groceryPaymentMethods = updated;
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "concierge.grocery.payment_methods.saved");
      reply(200, { householdId, paymentMethods: hh.groceryPaymentMethods, auditSeq: record.seq });
      return true;
    }
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/grocery/search") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "concierge.grocery.search.role_denied", 403, { error: "concierge_grocery_denied" });
    }
    const body = parseBodyOrReject(ctx, decodeConciergeGrocerySearchBody);
    if (!body) return true;
    if (detectPhiLeak(JSON.stringify(body))) {
      return auditedDeny(ctx, "Phi", `concierge.grocery.search.${body.op}.phi_blocked`, 422, {
        error: "concierge_grocery_phi_blocked",
        decision: "BlockedPhiDetected",
      });
    }
    const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.grocery.search.${body.op}`);
    const origin = ctx.options.mealmeOrigin;
    const lat = ("latitude" in body && body.latitude !== undefined) ? body.latitude : 39.1031;
    const lon = ("longitude" in body && body.longitude !== undefined) ? body.longitude : -84.512;
    if (body.op === "stores") {
      let stores: unknown[] = [];
      let nextPage: unknown;
      if (origin) {
        const params = new URLSearchParams({
          latitude: String(lat),
          longitude: String(lon),
          fetch_quotes: "true",
          default_quote: "true",
          user_street_num: "742",
          user_street_name: "Oak Street",
          user_city: "Oakridge",
          user_state: "OH",
          user_zipcode: "45202",
          user_country: "US",
        });
        if (body.query !== undefined) params.set("query", body.query);
        if (body.storeType !== undefined) params.set("store_type", body.storeType);
        if (body.pickup !== undefined) params.set("pickup", String(body.pickup));
        if (body.open !== undefined) params.set("open", String(body.open));
        if (body.sort !== undefined) params.set("sort", body.sort);
        if (body.maximumMiles !== undefined) params.set("maximum_miles", String(body.maximumMiles));
        const up = await proxyMealMeGet(origin, "/search/store/v3", params);
        if (Array.isArray(up?.stores)) stores = up.stores as unknown[];
        if (up?.next_page !== undefined) nextPage = up.next_page;
      }
      reply(200, { householdId, op: "stores", stores, ...(nextPage === undefined ? {} : { nextPage }), auditSeq: record.seq });
      return true;
    }
    if (body.op === "recommend") {
      let carts: unknown[] = [];
      if (origin) {
        const params = new URLSearchParams({
          query: JSON.stringify(body.items),
          user_latitude: String(lat),
          user_longitude: String(lon),
          pickup: String(body.pickup ?? false),
          store_type: body.storeType ?? "grocery",
        });
        const up = await proxyMealMeGet(origin, "/search/cart", params);
        if (Array.isArray(up?.carts)) carts = up.carts as unknown[];
      }
      const firstCart = asRecord(carts[0]);
      const firstStore = asRecord(firstCart?.store);
      const recommended = firstStore
        ? {
            storeId: asString(firstStore._id) ?? "",
            menuId: asString(firstStore.menu_id) ?? "",
            storeName: asString(firstStore.name) ?? "",
            grandTotalCents: typeof firstCart?.grand_total === "number" ? firstCart.grand_total : 0,
          }
        : null;
      reply(200, {
        householdId,
        op: "recommend",
        recommendation: {
          recommended,
          alternatives: carts.slice(1),
          explanation: recommended
            ? `Recommended ${recommended.storeName} based on live MealMe emulator availability.`
            : "No stores matched in emulator.",
        },
        carts,
        auditSeq: record.seq,
      });
      return true;
    }
    if (body.op === "inventory") {
      let menuId = body.menuId ?? body.storeId;
      let categories: unknown[] = [];
      let quote: unknown;
      if (origin) {
        const params = new URLSearchParams({
          store_id: body.storeId,
          include_quote: String(body.includeQuote ?? true),
        });
        if (body.menuId !== undefined && body.menuId.trim().length > 0) params.set("menu_id", body.menuId);
        if (body.subcategoryId !== undefined) params.set("subcategory_id", body.subcategoryId);
        if (body.pickup !== undefined) params.set("pickup", String(body.pickup));
        if (body.page !== undefined) params.set("page", String(body.page));
        const up = await proxyMealMeGet(origin, "/details/inventory/v4", params);
        if (typeof up?.menu_id === "string" && up.menu_id.length > 0) menuId = up.menu_id;
        if (Array.isArray(up?.categories)) categories = up.categories as unknown[];
        if (up?.quote !== undefined) quote = up.quote;
      }
      reply(200, { householdId, op: "inventory", menuId, ...(quote === undefined ? {} : { quote }), categories, auditSeq: record.seq });
      return true;
    }
    let products: unknown[] = [];
    if (origin) {
      const params = new URLSearchParams({
        user_latitude: String(lat),
        user_longitude: String(lon),
        fetch_quotes: "true",
      });
      if (body.query !== undefined) params.set("query", body.query);
      if (body.storeName !== undefined) params.set("store_name", body.storeName);
      if (body.menuId !== undefined && body.menuId.trim().length > 0) params.set("menu_id", body.menuId);
      if (body.productId !== undefined) params.set("product_id", body.productId);
      if (body.pickup !== undefined) params.set("pickup", String(body.pickup));
      if (body.page !== undefined) params.set("page", String(body.page));
      const up = await proxyMealMeGet(origin, "/search/product/v4", params);
      if (Array.isArray(up?.products)) products = up.products as unknown[];
    }
    reply(200, { householdId, op: "products", products, auditSeq: record.seq });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/grocery/quote") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "concierge.grocery.quote.role_denied", 403, { error: "concierge_grocery_denied" });
    }
    const body = parseBodyOrReject(ctx, decodeConciergeGroceryQuoteBody);
    if (!body) return true;
    if (detectPhiLeak(JSON.stringify(body))) {
      return auditedDeny(ctx, "Phi", "concierge.grocery.quote.phi_blocked", 422, {
        error: "concierge_grocery_phi_blocked",
        decision: "BlockedPhiDetected",
      });
    }
    const orderId = body.orderId ?? `emu-mm-${String(hh.audit.length + 1)}`;
    const mealmeOrderId = body.mealmeOrderId ?? `mm-ord-${orderId}`;
    const subtotalCents = body.items.reduce((sum, i) => sum + (i.unitPriceCents ?? 499) * i.quantity, 0);
    const deliveryFeeCents = body.fulfillmentMode === "Pickup" ? 0 : 499;
    const serviceFeeCents = Math.round(subtotalCents * 0.05);
    const smallOrderFeeCents = 0;
    const taxCents = Math.round(subtotalCents * 0.08);
    const tipCents = body.fulfillmentMode === "Pickup" ? 0 : (body.tipCents ?? 0);
    const promoDiscountCents = 0;
    const estWeightBufferCents = 0;
    const totalCents = subtotalCents + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + taxCents + tipCents - promoDiscountCents;
    const quoteHash = `qh-${sha256Hex(`${orderId}:${body.storeId}:${String(totalCents)}`).slice(0, 16)}`;
    const quoteExpiresAt = 10;
    const quote = {
      subtotalCents,
      deliveryFeeCents,
      serviceFeeCents,
      smallOrderFeeCents,
      taxCents,
      tipCents,
      promoDiscountCents,
      estWeightBufferCents,
      totalCents,
      preAuthHoldCents: totalCents + estWeightBufferCents,
      minimumOrderCents: 0,
      minimumMet: true,
      deliveryTimeMin: 30,
      deliveryTimeMax: 45,
      scheduledSlots: [],
    };
    const groceryState = hh.conciergeVerticals.grocery;
    const rawOrders = Array.isArray(groceryState?.orders) ? [...(groceryState.orders as Record<string, unknown>[])] : [];
    const existingIdx = rawOrders.findIndex((o) => o.id === orderId);
    const prevOrder = existingIdx >= 0 ? rawOrders[existingIdx] : undefined;
    const prevRev = typeof prevOrder?.revision === "number" ? prevOrder.revision : 1;
    const rev = prevRev + 1;
    const nextOrder: Record<string, unknown> = {
      ...(prevOrder ?? {}),
      id: orderId,
      kind: body.kind,
      channel: body.kind === "Meals" ? "MealMeMeals" : "MealMeGrocery",
      storeId: body.storeId,
      fulfillmentMode: body.fulfillmentMode,
      itemCount: body.items.reduce((sum, i) => sum + i.quantity, 0),
      ...quote,
      quoteHash,
      quoteExpiresAt,
      mealmeOrderId,
      revision: rev,
      phase: "Quoted",
    };
    if (existingIdx >= 0) {
      rawOrders[existingIdx] = nextOrder;
    } else {
      rawOrders.push(nextOrder);
    }
    if (groceryState) {
      groceryState.orders = rawOrders;
    }
    const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "concierge.grocery.quote");
    reply(200, {
      householdId,
      state: hh.conciergeVerticals.grocery,
      orderId,
      mealmeOrderId,
      rev,
      quoteHash,
      quoteExpiresAt,
      quote,
      auditSeq: record.seq,
    });
    return true;
  }

  return false;
}

export async function handleConciergeRoutes(ctx: RouteContext): Promise<boolean> {
  const { req, hh, session, options, reply } = ctx;
  const { householdId } = hh;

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

  if (req.pathname === "/api/product/enclave/concierge/voice") {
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
    if (req.method === "POST") {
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
      hh.conciergeVoice = {
        ...hh.conciergeVoice,
        phase: voicePhaseMap[body.action] ?? "CallIdle",
        ...(body.action === "dial" ? { callRef: `emu-call-${String(hh.conciergeVoiceHistory.length + 1)}`, brandedReason: body.brandedReason, brandedActive: true } : {}),
        ...(body.action === "disclose" ? { openingDisclosurePlayed: true } : {}),
        ...(body.action === "consent" ? { consent: body.consentChoice } : {}),
        ...(body.action === "advanceHoldTick" ? { holdMinutes: prevHold + body.minutes } : {}),
        ...(body.action === "bridgeWarmConference" ? { conferenceBridged: true } : {}),
        ...(body.action === "voicemail" ? { voicemailLeft: true, voicemailMessage: body.callbackDisplay } : {}),
      };
      if (body.action === "dial") hh.conciergeVoiceHistory.unshift({ callSeq: hh.conciergeVoiceHistory.length + 1, callRef: hh.conciergeVoice.callRef, state: { ...hh.conciergeVoice } });
      const { record } = appendAudit(hh, "VoiceCall", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.voice.${body.action}`);
      reply(200, { householdId, action: body.action, state: hh.conciergeVoice, auditSeq: record.seq });
      return true;
    }
  }

  if (await handleConciergeGroceryEmulatorRoutes(ctx)) {
    return true;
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
      if (vertical === "grocery") {
        reply(200, {
          householdId,
          vertical,
          state: vState,
          deliveryPreferences: hh.groceryDeliveryPreferences,
          paymentMethods: hh.groceryPaymentMethods,
        });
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
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `concierge.${vertical}.${decoded.action}`);
      const extra = await buildConciergeVerticalExtra(vertical, decoded, vState, req.body, options);
      reply(200, {
        householdId,
        vertical,
        action: decoded.action,
        state: vState,
        result: { ok: true, ...extra },
        ...extra,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}

function handleCompanionAreaSyncRoute(ctx: RouteContext): boolean {
  const { req, hh, session, reply } = ctx;
  const { householdId } = hh;
  const companionPrefix = "/api/product/enclave/companion/";
  if (!req.pathname.startsWith(companionPrefix)) return false;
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
      reply(200, { seniorName, online, batteryPct, householdId, area, revision: recordArea.revision, data: recordArea.data });
      return true;
    }
    if (area === "services") {
      reply(200, {
        householdId,
        area,
        revision: recordArea.revision,
        data: recordArea.data,
        deliveryPreferences: hh.groceryDeliveryPreferences,
      });
      return true;
    }
    reply(200, { householdId, area, revision: recordArea.revision, data: recordArea.data });
    return true;
  }
  if (req.method === "POST") {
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
    if (area === "services" && (body.action === "saveDeliveryPreferences" || "accessCode" in body.data || "deliveryAddress" in body.data)) {
      const sanitized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(body.data)) {
        if (k === "accessCode") continue;
        sanitized[k] = v;
      }
      if (typeof body.data.accessCode === "string") {
        hh.groceryAccessCodeSealed = body.data.accessCode.trim();
      }
      hh.groceryDeliveryPreferences = {
        deliveryAddress: typeof body.data.deliveryAddress === "string" ? body.data.deliveryAddress : hh.groceryDeliveryPreferences.deliveryAddress,
        dropoffPreference: typeof body.data.dropoffPreference === "string" ? body.data.dropoffPreference : hh.groceryDeliveryPreferences.dropoffPreference,
        deliveryNote: typeof body.data.deliveryNote === "string" ? body.data.deliveryNote : hh.groceryDeliveryPreferences.deliveryNote,
        preferredGroceryStoreId: typeof body.data.preferredGroceryStoreId === "string" ? body.data.preferredGroceryStoreId : hh.groceryDeliveryPreferences.preferredGroceryStoreId,
        preferredMealStoreId: typeof body.data.preferredMealStoreId === "string" ? body.data.preferredMealStoreId : hh.groceryDeliveryPreferences.preferredMealStoreId,
        hasAccessCode: hh.groceryAccessCodeSealed.length > 0,
      };
      recordArea.data = { ...recordArea.data, ...sanitized, hasAccessCode: hh.groceryDeliveryPreferences.hasAccessCode };
    } else {
      recordArea.data = { ...recordArea.data, ...body.data };
    }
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
    reply(200, {
      householdId,
      area,
      revision: recordArea.revision,
      data: recordArea.data,
      ...(area === "services" ? { deliveryPreferences: hh.groceryDeliveryPreferences } : {}),
      auditSeq: record.seq,
    });
    return true;
  }
  return false;
}

export function handleCompanionAndPlatformRoutes(ctx: RouteContext): boolean {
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
        ...(body.deviceId ? { deviceId: body.deviceId } : {}),
        voip: body.voip === true,
      },
    ];
    const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", "companion.push_token.registered");
    reply(201, { householdId, registered: true, platform: body.platform, memberId: session.memberId, auditSeq: record.seq });
    return true;
  }

  if (handleCompanionAreaSyncRoute(ctx)) {
    return true;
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

  if (req.pathname === "/api/product/enclave/wellness") {
    if (req.method === "GET") {
      reply(200, { householdId, state: hh.wellness });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeWellnessBody);
      if (!body) return true;
      hh.wellness = { ...hh.wellness, lastAction: body.action, ...body };
      const { record } = appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `wellness.${body.action}`);
      reply(200, { householdId, action: body.action, state: hh.wellness, auditSeq: record.seq });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/device/hardening") {
    if (req.method === "GET") {
      reply(200, { householdId, deviceId: req.query.deviceId ?? "primary-tablet", state: hh.deviceHardening });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeDeviceHardeningBody);
      if (!body) return true;
      const enrolled = body.action === "enroll" ? true : hh.deviceHardening.enrolled;
      hh.deviceHardening = { ...hh.deviceHardening, enrolled, lastAction: body.action, ...body };
      const { record } = appendAudit(hh, "Auth", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", `device.hardening.${body.action}`);
      reply(200, {
        householdId,
        deviceId: body.deviceId ?? "primary-tablet",
        action: body.action,
        state: hh.deviceHardening,
        auditSeq: record.seq,
      });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/compliance/b2b-questionnaire") {
    if (session.actorRole === "FamilyMember" || session.actorRole === "CareHelper") {
      return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.role_denied", 403, { error: "forbidden_actor" });
    }
    if (req.method === "GET") {
      if (req.query.scored === "true" || req.query.requestedScored === "true") {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.scoring_forbidden", 422, {
          error: "non_samd_b2b_scoring_forbidden",
        });
      }
      reply(200, {
        householdId,
        channel: "B2bClinicianProgram",
        scored: false,
        rawCaptureOnly: true,
        exports: hh.b2bQuestionnaires,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = parseBodyOrReject(ctx, decodeB2bQuestionnaireBody);
      if (!body) return true;
      if (body.action === "setChannel") {
        const { record } = appendAudit(hh, "Auth", "AllowAudit", "AuditEnclaveService", `compliance.b2b_channel.${body.channel}`);
        reply(200, {
          householdId,
          channel: body.channel,
          b2bEnrolled: body.channel === "B2bClinicianProgram",
          auditSeq: record.seq,
        });
        return true;
      }
      if (body.requestedScored === true) {
        return auditedDeny(ctx, "Phi", "compliance.b2b_questionnaire.scoring_forbidden", 422, {
          error: "non_samd_b2b_scoring_forbidden",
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
        auditSeq: record.seq,
      });
      return true;
    }
  }

  return false;
}
