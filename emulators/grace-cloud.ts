import type { ServerResponse } from "node:http";
import {
  asRecord,
  asString,
  asStringArray,
  createEmulatorServer,
  sendRedirect,
  type EmulatorContext,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import { handleCalendarAndProviderRoutes } from "./grace-cloud-calendar-providers.ts";
import { handleGoogleAndGmailRoutes } from "./grace-cloud-gmail.ts";
import { handleLlmRoutes } from "./grace-cloud-llm.ts";
import { handleSpeechHttpRoutes, handleSpeechUpgrade } from "./grace-cloud-speech.ts";
import {
  buildBillingSnapshot,
  DEFAULT_ORG_ID,
  defaultGraceCloudState,
  FALLBACK_SESSION_COOKIE,
  GOOGLE_SCOPES,
  jsonReply,
  makeSessionToken,
  makeUuid,
  resolveSession,
  SESSION_COOKIE,
  sha256Hex,
  sha256Parts,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudSession,
} from "./grace-cloud-types.ts";
import { handleScriptControl, requestOrigin } from "./shared.ts";

export {
  DEFAULT_ACCOUNT_ID,
  DEFAULT_GOOGLE_GRANT_ID,
  DEFAULT_ORG_ID,
  GOOGLE_CAPABILITIES,
  GOOGLE_SCOPES,
  makeSessionToken,
  type GraceCloudArrivalCursor,
  type GraceCloudConnectionSession,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudInboxOperation,
  type GraceCloudLlmAuditEvent,
  type GraceCloudLlmUpstream,
  type GraceCloudLlmUpstreamMode,
  type GraceCloudScriptedDecision,
  type GraceCloudSentRecord,
  type GraceCloudSession,
  type GraceCloudSpeechSession,
} from "./grace-cloud-types.ts";

function issueSession(state: GraceCloudEmulatorState, email: string, acknowledged = true): GraceCloudSession {
  state.seq += 1;
  const token = makeSessionToken(state.seq);
  const session: GraceCloudSession = {
    token,
    credentialId: makeUuid(state.seq),
    code: `code-${String(state.seq)}`,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    acknowledged,
    accountId: `acct-grace-${String(state.seq)}`,
    email,
    organizationId: DEFAULT_ORG_ID,
    displayName: "Grace Member",
  };
  state.sessions[token] = session;
  return session;
}

function sessionCookieHeader(req: ParsedRequest, token: string): string {
  const isHttps = requestOrigin(req).startsWith("https://");
  return isHttps
    ? `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Secure`
    : `${FALLBACK_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax`;
}

function handleAuthRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): boolean {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/auth/providers") {
    jsonReply(req, res, 200, { google: true, email: true, sms: false });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/auth/session") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 200, { account: null });
      return true;
    }
    jsonReply(req, res, 200, {
      account: { id: session.accountId, email: session.email, name: session.displayName },
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/auth/google/start") {
    state.seq += 1;
    const oauthState = makeUuid(state.seq);
    const params = new URLSearchParams({
      response_type: "code",
      client_id: "grace-cloud-emu",
      redirect_uri: `${requestOrigin(req)}/api/v1/eliza/google/connect/callback`,
      scope: GOOGLE_SCOPES.join(" "),
      state: oauthState,
    });
    sendRedirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/user") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    jsonReply(req, res, 200, {
      success: true,
      data: { id: session.accountId, email: session.email },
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
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const owner = sha256Parts(["grace/files/owner", session.accountId, session.organizationId]);
    const scopeSession = sha256Parts(["grace/files/session", owner, `${SESSION_COOKIE}=${session.token}`]);
    jsonReply(req, res, 200, { accountId: session.accountId, owner, session: scopeSession });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/email/send" || req.pathname === "/api/v1/auth/email/code/send")) {
    const email = (asString(body?.email) ?? "member@example.invalid").toLowerCase();
    const code = "482910";
    state.inboxOtp[email] = [...(state.inboxOtp[email] ?? []), code];
    jsonReply(req, res, 200, { ok: true, email, sent: true });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/email/verify" || req.pathname === "/api/v1/auth/email/code/verify")) {
    const email = (asString(body?.email) ?? "member@example.invalid").toLowerCase();
    const code = asString(body?.code) ?? "";
    if (!(state.inboxOtp[email] ?? []).includes(code)) {
      jsonReply(req, res, 401, { error: "invalid_code" });
      return true;
    }
    const session = issueSession(state, email);
    jsonReply(
      req,
      res,
      200,
      {
        ok: true,
        token: session.token,
        accountId: session.accountId,
        email: session.email,
        account: { id: session.accountId, email: session.email, name: session.displayName },
      },
      { "set-cookie": sessionCookieHeader(req, session.token) },
    );
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/send") {
    const phone = asString(body?.phone) ?? "+15555550100";
    const code = "739104";
    state.smsOtp[phone] = [...(state.smsOtp[phone] ?? []), code];
    jsonReply(req, res, 200, { ok: true, phone, sent: true });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/verify") {
    const phone = asString(body?.phone) ?? "+15555550100";
    const code = asString(body?.code) ?? "";
    if (!(state.smsOtp[phone] ?? []).includes(code)) {
      jsonReply(req, res, 401, { error: "invalid_code" });
      return true;
    }
    const session = issueSession(state, `${phone}@sms.example.invalid`);
    jsonReply(
      req,
      res,
      200,
      { ok: true, token: session.token, accountId: session.accountId, account: { id: session.accountId, email: session.email, name: session.displayName } },
      { "set-cookie": sessionCookieHeader(req, session.token) },
    );
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/refresh" || req.pathname === "/api/v1/auth/refresh")) {
    const current = resolveSession(req, state);
    if (!current) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const next = issueSession(state, current.email);
    jsonReply(
      req,
      res,
      200,
      {
        ok: true,
        token: next.token,
        accountId: next.accountId,
        account: { id: next.accountId, email: next.email, name: next.displayName },
      },
      { "set-cookie": sessionCookieHeader(req, next.token) },
    );
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/logout" || req.pathname === "/api/v1/auth/logout")) {
    const current = resolveSession(req, state);
    if (current) delete state.sessions[current.token];
    jsonReply(req, res, 200, { ok: true }, { "set-cookie": `${FALLBACK_SESSION_COOKIE}=; Path=/; Max-Age=0` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/device/authorize") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const deviceState = asString(body?.state) ?? "a".repeat(43);
    const challenge = asString(body?.challenge) ?? "c".repeat(43);
    state.seq += 1;
    const code = sha256Hex(`${session.accountId}:${challenge}:${String(state.seq)}`);
    const webOrigin = (options.webOrigin ?? "https://app.graceforseniors.com").replace(/\/+$/, "");
    const redirectUrl = `${webOrigin}/android/auth/callback?state=${encodeURIComponent(deviceState)}&code=${code}`;
    jsonReply(req, res, 200, { redirectUrl });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/app-auth/mobile/config") {
    jsonReply(req, res, 200, { nativeSignIn: true, clientId: "grace-emu-google-client", apiOrigin: requestOrigin(req) });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/google") {
    const hasServerAuth = asString(body?.serverAuthCode) !== undefined;
    const session = issueSession(state, asString(body?.email) ?? state.googleEmail, !hasServerAuth);
    jsonReply(req, res, 200, {
      success: true,
      status: "signed_in",
      credentialId: session.credentialId,
      secret: session.token,
      token: session.token,
      tokenType: "Bearer",
      expiresAt: session.expiresAt,
      expiresIn: 30 * 24 * 60 * 60,
      scopes: ["eliza"],
      acknowledgementRequired: !session.acknowledged,
      acknowledgeBy: new Date(Date.now() + 5 * 60_000).toISOString(),
      code: session.code,
      accountCreated: true,
      accountId: session.accountId,
      email: session.email,
      ...(hasServerAuth
        ? {
            google: {
              connected: true,
              connectionId: state.googleGrantId,
              email: state.googleEmail,
              scopes: [...GOOGLE_SCOPES],
              refreshTokenIssued: true,
            },
          }
        : {}),
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/ack") {
    const secret = asString(body?.secret) ?? "";
    const credentialId = asString(body?.credentialId) ?? "";
    const code = asString(body?.code) ?? "";
    const found = state.sessions[secret];
    if (found && (!credentialId || found.credentialId === credentialId) && (!code || found.code === code)) {
      state.sessions[secret] = { ...found, acknowledged: true };
      jsonReply(req, res, 200, {
        success: true,
        status: "acknowledged",
        credentialId: found.credentialId,
        expiresAt: found.expiresAt,
      });
      return true;
    }
    jsonReply(req, res, 401, {
      success: false,
      error: "credential_proof_invalid",
      errorDescription: "Mobile credential proof is invalid",
      retryable: false,
    });
    return true;
  }

  return false;
}

async function handleBillingRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/v1/billing/limits") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    jsonReply(req, res, 200, buildBillingSnapshot(state.subscriptionPlan));
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/subscriptions/plans") {
    jsonReply(req, res, 200, {
      plans: [{ key: "plus_monthly", id: "plus_monthly", name: "Grace Plus", priceCents: 1900, interval: "month" }],
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscriptions/checkout") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    let stripeSessionId = `cs_test_${String(++state.seq)}`;
    if (options.stripeOrigin) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      const upstream = await fetchImpl(`${options.stripeOrigin}/v1/checkout/sessions`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "mode=subscription&customer=cus_emu_1",
      });
      if (upstream.ok) {
        const parsed = asRecord(await upstream.json());
        stripeSessionId = asString(parsed?.id) ?? stripeSessionId;
      }
    }
    state.subscriptionPlan = "plus_monthly";
    const commandId = makeUuid(++state.seq);
    jsonReply(req, res, 200, {
      status: "open",
      commandId,
      sessionId: stripeSessionId,
      checkoutUrl: `https://checkout.stripe.com/c/pay/${stripeSessionId}`,
      expiresAt: Date.now() + 3_600_000,
      plan: "plus_monthly",
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscriptions/portal") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    let portalId = `bps_emu_${String(++state.seq)}`;
    if (options.stripeOrigin) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      const upstream = await fetchImpl(`${options.stripeOrigin}/v1/billing_portal/sessions`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "customer=cus_emu_1",
      });
      if (upstream.ok) {
        const parsed = asRecord(await upstream.json());
        portalId = asString(parsed?.id) ?? portalId;
      }
    }
    const url = `https://billing.stripe.com/p/session/${portalId}`;
    jsonReply(req, res, 200, { url, portalUrl: url });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscription/redeem") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const code = asString(body?.code) ?? "";
    if (!code) {
      jsonReply(req, res, 400, { error: "missing_code" });
      return true;
    }
    state.subscriptionPlan = "plus_monthly";
    jsonReply(req, res, 200, { ok: true, plan: state.subscriptionPlan });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/v1/billing/webhooks/stripe" || req.pathname === "/api/v1/webhooks/stripe")) {
    const type = asString(body?.type) ?? "customer.subscription.updated";
    if (type === "customer.subscription.deleted") state.subscriptionPlan = "free";
    if (type === "checkout.session.completed") state.subscriptionPlan = "plus_monthly";
    jsonReply(req, res, 200, { received: true, type });
    return true;
  }

  return false;
}

function handleGraceCloudControl(
  req: ParsedRequest,
  res: ServerResponse,
  ctx: EmulatorContext<GraceCloudEmulatorState>,
): boolean {
  if (handleScriptControl(req, res, ctx.getState())) return true;
  if (req.method === "POST" && req.pathname === "/__control/decision") {
    const body = asRecord(req.body);
    const goalIncludes = asString(body?.goalIncludes);
    const labels = asStringArray(body?.labels);
    const state = ctx.getState();
    state.scriptedDecision = goalIncludes && labels ? { goalIncludes, labels } : undefined;
    jsonReply(req, res, 200, { ok: true });
    return true;
  }
  return false;
}

export async function createGraceCloudEmulator(
  options: GraceCloudEmulatorOptions = {},
): Promise<RunningEmulator<GraceCloudEmulatorState>> {
  return createEmulatorServer<GraceCloudEmulatorState>({
    options,
    createInitial: () => defaultGraceCloudState(options),
    onControl: handleGraceCloudControl,
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/api/health") {
        jsonReply(req, res, 200, { ok: true, service: "grace-cloud-emulator" });
        return;
      }

      if (req.method === "GET" && req.pathname === "/.well-known/assetlinks.json") {
        jsonReply(req, res, 200, [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: { namespace: "android_app", package_name: "com.graceforseniors.app" },
          },
        ]);
        return;
      }

      const inboxMatch = /^\/api\/test\/inbox\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && inboxMatch) {
        const email = decodeURIComponent(inboxMatch[1] ?? "").toLowerCase();
        jsonReply(req, res, 200, { email, codes: state.inboxOtp[email] ?? [] });
        return;
      }

      if (handleAuthRoutes(req, res, state, options)) return;
      if (await handleBillingRoutes(req, res, state, options)) return;
      if (await handleLlmRoutes(req, res, state, options)) return;
      if (handleSpeechHttpRoutes(req, res, state)) return;
      if (await handleGoogleAndGmailRoutes(req, res, state, options)) return;
      if (await handleCalendarAndProviderRoutes(req, res, state, options)) return;

      jsonReply(req, res, 404, { error: `Unhandled Grace Cloud route: ${req.method} ${req.pathname}` });
    },
    onUpgrade: (req, socket, head, ctx) => {
      handleSpeechUpgrade(req, socket, head, ctx, options);
    },
  });
}
