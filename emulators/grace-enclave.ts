import { randomBytes } from "node:crypto";
import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import {
  appendAudit,
  AUDIT_CATEGORIES,
  AUDIT_RESULT_KINDS,
  auditActorForRole,
  createEmptyCompanionAreas,
  createInitialEnclaveState,
  createSeededHousehold,
  defaultVoiceSnapshot,
  detectPhiLeak,
  findForbiddenVaultKey,
  GENESIS_AUDIT_HASH_HEX,
  KNOWN_CLOUD_ENDPOINTS,
  MIN_WORM_RETENTION_DAYS,
  projectForZoneTwo,
  RECOVERY_DELAY_HOURS,
  scanForLeakedSecrets,
  sha256Hex,
  verifyAuditChainRecords,
  verifyAuditPageRecords,
  ZONE_ONE_BAA_ENDPOINTS,
  ZONE_ONE_BAA_SET,
  type AccessLevel,
  type AlertConcern,
  type AuditCategory,
  type AuditResultKind,
  type CarePlanMode,
  type DocCategory,
  type DocVisibilityScope,
  type EnclaveActorRole,
  type EnclaveDocumentRecord,
  type EnclaveHouseholdState,
  type EnclaveSessionInfo,
  type GraceEnclaveEmulatorOptions,
  type GraceEnclaveEmulatorState,
  type HazardKind,
  type VaultMode,
  type ZoneTwoVendor,
} from "./grace-enclave-state.ts";
import { handleConciergeVerticalRoute } from "./grace-enclave-verticals.ts";

export type {
  EnclaveAuditEntry,
  EnclaveCompanionAreaRecord,
  EnclaveDocumentRecord,
  EnclaveHouseholdState,
  GraceEnclaveEmulatorOptions,
  GraceEnclaveEmulatorState,
} from "./grace-enclave-state.ts";

type ReplyFn = (status: number, body: unknown) => void;

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cache-control": "private, no-store",
};

const ENCLAVE_SESSION_TOKEN_PATTERN = /^eliza_session_[A-Za-z0-9_-]{43}$/;
const SESSION_COOKIE_PREFIXES = ["__Host-eliza-session=", "eliza-session="] as const;
const COMPANION_AREAS = new Set(["digest", "calendar", "services", "notifications", "pairing", "media"]);
const CARE_PLANS = new Set<CarePlanMode>(["Independent", "Collaborative", "ManagedMemorySupport"]);
const VAULT_MODES = new Set<VaultMode>(["SeniorFull", "SeniorAutofillOnly"]);
const ACCESS_LEVELS = new Set<AccessLevel>(["CallOnly", "SeeScreen", "HelpOnScreen"]);
const HAZARD_KINDS = new Set<HazardKind>(["GasSmell", "WaterWontStop", "SmokeOrSparks"]);
const ALERT_CONCERNS = new Set<AlertConcern>(["HomeProblem", "HelpAsked"]);
const ACTOR_ROLES = new Set<EnclaveActorRole>([
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "FamilyMember",
  "CareHelper",
  "ConciergeAgent",
]);
const DOC_CATEGORIES = new Set<DocCategory>([
  "InsuranceCard",
  "MedicationSchedule",
  "CareProviderContact",
  "LegalDirective",
  "HomeTroubleshootingGuide",
  "CareRoutineAndLifeStory",
  "CallAndServiceHistory",
  "GeneralDocument",
]);
const DOC_VISIBILITIES = new Set<DocVisibilityScope>(["SeniorAndCaregiver", "CaregiverOnly"]);
const ZONE_TWO_VENDORS = new Set<ZoneTwoVendor>([
  "StripeVendor",
  "PlaidVendor",
  "InstacartVendor",
  "UberGuestVendor",
  "GooglePlacesVendor",
  "ApnsFcmVendor",
]);
const HEX_EVEN_PATTERN = /^(?:[0-9a-f]{2})+$/i;
const HEX_32_BYTES = /^[0-9a-f]{64}$/i;
const MAX_AUDIT_PAGE = 1000;

function extractCookieSessionToken(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(";").map((part) => part.trim());
  for (const prefix of SESSION_COOKIE_PREFIXES) {
    const matches = parts.filter((part) => part.startsWith(prefix));
    if (matches.length === 0) continue;
    if (matches.length !== 1) return undefined;
    const value = matches[0]?.slice(prefix.length) ?? "";
    return ENCLAVE_SESSION_TOKEN_PATTERN.test(value) ? value : undefined;
  }
  return undefined;
}

function extractSessionToken(req: ParsedRequest): string | undefined {
  const bearer = bearerToken(req.headers);
  if (bearer) return bearer;
  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : undefined;
  return extractCookieSessionToken(cookieHeader);
}

function buildCorsHeaders(
  req: ParsedRequest,
  allowedOrigins: ReadonlySet<string> | undefined,
): { readonly foreign: boolean; readonly headers: Record<string, string> } {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  const foreign = origin !== undefined && allowedOrigins !== undefined && !allowedOrigins.has(origin);
  const headers: Record<string, string> = {
    vary: "Origin",
    ...SECURITY_HEADERS,
  };
  if (origin !== undefined && !foreign) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-credentials"] = "true";
  }
  if (req.method === "OPTIONS") {
    headers["access-control-allow-methods"] = "GET, POST, DELETE, OPTIONS";
    headers["access-control-allow-headers"] = "Authorization, Content-Type, Idempotency-Key, X-Request-Id";
  }
  return { foreign, headers };
}

function getOrCreateHousehold(state: GraceEnclaveEmulatorState, householdId: string): EnclaveHouseholdState {
  const existing = state.households[householdId];
  if (existing) return existing;
  const created = createSeededHousehold(householdId, state.invitesByTokenHash, true);
  state.households[householdId] = created;
  return created;
}

async function resolveSession(
  token: string | undefined,
  namespace: string | undefined,
  options: GraceEnclaveEmulatorOptions,
): Promise<EnclaveSessionInfo | undefined> {
  if (!token) return undefined;
  const staticUser = options.allowedStaticTokens?.[token];
  if (staticUser) {
    return { accountId: staticUser.id, email: staticUser.email, role: staticUser.role ?? "SeniorOwner" };
  }
  if (options.graceCloudOrigin) {
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: "application/json" };
    if (namespace) headers["x-vibestack-namespace"] = namespace;
    const res = await fetch(`${options.graceCloudOrigin}/api/v1/user`, { headers });
    if (!res.ok) return undefined;
    const raw = (await res.json()) as unknown;
    const rec = asRecord(raw);
    const dataRec = asRecord(rec?.data);
    const userRec = asRecord(rec?.user);
    const id = asString(dataRec?.id) ?? asString(userRec?.id) ?? asString(rec?.accountId) ?? asString(rec?.id);
    const email = asString(dataRec?.email) ?? asString(userRec?.email) ?? asString(rec?.email) ?? "senior@example.invalid";
    if (!id) return undefined;
    return { accountId: id, email, role: "SeniorOwner" };
  }
  if (!ENCLAVE_SESSION_TOKEN_PATTERN.test(token)) return undefined;
  return { accountId: `hh-${sha256Hex(token).slice(0, 12)}`, email: "margaret@example.invalid", role: "SeniorOwner" };
}

function handleAuditGet(req: ParsedRequest, hh: EnclaveHouseholdState, reply: ReplyFn): void {
  const expectedRoot = req.query.expectedRoot;
  const afterRaw = req.query.afterSeq;
  const limitRaw = req.query.limit;
  const hasPagination = afterRaw !== undefined || limitRaw !== undefined;
  if (hasPagination && expectedRoot !== undefined) {
    reply(400, { error: "expected_root_not_supported_with_pagination" });
    return;
  }
  const latestBatch = hh.merkleBatches.at(-1) ?? null;
  if (hasPagination) {
    const afterSeq = afterRaw === undefined ? 0 : Number(afterRaw);
    const limit = limitRaw === undefined ? MAX_AUDIT_PAGE : Number(limitRaw);
    if (!Number.isSafeInteger(afterSeq) || afterSeq < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > MAX_AUDIT_PAGE) {
      reply(400, { error: "invalid_audit_page" });
      return;
    }
    const anchorRecord = afterSeq === 0 ? undefined : hh.audit.find((r) => r.seq === afterSeq);
    if (afterSeq > 0 && !anchorRecord) {
      reply(400, { error: "invalid_audit_page" });
      return;
    }
    const anchorHashHex = anchorRecord?.entryHashHex ?? GENESIS_AUDIT_HASH_HEX;
    const pageRecords = hh.audit.filter((r) => r.seq > afterSeq).slice(0, limit);
    const pageVerification = verifyAuditPageRecords(anchorHashHex, afterSeq, pageRecords);
    const last = pageRecords.at(-1);
    reply(pageVerification.ok ? 200 : 409, {
      householdId: hh.householdId,
      verification: pageVerification,
      retentionMinDays: hh.retentionDays,
      latestBatch,
      records: pageRecords,
      page: {
        afterSeq,
        limit,
        nextAfterSeq: pageRecords.length === limit && last !== undefined ? last.seq : null,
      },
    });
    return;
  }
  const verification = verifyAuditChainRecords(hh.audit, expectedRoot);
  reply(verification.ok ? 200 : 409, {
    householdId: hh.householdId,
    verification,
    retentionMinDays: hh.retentionDays,
    latestBatch,
    records: hh.audit,
  });
}

function buildAuditStateSummary(hh: EnclaveHouseholdState, lastSeq: number): Record<string, unknown> {
  return {
    lastSeq,
    sealedSeq: hh.merkleBatches.at(-1)?.toSeq ?? 0,
    merkleRoots: hh.merkleBatches.map((b) => b.merkleRootHex),
    retentionDays: hh.retentionDays,
    ephemeralRaw: 0,
  };
}

function rejectForbiddenVaultKey(
  hh: EnclaveHouseholdState,
  body: Record<string, unknown>,
  category: AuditCategory,
  actionCode: string,
  reply: ReplyFn,
): boolean {
  const forbidden = findForbiddenVaultKey(body);
  if (!forbidden) return false;
  const audit = appendAudit(hh, { category, resultKind: "DenyAudit", actor: "AuditEnclaveService", actionCode });
  reply(400, { stored: false, error: "plaintext_secret_rejected", key: forbidden, auditSeq: audit.record.seq });
  return true;
}

function handleAuditPost(req: ParsedRequest, hh: EnclaveHouseholdState, session: EnclaveSessionInfo, reply: ReplyFn): void {
  const body = asRecord(req.body) ?? {};
  if (body.action === "extendRetention") {
    const targetDays = asNumber(body.targetDays);
    if (targetDays === undefined || !Number.isInteger(targetDays) || targetDays < 1) {
      reply(400, { error: "invalid_request_body" });
      return;
    }
    if (targetDays < hh.retentionDays || targetDays < MIN_WORM_RETENTION_DAYS) {
      appendAudit(hh, {
        category: "Auth",
        resultKind: "DenyAudit",
        actor: "AuditEnclaveService",
        actionCode: "audit.extend_retention.rejected",
      });
      reply(403, { error: "audit_retention_rejected", minRetentionDays: MIN_WORM_RETENTION_DAYS });
      return;
    }
    hh.retentionDays = targetDays;
    const audit = appendAudit(hh, {
      category: "Auth",
      resultKind: "AllowAudit",
      actor: auditActorForRole(session.role),
      actionCode: "audit.retention.extended",
    });
    reply(200, {
      householdId: hh.householdId,
      action: "extendRetention",
      retentionDays: hh.retentionDays,
      state: buildAuditStateSummary(hh, audit.record.seq),
      auditSeq: audit.record.seq,
    });
    return;
  }
  const category = asString(body.category) as AuditCategory | undefined;
  const resultKind = asString(body.resultKind) as AuditResultKind | undefined;
  const actionCode = asString(body.actionCode)?.trim();
  if (!category || !AUDIT_CATEGORIES.has(category) || !resultKind || !AUDIT_RESULT_KINDS.has(resultKind) || !actionCode) {
    reply(400, { error: "invalid_audit_payload" });
    return;
  }
  const outcome = appendAudit(hh, {
    category,
    resultKind,
    actor: auditActorForRole(session.role),
    actionCode,
    sealBatch: body.sealBatch === true,
  });
  reply(201, {
    householdId: hh.householdId,
    record: outcome.record,
    state: buildAuditStateSummary(hh, outcome.record.seq),
    ...(outcome.merkleBatch ? { merkleBatch: outcome.merkleBatch } : {}),
  });
}

async function handlePrivacyShredRoute(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<void> {
  const { householdId } = hh;
  const body = asRecord(req.body) ?? {};
  const confirmHouseholdId = asString(body.confirmHouseholdId);
  if (confirmHouseholdId !== undefined && confirmHouseholdId !== householdId) {
    const audit = appendAudit(hh, {
      category: "Phi",
      resultKind: "DenyAudit",
      actor: "AuditEnclaveService",
      actionCode: "privacy.hdek.crypto_shred_household_mismatch",
    });
    reply(403, { error: "privacy_shred_household_mismatch", auditSeq: audit.record.seq });
    return;
  }
  if (options.kmsEndpointUrl) {
    const kmsHeaders: Record<string, string> = {
      "content-type": "application/x-amz-json-1.1",
      "x-amz-target": "TrentService.ScheduleKeyDeletion",
    };
    if (options.kmsApiKey) kmsHeaders.authorization = `Bearer ${options.kmsApiKey}`;
    const kmsRes = await fetch(new URL("/", options.kmsEndpointUrl), {
      method: "POST",
      headers: kmsHeaders,
      body: JSON.stringify({ KeyId: hh.kmsKeyArn, PendingWindowInDays: 7, householdId }),
    });
    if (!kmsRes.ok) {
      reply(503, { error: "crypto_shred_unavailable" });
      return;
    }
  }
  if (options.s3EndpointUrl) {
    const bucket = options.s3PhiBucket ?? "grace-phi-enclave";
    const s3Headers: Record<string, string> = {};
    if (options.s3ApiKey) s3Headers.authorization = `Bearer ${options.s3ApiKey}`;
    const s3Res = await fetch(
      new URL(`/${encodeURIComponent(bucket)}/households/${encodeURIComponent(householdId)}`, options.s3EndpointUrl),
      { method: "DELETE", headers: s3Headers },
    );
    if (!s3Res.ok) {
      reply(503, { error: "crypto_shred_unavailable" });
      return;
    }
  }
  hh.hdekStatus = "HdekDestroyed";
  hh.documents = {};
  hh.vaultEnvelopes = {};
  hh.vaultRecovery = {
    escrowed: false,
    recoveryPhase: "RecoveryIdle",
    recoveryElapsedHours: 0,
    vetoCount: 0,
    enclaveShareCiphertextHex: null,
    enclaveShareCommitmentHex: null,
    executorShareCommitmentHex: null,
  };
  hh.conciergeTasks = {};
  hh.conciergeVoice = { currentCall: defaultVoiceSnapshot(), callSeq: null, callRef: null, history: [] };
  hh.conciergeVerticals = {
    rides: { rides: {} },
    grocery: { carts: {} },
    medications: { medicines: {}, labels: {} },
    "bill-pay": { payments: [] },
    "home-services": { jobs: {}, candidates: [] },
    "human-desk": {},
  };
  hh.companion = createEmptyCompanionAreas();
  hh.calling = { phase: "Idle", activeCall: null, screenShare: "Off", missedCount: 0 };
  hh.benefits = { facts: {}, cases: [], alreadyHas: [], notForMe: [], catalogLoaded: false, editorAccess: false, today: 0 };
  hh.circle.members = {};
  const audit = appendAudit(hh, {
    category: "Phi",
    resultKind: "AllowAudit",
    actor: "AuditEnclaveService",
    actionCode: "privacy.hdek.crypto_shred",
    sealBatch: true,
  });
  reply(200, {
    householdId,
    hdekStatus: "HdekDestroyed",
    activePhiStored: false,
    backupsRecoverable: false,
    identityMapPurged: true,
    wormRetentionDays: hh.retentionDays,
    wormAuditPreserved: true,
    externalShred: {
      kmsScheduledDeletion: true,
      s3ObjectsPurged: true,
      kmsKeyArn: hh.kmsKeyArn,
    },
    auditRecord: audit.record,
    ...(audit.merkleBatch ? { merkleBatch: audit.merkleBatch } : {}),
  });
}

async function handleCoreAndPrivacyRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<boolean> {
  const { householdId } = hh;
  if (req.method === "POST" && req.pathname === "/api/product/enclave/audit") {
    handleAuditPost(req, hh, session, reply);
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/phi/route") {
    const body = asRecord(req.body) ?? {};
    if (body.action === "rotateHdek") {
      hh.hdekVersion += 1;
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "AllowAudit",
        actor: auditActorForRole(session.role),
        actionCode: "phi.hdek.rotated",
      });
      reply(200, {
        rotated: true,
        householdId,
        hdekVersion: hh.hdekVersion,
        state: { ownerHousehold: hh.ownerHouseholdNum, hdekStatus: hh.hdekStatus, hdekVersion: hh.hdekVersion },
        out: [],
        auditSeq: audit.record.seq,
      });
      return true;
    }
    const endpoint = asString(body.endpoint) ?? "";
    if (!KNOWN_CLOUD_ENDPOINTS.has(endpoint)) {
      reply(400, { error: "unknown_cloud_endpoint" });
      return true;
    }
    const rlsHousehold = asNumber(body.targetHousehold) ?? hh.ownerHouseholdNum;
    const kmsHousehold = hh.ownerHouseholdNum;
    const enclaveState = { ownerHousehold: hh.ownerHouseholdNum, hdekStatus: hh.hdekStatus, hdekVersion: hh.hdekVersion };
    if (!ZONE_ONE_BAA_SET.has(endpoint)) {
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "DenyAudit",
        actor: "AuditEnclaveService",
        actionCode: `phi.route.denied.NonBaaEndpoint.${endpoint}`,
      });
      reply(403, {
        admitted: false,
        error: "phi_route_denied",
        reason: "NonBaaEndpoint",
        endpoint,
        requestedEndpoint: endpoint,
        state: enclaveState,
        out: [],
        auditSeq: audit.record.seq,
      });
      return true;
    }
    if (rlsHousehold !== hh.ownerHouseholdNum) {
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "DenyAudit",
        actor: "AuditEnclaveService",
        actionCode: "phi.route.denied.CrossTenantRlsMismatch",
      });
      reply(403, {
        admitted: false,
        error: "phi_route_denied",
        reason: "CrossTenantRlsMismatch",
        endpoint,
        requestedEndpoint: endpoint,
        state: enclaveState,
        out: [],
        auditSeq: audit.record.seq,
      });
      return true;
    }
    const audit = appendAudit(hh, {
      category: "Phi",
      resultKind: "AllowAudit",
      actor: "AuditEnclaveService",
      actionCode: `phi.route.admitted.${endpoint}`,
    });
    reply(200, {
      admitted: true,
      householdId,
      endpoint,
      rlsHousehold,
      kmsHousehold,
      state: enclaveState,
      out: [],
      auditSeq: audit.record.seq,
    });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/zone2/dispatch") {
    const body = asRecord(req.body) ?? {};
    const vendor = asString(body.vendor) as ZoneTwoVendor | undefined;
    if (!vendor || !ZONE_TWO_VENDORS.has(vendor)) {
      reply(400, { error: "invalid_zone2_vendor" });
      return true;
    }
    const attachedPhi = asString(body.attachedPhi);
    const projected = projectForZoneTwo(vendor, body.payload);
    if (!projected.ok || (attachedPhi !== undefined && attachedPhi.trim().length > 0)) {
      const decision = !projected.ok ? projected.decision : "BlockedPhiDetected";
      const detail = !projected.ok ? projected.detail : "Attached PHI is forbidden on Zone-2 dispatch";
      hh.zoneTwoStats.blockedCount += 1;
      hh.zoneTwoStats.lastDecision = decision;
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "DenyAudit",
        actor: "AuditEnclaveService",
        actionCode: `zone2.blocked.${vendor}.${decision}`,
      });
      reply(422, {
        dispatched: false,
        vendor,
        decision,
        detail,
        state: { ...hh.zoneTwoStats },
        out: [],
        auditSeq: audit.record.seq,
      });
      return true;
    }
    hh.zoneTwoStats.dispatchedCount += 1;
    if (vendor === "StripeVendor") hh.zoneTwoStats.stripeSentCount += 1;
    if (vendor === "ApnsFcmVendor") hh.zoneTwoStats.pushSentCount += 1;
    hh.zoneTwoStats.lastDecision = "DispatchedClean";
    hh.zoneTwoStats.lastSentVendor = vendor;
    const audit = appendAudit(hh, {
      category: "Phi",
      resultKind: "AllowAudit",
      actor: "AuditEnclaveService",
      actionCode: `zone2.dispatched.${vendor}`,
    });
    reply(200, {
      dispatched: true,
      vendor,
      decision: "DispatchedClean",
      projectedPayload: projected.payload,
      state: { ...hh.zoneTwoStats },
      out: [],
      auditSeq: audit.record.seq,
    });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/privacy/shred") {
    await handlePrivacyShredRoute(req, hh, options, reply);
    return true;
  }
  return false;
}

function handleCircleRoutes(
  req: ParsedRequest,
  state: GraceEnclaveEmulatorState,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  reply: ReplyFn,
): boolean {
  if (req.pathname !== "/api/product/enclave/circle") return false;
  const { householdId, circle } = hh;
  if (req.method === "GET") {
    const members = Object.values(circle.members).map((m) => ({
      memberId: m.memberId,
      role: m.role,
      status: m.status,
      person: m.person,
    }));
    reply(200, { householdId, carePlan: circle.carePlan, vaultMode: circle.vaultMode, members, state: circle });
    return true;
  }
  if (req.method !== "POST") return false;
  const body = asRecord(req.body) ?? {};
  const action = asString(body.action) ?? "";
  let issuedInvite: { readonly memberId: string; readonly inviteToken: string } | undefined;

  if (action === "invite") {
    const memberId = asString(body.memberId)?.trim();
    const name = asString(body.name)?.trim();
    const role = asString(body.role) as EnclaveActorRole | undefined;
    if (!memberId || !name || !role || !ACTOR_ROLES.has(role)) {
      reply(400, { error: "invalid_invite_payload" });
      return true;
    }
    const inviteToken = `inv_${randomBytes(12).toString("hex")}`;
    const tokenHash = sha256Hex(inviteToken);
    circle.members[memberId] = {
      memberId,
      role,
      status: "InvitedMember",
      isVaultExecutor: body.isVaultExecutor === true,
      person: {
        id: memberId,
        name,
        access: role === "PrimaryCaregiver" ? "HelpOnScreen" : role === "CaregiverEditor" ? "SeeScreen" : "CallOnly",
        callsHer: "Margaret",
        benefitsAccess: role === "PrimaryCaregiver",
        companionPaired: false,
        photoHash: "",
      },
    };
    state.invitesByTokenHash[tokenHash] = {
      code: inviteToken,
      tokenHash,
      householdId,
      memberId,
      firstName: name.split(" ")[0] ?? name,
      invitedBy: circle.members.senior?.person.name ?? "Margaret Hill",
      role,
      grants: {
        call: true,
        screen: role !== "CareHelper",
        help: role === "PrimaryCaregiver",
        calendar: role !== "CareHelper",
        alerts: true,
      },
      used: false,
    };
    issuedInvite = { memberId, inviteToken };
  } else if (action === "accept") {
    const memberId = asString(body.memberId)?.trim();
    const inviteToken = asString(body.inviteToken)?.trim();
    if (!memberId || !inviteToken) {
      reply(400, { error: "invalid_accept_payload" });
      return true;
    }
    const invite = state.invitesByTokenHash[sha256Hex(inviteToken)];
    const targetHh = invite ? (state.households[invite.householdId] ?? hh) : hh;
    const member = targetHh.circle.members[memberId];
    if (!invite || invite.used || invite.memberId !== memberId || !member) {
      reply(403, { error: "care_circle_rejected", action: "accept" });
      return true;
    }
    invite.used = true;
    member.status = "ActiveMember";
    targetHh.circle.revision += 1;
    const audit = appendAudit(targetHh, {
      category: "Auth",
      resultKind: "AllowAudit",
      actor: auditActorForRole(session.role),
      actionCode: "circle.accept",
    });
    reply(200, {
      householdId: targetHh.householdId,
      action: "accept",
      state: targetHh.circle,
      auditSeq: audit.record.seq,
    });
    return true;
  } else if (action === "revoke") {
    const memberId = asString(body.memberId)?.trim();
    const member = memberId ? circle.members[memberId] : undefined;
    if (!member) {
      reply(403, { error: "care_circle_rejected", action: "revoke" });
      return true;
    }
    member.status = "RevokedMember";
    hh.vaultEpoch += 1;
  } else if (action === "changeCarePlan") {
    const targetPlan = asString(body.targetPlan) as CarePlanMode | undefined;
    if (!targetPlan || !CARE_PLANS.has(targetPlan)) {
      reply(400, { error: "invalid_care_plan" });
      return true;
    }
    circle.carePlan = targetPlan;
    circle.managedPlanRequested = false;
  } else if (action === "requestManagedPlan") {
    circle.managedPlanRequested = true;
  } else if (action === "declineManagedPlan") {
    circle.managedPlanRequested = false;
  } else if (action === "setVaultMode") {
    const targetVaultMode = asString(body.targetVaultMode) as VaultMode | undefined;
    if (!targetVaultMode || !VAULT_MODES.has(targetVaultMode)) {
      reply(400, { error: "invalid_vault_mode" });
      return true;
    }
    circle.vaultMode = targetVaultMode;
  } else if (action === "proposeAction") {
    circle.pendingProposals += 1;
  } else if (action === "seniorVeto") {
    circle.vetoCount += 1;
    circle.pendingProposals = Math.max(0, circle.pendingProposals - 1);
  } else if (action === "pairCompanion") {
    const member = asString(body.memberId) ? circle.members[asString(body.memberId) ?? ""] : undefined;
    if (member) member.person.companionPaired = true;
  } else if (action === "setAccess") {
    const level = asString(body.level) as AccessLevel | undefined;
    const member = asString(body.memberId) ? circle.members[asString(body.memberId) ?? ""] : undefined;
    if (!level || !ACCESS_LEVELS.has(level) || !member) {
      reply(400, { error: "invalid_access_level" });
      return true;
    }
    member.person.access = level;
  } else if (action === "setBenefitsAccess") {
    const member = asString(body.memberId) ? circle.members[asString(body.memberId) ?? ""] : undefined;
    if (member && typeof body.on === "boolean") member.person.benefitsAccess = body.on;
  } else if (action === "setPhoto") {
    const member = asString(body.memberId) ? circle.members[asString(body.memberId) ?? ""] : undefined;
    if (member && asString(body.hash)) member.person.photoHash = asString(body.hash) ?? "";
  } else if (action === "offerSeniorPhoto" && asString(body.hash)) {
    circle.pendingSeniorPhotoHash = asString(body.hash) ?? "";
  } else if (action === "answerSeniorPhoto") {
    if (body.use === true) circle.seniorPhotoHash = circle.pendingSeniorPhotoHash;
    circle.pendingSeniorPhotoHash = "";
  } else if (action === "chooseCallsHer") {
    const member = asString(body.memberId) ? circle.members[asString(body.memberId) ?? ""] : undefined;
    if (member && asString(body.word)) member.person.callsHer = asString(body.word) ?? member.person.callsHer;
  } else if (action === "reportHomeHazard") {
    const kind = asString(body.kind) as HazardKind | undefined;
    if (!kind || !HAZARD_KINDS.has(kind)) {
      reply(400, { error: "invalid_hazard_kind" });
      return true;
    }
    circle.homeHazard = { kind, open: true };
  } else if (action === "closeHomeHazard") {
    circle.homeHazard = null;
  } else if (action === "askSusanForHelp") {
    circle.helpAlert = { status: "Asking", concern: "HelpAsked" };
  } else if (action === "confirmSusanAlert") {
    const concern = asString(body.concern) as AlertConcern | undefined;
    if (!concern || !ALERT_CONCERNS.has(concern)) {
      reply(400, { error: "invalid_alert_concern" });
      return true;
    }
    circle.helpAlert = { status: "Confirmed", concern, number: asNumber(body.number) ?? 1 };
  } else if (action === "susanAlertTimedOut" || action === "susanAlertOffline" || action === "susanAlertBackOnline") {
    const concern = (asString(body.concern) as AlertConcern | undefined) ?? "HelpAsked";
    const status = action === "susanAlertTimedOut" ? "TimedOut" : action === "susanAlertOffline" ? "Offline" : "Retrying";
    circle.helpAlert = { status, concern };
  } else if (action === "closeHelpAlert") {
    circle.helpAlert = null;
  } else {
    reply(400, { error: "invalid_circle_action", action });
    return true;
  }

  circle.revision += 1;
  const audit = appendAudit(hh, {
    category: "Auth",
    resultKind: "AllowAudit",
    actor: auditActorForRole(session.role),
    actionCode: `circle.${action}`,
  });
  reply(action === "invite" ? 201 : 200, {
    householdId,
    action,
    ...(issuedInvite ?? {}),
    state: circle,
    auditSeq: audit.record.seq,
  });
  return true;
}

function handleCallingAndBenefitsRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  systemSecret: string,
  reply: ReplyFn,
): boolean {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/calling") {
    if (req.method === "GET") {
      reply(200, {
        householdId,
        glance: { phase: hh.calling.phase, missedCount: hh.calling.missedCount },
        state: hh.calling,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action);
      if (action === "sfuJoined" || action === "tickRing" || action === "confirmMissedPush") {
        const presented = typeof req.headers["x-grace-enclave-secret"] === "string"
          ? req.headers["x-grace-enclave-secret"].trim()
          : typeof req.headers["x-grace-carrier-secret"] === "string"
            ? req.headers["x-grace-carrier-secret"].trim()
            : "";
        if (!presented || presented !== systemSecret) {
          const audit = appendAudit(hh, {
            category: "RemoteControl",
            resultKind: "DenyAudit",
            actor: "AuditEnclaveService",
            actionCode: `calling.${action}.authority_denied`,
          });
          reply(403, { error: "calling_authority_denied", action, auditSeq: audit.record.seq });
          return true;
        }
      }
      if (action === "syncCircle") {
        const active = Object.values(hh.circle.members).filter((m) => m.status === "ActiveMember" && m.memberId !== "senior");
        hh.calling.callableIds = active.map((m) => m.memberId);
        hh.calling.seeIds = active.filter((m) => m.person.access === "SeeScreen" || m.person.access === "HelpOnScreen").map((m) => m.memberId);
        hh.calling.helpIds = active.filter((m) => m.person.access === "HelpOnScreen").map((m) => m.memberId);
        hh.calling.primaryCaregiverId = active.find((m) => m.role === "PrimaryCaregiver")?.memberId ?? "";
      } else if (action === "sfuJoined") {
        hh.calling.phase = "InCall";
      } else if (action === "tickRing") {
        hh.calling.missedCount = (asNumber(hh.calling.missedCount) ?? 0) + 1;
        hh.calling.phase = "Idle";
      } else if (body.event !== undefined) {
        const evt = asRecord(body.event);
        const type = asString(evt?.type);
        if (!type) {
          reply(400, { error: "invalid_calling_event" });
          return true;
        }
        hh.calling.lastEvent = type;
        if (type === "ringFromPhone" || type === "ringFromTablet") {
          hh.calling.phase = "Ringing";
          hh.calling.activeCall = { who: asString(evt?.who) ?? "susan", wantsScreen: evt?.wantsScreen === true };
        } else if (type === "answerCall") {
          hh.calling.phase = "InCall";
        } else if (type === "cancelCall" || type === "declineCall" || type === "leaveCall") {
          hh.calling.phase = "Idle";
          hh.calling.activeCall = null;
          hh.calling.screenShare = "Off";
        } else if (type === "askScreen" || type === "takeControl") {
          hh.calling.screenShare = type === "takeControl" ? "Controlling" : "Seeing";
        } else if (type === "stopSeeing" || type === "giveBackControl" || type === "withdrawAsk") {
          hh.calling.screenShare = "Off";
        }
      }
      const audit = appendAudit(hh, {
        category: "RemoteControl",
        resultKind: "AllowAudit",
        actor: auditActorForRole(session.role),
        actionCode: action ? `calling.${action}` : "calling.event",
      });
      reply(200, {
        householdId,
        glance: { phase: hh.calling.phase, missedCount: hh.calling.missedCount },
        state: hh.calling,
        out: [],
        auditSeq: audit.record.seq,
      });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/benefits") {
    const activeCases = hh.benefits.cases.filter((c) => c.phase !== "Withdrawn").length;
    if (req.method === "GET") {
      reply(200, {
        connected: true,
        activeCases,
        householdId,
        glance: { caseCount: activeCases },
        nextQuestion: null,
        state: hh.benefits,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "";
      const key = asString(body.key);
      const caseId = asString(body.caseId);
      if ((action === "setFact" || action === "proposeFact") && key) {
        hh.benefits.facts[key] = body.value;
      } else if (action === "prepareCase" && caseId) {
        const existing = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (!existing) {
          hh.benefits.cases.push({
            caseId,
            programId: asString(body.programId) ?? "liheap",
            phase: "Prepared",
            evidence: "NoEvidence",
          });
        }
      } else if (action === "openAgencySite" && caseId) {
        const item = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (item) item.phase = "AgencySiteOpened";
      } else if (action === "recordTap" && caseId) {
        const item = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (item) item.phase = "Submitted";
      } else if (action === "withdrawCase" && caseId) {
        const item = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (item) item.phase = "Withdrawn";
      } else if (action === "recordEvidence" && caseId && asString(body.evidence)) {
        const item = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (item) item.evidence = asString(body.evidence) ?? item.evidence;
      } else if (action === "confirmLetter" && caseId && asString(body.says)) {
        const item = hh.benefits.cases.find((c) => c.caseId === caseId);
        if (item) {
          item.letterSays = asString(body.says);
          item.phase = item.letterSays === "SaysApproved" ? "Approved" : item.letterSays === "SaysDenied" ? "Denied" : "MoreInfoRequested";
        }
      } else if (action === "syncEditorAccess" && typeof body.on === "boolean") {
        hh.benefits.editorAccess = body.on;
      } else if (action === "markAlreadyHas" && asString(body.programId)) {
        hh.benefits.alreadyHas.push(asString(body.programId) ?? "");
      } else if (action === "sayNotForMe" && asString(body.programId)) {
        hh.benefits.notForMe.push(asString(body.programId) ?? "");
      }
      const nextActiveCases = hh.benefits.cases.filter((c) => c.phase !== "Withdrawn").length;
      const audit = appendAudit(hh, {
        category: "Phi",
        resultKind: "AllowAudit",
        actor: auditActorForRole(session.role),
        actionCode: `benefits.${action || "update"}`,
      });
      reply(200, {
        connected: true,
        activeCases: nextActiveCases,
        householdId,
        action,
        glance: { caseCount: nextActiveCases },
        nextQuestion: null,
        state: hh.benefits,
        auditSeq: audit.record.seq,
      });
      return true;
    }
  }
  return false;
}

function documentResponsePayload(
  householdId: string,
  action: string,
  doc: EnclaveDocumentRecord,
  auditSeq: number,
  stored?: boolean,
): Record<string, unknown> {
  const verified = doc.docStatus === "Verified";
  const quarantined = doc.docStatus === "QuarantinedSecret";
  const archived = doc.docStatus === "Archived";
  return {
    ...(stored === undefined ? {} : { stored }),
    action,
    householdId,
    documentId: doc.documentId,
    docCategory: doc.docCategory,
    versionNumber: doc.versionNumber,
    visibilityScope: doc.visibilityScope,
    quarantineStatus: doc.docStatus,
    quarantineCount: doc.quarantineCount,
    indexedForRag: doc.indexedForRag,
    agentContextAllowed: doc.agentContextAllowed,
    externalCallShareable: doc.externalCallShareable,
    highSensitivity: doc.highSensitivity,
    stepUpLeaseRemainingMin: doc.stepUpLeaseRemainingMin,
    stepUpLeaseUntil: doc.stepUpLeaseUntil,
    visibleToSeniorPrompt: verified && doc.visibilityScope === "SeniorAndCaregiver" && !archived,
    eligibleForAgentRetrieval: verified && doc.agentContextAllowed && !quarantined && !archived,
    eligibleForExternalCall: verified && doc.externalCallShareable && !quarantined && !archived,
    existencePointerOnly: quarantined || doc.highSensitivity,
    ciphertextOnly: true,
    auditSeq,
  };
}

function handleVaultRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  reply: ReplyFn,
): boolean {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/vault/envelopes") {
    if (req.method === "GET") {
      reply(200, {
        householdId,
        vaultEpoch: hh.vaultEpoch,
        seniorVaultMode: hh.circle.vaultMode,
        ciphertextOnly: true,
        envelopes: Object.values(hh.vaultEnvelopes),
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      if (rejectForbiddenVaultKey(hh, body, "Vault", "vault.envelope.plaintext_rejected", reply)) return true;
      if (body.kind === "wrappedKek") {
        const memberId = asString(body.memberId)?.trim();
        const envelope = asRecord(body.envelope);
        if (!memberId || !envelope || asString(envelope.householdId) !== householdId || asString(envelope.memberId) !== memberId) {
          reply(400, { stored: false, error: "invalid_wrapped_kek", reason: "household_or_member_scope_mismatch" });
          return true;
        }
        hh.vaultEnvelopes[`kek:${memberId}`] = { kind: "wrappedKek", memberId, envelope };
        const audit = appendAudit(hh, {
          category: "Vault",
          resultKind: "AllowAudit",
          actor: auditActorForRole(session.role),
          actionCode: "vault.kek_envelope.granted",
        });
        reply(201, { stored: true, kind: "wrappedKek", householdId, memberId, epoch: hh.vaultEpoch, ciphertextOnly: true, auditSeq: audit.record.seq });
        return true;
      }
      const itemId = asString(body.itemId)?.trim();
      const origin = asString(body.origin)?.trim();
      const epoch = asNumber(body.epoch);
      const ciphertextHex = asString(body.ciphertextHex);
      if (!itemId || !origin || epoch === undefined || !ciphertextHex || !HEX_EVEN_PATTERN.test(ciphertextHex)) {
        reply(400, { stored: false, error: "ciphertext_envelope_required" });
        return true;
      }
      if (itemId.startsWith("kek:")) {
        reply(400, { stored: false, error: "reserved_item_id_prefix" });
        return true;
      }
      if (epoch !== hh.vaultEpoch) {
        const audit = appendAudit(hh, {
          category: "Vault",
          resultKind: "DenyAudit",
          actor: "AuditEnclaveService",
          actionCode: "vault.envelope.epoch_mismatch",
        });
        reply(409, { stored: false, error: "vault_epoch_mismatch", expectedEpoch: hh.vaultEpoch, providedEpoch: epoch, auditSeq: audit.record.seq });
        return true;
      }
      const scan = scanForLeakedSecrets(`${itemId} ${origin}`);
      if (scan.secretDetected) {
        reply(400, { stored: false, error: "plaintext_secret_rejected", matchedKinds: scan.matchedKinds });
        return true;
      }
      hh.vaultEnvelopes[itemId] = { kind: "sealedItem", ...body };
      const audit = appendAudit(hh, {
        category: "Vault",
        resultKind: "AllowAudit",
        actor: auditActorForRole(session.role),
        actionCode: "vault.envelope.ciphertext_stored",
      });
      reply(201, { stored: true, kind: "sealedItem", householdId, itemId, origin, vaultEpoch: hh.vaultEpoch, ciphertextOnly: true, auditSeq: audit.record.seq });
      return true;
    }
  }

  if (req.pathname === "/api/product/enclave/vault/recovery") {
    const rec = hh.vaultRecovery;
    if (req.method === "GET") {
      reply(200, {
        householdId,
        escrowed: rec.escrowed,
        recoveryPhase: rec.recoveryPhase,
        recoveryElapsedHours: rec.recoveryElapsedHours,
        recoveryDelayHours: RECOVERY_DELAY_HOURS,
        vetoCount: rec.vetoCount,
        enclaveShareCommitmentHex: rec.enclaveShareCommitmentHex,
        executorShareCommitmentHex: rec.executorShareCommitmentHex,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "";
      if (action === "escrow") {
        const cipher = asString(body.enclaveShareCiphertextHex);
        const commit = asString(body.enclaveShareCommitmentHex);
        if (!cipher || !HEX_EVEN_PATTERN.test(cipher) || !commit || !HEX_32_BYTES.test(commit)) {
          reply(400, { error: "invalid_escrow_payload" });
          return true;
        }
        if (rec.recoveryPhase === "RecoveryPending72h") {
          reply(409, { error: "vault_recovery_in_progress", action: "escrow" });
          return true;
        }
        rec.escrowed = true;
        rec.recoveryPhase = "RecoveryIdle";
        rec.recoveryElapsedHours = 0;
        rec.enclaveShareCiphertextHex = cipher;
        rec.enclaveShareCommitmentHex = commit;
        rec.executorShareCommitmentHex = null;
        const audit = appendAudit(hh, { category: "Vault", resultKind: "AllowAudit", actor: "AuditPrimaryCaregiver", actionCode: "vault.recovery.escrowed" });
        reply(201, { householdId, action: "escrow", recoveryPhase: rec.recoveryPhase, recoveryDelayHours: RECOVERY_DELAY_HOURS, enclaveShareCommitmentHex: commit, auditSeq: audit.record.seq });
        return true;
      }
      if (action === "initiate") {
        const execShare = asRecord(body.executorShare);
        const commit = asString(execShare?.commitmentHex);
        const bytesHex = asString(execShare?.bytesHex);
        if (!execShare || !commit || !HEX_32_BYTES.test(commit) || !bytesHex || !HEX_EVEN_PATTERN.test(bytesHex)) {
          reply(400, { error: "invalid_recovery_share" });
          return true;
        }
        if (!rec.escrowed || rec.recoveryPhase === "RecoveryPending72h") {
          reply(403, { error: "vault_recovery_rejected", action: "initiate" });
          return true;
        }
        rec.recoveryPhase = "RecoveryPending72h";
        rec.executorShareCommitmentHex = commit;
        rec.recoveryElapsedHours = 0;
        const audit = appendAudit(hh, { category: "Vault", resultKind: "AllowAudit", actor: "AuditEnclaveService", actionCode: "vault.recovery.initiated_72h" });
        reply(200, { householdId, action: "initiate", recoveryPhase: rec.recoveryPhase, recoveryElapsedHours: 0, recoveryDelayHours: RECOVERY_DELAY_HOURS, vetoCount: rec.vetoCount, auditSeq: audit.record.seq });
        return true;
      }
      if (action === "veto") {
        if (rec.recoveryPhase !== "RecoveryPending72h") {
          reply(403, { error: "vault_recovery_rejected", action: "veto" });
          return true;
        }
        rec.recoveryPhase = "RecoveryVetoed";
        rec.executorShareCommitmentHex = null;
        rec.recoveryElapsedHours = 0;
        rec.vetoCount += 1;
        const audit = appendAudit(hh, { category: "Vault", resultKind: "AllowAudit", actor: auditActorForRole(session.role), actionCode: "vault.recovery.vetoed" });
        reply(200, { householdId, action: "veto", recoveryPhase: rec.recoveryPhase, recoveryElapsedHours: 0, vetoCount: rec.vetoCount, auditSeq: audit.record.seq });
        return true;
      }
      if (action === "complete") {
        const execShare = asRecord(body.executorShare);
        const encShare = asRecord(body.enclaveShare);
        if (!execShare || !encShare) {
          reply(400, { error: "invalid_recovery_complete_payload" });
          return true;
        }
        if (rec.recoveryPhase !== "RecoveryPending72h" || rec.recoveryElapsedHours < RECOVERY_DELAY_HOURS) {
          reply(403, { error: "vault_recovery_rejected", action: "complete", recoveryDelayHours: RECOVERY_DELAY_HOURS, elapsedHours: rec.recoveryElapsedHours });
          return true;
        }
        if (asString(execShare.commitmentHex) !== rec.executorShareCommitmentHex || asString(encShare.commitmentHex) !== rec.enclaveShareCommitmentHex) {
          reply(403, { error: "vault_recovery_commitment_mismatch" });
          return true;
        }
        const aBuf = Buffer.from(asString(execShare.bytesHex) ?? "", "hex");
        const bBuf = Buffer.from(asString(encShare.bytesHex) ?? "", "hex");
        if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
          reply(400, { error: "vault_recovery_crypto_error", reason: "share_length_mismatch" });
          return true;
        }
        const combined = Buffer.alloc(aBuf.length);
        for (let i = 0; i < aBuf.length; i += 1) combined[i] = (aBuf[i] ?? 0) ^ (bBuf[i] ?? 0);
        const recoveredKekFingerprintHex = sha256Hex(combined.toString("hex"));
        rec.recoveryPhase = "RecoveryCompleted";
        const audit = appendAudit(hh, { category: "Vault", resultKind: "AllowAudit", actor: "AuditEnclaveService", actionCode: "vault.recovery.completed_2of2" });
        reply(200, { householdId, action: "complete", recoveryPhase: rec.recoveryPhase, recoveryElapsedHours: rec.recoveryElapsedHours, recoveryDelayHours: RECOVERY_DELAY_HOURS, recoveredKekFingerprintHex, auditSeq: audit.record.seq });
        return true;
      }
      reply(400, { error: "invalid_recovery_action" });
      return true;
    }
  }

  return false;
}

function handleDocumentRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  requestCount: number,
  reply: ReplyFn,
): boolean {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/documents") {
    if (req.method === "GET") {
      reply(200, { householdId, actorRole: session.role, ciphertextOnly: true, documents: Object.values(hh.documents) });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      if (rejectForbiddenVaultKey(hh, body, "Phi", "documents.plaintext_rejected", reply)) return true;
      const action = asString(body.action) ?? "ingest";
      const documentId = asString(body.documentId)?.trim();
      if (!documentId) {
        reply(400, { error: "missing_document_id" });
        return true;
      }
      if (action === "ingest") {
        const docCategory = asString(body.docCategory) as DocCategory | undefined;
        const visibilityScope = asString(body.visibilityScope) as DocVisibilityScope | undefined;
        const ciphertextHex = asString(body.ciphertextHex);
        if (!docCategory || !DOC_CATEGORIES.has(docCategory) || !visibilityScope || !DOC_VISIBILITIES.has(visibilityScope) || !ciphertextHex || !HEX_EVEN_PATTERN.test(ciphertextHex)) {
          reply(400, { error: "schema_validation_failed" });
          return true;
        }
        const existing = hh.documents[documentId];
        if (existing?.docStatus === "QuarantinedSecret") {
          reply(403, { stored: false, error: "document_quarantined_immutable", documentId });
          return true;
        }
        const scanInput = asString(body.scanText) ? `${documentId} ${asString(body.scanText) ?? ""}` : documentId;
        const secretFound = scanForLeakedSecrets(scanInput).secretDetected;
        const doc: EnclaveDocumentRecord = {
          documentId,
          docCategory,
          versionNumber: (existing?.versionNumber ?? 0) + 1,
          visibilityScope,
          docStatus: secretFound ? "QuarantinedSecret" : "PendingVerification",
          quarantineCount: (existing?.quarantineCount ?? 0) + (secretFound ? 1 : 0),
          indexedForRag: false,
          agentContextAllowed: false,
          externalCallShareable: false,
          highSensitivity: body.highSensitivity === true,
          stepUpLeaseRemainingMin: 0,
          stepUpLeaseUntil: null,
          ciphertextHex,
          createdAt: existing?.createdAt ?? new Date(1764000000000 + requestCount * 1000).toISOString(),
        };
        hh.documents[documentId] = doc;
        const audit = appendAudit(hh, {
          category: "Phi",
          resultKind: "AllowAudit",
          actor: auditActorForRole(session.role),
          actionCode: secretFound ? "documents.quarantined_secret" : "documents.ingested",
        });
        reply(201, documentResponsePayload(householdId, "ingest", doc, audit.record.seq, true));
        return true;
      }
      const doc = hh.documents[documentId];
      if (!doc) {
        reply(404, { error: "document_not_found", documentId });
        return true;
      }
      if (action === "verify") {
        if (doc.docStatus === "QuarantinedSecret") {
          reply(403, { error: "document_transition_denied", action: "verify", documentId });
          return true;
        }
        doc.docStatus = "Verified";
        doc.agentContextAllowed = body.allowAgentContext === true;
        doc.externalCallShareable = body.allowExternalCall === true;
        doc.indexedForRag = doc.agentContextAllowed;
      } else if (action === "updateScopes") {
        const visibilityScope = asString(body.visibilityScope) as DocVisibilityScope | undefined;
        if (!visibilityScope || !DOC_VISIBILITIES.has(visibilityScope) || typeof body.allowAgentContext !== "boolean") {
          reply(400, { error: "schema_validation_failed" });
          return true;
        }
        doc.visibilityScope = visibilityScope;
        doc.agentContextAllowed = body.allowAgentContext;
        if (asBoolean(body.allowExternalCall) !== undefined) doc.externalCallShareable = asBoolean(body.allowExternalCall) ?? doc.externalCallShareable;
        if (asBoolean(body.highSensitivity) !== undefined) doc.highSensitivity = asBoolean(body.highSensitivity) ?? doc.highSensitivity;
        doc.indexedForRag = doc.docStatus === "Verified" && doc.agentContextAllowed;
      } else if (action === "grantStepUpLease") {
        const durationMin = asNumber(body.durationMin);
        if (durationMin === undefined || !Number.isInteger(durationMin) || durationMin < 1 || durationMin > 15) {
          reply(403, { error: "document_transition_denied", action: "grantStepUpLease", documentId });
          return true;
        }
        doc.stepUpLeaseRemainingMin = durationMin;
        doc.stepUpLeaseUntil = new Date(Date.now() + durationMin * 60_000).toISOString();
      } else if (action === "archive") {
        doc.docStatus = "Archived";
        doc.indexedForRag = false;
        doc.agentContextAllowed = false;
        doc.externalCallShareable = false;
      } else {
        reply(400, { error: "schema_validation_failed" });
        return true;
      }
      const audit = appendAudit(hh, { category: "Phi", resultKind: "AllowAudit", actor: auditActorForRole(session.role), actionCode: `documents.${action}` });
      reply(200, documentResponsePayload(householdId, action, doc, audit.record.seq));
      return true;
    }
    if (req.method === "DELETE") {
      const documentId = (req.query.documentId ?? "").trim();
      if (documentId.length === 0) {
        reply(400, { error: "missing_document_id" });
        return true;
      }
      if (!hh.documents[documentId]) {
        reply(404, { deleted: false, error: "document_not_found", documentId });
        return true;
      }
      delete hh.documents[documentId];
      const audit = appendAudit(hh, { category: "Phi", resultKind: "AllowAudit", actor: auditActorForRole(session.role), actionCode: "documents.deleted" });
      reply(200, { deleted: true, householdId, documentId, auditSeq: audit.record.seq });
      return true;
    }
  }
  return false;
}

async function handleVoiceAndTasksRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  options: GraceEnclaveEmulatorOptions,
  reply: ReplyFn,
): Promise<boolean> {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/concierge/tasks") {
    if (req.method === "GET") {
      reply(200, { householdId, tasks: Object.values(hh.conciergeTasks) });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "intake";
      const taskId = asString(body.taskId) ?? `task-${String(Object.keys(hh.conciergeTasks).length + 1)}`;
      const existing = hh.conciergeTasks[taskId] ?? { taskId, phase: "Idle", rev: 0 };
      const next = { ...existing, ...body, taskId, rev: (asNumber(existing.rev) ?? 0) + 1 };
      hh.conciergeTasks[taskId] = next;
      const audit = appendAudit(hh, { category: "Phi", resultKind: "AllowAudit", actor: auditActorForRole(session.role), actionCode: `concierge.task.${action}` });
      reply(action === "intake" ? 201 : 200, { householdId, taskId, action, state: next, out: [], auditSeq: audit.record.seq });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/concierge/voice") {
    if (req.method === "GET") {
      reply(200, {
        householdId,
        currentCall: hh.conciergeVoice.currentCall,
        callSeq: hh.conciergeVoice.callSeq,
        callRef: hh.conciergeVoice.callRef,
        history: hh.conciergeVoice.history,
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "";
      if (action === "inbound") {
        const audit = appendAudit(hh, { category: "VoiceCall", resultKind: "DenyAudit", actor: "AuditEnclaveService", actionCode: "concierge.voice.inbound_forbidden" });
        reply(403, { error: "outbound_voice_rejected", auditSeq: audit.record.seq });
        return true;
      }
      const call = hh.conciergeVoice.currentCall;
      let receipt: unknown;
      if (action === "dial") {
        const brandedReason = asString(body.brandedReason)?.trim() ?? "";
        if (detectPhiLeak(brandedReason)) {
          const audit = appendAudit(hh, { category: "VoiceCall", resultKind: "DenyAudit", actor: "AuditEnclaveService", actionCode: "concierge.voice.policy_blocked.PhiDetectedInBrandedReason" });
          reply(422, { error: "outbound_voice_policy_blocked", violation: "PhiDetectedInBrandedReason", auditSeq: audit.record.seq });
          return true;
        }
        let callRef = `v3_emu_call_${String((hh.conciergeVoice.callSeq ?? 0) + 1)}`;
        if (options.telnyxOrigin) {
          const dialRes = await fetch(`${options.telnyxOrigin}/v2/calls`, {
            method: "POST",
            headers: { authorization: "Bearer emu-telnyx-baa-key", "content-type": "application/json" },
            body: JSON.stringify({
              connection_id: "conn-emu-1",
              from: asString(body.poolDid) ?? "+15135550194",
              to: asString(body.destinationRef) ?? "+15135550111",
              record: "none",
            }),
          });
          if (dialRes.ok) {
            const parsed = asRecord((await dialRes.json()) as unknown);
            callRef = asString(asRecord(parsed?.data)?.call_control_id) ?? callRef;
          }
        }
        const nextSeq = (hh.conciergeVoice.callSeq ?? 0) + 1;
        Object.assign(call, {
          ...defaultVoiceSnapshot(),
          phase: body.deliverDisclosure === true ? "Disclosing" : "Dialing",
          callerIdSource: "SharedAttestedPoolDid",
          attestation: "StirShakenA",
          brandedActive: true,
          brandedReason,
          openingDisclosurePlayed: body.deliverDisclosure === true,
          inboundRejectedCount: call.inboundRejectedCount,
          redialRoutedCount: call.redialRoutedCount,
        });
        hh.conciergeVoice.callSeq = nextSeq;
        hh.conciergeVoice.callRef = callRef;
        hh.conciergeVoice.history.unshift({ callSeq: nextSeq, callRef, state: { ...call } });
        receipt = { callRef, poolDid: asString(body.poolDid) ?? "+15135550194", attestation: "StirShakenA", brandedReason };
      } else if (action === "disclose") {
        call.openingDisclosurePlayed = true;
        call.phase = "Disclosing";
      } else if (action === "consent") {
        call.consent = (asString(body.consentChoice) as typeof call.consent | undefined) ?? "ConsentGranted";
        call.phase = call.consent === "ConsentAiRefused" ? "HumanTransferred" : "ActiveConversation";
      } else if (action === "enterHoldMonitor") {
        call.phase = "HoldMonitor";
      } else if (action === "resumeFromHold") {
        call.phase = "ActiveConversation";
      } else if (action === "bridgeWarmConference") {
        call.conferenceBridged = true;
      } else if (action === "voicemail") {
        const msg = asString(body.callbackDisplay) ?? "";
        if (detectPhiLeak(msg)) {
          reply(422, { error: "outbound_voice_policy_blocked", violation: "PhiDetectedInVoicemail" });
          return true;
        }
        call.voicemailLeft = true;
        call.voicemailMessage = msg;
        call.phase = "VoicemailLeft";
      } else if (action === "end") {
        call.phase = "CallEnded";
      }
      const audit = appendAudit(hh, { category: "VoiceCall", resultKind: "AllowAudit", actor: auditActorForRole(session.role), actionCode: `concierge.voice.${action || "update"}` });
      reply(200, { householdId, action, state: { ...call }, ...(receipt !== undefined ? { receipt } : {}), auditSeq: audit.record.seq });
      return true;
    }
  }
  return false;
}

function handleCompanionRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  reply: ReplyFn,
): boolean {
  const prefix = "/api/product/enclave/companion/";
  if (!req.pathname.startsWith(prefix)) return false;
  const area = req.pathname.slice(prefix.length);
  if (!COMPANION_AREAS.has(area)) return false;
  const record = hh.companion[area];
  if (!record) return false;

  if (req.method === "GET") {
    if (area === "digest") {
      const seniorName = asString(record.data.seniorName) ?? hh.circle.members.senior?.person.name ?? "Margaret";
      const online = typeof record.data.online === "boolean" ? record.data.online : true;
      const batteryPct = typeof record.data.batteryPct === "number" ? record.data.batteryPct : 100;
      reply(200, { seniorName, online, batteryPct, householdId: hh.householdId, area, revision: record.revision, data: record.data });
      return true;
    }
    reply(200, { householdId: hh.householdId, area, revision: record.revision, data: record.data });
    return true;
  }

  if (req.method === "POST") {
    const body = asRecord(req.body) ?? {};
    const data = asRecord(body.data);
    if (!data) {
      reply(400, { error: "companion_data_object_required", area });
      return true;
    }
    record.revision += 1;
    record.data = { ...record.data, ...data };
    const audit = appendAudit(hh, {
      category: "Auth",
      resultKind: "AllowAudit",
      actor: auditActorForRole(session.role),
      actionCode: `companion.${area}.${asString(body.action) ?? "sync"}`,
    });
    if (area === "media") {
      const id = asString(record.data.id) ?? `media-${String(record.revision)}`;
      const tabletReported = typeof record.data.tabletReported === "boolean" ? record.data.tabletReported : false;
      reply(200, { id, tabletReported, householdId: hh.householdId, area, revision: record.revision, data: record.data, auditSeq: audit.record.seq });
      return true;
    }
    reply(200, { householdId: hh.householdId, area, revision: record.revision, data: record.data, auditSeq: audit.record.seq });
    return true;
  }
  return false;
}

export async function createGraceEnclaveEmulator(
  options: GraceEnclaveEmulatorOptions = {},
): Promise<RunningEmulator<GraceEnclaveEmulatorState>> {
  const carrierSecret = options.carrierWebhookSecret ?? "emu-carrier-webhook-secret";
  const systemSecret = options.enclaveSystemSecret ?? carrierSecret;
  const allowedOrigins = options.allowedOrigins ? new Set(options.allowedOrigins) : undefined;

  return createEmulatorServer<GraceEnclaveEmulatorState>({
    options,
    createInitial: () => createInitialEnclaveState(),
    onControl: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/advance-recovery") {
        const body = asRecord(req.body) ?? {};
        const householdId = asString(body.householdId) ?? "acct-grace-1";
        const hours = asNumber(body.hours) ?? RECOVERY_DELAY_HOURS;
        const hh = getOrCreateHousehold(ctx.getState(), householdId);
        hh.vaultRecovery.recoveryElapsedHours += hours;
        sendJson(res, 200, { householdId, recoveryElapsedHours: hh.vaultRecovery.recoveryElapsedHours, recoveryPhase: hh.vaultRecovery.recoveryPhase });
        return true;
      }
      return false;
    },
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();
      state.requestCount += 1;
      const requestId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : `enc-${String(state.requestCount)}`;
      const { foreign, headers: corsHeaders } = buildCorsHeaders(req, allowedOrigins);
      const headers: Record<string, string> = { ...corsHeaders, "x-request-id": requestId };
      const reply: ReplyFn = (status, body) => {
        sendJson(res, status, body, headers);
      };

      if (req.method === "GET" && req.pathname === "/health") {
        sendJson(res, 200, { status: "ok", zone: "zone-1-hipaa-phi-enclave", zoneMode: "two-zone-hipaa" }, { ...SECURITY_HEADERS, "x-request-id": requestId });
        return;
      }
      if (req.headers["cf-ray"] !== undefined || req.headers["cf-connecting-ip"] !== undefined) {
        sendJson(res, 403, { error: "orange_cloud_proxy_forbidden", zone: "zone-1-hipaa-phi-enclave" }, { ...SECURITY_HEADERS, "x-request-id": requestId });
        return;
      }
      if (foreign) {
        sendJson(res, 403, { error: "forbidden_origin" }, { ...SECURITY_HEADERS, "x-request-id": requestId });
        return;
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204, headers);
        res.end();
        return;
      }
      if (req.pathname.startsWith("/api/product/enclave/emergency")) {
        reply(404, { error: "not_found" });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/voice/carrier") {
        const targetHousehold = typeof req.headers["x-grace-household-id"] === "string" ? req.headers["x-grace-household-id"].trim() : "";
        if (targetHousehold.length === 0) {
          reply(400, { error: "missing_carrier_household_id" });
          return;
        }
        const providedSecret = typeof req.headers["x-grace-carrier-secret"] === "string" ? req.headers["x-grace-carrier-secret"].trim() : "";
        if (!providedSecret || providedSecret !== carrierSecret) {
          reply(401, { error: "carrier_authentication_required" });
          return;
        }
        const body = asRecord(req.body) ?? {};
        if (asString(body.action) !== "inbound") {
          reply(403, { error: "carrier_action_forbidden" });
          return;
        }
        const inboundKind = asString(body.inboundKind);
        if (inboundKind !== "ColdUnmatchedInbound" && inboundKind !== "MatchedRedialWindow") {
          reply(400, { error: "invalid_inbound_kind" });
          return;
        }
        const hh = getOrCreateHousehold(state, targetHousehold);
        if (inboundKind === "ColdUnmatchedInbound") {
          hh.carrierInboundRejected += 1;
          hh.conciergeVoice.currentCall.inboundRejectedCount += 1;
        } else {
          hh.conciergeVoice.currentCall.redialRoutedCount += 1;
        }
        const audit = appendAudit(hh, {
          category: "VoiceCall",
          resultKind: inboundKind === "ColdUnmatchedInbound" ? "DenyAudit" : "AllowAudit",
          actor: "AuditEnclaveService",
          actionCode: `concierge.voice.inbound.${inboundKind}`,
        });
        reply(200, {
          householdId: targetHousehold,
          action: "inbound",
          rejected: inboundKind === "ColdUnmatchedInbound",
          coldInboundRejected: hh.carrierInboundRejected,
          state: hh.conciergeVoice.currentCall,
          auditSeq: audit.record.seq,
        });
        return;
      }

      const nsHeader = typeof req.headers["x-vibestack-namespace"] === "string"
        ? req.headers["x-vibestack-namespace"]
        : typeof req.headers["x-emulator-namespace"] === "string"
          ? req.headers["x-emulator-namespace"]
          : undefined;
      const session = await resolveSession(extractSessionToken(req), nsHeader, options);
      if (!session) {
        reply(401, { error: "authentication_required" });
        return;
      }

      if (req.method === "POST" && req.pathname === "/api/product/enclave/companion/pairing") {
        const body = asRecord(req.body) ?? {};
        if (body.action === "lookupInvite") {
          const code = asString(body.code)?.trim() ?? asString(asRecord(body.data)?.code)?.trim() ?? "";
          const invite = code ? state.invitesByTokenHash[sha256Hex(code)] : undefined;
          if (!invite || invite.used) {
            reply(404, { error: "invite_not_found" });
            return;
          }
          reply(200, {
            code,
            invitedBy: invite.invitedBy,
            firstName: invite.firstName,
            memberId: invite.memberId,
            role: invite.role,
            grants: invite.grants,
            householdId: invite.householdId,
          });
          return;
        }
      }

      const hh = getOrCreateHousehold(state, session.accountId);
      if (req.method === "GET" && req.pathname === "/api/product/enclave/health") {
        reply(200, {
          status: "ok",
          zoneMode: "two-zone-hipaa",
          enclaveHostZone: "zone-1-aws-alb",
          householdId: hh.householdId,
          actorRole: session.role,
          hdekStatus: hh.hdekStatus,
          rlsEnforced: true,
          rlsActiveHousehold: hh.householdId,
          baaPosture: {
            twoZoneIsolation: true,
            zone1BaaEndpoints: ZONE_ONE_BAA_ENDPOINTS,
            orangeCloudProxyBlocked: true,
            legacyUnattestedSmsRemoved: true,
          },
          wormRetentionMinDays: hh.retentionDays,
        });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/product/enclave/audit/chain") {
        handleAuditGet(req, hh, reply);
        return;
      }
      if (hh.hdekStatus === "HdekDestroyed") {
        reply(403, { error: "household_shredded", reason: "HdekNotActive", hdekStatus: hh.hdekStatus });
        return;
      }
      if (await handleCoreAndPrivacyRoutes(req, hh, session, options, reply)) return;
      if (handleCircleRoutes(req, state, hh, session, reply)) return;
      if (handleCallingAndBenefitsRoutes(req, hh, session, systemSecret, reply)) return;
      if (handleVaultRoutes(req, hh, session, reply)) return;
      if (handleDocumentRoutes(req, hh, session, state.requestCount, reply)) return;
      if (await handleVoiceAndTasksRoutes(req, hh, session, options, reply)) return;
      if (await handleConciergeVerticalRoute(req, hh, session, options, reply)) return;
      if (handleCompanionRoutes(req, hh, session, reply)) return;
      reply(404, { error: "not_found" });
    },
  });
}
