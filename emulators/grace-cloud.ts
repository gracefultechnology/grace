import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import {
  acceptWebSocket,
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  createWavFixture,
  extractWavTranscriptTag,
  parseCookies,
  randomToken,
  sendJson,
  sendSseStream,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
  type SseEnvelope,
} from "vibestack/emulate";

export interface GraceCloudSession {
  readonly token: string;
  readonly accountId: string;
  readonly email: string;
  readonly organizationId: string;
  readonly displayName: string;
}

export interface GraceCloudMailItem {
  readonly id: string;
  readonly provider: string;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly trashed: boolean;
}

export interface GraceCloudCalendarItem {
  readonly id: string;
  readonly provider: string;
  readonly title: string;
  readonly start: string;
  readonly end: string;
}

export interface GraceCloudEmulatorState {
  seq: number;
  sessions: Record<string, GraceCloudSession>;
  inboxOtp: Record<string, string[]>;
  smsOtp: Record<string, string[]>;
  subscriptionPlan: "free" | "plus_monthly";
  speechConsentGranted: boolean;
  speechSessions: Record<string, { readonly id: string; readonly revoked: boolean }>;
  googleConnected: boolean;
  googleEmail: string;
  googleCapabilities: string[];
  mail: GraceCloudMailItem[];
  calendar: GraceCloudCalendarItem[];
  drafts: { readonly id: string; readonly to: string; readonly subject: string; readonly body: string }[];
  scriptedReplies: string[];
  connectedProviders: Record<string, { readonly address: string; readonly name: string }>;
}

const SESSION_COOKIE = "__Host-eliza-session";

function requestOrigin(req: ParsedRequest): string {
  return req.headers.host ? `http://${req.headers.host}` : req.url.origin;
}

function sha256Hex(parts: readonly string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function makeSessionToken(seq: number): string {
  const pad = String(seq).padStart(43, "0").slice(-43);
  return `eliza_session_${pad}`;
}

function defaultGraceCloudState(): GraceCloudEmulatorState {
  const defaultToken = makeSessionToken(1);
  return {
    seq: 1,
    sessions: {
      [defaultToken]: {
        token: defaultToken,
        accountId: "acct-grace-1",
        email: "member@example.invalid",
        organizationId: "org-grace-1",
        displayName: "Grace Member",
      },
    },
    inboxOtp: {},
    smsOtp: {},
    subscriptionPlan: "free",
    speechConsentGranted: false,
    speechSessions: {},
    googleConnected: true,
    googleEmail: "member@gmail.example",
    googleCapabilities: ["gmail.read", "gmail.send", "calendar.read", "calendar.write"],
    mail: [
      {
        id: "gmail-1",
        provider: "google",
        from: "clinic@oakridge.example",
        to: "member@gmail.example",
        subject: "Appointment reminder for Thursday",
        body: "Your checkup with Dr. Patel is Thursday at 10:00 AM.",
        trashed: false,
      },
      {
        id: "outlook-1",
        provider: "outlook",
        from: "family@outlook.example",
        to: "member@outlook.example",
        subject: "Sunday dinner plans",
        body: "See you Sunday at 5 PM.",
        trashed: false,
      },
    ],
    calendar: [
      {
        id: "cal-1",
        provider: "google",
        title: "Dr. Patel Checkup",
        start: "2026-12-10T10:00:00Z",
        end: "2026-12-10T10:45:00Z",
      },
    ],
    drafts: [],
    scriptedReplies: [],
    connectedProviders: {
      outlook: { address: "member@outlook.example", name: "Outlook" },
    },
  };
}

function resolveSession(req: ParsedRequest, state: GraceCloudEmulatorState): GraceCloudSession | undefined {
  const bearer = bearerToken(req.headers);
  if (bearer && state.sessions[bearer]) return state.sessions[bearer];
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = cookies[SESSION_COOKIE];
  if (fromCookie && state.sessions[fromCookie]) return state.sessions[fromCookie];
  return undefined;
}

function issueSession(state: GraceCloudEmulatorState, email: string): GraceCloudSession {
  state.seq += 1;
  const token = makeSessionToken(state.seq);
  const session: GraceCloudSession = {
    token,
    accountId: `acct-grace-${String(state.seq)}`,
    email,
    organizationId: "org-grace-1",
    displayName: "Grace Member",
  };
  state.sessions[token] = session;
  return session;
}

function handleAuthRoutes(req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState): boolean {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/auth/providers") {
    sendJson(res, 200, { providers: ["email", "google"], smsEnabled: false });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/auth/session") {
    const session = resolveSession(req, state);
    if (!session) {
      sendJson(res, 200, { authenticated: false, session: null });
      return true;
    }
    sendJson(res, 200, {
      authenticated: true,
      accountId: session.accountId,
      email: session.email,
      displayName: session.displayName,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/user") {
    const session = resolveSession(req, state);
    if (!session) {
      sendJson(res, 401, { error: "authentication_required" });
      return true;
    }
    sendJson(res, 200, {
      id: session.accountId,
      accountId: session.accountId,
      email: session.email,
      organizationId: session.organizationId,
      displayName: session.displayName,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/product/files/scope") {
    const session = resolveSession(req, state);
    if (!session) {
      sendJson(res, 401, { error: "authentication_required" });
      return true;
    }
    const owner = sha256Hex(["grace/files/owner", session.accountId, session.organizationId]);
    const scopeSession = sha256Hex(["grace/files/session", owner, `${SESSION_COOKIE}=${session.token}`]);
    sendJson(res, 200, { accountId: session.accountId, owner, session: scopeSession });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/email/send" || req.pathname === "/api/v1/auth/email/code/send")) {
    const email = (asString(body?.email) ?? "member@example.invalid").toLowerCase();
    const code = "482910";
    state.inboxOtp[email] = [...(state.inboxOtp[email] ?? []), code];
    sendJson(res, 200, { ok: true, email, sent: true });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/email/verify" || req.pathname === "/api/v1/auth/email/code/verify")) {
    const email = (asString(body?.email) ?? "member@example.invalid").toLowerCase();
    const code = asString(body?.code) ?? "";
    const codes = state.inboxOtp[email] ?? [];
    if (!codes.includes(code)) {
      sendJson(res, 401, { error: "invalid_code" });
      return true;
    }
    const session = issueSession(state, email);
    sendJson(
      res,
      200,
      { ok: true, token: session.token, accountId: session.accountId, email: session.email },
      { "set-cookie": `${SESSION_COOKIE}=${session.token}; Path=/; HttpOnly; SameSite=Lax` },
    );
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/send") {
    const phone = asString(body?.phone) ?? "+15555550100";
    const code = "739104";
    state.smsOtp[phone] = [...(state.smsOtp[phone] ?? []), code];
    sendJson(res, 200, { ok: true, phone, sent: true });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/verify") {
    const phone = asString(body?.phone) ?? "+15555550100";
    const code = asString(body?.code) ?? "";
    if (!(state.smsOtp[phone] ?? []).includes(code)) {
      sendJson(res, 401, { error: "invalid_code" });
      return true;
    }
    const session = issueSession(state, `${phone}@sms.example.invalid`);
    sendJson(res, 200, { ok: true, token: session.token, accountId: session.accountId });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/refresh" || req.pathname === "/api/v1/auth/refresh")) {
    const current = resolveSession(req, state) ?? Object.values(state.sessions)[0];
    if (!current) {
      sendJson(res, 401, { error: "authentication_required" });
      return true;
    }
    const next = issueSession(state, current.email);
    sendJson(res, 200, { ok: true, token: next.token, accountId: next.accountId });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/logout" || req.pathname === "/api/v1/auth/logout")) {
    const current = resolveSession(req, state);
    if (current) delete state.sessions[current.token];
    sendJson(res, 200, { ok: true }, { "set-cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/device/authorize") {
    const session = resolveSession(req, state) ?? issueSession(state, "device@example.invalid");
    sendJson(res, 200, { ok: true, code: randomToken("dev", 16), token: session.token, accountId: session.accountId });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/app-auth/mobile/config") {
    sendJson(res, 200, { nativeSignIn: true, clientId: "grace-emu-google-client", apiOrigin: requestOrigin(req) });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/google") {
    const session = issueSession(state, asString(body?.email) ?? state.googleEmail);
    sendJson(res, 200, { ok: true, token: session.token, accountId: session.accountId, email: session.email });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/ack") {
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

function handleBillingRoutes(req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState): boolean {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/v1/billing/limits") {
    sendJson(res, 200, {
      plan: state.subscriptionPlan,
      monthlyTokensRemaining: state.subscriptionPlan === "plus_monthly" ? 1_000_000 : 25_000,
      speechDailySessionLimit: state.subscriptionPlan === "plus_monthly" ? 100 : 10,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/subscriptions/plans") {
    sendJson(res, 200, {
      plans: [{ id: "plus_monthly", name: "Grace Plus", priceCents: 1900, interval: "month" }],
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscriptions/checkout") {
    state.subscriptionPlan = "plus_monthly";
    sendJson(res, 200, { checkoutUrl: `${requestOrigin(req)}/billing/checkout/complete`, plan: "plus_monthly" });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscriptions/portal") {
    sendJson(res, 200, { portalUrl: `${requestOrigin(req)}/billing/portal` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscription/redeem") {
    const code = asString(body?.code) ?? "";
    if (!code) {
      sendJson(res, 400, { error: "missing_code" });
      return true;
    }
    state.subscriptionPlan = "plus_monthly";
    sendJson(res, 200, { ok: true, plan: state.subscriptionPlan });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/v1/billing/webhooks/stripe" || req.pathname === "/api/v1/webhooks/stripe")) {
    const type = asString(body?.type) ?? "customer.subscription.updated";
    if (type === "customer.subscription.deleted") state.subscriptionPlan = "free";
    if (type === "checkout.session.completed") state.subscriptionPlan = "plus_monthly";
    sendJson(res, 200, { received: true, type });
    return true;
  }

  return false;
}

async function handleInferenceAndSpeechRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "POST" && req.pathname === "/api/v1/chat/completions") {
    state.seq += 1;
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const last = asRecord(messages.at(-1));
    const prompt = asString(last?.content) ?? "hello";
    const reply = state.scriptedReplies.shift() ?? `I heard you say: ${prompt} What would you like to do next?`;
    const model = asString(body?.model) ?? "qwen-3.8-27b";
    const id = `grace-chat-${String(state.seq)}`;
    if (asBoolean(body?.stream)) {
      const frames: SseEnvelope[] = [
        { data: { id, object: "chat.completion.chunk", model, choices: [{ index: 0, delta: { role: "assistant", content: reply }, finish_reason: null }] } },
        { data: { id, object: "chat.completion.chunk", model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] } },
      ];
      await sendSseStream(res, frames, { doneSentinel: true });
      return true;
    }
    sendJson(res, 200, {
      id,
      object: "chat.completion",
      model,
      choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/decisions") {
    sendJson(res, 200, { decision: "continue", reason: "emulated_decision" });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/consent") {
    state.speechConsentGranted = asBoolean(body?.granted) ?? true;
    sendJson(res, 200, { ok: true, granted: state.speechConsentGranted });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/session") {
    state.seq += 1;
    const id = `00000000-0000-4000-8000-${String(state.seq).padStart(12, "0")}`;
    state.speechSessions[id] = { id, revoked: false };
    const wsOrigin = requestOrigin(req).replace(/^http/, "ws");
    sendJson(res, 200, { sessionId: id, wsUrl: `${wsOrigin}/api/v1/voice/speech/ws?session=${id}` });
    return true;
  }

  const revokeMatch = /^\/api\/v1\/voice\/speech\/session\/([^/]+)\/revoke$/.exec(req.pathname);
  if (req.method === "POST" && revokeMatch) {
    const id = revokeMatch[1] ?? "";
    state.speechSessions[id] = { id, revoked: true };
    sendJson(res, 200, { ok: true, sessionId: id, revoked: true });
    return true;
  }

  return false;
}

function handleGoogleAndMailRoutes(req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState): boolean {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/status") {
    sendJson(res, 200, {
      accountId: "acct-grace-1",
      provider: "google",
      side: "owner",
      mode: "cloud_managed",
      configured: true,
      connected: state.googleConnected,
      grantedCapabilities: state.googleConnected ? state.googleCapabilities : [],
      connectionId: state.googleConnected ? "gconn-1" : null,
      identity: state.googleConnected ? { email: state.googleEmail } : null,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/accounts") {
    sendJson(res, 200, {
      accounts: state.googleConnected ? [{ id: "gconn-1", email: state.googleEmail, provider: "google" }] : [],
    });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/v1/eliza/google/connect/initiate" || req.pathname === "/api/v1/eliza/google/connect/native")) {
    state.googleConnected = true;
    sendJson(res, 200, {
      authorizeUrl: `${requestOrigin(req)}/api/v1/eliza/google/connect/callback?code=emu-google-code`,
      connected: true,
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/connect/callback") {
    state.googleConnected = true;
    sendJson(res, 200, { ok: true, connected: true, email: state.googleEmail });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/disconnect") {
    state.googleConnected = false;
    sendJson(res, 200, { ok: true, connected: false });
    return true;
  }

  if (
    req.method === "GET" &&
    (req.pathname === "/api/v1/eliza/google/gmail/triage" ||
      req.pathname === "/api/v1/eliza/google/gmail/search" ||
      req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/arrival")
  ) {
    sendJson(res, 200, { messages: state.mail.filter((m) => m.provider === "google" && !m.trashed) });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/read") {
    const id = req.query.id ?? "gmail-1";
    const found = state.mail.find((m) => m.id === id) ?? state.mail[0];
    sendJson(res, 200, { message: found ?? null });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/send") {
    state.seq += 1;
    const msg: GraceCloudMailItem = {
      id: `gmail-${String(state.seq)}`,
      provider: "google",
      from: state.googleEmail,
      to: asString(body?.to) ?? "recipient@example.invalid",
      subject: asString(body?.subject) ?? "Grace email",
      body: asString(body?.body) ?? "",
      trashed: false,
    };
    state.mail.push(msg);
    sendJson(res, 200, { ok: true, id: msg.id, status: "sent" });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/trash") {
    const id = asString(body?.id) ?? "";
    const idx = state.mail.findIndex((m) => m.id === id);
    if (idx >= 0) state.mail[idx] = { ...state.mail[idx]!, trashed: true };
    sendJson(res, 200, { ok: true, id, trashed: true });
    return true;
  }

  if (
    req.pathname === "/api/v1/eliza/google/gmail/attachment" ||
    req.pathname === "/api/v1/eliza/google/gmail/inbox-v1/attachment" ||
    req.pathname === "/api/v1/google-attachments/device"
  ) {
    sendJson(res, 200, { filename: "checklist.pdf", contentType: "application/pdf", data: Buffer.from("emulated-pdf").toString("base64") });
    return true;
  }

  if (req.pathname === "/api/v1/eliza/google/gmail/send/status") {
    sendJson(res, 200, { status: "sent" });
    return true;
  }

  if (req.pathname === "/api/v1/eliza/google/gmail/contacts") {
    sendJson(res, 200, { contacts: [{ name: "Dr. Patel", email: "clinic@oakridge.example" }] });
    return true;
  }

  if (req.pathname.startsWith("/api/v1/eliza/google/gmail/inbox-v1/draft") || req.pathname === "/api/v1/eliza/google/gmail/drafts") {
    if (req.method === "POST") {
      state.seq += 1;
      const draft = {
        id: `draft-${String(state.seq)}`,
        to: asString(body?.to) ?? "",
        subject: asString(body?.subject) ?? "",
        body: asString(body?.body) ?? "",
      };
      state.drafts.push(draft);
      sendJson(res, 200, { ok: true, draft });
      return true;
    }
    sendJson(res, 200, { drafts: state.drafts });
    return true;
  }

  if (req.pathname.startsWith("/api/v1/eliza/google/gmail/inbox-v1/operations")) {
    sendJson(res, 200, { ok: true, operations: [] });
    return true;
  }

  if (
    req.method === "GET" &&
    (req.pathname === "/api/v1/eliza/google/calendar/feed" ||
      req.pathname === "/api/v1/eliza/google/calendar/series" ||
      req.pathname === "/api/v1/eliza/google/calendar/events" ||
      req.pathname === "/api/v1/eliza/google/calendar/reminder/event" ||
      req.pathname === "/api/v1/calendar-reminders/device")
  ) {
    sendJson(res, 200, { events: state.calendar.filter((e) => e.provider === "google") });
    return true;
  }

  if (
    req.method === "POST" &&
    (req.pathname === "/api/v1/eliza/google/calendar/events" ||
      req.pathname === "/api/v1/eliza/google/calendar/change" ||
      req.pathname === "/api/v1/eliza/google/calendar/reminder" ||
      req.pathname === "/api/v1/calendar-reminders/device")
  ) {
    state.seq += 1;
    const item: GraceCloudCalendarItem = {
      id: `cal-${String(state.seq)}`,
      provider: "google",
      title: asString(body?.title) ?? asString(body?.summary) ?? "Appointment",
      start: asString(body?.start) ?? "2026-12-12T10:00:00Z",
      end: asString(body?.end) ?? "2026-12-12T11:00:00Z",
    };
    state.calendar.push(item);
    sendJson(res, 200, { ok: true, event: item });
    return true;
  }

  const providerConn = /^\/api\/v1\/eliza\/connections\/(outlook|yahoo|icloud|aol)\/sessions$/.exec(req.pathname);
  if (req.method === "POST" && providerConn) {
    const slug = providerConn[1] ?? "outlook";
    sendJson(res, 200, { sessionId: randomToken(`s_${slug}`, 8), provider: slug, authorizeUrl: `${requestOrigin(req)}/connect/${slug}` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/connections/other") {
    const address = asString(body?.address) ?? "member@riverview.net";
    state.connectedProviders.other = { address, name: asString(body?.name) ?? "Email" };
    sendJson(res, 200, { ok: true, address });
    return true;
  }

  const mailSlug = /^\/api\/v1\/eliza\/mail\/(outlook|yahoo|icloud|aol|other)(\/accounts)?$/.exec(req.pathname);
  if (mailSlug) {
    const slug = mailSlug[1] ?? "other";
    if (mailSlug[2]) {
      const account = state.connectedProviders[slug];
      sendJson(res, 200, { accounts: account ? [{ provider: slug, ...account }] : [] });
      return true;
    }
    sendJson(res, 200, { messages: state.mail.filter((m) => m.provider === slug && !m.trashed) });
    return true;
  }

  const calSlug = /^\/api\/v1\/eliza\/calendar\/(outlook|yahoo|icloud|aol|other)$/.exec(req.pathname);
  if (calSlug) {
    const slug = calSlug[1] ?? "other";
    sendJson(res, 200, { events: state.calendar.filter((e) => e.provider === slug) });
    return true;
  }

  return false;
}

export async function createGraceCloudEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<GraceCloudEmulatorState>> {
  return createEmulatorServer<GraceCloudEmulatorState>({
    options,
    createInitial: defaultGraceCloudState,
    onControl: (req, res, ctx) => {
      if (req.pathname === "/__control/script" && req.method === "POST") {
        const body = asRecord(req.body);
        const replies = Array.isArray(body?.replies)
          ? body.replies.filter((item): item is string => typeof item === "string")
          : [];
        ctx.getState().scriptedReplies = [...replies];
        sendJson(res, 200, { ok: true, queued: replies.length });
        return true;
      }
      return false;
    },
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/api/health") {
        sendJson(res, 200, { ok: true, service: "grace-cloud-emulator" });
        return;
      }

      if (req.method === "GET" && req.pathname === "/.well-known/assetlinks.json") {
        sendJson(res, 200, [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.graceforseniors.app" } }]);
        return;
      }

      const inboxMatch = /^\/api\/test\/inbox\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && inboxMatch) {
        const email = decodeURIComponent(inboxMatch[1] ?? "").toLowerCase();
        sendJson(res, 200, { email, codes: state.inboxOtp[email] ?? [] });
        return;
      }

      if (handleAuthRoutes(req, res, state)) return;
      if (handleBillingRoutes(req, res, state)) return;
      if (await handleInferenceAndSpeechRoutes(req, res, state)) return;
      if (handleGoogleAndMailRoutes(req, res, state)) return;

      sendJson(res, 404, { error: `Unhandled Grace Cloud route: ${req.method} ${req.pathname}` });
    },
    onUpgrade: (req, socket, head, ctx) => {
      const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
      if (parsed.pathname !== "/api/v1/voice/speech/ws") {
        socket.destroy();
        return;
      }
      const state = ctx.getState();
      acceptWebSocket(req, socket, {
        head,
        onBinary: (data, ws) => {
          const text = extractWavTranscriptTag(data) ?? "Hello Grace";
          ws.sendText(JSON.stringify({ type: "transcript", final: true, text }));
        },
        onText: (raw, ws) => {
          let transcript = raw;
          try {
            const msg = asRecord(JSON.parse(raw) as unknown);
            if (asString(msg?.type) === "speak") {
              const text = asString(msg?.text) ?? "Hello";
              const wav = createWavFixture({ durationMs: 80, sampleRate: 16000, transcriptTag: text });
              ws.sendText(JSON.stringify({ type: "audio", data: wav.toString("base64"), done: true }));
              return;
            }
            transcript = asString(msg?.text) ?? raw;
          } catch {
            transcript = raw;
          }
          const reply = state.scriptedReplies.shift() ?? `Grace heard: ${transcript}`;
          ws.sendText(JSON.stringify({ type: "transcript", final: true, text: reply }));
        },
      });
    },
  });
}
