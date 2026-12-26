import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { bearerToken, parseCookies, sendJson, type EmulatorOptions, type ParsedRequest } from "vibestack/emulate";
import {
  buildRenderedOtpEmail,
  buildRenderedSmsOtp,
  SEED_AUTH,
  SEED_CONTACTS,
  SEED_USERS,
  type RenderedOtpEmail,
  type RenderedSmsOtp,
  type SeedContact,
} from "./seed-data.ts";
import { requestCorsHeaders, requestOrigin } from "./shared.ts";
import type { SpeechTurnStep } from "./speech-turns.ts";

export type GraceCloudLlmUpstreamMode = "cerebras-live" | "openai-live" | "ollama-live" | "emulator";

export interface GraceCloudLlmUpstream {
  readonly mode: GraceCloudLlmUpstreamMode;
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly model?: string;
  readonly maxTokens?: number;
  readonly disableReasoning?: boolean;
  readonly reasoningEffort?: "none" | "low" | "medium" | "high";
  readonly temperature?: number;
  readonly fetchImpl?: typeof fetch;
}

export interface GraceCloudLlmAuditEvent {
  readonly callIndex: number;
  readonly timestamp: string;
  readonly mode: GraceCloudLlmUpstreamMode;
  readonly endpoint: string;
  readonly requestedModel: string;
  readonly responseModel: string;
  readonly responseId: string;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly streamed: boolean;
  readonly bypassed: false;
  readonly messageCount: number;
  readonly systemPromptChars: number;
  readonly lastUserMessage: string;
  readonly rawAssistantText: string;
}

export interface GraceCloudEmulatorOptions extends EmulatorOptions {
  readonly googleOrigin?: string;
  readonly mailProvidersOrigin?: string;
  readonly cartesiaOrigin?: string;
  readonly stripeOrigin?: string;
  readonly llmUpstream?: GraceCloudLlmUpstream;
  readonly onLlmAudit?: (event: GraceCloudLlmAuditEvent) => void;
  readonly googleEmail?: string;
  readonly accountEmail?: string;
  readonly accountName?: string;
  readonly webOrigin?: string;
  readonly externalRedirectOrigins?: boolean;
  readonly defaultSessionToken?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface GraceCloudSession {
  readonly token: string;
  readonly refreshToken?: string;
  readonly credentialId: string;
  readonly code: string;
  readonly expiresAt: string;
  readonly acknowledged: boolean;
  readonly accountId: string;
  readonly email: string;
  readonly organizationId: string;
  readonly displayName: string;
}

export interface GraceCloudRefreshRecord {
  readonly token: string;
  readonly sessionToken: string;
  readonly accountId: string;
  readonly email: string;
  readonly organizationId: string;
  readonly displayName: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
}

export interface GraceCloudSpeechSession {
  readonly sessionId: string;
  readonly token: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
  readonly opened: boolean;
  readonly heardPcmBytes: number;
  readonly lostPcmBytes: number;
}

export interface GraceCloudArrivalCursor {
  readonly cursor: string;
  readonly accountId: string;
  readonly grantId: string;
  readonly historyId: string;
  readonly expiresAt: number;
}

export interface GraceCloudInboxOperation {
  readonly requestId: string;
  readonly grantId: string;
  readonly kind: string;
  readonly reviewDigest: string;
  readonly state: "prepared" | "dispatched" | "succeeded" | "rejected" | "outcome-unknown";
  readonly providerResult: Readonly<Record<string, unknown>> | null;
  readonly rejectionCode: string | null;
  readonly createdAt: string;
  readonly dispatchedAt: string | null;
  readonly finishedAt: string | null;
  readonly proposal: Readonly<Record<string, unknown>>;
}

export interface GraceCloudSentRecord {
  readonly operationId: string;
  readonly accountId: string;
  readonly grantId: string;
  readonly messageId: string;
  readonly threadId: string;
}

export interface GraceCloudConnectionSession {
  readonly accountId: string;
  readonly proof?: string;
  readonly sessionId: string;
  readonly provider: string;
  readonly loginHint: string;
  readonly status: "pending" | "allowed" | "cancelled" | "refused";
  readonly address: string;
}

export type ConnectionPolls = Map<GraceCloudConnectionSession, { namespace: string; finish: () => void }>;

export const connectionPolls = new WeakMap<GraceCloudEmulatorState, ConnectionPolls>();

export function settleConnection(
  state: GraceCloudEmulatorState, sessionId: string, status: "allowed" | "refused" | "cancelled", address = "",
): boolean {
  const session = state.connectionSessions[sessionId];
  if (session?.status !== "pending") return false;
  state.connectionSessions[sessionId] = { ...session, status, address };
  if (status === "allowed" && session.provider !== "google") {
    const slug = session.provider;
    state.connectedProviders[slug] = {
      accountId: session.accountId, grantId: makeUuid(++state.seq), address, name: slug.charAt(0).toUpperCase() + slug.slice(1),
    };
  }
  connectionPolls.get(state)?.get(session)?.finish();
  return true;
}

export interface GraceCloudScriptedDecision {
  readonly goalIncludes: string;
  readonly labels: readonly string[];
}

export interface GraceCloudCalendarReminder {
  readonly accountId: string;
  readonly grantId: string;
  readonly occurrenceId: string;
  readonly version: string;
  readonly title: string;
  readonly seriesId?: string;
  readonly minutes: number;
  readonly fireAt: number;
}

export interface GraceCloudDeviceAuthRecord {
  readonly code: string;
  readonly accountId: string;
  readonly state: string;
  readonly challenge: string;
  readonly createdAt: string;
}

export interface GraceCloudPasswordBackupRecord {
  readonly code: string;
  readonly accountId: string;
  readonly redirectUri: string;
  readonly state: string;
  readonly createdAt: string;
}

export type GraceCloudBillingStatus = "active" | "trialing" | "past_due" | "canceled";
export type GraceCloudLlmMode = "normal" | "warming" | "allowance_exhausted";
export type GraceCloudSpeechMode = "normal" | "warming" | "allowance_exhausted" | "ws_allowance_exhausted";

export interface GraceCloudEmulatorState {
  seq: number;
  llmCallSeq: number;
  sessions: Record<string, GraceCloudSession>;
  refreshTokens: Record<string, GraceCloudRefreshRecord>;
  authProviders: { google: boolean; email: boolean; sms: boolean };
  inboxOtp: Record<string, RenderedOtpEmail[]>;
  smsOtp: Record<string, RenderedSmsOtp[]>;
  otpSendCounts: Record<string, number>;
  usedBackupCodes: string[];
  otpPolicy: { ttlMs: number; maxAttempts: number; maxSends: number };
  deviceAuthCodes: Record<string, GraceCloudDeviceAuthRecord>;
  passwordBackupApprovals: Record<string, GraceCloudPasswordBackupRecord>;
  subscriptionPlan: "free" | "plus_monthly";
  subscriptionStatus: GraceCloudBillingStatus;
  redeemedPromoCodes: Record<string, string[]>;
  redeemIdempotency: Record<string, { readonly accountId: string; readonly code: string; readonly response: Record<string, unknown> }>;
  speechConsentGranted: boolean;
  speechDailySessionsUsed: number;
  speechMode: GraceCloudSpeechMode;
  speechConnectedAfterMs: number;
  speechTurns: readonly SpeechTurnStep[];
  speechSessions: Record<string, GraceCloudSpeechSession>;
  llmMode: GraceCloudLlmMode;
  llmIdempotency: Record<string, { readonly status: number; readonly body: string; readonly contentType: string }>;
  googleConnected: boolean;
  googleGrantId: string;
  googleEmail: string;
  googleAccessToken: string | undefined;
  googleCapabilities: string[];
  googleOauthStates: Record<
    string,
    {
      readonly accountId: string;
      readonly expectedEmail: string;
      readonly sessionId?: string;
      readonly passwordBackup?: boolean;
      readonly webSignIn?: boolean;
    }
  >;
  arrivalCursors: Record<string, GraceCloudArrivalCursor>;
  inboxOperations: Record<string, GraceCloudInboxOperation>;
  sentOperations: Record<string, GraceCloudSentRecord>;
  calendarIdempotency: Record<string, { readonly fingerprint: string; readonly event: Record<string, unknown> }>;
  calendarReminders: Record<string, GraceCloudCalendarReminder>;
  contacts: SeedContact[];
  connectionSessions: Record<string, GraceCloudConnectionSession>;
  connectedProviders: Record<string, { readonly accountId: string; readonly grantId: string; readonly address: string; readonly name: string }>;
  scriptedReplies: string[];
  scriptedDecision?: GraceCloudScriptedDecision;
  scriptedDecisions: GraceCloudScriptedDecision[];
}

export const SESSION_COOKIE = "__Host-eliza-session";
export const FALLBACK_SESSION_COOKIE = "eliza-session";
export const REFRESH_COOKIE = "__Host-eliza-refresh";
export const FALLBACK_REFRESH_COOKIE = "eliza-refresh";
export const DEFAULT_ACCOUNT_ID = "acct-grace-1";
export const DEFAULT_ORG_ID = "org-grace-1";
export const DEFAULT_GOOGLE_GRANT_ID = "00000000-0000-4000-8000-000000000001";
export const ASSETLINKS_PACKAGE_NAME = "technology.graceful.grace";
export const ASSETLINKS_FINGERPRINT =
  "41:C2:73:72:4A:EA:BA:69:3F:1B:B0:91:A0:8B:E7:60:7E:75:AD:D8:A4:C4:19:9B:AF:69:50:0C:3A:89:C0:64";

export const GOOGLE_CAPABILITIES: readonly string[] = [
  "google.basic_identity",
  "google.gmail.triage",
  "google.gmail.send",
  "google.gmail.trash",
  "google.gmail.manage",
  "google.gmail.drafts",
  "google.calendar.read",
  "google.calendar.write",
];

export const GOOGLE_SCOPES: readonly string[] = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/calendar.events",
];

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export function sha256Parts(parts: readonly string[]): string {
  return sha256Hex(JSON.stringify(parts));
}

export function makeUuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0").slice(-12)}`;
}

export function makeSessionToken(seq: number): string {
  const pad = String(seq).padStart(43, "0").slice(-43);
  return `eliza_session_${pad}`;
}

export function makeRefreshToken(seq: number): string {
  const pad = String(seq).padStart(43, "0").slice(-43);
  return `eliza_refresh_${pad}`;
}

export function makePasswordBackupCode(seq: number): string {
  const digest = createHash("sha256").update(`pbackup:${String(seq)}`).digest("base64url").slice(0, 43);
  return `pbackup_${digest}`;
}

export function defaultGraceCloudState(options: GraceCloudEmulatorOptions = {}): GraceCloudEmulatorState {
  const defaultToken = options.defaultSessionToken ?? makeSessionToken(1);
  const defaultRefresh = makeRefreshToken(1);
  const accountEmail = (options.accountEmail ?? options.googleEmail ?? SEED_AUTH.defaultEmail).toLowerCase();
  const googleEmail = (options.googleEmail ?? SEED_AUTH.defaultEmail).toLowerCase();
  const displayName = options.accountName ?? "Grace Member";
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  return {
    seq: 10,
    llmCallSeq: 0,
    sessions: {
      [defaultToken]: {
        token: defaultToken,
        refreshToken: defaultRefresh,
        credentialId: makeUuid(1),
        code: "code-1",
        expiresAt,
        acknowledged: true,
        accountId: DEFAULT_ACCOUNT_ID,
        email: accountEmail,
        organizationId: DEFAULT_ORG_ID,
        displayName,
      },
    },
    refreshTokens: {
      [defaultRefresh]: {
        token: defaultRefresh,
        sessionToken: defaultToken,
        accountId: DEFAULT_ACCOUNT_ID,
        email: accountEmail,
        organizationId: DEFAULT_ORG_ID,
        displayName,
        expiresAt,
        revoked: false,
      },
    },
    authProviders: { google: true, email: true, sms: true },
    inboxOtp: {
      [accountEmail]: [
        buildRenderedOtpEmail({
          id: "otp-email-seed-1",
          to: accountEmail,
          code: SEED_AUTH.defaultEmailOtpCode,
          kind: "login_otp",
        }),
      ],
    },
    smsOtp: {
      [SEED_AUTH.defaultPhone]: [
        buildRenderedSmsOtp({
          id: "otp-sms-seed-1",
          to: SEED_AUTH.defaultPhone,
          code: SEED_AUTH.defaultSmsOtpCode,
          kind: "two_factor_sms",
        }),
      ],
    },
    otpSendCounts: {},
    usedBackupCodes: [],
    otpPolicy: {
      ttlMs: SEED_AUTH.otpTtlMs,
      maxAttempts: SEED_AUTH.maxOtpAttempts,
      maxSends: 20,
    },
    deviceAuthCodes: {},
    passwordBackupApprovals: {},
    subscriptionPlan: "free",
    subscriptionStatus: "active",
    redeemedPromoCodes: {},
    redeemIdempotency: {},
    speechConsentGranted: false,
    speechDailySessionsUsed: 0,
    speechMode: "normal",
    speechConnectedAfterMs: 0,
    speechTurns: [],
    speechSessions: {},
    llmMode: "normal",
    llmIdempotency: {},
    googleConnected: true,
    googleGrantId: DEFAULT_GOOGLE_GRANT_ID,
    googleEmail,
    googleAccessToken: undefined,
    googleCapabilities: [...GOOGLE_CAPABILITIES],
    googleOauthStates: {},
    arrivalCursors: {},
    inboxOperations: {},
    sentOperations: {},
    calendarIdempotency: {},
    calendarReminders: {},
    contacts: [...SEED_CONTACTS],
    connectionSessions: {},
    connectedProviders: {},
    scriptedReplies: [],
    scriptedDecisions: [],
  };
}

function isSessionActive(found: GraceCloudSession | undefined): found is GraceCloudSession {
  return Boolean(found?.acknowledged && Date.parse(found.expiresAt) > Date.now());
}

export function resolveSession(req: ParsedRequest, state: GraceCloudEmulatorState): GraceCloudSession | undefined {
  const bearer = bearerToken(req.headers);
  if (bearer) {
    const found = state.sessions[bearer];
    if (isSessionActive(found)) return found;
  }
  const cookies = parseCookies(req.headers.cookie);
  const fromHost = cookies[SESSION_COOKIE];
  if (fromHost) {
    const found = state.sessions[fromHost];
    if (isSessionActive(found)) return found;
  }
  const fromFallback = cookies[FALLBACK_SESSION_COOKIE];
  if (fromFallback) {
    const found = state.sessions[fromFallback];
    if (isSessionActive(found)) return found;
  }
  return undefined;
}

export function issueSessionPair(
  state: GraceCloudEmulatorState,
  email: string,
  opts: {
    readonly acknowledged?: boolean;
    readonly accountId?: string;
    readonly displayName?: string;
  } = {},
): { readonly session: GraceCloudSession; readonly refresh: GraceCloudRefreshRecord } {
  state.seq += 1;
  const token = makeSessionToken(state.seq);
  const refreshToken = makeRefreshToken(state.seq);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const address = email.toLowerCase();
  const known = Object.values(state.refreshTokens).find((entry) => entry.email.toLowerCase() === address);
  const seeded = SEED_USERS.find((user) => user.email === address);
  const accountId = opts.accountId ?? known?.accountId ?? seeded?.accountId ?? `acct-grace-${String(state.seq)}`;
  const displayName = opts.displayName ?? known?.displayName ?? seeded?.name ?? "Grace Member";
  const session: GraceCloudSession = {
    token,
    refreshToken,
    credentialId: makeUuid(state.seq),
    code: `code-${String(state.seq)}`,
    expiresAt,
    acknowledged: opts.acknowledged ?? true,
    accountId,
    email,
    organizationId: DEFAULT_ORG_ID,
    displayName,
  };
  const refresh: GraceCloudRefreshRecord = {
    token: refreshToken,
    sessionToken: token,
    accountId,
    email,
    organizationId: DEFAULT_ORG_ID,
    displayName,
    expiresAt,
    revoked: false,
  };
  state.sessions[token] = session;
  state.refreshTokens[refreshToken] = refresh;
  return { session, refresh };
}

export function sessionAndRefreshCookies(req: ParsedRequest, sessionToken: string, refreshToken: string): string[] {
  const isHttps = requestOrigin(req).startsWith("https://");
  if (isHttps) {
    return [
      `${SESSION_COOKIE}=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Secure`,
      `${REFRESH_COOKIE}=${refreshToken}; Path=/; HttpOnly; SameSite=Lax; Secure`,
    ];
  }
  return [
    `${FALLBACK_SESSION_COOKIE}=${sessionToken}; Path=/; HttpOnly; SameSite=Lax`,
    `${FALLBACK_REFRESH_COOKIE}=${refreshToken}; Path=/; HttpOnly; SameSite=Lax`,
  ];
}

export function resolveGoogleAuthOrigin(options: GraceCloudEmulatorOptions): string {
  return !options.externalRedirectOrigins && options.googleOrigin
    ? options.googleOrigin.replace(/\/+$/, "")
    : "https://accounts.google.com";
}

export function resolveStripeCheckoutOrigin(options: GraceCloudEmulatorOptions): string {
  return !options.externalRedirectOrigins && options.stripeOrigin
    ? options.stripeOrigin.replace(/\/+$/, "")
    : "https://checkout.stripe.com";
}

export function resolveStripePortalOrigin(options: GraceCloudEmulatorOptions): string {
  return !options.externalRedirectOrigins && options.stripeOrigin
    ? options.stripeOrigin.replace(/\/+$/, "")
    : "https://billing.stripe.com";
}

export function resolveRefreshRecord(req: ParsedRequest, state: GraceCloudEmulatorState): GraceCloudRefreshRecord | undefined {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[REFRESH_COOKIE] ?? cookies[FALLBACK_REFRESH_COOKIE];
  if (!token) return undefined;
  const found = state.refreshTokens[token];
  if (!found || found.revoked || Date.parse(found.expiresAt) <= Date.now()) return undefined;
  return found;
}

export function jsonReply(
  req: ParsedRequest,
  res: ServerResponse,
  status: number,
  data: unknown,
  extraHeaders?: Readonly<Record<string, string | string[]>>,
): void {
  const merged: Record<string, string | string[]> = { ...requestCorsHeaders(req) };
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      merged[key] = value;
    }
  }
  if (res.writableEnded || res.destroyed) return;
  const setCookie = merged["set-cookie"];
  if (Array.isArray(setCookie)) {
    const scalar: Record<string, string> = {};
    for (const [k, v] of Object.entries(merged)) {
      if (typeof v === "string") scalar[k] = v;
    }
    res.setHeader("set-cookie", setCookie);
    sendJson(res, status, data, scalar);
    return;
  }
  const scalar: Record<string, string> = {};
  for (const [k, v] of Object.entries(merged)) {
    if (typeof v === "string") scalar[k] = v;
  }
  sendJson(res, status, data, scalar);
}

export function buildBillingSnapshot(
  plan: "free" | "plus_monthly",
  subscriptionStatus: GraceCloudBillingStatus = "active",
): Record<string, unknown> {
  const now = Date.now();
  const paid = plan === "plus_monthly";
  const effectivePaid = paid && subscriptionStatus !== "canceled";
  const periodStart = now - 86_400_000;
  const periodEnd = now + 29 * 86_400_000;
  return {
    plan,
    monthlyTokensRemaining: effectivePaid ? 1_000_000 : 25_000,
    speechDailySessionLimit: effectivePaid ? 100 : 10,
    data: {
      schemaVersion: 3,
      observedAt: now,
      account: { status: "active" },
      balance: { usdMicros: effectivePaid ? 25_000_000 : 5_000_000, revision: 1 },
      plan: { key: plan, source: paid ? "subscription" : "free", effectiveUntil: null },
      subscription: paid
        ? {
            id: "sub_emu_1",
            planKey: "plus_monthly",
            status: subscriptionStatus,
            periodStart,
            periodEnd,
            cancelAtPeriodEnd: subscriptionStatus === "canceled",
            pendingPlanKey: null,
            dunningEndsAt: subscriptionStatus === "past_due" ? now + 7 * 86_400_000 : null,
            revision: 1,
            control: {
              action: subscriptionStatus === "canceled" ? "reactivate" : "cancel",
              eligible: true,
              expectedSubscriptionRevision: 1,
            },
          }
        : null,
      grant: null,
      allowance: {
        state: "open",
        granted: effectivePaid ? 20_000_000 : 2_000_000,
        adjustment: 0,
        available: effectivePaid ? 20_000_000 : 2_000_000,
        reserved: 0,
        settled: 0,
        expired: 0,
        clawedBack: 0,
        periodStart,
        resetsAt: periodEnd,
      },
      funding: {
        inference: "allowanceThenCredits",
        speech: "allowanceThenCredits",
        maps: "allowanceThenCredits",
      },
    },
  };
}
