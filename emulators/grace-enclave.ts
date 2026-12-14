import { Option } from "effect";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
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
import {
  decodeCompanionPairingBody,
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
    calling: {
      callId: 0,
      configured: true,
      videoCallingEnabled: false,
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
    },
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
    conciergeTasks: {},
    conciergeVoice: {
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
    },
    conciergeVoiceHistory: [],
    providerOperations: [],
    providerEventInbox: [],
    rideDispatch: [],
    conciergeVerticals: {
      rides: { trips: [] },
      grocery: { orders: [] },
      medications: { meds: [] },
      "bill-pay": initialBillPolicy(),
      "home-services": { searches: [], jobs: [] },
      "human-desk": { tickets: [], verified: false },
    },
    companion: {
      digest: { revision: 0, data: {} },
      calendar: { revision: 0, data: {} },
      services: { revision: 0, data: {} },
      notifications: { revision: 0, data: {} },
      pairing: { revision: 0, data: {} },
      media: { revision: 0, data: {} },
    },
    pushTokens: [],
    reminders: {},
    remindersRevision: 0,
    wellness: { quietHours: false, optedOut: false, checkInsToday: 0, activeModule: null },
    deviceHardening: { platform: "AospGraceTablet", enrolled: false, attested: false, vaultLocked: true, wipePhase: "Normal" },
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
    if (namespace) headers["x-emulator-namespace"] = namespace;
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

function extractSessionToken(req: ParsedRequest): string | undefined {
  const bearer = bearerToken(req.headers);
  if (bearer) return bearer;
  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
  if (!cookieHeader) return undefined;
  const matches: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if ((name === "__Host-eliza-session" || name === "eliza-session") && val.length > 0) {
      matches.push(val);
    }
  }
  return matches.length === 1 ? matches[0] : undefined;
}

function handleInviteLookup(req: ParsedRequest, state: GraceEnclaveEmulatorState, reply: ReplyFn): boolean {
  const isGetLookup = req.method === "GET" && req.pathname === "/api/product/enclave/companion/pairing/invite";
  const isPostLookup = req.method === "POST" && req.pathname === "/api/product/enclave/companion/pairing/lookup";
  const bodyRec = asRecord(req.body);
  const decodedPairing =
    req.method === "POST" && req.pathname === "/api/product/enclave/companion/pairing"
      ? decodeCompanionPairingBody(req.body)
      : Option.none();
  const isPairingActionLookup =
    Option.isSome(decodedPairing) && decodedPairing.value.action === "lookupInvite";
  if (!isGetLookup && !isPostLookup && !isPairingActionLookup) return false;
  const bodyCode = isPairingActionLookup && Option.isSome(decodedPairing)
    ? "code" in decodedPairing.value
      ? decodedPairing.value.code
      : "data" in decodedPairing.value && typeof decodedPairing.value.data.code === "string"
        ? decodedPairing.value.data.code
        : undefined
    : isPostLookup
      ? asString(bodyRec?.code)
      : undefined;
  const code = (isGetLookup ? req.query.code : bodyCode)?.trim() ?? "";
  if (!code) {
    reply(400, { error: "invalid_request", detail: "missing_invite_code" });
    return true;
  }
  const invite = state.invites[code];
  if (!invite || invite.used) {
    reply(404, { error: "invite_not_found" });
    return true;
  }
  reply(200, {
    valid: true,
    inviteId: invite.code,
    code: invite.code,
    householdId: invite.householdId,
    memberId: invite.memberId,
    role: invite.role,
    invitedBy: invite.invitedBy,
    invitedName: invite.invitedBy,
    firstName: invite.firstName,
    seniorName: invite.firstName,
    seniorDisplayName: invite.firstName,
    status: "InvitedMember",
    expiresAt: new Date(1764000000000 + 7 * 86_400_000).toISOString(),
    grants: {
      call: true,
      screen: invite.role !== "FamilyMember",
      help: invite.role === "PrimaryCaregiver",
      calendar: true,
      alerts: true,
    },
  });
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
    options,
    createInitial: () => ({
      households: {},
      invites: {
        [SEED_PHASE2.careCircle.pendingInvite.code]: {
          code: SEED_PHASE2.careCircle.pendingInvite.code,
          householdId: SEED_PHASE2.householdId,
          memberId: SEED_PHASE2.careCircle.pendingInvite.memberId,
          role: SEED_PHASE2.careCircle.pendingInvite.role,
          invitedBy: SEED_PHASE2.careCircle.pendingInvite.invitedBy,
          firstName: SEED_PHASE2.careCircle.pendingInvite.firstName,
          name: SEED_PHASE2.careCircle.pendingInvite.firstName,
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
          "access-control-allow-headers": "Authorization, Content-Type, Idempotency-Key, X-Request-Id",
        });
        res.end();
        return;
      }
      if (req.pathname.startsWith("/api/product/enclave/emergency")) {
        reply(404, { error: "not_found" });
        return;
      }
      if (handleInviteLookup(req, state, reply)) return;
      if (handleCarrierWebhook(req, state, carrierSecret, reply)) return;
      if (handleLiveKitWebhook(req, state, options, reply)) return;
      if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/provider-events") {
        handleProviderEvent(req, state, systemActorSecret, reply);
        return;
      }

      const nsHeader = typeof req.headers["x-emulator-namespace"] === "string" ? req.headers["x-emulator-namespace"] : undefined;
      const session = await resolveSession(req, extractSessionToken(req), nsHeader, options, systemActorSecret);
      if (!session) {
        reply(401, { error: "authentication_required" });
        return;
      }
      const hh = getOrCreateHousehold(state, session.accountId);
      const routeCtx: RouteContext = { req, state, hh, session, options, reply };

      if (handleHealthRoute(routeCtx)) return;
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
