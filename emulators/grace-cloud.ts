import type { ServerResponse } from "node:http";
import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  createEmulatorServer,
  parseCookies,
  sendHtml,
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
  ASSETLINKS_FINGERPRINT,
  ASSETLINKS_PACKAGE_NAME,
  buildBillingSnapshot,
  defaultGraceCloudState,
  FALLBACK_REFRESH_COOKIE,
  FALLBACK_SESSION_COOKIE,
  GOOGLE_SCOPES,
  issueSessionPair,
  jsonReply,
  makePasswordBackupCode,
  makeUuid,
  REFRESH_COOKIE,
  resolveGoogleAuthOrigin,
  resolveRefreshRecord,
  resolveSession,
  resolveStripeCheckoutOrigin,
  resolveStripePortalOrigin,
  SESSION_COOKIE,
  sessionAndRefreshCookies,
  sha256Hex,
  sha256Parts,
  type GraceCloudBillingStatus,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudLlmMode,
  type GraceCloudScriptedDecision,
  type GraceCloudSpeechMode,
  type GraceCloudVideoHistoryItem,
} from "./grace-cloud-types.ts";
import {
  buildRenderedOtpEmail,
  buildRenderedSmsOtp,
  findSeedPromoCode,
  normalizePromoCodeKey,
  SEED_AUTH,
} from "./seed-data.ts";
import { handleScriptControl, requestOrigin } from "./shared.ts";
import { createSeedYoutubeVideos, type EmulatedYoutubeVideo } from "./youtube.ts";

export {
  ASSETLINKS_FINGERPRINT,
  ASSETLINKS_PACKAGE_NAME,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_GOOGLE_GRANT_ID,
  DEFAULT_ORG_ID,
  GOOGLE_CAPABILITIES,
  GOOGLE_SCOPES,
  makePasswordBackupCode,
  makeRefreshToken,
  makeSessionToken,
  type GraceCloudArrivalCursor,
  type GraceCloudBillingStatus,
  type GraceCloudCalendarReminder,
  type GraceCloudConnectionSession,
  type GraceCloudDeviceAuthRecord,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudInboxOperation,
  type GraceCloudLlmAuditEvent,
  type GraceCloudLlmMode,
  type GraceCloudLlmUpstream,
  type GraceCloudLlmUpstreamMode,
  type GraceCloudPasswordBackupRecord,
  type GraceCloudRefreshRecord,
  type GraceCloudScriptedDecision,
  type GraceCloudSentRecord,
  type GraceCloudSession,
  type GraceCloudSpeechMode,
  type GraceCloudSpeechSession,
  type GraceCloudVideoHistoryItem,
} from "./grace-cloud-types.ts";

const RETURN_TEMPLATE_PATHS = new Set([
  "/return-to-app.html",
  "/return-to-app.connected.html",
  "/checkout-outcome.paid.html",
  "/checkout-outcome.canceled.html",
]);

function isReturnTemplatePath(pathname: string): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  return RETURN_TEMPLATE_PATHS.has(decoded.toLowerCase());
}

function clearAuthCookies(): string[] {
  return [
    `${FALLBACK_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
    `${FALLBACK_REFRESH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    `${REFRESH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
  ];
}

async function deliverOtpToEmulatedGmail(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  rendered: ReturnType<typeof buildRenderedOtpEmail>,
): Promise<void> {
  if (!options.googleOrigin) return;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
  await fetchImpl(`${options.googleOrigin}/__control/inject`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      from: rendered.from,
      to: rendered.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    }),
  }).catch(() => undefined);
}

function sendStaticWebPage(
  req: ParsedRequest,
  res: ServerResponse,
  html: string,
  headers: Readonly<Record<string, string>>,
): void {
  if (req.method === "HEAD") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...headers });
    res.end();
    return;
  }
  sendHtml(res, 200, html, headers);
}

function handleWebRoutes(req: ParsedRequest, res: ServerResponse): boolean {
  if (isReturnTemplatePath(req.pathname)) {
    jsonReply(req, res, 404, { error: "not_found" });
    return true;
  }
  if (req.method !== "GET" && req.method !== "HEAD") return false;

  if (req.pathname === "/android/auth/callback") {
    sendStaticWebPage(
      req,
      res,
      "<!doctype html><html><head><title>Returning to Grace</title></head><body><p>Returning to Grace...</p></body></html>",
      { "cache-control": "no-store" },
    );
    return true;
  }

  if (req.pathname === "/android/files/import") {
    sendStaticWebPage(
      req,
      res,
      "<!doctype html><html><head><title>Import Files to Grace</title></head><body><main><h1>Import Files</h1></main></body></html>",
      { "cache-control": "no-store" },
    );
    return true;
  }

  if (req.pathname === "/android/passwords/approve") {
    const apiOrigin = requestOrigin(req);
    const csp = [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "font-src 'self'",
      "img-src 'self'",
      `connect-src 'self' ${apiOrigin}`,
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
    sendStaticWebPage(
      req,
      res,
      "<!doctype html><html><head><title>Approve Password Backup</title></head><body><main><h1>Approve Password Backup</h1></main></body></html>",
      {
        "content-security-policy": csp,
        "referrer-policy": "no-referrer",
        "cache-control": "no-store, no-transform",
        "x-content-type-options": "nosniff",
      },
    );
    return true;
  }

  return false;
}

interface OtpVerifyCandidate {
  readonly code: string;
  readonly expiresAt: string;
  readonly consumed: boolean;
  readonly attempts: number;
}

function checkAndConsumeOtp<T extends OtpVerifyCandidate>(
  records: T[],
  code: string,
  maxAttempts: number,
): { readonly ok: true } | { readonly ok: false; readonly status: number; readonly error: string } {
  const latestActiveIdx = [...records].reverse().findIndex((r) => !r.consumed);
  const activeIdx = latestActiveIdx >= 0 ? records.length - 1 - latestActiveIdx : -1;
  if (activeIdx >= 0 && records[activeIdx].attempts >= maxAttempts) {
    return { ok: false, status: 429, error: "too_many_attempts" };
  }
  const matchedIdx = records.findLastIndex((r) => r.code === code);
  if (matchedIdx < 0) {
    if (activeIdx >= 0) {
      const current = records[activeIdx];
      const nextAttempts = current.attempts + 1;
      records[activeIdx] = { ...current, attempts: nextAttempts };
      if (nextAttempts >= maxAttempts) {
        return { ok: false, status: 429, error: "too_many_attempts" };
      }
    }
    return { ok: false, status: 401, error: "invalid_code" };
  }
  const matched = records[matchedIdx];
  if (matched.consumed) return { ok: false, status: 401, error: "code_already_used" };
  if (Date.parse(matched.expiresAt) <= Date.now()) return { ok: false, status: 401, error: "code_expired" };
  records[matchedIdx] = { ...matched, consumed: true };
  return { ok: true };
}

function checkOtpRateLimit(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  rateKey: string,
): number | undefined {
  const sentCount = state.otpSendCounts[rateKey] ?? 0;
  if (sentCount >= state.otpPolicy.maxSends) {
    jsonReply(req, res, 429, { error: "rate_limited", retryAfterSeconds: 60 }, { "retry-after": "60" });
    return undefined;
  }
  state.otpSendCounts[rateKey] = sentCount + 1;
  state.seq += 1;
  return sentCount;
}

function checkAndConsumeBackupCode(
  state: GraceCloudEmulatorState,
  code: string,
): { readonly matched: false } | { readonly matched: true; readonly ok: true } | { readonly matched: true; readonly ok: false; readonly status: number; readonly error: string } {
  const normalized = code.trim().toUpperCase();
  const known = SEED_AUTH.backupCodes.find((entry) => entry.toUpperCase() === normalized);
  if (!known) return { matched: false };
  if (state.usedBackupCodes.includes(known)) {
    return { matched: true, ok: false, status: 401, error: "code_already_used" };
  }
  state.usedBackupCodes = [...state.usedBackupCodes, known];
  return { matched: true, ok: true };
}

function verifyAndReplyOtpSession<T extends OtpVerifyCandidate>(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  records: T[],
  rawCode: unknown,
  email: string,
  includeEmail: boolean,
): void {
  const code = (asString(rawCode) ?? "").trim();
  const backup = checkAndConsumeBackupCode(state, code);
  if (backup.matched) {
    if (!backup.ok) {
      jsonReply(req, res, backup.status, { error: backup.error });
      return;
    }
  } else {
    const check = checkAndConsumeOtp(records, code, state.otpPolicy.maxAttempts);
    if (!check.ok) {
      jsonReply(req, res, check.status, { error: check.error });
      return;
    }
  }
  const { session, refresh } = issueSessionPair(state, email);
  jsonReply(
    req,
    res,
    200,
    {
      ok: true,
      token: session.token,
      accountId: session.accountId,
      ...(includeEmail ? { email: session.email } : {}),
      ...(backup.matched ? { usedBackupCode: true } : {}),
      account: { id: session.accountId, email: session.email, name: session.displayName },
    },
    { "set-cookie": sessionAndRefreshCookies(req, session.token, refresh.token) },
  );
}

async function handleOtpAuthRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "POST" && (req.pathname === "/api/auth/email/send" || req.pathname === "/api/v1/auth/email/code/send")) {
    if (!state.authProviders.email) {
      jsonReply(req, res, 403, { error: "email_auth_disabled" });
      return true;
    }
    const email = (asString(body?.email) ?? "member@example.invalid").trim().toLowerCase();
    const sentCount = checkOtpRateLimit(req, res, state, `email:${email}`);
    if (sentCount === undefined) return true;
    const code = sentCount === 0 ? SEED_AUTH.defaultEmailOtpCode : String(482910 + state.seq).slice(-6).padStart(6, "0");
    const kind = asString(body?.kind) === "two_factor_email" ? "two_factor_email" : "login_otp";
    const rendered = buildRenderedOtpEmail({
      id: `otp-email-${String(state.seq)}`,
      to: email,
      code,
      kind,
      ttlMs: state.otpPolicy.ttlMs,
    });
    state.inboxOtp[email] = [...(state.inboxOtp[email] ?? []), rendered];
    if (email === state.googleEmail.toLowerCase()) {
      await deliverOtpToEmulatedGmail(req, options, rendered);
    }
    jsonReply(req, res, 200, { ok: true, email, sent: true, expiresAt: rendered.expiresAt });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/email/verify" || req.pathname === "/api/v1/auth/email/code/verify")) {
    const email = (asString(body?.email) ?? "member@example.invalid").trim().toLowerCase();
    verifyAndReplyOtpSession(req, res, state, state.inboxOtp[email] ?? [], body?.code, email, true);
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/send") {
    if (!state.authProviders.sms) {
      jsonReply(req, res, 403, { error: "sms_disabled" });
      return true;
    }
    const phone = (asString(body?.phone) ?? SEED_AUTH.defaultPhone).trim();
    const sentCount = checkOtpRateLimit(req, res, state, `sms:${phone}`);
    if (sentCount === undefined) return true;
    const code = sentCount === 0 ? SEED_AUTH.defaultSmsOtpCode : String(739104 + state.seq).slice(-6).padStart(6, "0");
    const kind = asString(body?.kind) === "login_sms" ? "login_sms" : "two_factor_sms";
    const rendered = buildRenderedSmsOtp({
      id: `otp-sms-${String(state.seq)}`,
      to: phone,
      code,
      kind,
      ttlMs: state.otpPolicy.ttlMs,
    });
    state.smsOtp[phone] = [...(state.smsOtp[phone] ?? []), rendered];
    jsonReply(req, res, 200, { ok: true, phone, sent: true, expiresAt: rendered.expiresAt });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/sms/verify") {
    const phone = (asString(body?.phone) ?? SEED_AUTH.defaultPhone).trim();
    verifyAndReplyOtpSession(req, res, state, state.smsOtp[phone] ?? [], body?.code, `${phone}@sms.example.invalid`, false);
    return true;
  }

  return false;
}

function requireExpectedAccountSession(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  expectedAccountId: string | undefined,
): ReturnType<typeof resolveSession> {
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "authentication_required" });
    return undefined;
  }
  if (expectedAccountId && expectedAccountId !== session.accountId) {
    jsonReply(req, res, 409, { error: "account_mismatch" });
    return undefined;
  }
  return session;
}

async function createStripeFormResourceId(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  pathname: string,
  formBody: string,
  fallbackId: string,
): Promise<string> {
  if (!options.stripeOrigin) return fallbackId;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
  const upstream = await fetchImpl(`${options.stripeOrigin}${pathname}`, {
    method: "POST",
    headers,
    body: formBody,
  });
  if (!upstream.ok) return fallbackId;
  const parsed = asRecord(await upstream.json());
  return asString(parsed?.id) ?? fallbackId;
}

function handleSessionAndDeviceAuthRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): boolean {
  const body = asRecord(req.body);

  if (req.method === "GET" && req.pathname === "/api/auth/providers") {
    jsonReply(req, res, 200, { ...state.authProviders });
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
    const passwordBackup = req.query.password_backup === "1" || req.query.password_backup === "true";
    const session = resolveSession(req, state);
    state.googleOauthStates[oauthState] = {
      accountId: session?.accountId ?? "acct-grace-1",
      expectedEmail: session?.email ?? state.googleEmail,
      passwordBackup,
      webSignIn: true,
    };
    const params = new URLSearchParams({
      response_type: "code",
      client_id: "grace-cloud-emu",
      redirect_uri: `${requestOrigin(req)}/api/v1/eliza/google/connect/callback`,
      scope: GOOGLE_SCOPES.join(" "),
      state: oauthState,
    });
    const googleAuthBase = resolveGoogleAuthOrigin(options);
    sendRedirect(res, `${googleAuthBase}/o/oauth2/v2/auth?${params.toString()}`);
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/user") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, {
        error: "authentication_required",
        errorDescription: "Sign in required.",
        retryable: false,
      });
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

  if (req.method === "POST" && (req.pathname === "/api/auth/refresh" || req.pathname === "/api/v1/auth/refresh")) {
    const refreshRecord = resolveRefreshRecord(req, state);
    const currentSession = resolveSession(req, state);
    if (!refreshRecord && !currentSession) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    if (refreshRecord) {
      state.refreshTokens[refreshRecord.token] = { ...refreshRecord, revoked: true };
    }
    if (currentSession?.refreshToken && state.refreshTokens[currentSession.refreshToken]) {
      state.refreshTokens[currentSession.refreshToken] = {
        ...state.refreshTokens[currentSession.refreshToken],
        revoked: true,
      };
    }
    const email = refreshRecord?.email ?? currentSession!.email;
    const accountId = refreshRecord?.accountId ?? currentSession!.accountId;
    const displayName = refreshRecord?.displayName ?? currentSession!.displayName;
    const { session: next, refresh: nextRefresh } = issueSessionPair(state, email, { accountId, displayName });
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
      { "set-cookie": sessionAndRefreshCookies(req, next.token, nextRefresh.token) },
    );
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/auth/logout" || req.pathname === "/api/v1/auth/logout")) {
    const current = resolveSession(req, state);
    if (current) {
      delete state.sessions[current.token];
      if (current.refreshToken && state.refreshTokens[current.refreshToken]) {
        state.refreshTokens[current.refreshToken] = {
          ...state.refreshTokens[current.refreshToken],
          revoked: true,
        };
      }
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieRefresh = cookies[REFRESH_COOKIE] ?? cookies[FALLBACK_REFRESH_COOKIE];
    if (cookieRefresh && state.refreshTokens[cookieRefresh]) {
      state.refreshTokens[cookieRefresh] = { ...state.refreshTokens[cookieRefresh], revoked: true };
    }
    jsonReply(req, res, 200, { ok: true }, { "set-cookie": clearAuthCookies() });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/auth/device/authorize") {
    const session = requireExpectedAccountSession(req, res, state, asString(body?.expectedAccountId));
    if (!session) return true;
    const deviceState = asString(body?.state) ?? "a".repeat(43);
    const challenge = asString(body?.challenge) ?? "c".repeat(43);
    state.seq += 1;
    const code = sha256Hex(`${session.accountId}:${challenge}:${String(state.seq)}`);
    state.deviceAuthCodes[code] = {
      code,
      accountId: session.accountId,
      state: deviceState,
      challenge,
      createdAt: new Date().toISOString(),
    };
    const webOrigin = (options.webOrigin ?? requestOrigin(req)).replace(/\/+$/, "");
    const redirectUrl = `${webOrigin}/android/auth/callback?state=${encodeURIComponent(deviceState)}&code=${code}`;
    jsonReply(req, res, 200, { redirectUrl });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/password-backup") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const expectedOwnerId = asString(body?.expectedOwnerId);
    if (expectedOwnerId && expectedOwnerId !== session.accountId) {
      jsonReply(req, res, 409, { error: "account_mismatch" });
      return true;
    }
    const approval = asRecord(body?.approval);
    const approvalState = asString(approval?.state) ?? asString(body?.state) ?? "";
    const redirectUri = asString(approval?.redirectUri) ?? asString(body?.redirectUri) ?? "";
    if (!approvalState || !redirectUri) {
      jsonReply(req, res, 400, { error: "invalid_approval_request" });
      return true;
    }
    state.seq += 1;
    const code = makePasswordBackupCode(state.seq);
    state.passwordBackupApprovals[code] = {
      code,
      accountId: session.accountId,
      redirectUri,
      state: approvalState,
      createdAt: new Date().toISOString(),
    };
    const sep = redirectUri.includes("?") ? "&" : "?";
    const redirectUrl = `${redirectUri}${sep}state=${encodeURIComponent(approvalState)}&code=${encodeURIComponent(code)}`;
    jsonReply(req, res, 200, { redirectUrl });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/v1/app-auth/mobile/config") {
    jsonReply(req, res, 200, { nativeSignIn: true, clientId: "grace-emu-google-client", apiOrigin: requestOrigin(req) });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/app-auth/mobile/google") {
    const hasServerAuth = asString(body?.serverAuthCode) !== undefined;
    const { session } = issueSessionPair(state, asString(body?.email) ?? state.googleEmail, {
      acknowledged: !hasServerAuth,
    });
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

async function handleAuthRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (await handleOtpAuthRoutes(req, res, state, options)) return true;
  return handleSessionAndDeviceAuthRoutes(req, res, state, options);
}

const STRIPE_WEBHOOK_PATHS = new Set([
  "/api/v1/billing/webhooks/stripe",
  "/api/v1/billing/webhook",
  "/api/v1/webhooks/stripe",
  "/api/stripe/webhook",
]);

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
    jsonReply(req, res, 200, buildBillingSnapshot(state.subscriptionPlan, state.subscriptionStatus));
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
    const stripeSessionId = await createStripeFormResourceId(
      req,
      options,
      "/v1/checkout/sessions",
      "mode=subscription&customer=cus_emu_1",
      `cs_test_${String(++state.seq)}`,
    );
    const commandId = makeUuid(++state.seq);
    const stripeCheckoutBase = resolveStripeCheckoutOrigin(options);
    jsonReply(req, res, 200, {
      status: "open",
      commandId,
      sessionId: stripeSessionId,
      checkoutUrl: `${stripeCheckoutBase}/c/pay/${stripeSessionId}`,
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
    const portalId = await createStripeFormResourceId(
      req,
      options,
      "/v1/billing_portal/sessions",
      "customer=cus_emu_1",
      `bps_emu_${String(++state.seq)}`,
    );
    const stripePortalBase = resolveStripePortalOrigin(options);
    const url = `${stripePortalBase}/p/session/${portalId}`;
    jsonReply(req, res, 200, { url, portalUrl: url });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/subscription/redeem") {
    const session = requireExpectedAccountSession(req, res, state, asString(body?.expectedAccountId));
    if (!session) return true;
    const rawCode = (asString(body?.code) ?? "").trim();
    if (!rawCode) {
      jsonReply(req, res, 400, { error: "missing_code" });
      return true;
    }
    const canonical = normalizePromoCodeKey(rawCode);
    const idempotencyKey = asString(body?.idempotencyKey)?.trim();
    if (idempotencyKey) {
      const cached = state.redeemIdempotency[idempotencyKey];
      if (cached) {
        if (cached.accountId !== session.accountId || cached.code !== canonical) {
          jsonReply(req, res, 409, { error: "idempotency_conflict" });
          return true;
        }
        jsonReply(req, res, 200, cached.response);
        return true;
      }
    }
    const promo = findSeedPromoCode(rawCode);
    if (!promo) {
      jsonReply(req, res, 404, { error: "invalid_code" });
      return true;
    }
    const redeemed = state.redeemedPromoCodes[session.accountId] ?? [];
    if (redeemed.includes(canonical)) {
      jsonReply(req, res, 409, { error: "already_redeemed" });
      return true;
    }
    state.redeemedPromoCodes[session.accountId] = [...redeemed, canonical];
    state.subscriptionPlan = promo.plan;
    state.subscriptionStatus = "active";
    const response: Record<string, unknown> = { ok: true, code: promo.code, plan: state.subscriptionPlan, days: promo.days };
    if (idempotencyKey) {
      state.redeemIdempotency[idempotencyKey] = { accountId: session.accountId, code: canonical, response };
    }
    jsonReply(req, res, 200, response);
    return true;
  }

  if (req.method === "POST" && STRIPE_WEBHOOK_PATHS.has(req.pathname)) {
    const type = asString(body?.type) ?? "customer.subscription.updated";
    const dataObj = asRecord(asRecord(body?.data)?.object);
    const subStatus = asString(dataObj?.status);
    if (type === "customer.subscription.deleted") {
      state.subscriptionPlan = "free";
      state.subscriptionStatus = "canceled";
    } else if (type === "checkout.session.completed") {
      state.subscriptionPlan = "plus_monthly";
      state.subscriptionStatus = "active";
    } else if (type === "invoice.payment_failed") {
      state.subscriptionPlan = "plus_monthly";
      state.subscriptionStatus = "past_due";
    } else if (type === "customer.subscription.updated") {
      if (subStatus === "canceled") {
        state.subscriptionPlan = "free";
        state.subscriptionStatus = "canceled";
      } else if (subStatus === "trialing" || subStatus === "past_due" || subStatus === "active") {
        state.subscriptionPlan = "plus_monthly";
        state.subscriptionStatus = subStatus;
      }
    }
    jsonReply(req, res, 200, {
      received: true,
      type,
      plan: state.subscriptionPlan,
      subscriptionStatus: state.subscriptionStatus,
    });
    return true;
  }

  return false;
}

function handleGraceCloudControl(
  req: ParsedRequest,
  res: ServerResponse,
  ctx: EmulatorContext<GraceCloudEmulatorState>,
): boolean {
  if (handleScriptControl(req, res, ctx)) return true;
  const state = ctx.getState();
  const body = asRecord(req.body);
  if (req.method === "POST" && req.pathname === "/__control/decision") {
    if (Array.isArray(body?.decisions)) {
      const queued: GraceCloudScriptedDecision[] = [];
      for (const entry of body.decisions) {
        const rec = asRecord(entry);
        const g = asString(rec?.goalIncludes);
        const l = asStringArray(rec?.labels);
        if (g && l) queued.push({ goalIncludes: g, labels: l });
      }
      state.scriptedDecisions = queued;
      jsonReply(req, res, 200, { ok: true, queued: queued.length });
      return true;
    }
    const goalIncludes = asString(body?.goalIncludes);
    const labels = asStringArray(body?.labels);
    state.scriptedDecision = goalIncludes && labels ? { goalIncludes, labels } : undefined;
    jsonReply(req, res, 200, { ok: true });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/auth-providers") {
    const google = asBoolean(body?.google);
    const email = asBoolean(body?.email);
    const sms = asBoolean(body?.sms);
    if (google !== undefined) state.authProviders.google = google;
    if (email !== undefined) state.authProviders.email = email;
    if (sms !== undefined) state.authProviders.sms = sms;
    jsonReply(req, res, 200, { ok: true, providers: { ...state.authProviders } });
    return true;
  }

  if (req.pathname === "/__control/sms") {
    if (req.method === "GET") {
      jsonReply(req, res, 200, { ok: true, sms: state.smsOtp });
      return true;
    }
    if (req.method === "POST") {
      const phone = (asString(body?.phone) ?? SEED_AUTH.defaultPhone).trim();
      const code = asString(body?.code) ?? SEED_AUTH.defaultSmsOtpCode;
      const ttlMs = asNumber(body?.ttlMs) ?? state.otpPolicy.ttlMs;
      state.seq += 1;
      const rendered = buildRenderedSmsOtp({
        id: `otp-sms-ctrl-${String(state.seq)}`,
        to: phone,
        code,
        ttlMs,
      });
      state.smsOtp[phone] = [...(state.smsOtp[phone] ?? []), rendered];
      jsonReply(req, res, 200, { ok: true, phone, message: rendered });
      return true;
    }
  }

  if (req.method === "POST" && req.pathname === "/__control/otp-policy") {
    const ttlMs = asNumber(body?.ttlMs);
    const maxAttempts = asNumber(body?.maxAttempts);
    const maxSends = asNumber(body?.maxSends);
    if (ttlMs !== undefined) state.otpPolicy.ttlMs = ttlMs;
    if (maxAttempts !== undefined) state.otpPolicy.maxAttempts = maxAttempts;
    if (maxSends !== undefined) state.otpPolicy.maxSends = maxSends;
    const expireEmail = asString(body?.expireEmail)?.trim().toLowerCase();
    if (expireEmail && state.inboxOtp[expireEmail]) {
      const past = new Date(Date.now() - 1000).toISOString();
      state.inboxOtp[expireEmail] = state.inboxOtp[expireEmail].map((item) => ({ ...item, expiresAt: past }));
    }
    const expirePhone = asString(body?.expirePhone)?.trim();
    if (expirePhone && state.smsOtp[expirePhone]) {
      const past = new Date(Date.now() - 1000).toISOString();
      state.smsOtp[expirePhone] = state.smsOtp[expirePhone].map((item) => ({ ...item, expiresAt: past }));
    }
    jsonReply(req, res, 200, { ok: true, policy: { ...state.otpPolicy } });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/billing") {
    const plan = asString(body?.plan);
    const status = asString(body?.status) as GraceCloudBillingStatus | undefined;
    if (plan === "free" || plan === "plus_monthly") state.subscriptionPlan = plan;
    if (status === "active" || status === "trialing" || status === "past_due" || status === "canceled") {
      state.subscriptionStatus = status;
    }
    jsonReply(req, res, 200, {
      ok: true,
      plan: state.subscriptionPlan,
      subscriptionStatus: state.subscriptionStatus,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/llm-mode") {
    const mode = asString(body?.mode) as GraceCloudLlmMode | undefined;
    if (mode !== "normal" && mode !== "warming" && mode !== "allowance_exhausted") {
      jsonReply(req, res, 400, { error: "mode must be normal, warming, or allowance_exhausted" });
      return true;
    }
    state.llmMode = mode;
    jsonReply(req, res, 200, { ok: true, mode });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/speech-mode") {
    const mode = asString(body?.mode) as GraceCloudSpeechMode | undefined;
    if (
      mode !== undefined &&
      mode !== "normal" &&
      mode !== "warming" &&
      mode !== "allowance_exhausted" &&
      mode !== "ws_allowance_exhausted"
    ) {
      jsonReply(req, res, 400, { error: "invalid speech mode" });
      return true;
    }
    if (mode !== undefined) state.speechMode = mode;
    const consentGranted = asBoolean(body?.consentGranted);
    if (consentGranted !== undefined) state.speechConsentGranted = consentGranted;
    const dailySessionsUsed = asNumber(body?.dailySessionsUsed);
    if (dailySessionsUsed !== undefined) state.speechDailySessionsUsed = dailySessionsUsed;
    jsonReply(req, res, 200, {
      ok: true,
      mode: state.speechMode,
      speechConsentGranted: state.speechConsentGranted,
      speechDailySessionsUsed: state.speechDailySessionsUsed,
    });
    return true;
  }

  return false;
}

function parseEmulatorIsoDuration(raw: string): { readonly durationSeconds: number; readonly durationLabel: string } {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(raw.trim());
  if (!match) return { durationSeconds: 0, durationLabel: "" };
  const hours = Number(match[1] ?? "0");
  const minutes = Number(match[2] ?? "0");
  const seconds = Number(match[3] ?? "0");
  const total = hours * 3600 + minutes * 60 + seconds;
  if (total <= 0) return { durationSeconds: 0, durationLabel: "" };
  const sec = String(seconds).padStart(2, "0");
  return hours > 0
    ? { durationSeconds: total, durationLabel: `${hours}:${String(minutes).padStart(2, "0")}:${sec}` }
    : { durationSeconds: total, durationLabel: `${minutes}:${sec}` };
}

function toProductVideo(video: EmulatedYoutubeVideo) {
  const dur = parseEmulatorIsoDuration(video.duration);
  return {
    id: video.id,
    title: video.title,
    channel: video.channelTitle,
    thumbnailUrl: video.thumbnailUrl,
    durationSeconds: dur.durationSeconds,
    durationLabel: dur.durationLabel,
  };
}

function handleVideoProductRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
): boolean {
  if (req.method === "GET" && req.pathname === "/api/product/videos/browse") {
    const rawTopic = (req.query.topic ?? "").trim().toLowerCase();
    const topic = rawTopic === "music" || rawTopic === "nature" || rawTopic === "cooking" || rawTopic === "classic-tv" || rawTopic === "news"
      ? rawTopic
      : "featured";
    const items = createSeedYoutubeVideos()
      .filter((v) => v.embeddable && v.topics.includes(topic))
      .map(toProductVideo);
    jsonReply(req, res, 200, { topic, items });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/api/product/videos/search") {
    const q = (req.query.q ?? "").trim().slice(0, 200);
    const lower = q.toLowerCase();
    if (lower.includes("__quota__")) {
      jsonReply(req, res, 429, { error: "youtube_quota_exceeded" });
      return true;
    }
    if (lower.includes("__error__")) {
      jsonReply(req, res, 502, { error: "youtube_unavailable" });
      return true;
    }
    if (q === "" || lower.includes("__empty__") || lower.includes("zzznomatch")) {
      jsonReply(req, res, 200, { query: q, items: [] });
      return true;
    }
    const tokens = lower.split(/[^a-z0-9-]+/).filter((t) => t.length > 1);
    const items = createSeedYoutubeVideos()
      .filter((v) => v.embeddable)
      .filter((v) => {
        const hay = `${v.title} ${v.channelTitle} ${v.topics.join(" ")} ${v.keywords.join(" ")}`.toLowerCase();
        return tokens.some((tok) => hay.includes(tok));
      })
      .map(toProductVideo);
    jsonReply(req, res, 200, { query: q, items });
    return true;
  }

  if (req.pathname === "/api/product/videos/history") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "authentication_required" });
      return true;
    }
    const existing: GraceCloudVideoHistoryItem[] = state.videoHistory[session.accountId] ?? [];
    if (req.method === "GET") {
      jsonReply(req, res, 200, { items: existing });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body);
      const id = (asString(body?.id) ?? "").trim();
      const title = (asString(body?.title) ?? "").trim();
      const thumbnailUrl = (asString(body?.thumbnailUrl) ?? "").trim().slice(0, 1000);
      const validId = /^[A-Za-z0-9_-]{1,64}$/.test(id);
      const validThumb = thumbnailUrl === "" || /^https:\/\//i.test(thumbnailUrl);
      if (!validId || title === "" || title.length > 300 || !validThumb) {
        jsonReply(req, res, 400, { error: "invalid_video_history_item" });
        return true;
      }
      const entry: GraceCloudVideoHistoryItem = {
        id,
        title,
        channel: (asString(body?.channel) ?? "").trim().slice(0, 200),
        thumbnailUrl,
        durationSeconds: Math.max(0, Math.trunc(asNumber(body?.durationSeconds) ?? 0)),
        durationLabel: (asString(body?.durationLabel) ?? "").trim().slice(0, 32),
        watchedAt: Math.max(0, Math.trunc(asNumber(body?.watchedAt) ?? Date.now())),
      };
      const next: GraceCloudVideoHistoryItem[] = [entry, ...existing.filter((item) => item.id !== id)].slice(0, 50);
      state.videoHistory[session.accountId] = next;
      jsonReply(req, res, 200, { items: next });
      return true;
    }
    if (req.method === "DELETE") {
      const videoId = (req.query.videoId ?? "").trim();
      if (videoId !== "" && !/^[A-Za-z0-9_-]{1,64}$/.test(videoId)) {
        jsonReply(req, res, 400, { error: "invalid_video_history_item" });
        return true;
      }
      const next: GraceCloudVideoHistoryItem[] = videoId !== "" ? existing.filter((item) => item.id !== videoId) : [];
      state.videoHistory[session.accountId] = next;
      jsonReply(req, res, 200, { items: next });
      return true;
    }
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
        jsonReply(req, res, 200, { ok: true, status: "ok", service: "grace-cloud-emulator" });
        return;
      }

      if (req.method === "GET" && req.pathname === "/.well-known/assetlinks.json") {
        jsonReply(req, res, 200, [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: ASSETLINKS_PACKAGE_NAME,
              sha256_cert_fingerprints: [ASSETLINKS_FINGERPRINT],
            },
          },
        ]);
        return;
      }

      const inboxMatch = /^\/api\/test\/inbox\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && inboxMatch) {
        const email = decodeURIComponent(inboxMatch[1] ?? "").toLowerCase();
        const messages = state.inboxOtp[email] ?? [];
        const activeCodes = messages.filter((m) => !m.consumed && Date.parse(m.expiresAt) > Date.now()).map((m) => m.code);
        jsonReply(req, res, 200, {
          email,
          codes: activeCodes.length > 0 ? activeCodes : messages.map((m) => m.code),
          messages,
        });
        return;
      }

      const smsMatch = /^\/api\/test\/sms\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && smsMatch) {
        const phone = decodeURIComponent(smsMatch[1] ?? "");
        const messages = state.smsOtp[phone] ?? [];
        const activeCodes = messages.filter((m) => !m.consumed && Date.parse(m.expiresAt) > Date.now()).map((m) => m.code);
        jsonReply(req, res, 200, {
          phone,
          codes: activeCodes.length > 0 ? activeCodes : messages.map((m) => m.code),
          messages,
        });
        return;
      }

      if (handleWebRoutes(req, res)) return;
      if (handleVideoProductRoutes(req, res, state)) return;
      if (await handleAuthRoutes(req, res, state, options)) return;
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
