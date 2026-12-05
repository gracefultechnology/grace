import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { bearerToken, parseCookies, sendJson, type EmulatorOptions, type ParsedRequest } from "vibestack/emulate";
import { requestCorsHeaders } from "./shared.ts";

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
  readonly defaultSessionToken?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface GraceCloudSession {
  readonly token: string;
  readonly credentialId: string;
  readonly code: string;
  readonly expiresAt: string;
  readonly acknowledged: boolean;
  readonly accountId: string;
  readonly email: string;
  readonly organizationId: string;
  readonly displayName: string;
}

export interface GraceCloudSpeechSession {
  readonly sessionId: string;
  readonly token: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
  readonly opened: boolean;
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
  readonly sessionId: string;
  readonly provider: string;
  readonly loginHint: string;
  readonly status: "pending" | "allowed" | "cancelled" | "refused";
  readonly address: string;
}

export interface GraceCloudScriptedDecision {
  readonly goalIncludes: string;
  readonly labels: readonly string[];
}

export interface GraceCloudEmulatorState {
  seq: number;
  llmCallSeq: number;
  sessions: Record<string, GraceCloudSession>;
  inboxOtp: Record<string, string[]>;
  smsOtp: Record<string, string[]>;
  subscriptionPlan: "free" | "plus_monthly";
  speechConsentGranted: boolean;
  speechSessions: Record<string, GraceCloudSpeechSession>;
  googleConnected: boolean;
  googleGrantId: string;
  googleEmail: string;
  googleAccessToken: string | undefined;
  googleCapabilities: string[];
  googleOauthStates: Record<string, { readonly accountId: string; readonly expectedEmail: string; readonly sessionId?: string }>;
  arrivalCursors: Record<string, GraceCloudArrivalCursor>;
  inboxOperations: Record<string, GraceCloudInboxOperation>;
  sentOperations: Record<string, GraceCloudSentRecord>;
  connectionSessions: Record<string, GraceCloudConnectionSession>;
  connectedProviders: Record<string, { readonly grantId: string; readonly address: string; readonly name: string }>;
  scriptedReplies: string[];
  scriptedDecision?: GraceCloudScriptedDecision;
}

export const SESSION_COOKIE = "__Host-eliza-session";
export const FALLBACK_SESSION_COOKIE = "eliza-session";
export const DEFAULT_ACCOUNT_ID = "acct-grace-1";
export const DEFAULT_ORG_ID = "org-grace-1";
export const DEFAULT_GOOGLE_GRANT_ID = "00000000-0000-4000-8000-000000000001";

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

export function defaultGraceCloudState(options: GraceCloudEmulatorOptions = {}): GraceCloudEmulatorState {
  const defaultToken = options.defaultSessionToken ?? makeSessionToken(1);
  const accountEmail = options.accountEmail ?? options.googleEmail ?? "member@gmail.example";
  const googleEmail = options.googleEmail ?? "member@gmail.example";
  const displayName = options.accountName ?? "Grace Member";
  return {
    seq: 10,
    llmCallSeq: 0,
    sessions: {
      [defaultToken]: {
        token: defaultToken,
        credentialId: makeUuid(1),
        code: "code-1",
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        acknowledged: true,
        accountId: DEFAULT_ACCOUNT_ID,
        email: accountEmail,
        organizationId: DEFAULT_ORG_ID,
        displayName,
      },
    },
    inboxOtp: {},
    smsOtp: {},
    subscriptionPlan: "free",
    speechConsentGranted: false,
    speechSessions: {},
    googleConnected: true,
    googleGrantId: DEFAULT_GOOGLE_GRANT_ID,
    googleEmail,
    googleAccessToken: undefined,
    googleCapabilities: [...GOOGLE_CAPABILITIES],
    googleOauthStates: {},
    arrivalCursors: {},
    inboxOperations: {},
    sentOperations: {},
    connectionSessions: {},
    connectedProviders: {
      outlook: { grantId: makeUuid(2), address: "member@outlook.example", name: "Outlook" },
    },
    scriptedReplies: [],
  };
}

export function resolveSession(req: ParsedRequest, state: GraceCloudEmulatorState): GraceCloudSession | undefined {
  const bearer = bearerToken(req.headers);
  if (bearer) {
    const found = state.sessions[bearer];
    if (found?.acknowledged) return found;
  }
  const cookies = parseCookies(req.headers.cookie);
  const fromHost = cookies[SESSION_COOKIE];
  if (fromHost) {
    const found = state.sessions[fromHost];
    if (found?.acknowledged) return found;
  }
  const fromFallback = cookies[FALLBACK_SESSION_COOKIE];
  if (fromFallback) {
    const found = state.sessions[fromFallback];
    if (found?.acknowledged) return found;
  }
  return undefined;
}

export function jsonReply(
  req: ParsedRequest,
  res: ServerResponse,
  status: number,
  data: unknown,
  extraHeaders?: Readonly<Record<string, string>>,
): void {
  sendJson(res, status, data, { ...requestCorsHeaders(req), ...extraHeaders });
}

export function buildBillingSnapshot(plan: "free" | "plus_monthly"): Record<string, unknown> {
  const now = Date.now();
  const paid = plan === "plus_monthly";
  const periodStart = now - 86_400_000;
  const periodEnd = now + 29 * 86_400_000;
  return {
    plan,
    monthlyTokensRemaining: paid ? 1_000_000 : 25_000,
    speechDailySessionLimit: paid ? 100 : 10,
    data: {
      schemaVersion: 3,
      observedAt: now,
      account: { status: "active" },
      balance: { usdMicros: paid ? 25_000_000 : 5_000_000, revision: 1 },
      plan: { key: plan, source: paid ? "subscription" : "free", effectiveUntil: null },
      subscription: paid
        ? {
            id: "sub_emu_1",
            planKey: "plus_monthly",
            status: "active",
            periodStart,
            periodEnd,
            cancelAtPeriodEnd: false,
            pendingPlanKey: null,
            dunningEndsAt: null,
            revision: 1,
            control: { action: "cancel", eligible: true, expectedSubscriptionRevision: 1 },
          }
        : null,
      grant: null,
      allowance: {
        state: "open",
        granted: paid ? 20_000_000 : 2_000_000,
        adjustment: 0,
        available: paid ? 20_000_000 : 2_000_000,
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
