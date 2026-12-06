import { createHash } from "node:crypto";
import {
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";

export interface EnclaveAuditEntry {
  readonly seq: number;
  readonly householdId: string;
  readonly actor: string;
  readonly category: string;
  readonly summary: string;
  readonly prevHash: string;
  readonly hash: string;
  readonly retentionDays: number;
}

export interface EnclaveDocumentRecord {
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly mimeType: string;
  readonly quarantined: boolean;
  readonly createdAt: string;
}

export interface EnclaveCompanionAreaRecord {
  revision: number;
  data: Readonly<Record<string, unknown>>;
}

export interface EnclaveHouseholdState {
  readonly householdId: string;
  hdekStatus: "Active" | "Shredded";
  readonly kmsKeyArn: string;
  audit: EnclaveAuditEntry[];
  circle: Record<string, unknown>;
  calling: Record<string, unknown>;
  benefits: Record<string, unknown>;
  vaultEnvelopes: Record<string, unknown>[];
  vaultRecovery: Record<string, unknown>;
  documents: Record<string, EnclaveDocumentRecord>;
  conciergeTasks: Record<string, unknown>[];
  conciergeVoice: Record<string, unknown>;
  conciergeVerticals: Record<string, Record<string, unknown>>;
  companion: Record<string, EnclaveCompanionAreaRecord>;
  carrierInboundRejected: number;
}

export interface GraceEnclaveEmulatorState {
  households: Record<string, EnclaveHouseholdState>;
  requestCount: number;
}

export interface GraceEnclaveEmulatorOptions extends EmulatorOptions {
  readonly graceCloudOrigin?: string;
  readonly carrierWebhookSecret?: string;
  readonly kmsEndpointUrl?: string;
  readonly s3EndpointUrl?: string;
  readonly s3PhiBucket?: string;
  readonly allowedStaticTokens?: Readonly<Record<string, { readonly id: string; readonly email: string }>>;
}

interface EnclaveSessionInfo {
  readonly accountId: string;
  readonly email: string;
}

type ReplyFn = (status: number, body: unknown) => void;

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cache-control": "private, no-store",
};

const COMPANION_AREAS = new Set(["digest", "calendar", "services", "notifications", "pairing", "media"]);
const CONCIERGE_VERTICALS = new Set(["rides", "grocery", "medications", "bill-pay", "home-services", "human-desk"]);

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function createHousehold(householdId: string): EnclaveHouseholdState {
  return {
    householdId,
    hdekStatus: "Active",
    kmsKeyArn: `arn:aws:kms:us-east-1:000000000000:key/hdek-${householdId}`,
    audit: [],
    circle: {
      carePlan: "Together",
      managedPlanRequested: false,
      people: [
        { id: "susan", name: "Susan", role: "PrimaryCaregiver", access: "Full", callsHer: "Mom", benefitsAccess: true },
      ],
      seniorPhotoHash: "",
      pendingSeniorPhotoHash: "",
      homeHazard: null,
      helpAlert: null,
    },
    calling: { phase: "Idle", activeCall: null, screenShare: "Off", missedCount: 0 },
    benefits: { facts: {}, cases: {}, catalogLoaded: true, editorAccess: true },
    vaultEnvelopes: [],
    vaultRecovery: { status: "Idle" },
    documents: {},
    conciergeTasks: [],
    conciergeVoice: { phase: "Idle", calls: [], coldInboundRejected: 0 },
    conciergeVerticals: {
      rides: { trips: [] },
      grocery: { orders: [] },
      medications: { items: [], labels: {} },
      "bill-pay": { payments: [], rollingAverageCents: 14250 },
      "home-services": { searches: [], hires: [] },
      "human-desk": { tickets: [] },
    },
    companion: {
      digest: { revision: 0, data: {} },
      calendar: { revision: 0, data: {} },
      services: { revision: 0, data: {} },
      notifications: { revision: 0, data: {} },
      pairing: { revision: 0, data: {} },
      media: { revision: 0, data: {} },
    },
    carrierInboundRejected: 0,
  };
}

function appendAudit(household: EnclaveHouseholdState, actor: string, category: string, summary: string): EnclaveAuditEntry {
  const prev = household.audit.at(-1);
  const seq = (prev?.seq ?? 0) + 1;
  const prevHash = prev?.hash ?? "0".repeat(64);
  const hash = sha256Hex(`${prevHash}|${String(seq)}|${household.householdId}|${actor}|${category}|${summary}`);
  const entry: EnclaveAuditEntry = {
    seq,
    householdId: household.householdId,
    actor,
    category,
    summary,
    prevHash,
    hash,
    retentionDays: 2190,
  };
  household.audit.push(entry);
  return entry;
}

function getOrCreateHousehold(state: GraceEnclaveEmulatorState, householdId: string): EnclaveHouseholdState {
  const existing = state.households[householdId];
  if (existing) return existing;
  const created = createHousehold(householdId);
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
    return { accountId: staticUser.id, email: staticUser.email };
  }
  if (options.graceCloudOrigin) {
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: "application/json" };
    if (namespace) headers["x-emulator-namespace"] = namespace;
    const res = await fetch(`${options.graceCloudOrigin}/api/v1/user`, { headers });
    if (!res.ok) return undefined;
    const raw = (await res.json()) as unknown;
    const rec = asRecord(raw);
    const user = asRecord(rec?.user) ?? rec;
    const id = asString(user?.id) ?? asString(rec?.accountId) ?? asString(rec?.id);
    const email = asString(user?.email) ?? asString(rec?.email) ?? "senior@example.invalid";
    if (!id) return undefined;
    return { accountId: id, email };
  }
  return { accountId: `hh-${sha256Hex(token).slice(0, 12)}`, email: "margaret@example.invalid" };
}

function applyCircleAction(circle: Record<string, unknown>, body: Readonly<Record<string, unknown>>): void {
  const action = asString(body.action) ?? "";
  if (action === "changeCarePlan" && asString(body.carePlan)) {
    circle.carePlan = asString(body.carePlan);
  } else if (action === "requestManagedPlan") {
    circle.managedPlanRequested = true;
  } else if (action === "declineManagedPlan") {
    circle.managedPlanRequested = false;
  } else if (action === "offerSeniorPhoto" && asString(body.hash)) {
    circle.pendingSeniorPhotoHash = asString(body.hash);
  } else if (action === "answerSeniorPhoto") {
    if (body.use === true && typeof circle.pendingSeniorPhotoHash === "string") {
      circle.seniorPhotoHash = circle.pendingSeniorPhotoHash;
    }
    circle.pendingSeniorPhotoHash = "";
  } else if (action === "chooseCallsHer" && asString(body.memberId) && asString(body.word)) {
    const people = Array.isArray(circle.people) ? circle.people : [];
    for (const item of people) {
      const person = asRecord(item);
      if (person && person.id === body.memberId) {
        person.callsHer = asString(body.word);
      }
    }
  } else if (action === "reportHomeHazard") {
    circle.homeHazard = { kind: asString(body.kind) ?? "Other", open: true };
  } else if (action === "closeHomeHazard") {
    circle.homeHazard = null;
  } else if (action === "askSusanForHelp") {
    circle.helpAlert = { status: "Asking", concern: asString(body.concern) ?? "General" };
  } else if (action === "confirmSusanAlert") {
    circle.helpAlert = { status: "Confirmed", concern: asString(body.concern) ?? "General", number: body.number ?? 1 };
  } else if (action === "susanAlertTimedOut") {
    circle.helpAlert = { status: "TimedOut", concern: asString(body.concern) ?? "General" };
  } else if (action === "susanAlertOffline") {
    circle.helpAlert = { status: "Offline", concern: asString(body.concern) ?? "General" };
  } else if (action === "susanAlertBackOnline") {
    circle.helpAlert = { status: "Retrying", concern: asString(body.concern) ?? "General" };
  } else if (action === "closeHelpAlert") {
    circle.helpAlert = null;
  } else if (
    action === "pairCompanion" ||
    action === "setAccess" ||
    action === "setBenefitsAccess" ||
    action === "setPhoto" ||
    action === "invite" ||
    action === "revoke"
  ) {
    circle.lastMutation = { action, ...body };
  }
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
    const body = asRecord(req.body) ?? {};
    const entry = appendAudit(
      hh,
      asString(body.actor) ?? session.email,
      asString(body.category) ?? "Audit",
      asString(body.summary) ?? "audit_event",
    );
    reply(200, { householdId, entry, auditSeq: entry.seq });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/phi/route") {
    const body = asRecord(req.body) ?? {};
    const endpoint = asString(body.endpoint) ?? "";
    const zoneOne = body.zoneOneBaa === true || endpoint.includes("enclave");
    if (!zoneOne) {
      const entry = appendAudit(hh, session.email, "Phi", `Denied non-BAA PHI route: ${endpoint}`);
      reply(403, { error: "phi_route_denied", auditSeq: entry.seq });
      return true;
    }
    const entry = appendAudit(hh, session.email, "Phi", `Allowed Zone-1 PHI route: ${endpoint}`);
    reply(200, { householdId, allowed: true, zone: "Zone1", auditSeq: entry.seq });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/zone2/dispatch") {
    const body = asRecord(req.body) ?? {};
    const payload = asString(body.payload) ?? JSON.stringify(body);
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(payload)) {
      const entry = appendAudit(hh, session.email, "Phi", "Blocked Zone-2 dispatch containing raw SSN");
      reply(403, { error: "phi_leak_detected", auditSeq: entry.seq });
      return true;
    }
    const entry = appendAudit(hh, session.email, "Phi", "Dispatched scrubbed Zone-2 payload");
    reply(200, { householdId, dispatched: true, scrubbed: true, auditSeq: entry.seq });
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/product/enclave/privacy/shred") {
    if (options.kmsEndpointUrl) {
      const kmsRes = await fetch(new URL("/", options.kmsEndpointUrl), {
        method: "POST",
        headers: {
          "content-type": "application/x-amz-json-1.1",
          "x-amz-target": "TrentService.ScheduleKeyDeletion",
        },
        body: JSON.stringify({ KeyId: hh.kmsKeyArn, PendingWindowInDays: 7, householdId }),
      });
      if (!kmsRes.ok) {
        reply(503, { error: "crypto_shred_unavailable" });
        return true;
      }
    }
    if (options.s3EndpointUrl) {
      const bucket = options.s3PhiBucket ?? "grace-phi-enclave";
      const s3Res = await fetch(
        new URL(`/${encodeURIComponent(bucket)}/households/${encodeURIComponent(householdId)}`, options.s3EndpointUrl),
        { method: "DELETE" },
      );
      if (!s3Res.ok) {
        reply(503, { error: "crypto_shred_unavailable" });
        return true;
      }
    }
    hh.hdekStatus = "Shredded";
    hh.documents = {};
    hh.vaultEnvelopes = [];
    const entry = appendAudit(hh, session.email, "Privacy", `Cryptographically shredded H-DEK ${hh.kmsKeyArn}`);
    reply(200, {
      householdId,
      hdekStatus: hh.hdekStatus,
      kmsScheduledDeletion: true,
      s3ObjectsPurged: true,
      auditSeq: entry.seq,
    });
    return true;
  }
  return false;
}

function handleCareVaultDocumentRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  requestCount: number,
  reply: ReplyFn,
): boolean {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/circle") {
    if (req.method === "GET") {
      reply(200, { householdId, state: hh.circle });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "update";
      applyCircleAction(hh.circle, body);
      const entry = appendAudit(hh, session.email, "CareCircle", `circle:${action}`);
      reply(200, { householdId, action, state: hh.circle, auditSeq: entry.seq });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/calling") {
    if (req.method === "GET") {
      reply(200, { householdId, glance: { phase: hh.calling.phase, missedCount: hh.calling.missedCount }, state: hh.calling });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? asString(asRecord(body.event)?.type) ?? "event";
      hh.calling = { ...hh.calling, lastAction: action, ...(asString(body.phase) ? { phase: asString(body.phase) } : {}) };
      const entry = appendAudit(hh, session.email, "Calling", `calling:${action}`);
      reply(200, {
        householdId,
        glance: { phase: hh.calling.phase, missedCount: hh.calling.missedCount },
        state: hh.calling,
        out: [],
        auditSeq: entry.seq,
      });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/benefits") {
    if (req.method === "GET") {
      reply(200, { householdId, glance: { caseCount: Object.keys(asRecord(hh.benefits.cases) ?? {}).length }, nextQuestion: null, state: hh.benefits });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "update";
      const factKey = asString(body.key);
      const caseId = asString(body.caseId);
      if (action === "setFact" && factKey) {
        const facts = asRecord(hh.benefits.facts) ?? {};
        facts[factKey] = body.value;
        hh.benefits.facts = facts;
      } else if (action === "prepareCase" && caseId) {
        const cases = asRecord(hh.benefits.cases) ?? {};
        cases[caseId] = { caseId, programId: asString(body.programId) ?? "liheap", status: "Prepared" };
        hh.benefits.cases = cases;
      }
      const entry = appendAudit(hh, session.email, "Benefits", `benefits:${action}`);
      reply(200, {
        householdId,
        action,
        glance: { caseCount: Object.keys(asRecord(hh.benefits.cases) ?? {}).length },
        nextQuestion: null,
        state: hh.benefits,
        auditSeq: entry.seq,
      });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/vault/envelopes") {
    if (req.method === "GET") {
      reply(200, { householdId, envelopes: hh.vaultEnvelopes });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      hh.vaultEnvelopes.push(body);
      const entry = appendAudit(hh, session.email, "Vault", "Stored sealed vault envelope");
      reply(200, { householdId, count: hh.vaultEnvelopes.length, auditSeq: entry.seq });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/vault/recovery") {
    if (req.method === "GET") {
      reply(200, { householdId, state: hh.vaultRecovery });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      hh.vaultRecovery = { ...hh.vaultRecovery, ...body };
      const entry = appendAudit(hh, session.email, "Vault", `vault_recovery:${asString(body.action) ?? "update"}`);
      reply(200, { householdId, state: hh.vaultRecovery, auditSeq: entry.seq });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/documents") {
    if (req.method === "GET") {
      reply(200, { householdId, documents: Object.values(hh.documents) });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const id = asString(body.id) ?? `doc-${String(Object.keys(hh.documents).length + 1)}`;
      const doc: EnclaveDocumentRecord = {
        id,
        title: asString(body.title) ?? "Untitled Document",
        kind: asString(body.kind) ?? "Document",
        mimeType: asString(body.mimeType) ?? "application/pdf",
        quarantined: body.quarantined === true,
        createdAt: new Date(1764000000000 + requestCount * 1000).toISOString(),
      };
      hh.documents[id] = doc;
      const entry = appendAudit(hh, session.email, "Documents", `Saved document ${id}`);
      reply(200, { householdId, document: doc, auditSeq: entry.seq });
      return true;
    }
    if (req.method === "DELETE") {
      const id = req.query.id ?? "";
      delete hh.documents[id];
      const entry = appendAudit(hh, session.email, "Documents", `Deleted document ${id}`);
      reply(200, { householdId, deleted: true, id, auditSeq: entry.seq });
      return true;
    }
  }
  return false;
}

function handleConciergeAndCompanionRoutes(
  req: ParsedRequest,
  hh: EnclaveHouseholdState,
  session: EnclaveSessionInfo,
  reply: ReplyFn,
): boolean {
  const { householdId } = hh;
  if (req.pathname === "/api/product/enclave/concierge/tasks") {
    if (req.method === "GET") {
      reply(200, { householdId, tasks: hh.conciergeTasks });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      hh.conciergeTasks.push(body);
      const entry = appendAudit(hh, session.email, "Concierge", `task:${asString(body.action) ?? "create"}`);
      reply(200, { householdId, tasks: hh.conciergeTasks, auditSeq: entry.seq });
      return true;
    }
  }
  if (req.pathname === "/api/product/enclave/concierge/voice") {
    if (req.method === "GET") {
      reply(200, { householdId, state: hh.conciergeVoice });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body) ?? {};
      const action = asString(body.action) ?? "update";
      hh.conciergeVoice = { ...hh.conciergeVoice, lastAction: action };
      const entry = appendAudit(hh, session.email, "VoiceCall", `voice:${action}`);
      reply(200, { householdId, action, state: hh.conciergeVoice, auditSeq: entry.seq });
      return true;
    }
  }
  const verticalPrefix = "/api/product/enclave/concierge/";
  if (req.pathname.startsWith(verticalPrefix)) {
    const vertical = req.pathname.slice(verticalPrefix.length);
    const vState = CONCIERGE_VERTICALS.has(vertical) ? hh.conciergeVerticals[vertical] : undefined;
    if (vState) {
      if (req.method === "GET") {
        reply(200, { householdId, vertical, state: vState });
        return true;
      }
      if (req.method === "POST") {
        const body = asRecord(req.body) ?? {};
        const action = asString(body.action) ?? "update";
        vState.lastAction = action;
        vState.lastPayload = body;
        const entry = appendAudit(hh, session.email, "Concierge", `${vertical}:${action}`);
        reply(200, { householdId, vertical, action, state: vState, result: { ok: true }, auditSeq: entry.seq });
        return true;
      }
    }
  }
  const companionPrefix = "/api/product/enclave/companion/";
  if (req.pathname.startsWith(companionPrefix)) {
    const area = req.pathname.slice(companionPrefix.length);
    const record = COMPANION_AREAS.has(area) ? hh.companion[area] : undefined;
    if (record) {
      if (req.method === "GET") {
        reply(200, { householdId, area, revision: record.revision, data: record.data });
        return true;
      }
      if (req.method === "POST") {
        const body = asRecord(req.body) ?? {};
        const data = asRecord(body.data) ?? body;
        record.revision += 1;
        record.data = { ...record.data, ...data };
        const entry = appendAudit(hh, session.email, "CompanionSync", `companion:${area}:rev${String(record.revision)}`);
        reply(200, { householdId, area, revision: record.revision, data: record.data, auditSeq: entry.seq });
        return true;
      }
    }
  }
  return false;
}

export async function createGraceEnclaveEmulator(
  options: GraceEnclaveEmulatorOptions = {},
): Promise<RunningEmulator<GraceEnclaveEmulatorState>> {
  const carrierSecret = options.carrierWebhookSecret ?? "emu-carrier-webhook-secret";

  return createEmulatorServer<GraceEnclaveEmulatorState>({
    options,
    createInitial: () => ({ households: {}, requestCount: 0 }),
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();
      state.requestCount += 1;
      const requestId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : `enc-${String(state.requestCount)}`;
      const headers: Record<string, string> = { ...SECURITY_HEADERS, "x-request-id": requestId };
      const reply: ReplyFn = (status, body) => {
        sendJson(res, status, body, headers);
      };

      if (req.method === "GET" && req.pathname === "/health") {
        reply(200, { status: "ok", zone: "zone-1-hipaa-phi-enclave", zoneMode: "two-zone-hipaa" });
        return;
      }
      if (req.headers["cf-ray"] !== undefined || req.headers["cf-connecting-ip"] !== undefined) {
        reply(403, { error: "cloudflare_edge_forbidden" });
        return;
      }
      if (req.pathname.startsWith("/api/product/enclave/emergency")) {
        reply(404, { error: "not_found" });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/product/enclave/concierge/voice/carrier") {
        const providedSecret = typeof req.headers["x-grace-carrier-secret"] === "string"
          ? req.headers["x-grace-carrier-secret"].trim()
          : "";
        if (!providedSecret || providedSecret !== carrierSecret) {
          reply(401, { error: "carrier_authentication_required" });
          return;
        }
        const body = asRecord(req.body) ?? {};
        if (asString(body.action) !== "inbound") {
          reply(403, { error: "carrier_action_forbidden" });
          return;
        }
        const headerHousehold = typeof req.headers["x-grace-household-id"] === "string"
          ? req.headers["x-grace-household-id"].trim()
          : "";
        const householdId = asString(body.householdId) ?? (headerHousehold.length > 0 ? headerHousehold : undefined) ?? req.query.householdId ?? "default-household";
        const hh = getOrCreateHousehold(state, householdId);
        hh.carrierInboundRejected += 1;
        hh.conciergeVoice.coldInboundRejected = hh.carrierInboundRejected;
        const entry = appendAudit(hh, "CarrierEdge", "VoiceCall", "Cold inbound carrier call rejected by enclave policy");
        reply(200, { householdId, rejected: true, coldInboundRejected: hh.carrierInboundRejected, auditSeq: entry.seq });
        return;
      }

      const nsHeader = typeof req.headers["x-emulator-namespace"] === "string" ? req.headers["x-emulator-namespace"] : undefined;
      const session = await resolveSession(bearerToken(req.headers), nsHeader, options);
      if (!session) {
        reply(401, { error: "session_required" });
        return;
      }
      const hh = getOrCreateHousehold(state, session.accountId);

      if (req.method === "GET" && req.pathname === "/api/product/enclave/health") {
        reply(200, { ok: true, zone: "Zone1BaaEnclave", householdId: hh.householdId, hdekStatus: hh.hdekStatus, auditEntries: hh.audit.length });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/product/enclave/audit/chain") {
        let valid = true;
        let expectedPrev = "0".repeat(64);
        for (const item of hh.audit) {
          if (item.prevHash !== expectedPrev) valid = false;
          expectedPrev = item.hash;
        }
        reply(200, { householdId: hh.householdId, valid, length: hh.audit.length, entries: hh.audit });
        return;
      }
      if (hh.hdekStatus === "Shredded") {
        reply(403, { error: "household_shredded", reason: "HdekNotActive", hdekStatus: hh.hdekStatus });
        return;
      }
      if (await handleCoreAndPrivacyRoutes(req, hh, session, options, reply)) return;
      if (handleCareVaultDocumentRoutes(req, hh, session, state.requestCount, reply)) return;
      if (handleConciergeAndCompanionRoutes(req, hh, session, reply)) return;
      reply(404, { error: "not_found" });
    },
  });
}
