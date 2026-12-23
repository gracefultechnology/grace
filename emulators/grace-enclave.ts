import { Option } from "effect";
import {
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";
import {
  appendAudit,
  handleAuditChainRoute,
  handleCareCallingRoutes,
  handleCompanionAndPlatformRoutes,
  handleConciergeRoutes,
  handleCoreAndPrivacyRoutes,
  handleDocumentsRoutes,
  handleHealthRoute,
  handleLiveKitWebhook,
  handleProviderEvent,
  handleVaultRoutes,
  initialBillPolicy,
  initialCallingState,
  initialCompanionSync,
  initialConciergeVerticals,
  initialConciergeVoice,
  replyInviteLookup,
  type EnclaveAuditEntry,
  type EnclaveCompanionAreaRecord,
  type EnclaveDocumentRecord,
  type EnclaveHouseholdState,
  type EnclaveSessionInfo,
  type GraceEnclaveEmulatorOptions as RouteOptions,
  type GraceEnclaveEmulatorState,
  type ReplyFn,
  type RouteContext,
} from "./grace-enclave-routes.ts";
import { MEDIA_CONTENT_PATH, MOST_MEDIA_BYTES } from "./grace-enclave-media.ts";
import {
  decodeConciergeVoiceBody,
  sha256Hex,
  type ActorRole,
  type EnclaveCallerRole,
} from "./grace-enclave-schemas.ts";

export type {
  EnclaveAuditEntry,
  EnclaveCompanionAreaRecord,
  EnclaveDocumentRecord,
  EnclaveHouseholdState,
  GraceEnclaveEmulatorState,
};

export interface GraceEnclaveEmulatorOptions extends EmulatorOptions, RouteOptions {}

const MOST_BODY_BYTES = 128 * 1024;
export const EMULATOR_SYSTEM_SECRET = "emu-system-actor-secret";

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cache-control": "private, no-store",
};

const VALID_ACTOR_ROLES: ReadonlySet<string> = new Set<ActorRole>([
  "SeniorOwner",
  "PrimaryCaregiver",
  "CaregiverEditor",
  "FamilyMember",
  "CareHelper",
  "ConciergeAgent",
]);

function deriveOwnerHouseholdNum(householdId: string): number {
  const digest = sha256Hex(householdId);
  return 1 + (Number.parseInt(digest.slice(0, 8), 16) % 1_000_000);
}

function createHousehold(householdId: string): EnclaveHouseholdState {
  return {
    householdId,
    ownerHouseholdNum: deriveOwnerHouseholdNum(householdId),
    hdekStatus: "HdekActive",
    kmsKeyArn: `arn:aws:kms:us-east-1:000000000000:key/hdek-${householdId}`,
    audit: [],
    sealedSeq: 0,
    merkleBatches: [],
    carePlan: "Collaborative",
    vaultMode: "SeniorFull",
    vaultEpoch: 1,
    circleRevision: 1,
    circleMembers: {
      senior: {
        memberId: "senior",
        name: "Margaret",
        role: "SeniorOwner",
        status: "ActiveMember",
        callsHer: "Margaret",
        photoHash: "",
        hasCompanion: false,
        canViewScreen: false,
        canControlScreen: false,
        isVaultExecutor: false,
      },
      susan: {
        memberId: "susan",
        name: "Susan",
        role: "PrimaryCaregiver",
        status: "ActiveMember",
        callsHer: "Mom",
        photoHash: "",
        hasCompanion: true,
        canViewScreen: false,
        canControlScreen: false,
        isVaultExecutor: true,
      },
    },
    circleExtras: {
      managedPlanRequested: false,
      proposedSeniorPhoto: "",
      openProblems: [],
      homeHazard: null,
      helpAlert: null,
      alertsSent: 0,
      lastAccessChange: null,
    },
    householdParity: {},
    videoCallingEnabled: false,
    calling: initialCallingState(true),
    vaultEnvelopes: {},
    vaultRecovery: {
      escrowed: false,
      recoveryPhase: "RecoveryIdle",
      recoveryElapsedHours: 0,
      vetoCount: 0,
      enclaveShareCommitmentHex: null,
      executorShareCommitmentHex: null,
    },
    documents: {},
    householdFiles: [],
    conciergeTasks: {},
    conciergeVoice: initialConciergeVoice(),
    conciergeVoiceHistory: [],
    providerOperations: [],
    providerEventInbox: [],
    rideDispatch: [],
    conciergeVerticals: initialConciergeVerticals(),
    companion: initialCompanionSync(),
    pushTokens: [],
    reminders: {},
    remindersRevision: 0,
    wellness: { quietHours: false, optedOut: false, checkInsToday: 0, activeModule: null },
    wellnessRevision: 0,
    deviceHardening: { platform: "AospGraceTablet", enrolled: false, attested: false, vaultLocked: true, wipePhase: "Normal" },
    deviceHardeningRevision: 0,
    b2bEnrolled: false,
    b2bQuestionnaires: [],
    zoneTwoState: {
      dispatchedCount: 0,
      blockedCount: 0,
      stripeSentCount: 0,
      pushSentCount: 0,
      lastDecision: "ScrubIdle",
      lastSentVendor: "",
      lastSentField: "",
      lastSentValue: "",
    },
    carrierInboundRejected: 0,
  };
}

function createSeededPhase2Household(): EnclaveHouseholdState {
  const hh = createHousehold(SEED_PHASE2.householdId);
  hh.carePlan = SEED_PHASE2.careCircle.carePlan;
  hh.vaultMode = SEED_PHASE2.careCircle.vaultMode;
  hh.circleMembers = {
    [SEED_PHASE2.careCircle.senior.memberId]: {
      memberId: SEED_PHASE2.careCircle.senior.memberId,
      name: SEED_PHASE2.careCircle.senior.name,
      role: SEED_PHASE2.careCircle.senior.role,
      status: "ActiveMember",
      callsHer: "Margaret",
      photoHash: "",
      hasCompanion: false,
      canViewScreen: false,
      canControlScreen: false,
      isVaultExecutor: false,
    },
    [SEED_PHASE2.careCircle.primaryCaregiver.memberId]: {
      memberId: SEED_PHASE2.careCircle.primaryCaregiver.memberId,
      name: SEED_PHASE2.careCircle.primaryCaregiver.name,
      role: SEED_PHASE2.careCircle.primaryCaregiver.role,
      status: "ActiveMember",
      callsHer: SEED_PHASE2.careCircle.primaryCaregiver.callsHer,
      photoHash: "",
      hasCompanion: true,
      canViewScreen: SEED_PHASE2.careCircle.primaryCaregiver.canViewScreen,
      canControlScreen: SEED_PHASE2.careCircle.primaryCaregiver.canControlScreen,
      isVaultExecutor: SEED_PHASE2.careCircle.primaryCaregiver.isVaultExecutor,
    },
    [SEED_PHASE2.careCircle.helper.memberId]: {
      memberId: SEED_PHASE2.careCircle.helper.memberId,
      name: SEED_PHASE2.careCircle.helper.name,
      role: SEED_PHASE2.careCircle.helper.role,
      status: "ActiveMember",
      callsHer: SEED_PHASE2.careCircle.helper.callsHer,
      photoHash: "",
      hasCompanion: true,
      canViewScreen: SEED_PHASE2.careCircle.helper.canViewScreen,
      canControlScreen: SEED_PHASE2.careCircle.helper.canControlScreen,
      isVaultExecutor: SEED_PHASE2.careCircle.helper.isVaultExecutor,
    },
    [SEED_PHASE2.careCircle.pendingInvite.memberId]: {
      memberId: SEED_PHASE2.careCircle.pendingInvite.memberId,
      name: SEED_PHASE2.careCircle.pendingInvite.name,
      role: SEED_PHASE2.careCircle.pendingInvite.role,
      status: "InvitedMember",
      callsHer: "Margaret",
      photoHash: "",
      hasCompanion: false,
      canViewScreen: SEED_PHASE2.careCircle.pendingInvite.grants.screen,
      canControlScreen: SEED_PHASE2.careCircle.pendingInvite.grants.help,
      isVaultExecutor: false,
    },
  };
  hh.vaultEnvelopes[SEED_PHASE2.vault.sealedItemId] = {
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
  };
  hh.vaultRecovery = {
    escrowed: true,
    recoveryPhase: "RecoveryIdle",
    recoveryElapsedHours: 0,
    vetoCount: 0,
    enclaveShareCommitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex,
    executorShareCommitmentHex: null,
  };
  for (const doc of SEED_PHASE2.documents) {
    hh.documents[doc.documentId] = {
      documentId: doc.documentId,
      docCategory: doc.docCategory,
      versionNumber: 1,
      visibilityScope: doc.visibilityScope,
      agentContextAllowed: true,
      externalCallShareable: false,
      highSensitivity: false,
      indexedForRag: true,
      quarantineStatus: "VerifiedDoc",
      quarantineCount: 0,
      stepUpLeaseUntil: null,
      stepUpLeaseRemainingMin: 0,
      ciphertextHex: doc.ciphertextHex,
    };
  }
  hh.conciergeVerticals = {
    rides: {
      fareCapCents: SEED_PHASE2.rides.fareCapCents,
      trips: [
        {
          id: SEED_PHASE2.rides.enclaveRideId,
          tripRef: SEED_PHASE2.rides.uberTripId,
          provider: "UberHealth",
          destination: SEED_PHASE2.rides.destination,
          status: "quoted",
        },
      ],
    },
    grocery: {
      orders: [
        {
          id: SEED_PHASE2.grocery.cartId,
          orderRef: SEED_PHASE2.grocery.orderId,
          channel: SEED_PHASE2.grocery.channel,
          totalCents: SEED_PHASE2.grocery.totalCents,
          deliveryAddress: SEED_PHASE2.grocery.deliveryAddress,
          itemSkus: [...SEED_PHASE2.grocery.itemSkus],
          status: "reviewable",
        },
      ],
      staples: [{ stapleName: SEED_PHASE2.grocery.stapleName, everyDays: SEED_PHASE2.grocery.stapleEveryDays }],
    },
    medications: {
      meds: SEED_PHASE2.medications.map((m) => ({
        medId: m.medId,
        name: m.name,
        rxCui: m.rxcui,
        rxcui: m.rxcui,
        daysSupply: m.daysSupply,
        refillsLeft: m.refillsLeft,
        controlled: m.controlled,
        expectedCopay: m.expectedCopay,
      })),
    },
    "bill-pay": {
      ...initialBillPolicy(),
      payments: [
        {
          paymentRef: SEED_PHASE2.billPay.portalPaymentId,
          payeeRef: SEED_PHASE2.billPay.portalPayeeRef,
          amountCents: SEED_PHASE2.billPay.portalAmountCents,
          status: "dispatched",
        },
      ],
      pendingBill: {
        payeeRef: SEED_PHASE2.billPay.pendingCoSignPayee,
        amountCents: SEED_PHASE2.billPay.pendingCoSignAmountCents,
        phase: "AwaitingCaregiverCoSign",
      },
      rollingAvgCents: SEED_PHASE2.billPay.plaidRollingAveragesCents[SEED_PHASE2.householdId] ?? 14250,
    },
    "home-services": {
      homeAddress: SEED_PHASE2.homeServices.homeAddress,
      serviceCapCents: SEED_PHASE2.homeServices.serviceCapCents,
      trustedPros: [SEED_PHASE2.homeServices.trustedProId],
      searches: [],
      jobs: [
        {
          jobId: SEED_PHASE2.homeServices.jobId,
          category: SEED_PHASE2.homeServices.category,
          summary: SEED_PHASE2.homeServices.summary,
          status: "open",
        },
      ],
    },
    "human-desk": { tickets: [], verified: false },
  };
  hh.companion.digest = {
    revision: 1,
    data: {
      seniorName: SEED_PHASE2.careCircle.senior.name,
      online: true,
      batteryPct: 92,
    },
  };
  appendAudit(hh, "Auth", "AllowAudit", "AuditEnclaveService", "enclave.household.genesis");
  appendAudit(hh, "Phi", "AllowAudit", "AuditEnclaveService", "enclave.household.initialized", true);
  return hh;
}

function getOrCreateHousehold(state: GraceEnclaveEmulatorState, householdId: string): EnclaveHouseholdState {
  const existing = state.households[householdId];
  if (existing) return existing;
  const created = createHousehold(householdId);
  state.households[householdId] = created;
  return created;
}

function resolveRoleOverride(req: ParsedRequest, systemActorSecret: string): EnclaveCallerRole | undefined {
  const sysHeader = typeof req.headers["x-grace-system-secret"] === "string"
    ? req.headers["x-grace-system-secret"].trim()
    : "";
  if (sysHeader.length > 0 && sysHeader === systemActorSecret) return "SystemService";
  const roleHeader = typeof req.headers["x-grace-actor-role"] === "string"
    ? req.headers["x-grace-actor-role"].trim()
    : "";
  if (VALID_ACTOR_ROLES.has(roleHeader)) return roleHeader as ActorRole;
  return undefined;
}

async function resolveSession(
  req: ParsedRequest,
  token: string | undefined,
  namespace: string | undefined,
  options: GraceEnclaveEmulatorOptions,
  systemActorSecret: string,
): Promise<EnclaveSessionInfo | undefined> {
  if (!token) return undefined;
  const roleOverride = resolveRoleOverride(req, systemActorSecret);
  const staticUser = options.allowedStaticTokens?.[token];
  if (staticUser) {
    return {
      accountId: staticUser.id,
      email: staticUser.email,
      actorRole: roleOverride ?? staticUser.role ?? "SeniorOwner",
      memberId: staticUser.memberId ?? "senior",
      isVaultExecutor: staticUser.isVaultExecutor === true,
    };
  }
  if (options.graceCloudOrigin) {
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: "application/json" };
    if (namespace) headers["x-vibestack-namespace"] = namespace;
    const res = await fetch(`${options.graceCloudOrigin}/api/v1/user`, { headers });
    if (!res.ok) return undefined;
    const raw = (await res.json()) as unknown;
    const rec = asRecord(raw);
    const user = asRecord(rec?.user) ?? asRecord(rec?.data) ?? rec;
    const id = asString(user?.id) ?? asString(rec?.accountId) ?? asString(rec?.id);
    const email = asString(user?.email) ?? asString(rec?.email) ?? "senior@example.invalid";
    if (!id) return undefined;
    return {
      accountId: id,
      email,
      actorRole: roleOverride ?? "SeniorOwner",
      memberId: roleOverride === "PrimaryCaregiver" ? "susan" : "senior",
      isVaultExecutor: roleOverride === "PrimaryCaregiver",
    };
  }
  return {
    accountId: `hh-${sha256Hex(token).slice(0, 12)}`,
    email: "margaret@example.invalid",
    actorRole: roleOverride ?? "SeniorOwner",
    memberId: roleOverride === "PrimaryCaregiver" ? "susan" : "senior",
    isVaultExecutor: roleOverride === "PrimaryCaregiver",
  };
}

const SESSION_COOKIE_PREFIXES = ["__Host-eliza-session=", "eliza-session="] as const;

function extractSingleCookieToken(cookieHeader: string, prefix: string): string | undefined {
  let found: string | undefined;
  for (const segment of cookieHeader.split(";")) {
    const trimmed = segment.trim();
    if (!trimmed.startsWith(prefix)) continue;
    if (found !== undefined) return undefined;
    found = trimmed.slice(prefix.length).trim();
  }
  return found && found.length > 0 ? found : undefined;
}

function extractSessionToken(req: ParsedRequest): string | undefined {
  const rawAuth = req.headers.authorization;
  if (rawAuth !== undefined) {
    if (typeof rawAuth !== "string") return undefined;
    const match = /^Bearer (\S+)$/.exec(rawAuth.trim());
    return match?.[1];
  }
  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
  if (!cookieHeader) return undefined;
  for (const prefix of SESSION_COOKIE_PREFIXES) {
    const present = cookieHeader.split(";").some((part) => part.trim().startsWith(prefix));
    if (present) {
      return extractSingleCookieToken(cookieHeader, prefix);
    }
  }
  return undefined;
}

function handlePublicInviteLookup(req: ParsedRequest, state: GraceEnclaveEmulatorState, reply: ReplyFn): boolean {
  if (req.method !== "GET" || req.pathname !== "/api/product/enclave/companion/pairing/invite") return false;
  const code = (req.query.code ?? "").trim();
  replyInviteLookup(code, state, reply);
  return true;
}

function handleCarrierWebhook(
  req: ParsedRequest,
  state: GraceEnclaveEmulatorState,
  carrierSecret: string,
  reply: ReplyFn,
): boolean {
  if (req.method !== "POST" || req.pathname !== "/api/product/enclave/concierge/voice/carrier") return false;
  const providedSecret = typeof req.headers["x-grace-carrier-secret"] === "string"
    ? req.headers["x-grace-carrier-secret"].trim()
    : "";
  if (!providedSecret || providedSecret !== carrierSecret) {
    reply(401, { error: "carrier_authentication_required" });
    return true;
  }
  const bodyRec = asRecord(req.body) ?? {};
  const decoded = decodeConciergeVoiceBody(bodyRec);
  if (Option.isNone(decoded)) {
    reply(400, { error: "invalid_request", detail: "schema_validation_failed" });
    return true;
  }
  if (decoded.value.action !== "inbound") {
    reply(403, { error: "carrier_action_forbidden" });
    return true;
  }
  const headerHousehold = typeof req.headers["x-grace-household-id"] === "string"
    ? req.headers["x-grace-household-id"].trim()
    : "";
  const householdId = headerHousehold || asString(bodyRec.householdId) || req.query.householdId || "";
  if (!householdId) {
    reply(400, { error: "missing_carrier_household_id" });
    return true;
  }
  const hh = getOrCreateHousehold(state, householdId);
  const isCold = decoded.value.inboundKind === "ColdUnmatchedInbound";
  if (isCold) {
    hh.carrierInboundRejected += 1;
    hh.conciergeVoice.inboundRejectedCount = hh.carrierInboundRejected;
  } else {
    const prev = typeof hh.conciergeVoice.redialRoutedCount === "number" ? hh.conciergeVoice.redialRoutedCount : 0;
    hh.conciergeVoice.redialRoutedCount = prev + 1;
  }
  const { record } = appendAudit(
    hh,
    "VoiceCall",
    isCold ? "DenyAudit" : "AllowAudit",
    "AuditEnclaveService",
    isCold ? "concierge.voice.cold_inbound_rejected" : "concierge.voice.redial_routed",
  );
  reply(200, {
    householdId,
    action: "inbound",
    rejected: isCold,
    coldInboundRejected: hh.carrierInboundRejected,
    state: hh.conciergeVoice,
    auditSeq: record.seq,
  });
  return true;
}

export async function createGraceEnclaveEmulator(
  options: GraceEnclaveEmulatorOptions = {},
): Promise<RunningEmulator<GraceEnclaveEmulatorState>> {
  const carrierSecret = options.carrierWebhookSecret ?? "emu-carrier-webhook-secret";
  const systemActorSecret = options.systemActorSecret ?? EMULATOR_SYSTEM_SECRET;

  return createEmulatorServer<GraceEnclaveEmulatorState>({
    options: { ...options, maxBodyBytes: options.maxBodyBytes ?? MOST_MEDIA_BYTES },
    preflightHeaders: () =>
      "Authorization, Content-Type, Idempotency-Key, X-Request-Id, X-Grace-Request-Id, X-Grace-Carrier-Secret, X-Grace-Household-Id, X-Vibestack-Namespace",
    createInitial: () => ({
      households: {
        [SEED_PHASE2.householdId]: createSeededPhase2Household(),
      },
      invites: {
        [SEED_PHASE2.careCircle.pendingInvite.code]: {
          code: SEED_PHASE2.careCircle.pendingInvite.code,
          householdId: SEED_PHASE2.householdId,
          memberId: SEED_PHASE2.careCircle.pendingInvite.memberId,
          role: SEED_PHASE2.careCircle.pendingInvite.role,
          invitedBy: SEED_PHASE2.careCircle.pendingInvite.invitedBy,
          firstName: SEED_PHASE2.careCircle.pendingInvite.firstName,
          name: SEED_PHASE2.careCircle.pendingInvite.name,
          grants: { ...SEED_PHASE2.careCircle.pendingInvite.grants },
          used: false,
        },
      },
      requestCount: 0,
    }),
    onControl: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/advance-recovery") {
        const body = asRecord(req.body);
        const householdId = asString(body?.householdId)?.trim();
        const hours = asNumber(body?.hours) ?? 72;
        if (!householdId) {
          sendJson(res, 400, { error: "householdId_required" });
          return true;
        }
        const hh = getOrCreateHousehold(ctx.getState(), householdId);
        hh.vaultRecovery.recoveryElapsedHours += hours;
        sendJson(res, 200, { ok: true, householdId, recoveryElapsedHours: hh.vaultRecovery.recoveryElapsedHours });
        return true;
      }
      return false;
    },
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();
      state.requestCount += 1;
      const requestId = typeof req.headers["x-request-id"] === "string"
        ? req.headers["x-request-id"]
        : `enc-${String(state.requestCount)}`;
      const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
      const headers: Record<string, string> = {
        ...SECURITY_HEADERS,
        "x-request-id": requestId,
        ...(origin ? { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", vary: "Origin" } : {}),
      };
      const reply: ReplyFn = (status, body) => {
        sendJson(res, status, body, headers);
      };
      const replyFile: RouteContext["replyFile"] = (bytes, contentType) => {
        sendBytes(res, 200, bytes, contentType, { ...headers, "content-disposition": "attachment" });
      };

      if (req.method === "GET" && req.pathname === "/health") {
        reply(200, { status: "ok", zone: "zone-1-hipaa-phi-enclave", zoneMode: "two-zone-hipaa" });
        return;
      }
      if (req.headers["cf-ray"] !== undefined || req.headers["cf-connecting-ip"] !== undefined) {
        reply(403, { error: "orange_cloud_proxy_forbidden", zone: "zone-1-hipaa-phi-enclave" });
        return;
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          ...headers,
          "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
          "access-control-allow-headers":
            "Authorization, Content-Type, Idempotency-Key, X-Request-Id, X-Grace-Request-Id, X-Grace-Carrier-Secret, X-Grace-Household-Id, X-Vibestack-Namespace",
        });
        res.end();
        return;
      }
      if (req.pathname.startsWith("/api/product/enclave/emergency")) {
        reply(404, { error: "not_found" });
        return;
      }
      if (req.pathname !== MEDIA_CONTENT_PATH && req.rawBytes.byteLength > MOST_BODY_BYTES) {
        reply(413, { error: "payload_too_large", maxBytes: MOST_BODY_BYTES });
        return;
      }
      if (handlePublicInviteLookup(req, state, reply)) return;
      if (handleCarrierWebhook(req, state, carrierSecret, reply)) return;
      if (handleLiveKitWebhook(req, state, options, reply)) return;
      if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/provider-events") {
        handleProviderEvent(req, state, systemActorSecret, reply);
        return;
      }

      const nsHeader =
        req.explicitNamespace ??
        (typeof req.headers["x-vibestack-namespace"] === "string"
          ? req.headers["x-vibestack-namespace"].trim() || undefined
          : undefined);
      const session = await resolveSession(req, extractSessionToken(req), nsHeader, options, systemActorSecret);
      if (!session) {
        reply(401, { error: "authentication_required" });
        return;
      }
      const hh = getOrCreateHousehold(state, session.accountId);
      const routeCtx: RouteContext = { req, state, hh, session, options, reply, replyFile, namespace: nsHeader };

      if (handleHealthRoute(routeCtx)) return;
      // spec/shared/careCircle.md, "The senior owner always exists and only the senior or primary caregiver may invite"
      if (hh.circleMembers[session.memberId]?.status === "WaitingForHerYes" && req.pathname !== "/api/product/enclave/companion/pairing") {
        reply(403, { error: "care_circle_membership_denied", reason: "care_circle_waiting_for_her_yes" });
        return;
      }
      if (handleAuditChainRoute(routeCtx)) return;
      if (hh.hdekStatus === "HdekDestroyed") {
        reply(403, { error: "household_shredded", reason: "HdekNotActive", hdekStatus: hh.hdekStatus });
        return;
      }
      if (await handleCoreAndPrivacyRoutes(routeCtx)) return;
      if (await handleCareCallingRoutes(routeCtx)) return;
      if (handleVaultRoutes(routeCtx)) return;
      if (handleDocumentsRoutes(routeCtx)) return;
      if (await handleConciergeRoutes(routeCtx)) return;
      if (handleCompanionAndPlatformRoutes(routeCtx)) return;
      reply(404, { error: "not_found" });
    },
  });
}
