// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/network.md, "Story: Join the network I choose"; spec/app/mailboxes.md, "Story: See all my email in one place"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"
import { createHash, createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Schema } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createEmulatorControlClient, createWavFixture, NAMESPACE_HEADER } from "vibestack/emulate";
import {
  DEFAULT_LIVEKIT_API_KEY,
  DEFAULT_LIVEKIT_API_SECRET,
  liveKitRoomNameForHousehold,
  signAwsSigV4Headers,
  verifyAuditChain,
  type ChainedAuditRecord,
} from "../grace-enclave-schemas.ts";
import {
  armRedisCommandFault,
  computeStripeSignatureHeader,
  createGraceCloudEmulator,
  createGraceEnclaveEmulator,
  SEED_AUTH,
  SEED_PHASE2,
  startAllGraceEmulators,
  startDevelopEmulators,
  type AllGraceEmulators,
  type DevelopEmulators,
  type GraceCloudLlmAuditEvent,
} from "../index.ts";

const OptionalString = Schema.optionalKey(Schema.NullOr(Schema.String));
const ReadResponse = Schema.Struct({
  message: Schema.Struct({
    externalId: Schema.String,
    subject: Schema.String,
    labels: Schema.Array(Schema.String),
  }),
  bodyText: Schema.String,
  suspicion: OptionalString,
});
const DraftSaved = Schema.Struct({ draftId: Schema.String });
const DraftRead = Schema.Struct({
  id: Schema.String,
  messageId: Schema.String,
  content: Schema.Struct({
    subject: Schema.String,
    bodyText: Schema.String,
    attachmentCount: Schema.Int,
  }),
});
const Stored = Schema.Struct({
  event: Schema.Struct({
    calendarId: Schema.String,
    externalId: Schema.NonEmptyString,
    title: Schema.String,
    isAllDay: Schema.Boolean,
  }),
});
const Session = Schema.Struct({
  sessionId: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/)),
  pageUrl: Schema.String,
  embeddable: Schema.optionalKey(Schema.Boolean),
});
const OtherCheck = Schema.Struct({
  outcome: Schema.Literals(["allowed", "passwordRefused", "needsServers", "refused"]),
  address: Schema.String,
});

async function openSpeechSession(
  base: string,
  authHeaders: Record<string, string>,
): Promise<{ readonly token: string; readonly wsUrl: string }> {
  const res = await fetch(`${base}/api/v1/voice/speech/session`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ consent: true }),
  });
  return (await res.json()) as { readonly token: string; readonly wsUrl: string };
}

async function runBufferedSttTurn(
  base: string,
  cartesiaOrigin: string,
  authHeaders: Record<string, string>,
  ns: Record<string, string>,
  transcript: string,
): Promise<Record<string, unknown>> {
  await fetch(`${cartesiaOrigin}/__control/transcript`, {
    method: "POST",
    headers: { ...ns, "content-type": "application/json" },
    body: JSON.stringify({ transcript }),
  });
  const sess = await openSpeechSession(base, authHeaders);
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const ws = new WebSocket(sess.wsUrl);
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ t: "hello", token: sess.token }));
    });
    ws.addEventListener("message", (event) => {
      const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
      if (parsed.t === "ready") {
        ws.send(new Uint8Array([10, 20, 30, 40]));
        ws.send(new Uint8Array([0, 0, 0, 0]));
        return;
      }
      if (parsed.t === "stt" && (parsed.event as { readonly type?: string }).type === "end-of-turn") {
        ws.close();
        resolve(parsed);
      }
    });
    ws.addEventListener("error", () => reject(new Error("Buffered STT WS failed")));
  });
}

type SpeechMessage = { readonly t?: string; readonly type?: string; readonly code?: string; readonly status_code?: number; readonly transcript?: string; readonly event?: { readonly type: string; readonly transcript?: string } };

function speechSocket(url: string, hello?: string) {
  const ws = new WebSocket(url);
  ws.binaryType = "arraybuffer";
  const received: (string | ArrayBuffer)[] = [];
  const messages: SpeechMessage[] = [];
  let closed: number | undefined;
  ws.addEventListener("open", () => {
    if (hello !== undefined) ws.send(JSON.stringify({ t: "hello", token: hello, errorReasons: true }));
  });
  ws.addEventListener("message", (event: MessageEvent<string | ArrayBuffer>) => {
    received.push(event.data);
    if (typeof event.data === "string") messages.push(JSON.parse(String(event.data)) as SpeechMessage);
  });
  ws.addEventListener("close", (event) => {
    closed = event.code;
  });
  return {
    ws,
    received,
    messages,
    closed: () => closed,
    turns: () => messages.flatMap(({ event }) => event && event.type !== "connected" ? [event.transcript ? `${event.type}: ${event.transcript}` : event.type] : []),
  };
}

const soon = <T>(read: () => T) => expect.poll(read, { timeout: 10_000, interval: 5 });

const phoneNumberTurns = [
  { kind: "start" },
  { kind: "update", transcript: "Call 555" },
  { kind: "eager-end", transcript: "Call 555", afterMs: 20 },
  { kind: "resume", afterMs: 40 },
  { kind: "update", transcript: "Call 555 0142" },
  { kind: "end", transcript: "Call 555 0142", afterMs: 20 },
];

async function wsRoundTrip(url: string, outbound: string | Uint8Array, expectedMessages = 1): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const received: string[] = [];
    ws.addEventListener("open", () => {
      ws.send(typeof outbound === "string" ? outbound : new Uint8Array(outbound));
    });
    ws.addEventListener("message", (event) => {
      received.push(typeof event.data === "string" ? event.data : String(event.data));
      if (received.length >= expectedMessages) {
        ws.close();
        resolve(received);
      }
    });
    ws.addEventListener("error", () => {
      reject(new Error(`WebSocket failed for ${url}`));
    });
  });
}

async function runGraceSpeechExchange(
  wsUrl: string,
  token: string,
  contextId: string,
  text: string,
): Promise<{ readonly ready: Record<string, unknown>; readonly binaryFrames: readonly Uint8Array[]; readonly complete: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    let ready: Record<string, unknown> | undefined;
    let settled = false;
    const binaryFrames: Uint8Array[] = [];
    const seen: Record<string, unknown>[] = [];
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ t: "hello", token, errorReasons: true, extend: true }));
    });
    ws.addEventListener("message", (event) => {
      if (event.data instanceof ArrayBuffer) {
        binaryFrames.push(new Uint8Array(event.data));
        return;
      }
      const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
      seen.push(parsed);
      if (parsed.t === "ready") {
        ready = parsed;
        ws.send(JSON.stringify({ t: "prepare", id: contextId }));
        ws.send(JSON.stringify({ t: "tts", id: contextId, text, flush: true }));
        ws.send(JSON.stringify({ t: "finish", id: contextId }));
        return;
      }
      if (parsed.t === "complete") {
        settled = true;
        ws.close();
        resolve({ ready: ready ?? {}, binaryFrames, complete: parsed });
      }
    });
    ws.addEventListener("close", (event) => {
      if (!settled) {
        settled = true;
        reject(new Error(`Speech WebSocket closed early (${String(event.code)} ${event.reason}); seen=${JSON.stringify(seen)}`));
      }
    });
    ws.addEventListener("error", () => {
      if (!settled) {
        settled = true;
        reject(new Error(`Speech WebSocket failed for ${wsUrl}`));
      }
    });
  });
}

describe("develop external service and Grace Cloud emulators", () => {
  const llmAudits: GraceCloudLlmAuditEvent[] = [];
  let emulators: DevelopEmulators;

  beforeAll(async () => {
    emulators = await startDevelopEmulators({
      onLlmAudit: (event) => {
        llmAudits.push(event);
      },
    });
  });

  beforeEach(() => {
    llmAudits.length = 0;
    emulators.resetAll();
  });

  afterAll(async () => {
    await emulators.stopAll();
  });

  test("external Gmail injection flows over real HTTP through google.ts into grace-cloud.ts arrival, triage, read, attachment sha256, send, and operations", async () => {
    const cloudBase = emulators.graceCloud.origin;
    const googleBase = emulators.google.origin;
    const ns = { [NAMESPACE_HEADER]: "real-gmail-proxy-journey" };
    const authHeaders = {
      ...ns,
      authorization: `Bearer ${emulators.defaultSessionToken}`,
      "content-type": "application/json",
    };

    const status = (await (await fetch(`${cloudBase}/api/v1/eliza/google/status`, { headers: authHeaders })).json()) as {
      readonly accountId: string;
      readonly connected: boolean;
      readonly connectionId: string;
      readonly grantedCapabilities: readonly string[];
    };
    expect(status.accountId).toBe(emulators.defaultAccountId);
    expect(status.connected).toBe(true);
    expect(status.connectionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(status.grantedCapabilities).toEqual(
      expect.arrayContaining([
        "google.gmail.triage",
        "google.gmail.send",
        "google.gmail.trash",
        "google.gmail.manage",
        "google.calendar.read",
        "google.calendar.write",
      ]),
    );

    const accounts = (await (await fetch(`${cloudBase}/api/v1/eliza/google/accounts?side=owner`, { headers: authHeaders })).json()) as readonly {
      readonly connectionId: string;
      readonly connected: boolean;
      readonly identity: { readonly email: string };
    }[];
    expect(Array.isArray(accounts)).toBe(true);
    expect(accounts[0]?.connectionId).toBe(status.connectionId);

    const baselineArrival = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/arrival?grantId=${encodeURIComponent(status.connectionId)}`, {
        headers: authHeaders,
      })
    ).json()) as { readonly cursor: string; readonly arrived: boolean };
    expect(baselineArrival.arrived).toBe(false);
    expect(baselineArrival.cursor.length).toBeGreaterThan(10);

    const pdfBytes = Buffer.from(
      "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n%%EOF",
      "utf8",
    );
    const injected = (await (
      await fetch(`${googleBase}/__control/inject`, {
        method: "POST",
        headers: { ...ns, "content-type": "application/json" },
        body: JSON.stringify({
          to: "mholloway@billworld.test",
          from: "Chase Bill Pay <alerts@chase-billpay.test>",
          subject: "Your Chase Bill Pay verification code",
          text: "Use verification code 842916 to finish signing in.",
          portalUrl: "https://127.0.0.1:8443/chase-billpay/",
          attachments: [
            {
              filename: "statement.pdf",
              mimeType: "application/pdf",
              dataBase64: pdfBytes.toString("base64"),
            },
          ],
        }),
      })
    ).json()) as {
      readonly ok: boolean;
      readonly id: string;
      readonly threadId: string;
      readonly historyId: string;
      readonly internalDate: string;
    };
    expect(injected.ok).toBe(true);
    expect(injected.historyId).toMatch(/^[1-9]\d*$/);
    expect(injected.internalDate).toMatch(/^\d+$/);

    const afterArrival = (await (
      await fetch(
        `${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/arrival?grantId=${encodeURIComponent(status.connectionId)}&cursor=${encodeURIComponent(baselineArrival.cursor)}`,
        { headers: authHeaders },
      )
    ).json()) as { readonly cursor: string; readonly arrived: boolean };
    expect(afterArrival.arrived).toBe(true);

    const triage = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/triage?folder=inbox&counts=1&grantId=${encodeURIComponent(status.connectionId)}`, {
        headers: authHeaders,
      })
    ).json()) as {
      readonly accountId: string;
      readonly folder: string;
      readonly counts: { readonly inboxUnread: number; readonly drafts: number };
      readonly messages: readonly { readonly externalId: string; readonly subject: string; readonly metadata: { readonly historyId: string } }[];
    };
    expect(triage.accountId).toBe(emulators.defaultAccountId);
    expect(triage.folder).toBe("inbox");
    expect(triage.counts.inboxUnread).toBeGreaterThanOrEqual(2);
    expect(triage.messages.some((m) => m.externalId === injected.id)).toBe(true);

    const readRes = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/read?messageId=${encodeURIComponent(injected.id)}&grantId=${encodeURIComponent(status.connectionId)}`, {
        headers: authHeaders,
      })
    ).json()) as {
      readonly accountId: string;
      readonly historyId: string;
      readonly bodyText: string;
      readonly bodyTextAvailable: boolean;
      readonly reply: { readonly recipient: string; readonly subject: string } | null;
      readonly attachments: readonly { readonly partId: string; readonly name: string; readonly filename: string; readonly size: number; readonly supported: boolean }[];
    };
    expect(readRes.accountId).toBe(emulators.defaultAccountId);
    expect(readRes.historyId).toBe(injected.historyId);
    expect(readRes.bodyTextAvailable).toBe(true);
    expect(readRes.bodyText).toContain("842916");
    expect(readRes.bodyText).toContain("https://127.0.0.1:8443/chase-billpay/");
    expect(readRes.reply?.recipient).toBe("alerts@chase-billpay.test");
    expect(readRes.attachments[0]).toMatchObject({
      partId: "2",
      name: "statement.pdf",
      filename: "statement.pdf",
      size: pdfBytes.byteLength,
      supported: true,
    });

    const attReceipt = (await (
      await fetch(
        `${cloudBase}/api/v1/eliza/google/gmail/attachment?messageId=${encodeURIComponent(injected.id)}&partId=2&historyId=${encodeURIComponent(injected.historyId)}&grantId=${encodeURIComponent(status.connectionId)}`,
        { headers: authHeaders },
      )
    ).json()) as {
      readonly version: number;
      readonly accountId: string;
      readonly size: number;
      readonly supported: boolean;
      readonly dataBase64: string;
      readonly sha256: string;
    };
    expect(attReceipt.version).toBe(1);
    expect(attReceipt.accountId).toBe(emulators.defaultAccountId);
    expect(attReceipt.supported).toBe(true);
    expect(attReceipt.size).toBe(pdfBytes.byteLength);
    expect(Buffer.from(attReceipt.dataBase64, "base64").equals(pdfBytes)).toBe(true);
    expect(attReceipt.sha256).toBe(createHash("sha256").update(pdfBytes).digest("hex"));

    const sendRes = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/send`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          accountId: emulators.defaultAccountId,
          grantId: status.connectionId,
          operationId: "00000000-0000-4000-8000-000000000099",
          recipient: "alerts@chase-billpay.test",
          subject: "Re: Your Chase Bill Pay verification code",
          text: "Thank you, confirmed.",
          replyTo: injected.id,
        }),
      })
    ).json()) as { readonly accountId: string; readonly operationId: string; readonly messageId: string; readonly threadId: string };
    expect(sendRes.accountId).toBe(emulators.defaultAccountId);
    expect(sendRes.threadId).toBe(injected.threadId);

    const threadRes = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/thread?threadId=${encodeURIComponent(injected.threadId)}&grantId=${encodeURIComponent(status.connectionId)}`, {
        headers: authHeaders,
      })
    ).json()) as { readonly total: number; readonly messages: readonly unknown[] };
    expect(threadRes.total).toBe(2);

    const prepOp = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/operations`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          grantId: status.connectionId,
          requestId: "00000000-0000-4000-8000-000000000111",
          proposal: { kind: "mark-read", messageId: injected.id, expectedHistoryId: injected.historyId },
        }),
      })
    ).json()) as { readonly receipt: { readonly reviewDigest: string; readonly state: string } };
    expect(prepOp.receipt.state).toBe("prepared");

    const dispOp = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/operations/00000000-0000-4000-8000-000000000111/dispatch`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          grantId: status.connectionId,
          reviewDigest: prepOp.receipt.reviewDigest,
          proposal: { kind: "mark-read", messageId: injected.id, expectedHistoryId: injected.historyId },
        }),
      })
    ).json()) as { readonly receipt: { readonly state: string; readonly providerResult: { readonly unread: boolean } } };
    expect(dispOp.receipt.state).toBe("succeeded");
    expect(dispOp.receipt.providerResult.unread).toBe(false);

    const googleControl = createEmulatorControlClient(googleBase, "real-gmail-proxy-journey");
    const googleRequests = await googleControl.requests();
    expect(googleRequests.some((r) => r.path === "/gmail/v1/users/me/profile")).toBe(true);
    expect(googleRequests.some((r) => r.path === "/gmail/v1/users/me/history")).toBe(true);
    expect(googleRequests.some((r) => r.path === "/gmail/v1/users/me/messages/send")).toBe(true);
    expect(googleRequests.some((r) => r.path.includes("/attachments/"))).toBe(true);
  });

  test("Grace Cloud emulator matches apps/app schemas for auth, billing, OAuth initiate, decisions, LLM SSE audit, binary speech relay, and non-Google providers", async () => {
    const base = emulators.graceCloud.origin;
    const ns = { [NAMESPACE_HEADER]: "grace-cloud-journey" };

    const health = await fetch(`${base}/api/health`, { headers: ns });
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true });

    const providers = (await (await fetch(`${base}/api/auth/providers`, { headers: ns })).json()) as {
      readonly google: boolean;
      readonly email: boolean;
      readonly sms: boolean;
    };
    expect(providers).toEqual({ google: true, email: true, sms: true });

    const signedOut = (await (await fetch(`${base}/api/auth/session`, { headers: ns })).json()) as {
      readonly account: unknown;
    };
    expect(signedOut.account).toBeNull();

    const sendOtp = await fetch(`${base}/api/auth/email/send`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ email: "margaret@example.invalid" }),
    });
    expect(sendOtp.status).toBe(200);

    const inbox = (await (await fetch(`${base}/api/test/inbox/margaret%40example.invalid`, { headers: ns })).json()) as {
      readonly codes: readonly string[];
    };
    expect(inbox.codes.length).toBeGreaterThan(0);

    const verifyRes = await fetch(`${base}/api/auth/email/verify`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ email: "margaret@example.invalid", code: inbox.codes[0] }),
    });
    expect(verifyRes.status).toBe(200);
    const setCookie = verifyRes.headers.get("set-cookie") ?? "";
    const verified = (await verifyRes.json()) as { readonly token: string; readonly accountId: string };
    expect(verified.token).toMatch(/^eliza_session_/);

    const cookieHeader = setCookie.split(";")[0] ?? "";
    const cookieSession = (await (
      await fetch(`${base}/api/auth/session`, { headers: { ...ns, cookie: cookieHeader } })
    ).json()) as { readonly account: { readonly id: string; readonly email: string; readonly name: string } | null };
    expect(cookieSession.account).toMatchObject({ id: verified.accountId, email: "margaret@example.invalid" });

    const authHeaders = { ...ns, authorization: `Bearer ${verified.token}`, "content-type": "application/json" };

    const deviceAuth = (await (
      await fetch(`${base}/api/auth/device/authorize`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ challenge: "c".repeat(43), state: "s".repeat(43), expectedAccountId: verified.accountId }),
      })
    ).json()) as { readonly redirectUrl: string };
    const deviceUrl = new URL(deviceAuth.redirectUrl);
    expect(deviceUrl.pathname).toBe("/android/auth/callback");
    expect(deviceUrl.searchParams.get("code")).toMatch(/^[a-f0-9]{64}$/);

    const plans = (await (await fetch(`${base}/api/v1/subscriptions/plans`, { headers: authHeaders })).json()) as {
      readonly plans: readonly { readonly key: string }[];
    };
    expect(plans.plans.some((p) => p.key === "plus_monthly")).toBe(true);

    const checkout = (await (
      await fetch(`${base}/api/v1/subscriptions/checkout`, { method: "POST", headers: authHeaders, body: "{}" })
    ).json()) as { readonly status: string; readonly checkoutUrl: string };
    expect(checkout.status).toBe("open");
    expect(new URL(checkout.checkoutUrl).origin).toBe(emulators.stripe.origin);

    const beforeWebhook = (await (await fetch(`${base}/api/v1/billing/limits`, { headers: authHeaders })).json()) as {
      readonly plan: string;
    };
    expect(beforeWebhook.plan).toBe("free");

    const webhookDelivery = await fetch(`${emulators.stripe.origin}/__control/webhook`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({
        targetUrl: `${base}/api/v1/billing/webhooks/stripe`,
        type: "checkout.session.completed",
      }),
    });
    expect(webhookDelivery.status).toBe(200);

    const limits = (await (await fetch(`${base}/api/v1/billing/limits`, { headers: authHeaders })).json()) as {
      readonly plan: string;
      readonly data: { readonly schemaVersion: number; readonly plan: { readonly key: string; readonly source: string } };
    };
    expect(limits.plan).toBe("plus_monthly");
    expect(limits.data.schemaVersion).toBe(3);
    expect(limits.data.plan).toMatchObject({ key: "plus_monthly", source: "subscription" });

    const initiate = (await (
      await fetch(`${base}/api/v1/eliza/google/connect/initiate`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ expectedEmail: "member@gmail.example" }),
      })
    ).json()) as { readonly authorizeUrl: string };
    const authUrl = new URL(initiate.authorizeUrl);
    expect(authUrl.origin).toBe(emulators.google.origin);
    expect(authUrl.pathname).toBe("/o/oauth2/v2/auth");

    const sseChat = await fetch(`${base}/api/v1/chat/completions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        model: "qwen-3.8-27b",
        stream: true,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You are Grace." },
          { role: "user", content: "Check my inbox" },
        ],
      }),
    });
    expect(sseChat.status).toBe(200);
    const sseBody = await sseChat.text();
    expect(sseBody).toContain("data: [DONE]");
    expect(llmAudits.length).toBe(1);
    const firstAudit = llmAudits[0];
    expect(firstAudit).toMatchObject({ streamed: true, bypassed: false, httpStatus: 200 });
    const parsedReply = JSON.parse(firstAudit?.rawAssistantText ?? "{}") as { readonly text: string; readonly actions: readonly unknown[] };
    expect(parsedReply.text).toContain("Check my inbox");
    expect(Array.isArray(parsedReply.actions)).toBe(true);

    const cutOff = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write('data: {"choices":[{"delta":{"content":"Good"}}]}\n\n', () => res.destroy());
    });
    cutOff.listen(0, "127.0.0.1");
    await once(cutOff, "listening");
    const cutOffAudits: GraceCloudLlmAuditEvent[] = [];
    const liveCloud = await createGraceCloudEmulator({
      llmUpstream: { mode: "cerebras-live", baseUrl: `http://127.0.0.1:${String((cutOff.address() as AddressInfo).port)}/v1` },
      onLlmAudit: (event) => {
        cutOffAudits.push(event);
      },
    });
    try {
      const broken = await fetch(`${liveCloud.origin}/api/v1/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${emulators.defaultSessionToken}` },
        body: JSON.stringify({ stream: true, messages: [{ role: "user", content: "Good morning" }] }),
      });
      expect(broken.status).toBe(200);
      await expect(broken.text()).rejects.toThrow();
      expect((await fetch(`${liveCloud.origin}/api/health`)).status).toBe(200);
      expect(cutOffAudits).toMatchObject([{ streamed: true, rawAssistantText: "Good" }]);
    } finally {
      await liveCloud.stop();
      cutOff.close();
    }

    const decision = (await (
      await fetch(`${base}/api/v1/decisions`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          kind: "choice",
          goal: "Open Billing Statement",
          candidates: [
            { id: "1", label: "Help Center" },
            { id: "2", label: "Billing Statement" },
          ],
        }),
      })
    ).json()) as {
      readonly status: string;
      readonly kind: string;
      readonly choice: string | null;
      readonly confidence: number;
      readonly probabilities: Record<string, number>;
    };
    expect(decision).toMatchObject({
      status: "ok",
      kind: "choice",
      choice: "2",
      confidence: 1,
      probabilities: { "1": 0, "2": 1, none: 0 },
    });

    const speechSession = (await (
      await fetch(`${base}/api/v1/voice/speech/session`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ consent: true }),
      })
    ).json()) as { readonly version: number; readonly sessionId: string; readonly token: string; readonly wsUrl: string; readonly expiresAt: string };
    expect(speechSession.version).toBe(1);
    expect(speechSession.sessionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(speechSession.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new URL(speechSession.wsUrl).searchParams.get("sessionId")).toBe(speechSession.sessionId);

    const speechResult = await runGraceSpeechExchange(speechSession.wsUrl, speechSession.token, "42", "Good morning");
    expect(speechResult.ready).toMatchObject({ t: "ready", version: 1, sampleRate: 16000, channels: 1 });
    expect(speechResult.binaryFrames.length).toBeGreaterThan(0);
    const firstFrame = speechResult.binaryFrames[0];
    expect(firstFrame?.[0]).toBe(1);
    expect(firstFrame?.[1]).toBe(2);
    expect(Buffer.from(firstFrame.subarray(2, 4)).toString("utf8")).toBe("42");
    expect((firstFrame.byteLength - 4) % 2).toBe(0);
    expect(speechResult.complete).toMatchObject({ t: "complete", id: "42" });

    const connSess = (await (
      await fetch(`${base}/api/v1/eliza/connections/outlook/sessions`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ loginHint: "member@outlook.example" }),
      })
    ).json()) as { readonly sessionId: string; readonly pageUrl: string };
    expect(connSess.pageUrl).toContain("/oauth/outlook");
    expect(new URL(connSess.pageUrl).origin).toBe(emulators.mailProviders.origin);
    const approved = await fetch(connSess.pageUrl, {
      method: "POST", headers: ns, body: new URLSearchParams({ choice: "allow" }), redirect: "manual",
    });
    expect(approved.status).toBe(303);
    const callback = new URL(approved.headers.get("location") ?? "");
    expect(callback.origin).toBe(base);
    expect((await fetch(callback, { headers: ns, redirect: "error" })).status).toBe(200);
    const connOutcome = (await (
      await fetch(`${base}/api/v1/eliza/connections/sessions/${encodeURIComponent(connSess.sessionId)}`, { headers: authHeaders })
    ).json()) as { readonly status: string; readonly address: string };
    expect(connOutcome).toMatchObject({ status: "allowed", address: "member@outlook.example" });

    const outlookMail = (await (
      await fetch(`${base}/api/v1/eliza/mail/outlook/search?query=Sunday`, { headers: authHeaders })
    ).json()) as { readonly messages: readonly { readonly externalId: string; readonly subject: string }[] };
    expect(outlookMail.messages[0]?.subject).toContain("Sunday");

    const connectOther = (await (
      await fetch(`${base}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ name: "Riverview", address: "margaret@riverview.net", password: "ok" }),
      })
    ).json()) as { readonly outcome: string; readonly address: string };
    expect(connectOther).toEqual({ outcome: "allowed", address: "margaret@riverview.net" });
  });

  test("Cerebras, OpenAI, and Cloudflare Workers AI emulators serve JSON, valid Grace Reply json_object, SSE, and deterministic embeddings with fault injection", async () => {
    const cerebrasBase = emulators.cerebras.origin;
    const control = createEmulatorControlClient(cerebrasBase);

    const jsonRes = await fetch(`${cerebrasBase}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: "qwen-3.8-27b",
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: "Hello Cerebras" }],
      }),
    });
    expect(jsonRes.status).toBe(200);
    const jsonPayload = (await jsonRes.json()) as { readonly object: string; readonly choices: readonly { readonly message: { readonly content: string } }[] };
    expect(jsonPayload.object).toBe("chat.completion");
    expect(JSON.parse(jsonPayload.choices[0]?.message.content ?? "{}")).toMatchObject({ actions: [] });

    const sseRes = await fetch(`${cerebrasBase}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "qwen-3.8-27b", stream: true, messages: [{ role: "user", content: "Stream test" }] }),
    });
    expect(sseRes.status).toBe(200);
    expect(await sseRes.text()).toContain("data: [DONE]");

    await control.armFault({ method: "POST", path: "/v1/chat/completions", status: 429, remaining: 1 });
    const throttled = await fetch(`${cerebrasBase}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Retry me" }] }),
    });
    expect(throttled.status).toBe(429);

    const openaiEmbed = await fetch(`${emulators.openai.origin}/v1/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "text-embedding-3-small", input: "Grace memory" }),
    });
    expect(openaiEmbed.status).toBe(200);
    expect(await openaiEmbed.json()).toMatchObject({ object: "list" });

    const cfChat = await fetch(`${emulators.cloudflareAi.origin}/client/v4/accounts/cf-emu-account-001/ai/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: "Cloudflare test" }],
      }),
    });
    expect(cfChat.status).toBe(200);
    const cfJson = (await cfChat.json()) as { readonly choices: readonly { readonly message: { readonly content: string } }[] };
    expect(JSON.parse(cfJson.choices[0]?.message.content ?? "{}")).toMatchObject({ actions: [] });

    const cfEmbed = await fetch(`${emulators.cloudflareAi.origin}/client/v4/accounts/cf-emu-account-001/ai/run/@cf/baai/bge-base-en-v1.5`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: ["Grace calendar note"] }),
    });
    expect(cfEmbed.status).toBe(200);
    expect(await cfEmbed.json()).toMatchObject({ success: true });

    // spec/app/conversation.md, "Story: Talk or type without losing the conversation"
    const base = emulators.env.OLLAMA_BASE_URL;
    expect(base).toBe(`${emulators.openai.origin}/v1`);
    expect(emulators.env.OPENAI_BASE_URL).toBe(base);
    const catalog = await fetch(`${base}/models`);
    expect(catalog.status).toBe(200);
    const { data } = Schema.decodeUnknownSync(Schema.Struct({
      data: Schema.Array(Schema.Struct({ id: Schema.String, owned_by: Schema.String })),
    }))(await catalog.json());
    expect(data).toContainEqual({ id: "gpt-4o-mini", owned_by: "openai" });
    expect(data).toContainEqual({ id: "gpt-4.1-mini", owned_by: "openai" });
    const tags = await fetch(new URL("/api/tags", base));
    expect(tags.status).toBe(200);
    const { models } = Schema.decodeUnknownSync(Schema.Struct({
      models: Schema.Array(Schema.Struct({ name: Schema.String, model: Schema.String })),
    }))(await tags.json());
    for (const model of ["qwen3:8b", "qwen2.5:14b"]) {
      expect(data).toContainEqual({ id: model, owned_by: "ollama" });
      expect(models).toContainEqual({ name: model, model });
    }
    const ollama = createEmulatorControlClient(emulators.openai.origin);
    await ollama.armFault({ method: "POST", path: "/v1/chat/completions", status: 503, remaining: 1 });
    const chat = () => fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "qwen2.5:14b", messages: [{ role: "user", content: "Review my calendar" }] }),
    });
    expect((await chat()).status).toBe(503);
    const recovered = await chat();
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toMatchObject({
      object: "chat.completion",
      model: "qwen2.5:14b",
      choices: [{ message: { role: "assistant", content: "OpenAI emulated reply: Review my calendar" } }],
    });
  });

  test("Cartesia voice emulator serves RIFF/WAVE TTS, tagged STT, and WebSocket audio/transcript streaming", async () => {
    const base = emulators.cartesia.origin;
    const tts = await fetch(`${base}/tts/bytes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transcript: "Medication reminder at 8 AM" }),
    });
    expect(tts.status).toBe(200);
    const wavBytes = Buffer.from(await tts.arrayBuffer());
    expect(wavBytes.subarray(0, 4).toString("ascii")).toBe("RIFF");

    const stt = await fetch(`${base}/stt`, {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: wavBytes,
    });
    expect(stt.status).toBe(200);
    expect(await stt.json()).toMatchObject({ text: "Medication reminder at 8 AM" });

    const wsBase = base.replace(/^http/, "ws");
    const ttsFrames = await wsRoundTrip(
      `${wsBase}/tts/websocket`,
      JSON.stringify({ context_id: "c1", transcript: "Hello over WebSocket" }),
      2,
    );
    expect(JSON.parse(ttsFrames[0] ?? "{}")).toMatchObject({ type: "chunk", context_id: "c1" });
    expect(JSON.parse(ttsFrames[1] ?? "{}")).toMatchObject({ type: "done", done: true });

    const taggedWav = createWavFixture({ durationMs: 60, transcriptTag: "Open my calendar" });
    const sttFrames = await wsRoundTrip(`${wsBase}/stt/websocket`, taggedWav, 1);
    expect(JSON.parse(sttFrames[0] ?? "{}")).toMatchObject({ type: "transcript", text: "Open my calendar" });
  });

  // spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
  test("Grace Cloud speech relay loses audio sent before connected and refuses what the real relay refuses", async () => {
    const base = emulators.graceCloud.origin;
    const nsValue = "speech-relay-contract";
    const headers = { "content-type": "application/json", authorization: `Bearer ${emulators.defaultSessionToken}`, "x-vibestack-namespace": nsValue };
    const relay = async (connectedAfterMs = 0) => {
      await fetch(`${base}/__control/speech-mode`, { method: "POST", headers, body: JSON.stringify({ connectedAfterMs }) });
      const { token, wsUrl } = await openSpeechSession(base, headers);
      const socket = speechSocket(wsUrl, token);
      const session = () => emulators.graceCloud.getState(nsValue).speechSessions[new URL(wsUrl).searchParams.get("sessionId") ?? ""];
      await soon(() => socket.messages[0]?.t).toBe("ready");
      return { ...socket, session };
    };
    const spoken = (bytes: number) => new Uint8Array(bytes).fill(7);

    const late = await relay(1500);
    late.ws.send(spoken(2048));
    await soon(() => late.session()?.lostPcmBytes).toBe(2048);
    expect(late.messages).toHaveLength(1);
    await soon(() => late.messages[1]?.event?.type).toBe("connected");
    late.ws.send(spoken(3200));
    await soon(late.turns).toEqual(["start-of-turn"]);
    expect(late.session()).toMatchObject({ heardPcmBytes: 3200, lostPcmBytes: 2048 });
    late.ws.close();

    for (const frames of [[3202], [3], [0], Array.from({ length: 65 }, () => 2)]) {
      const refused = await relay();
      await soon(() => {
        if (refused.closed() === undefined) for (const bytes of frames) refused.ws.send(spoken(bytes));
        return refused.closed();
      }).toBe(1008);
      expect(refused.messages.at(-1)).toEqual({ t: "error", code: "protocol" });
    }

    const long = await relay();
    for (let sent = 0; sent < 1_920_000; sent += 3200) {
      long.ws.send(new Uint8Array(3200));
      if (sent % 64_000 === 0) await soon(() => long.session()?.heardPcmBytes).toBe(sent + 3200);
    }
    await soon(() => long.session()?.heardPcmBytes).toBe(1_920_000);
    expect(long.closed()).toBeUndefined();
    long.ws.send(new Uint8Array(2));
    await soon(long.closed).toBe(1008);
    expect(long.messages.at(-1)).toEqual({ t: "error", code: "protocol" });
  });

  // spec/app/conversation.md, "Story: Talk or type without losing the conversation"
  test("Grace Cloud speech relay plays scripted pauses, resumed turns, empty turns and failures in order", async () => {
    const base = emulators.graceCloud.origin;
    const headers = { "content-type": "application/json", authorization: `Bearer ${emulators.defaultSessionToken}`, "x-vibestack-namespace": "speech-turn-script" };
    const queue = (turns: readonly object[]) => fetch(`${base}/__control/speech-turns`, { method: "POST", headers, body: JSON.stringify({ turns }) });
    const play = async (turns: readonly object[]) => {
      expect((await queue(turns)).status).toBe(200);
      const { token, wsUrl } = await openSpeechSession(base, headers);
      const socket = speechSocket(wsUrl, token);
      await soon(() => socket.messages.at(-1)?.event?.type).toBe("connected");
      socket.ws.send(new Uint8Array(2048));
      expect(socket.turns()).toEqual([]);
      socket.ws.send(new Uint8Array(2048).fill(7));
      return socket;
    };

    const paused = await play(phoneNumberTurns);
    await soon(paused.turns).toEqual([
      "start-of-turn", "transcript-update: Call 555", "eager-end-of-turn: Call 555", "turn-resumed", "transcript-update: Call 555 0142", "end-of-turn: Call 555 0142",
    ]);
    paused.ws.close();

    const split = await play([{ kind: "start" }, { kind: "end", transcript: "Call 555" }, { kind: "start", afterMs: 30 }, { kind: "end", transcript: "0142" }, { kind: "start" }, { kind: "end", transcript: "" }]);
    await soon(split.turns).toEqual(["start-of-turn", "end-of-turn: Call 555", "start-of-turn", "end-of-turn: 0142", "start-of-turn", "end-of-turn"]);
    split.ws.close();

    const failed = await play([{ kind: "start" }, { kind: "update", transcript: "My password is b as in" }, { kind: "error", afterMs: 20 }]);
    await soon(failed.closed).toBe(1008);
    expect(failed.turns()).toEqual(["start-of-turn", "transcript-update: My password is b as in"]);
    expect(failed.messages.at(-1)).toEqual({ t: "error", code: "unavailable" });

    const dropped = await play([{ kind: "start" }, { kind: "close", afterMs: 20 }]);
    await soon(dropped.closed).toBe(1006);
    expect(dropped.messages.at(-1)?.event?.type).toBe("start-of-turn");

    for (const impossible of [[{ kind: "end", transcript: "No start" }], [{ kind: "start" }, { kind: "resume" }], [{ kind: "start" }, { kind: "end" }], [{ kind: "start", afterMs: -1 }]]) {
      expect((await queue(impossible)).status).toBe(400);
    }
  });

  // spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
  test("Grace Cloud speech relay sends only messages that Eliza's codec accepts", async () => {
    const { readRelay } = (await import(pathToFileURL(path.resolve(import.meta.dirname, "../../vendor/eliza/packages/cloud/src/client/relay-frames.ts")).href)) as {
      readonly readRelay: (bytes: number[], binary: boolean) => { readonly kind: string; readonly event?: string; readonly code?: string };
    };
    const base = emulators.graceCloud.origin;
    const headers = { "content-type": "application/json", authorization: `Bearer ${emulators.defaultSessionToken}`, "x-vibestack-namespace": "speech-relay-codec" };
    const control = (name: string, body: object) => fetch(`${base}/__control/${name}`, { method: "POST", headers, body: JSON.stringify(body) });
    const connect = async () => {
      const { token, wsUrl } = await openSpeechSession(base, headers);
      const socket = speechSocket(wsUrl, token);
      const read = () => socket.received.map((data) => {
        const binary = typeof data !== "string";
        const { kind, event, code } = readRelay(Array.from(binary ? new Uint8Array(data) : new TextEncoder().encode(data)), binary);
        return event ?? code ?? kind;
      });
      return { ...socket, read };
    };

    await control("speech-turns", { turns: phoneNumberTurns });
    const relay = await connect();
    await soon(relay.read).toEqual(["Ready", "SttConnected"]);
    for (const command of [{ t: "prepare" }, { t: "tts", text: "Calling now.", flush: true }, { t: "finish" }]) relay.ws.send(JSON.stringify({ ...command, id: "7" }));
    await soon(() => relay.read().slice(2)).toEqual(["Prepared", "Audio", "Flushed", "Completed"]);
    relay.ws.send(new Uint8Array(2048).fill(7));
    await soon(() => relay.read().slice(6)).toEqual(["StartOfTurn", "TranscriptUpdate", "EagerEndOfTurn", "TurnResumed", "TranscriptUpdate", "EndOfTurn"]);
    relay.ws.send(new Uint8Array(3));
    await soon(relay.closed).toBe(1008);
    expect(relay.read().slice(12)).toEqual(["RelayProtocol"]);

    await control("speech-mode", { mode: "ws_allowance_exhausted" });
    const unfunded = await connect();
    await soon(unfunded.closed).toBe(4402);
    expect(unfunded.read()).toEqual(["RelayUnavailable"]);
    expect(unfunded.messages).toEqual([{ t: "error", code: "unavailable", reason: "allowance_exhausted" }]);
  });

  // spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
  test("Grace Cloud speech relay keeps hearing her while a transcription and a reply are slow", async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    const cloud = await createGraceCloudEmulator({
      cartesiaOrigin: emulators.cartesia.origin,
      fetchImpl: async (input, init) => {
        await held;
        return fetch(input, init);
      },
    });
    try {
      const { token, wsUrl } = await openSpeechSession(cloud.origin, { "content-type": "application/json", authorization: `Bearer ${emulators.defaultSessionToken}` });
      const socket = speechSocket(wsUrl, token);
      const heardBytes = () => cloud.getState().speechSessions[new URL(wsUrl).searchParams.get("sessionId") ?? ""]?.heardPcmBytes;
      await soon(() => socket.messages.at(-1)?.event?.type).toBe("connected");
      for (const command of [{ t: "tts", text: "Calling now." }, { t: "finish" }]) socket.ws.send(JSON.stringify({ ...command, id: "7" }));
      socket.ws.send(new Uint8Array(2048).fill(7));
      for (let batch = 0; batch < 4; batch++) {
        for (let frame = 0; frame < 40; frame++) socket.ws.send(new Uint8Array(2048));
        await soon(heardBytes).toBe(2048 * (1 + 40 * (batch + 1)));
      }
      socket.ws.send(new Uint8Array(2048).fill(7));
      await soon(heardBytes).toBe(2048 * 162);
      expect([socket.closed(), socket.turns(), socket.messages.at(-1)?.t]).toEqual([undefined, ["start-of-turn"], "stt"]);
      answer();
      await soon(() => socket.turns().map((turn) => turn.split(":")[0])).toEqual(["start-of-turn", "end-of-turn", "start-of-turn"]);
      await soon(() => socket.messages.some(({ t }) => t === "complete")).toBe(true);
      const complete = socket.received.findIndex((data) => typeof data === "string" && data.includes('"complete"'));
      expect(socket.received.findLastIndex((data) => typeof data !== "string")).toBe(complete - 1);
      socket.ws.close();
    } finally {
      answer();
      await cloud.stop();
    }
  });

  // spec/app/conversation.md, "Story: Talk or type without losing the conversation"
  test("Cartesia turn settings belong to one socket", async () => {
    const url = `${emulators.cartesia.origin.replace(/^http/, "ws")}/stt/turns/websocket?model=ink-2&encoding=pcm_s16le&sample_rate=16000&cartesia_version=2026-08-14`;
    const settings = () => emulators.cartesia.getState().turnSettings;
    const eager = speechSocket(`${url}&turn_start_threshold=0.5&turn_eager_end_threshold=0.3&turn_end_threshold=0.1&turn_end_timeout_ms=8000`);
    await soon(() => eager.messages.length).toBe(1);
    const usual = speechSocket(url);
    await soon(() => usual.messages.length).toBe(1);
    expect(settings()).toEqual({ start_threshold: 0.8, eager_end_threshold: 0.6, end_threshold: 0.3, end_timeout_ms: 5600 });

    eager.ws.send(JSON.stringify({ type: "config", turn: { end_threshold: 0.4 } }));
    await soon(() => eager.messages.at(-1)).toMatchObject({ type: "error", status_code: 400 });
    eager.ws.send(JSON.stringify({ type: "config", turn: { start_threshold: 0.6 } }));
    await soon(settings).toEqual({ start_threshold: 0.6, eager_end_threshold: 0.3, end_threshold: 0.1, end_timeout_ms: 8000 });
    usual.ws.send(JSON.stringify({ type: "config", turn: { end_timeout_ms: 640 } }));
    await soon(settings).toEqual({ start_threshold: 0.8, eager_end_threshold: 0.6, end_threshold: 0.3, end_timeout_ms: 640 });
    expect([eager.messages.length, usual.messages.length]).toEqual([2, 1]);
    eager.ws.close();
    usual.ws.close();
  });

  // spec/app/conversation.md, "Story: Talk or type without losing the conversation"
  test("Cartesia turn detection socket sends its turn events and takes config and close messages", async () => {
    const base = emulators.cartesia.origin;
    const url = `${base.replace(/^http/, "ws")}/stt/turns/websocket?model=ink-2&encoding=pcm_s16le&sample_rate=16000&cartesia_version=2026-08-14&turn_start_threshold=0.5&turn_eager_end_threshold=0.3&turn_end_threshold=0.1&turn_end_timeout_ms=8000`;
    const settings = () => emulators.cartesia.getState().turnSettings;
    const queued = await fetch(`${base}/__control/turns`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ turns: phoneNumberTurns }) });
    expect(queued.status).toBe(200);

    const scripted = speechSocket(url);
    await soon(() => scripted.messages.map(({ type }) => type)).toEqual(["connected"]);
    expect(settings()).toEqual({ start_threshold: 0.5, eager_end_threshold: 0.3, end_threshold: 0.1, end_timeout_ms: 8000 });
    scripted.ws.send(JSON.stringify({ type: "config", turn: { end_timeout_ms: 11_200 } }));
    scripted.ws.send(JSON.stringify({ type: "config", turn: { end_threshold: 0.4 } }));
    await soon(() => scripted.messages.at(-1)).toMatchObject({ type: "error", status_code: 400 });
    expect(settings()).toEqual({ start_threshold: 0.5, eager_end_threshold: 0.3, end_threshold: 0.1, end_timeout_ms: 11_200 });
    scripted.ws.send(new Uint8Array(2560).fill(7));
    await soon(() => scripted.messages.slice(2).map(({ type, transcript }) => [type, transcript])).toEqual([
      ["turn.start", undefined], ["turn.update", "Call 555"], ["turn.eager_end", "Call 555"], ["turn.resume", undefined], ["turn.update", "Call 555 0142"], ["turn.end", "Call 555 0142"],
    ]);
    scripted.ws.send(JSON.stringify({ type: "close" }));
    await soon(scripted.closed).toBe(1000);

    const spoken = speechSocket(url);
    await soon(() => spoken.messages.length).toBe(1);
    spoken.ws.send(new Uint8Array(createWavFixture({ durationMs: 60, transcriptTag: "Open my calendar" })));
    spoken.ws.send(new Uint8Array(2560).fill(7));
    spoken.ws.send(JSON.stringify({ type: "close" }));
    await soon(spoken.closed).toBe(1000);
    expect(spoken.messages.slice(1).map(({ type }) => type)).toEqual(["turn.start", "turn.update", "turn.end", "turn.start", "turn.update", "turn.end"]);
    expect(spoken.messages[3].transcript).toBe("Open my calendar");
  });

  // spec/app/music.md, "Story: Listen to the radio"
  test("the six default radio streams serve distinct playable, seekable audio and reject missing stations", async () => {
    const base = emulators.env.VITE_RADIO_STREAM_ORIGIN;
    expect(base).toBe(emulators.radio.origin);
    const hashes = new Set<string>();
    const legacy = ["news", "classical", "oldies", "bigband", "jazz", "country"];
    const defaults = ["npr-news", "classical-mpr", "wqxr", "wbgo", "wwoz", "bluegrass-country"];
    for (const station of [...legacy, ...defaults]) {
      const url = `${base}/${station}.mp3`;
      const stream = await fetch(url);
      expect(stream.status).toBe(200);
      expect(stream.headers.get("content-type")).toBe("audio/wav");
      const bytes = Buffer.from(await stream.arrayBuffer());
      expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString()).toBe("WAVE");
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
      const seek = await fetch(url, { headers: { range: "bytes=48-79" } });
      expect(seek.status).toBe(206);
      expect(seek.headers.get("content-range")).toBe(`bytes 48-79/${bytes.length}`);
      expect(Buffer.from(await seek.arrayBuffer())).toEqual(bytes.subarray(48, 80));
    }
    expect(hashes.size).toBe(12);
    expect((await fetch(`${base}/news.mp3`, { headers: { range: "bytes=99999999-" } })).status).toBe(416);
    expect((await fetch(`${base}/npr-news.mp3`, { headers: { range: "bytes=99999999-" } })).status).toBe(416);
    expect((await fetch(`${base}/unavailable.mp3`)).status).toBe(404);
  });

  test("Google OAuth/Gmail/Calendar v1/v3, Mail Providers, Stripe, DNS/Autoconfig, Connectivity, and Redis REST emulators enforce stateful behavior", async () => {
    const gBase = emulators.google.origin;
    const unauth = await fetch(`${gBase}/gmail/v1/users/me/messages`);
    expect(unauth.status).toBe(401);

    const tokenRes = (await (
      await fetch(`${gBase}/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "grant_type=refresh_token&refresh_token=1//emu",
      })
    ).json()) as { readonly access_token: string };
    expect(tokenRes.access_token).toMatch(/^ya29\.emu/);
    const gAuth = { authorization: `Bearer ${tokenRes.access_token}`, "content-type": "application/json" };

    const userinfo = (await (await fetch(`${gBase}/v1/userinfo`, { headers: gAuth })).json()) as { readonly email: string };
    expect(userinfo.email).toBe("member@gmail.example");

    const profile = (await (await fetch(`${gBase}/gmail/v1/users/me/profile`, { headers: gAuth })).json()) as { readonly historyId: string };
    expect(profile.historyId).toMatch(/^[1-9]\d*$/);

    const inserted = (await (
      await fetch(`${gBase}/gmail/v1/users/me/messages`, {
        method: "POST",
        headers: gAuth,
        body: JSON.stringify({
          raw: Buffer.from("From: biller@water.test\r\nTo: member@gmail.example\r\nSubject: Water bill\r\n\r\nAmount due $42.50", "utf8").toString("base64url"),
        }),
      })
    ).json()) as { readonly id: string; readonly internalDate: string; readonly historyId: string; readonly labelIds: readonly string[] };
    expect(inserted.internalDate).toMatch(/^\d+$/);
    expect(inserted.labelIds).toEqual(expect.arrayContaining(["INBOX", "UNREAD"]));

    const draftCreated = (await (
      await fetch(`${gBase}/gmail/v1/users/me/drafts`, {
        method: "POST",
        headers: gAuth,
        body: JSON.stringify({ message: { to: "family@example.test", subject: "Draft test", body: "Hello draft" } }),
      })
    ).json()) as { readonly id: string };
    expect((await fetch(`${gBase}/gmail/v1/users/me/drafts/${draftCreated.id}`, { headers: gAuth })).status).toBe(200);
    expect((await fetch(`${gBase}/gmail/v1/users/me/drafts/${draftCreated.id}`, { method: "PUT", headers: gAuth, body: JSON.stringify({ message: { subject: "Updated draft", body: "Updated" } }) })).status).toBe(200);
    expect((await fetch(`${gBase}/gmail/v1/users/me/drafts/${draftCreated.id}`, { method: "DELETE", headers: gAuth })).status).toBe(204);

    const calCreateRes = await fetch(`${gBase}/calendar/v3/calendars/primary/events`, {
      method: "POST",
      headers: gAuth,
      body: JSON.stringify({ summary: "Dentist visit" }),
    });
    expect(calCreateRes.status).toBe(200);
    const calEvt = (await calCreateRes.json()) as { readonly id: string; readonly etag: string };
    const badPatch = await fetch(`${gBase}/calendar/v3/calendars/primary/events/${calEvt.id}`, {
      method: "PATCH",
      headers: { ...gAuth, "if-match": '"stale"' },
      body: JSON.stringify({ summary: "Conflict" }),
    });
    expect(badPatch.status).toBe(412);

    const mpBase = emulators.mailProviders.origin;
    const graphMail = (await (await fetch(`${mpBase}/v1.0/me/messages`)).json()) as { readonly value: readonly unknown[] };
    expect(graphMail.value.length).toBeGreaterThan(0);
    const badOther = await fetch(`${mpBase}/api/v1/eliza/connections/other`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: "margaret@riverview.net", password: "wrong-password" }),
    });
    expect(badOther.status).toBe(401);

    const stripeBase = emulators.stripe.origin;
    const cs = (await (
      await fetch(`${stripeBase}/v1/checkout/sessions`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "mode=subscription&customer=cus_emu_1",
      })
    ).json()) as { readonly id: string; readonly subscription: string };
    expect(cs.id).toMatch(/^cs_test_/);
    const sig = computeStripeSignatureHeader('{"type":"checkout.session.completed"}', "emu-webhook-secret");
    expect(sig).toContain("v1=");

    const dnsBase = emulators.dnsAutoconfig.origin;
    const doh = (await (await fetch(`${dnsBase}/resolve?name=_imaps._tcp.riverview.net&type=SRV`)).json()) as {
      readonly Status: number;
      readonly Answer: readonly { readonly data: string }[];
    };
    expect(doh.Status).toBe(0);
    expect(doh.Answer[0]?.data).toContain("imap.riverview.net");
    const xmlRes = await fetch(`${dnsBase}/v1.1/riverview.net`);
    expect(xmlRes.status).toBe(200);
    expect(await xmlRes.text()).toContain("<hostname>imap.riverview.net</hostname>");

    const connBase = emulators.connectivity.origin;
    expect((await fetch(`${connBase}/generate_204`, { redirect: "manual" })).status).toBe(204);
    await fetch(`${connBase}/__control/mode`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "portal" }),
    });
    expect((await fetch(`${connBase}/generate_204`, { redirect: "manual" })).status).toBe(302);

    const redisBase = emulators.redisRest.origin;
    await fetch(`${redisBase}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["SET", "ticket:1", "valid", "EX", "60"]),
    });
    const got = (await (
      await fetch(`${redisBase}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["GET", "ticket:1"]),
      })
    ).json()) as { readonly result: string | null };
    expect(got.result).toBe("valid");
  });

  test("OAuth2 PKCE callback, Gmail trash/undo/drafts, Calendar proxy If-Match, and Speech STT round-trip work end-to-end", async () => {
    const cloudBase = emulators.graceCloud.origin;
    const googleBase = emulators.google.origin;
    const ns = { [NAMESPACE_HEADER]: "oauth-cal-draft-journey" };
    const authHeaders = {
      ...ns,
      authorization: `Bearer ${emulators.defaultSessionToken}`,
      "content-type": "application/json",
    };

    const verifier = "v".repeat(48);
    const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
    const authRedirect = await fetch(
      `${googleBase}/o/oauth2/v2/auth?response_type=code&client_id=test&redirect_uri=${encodeURIComponent(`${cloudBase}/api/v1/eliza/google/connect/callback`)}&scope=openid%20email&state=st-1&code_challenge=${challenge}&code_challenge_method=S256`,
      { headers: ns, redirect: "manual" },
    );
    expect(authRedirect.status).toBe(302);
    const loc = new URL(authRedirect.headers.get("location") ?? "");
    const code = loc.searchParams.get("code") ?? "";
    expect(code).not.toBe("");

    const badPkce = await fetch(`${googleBase}/token`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: "wrong-verifier" }).toString(),
    });
    expect(badPkce.status).toBe(400);

    const goodPkce = await fetch(`${googleBase}/token`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier }).toString(),
    });
    expect(goodPkce.status).toBe(200);

    const injected = (await (
      await fetch(`${googleBase}/__control/inject`, {
        method: "POST",
        headers: { ...ns, "content-type": "application/json" },
        body: JSON.stringify({
          from: "billing@water.test",
          subject: "Monthly water bill",
          text: "Due Friday: $52.00",
        }),
      })
    ).json()) as { readonly id: string; readonly historyId: string };

    const trashed = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/trash`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          accountId: emulators.defaultAccountId,
          grantId: emulators.defaultGoogleGrantId,
          operationId: "00000000-0000-4000-8000-000000000201",
          messageId: injected.id,
          version: injected.historyId,
        }),
      })
    ).json()) as { readonly itemId: string; readonly trashed: boolean; readonly version: string };
    expect(trashed.itemId).toBe(injected.id);
    expect(trashed.trashed).toBe(true);

    const restored = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/trash`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          accountId: emulators.defaultAccountId,
          grantId: emulators.defaultGoogleGrantId,
          operationId: "00000000-0000-4000-8000-000000000202",
          messageId: injected.id,
          version: trashed.version,
          undoOf: "00000000-0000-4000-8000-000000000201",
        }),
      })
    ).json()) as { readonly trashed: boolean };
    expect(restored.trashed).toBe(false);

    const savedDraft = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/drafts`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          grantId: emulators.defaultGoogleGrantId,
          to: ["susan@family.test"],
          subject: "Dinner",
          bodyText: "See you at 6",
        }),
      })
    ).json()) as { readonly draftId: string };
    expect(savedDraft.draftId).not.toBe("");

    const draftList = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/drafts?grantId=${encodeURIComponent(emulators.defaultGoogleGrantId)}`, {
        headers: authHeaders,
      })
    ).json()) as { readonly drafts: readonly { readonly draftId: string }[] };
    expect(draftList.drafts.some((d) => d.draftId === savedDraft.draftId)).toBe(true);

    const draftDetail = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/gmail/inbox-v1/draft?draftId=${encodeURIComponent(savedDraft.draftId)}&grantId=${encodeURIComponent(emulators.defaultGoogleGrantId)}`, {
        headers: authHeaders,
      })
    ).json()) as { readonly id: string; readonly content: { readonly subject: string; readonly bodyText: string } };
    expect(draftDetail.id).toBe(savedDraft.draftId);
    expect(draftDetail.content.bodyText).toBe("See you at 6");

    const delDraft = await fetch(
      `${cloudBase}/api/v1/eliza/google/gmail/drafts/${encodeURIComponent(savedDraft.draftId)}?grantId=${encodeURIComponent(emulators.defaultGoogleGrantId)}`,
      { method: "DELETE", headers: authHeaders },
    );
    expect(delDraft.status).toBe(200);

    const calCreate = (await (
      await fetch(`${cloudBase}/api/v1/eliza/google/calendar/events`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title: "Pay water bill",
          startAt: "2026-12-15T14:00:00Z",
          endAt: "2026-12-15T14:30:00Z",
          timeZone: "UTC",
        }),
      })
    ).json()) as { readonly event: { readonly externalId: string; readonly etag: string } };
    expect(calCreate.event.externalId).not.toBe("");

    const calFeed = (await (
      await fetch(
        `${cloudBase}/api/v1/eliza/google/calendar/feed?timeMin=2026-12-01T00:00:00Z&timeMax=2026-12-31T23:59:59Z&grantId=${encodeURIComponent(emulators.defaultGoogleGrantId)}`,
        { headers: authHeaders },
      )
    ).json()) as { readonly accountId: string; readonly events: readonly { readonly externalId: string }[] };
    expect(calFeed.accountId).toBe(emulators.defaultAccountId);
    expect(calFeed.events.some((e) => e.externalId === calCreate.event.externalId)).toBe(true);

    const stalePatch = await fetch(
      `${cloudBase}/api/v1/eliza/google/calendar/events/${encodeURIComponent(calCreate.event.externalId)}`,
      {
        method: "PATCH",
        headers: { ...authHeaders, "if-match": '"wrong"' },
        body: JSON.stringify({ title: "Should fail" }),
      },
    );
    expect(stalePatch.status).toBe(412);

    const speechSession = (await (
      await fetch(`${cloudBase}/api/v1/voice/speech/session`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ consent: true }),
      })
    ).json()) as { readonly token: string; readonly wsUrl: string };
    const sttResult = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const ws = new WebSocket(speechSession.wsUrl);
      ws.addEventListener("open", () => {
        ws.send(JSON.stringify({ t: "hello", token: speechSession.token }));
      });
      let resolved = false;
      ws.addEventListener("message", (event) => {
        const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
        if (parsed.t === "ready") {
          ws.send(new Uint8Array(createWavFixture({ durationMs: 60, sampleRate: 16000, transcriptTag: "Pay my water bill" })));
          return;
        }
        if (parsed.t === "stt") {
          const inner = parsed.event as { readonly type?: string };
          if (inner.type === "end-of-turn") {
            resolved = true;
            ws.close();
            resolve(parsed);
          }
        }
      });
      ws.addEventListener("close", (event) => {
        if (!resolved) {
          reject(new Error(`STT websocket closed early: ${event.code} ${event.reason}`));
        }
      });
      ws.addEventListener("error", () => reject(new Error("STT websocket error")));
    });
    expect(sttResult).toMatchObject({ t: "stt", event: { type: "end-of-turn", transcript: "Pay my water bill" } });
  });

  test("credentialed CORS, login email OTP + Gmail delivery, 2FA SMS OTP, refresh/logout cookies, password backup, and web routes work end-to-end", async () => {
    const base = emulators.graceCloud.origin;
    const ns = { [NAMESPACE_HEADER]: "auth-2fa-cors-journey" };
    const browserOrigin = "https://app.graceforseniors.com";

    const preflight = await fetch(`${base}/api/auth/session`, {
      method: "OPTIONS",
      headers: {
        origin: browserOrigin,
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type, if-match, x-eliza-account-id",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(browserOrigin);
    expect(preflight.headers.get("access-control-allow-credentials")).toBe("true");
    expect(preflight.headers.get("vary")).toBe("Origin");
    expect(preflight.headers.get("access-control-allow-headers")).toContain("x-eliza-account-id");
    expect(preflight.headers.get("access-control-expose-headers")).toContain("ETag");

    const healthRes = await fetch(`${base}/api/health`, { headers: { ...ns, origin: browserOrigin } });
    expect(healthRes.headers.get("access-control-expose-headers")).toContain("X-Eliza-Admission");
    const health = (await healthRes.json()) as { readonly ok: boolean; readonly status: string };
    expect(health).toMatchObject({ ok: true, status: "ok" });

    const assetlinks = (await (await fetch(`${base}/.well-known/assetlinks.json`, { headers: ns })).json()) as readonly {
      readonly target: { readonly package_name: string; readonly sha256_cert_fingerprints: readonly string[] };
    }[];
    expect(assetlinks[0]?.target.package_name).toBe("technology.graceful.grace");
    expect(assetlinks[0]?.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);

    expect((await fetch(`${base}/return-to-app.html`, { headers: ns })).status).toBe(404);
    expect((await fetch(`${base}/%72eturn-to-app.html`, { headers: ns })).status).toBe(404);
    expect((await fetch(`${base}/checkout-outcome.paid.html`, { headers: ns })).status).toBe(404);
    expect((await fetch(`${base}/android/auth/callback`, { headers: ns })).status).toBe(200);

    const approvePage = await fetch(`${base}/android/passwords/approve`, { headers: ns });
    expect(approvePage.status).toBe(200);
    expect(approvePage.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(approvePage.headers.get("referrer-policy")).toBe("no-referrer");

    const sendEmail = await fetch(`${base}/api/auth/email/send`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ email: SEED_AUTH.defaultEmail }),
    });
    expect(sendEmail.status).toBe(200);
    const emailInbox = (await (await fetch(`${base}/api/test/inbox/${encodeURIComponent(SEED_AUTH.defaultEmail)}`, { headers: ns })).json()) as {
      readonly codes: readonly string[];
      readonly messages: readonly { readonly from: string; readonly subject: string; readonly html: string; readonly code: string; readonly consumed: boolean }[];
    };
    const latestOtp = emailInbox.messages.at(-1);
    expect(latestOtp?.from).toContain("signin@auth.graceforseniors.com");
    expect(latestOtp?.html).toContain(latestOtp?.code ?? "");

    const gmailSearch = (await (
      await fetch(`${base}/api/v1/eliza/google/gmail/search?q=sign-in`, {
        headers: { ...ns, authorization: `Bearer ${emulators.defaultSessionToken}` },
      })
    ).json()) as { readonly messages: readonly { readonly subject: string }[] };
    expect(gmailSearch.messages.some((m) => m.subject.includes(latestOtp?.code ?? ""))).toBe(true);

    const verifyEmailOtp = (code: string | undefined) =>
      fetch(`${base}/api/auth/email/verify`, {
        method: "POST",
        headers: { ...ns, "content-type": "application/json" },
        body: JSON.stringify({ email: SEED_AUTH.defaultEmail, code }),
      });
    const verifyOk = await verifyEmailOtp(latestOtp?.code);
    expect(verifyOk.status).toBe(200);
    const setCookies = verifyOk.headers.getSetCookie();
    expect(setCookies.some((c) => c.startsWith("eliza-session="))).toBe(true);
    expect(setCookies.some((c) => c.startsWith("eliza-refresh="))).toBe(true);
    const verifiedBody = (await verifyOk.json()) as { readonly token: string; readonly accountId: string };

    const replayOtp = await verifyEmailOtp(latestOtp?.code);
    expect(replayOtp.status).toBe(401);
    expect(await replayOtp.json()).toMatchObject({ error: "code_already_used" });

    expect(verifiedBody.accountId).toBe(emulators.defaultAccountId);
    const signIn = async (email: string) => {
      const post = (step: string, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
        fetch(`${base}/api/auth/${step}`, { method: "POST", headers: { ...ns, "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
      await post("email/send", { email });
      const { codes } = (await (await fetch(`${base}/api/test/inbox/${encodeURIComponent(email)}`, { headers: ns })).json()) as { readonly codes: readonly string[] };
      const { token, accountId } = (await (await post("email/verify", { email, code: codes.at(-1) })).json()) as { readonly token: string; readonly accountId: string };
      expect((await post("logout", {}, { authorization: `Bearer ${token}` })).status).toBe(200);
      return accountId;
    };
    const ruth = await signIn("ruth@example.invalid");
    expect(ruth).toMatch(/^acct-grace-/);
    expect(await signIn("Ruth@example.invalid")).toBe(ruth);
    expect(await signIn(SEED_AUTH.secondaryEmail)).toBe("acct-grace-2");

    const refreshCookiePair = setCookies.find((c) => c.startsWith("eliza-refresh="))?.split(";")[0] ?? "";
    const refreshed = await fetch(`${base}/api/auth/refresh`, {
      method: "POST",
      headers: { ...ns, cookie: refreshCookiePair },
    });
    expect(refreshed.status).toBe(200);
    const refreshedJson = (await refreshed.json()) as { readonly token: string; readonly accountId: string };
    expect(refreshedJson.accountId).toBe(verifiedBody.accountId);
    expect(refreshedJson.token).not.toBe(verifiedBody.token);

    const oldRefreshReuse = await fetch(`${base}/api/auth/refresh`, {
      method: "POST",
      headers: { ...ns, cookie: refreshCookiePair },
    });
    expect(oldRefreshReuse.status).toBe(401);

    const deviceMismatch = await fetch(`${base}/api/auth/device/authorize`, {
      method: "POST",
      headers: { ...ns, authorization: `Bearer ${refreshedJson.token}`, "content-type": "application/json" },
      body: JSON.stringify({ challenge: "c".repeat(43), state: "s".repeat(43), expectedAccountId: "acct-wrong" }),
    });
    expect(deviceMismatch.status).toBe(409);

    const pbackupUnauth = await fetch(`${base}/api/v1/app-auth/mobile/password-backup`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ approval: { state: "st-1", redirectUri: "grace://backup" } }),
    });
    expect(pbackupUnauth.status).toBe(401);

    const pbackupMismatch = await fetch(`${base}/api/v1/app-auth/mobile/password-backup`, {
      method: "POST",
      headers: { ...ns, authorization: `Bearer ${refreshedJson.token}`, "content-type": "application/json" },
      body: JSON.stringify({ expectedOwnerId: "acct-other", approval: { state: "st-1", redirectUri: "grace://backup" } }),
    });
    expect(pbackupMismatch.status).toBe(409);

    const pbackupOk = (await (
      await fetch(`${base}/api/v1/app-auth/mobile/password-backup`, {
        method: "POST",
        headers: { ...ns, authorization: `Bearer ${refreshedJson.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          expectedOwnerId: refreshedJson.accountId,
          approval: { state: "st-backup-1", redirectUri: "https://app.graceforseniors.com/android/auth/callback" },
        }),
      })
    ).json()) as { readonly redirectUrl: string };
    const pbackupUrl = new URL(pbackupOk.redirectUrl);
    expect(pbackupUrl.searchParams.get("state")).toBe("st-backup-1");
    expect(pbackupUrl.searchParams.get("code")).toMatch(/^pbackup_[A-Za-z0-9_-]{43}$/);

    const googleStart = await fetch(`${base}/api/auth/google/start?password_backup=1`, { headers: ns, redirect: "manual" });
    expect(googleStart.status).toBe(302);
    const startLoc = googleStart.headers.get("location") ?? "";
    expect(startLoc.startsWith(emulators.google.origin)).toBe(true);
    const googleConsent = await fetch(startLoc, { headers: ns, redirect: "manual" });
    expect(googleConsent.status).toBe(302);
    const cbRes = await fetch(googleConsent.headers.get("location") ?? "", { headers: ns, redirect: "manual" });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.get("location")).toContain("/android/passwords/approve?resume=google");

    const smsSend = await fetch(`${base}/api/auth/sms/send`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ phone: "+15550109999" }),
    });
    expect(smsSend.status).toBe(200);
    const smsInbox = (await (await fetch(`${base}/api/test/sms/%2B15550109999`, { headers: ns })).json()) as {
      readonly codes: readonly string[];
      readonly messages: readonly { readonly code: string; readonly text: string }[];
    };
    expect(smsInbox.codes.length).toBe(1);
    expect(smsInbox.messages[0]?.text).toContain(smsInbox.codes[0] ?? "");

    const smsVerify = await fetch(`${base}/api/auth/sms/verify`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ phone: "+15550109999", code: smsInbox.codes[0] }),
    });
    expect(smsVerify.status).toBe(200);

    await fetch(`${base}/__control/otp-policy`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ maxAttempts: 2 }),
    });
    await fetch(`${base}/api/auth/email/send`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ email: "lockout@example.invalid" }),
    });
    expect(
      (
        await fetch(`${base}/api/auth/email/verify`, {
          method: "POST",
          headers: { ...ns, "content-type": "application/json" },
          body: JSON.stringify({ email: "lockout@example.invalid", code: "000000" }),
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await fetch(`${base}/api/auth/email/verify`, {
          method: "POST",
          headers: { ...ns, "content-type": "application/json" },
          body: JSON.stringify({ email: "lockout@example.invalid", code: "000001" }),
        })
      ).status,
    ).toBe(429);

    const logoutRes = await fetch(`${base}/api/auth/logout`, {
      method: "POST",
      headers: { ...ns, authorization: `Bearer ${refreshedJson.token}` },
    });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.getSetCookie().length).toBeGreaterThanOrEqual(4);
  });

  // spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
  // spec/app/calendarView.md, "Story: See a due reminder and open its event"
  test("two Grace sessions keep separate calendar receipts and reminders for the same Google occurrence", async () => {
    const api = `${emulators.graceCloud.origin}/api/v1`;
    const calendar = `${api}/eliza/google/calendar`;
    const schedule = `${api}/calendar-reminders/device`;
    const signIn = await fetch(`${api}/app-auth/mobile/google`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "second@example.invalid" }),
    });
    expect(signIn.status).toBe(200);
    const second = Schema.decodeUnknownSync(Schema.Struct({ accountId: Schema.NonEmptyString, token: Schema.NonEmptyString }))(await signIn.json());
    expect(second.accountId).not.toBe(emulators.defaultAccountId);
    const client = (accountId: string, token: string) => {
      const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
      const grantId = emulators.defaultGoogleGrantId;
      return {
        headers,
        async create(title: string) {
          const res = await fetch(`${calendar}/events`, {
            method: "POST", headers: { ...headers, "idempotency-key": "shared-local-request" },
            body: JSON.stringify({ title, startAt: "2099-05-06T12:00:00Z", endAt: "2099-05-06T13:00:00Z" }),
          });
          expect(res.status).toBe(201);
          return Schema.decodeUnknownSync(Schema.Struct({
            event: Schema.Struct({ externalId: Schema.NonEmptyString, etag: Schema.NonEmptyString }),
          }))(await res.json()).event;
        },
        choose(occurrenceId: string, version: string, minutes: number) {
          return fetch(`${calendar}/reminder`, {
            method: "POST", headers, body: JSON.stringify({ accountId, grantId, occurrenceId, version, minutes }),
          });
        },
        async read(url: string) {
          const res = await fetch(url, { headers });
          expect(res.status).toBe(200);
          return res.json() as Promise<unknown>;
        },
      };
    };
    const a = client(emulators.defaultAccountId, emulators.defaultSessionToken);
    const b = client(second.accountId, second.token);
    const event = await a.create("Afternoon walk");
    expect((await b.create("Book club")).externalId).not.toBe(event.externalId);
    expect(await a.create("Afternoon walk")).toEqual(event);
    const { externalId: id, etag } = event;
    const verify = `${schedule}?verify=${id}`;
    const details = `${calendar}/reminder/event?occurrenceId=${id}`;
    expect((await a.choose(id, etag, 60)).status).toBe(200);
    expect((await fetch(details, { headers: b.headers })).status).toBe(404);
    expect((await b.choose(id, etag, 0)).status).toBe(409);
    expect((await b.choose(id, etag, 1440)).status).toBe(200);
    expect(await a.read(verify)).toMatchObject({ occurrenceId: id, minutes: 60 });
    expect(await b.read(verify)).toMatchObject({ occurrenceId: id, minutes: 1440 });
    expect(await a.read(details)).toMatchObject({ accountId: emulators.defaultAccountId, occurrenceId: id });
    expect((await a.choose(id, etag, 0)).status).toBe(200);
    expect(await a.read(schedule)).toEqual({ reminders: [], nextPage: null });
    expect(await b.read(verify)).toMatchObject({ occurrenceId: id, minutes: 1440 });
    expect((await a.choose(id, etag, 60)).status).toBe(200);
    const edit = await fetch(`${calendar}/events/${id}`, {
      method: "PATCH", headers: { ...a.headers, "if-match": etag }, body: JSON.stringify({ title: "Walk in the park" }),
    });
    expect(edit.status).toBe(200);
    expect(await a.read(schedule)).toEqual({ reminders: [], nextPage: null });
    expect(await b.read(schedule)).toMatchObject({ reminders: [{ occurrenceId: id, minutes: 1440 }] });
    expect((await fetch(verify, { headers: b.headers })).status).toBe(409);
  });

  // spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
  // spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
  test("a managed recurring appointment schedules and verifies the selected visit only, including provider changes", async () => {
    const base = `${emulators.graceCloud.origin}/api/v1`;
    const calendar = `${base}/eliza/google/calendar`;
    const schedule = `${base}/calendar-reminders/device`;
    const headers = { authorization: `Bearer ${emulators.defaultSessionToken}`, "content-type": "application/json" };
    const owner = { accountId: emulators.defaultAccountId, grantId: emulators.defaultGoogleGrantId };
    const post = (route: string, fields: Record<string, unknown>) =>
      fetch(`${calendar}/${route}`, { method: "POST", headers, body: JSON.stringify({ ...owner, ...fields }) });
    const read = async (url: string) => {
      const response = await fetch(url, { headers });
      expect(response.status).toBe(200);
      return response.json() as Promise<unknown>;
    };
    const operationId = "803daa34-8156-461a-bda0-a54aeaa271ab";
    const seriesId = operationId.replaceAll("-", "");
    const draft = {
      operationId, action: "create",
      event: {
        title: "Family visit", location: "Home", startAt: "2099-03-05T15:00:00.000Z", endAt: "2099-03-05T16:00:00.000Z",
        repeat: { frequency: "Weekly", timeZone: "America/New_York" },
      },
    };
    expect((await post("change", {
      ...draft, event: { ...draft.event, repeat: { frequency: "Weekly", timeZone: "Unknown/Zone" } },
    })).status).toBe(400);
    expect((await post("events", { ...draft.event, recurrence: ["RRULE:FREQ=OTHER"] })).status).toBe(400);
    expect((await post("events", { ...draft.event, startAt: "bad-date" })).status).toBe(400);
    const created = await post("change", draft);
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({ itemId: seriesId });
    expect((await post("change", draft)).status).toBe(409);
    const feedUrl = `${calendar}/feed?grantId=${owner.grantId}&timeMin=2099-03-05T00:00:00Z&timeMax=2099-03-25T00:00:00Z`;
    const feed = Schema.decodeUnknownSync(Schema.Struct({
      events: Schema.Array(Schema.Struct({ externalId: Schema.String, etag: Schema.String, startAt: Schema.String, seriesId: Schema.String })),
    }))(await read(feedUrl));
    expect(feed.events).toHaveLength(3);
    expect(feed.events[0].startAt).toBe("2099-03-05T15:00:00.000Z");
    const { externalId: occurrenceId, etag: version, startAt } = feed.events[2];
    expect(startAt).toBe("2099-03-19T14:00:00.000Z");
    expect(feed.events[2].seriesId).toBe(seriesId);
    const query = `?occurrenceId=${occurrenceId}&grantId=${owner.grantId}`;
    expect(await read(`${calendar}/series${query}`)).toMatchObject({ occurrenceId, event: { externalId: seriesId } });
    const eventUrl = `${calendar}/events/${occurrenceId}`;
    expect(await read(eventUrl)).toMatchObject({ event: { externalId: occurrenceId, startAt } });
    const choose = (minutes: number) => post("reminder", { occurrenceId, version, minutes });
    expect((await choose(15)).status).toBe(400);
    expect((await post("reminder", { occurrenceId, version, minutes: 60, grantId: "different" })).status).toBe(409);
    expect(await read(schedule)).toEqual({ reminders: [], nextPage: null });
    const saved = await choose(60);
    const binding = { occurrenceId, version, minutes: 60, fireAt: Date.parse(startAt) - 3_600_000 };
    expect(await saved.json()).toMatchObject({ ...owner, ...binding, status: "saved" });
    const row = { ...binding, grantId: owner.grantId, title: draft.event.title };
    expect(await read(schedule)).toEqual({ reminders: [row], nextPage: null });
    const verification = `${schedule}?verify=${occurrenceId}`;
    expect(await read(verification)).toEqual(row);
    expect(await read(`${calendar}/reminder/event${query}`)).toMatchObject({ event: { externalId: occurrenceId, startAt } });
    expect((await choose(0)).status).toBe(200);
    expect((await fetch(verification, { headers })).status).toBe(404);
    expect((await choose(60)).status).toBe(200);
    const upstream = await fetch(`${emulators.google.origin}/calendar/v3/calendars/primary/events/${occurrenceId}`, {
      method: "PATCH", headers: { "content-type": "application/json", authorization: "Bearer ya29.emu-default-token", "if-match": version },
      body: JSON.stringify({ summary: "Changed outside Grace" }),
    });
    expect(upstream.status).toBe(200);
    expect((await fetch(verification, { headers })).status).toBe(409);
    expect((await fetch(`${calendar}/reminder/event${query}`, { headers })).status).toBe(409);
    expect((await fetch(eventUrl, { method: "DELETE", headers: { ...headers, "if-match": version } })).status).toBe(412);
    const current = Schema.decodeUnknownSync(Schema.Struct({ event: Schema.Struct({ etag: Schema.String }) }))(await read(eventUrl));
    const overrides = { useDefault: false, overrides: [{ method: "popup", minutes: 60 }] };
    const changed = await fetch(eventUrl, {
      method: "PATCH", headers: { ...headers, "if-match": current.event.etag },
      body: JSON.stringify({ title: "New time", reminders: overrides }),
    });
    expect(changed.status).toBe(200);
    expect(await read(schedule)).toEqual({ reminders: [], nextPage: null });
    expect(await read(feedUrl)).toMatchObject({
      events: [{ title: draft.event.title }, { title: draft.event.title }, { title: "New time", reminders: overrides, externalId: occurrenceId }],
    });
    expect((await fetch(`${schedule}?page=invalid`, { headers })).status).toBe(400);
    expect((await fetch(`${schedule}?page=${"0".repeat(64)}:64`, { headers })).status).toBe(409);
    expect((await fetch(schedule)).status).toBe(401);

    expect((await post("events", {
      title: "Morning walk", startAt: "2098-05-01T12:00:00Z", endAt: "2098-05-01T12:30:00Z", recurrence: ["RRULE:FREQ=DAILY;COUNT=65"],
    })).status).toBe(201);
    const expanded = Schema.decodeUnknownSync(Schema.Struct({
      events: Schema.Array(Schema.Struct({ externalId: Schema.String, etag: Schema.String })),
    }))(await read(`${calendar}/feed?timeMin=2098-05-01T00:00:00Z&timeMax=2098-07-20T00:00:00Z`));
    expect(expanded.events).toHaveLength(65);
    for (const { externalId, etag } of expanded.events) {
      const result = await post("reminder", { occurrenceId: externalId, version: etag, minutes: 1440 });
      expect(result.status).toBe(200);
      await result.body?.cancel();
    }
    const firstPage = Schema.decodeUnknownSync(Schema.Struct({
      reminders: Schema.Array(Schema.Struct({ occurrenceId: Schema.String })), nextPage: Schema.String,
    }))(await read(schedule));
    expect(firstPage.reminders).toHaveLength(64);
    const pageUrl = `${schedule}?page=${encodeURIComponent(firstPage.nextPage)}`;
    expect(await read(pageUrl)).toMatchObject({ reminders: [{ occurrenceId: expanded.events[64].externalId }], nextPage: null });
    const first = expanded.events[0];
    expect((await post("reminder", { occurrenceId: first.externalId, version: first.etag, minutes: 0 })).status).toBe(200);
    expect((await fetch(pageUrl, { headers })).status).toBe(409);
  });

  test("seeded rich fixtures, PDF pages, phishing links/suspicion, RRULE calendar, non-Google CRUD, speech buffering, LLM/CF/Redis fidelity work end-to-end", async () => {
    const base = emulators.graceCloud.origin;
    const ns = { [NAMESPACE_HEADER]: "rich-fidelity-journey" };
    const authHeaders = {
      ...ns,
      authorization: `Bearer ${emulators.defaultSessionToken}`,
      "content-type": "application/json",
    };

    const msg1 = (await (await fetch(`${base}/api/v1/eliza/google/gmail/read?messageId=msg-1`, { headers: authHeaders })).json()) as {
      readonly attachments: readonly { readonly pages?: number }[];
    };
    expect(msg1.attachments[0]?.pages).toBe(2);

    const phishRaw = (await (await fetch(`${base}/api/v1/eliza/google/gmail/read?messageId=msg-5`, { headers: authHeaders })).json()) as {
      readonly links: readonly { readonly url: string }[];
      readonly suspicion: string | null;
    };
    const phishDecoded = Schema.decodeUnknownSync(ReadResponse)(phishRaw);
    expect(phishRaw.links.some((l) => l.url.includes("paypa1-verify.invalid"))).toBe(true);
    expect(typeof phishDecoded.suspicion).toBe("string");
    expect(phishDecoded.suspicion).toContain("paypa1-verify.invalid");

    const draftOpPrep = (await (
      await fetch(`${base}/api/v1/eliza/google/gmail/inbox-v1/operations`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          grantId: emulators.defaultGoogleGrantId,
          requestId: "req-draft-create-1",
          proposal: { kind: "draft-create", to: ["susan@family.test"], subject: "Tea", bodyText: "Tea at 4?" },
        }),
      })
    ).json()) as { readonly receipt: { readonly reviewDigest: string } };
    const draftOpDisp = (await (
      await fetch(`${base}/api/v1/eliza/google/gmail/inbox-v1/operations/req-draft-create-1/dispatch`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          grantId: emulators.defaultGoogleGrantId,
          reviewDigest: draftOpPrep.receipt.reviewDigest,
          proposal: { kind: "draft-create", to: ["susan@family.test"], subject: "Tea", bodyText: "Tea at 4?" },
        }),
      })
    ).json()) as { readonly receipt: { readonly state: string; readonly providerResult: { readonly draftId: string; readonly mimeDigest: string } } };
    expect(draftOpDisp.receipt.state).toBe("succeeded");
    expect(draftOpDisp.receipt.providerResult.draftId).not.toBe("");
    expect(draftOpDisp.receipt.providerResult.mimeDigest.length).toBe(64);

    const contacts = (await (await fetch(`${base}/api/v1/eliza/google/gmail/contacts?query=Pacific`, { headers: authHeaders })).json()) as {
      readonly contacts: readonly { readonly email: string }[];
    };
    expect(contacts.contacts[0]?.email).toBe("billing@pacificpower.example");

    const calFeed = (await (
      await fetch(`${base}/api/v1/eliza/google/calendar/feed?timeZone=America/New_York`, { headers: authHeaders })
    ).json()) as {
      readonly defaultReminders: readonly unknown[];
      readonly events: readonly { readonly externalId: string; readonly seriesId: string | null; readonly isAllDay: boolean; readonly timezone: string; readonly etag: string }[];
    };
    expect(calFeed.defaultReminders.length).toBeGreaterThan(0);
    const seriesOccurrences = calFeed.events.filter((e) => e.seriesId === "evt-2");
    expect(seriesOccurrences.length).toBe(6);
    const allDay = calFeed.events.find((e) => e.externalId === "evt-3");
    expect(allDay?.isAllDay).toBe(true);
    expect(allDay?.timezone).toBe("America/New_York");
    expect(allDay).toMatchObject({ startAt: "2026-12-18", endAt: "2026-12-19" });
    const beforeMidnight = await fetch(`${base}/api/v1/eliza/google/calendar/feed?timeZone=America/New_York&timeMin=2026-12-19T04:45:00Z&timeMax=2026-12-19T05:00:00Z`, { headers: authHeaders });
    expect(await beforeMidnight.json()).toMatchObject({ events: [{ externalId: "evt-3" }] });

    const firstOccurrence = seriesOccurrences[0];
    expect(firstOccurrence).toBeDefined();
    const cancelOcc = await fetch(`${base}/api/v1/eliza/google/calendar/events/${encodeURIComponent(firstOccurrence.externalId)}`, {
      method: "DELETE",
      headers: { ...authHeaders, "if-match": firstOccurrence.etag },
    });
    expect(cancelOcc.status).toBe(200);
    const calFeedAfterCancel = (await (await fetch(`${base}/api/v1/eliza/google/calendar/feed`, { headers: authHeaders })).json()) as {
      readonly events: readonly { readonly seriesId: string | null }[];
    };
    expect(calFeedAfterCancel.events.filter((e) => e.seriesId === "evt-2").length).toBe(5);

    const postCalEvent = (payload: Record<string, unknown>) =>
      fetch(`${base}/api/v1/eliza/google/calendar/events`, {
        method: "POST",
        headers: { ...authHeaders, "idempotency-key": "cal-idem-1" },
        body: JSON.stringify(payload),
      });
    const idemPayload = { title: "Library visit", startAt: "2026-12-20T10:00:00Z", endAt: "2026-12-20T11:00:00Z" };
    const idemCreate1 = await postCalEvent(idemPayload);
    expect(idemCreate1.status).toBe(201);
    const idemEvent1 = (await idemCreate1.json()) as { readonly event: { readonly externalId: string } };
    const idemCreate2 = await postCalEvent(idemPayload);
    expect(((await idemCreate2.json()) as { readonly event: { readonly externalId: string } }).event.externalId).toBe(idemEvent1.event.externalId);
    const idemConflict = await postCalEvent({ title: "Different title" });
    expect(idemConflict.status).toBe(409);

    const badRem = await fetch(`${base}/api/v1/eliza/google/calendar/reminder`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ occurrenceId: "evt-1", minutes: 15, version: '"stale"' }),
    });
    expect(badRem.status).toBe(409);

    const redeemOk = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "1234-5678-90AB-CDEF" }),
    });
    expect(redeemOk.status).toBe(200);
    const redeemDup = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "1234567890ABCDEF" }),
    });
    expect(redeemDup.status).toBe(409);
    const redeemBad = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "NO-SUCH-CODE" }),
    });
    expect(redeemBad.status).toBe(404);

    expect((await fetch(`${emulators.stripe.origin}/c/pay/cs_test_1`)).status).toBe(200);
    expect((await fetch(`${emulators.stripe.origin}/p/session/bps_emu_1`)).status).toBe(200);

    const needsServers = (await (
      await fetch(`${base}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ address: "alice@manual.example", password: "ok" }),
      })
    ).json()) as { readonly outcome: string };
    expect(needsServers.outcome).toBe("needsServers");

    const needs2fa = (await (
      await fetch(`${base}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ address: "alice@riverview.net", password: SEED_AUTH.passwordTriggers.twoFactorRequired }),
      })
    ).json()) as { readonly outcome: string; readonly reason?: string };
    expect(Schema.decodeUnknownSync(OtherCheck)(needs2fa).outcome).toBe("passwordRefused");
    expect(needs2fa.reason).toBe("two_factor_required");

    const oauthHtml = await fetch(`${emulators.mailProviders.origin}/oauth/yahoo?session=s1`);
    expect(oauthHtml.status).toBe(200);
    expect(await oauthHtml.text()).toContain("Sign in with yahoo");

    const connecting = await fetch(`${base}/api/v1/eliza/connections/yahoo/sessions`, {
      method: "POST", headers: authHeaders, body: JSON.stringify({ loginHint: "member@yahoo.example" }),
    });
    const yahoo = Schema.decodeUnknownSync(Session)(await connecting.json());
    expect(new URL(yahoo.pageUrl).origin).toBe(base);
    const approval = await fetch(yahoo.pageUrl, {
      method: "POST", headers: ns, body: new URLSearchParams({ choice: "allow" }), redirect: "error",
    });
    expect(await approval.json()).toMatchObject({ status: "allowed" });
    const yahooCalCreate = await fetch(`${base}/api/v1/eliza/calendar/yahoo/events`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ title: "Rose pruning", startAt: "2026-12-21T10:00:00Z", endAt: "2026-12-21T11:00:00Z" }),
    });
    expect(yahooCalCreate.status).toBe(201);
    const yahooEvt = ((await yahooCalCreate.json()) as { readonly event: { readonly externalId: string; readonly etag: string } }).event;
    const yahooStale = await fetch(`${base}/api/v1/eliza/calendar/yahoo/events/${encodeURIComponent(yahooEvt.externalId)}`, {
      method: "PATCH",
      headers: { ...authHeaders, "if-match": '"wrong"' },
      body: JSON.stringify({ title: "Conflict" }),
    });
    expect(yahooStale.status).toBe(412);

    const providerControl = createEmulatorControlClient(emulators.mailProviders.origin, ns[NAMESPACE_HEADER]);
    const yahooUrl = `${base}/api/v1/eliza/calendar/yahoo`;
    const reminders = { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] };
    const yahooUpdated = await fetch(`${yahooUrl}/events/${encodeURIComponent(yahooEvt.externalId)}`, {
      method: "PATCH",
      headers: { ...authHeaders, "if-match": yahooEvt.etag },
      body: JSON.stringify({ title: "Water roses", timeZone: "Europe/London", reminders }),
    });
    expect(yahooUpdated.status).toBe(200);
    await providerControl.armFault({ method: "GET", path: "/api/v1/eliza/calendar/yahoo", status: 503, remaining: 1 });
    expect((await fetch(`${yahooUrl}/feed`, { headers: authHeaders })).status).toBe(502);
    const retry = await fetch(`${yahooUrl}/feed`, { headers: authHeaders });
    const yahooFeed = Schema.decodeUnknownSync(Schema.Struct({ events: Schema.Array(Schema.Unknown) }))(await retry.json());
    expect(yahooFeed.events).toContainEqual(expect.objectContaining({
      title: "Water roses", externalId: yahooEvt.externalId, timezone: "Europe/London", reminders,
    }));

    await fetch(`${base}/__control/speech-mode`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ consentGranted: false, mode: "normal" }),
    });
    const noConsent = await fetch(`${base}/api/v1/voice/speech/session`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ consent: false }),
    });
    expect(noConsent.status).toBe(403);

    const bufferedStt = await runBufferedSttTurn(base, emulators.cartesia.origin, authHeaders, ns, "Buffered speech before silence");
    expect(bufferedStt).toMatchObject({ t: "stt", event: { type: "end-of-turn", transcript: "Buffered speech before silence" } });

    await fetch(`${base}/__control/llm-mode`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ mode: "warming" }),
    });
    const warmingRes = await fetch(`${base}/api/v1/chat/completions`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] }),
    });
    expect(warmingRes.status).toBe(503);
    expect(warmingRes.headers.get("x-eliza-admission")).toBe("warming");

    await fetch(`${base}/__control/llm-mode`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ mode: "normal" }),
    });
    const wrongAcctLlm = await fetch(`${base}/api/v1/chat/completions`, {
      method: "POST",
      headers: { ...authHeaders, "x-eliza-account-id": "acct-other" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] }),
    });
    expect(wrongAcctLlm.status).toBe(409);

    const clairic = (await (
      await fetch(`${emulators.cloudflareAi.origin}/client/v4/accounts/cf-emu-account-001/ai/run/@cf/cloudflare/clairic-flash`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: "clairic-flash",
          state: "Confirmation CHS-2026-9901\nAmount paid $84.32\nDate 2026-12-18\nFile receipt.pdf",
          fields: {
            verbatim_fact_1: { type: "text" },
            confirmation: { type: "text" },
            statementFilename: { type: "text" },
            paidDollars: { type: "number" },
            billingDate: { type: "date" },
          },
        }),
      })
    ).json()) as {
      readonly success: boolean;
      readonly result: { readonly answers: Record<string, { readonly value: unknown }> };
    };
    expect(clairic.success).toBe(true);
    expect(clairic.result.answers.confirmation?.value).toBe("CHS-2026-9901");
    expect(clairic.result.answers.statementFilename?.value).toBe("receipt.pdf");
    expect(clairic.result.answers.paidDollars?.value).toBe(84.32);
    expect(clairic.result.answers.billingDate?.value).toBe("2026-12-18");

    const srvOnlyXml = await fetch(`${emulators.dnsAutoconfig.origin}/v1.1/srvonly.example`);
    expect(srvOnlyXml.status).toBe(404);
    const srvOnlyDoh = (await (await fetch(`${emulators.dnsAutoconfig.origin}/resolve?name=_imaps._tcp.srvonly.example&type=SRV`)).json()) as {
      readonly Status: number;
    };
    expect(srvOnlyDoh.Status).toBe(0);

    await fetch(`${emulators.connectivity.origin}/portal/accept`, { method: "POST" });
    await fetch(`${emulators.connectivity.origin}/__control/mode`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "offline" }),
    });
    expect((await fetch(`${emulators.connectivity.origin}/generate_204`)).status).toBe(503);

    await fetch(`${emulators.redisRest.origin}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["HSET", "replay:h", "f1", "chargeable"]),
    });
    const hmget = (await (
      await fetch(`${emulators.redisRest.origin}/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(["HMGET", "replay:h", "f1", "missing"]),
      })
    ).json()) as { readonly result: readonly (string | null)[] };
    expect(hmget.result).toEqual(["chargeable", null]);

    await armRedisCommandFault(emulators.redisRest.origin, { command: "EVAL", status: 503, remaining: 1 });
    const evalFault = await fetch(`${emulators.redisRest.origin}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(["EVAL", "return 1", 0]),
    });
    expect(evalFault.status).toBe(503);
  });

  test("Pass 2 P0/P1/P2 schema-validated regressions: redirects, Google web sign-in, promo guards, other mail, drafts, speech WS, backup codes, fault CORS, expiry, namespaces, calendar, framable, stripe HTML", async () => {
    const base = emulators.graceCloud.origin;
    const nsValue = "pass2-regressions";
    const ns = { [NAMESPACE_HEADER]: nsValue };
    const authHeaders = {
      ...ns,
      authorization: `Bearer ${emulators.defaultSessionToken}`,
      "content-type": "application/json",
    };

    expect(emulators.env.VITE_GOOGLE_API_BASE_URL).toBe(emulators.google.origin);
    expect(emulators.env.VITE_STRIPE_API_BASE_URL).toBe(emulators.stripe.origin);

    const portalRes = (await (
      await fetch(`${base}/api/v1/subscriptions/portal`, { method: "POST", headers: authHeaders, body: "{}" })
    ).json()) as { readonly url: string; readonly portalUrl: string };
    expect(new URL(portalRes.url).origin).toBe(emulators.stripe.origin);

    const googleSess = (await (
      await fetch(`${base}/api/v1/eliza/connections/google/sessions`, { method: "POST", headers: authHeaders, body: "{}" })
    ).json()) as { readonly sessionId: string; readonly pageUrl: string };
    expect(new URL(Schema.decodeUnknownSync(Session)(googleSess).pageUrl).origin).toBe(emulators.google.origin);

    const devAuth = (await (
      await fetch(`${base}/api/auth/device/authorize`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ state: "s".repeat(43), challenge: "c".repeat(43) }),
      })
    ).json()) as { readonly redirectUrl: string };
    expect(new URL(devAuth.redirectUrl).origin).toBe(base);

    const extEmulators = await startDevelopEmulators({ externalRedirectOrigins: true });
    try {
      const extAuth = { authorization: `Bearer ${extEmulators.defaultSessionToken}`, "content-type": "application/json" };
      const extCheckout = (await (
        await fetch(`${extEmulators.graceCloud.origin}/api/v1/subscriptions/checkout`, { method: "POST", headers: extAuth, body: "{}" })
      ).json()) as { readonly checkoutUrl: string };
      expect(new URL(extCheckout.checkoutUrl).origin).toBe("https://checkout.stripe.com");
      const extPortal = (await (
        await fetch(`${extEmulators.graceCloud.origin}/api/v1/subscriptions/portal`, { method: "POST", headers: extAuth, body: "{}" })
      ).json()) as { readonly url: string };
      expect(new URL(extPortal.url).origin).toBe("https://billing.stripe.com");
      const extInit = (await (
        await fetch(`${extEmulators.graceCloud.origin}/api/v1/eliza/google/connect/initiate`, { method: "POST", headers: extAuth, body: "{}" })
      ).json()) as { readonly authorizeUrl: string };
      expect(new URL(extInit.authorizeUrl).origin).toBe("https://accounts.google.com");
    } finally {
      await extEmulators.stopAll();
    }

    const googleStart = await fetch(`${base}/api/auth/google/start`, { headers: ns, redirect: "manual" });
    expect(googleStart.status).toBe(302);
    const googleAuthLoc = googleStart.headers.get("location") ?? "";
    expect(new URL(googleAuthLoc).origin).toBe(emulators.google.origin);
    const googleOauthStep = await fetch(googleAuthLoc, { headers: ns, redirect: "manual" });
    expect(googleOauthStep.status).toBe(302);
    const callbackLoc = googleOauthStep.headers.get("location") ?? "";
    const callbackRes = await fetch(callbackLoc, { headers: ns, redirect: "manual" });
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.get("location")).toBe(`${base}/`);
    const signInCookies = callbackRes.headers.getSetCookie();
    expect(signInCookies.some((c) => c.startsWith("eliza-session="))).toBe(true);
    expect(signInCookies.some((c) => c.startsWith("eliza-refresh="))).toBe(true);
    const cookieHeader = signInCookies.map((c) => c.split(";")[0]).join("; ");
    const signedInSess = (await (
      await fetch(`${base}/api/auth/session`, { headers: { ...ns, cookie: cookieHeader } })
    ).json()) as { readonly account: { readonly email: string } | null };
    expect(signedInSess.account?.email).toBe("member@gmail.example");

    const mismatchRedeem = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "ABCD-EF12-3456-7890", expectedAccountId: "acct-wrong", idempotencyKey: "idem-p4-1" }),
    });
    expect(mismatchRedeem.status).toBe(409);
    const firstRedeem = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "abcdef1234567890", expectedAccountId: emulators.defaultAccountId, idempotencyKey: "idem-p4-1" }),
    });
    expect(firstRedeem.status).toBe(200);
    const replayRedeem = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "ABCD-EF12-3456-7890", expectedAccountId: emulators.defaultAccountId, idempotencyKey: "idem-p4-1" }),
    });
    expect(replayRedeem.status).toBe(200);
    const conflictRedeem = await fetch(`${base}/api/v1/subscription/redeem`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ code: "1234-5678-90AB-CDEF", expectedAccountId: emulators.defaultAccountId, idempotencyKey: "idem-p4-1" }),
    });
    expect(conflictRedeem.status).toBe(409);

    const manualOk = (await (
      await fetch(`${base}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          name: "Manual Mail",
          address: "user@manual.example",
          password: "secret",
          incoming: "imap.manual.example:993",
          outgoing: "smtp.manual.example:587",
        }),
      })
    ).json()) as { readonly outcome: string; readonly address: string };
    expect(Schema.decodeUnknownSync(OtherCheck)(manualOk)).toEqual({ outcome: "allowed", address: "user@manual.example" });

    const appPwd = (await (
      await fetch(`${base}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ address: "alice@riverview.net", password: SEED_AUTH.passwordTriggers.appPasswordRequired }),
      })
    ).json()) as { readonly outcome: string; readonly reason?: string };
    expect(Schema.decodeUnknownSync(OtherCheck)(appPwd).outcome).toBe("passwordRefused");
    expect(appPwd.reason).toBe("app_password_required");

    const draftSavedRaw = (await (
      await fetch(`${base}/api/v1/eliza/google/gmail/drafts`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          draftId: "client-draft-42",
          to: ["susan@family.test"],
          subject: "Draft with file",
          bodyText: "See attached.",
          attachments: [
            { name: "note.txt", mimeType: "text/plain", dataBase64: Buffer.from("hello draft").toString("base64") },
          ],
        }),
      })
    ).json()) as unknown;
    expect(Schema.decodeUnknownSync(DraftSaved)(draftSavedRaw).draftId).toBe("client-draft-42");
    const draftReadRaw = (await (
      await fetch(`${base}/api/v1/eliza/google/gmail/inbox-v1/draft?draftId=client-draft-42`, { headers: authHeaders })
    ).json()) as unknown;
    const decodedDraft = Schema.decodeUnknownSync(DraftRead)(draftReadRaw);
    expect(decodedDraft.id).toBe("client-draft-42");
    expect(decodedDraft.content.attachmentCount).toBe(1);

    await fetch(`${base}/__control/speech-mode`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ consentGranted: true, mode: "ws_allowance_exhausted" }),
    });
    const speechExhausted = await openSpeechSession(base, authHeaders);
    const wsErr = JSON.parse((await wsRoundTrip(speechExhausted.wsUrl, JSON.stringify({ t: "hello", token: speechExhausted.token, errorReasons: true }), 1))[0] ?? "{}") as {
      readonly t: string;
      readonly code: string;
      readonly reason: string;
    };
    expect(wsErr).toMatchObject({ t: "error", code: "unavailable", reason: "allowance_exhausted" });

    const verifyBackup = (path: string, payload: Record<string, string>) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: { ...ns, "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
    expect((await verifyBackup("/api/auth/email/verify", { email: SEED_AUTH.defaultEmail, code: SEED_AUTH.backupCodes[0] })).status).toBe(200);
    expect((await verifyBackup("/api/auth/email/verify", { email: SEED_AUTH.defaultEmail, code: SEED_AUTH.backupCodes[0] })).status).toBe(401);
    expect((await verifyBackup("/api/auth/sms/verify", { phone: SEED_AUTH.defaultPhone, code: SEED_AUTH.backupCodes[1] })).status).toBe(200);

    const faultCtrl = createEmulatorControlClient(base, nsValue);
    await faultCtrl.armFault({ method: "GET", path: "/api/auth/providers", status: 503, remaining: 1 });
    const faultedRes = await fetch(`${base}/api/auth/providers`, {
      headers: { ...ns, origin: "http://localhost:5173" },
    });
    expect(faultedRes.status).toBe(503);
    expect(faultedRes.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    expect(faultedRes.headers.get("access-control-allow-credentials")).toBe("true");
    expect(faultedRes.headers.get("vary")).toContain("Origin");

    const nsState = emulators.graceCloud.getState(nsValue);
    const expiredToken = "eliza_session_" + "9".repeat(43);
    nsState.sessions[expiredToken] = {
      ...nsState.sessions[emulators.defaultSessionToken],
      token: expiredToken,
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    };
    const expiredRes = await fetch(`${base}/api/v1/user`, {
      headers: { ...ns, authorization: `Bearer ${expiredToken}` },
    });
    expect(expiredRes.status).toBe(401);

    await fetch(`${base}/__control/speech-mode`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ consentGranted: true, mode: "normal" }),
    });
    const nsStt = await runBufferedSttTurn(base, emulators.cartesia.origin, authHeaders, ns, "Namespace isolated speech");
    expect(nsStt).toMatchObject({ t: "stt", event: { type: "end-of-turn", transcript: "Namespace isolated speech" } });

    await fetch(`${base}/api/v1/subscriptions/checkout`, { method: "POST", headers: authHeaders, body: "{}" });
    const stripeReqs = (await (
      await fetch(`${emulators.stripe.origin}/__control/requests?namespace=${encodeURIComponent(nsValue)}`)
    ).json()) as { readonly requests: readonly { readonly path: string; readonly namespace: string }[] };
    expect(stripeReqs.requests.some((r) => r.path === "/v1/checkout/sessions" && r.namespace === nsValue)).toBe(true);

    const sendOutlook = await fetch(`${base}/api/v1/eliza/mail/outlook/send`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ recipient: "susan@family.test", subject: "Sent from Outlook", text: "Hello from sent folder" }),
    });
    expect(sendOutlook.status).toBe(200);
    const sentSearch = (await (
      await fetch(`${base}/api/v1/eliza/mail/outlook/search?query=in:sent`, { headers: authHeaders })
    ).json()) as { readonly messages: readonly { readonly subject: string; readonly labels: readonly string[] }[] };
    expect(sentSearch.messages.some((m) => m.subject === "Sent from Outlook" && m.labels.includes("SENT"))).toBe(true);

    const calDelMissing = await fetch(`${base}/api/v1/eliza/google/calendar/events/does-not-exist`, {
      method: "DELETE",
      headers: { ...authHeaders, "if-match": '"1"' },
    });
    expect(calDelMissing.status).toBe(404);

    const calClientId = (await (
      await fetch(`${base}/api/v1/eliza/google/calendar/events`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          eventId: "client-evt-99",
          title: "Client ID appointment",
          startAt: "2026-12-22T10:00:00Z",
          endAt: "2026-12-22T11:00:00Z",
        }),
      })
    ).json()) as unknown;
    expect(Schema.decodeUnknownSync(Stored)(calClientId).event.externalId).toBe("client-evt-99");

    const yahooSessRaw = (await (
      await fetch(`${base}/api/v1/eliza/connections/yahoo/sessions`, { method: "POST", headers: authHeaders, body: "{}" })
    ).json()) as unknown;
    const yahooSess = Schema.decodeUnknownSync(Session)(yahooSessRaw);
    expect(yahooSess.embeddable).toBe(true);
    expect(new URL(yahooSess.pageUrl).origin).toBe(base);
    const yahooPage = await fetch(yahooSess.pageUrl, { headers: ns });
    expect(yahooPage.status).toBe(200);
    expect(await yahooPage.text()).toContain("Sign in with yahoo");

    const stripePayHtml = await fetch(`${emulators.stripe.origin}/c/pay/cs_html_1`, {
      headers: { accept: "text/html" },
    });
    expect(stripePayHtml.status).toBe(200);
    expect(stripePayHtml.headers.get("content-type")).toContain("text/html");
    expect(await stripePayHtml.text()).toContain("Checkout complete");

    const stripePortalHtml = await fetch(`${emulators.stripe.origin}/p/session/bps_html_1`, {
      headers: { accept: "text/html" },
    });
    expect(stripePortalHtml.status).toBe(200);
    expect(stripePortalHtml.headers.get("content-type")).toContain("text/html");
    expect(await stripePortalHtml.text()).toContain("Manage subscription");
  });
});

describe("develop-next Phase 2 external service and Grace Cloud Enclave emulators", () => {
  let emulators: AllGraceEmulators;

  beforeAll(async () => {
    emulators = await startAllGraceEmulators();
  });

  beforeEach(() => {
    emulators.resetAll();
  });

  afterAll(async () => {
    await emulators.stopAll();
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  test("website emulators advertise real journeys and keep their state across isolated API resets", async () => {
    expect(new Set(emulators.origins).size).toBe(emulators.origins.length);
    expect(Object.keys(emulators.websites)).toHaveLength(8);
    for (const [id, origin] of Object.entries(emulators.websites)) {
      expect(Object.values(emulators.websiteHosts)).toContain(origin);
      const health = await fetch(`${origin}/__control/health`, { redirect: "error" });
      expect(await health.json()).toEqual({ ok: true, siteId: id });
      const tasks = await fetch(`${origin}/__control/tasks`, { redirect: "error" });
      const catalog = Schema.decodeUnknownSync(Schema.Struct({
        siteId: Schema.String,
        tasks: Schema.Array(Schema.Struct({ id: Schema.NonEmptyString, startPath: Schema.String })),
      }))(await tasks.json());
      expect(catalog.siteId).toBe(id);
      expect(catalog.tasks.length).toBeGreaterThan(0);
      for (const task of catalog.tasks) expect(task.startPath).toMatch(/^\//);
    }
    const youtube = emulators.websites.youtube;
    expect(emulators.websiteHosts["m.youtube.com"]).toBe(youtube);
    expect(emulators.websiteHosts["youtu.be"]).toBe(youtube);
    const shortLink = await fetch(`${youtube}/aqz-KE-bpKQ?si=fixture`, { redirect: "manual" });
    expect(shortLink.status).toBe(302);
    expect(shortLink.headers.get("location")).toBe("/watch?v=aqz-KE-bpKQ");
    for (const path of ["/unknown-video", "/watch?v=unknown-video"]) {
      expect((await fetch(youtube + path, { redirect: "error" })).status).toBe(404);
    }
    const uber = emulators.websites.uber;
    const state = async () => {
      const response = await fetch(`${uber}/__control/state`);
      return Schema.decodeUnknownSync(Schema.Struct({
        state: Schema.Struct({ wrongTurns: Schema.Array(Schema.Struct({ slug: Schema.String })) }),
      }))(await response.json());
    };
    const turn = await fetch(`${uber}/stub/missed-ride`);
    expect(turn.ok).toBe(true);
    await turn.text();
    emulators.resetAll("isolated-api-client");
    expect(await state()).toMatchObject({ state: { wrongTurns: [{ slug: "missed-ride" }] } });
    emulators.resetAll();
    expect(await state()).toMatchObject({ state: { wrongTurns: [] } });
  });

  // spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
  // spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
  test.each([
    { route: "/v1/shopping-list-links", field: "items", urlKey: "url", namespace: undefined },
    { route: "/idp/v1/products/products_link", field: "line_items", urlKey: "products_link_url", namespace: "vendor" },
  ])("Instacart shopping lists from $route open only in the issuing namespace and never auto-order", async ({ route, field, urlKey, namespace }) => {
    const headers: Record<string, string> = namespace ? { [NAMESPACE_HEADER]: namespace } : {};
    const origin = emulators.websites.instacart;
    const open = (path: string, scope = headers) => fetch(origin + path, { headers: scope, redirect: "error" });
    const items = [{ name: "Whole Milk", quantity: 2, unit: "bottles" }, { name: "<Bread>", quantity: 1 }];
    const create = () => fetch(emulators.grocery.origin + route, {
      method: "POST", redirect: "error",
      headers: { ...headers, authorization: "Bearer emu-test-key", "content-type": "application/json", "Idempotency-Key": "milk" },
      body: JSON.stringify({ title: "Milk & <more>", [field]: items, linkbackUrl: "https://outside.invalid" }),
    });
    const issued = await create();
    expect(issued.status).toBe(200);
    const receipt: unknown = await issued.json();
    expect(receipt).not.toHaveProperty(field);
    const link = new URL(Schema.decodeUnknownSync(Schema.Struct({ [urlKey]: Schema.String }))(receipt)[urlKey]);
    expect(link.origin).toBe("https://www.instacart.com");
    expect(emulators.websiteHosts[link.hostname]).toBe(origin);
    expect(await (await create()).json()).toMatchObject({ [urlKey]: link.href, idempotentReplay: true });
    expect((await open(link.pathname, { [NAMESPACE_HEADER]: "other" })).status).toBe(404);
    const page = await open(link.pathname);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("<h1>Milk &amp; &lt;more&gt;</h1>");
    expect(html).toContain("2 bottles");
    expect(html).toContain("&lt;Bread&gt;");
    expect(html).not.toContain("outside.invalid");
    const search = /href="(\/store\/s\?k=[^"]+)"/.exec(html)?.[1];
    expect(search).toBe("/store/s?k=Whole+Milk");
    expect(await (await open(String(search))).text()).toContain("instacart-root");
    expect(await (await open("/__control/state")).json()).toMatchObject({ state: { cart: [], orders: [] } });
    if (namespace) {
      const links = emulators.grocery.getState(namespace).instacartLinks;
      const id = path.basename(link.pathname);
      links[id] = { ...links[id], expires_at: new Date(0).toISOString() };
      expect((await open(link.pathname)).status).toBe(404);
    }
    emulators.grocery.reset(namespace);
    expect((await create()).ok).toBe(true);
    expect((await open(link.pathname)).status).toBe(404);
  });

  test("Uber Health, Lyft Healthcare, Grocery, Checkbook/Plaid, RxNorm/openFDA, and Google Places emulators serve full contracts, progression, idempotency 409, and seed data", async () => {
    const auth = { authorization: "Bearer emu-test-key", "content-type": "application/json" };

    const seededUber = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips/${encodeURIComponent(SEED_PHASE2.rides.uberTripId)}`, { headers: auth })
    ).json()) as { readonly trip_id: string; readonly driverName: string; readonly status: string };
    expect(seededUber.trip_id).toBe(SEED_PHASE2.rides.uberTripId);
    expect(seededUber.driverName.length).toBeGreaterThan(0);

    const uberTrip = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-uber-1" },
        body: JSON.stringify({ provider: "UberHealth", pickupTimeMin: 15, mobilityClass: "Standard", driverNote: "Front porch" }),
      })
    ).json()) as { readonly trip_id: string; readonly status: string; readonly driverName: string; readonly carModel: string; readonly plate: string; readonly etaMin: number };
    expect(uberTrip.trip_id).toMatch(/^uber-trip-/);
    expect(uberTrip.driverName).not.toBe("");
    expect(uberTrip.carModel).not.toBe("");
    expect(uberTrip.plate).not.toBe("");
    expect(uberTrip.etaMin).toBeGreaterThan(0);

    const uberConflict = await fetch(`${emulators.uberHealth.origin}/v1/trips`, {
      method: "POST",
      headers: { ...auth, "Idempotency-Key": "idem-uber-1" },
      body: JSON.stringify({ provider: "UberHealth", pickupTimeMin: 25, mobilityClass: "Wheelchair", driverNote: "Different" }),
    });
    expect(uberConflict.status).toBe(409);

    const uberAdvanced = (await (
      await fetch(`${emulators.uberHealth.origin}/__control/advance`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tripRef: uberTrip.trip_id }),
      })
    ).json()) as { readonly status: string };
    expect(uberAdvanced.status).toBe("en_route");

    const uberCancel = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips/${encodeURIComponent(uberTrip.trip_id)}/cancel`, {
        method: "POST",
        headers: auth,
        body: "{}",
      })
    ).json()) as { readonly cancelled: boolean };
    expect(uberCancel.cancelled).toBe(true);
    const uberCancelAgain = await fetch(`${emulators.uberHealth.origin}/v1/trips/${encodeURIComponent(uberTrip.trip_id)}/cancel`, {
      method: "POST",
      headers: auth,
      body: "{}",
    });
    expect(uberCancelAgain.status).toBe(409);

    const vendorTrips = `${emulators.uberHealth.origin}/v1/health/trips`;
    const inA = { ...auth, [NAMESPACE_HEADER]: "uber-a" };
    const { request_id: tripInA } = (await (
      await fetch(vendorTrips, {
        method: "POST",
        headers: inA,
        body: JSON.stringify({
          guest: { first_name: "Margaret", phone_number: "+15550100200" },
          pickup: { latitude: 39.1, longitude: -84.5 },
          dropoff: { latitude: 39.2, longitude: -84.4 },
        }),
      })
    ).json()) as { readonly request_id: string };
    const inB = await fetch(vendorTrips, { headers: { ...auth, [NAMESPACE_HEADER]: "uber-b" } });
    expect(await inB.json()).toEqual({ trips: [] });
    expect((await fetch(`${vendorTrips}/${tripInA}`, { headers: inA })).status).toBe(200);
    await createEmulatorControlClient(emulators.uberHealth.origin, "uber-a").reset();
    expect((await fetch(`${vendorTrips}/${tripInA}`, { headers: inA })).status).toBe(404);

    const lyftTrip = (await (
      await fetch(`${emulators.lyftHealthcare.origin}/v1/trips`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ provider: "LyftConcierge", pickupTimeMin: 20, mobilityClass: "Wheelchair", driverNote: "Side ramp" }),
      })
    ).json()) as { readonly tripRef: string };
    expect(lyftTrip.tripRef).toMatch(/^lyft-trip-/);
    const lyftCancel = (await (
      await fetch(`${emulators.lyftHealthcare.origin}/v1/trips/${encodeURIComponent(lyftTrip.tripRef)}/cancel`, {
        method: "POST",
        headers: auth,
        body: "{}",
      })
    ).json()) as { readonly cancelled: boolean };
    expect(lyftCancel.cancelled).toBe(true);

    const postGroceryOrder = (body: Record<string, unknown>, key = "idem-groc-1") =>
      fetch(`${emulators.grocery.origin}/v1/orders`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": key },
        body: JSON.stringify(body),
      });
    const grocPayload = { channel: "InstacartList", totalCents: 4820, deliveryNote: "Leave by door", substitution: "AskCaregiver", householdId: "acct-grace-1" };
    const groc1 = (await (await postGroceryOrder(grocPayload)).json()) as { readonly order_id: string; readonly merchant: string; readonly channel: string };
    expect(groc1.merchant).toBe("InstacartList");
    expect(groc1.channel).toBe("InstacartList");
    const groc2 = (await (await postGroceryOrder(grocPayload)).json()) as { readonly order_id: string; readonly idempotentReplay: boolean };
    expect(groc2.order_id).toBe(groc1.order_id);
    expect(groc2.idempotentReplay).toBe(true);
    const grocConflict = await postGroceryOrder({ ...grocPayload, totalCents: 9999 });
    expect(grocConflict.status).toBe(409);
    const grocInvalid = await postGroceryOrder({ ...grocPayload, totalCents: -10 }, "idem-groc-bad");
    expect(grocInvalid.status).toBe(400);
    const grocAdvanced = (await (
      await fetch(`${emulators.grocery.origin}/__control/advance`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: groc1.order_id }),
      })
    ).json()) as { readonly status: string };
    expect(grocAdvanced.status).toBe("shopping");
    const grocCancel = await fetch(`${emulators.grocery.origin}/v1/orders/${encodeURIComponent(groc1.order_id)}/cancel`, {
      method: "POST",
      headers: auth,
      body: "{}",
    });
    expect(grocCancel.status).toBe(200);
    for (const channel of ["KrogerCart", "MealSite"]) {
      const payload = { ...grocPayload, channel, itemSkus: ["sku-bread"] };
      const order = await (await postGroceryOrder(payload, channel)).json() as { orderRef: string };
      expect(order).toMatchObject({ channel, merchant: channel, status: "placed", itemSkus: payload.itemSkus });
      const progress = () => fetch(`${emulators.grocery.origin}/__control/advance`, {
        method: "POST", headers: auth, body: JSON.stringify({ orderRef: order.orderRef }),
      });
      for (const status of ["shopping", "substitution_requested", "out_for_delivery", "delivered"]) {
        expect(await (await progress()).json()).toMatchObject({ orderRef: order.orderRef, status });
      }
      expect((await progress()).status).toBe(409);
      const receipt = await fetch(`${emulators.grocery.origin}/v1/orders/${order.orderRef}`, { headers: auth });
      expect(await receipt.json()).toMatchObject({ status: "delivered", channel, totalCents: payload.totalCents });
      expect((await fetch(`${emulators.grocery.origin}/v1/orders/${order.orderRef}/cancel`, {
        method: "POST", headers: auth, body: "{}",
      })).status).toBe(409);
    }

    const portalPay = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/payment/portal`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-bill-1" },
        body: JSON.stringify({ payeeRef: "Riverside Water", amountCents: 6400, fundingTokenRef: "tok-1" }),
      })
    ).json()) as { readonly paymentRef: string; readonly payee: string };
    expect(portalPay.paymentRef).toMatch(/^cb-portal-/);
    expect(portalPay.payee).toBe("Riverside Water");
    const crossRailConflict = await fetch(`${emulators.checkbookPlaid.origin}/v3/check/digital`, {
      method: "POST",
      headers: { ...auth, "Idempotency-Key": "idem-bill-1" },
      body: JSON.stringify({ recipient: "Riverside Water", amountCents: 6400 }),
    });
    expect(crossRailConflict.status).toBe(409);
    const fetchedPay = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/payments/${encodeURIComponent(portalPay.paymentRef)}`, { headers: auth })
    ).json()) as { readonly id: string; readonly payee: string };
    expect(fetchedPay.id).toBe(portalPay.paymentRef);
    const voidPay = await fetch(`${emulators.checkbookPlaid.origin}/v3/payments/${encodeURIComponent(portalPay.paymentRef)}/void`, {
      method: "POST",
      headers: auth,
      body: "{}",
    });
    expect(voidPay.status).toBe(200);
    const voidPayAgain = await fetch(`${emulators.checkbookPlaid.origin}/v3/payments/${encodeURIComponent(portalPay.paymentRef)}/void`, {
      method: "POST",
      headers: auth,
      body: "{}",
    });
    expect(voidPayAgain.status).toBe(409);

    const digitalCheck = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/check/digital`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ recipient: "Oak Electric", amountCents: 9800 }),
      })
    ).json()) as { readonly check_id: string; readonly payee: string };
    expect(digitalCheck.check_id).toMatch(/^cb-dchk-/);
    expect(digitalCheck.payee).toBe("Oak Electric");
    const physicalCheck = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/check/physical`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ recipient: "City Gas", amountCents: 5200 }),
      })
    ).json()) as { readonly check_id: string };
    expect(physicalCheck.check_id).toMatch(/^cb-pchk-/);
    await fetch(`${emulators.checkbookPlaid.origin}/__control/rolling-average`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ householdId: "hh-custom", rollingAverageCents: 18500 }),
    });
    const plaidAvg = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v1/rolling-average`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ householdId: "hh-custom" }),
      })
    ).json()) as { readonly rollingAverageCents: number };
    expect(plaidAvg.rollingAverageCents).toBe(18500);

    const rxNormWarfarin = (await (
      await fetch(`${emulators.rxnormOpenfda.origin}/REST/rxcui/11289/properties.json`)
    ).json()) as { readonly properties: { readonly name: string } };
    expect(rxNormWarfarin.properties.name).toContain("warfarin");
    const openFdaWarfarin = (await (
      await fetch(`${emulators.rxnormOpenfda.origin}/drug/label.json?search=openfda.rxcui:%2211289%22&limit=1`)
    ).json()) as { readonly results: readonly { readonly drug_interactions: readonly string[]; readonly warnings: readonly string[]; readonly boxed_warning: readonly string[] }[] };
    expect(openFdaWarfarin.results[0]?.drug_interactions[0]).toContain("aspirin");
    expect(openFdaWarfarin.results[0]?.boxed_warning[0]).toContain("BLEEDING");
    const openFdaMissing = await fetch(`${emulators.rxnormOpenfda.origin}/drug/label.json?search=openfda.rxcui:%229999999%22&limit=1`);
    expect(openFdaMissing.status).toBe(404);

    const places = (await (
      await fetch(`${emulators.googlePlaces.origin}/v1/places:searchText`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Goog-Api-Key": "emu-places-key",
          "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress",
        },
        body: JSON.stringify({ textQuery: "plumber" }),
      })
    ).json()) as { readonly places: readonly Record<string, unknown>[] };
    expect(places.places.length).toBeGreaterThanOrEqual(2);
    expect(places.places[0]?.formattedAddress).toBeTruthy();
    expect(places.places[0]?.rating).toBeUndefined();
    const placesEmpty = (await (
      await fetch(`${emulators.googlePlaces.origin}/v1/places:searchText`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Goog-Api-Key": "emu-places-key",
          "X-Goog-FieldMask": "places.id,places.displayName",
        },
        body: JSON.stringify({ textQuery: "zzzz-nonexistent-trade-999" }),
      })
    ).json()) as { readonly places: readonly unknown[] };
    expect(placesEmpty.places).toEqual([]);
  });

  async function issueEnclaveSession(email = "margaret@example.invalid"): Promise<{ readonly token: string; readonly accountId: string }> {
    const cloud = emulators.graceCloud.origin;
    await fetch(`${cloud}/api/auth/email/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const inbox = (await (await fetch(`${cloud}/api/test/inbox/${encodeURIComponent(email)}`)).json()) as {
      readonly codes: readonly string[];
    };
    return (await (
      await fetch(`${cloud}/api/auth/email/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, code: inbox.codes[0] }),
      })
    ).json()) as { readonly token: string; readonly accountId: string };
  }

  test("env exports VITE_ENCLAVE_API_ORIGIN, APNS_ORIGIN, and FCM_ORIGIN", () => {
    expect(emulators.env.VITE_ENCLAVE_API_ORIGIN).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.GRACE_ENCLAVE_ORIGIN).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.ENCLAVE_ORIGIN).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.ENCLAVE_SYSTEM_SECRET).toBeTruthy();
    expect(emulators.env.GRACE_ENCLAVE_URL).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.APNS_ORIGIN).toBe(emulators.push.origin);
    expect(emulators.env.FCM_ORIGIN).toBe(emulators.push.origin);
    expect("VITE_GRACE_ENCLAVE_ORIGIN" in emulators.env).toBe(false);
  });

  const conciergeDist = pathToFileURL(path.resolve(import.meta.dirname, "../../packages/concierge/dist/src/index.js")).href;

  test("makeConciergeProvidersHttpLayer(emulators.env) drives all 6 Phase 2 provider emulators end-to-end", async () => {
    const concierge = (await import(conciergeDist)) as {
      readonly makeConciergeProvidersHttpLayer: (env: Readonly<Record<string, string>>) => unknown;
      readonly RideDispatchProvider: Effect.Effect<{
        readonly dispatchTrip: (req: unknown) => Effect.Effect<{ readonly tripRef: string }, unknown>;
        readonly cancelTrip: (ref: string) => Effect.Effect<{ readonly cancelled: true }, unknown>;
      }, unknown, unknown>;
      readonly GroceryMerchantProvider: Effect.Effect<{
        readonly submitCart: (req: unknown) => Effect.Effect<{ readonly orderRef: string }, unknown>;
      }, unknown, unknown>;
      readonly BillPayProvider: Effect.Effect<{
        readonly dispatchPortalPayment: (req: unknown) => Effect.Effect<{ readonly paymentRef: string }, unknown>;
        readonly dispatchCheckbookCheck: (req: unknown) => Effect.Effect<{ readonly paymentRef: string }, unknown>;
        readonly fetchRollingAverageCents: (hh: string) => Effect.Effect<number, unknown>;
      }, unknown, unknown>;
      readonly DrugLookupProvider: Effect.Effect<{
        readonly lookupByRxcui: (rxcui: string) => Effect.Effect<{ readonly genericName: string }, unknown>;
        readonly searchByName: (term: string) => Effect.Effect<readonly { readonly rxcui: string; readonly name: string }[], unknown>;
      }, unknown, unknown>;
      readonly PlaceSearchProvider: Effect.Effect<{
        readonly searchCategory: (q: string) => Effect.Effect<readonly { readonly vendorId: string }[], unknown>;
      }, unknown, unknown>;
      readonly OutboundVoiceProvider: Effect.Effect<{
        readonly dialFromSharedPool: (req: unknown) => Effect.Effect<{ readonly callRef: string }, unknown>;
        readonly playDisclosure: (ref: string, text: string) => Effect.Effect<{ readonly disclosed: true }, unknown>;
        readonly setHoldMonitor: (ref: string, active: boolean) => Effect.Effect<{ readonly holdMonitorActive: boolean }, unknown>;
        readonly bridgeConference: (ref: string, peer: string) => Effect.Effect<{ readonly bridged: true }, unknown>;
        readonly hangup: (ref: string) => Effect.Effect<{ readonly ended: true }, unknown>;
      }, unknown, unknown>;
    };
    expect(emulators.env.TELNYX_BAA_EXECUTED).toBe("true");
    expect(emulators.env.ZONE1_BAA_EXECUTED).toBe("true");
    expect(emulators.env.VITE_ENCLAVE_API_ORIGIN).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.GRACE_ENCLAVE_URL).toBe(emulators.graceEnclave.origin);
    expect(emulators.env.KMS_API_KEY).toBeTruthy();
    expect(emulators.env.S3_API_KEY).toBeTruthy();

    const layer = concierge.makeConciergeProvidersHttpLayer(emulators.env);
    const runWithLayer = <A>(program: Effect.Effect<A, unknown, unknown>): Promise<A> =>
      Effect.runPromise(Effect.provide(program, layer as never) as Effect.Effect<A, unknown, never>);

    const result = await runWithLayer(
      Effect.gen(function* () {
        const rides = yield* concierge.RideDispatchProvider;
        const grocery = yield* concierge.GroceryMerchantProvider;
        const bills = yield* concierge.BillPayProvider;
        const drugs = yield* concierge.DrugLookupProvider;
        const places = yield* concierge.PlaceSearchProvider;
        const voice = yield* concierge.OutboundVoiceProvider;

        const uber = yield* rides.dispatchTrip({ provider: "UberHealth", pickupTimeMin: 15, mobilityClass: "Standard", driverNote: "Front door" });
        const uberCancelled = yield* rides.cancelTrip(uber.tripRef);
        const lyft = yield* rides.dispatchTrip({ provider: "LyftConcierge", pickupTimeMin: 20, mobilityClass: "WheelchairAccessible", driverNote: "Ramp" });
        const lyftCancelled = yield* rides.cancelTrip(lyft.tripRef);
        const order = yield* grocery.submitCart({
          channel: "InstacartList",
          totalCents: 5120,
          deliveryNote: "Leave on porch",
          substitution: "AskCaregiver",
          householdId: "acct-grace-1",
          itemSkus: ["sku-milk-2pct"],
        });
        const portal = yield* bills.dispatchPortalPayment({ payeeRef: "Pacific Power", amountCents: 7500, fundingTokenRef: "tok-1" });
        const check = yield* bills.dispatchCheckbookCheck({ payeeRef: "Oak Water", amountCents: 4200, checkMode: "DigitalCheck" });
        const avg = yield* bills.fetchRollingAverageCents("acct-grace-1");
        const warfarin = yield* drugs.lookupByRxcui("11289");
        const aspirin = yield* drugs.lookupByRxcui("1191");
        const atorvastatin = yield* drugs.searchByName("atorvastatin 20");
        const noDrug = yield* drugs.searchByName("lisinopril 40");
        const plumbers = yield* places.searchCategory("plumber");
        const emptyPlaces = yield* places.searchCategory("nonexistent-zz-trade");
        const call = yield* voice.dialFromSharedPool({
          poolDid: "+15135550194",
          attestation: "StirShakenA",
          destinationRef: "+15135550144",
          brandedReason: "Appointment scheduling",
        });
        const disclosed = yield* voice.playDisclosure(call.callRef, "Hello, this is Grace calling on behalf of Margaret.");
        const held = yield* voice.setHoldMonitor(call.callRef, true);
        const bridged = yield* voice.bridgeConference(call.callRef, "peer-susan");
        const ended = yield* voice.hangup(call.callRef);
        return {
          uber,
          uberCancelled,
          lyft,
          lyftCancelled,
          order,
          portal,
          check,
          avg,
          warfarin,
          aspirin,
          atorvastatin,
          noDrug,
          plumbers,
          emptyPlaces,
          call,
          disclosed,
          held,
          bridged,
          ended,
        };
      }),
    );

    expect(result.uber.tripRef).toMatch(/^uber-trip-/);
    expect(result.uberCancelled.cancelled).toBe(true);
    expect(result.lyft.tripRef).toMatch(/^lyft-trip-/);
    expect(result.lyftCancelled.cancelled).toBe(true);
    expect(result.order.orderRef).toMatch(/^groc-ord-/);
    expect(result.portal.paymentRef).toMatch(/^cb-portal-/);
    expect(result.check.paymentRef).toMatch(/^cb-dchk-/);
    expect(result.avg).toBe(14250);
    expect(result.warfarin.genericName).toContain("warfarin");
    expect(result.aspirin.genericName).toContain("aspirin");
    expect(result.atorvastatin).toEqual([{ rxcui: "617310", name: "atorvastatin 20 MG Oral Tablet" }]);
    expect(result.noDrug).toEqual([]);
    expect(result.plumbers.length).toBeGreaterThanOrEqual(2);
    expect(result.emptyPlaces).toEqual([]);
    expect(result.call.callRef).toMatch(/^v3_telnyx_call_/);
    expect(result.disclosed.disclosed).toBe(true);
    expect(result.held.holdMonitorActive).toBe(true);
    expect(result.bridged.bridged).toBe(true);
    expect(result.ended.ended).toBe(true);
  });

  test("Telnyx, LiveKit WS, AWS KMS/S3 WORM lock, and Grace Cloud Enclave enforce Zone-1 security, auth, and exact enclaveSchemas parity", async () => {
    const auth = { authorization: "Bearer emu-telnyx-key", "content-type": "application/json" };

    const dial = (await (
      await fetch(`${emulators.telnyx.origin}/v2/calls`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ connection_id: "conn-1", from: "+15135550194", to: "+15135550111", record: "none" }),
      })
    ).json()) as { readonly data: { readonly call_control_id: string } };
    const callId = dial.data.call_control_id;
    expect(callId).toMatch(/^v3_telnyx_call_/);
    const badSpeak = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(callId)}/actions/speak`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({}),
    });
    expect(badSpeak.status).toBe(422);
    const badBridge = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(callId)}/actions/bridge`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({}),
    });
    expect(badBridge.status).toBe(422);
    for (const action of ["speak", "transcription_stop", "transcription_start", "hold", "unhold", "bridge", "hangup"]) {
      const actionRes = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(callId)}/actions/${action}`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ payload: "Hello", call_control_id: "peer-1", sfu_url: emulators.livekit.origin }),
      });
      expect(actionRes.status).toBe(200);
    }
    const postEndAction = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(callId)}/actions/speak`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ payload: "Too late" }),
    });
    expect(postEndAction.status).toBe(409);

    const tokenRes = (await (
      await fetch(`${emulators.livekit.origin}/v1/tokens`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ room: "grace-family-room", identity: "margaret" }),
      })
    ).json()) as { readonly token: string };
    expect(tokenRes.token.split(".").length).toBe(3);

    const unauthTwirp = await fetch(`${emulators.livekit.origin}/twirp/livekit.RoomService/ListRooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(unauthTwirp.status).toBe(401);
    const muteRes = await fetch(`${emulators.livekit.origin}/twirp/livekit.RoomService/MutePublishedTrack`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ room: "grace-family-room", track_sid: "TR_audio_1", muted: true }),
    });
    expect(muteRes.status).toBe(200);
    const removeRes = await fetch(`${emulators.livekit.origin}/twirp/livekit.RoomService/RemoveParticipant`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ room: "grace-family-room", identity: "susan" }),
    });
    expect(removeRes.status).toBe(200);

    const livekitWsUrl =
      emulators.livekit.origin.replace(/^http/, "ws") +
      `/rtc?access_token=${encodeURIComponent(tokenRes.token)}&protocol=12&auto_subscribe=1`;
    const lkMessages = await wsRoundTrip(livekitWsUrl, JSON.stringify({ type: "offer", sdp: "v=0" }), 3);
    expect(JSON.parse(lkMessages[0] ?? "{}")).toMatchObject({ type: "join", room: { name: "grace-family-room" }, participant: { identity: "margaret" } });
    expect(JSON.parse(lkMessages[1] ?? "{}")).toMatchObject({ type: "answer", room: "grace-family-room", identity: "margaret" });
    expect(JSON.parse(lkMessages[2] ?? "{}")).toMatchObject({ type: "trickle", target: 0 });

    const webhookRes = (await (
      await fetch(`${emulators.telnyx.origin}/__control/inbound-webhook`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetUrl: `${emulators.graceEnclave.origin}/api/product/enclave/concierge/voice/carrier`,
          householdId: "hh-carrier-test",
          payload: { action: "inbound", inboundKind: "ColdUnmatchedInbound" },
        }),
      })
    ).json()) as { readonly ok: boolean; readonly status: number; readonly body: { readonly rejected: boolean } };
    expect(webhookRes.ok).toBe(true);
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.rejected).toBe(true);

    const wormListUrl = new URL(`/${SEED_PHASE2.kmsS3.s3PhiBucket}?prefix=audit/`, emulators.awsKmsS3.origin);
    const s3List = (await (
      await fetch(wormListUrl, {
        headers: signAwsSigV4Headers({ method: "GET", url: wormListUrl, service: "s3" }),
      })
    ).json()) as { readonly contents: readonly { readonly key: string; readonly lockMode?: string }[] };
    expect(s3List.contents.some((obj) => obj.key === SEED_PHASE2.kmsS3.seededWormAuditKey && obj.lockMode === "COMPLIANCE")).toBe(true);
    const wormDeleteUrl = new URL(
      `/${SEED_PHASE2.kmsS3.s3PhiBucket}/${SEED_PHASE2.kmsS3.seededWormAuditKey}`,
      emulators.awsKmsS3.origin,
    );
    const wormDeleteDenied = await fetch(wormDeleteUrl, {
      method: "DELETE",
      headers: signAwsSigV4Headers({ method: "DELETE", url: wormDeleteUrl, service: "s3" }),
    });
    expect(wormDeleteDenied.status).toBe(403);

    const cloud = emulators.graceCloud.origin;
    const unauthUserRes = await fetch(`${cloud}/api/v1/user`);
    expect(unauthUserRes.status).toBe(401);
    expect(await unauthUserRes.json()).toMatchObject({
      error: "authentication_required",
      errorDescription: "Sign in required.",
      retryable: false,
    });

    const unauth = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/health`);
    expect(unauth.status).toBe(401);
    expect(await unauth.json()).toMatchObject({ error: "authentication_required" });

    const session = await issueEnclaveSession();
    const enclaveAuth = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const enc = emulators.graceEnclave.origin;

    const preflight = await fetch(`${enc}/api/product/enclave/health`, {
      method: "OPTIONS",
      headers: { origin: "https://app.graceforseniors.com" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("https://app.graceforseniors.com");
    expect(preflight.headers.get("access-control-allow-credentials")).toBe("true");
    expect(preflight.headers.get("access-control-allow-methods")).toContain("DELETE");

    const liveness = await fetch(`${enc}/health`);
    expect(liveness.status).toBe(200);
    expect(await liveness.json()).toMatchObject({ status: "ok", zone: "zone-1-hipaa-phi-enclave", zoneMode: "two-zone-hipaa" });

    const healthRes = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/health`, { headers: enclaveAuth });
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({
      status: "ok",
      zoneMode: "two-zone-hipaa",
      enclaveHostZone: "zone-1-aws-alb",
      hdekStatus: "HdekActive",
      rlsEnforced: true,
      wormRetentionMinDays: 2192,
      features: { videoCallingEnabled: false },
    });

    const cfRejected = await fetch(`${enc}/api/product/enclave/health`, {
      headers: { ...enclaveAuth, "cf-ray": "abc123-ORD" },
    });
    expect(cfRejected.status).toBe(403);
    expect(await cfRejected.json()).toMatchObject({ error: "orange_cloud_proxy_forbidden", zone: "zone-1-hipaa-phi-enclave" });

    const unauthEnc = await fetch(`${enc}/api/product/enclave/health`);
    expect(unauthEnc.status).toBe(401);
    expect(await unauthEnc.json()).toMatchObject({ error: "authentication_required" });

    const cookieHealth = await fetch(`${enc}/api/product/enclave/health`, {
      headers: { cookie: `__Host-eliza-session=${session.token}` },
    });
    expect(cookieHealth.status).toBe(200);
    expect(await cookieHealth.json()).toMatchObject({
      status: "ok",
      zoneMode: "two-zone-hipaa",
      enclaveHostZone: "zone-1-aws-alb",
      householdId: session.accountId,
      hdekStatus: "HdekActive",
      rlsEnforced: true,
      wormRetentionMinDays: 2192,
      features: { videoCallingEnabled: false },
    });

    const emergencyGone = await fetch(`${enc}/api/product/enclave/emergency/sos`, {
      method: "POST",
      headers: enclaveAuth,
      body: "{}",
    });
    expect(emergencyGone.status).toBe(404);
  });

  function deliver(data: unknown, secondsAgo = 0, tamper = false) {
    const providerPath = "/api/product/enclave/concierge/provider-events";
    const body = JSON.stringify(data);
    const timestamp = String(Math.floor(Date.now() / 1000) - secondsAgo);
    const digest = createHash("sha256").update(body).digest("hex");
    const mac = createHmac("sha256", emulators.env.ENCLAVE_SYSTEM_SECRET ?? "")
      .update(`POST\n${providerPath}\n${timestamp}\n${digest}`).digest("hex");
    return fetch(emulators.graceEnclave.origin + providerPath, {
      method: "POST",
      headers: {
        "content-type": "application/json", "x-grace-system-actor": "ProviderAdapter",
        "x-grace-system-timestamp": timestamp, "x-grace-system-signature": `sha256=${mac}`,
      },
      body: tamper ? body + " " : body,
    });
  }

  // spec/concierge/ridePlanning.md, "Story: Susan sets up rides"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/ridePlanning.md, "Story: Ride day"
  test("the tablet reads only the household's configured rides and service receipts after a fresh connection", async () => {
    const { decodeRidesState } = (await import(conciergeDist)) as {
      readonly decodeRidesState: (state: unknown) => Effect.Effect<unknown, unknown>;
    };
    const session = await issueEnclaveSession();
    const normal = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const caregiver = { ...normal, "x-grace-actor-role": "PrimaryCaregiver" };
    const path = `${emulators.graceEnclave.origin}/api/product/enclave/concierge/rides`;
    const send = (data: unknown, headers = normal) => fetch(path, { method: "POST", headers, body: JSON.stringify(data) });
    const read = async (headers = normal) => {
      const res = await fetch(path, { headers });
      expect(res.status).toBe(200);
      const payload = await res.json() as { state: Record<string, unknown> };
      expect(Object.keys(payload.state).sort()).toEqual(["askEveryTime", "clock", "fareCapCents", "mobility", "riderPhone", "rides", "vendors"]);
      expect(await Effect.runPromise(decodeRidesState(payload.state))).toEqual(payload.state);
      return payload.state;
    };
    expect(await read()).toMatchObject({ rides: [], vendors: [], riderPhone: "NoRiderPhone" });
    const setup = { action: "setUpRideVendor", provider: "UberHealth" };
    const prepare = {
      action: "prepareRide", id: "to-library", purpose: "Errand", destination: "Library", calendarRef: "calendar-visit",
      whenMode: "ArriveBy", whenMin: 510, travelMin: 20, returnMode: "ReturnAt", returnAtMin: 660, driverNote: "Front door",
    };
    expect((await send(setup)).status).toBe(403);
    expect((await send(prepare)).status).toBe(409);
    expect((await send(setup, caregiver)).status).toBe(200);
    expect((await send({ action: "configureRides", fareCapCents: 5000, askEveryTime: false, mobility: "Standard", riderPhone: "MobilePhone" }, caregiver)).status).toBe(200);
    expect(await read()).toMatchObject({ rides: [], vendors: ["UberHealth"], riderPhone: "MobilePhone" });
    expect((await send(prepare)).status).toBe(200);
    const quote = {
      action: "quoteRide", id: prepare.id, provider: "UberHealth", fareCents: 1900, fareMaxCents: 2200,
      returnFareCents: 1900, pickupEtaMin: 5, quoteRef: "quote-library", expiresAt: 600,
    };
    expect((await send(quote)).status).toBe(200);
    const booked = await send({ action: "bookRide", id: prepare.id });
    expect(booked.status).toBe(200);
    const { result } = await booked.json() as { result: { receipt: { tripRef: string }; homeReceipt: { tripRef: string } } };
    expect(result.receipt.tripRef).toMatch(/^uber-trip-/);
    expect(result.homeReceipt.tripRef).not.toBe(result.receipt.tripRef);
    expect(await read()).toMatchObject({ rides: [
      { id: prepare.id, destination: "Library", calendarRef: "calendar-visit", leg: "Outbound", phase: "Requested",
        quote: { provider: "UberHealth", quoteRef: quote.quoteRef }, vendorRef: result.receipt.tripRef, pickupMin: 485 },
      { id: "to-library-home", leg: "RideHome", phase: "Requested", vendorRef: result.homeReceipt.tripRef },
    ] });
    const other = await issueEnclaveSession("different@example.invalid");
    expect(await read({ ...normal, authorization: `Bearer ${other.token}` })).toMatchObject({ rides: [], vendors: [] });
    expect((await send({ action: "cancelRide", id: prepare.id })).status).toBe(200);
    expect(await read()).toMatchObject({ rides: [{ phase: "Cancelled" }, { phase: "Cancelled" }] });
    const delayed = "to-park";
    expect((await send({ ...prepare, id: delayed, returnMode: "NoReturn", destination: "Park" })).status).toBe(200);
    expect((await send({ ...quote, id: delayed, returnFareCents: 0, quoteRef: "quote-park" })).status).toBe(200);
    const service = createEmulatorControlClient(emulators.uberHealth.origin);
    await service.armFault({ method: "POST", path: "/v1/trips", status: 202, remaining: 1 });
    const wait = await send({ action: "bookRide", id: delayed });
    expect(wait.status).toBe(202);
    const pending = await wait.json() as { operation: { idempotencyKey: string } };
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "Requested", vendorRef: "" }));
    const dispatch = await fetch(`${emulators.uberHealth.origin}/v1/trips`, {
      method: "POST", headers: { ...normal, "idempotency-key": pending.operation.idempotencyKey },
      body: JSON.stringify({ provider: "UberHealth", rideId: delayed, quoteRef: "quote-park", pickupTimeMin: 485 }),
    });
    const ack = await dispatch.json() as { tripRef: string };
    expect(ack.tripRef).toMatch(/^uber-trip-/);
    const arrived = await deliver({
      provider: "UberHealth", providerRef: ack.tripRef, operationKey: pending.operation.idempotencyKey,
      eventType: "trip.status", status: "arriving", eventId: "arrived", occurredAt: new Date().toISOString(),
      evidence: { driver: { firstName: "Sam", carModel: "Camry", plate: "ABC", etaMin: 1 } },
    });
    expect(arrived.status).toBe(200);
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "CarHere", vendorRef: ack.tripRef }));
    const pickup = {
      provider: "UberHealth", providerRef: ack.tripRef, operationKey: pending.operation.idempotencyKey,
      eventType: "trip.status", status: "in_progress", eventId: "picked-up", occurredAt: new Date().toISOString(),
    };
    expect((await deliver({ ...pickup, providerRef: result.receipt.tripRef })).status).toBe(409);
    expect((await deliver({ ...pickup, operationKey: "wrong-key" })).status).toBe(404);
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "CarHere" }));
    expect(await (await deliver(pickup)).json()).toMatchObject({ applied: false, duplicate: false, operation: { phase: "OpConfirmed" } });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "OnTrip", vendorRef: ack.tripRef }));
    expect(await (await deliver(pickup)).json()).toMatchObject({ applied: false, duplicate: true });
    expect((await deliver({ ...pickup, status: "arriving", eventId: "late-arriving" })).status).toBe(200);
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "OnTrip" }));
    expect((await deliver({ ...pickup, status: "completed", eventId: "dropped-off" })).status).toBe(200);
    expect((await deliver({ ...pickup, eventId: "late-pickup" })).status).toBe(200);
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: delayed, phase: "Arrived", vendorRef: ack.tripRef }));

    // spec/concierge/ridePlanning.md, "Story: The ride home"
    const ready = { action: "triggerReadyToGoHome", id: "to-clinic", homeId: "to-clinic-home" };
    expect((await send({ ...ready, id: delayed })).status).toBe(409);
    expect((await send({
      ...prepare, id: ready.id, destination: "Clinic", purpose: "MedicalAppointment", returnMode: "ReturnWhenReady", whenMode: "Now",
    })).status).toBe(200);
    expect((await send({ ...quote, id: ready.id, quoteRef: "quote-clinic" })).status).toBe(200);
    const outbound = await send({ action: "bookRide", id: ready.id });
    expect(outbound.status).toBe(200);
    const visit = await outbound.json() as { result: { receipt: { tripRef: string }; homeReceipt?: unknown } };
    expect(visit.result.homeReceipt).toBeUndefined();
    expect((await send(ready)).status).toBe(409);
    for (const status of ["arriving", "in_progress", "completed"]) {
      expect((await deliver({
        provider: "UberHealth", providerRef: visit.result.receipt.tripRef, eventType: "trip.status", status,
        eventId: `clinic-${status}`, occurredAt: new Date().toISOString(),
        evidence: { driver: { firstName: "Sam", carModel: "Camry", plate: "ABC" }, etaMin: 2 },
      })).status).toBe(200);
    }
    expect((await send({ ...ready, homeId: delayed })).status).toBe(409);
    expect((await send(ready)).status).toBe(200);
    expect((await send(ready)).status).toBe(409);
    expect((await read()).rides).toContainEqual(expect.objectContaining({
      id: ready.homeId, leg: "RideHome", returnOf: ready.id, pickup: "Clinic", destination: "Home", phase: "Quoting", vendorRef: "",
    }));
    const homeTap = { action: "bookRide", id: ready.homeId };
    expect((await send(homeTap)).status).toBe(409);
    const homeQuote = await send({ ...quote, id: ready.homeId, quoteRef: "quote-home", fareCents: 1600, returnFareCents: 0 });
    expect(await homeQuote.json()).toMatchObject({ result: { quote: { id: ready.homeId, quoteRef: "quote-home", fareCents: 1600 } } });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: ready.homeId, phase: "Quoted", vendorRef: "" }));
    const bookedHome = await send(homeTap);
    expect(bookedHome.status).toBe(200);
    const home = await bookedHome.json() as { result: { receipt: { tripRef: string } } };
    expect(home.result.receipt.tripRef).toMatch(/^uber-trip-/);
    expect(home.result.receipt.tripRef).not.toBe(visit.result.receipt.tripRef);
    expect((await read()).rides).toContainEqual(expect.objectContaining({
      id: ready.homeId, phase: "Requested", vendorRef: home.result.receipt.tripRef, requestedBy: "PersonOnTablet",
    }));

    // spec/concierge/fulfillment.md, "Story: Dispatch an approved provider write exactly once"
    // spec/concierge/fulfillment.md, "Story: Settle uncertain and confirmed outcomes only from observed provider evidence"
    const operations = path.replace(/rides$/, "operations");
    const recover = (data: unknown, headers: Record<string, string> = normal) =>
      fetch(operations, { method: "POST", headers, body: JSON.stringify(data) });
    const desk = { ...caregiver, "x-grace-system-secret": emulators.env.ENCLAVE_SYSTEM_SECRET ?? "" };
    const request = async (id: string, provider: string) => {
      const origin = provider === "UberHealth" ? emulators.uberHealth.origin : emulators.lyftHealthcare.origin;
      const control = createEmulatorControlClient(origin);
      expect((await send({ ...prepare, id, returnMode: "NoReturn" })).status).toBe(200);
      expect((await send({ ...quote, id, provider, quoteRef: id, returnFareCents: 0 })).status).toBe(200);
      const tap = { action: "bookRide", id };
      await control.armFault({ method: "POST", path: "/v1/trips", status: 503, remaining: 1 });
      const unavailable = await send(tap);
      expect(unavailable.status).toBe(202);
      const { operation } = await unavailable.json() as { operation: { operationId: string; idempotencyKey: string } };
      expect(operation).toMatchObject({ phase: "OpUncertain", attempts: 1, provider });
      expect(await (await send(tap)).json()).toMatchObject({ deduplicated: true, operation });
      return { control, origin, tap, poll: { action: "reconcile", operationId: operation.operationId }, key: operation.idempotencyKey };
    };
    const { control, tap, poll, key } = await request("retry-trip", "UberHealth");
    expect((await recover(poll, { ...normal, authorization: `Bearer ${other.token}` })).status).toBe(404);
    expect((await recover(poll, { ...normal, "x-grace-actor-role": "FamilyMember" })).status).toBe(403);
    expect((await recover({ ...poll, action: "markStaleUncertain" })).status).toBe(409);
    const confirm = { ...poll, action: "resolveManual", confirmed: true, evidenceRef: "desk-case" };
    expect((await recover(confirm, caregiver)).status).toBe(403);
    expect((await recover(confirm, desk)).status).toBe(409);
    expect((await recover({ ...confirm, evidenceRef: " " }, desk)).status).toBe(400);
    await control.armFault({ method: "GET", path: "/v1/trips", status: 503, remaining: 1 });
    expect((await recover(poll)).status).toBe(502);
    expect((await send(tap)).status).toBe(202);
    expect(await (await recover(poll)).json()).toMatchObject({
      reconciled: true, found: false, readmitted: true, operation: { phase: "OpAdmitted", attempts: 1, idempotencyKey: key },
    });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: tap.id, phase: "Requested", vendorRef: "" }));
    const notReceived = async () => (await (await fetch(path, { headers: normal })).json() as { notReceived: string[] }).notReceived;
    expect(await notReceived()).toEqual([tap.id]);
    const retry = await (await send(tap)).json() as { result: { tripRef: string } };
    expect(retry).toMatchObject({ operation: { phase: "OpAccepted", attempts: 2, idempotencyKey: key, operationId: poll.operationId } });
    expect((await recover({ ...confirm, providerRef: "unrelated" }, desk)).status).toBe(409);
    expect(await (await recover(confirm, desk)).json()).toMatchObject({
      operation: { phase: "OpConfirmed", providerRef: retry.result.tripRef, manuallyResolved: true, evidenceRef: "desk-case" },
    });
    expect((await recover({ ...confirm, confirmed: false }, desk)).status).toBe(409);
    expect(await (await recover(poll)).json()).toMatchObject({
      reconciled: true, found: true, applied: false, operation: { phase: "OpConfirmed", ignoredEvents: 1, evidenceRef: "desk-case" },
    });
    const cancelPath = "/v1/trips/" + retry.result.tripRef + "/cancel";
    await control.armFault({ method: "POST", path: cancelPath, status: 503, remaining: 1 });
    const cancelling = await send({ action: "cancelRide", id: tap.id });
    expect(cancelling.status).toBe(202);
    const cancellation = await cancelling.json() as { operation: { operationId: string } };
    const reconcileCancel = { ...poll, operationId: cancellation.operation.operationId };
    expect(await (await recover(reconcileCancel)).json()).toMatchObject({ reconciled: false, operation: { phase: "OpUncertain" } });
    expect((await fetch(emulators.uberHealth.origin + cancelPath, { method: "POST", headers: normal, body: "{}" })).status).toBe(200);
    expect(await (await recover(reconcileCancel)).json()).toMatchObject({ applied: true, operation: { phase: "OpCancelled", providerRef: retry.result.tripRef } });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: tap.id, phase: "Cancelled", cancelledBy: "PersonOnTablet" }));
    expect((await send({ ...setup, provider: "LyftConcierge" }, caregiver)).status).toBe(200);
    const lyft = await request("lost-ack", "LyftConcierge");
    const accepted = await fetch(lyft.origin + "/v1/trips", {
      method: "POST", headers: { ...normal, "idempotency-key": lyft.key },
      body: JSON.stringify({ provider: "LyftConcierge", quoteRef: lyft.tap.id, pickupTimeMin: 485 }),
    });
    const { tripRef } = await accepted.json() as { tripRef: string };
    expect(tripRef).toMatch(/^lyft-trip-/);
    expect(await (await recover(lyft.poll)).json()).toMatchObject({
      reconciled: true, found: true, applied: true, operation: { phase: "OpAccepted", providerRef: tripRef, attempts: 1 },
    });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: lyft.tap.id, phase: "DriverAssigned", vendorRef: tripRef }));
    expect(await (await send(lyft.tap)).json()).toMatchObject({ result: { tripRef }, operation: { attempts: 1 } });
    for (const [status, phase] of [["in_progress", "OnTrip"], ["completed", "Arrived"]]) {
      const next = await fetch(lyft.origin + "/__control/advance", { method: "POST", headers: normal, body: JSON.stringify({ tripRef, status }) });
      expect(next.status).toBe(200);
      expect(await (await recover(lyft.poll)).json()).toMatchObject({ applied: true, operation: { evidenceRef: `poll:LyftConcierge:${tripRef}:${status}` } });
      expect((await read()).rides).toContainEqual(expect.objectContaining({ id: lyft.tap.id, phase, vendorRef: tripRef }));
    }
    expect(await (await recover(lyft.poll)).json()).toMatchObject({ reconciled: false, reason: "already_terminal" });
    const failed = await request("failed-at-desk", "UberHealth");
    expect(await (await recover({ ...confirm, operationId: failed.poll.operationId, confirmed: false }, desk)).json()).toMatchObject({
      operation: { phase: "OpFailed", manuallyResolved: true, evidenceRef: "desk-case" },
    });
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: failed.tap.id, phase: "NoCarCame" }));
    const dropped = await request("never-arrived", "UberHealth");
    expect(await (await recover(dropped.poll)).json()).toMatchObject({ readmitted: true });
    expect((await send({ action: "cancelRide", id: dropped.tap.id })).status).toBe(200);
    expect((await read()).rides).toContainEqual(expect.objectContaining({ id: dropped.tap.id, phase: "Cancelled" }));
    expect(await notReceived()).toEqual([]);
  });

  // spec/concierge/homeServices.md, "Story: Margaret sets up Services"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/concierge/homeServices.md, "Story: Visit day"
  test("the tablet reads the household's own Services record, and a request, set-up or cancel it accepted is there on the next look", async () => {
    const { decodeHomeServicesState } = (await import(conciergeDist)) as {
      readonly decodeHomeServicesState: (state: unknown) => Effect.Effect<unknown, unknown>;
    };
    const path = `${emulators.graceEnclave.origin}/api/product/enclave/concierge/home-services`;
    const session = await issueEnclaveSession("services@example.invalid");
    const send = (data: unknown) => fetch(path, {
      method: "POST", headers: { authorization: `Bearer ${session.token}`, "content-type": "application/json" }, body: JSON.stringify(data),
    });
    const read = async (token = session.token) => {
      const { state } = (await (await fetch(path, { headers: { authorization: `Bearer ${token}` } })).json()) as { readonly state: unknown };
      expect(await Effect.runPromise(decodeHomeServicesState(state))).toEqual(state);
      return state;
    };
    expect(await read(emulators.defaultSessionToken)).toMatchObject({
      setUp: true, trustedPros: [SEED_PHASE2.homeServices.trustedProId], jobs: [{ id: SEED_PHASE2.homeServices.jobId, category: "Plumber", phase: "Asking" }],
    });
    expect(await read()).toMatchObject({ setUp: false, jobs: [], asks: [], trustedPros: [], proPhones: [] });

    const address = { action: "setUpServices", homeAddress: "412 Maple Street, Oakridge, OH 45202" };
    expect((await send(address)).status).toBe(200);
    expect((await send(address)).status).toBe(403);
    expect((await send({ action: "setServiceCap", serviceCapCents: 25000, askEveryTime: true })).status).toBe(200);
    expect((await send({ action: "addTrustedPro", proId: "Mike's Plumbing", phone: "+15135550112" })).status).toBe(200);
    const sink = { action: "requestQuotes", jobId: "job-sink", category: "Plumber", summary: "Kitchen tap drips" };
    const asked = await send(sink);
    expect(asked.status).toBe(200);
    const kept = await read();
    expect(((await asked.json()) as { readonly state: unknown }).state).toEqual(kept);
    expect(kept).toMatchObject({
      setUp: true, homeAddress: address.homeAddress, serviceCapCents: 25000, askEveryTime: true,
      trustedPros: ["Mike's Plumbing"], proPhones: [{ proId: "Mike's Plumbing", phone: "+15135550112" }],
      jobs: [{ id: "job-sink", category: "Plumber", summary: "Kitchen tap drips", phase: "Asking" }],
    });
    expect((await send({ ...sink, jobId: "job-sink-again" })).status).toBe(403);
    expect(await read()).toEqual(kept);
    expect((await send({ action: "cancelService", jobId: "job-sink" })).status).toBe(200);
    expect(await read()).toMatchObject({ jobs: [{ id: "job-sink", phase: "Cancelled" }] });
  });

  test("Grace Enclave enforces exact Circle, Calling default-off, Documents, Vault, and Companion contracts", async () => {
    const session = await issueEnclaveSession();
    const seniorHeaders = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const caregiverHeaders = { ...seniorHeaders, "x-grace-actor-role": "PrimaryCaregiver" };
    const agentHeaders = { ...seniorHeaders, "x-grace-actor-role": "ConciergeAgent" };
    const helperHeaders = { ...seniorHeaders, "x-grace-actor-role": "CareHelper" };
    const base = emulators.graceEnclave.origin;

    const lookupSeedInvite = (await (
      await fetch(`${base}/api/product/enclave/companion/pairing`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "lookupInvite", code: SEED_PHASE2.careCircle.pendingInvite.code }),
      })
    ).json()) as { readonly code: string; readonly firstName: string; readonly grants: { readonly call: boolean } };
    expect(lookupSeedInvite.code).toBe(SEED_PHASE2.careCircle.pendingInvite.code);
    expect(lookupSeedInvite.firstName).toBe("Elena");
    expect(lookupSeedInvite.grants.call).toBe(true);

    const circleGet = (await (await fetch(`${base}/api/product/enclave/circle`, { headers: seniorHeaders })).json()) as {
      readonly carePlan: string;
      readonly videoCallingEnabled: boolean;
      readonly members: readonly { readonly memberId: string; readonly person: { readonly canViewScreen: boolean; readonly canControlScreen: boolean } }[];
      readonly state: { readonly carePlan: string; readonly videoCallingEnabled: boolean };
    };
    expect(circleGet.carePlan).toBe("Collaborative");
    expect(circleGet.videoCallingEnabled).toBe(false);
    expect(circleGet.members.length).toBeGreaterThanOrEqual(2);
    expect(circleGet.members[0]?.person.canViewScreen).toBe(false);
    expect(circleGet.members[0]?.person.canControlScreen).toBe(false);
    expect(circleGet.state.carePlan).toBe("Collaborative");
    expect(circleGet.state.videoCallingEnabled).toBe(false);

    const circlePlan = await fetch(`${base}/api/product/enclave/circle`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "changeCarePlan", targetPlan: "Independent" }),
    });
    expect(circlePlan.status).toBe(200);
    expect(await circlePlan.json()).toMatchObject({ carePlan: "Independent" });

    const circleHazard = await fetch(`${base}/api/product/enclave/circle`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "reportHomeHazard", kind: "GasSmell" }),
    });
    expect(circleHazard.status).toBe(200);
    expect(await circleHazard.json()).toMatchObject({ state: { homeHazard: { kind: "GasSmell", open: true } } });

    const inviteRes = (await (
      await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "invite", memberId: "david", name: "David", role: "FamilyMember" }),
      })
    ).json()) as { readonly inviteToken: string };
    expect(inviteRes.inviteToken).toMatch(/^inv_/);

    const inviteLookup = await fetch(
      `${base}/api/product/enclave/companion/pairing/invite?code=${encodeURIComponent(inviteRes.inviteToken)}`,
    );
    expect(inviteLookup.status).toBe(200);
    expect(await inviteLookup.json()).toMatchObject({
      valid: true,
      status: "valid",
      code: inviteRes.inviteToken,
      memberId: "david",
      seniorDisplayName: "Margaret",
      firstName: "Margaret",
    });

    const callingGetDisabled = await fetch(`${base}/api/product/enclave/calling`, { headers: seniorHeaders });
    expect(callingGetDisabled.status).toBe(403);
    expect(await callingGetDisabled.json()).toMatchObject({ error: "feature_disabled" });

    const callingPostDisabled = await fetch(`${base}/api/product/enclave/calling`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ event: { type: "placeCall", callee: "susan", wantsScreen: false } }),
    });
    expect(callingPostDisabled.status).toBe(403);
    expect(await callingPostDisabled.json()).toMatchObject({ error: "feature_disabled" });

    const enableCallingDisabled = await fetch(`${base}/api/product/enclave/circle`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "setVideoCallingEnabled", on: true }),
    });
    expect(enableCallingDisabled.status).toBe(403);
    expect(await enableCallingDisabled.json()).toMatchObject({ error: "feature_disabled" });

    const seniorRideQuoteRes = await fetch(`${base}/api/product/enclave/concierge/rides`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({
        action: "quoteRide",
        id: "emu-ride-1",
        provider: "UberHealth",
        fareCents: 1900,
        fareMaxCents: 2200,
        returnFareCents: 0,
        pickupEtaMin: 5,
        quoteRef: "q-emu-1",
        expiresAt: 120,
      }),
    });
    expect(seniorRideQuoteRes.status).toBe(200);

    const ride = (action: string, id: string, fields: Record<string, unknown> = {}) =>
      fetch(`${base}/api/product/enclave/concierge/rides`, {
        method: "POST", headers: seniorHeaders, body: JSON.stringify({ action, id, ...fields }),
      });
    const quote = (id: string, provider = "UberHealth") => ride("quoteRide", id, {
      provider, fareCents: 1900, fareMaxCents: 2200, returnFareCents: 0, pickupEtaMin: 5, quoteRef: `q-${id}`, expiresAt: 120,
    });
    expect((await ride("bookRide", "not-quoted")).status).toBe(409);
    expect((await quote(SEED_PHASE2.rides.enclaveRideId)).status).toBe(200);
    const ridesBook = (await (
      await fetch(`${base}/api/product/enclave/concierge/rides`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "bookRide", id: SEED_PHASE2.rides.enclaveRideId }),
      })
    ).json()) as { readonly vertical: string; readonly glance: { readonly activeCount: number }; readonly result: { readonly tripRef?: string } };
    expect(ridesBook.vertical).toBe("rides");
    expect(ridesBook.glance.activeCount).toBeGreaterThanOrEqual(1);
    expect(ridesBook.result.tripRef).toMatch(/^uber-trip-/);
    expect(ridesBook.result).toMatchObject({ receipt: { tripRef: ridesBook.result.tripRef, provider: "UberHealth" } });
    expect(await (await ride("bookRide", SEED_PHASE2.rides.enclaveRideId)).json()).toMatchObject({
      result: { receipt: { tripRef: ridesBook.result.tripRef } }, glance: { activeCount: 1 },
    });
    const control = createEmulatorControlClient(emulators.uberHealth.origin);
    for (const [id, status] of [["refused", 400], ["uncertain", 503], ["pending", 202]] as const) {
      expect((await quote(id)).status).toBe(200);
      await control.armFault({ method: "POST", path: "/v1/trips", status, remaining: 1 });
      const response = await ride("bookRide", id);
      const result: unknown = await response.json();
      expect(response.status).toBe(status === 400 ? 422 : 202);
      expect(result).not.toHaveProperty("result");
      expect(result).not.toHaveProperty("tripRef");
      if (status === 400) {
        expect(result).toMatchObject({ error: "concierge_provider_error" });
      } else {
        expect(result).toMatchObject({ status: "uncertain_pending", pending: true, reconciliationRequired: true });
        expect((await ride("bookRide", id)).status).toBe(202);
      }
    }
    const tripState = await fetch(`${base}/api/product/enclave/concierge/rides`, { headers: seniorHeaders });
    expect(await tripState.json()).toMatchObject({ state: { trips: [{ tripRef: ridesBook.result.tripRef }] } });
    const roundTrip = "round-trip";
    expect((await ride("prepareRide", roundTrip, {
      purpose: "Errand", destination: "Library", calendarRef: "", whenMode: "PickupAt", whenMin: 510,
      travelMin: 15, returnMode: "ReturnAt", returnAtMin: 660, driverNote: "Front entrance",
    })).status).toBe(200);
    expect((await quote(roundTrip, "LyftConcierge")).status).toBe(200);
    const confirmed = await (await ride("bookRide", roundTrip)).json() as {
      operation: { idempotencyKey: string };
      result: { receipt: { tripRef: string }; homeReceipt: { tripRef: string } };
    };
    const { receipt, homeReceipt } = confirmed.result;
    expect(receipt.tripRef).toMatch(/^lyft-trip-/);
    expect(receipt).toMatchObject({ pickupTimeMin: 510 });
    expect(homeReceipt.tripRef).toMatch(/^lyft-trip-/);
    expect(homeReceipt).toMatchObject({ pickupTimeMin: 660 });
    expect(homeReceipt.tripRef).not.toBe(receipt.tripRef);
    const cancelled = await ride("cancelRide", roundTrip);
    expect(await cancelled.json()).toMatchObject({
      result: { cancelled: [receipt, homeReceipt].map(({ tripRef }) => ({ tripRef, cancelled: true })) },
      glance: { activeCount: 1 },
    });
    for (const leg of [receipt, homeReceipt]) {
      const providerState = await fetch(`${emulators.lyftHealthcare.origin}/v1/trips/${leg.tripRef}`, { headers: seniorHeaders });
      expect(await providerState.json()).toMatchObject({ tripRef: leg.tripRef, status: "cancelled" });
    }

    // spec/cloud/enclave.md, "Provider adapter events require the signed provider adapter sender"
    const event = {
      provider: "UberHealth", providerRef: ridesBook.result.tripRef, eventType: "trip.status",
      eventId: "driver-arriving", occurredAt: new Date().toISOString(), status: "arriving",
      evidence: { privateData: "not for response" },
    };
    const lyftEvent = {
      ...event, provider: "LyftConcierge", providerRef: receipt.tripRef, operationKey: confirmed.operation.idempotencyKey,
      eventId: "lyft-cancelled", status: "cancelled",
    };
    expect((await deliver({ ...lyftEvent, providerRef: homeReceipt.tripRef })).status).toBe(409);
    expect(await (await deliver(lyftEvent)).json()).toMatchObject({
      applied: true, operation: { provider: "LyftConcierge", phase: "OpCancelled", providerRef: receipt.tripRef },
    });
    expect((await deliver(event, 0, true)).status).toBe(403);
    expect((await deliver(event, 301)).status).toBe(403);
    expect((await deliver({})).status).toBe(400);
    expect((await deliver({ ...event, providerRef: "unknown" })).status).toBe(404);
    expect((await deliver({ ...event, eventType: "payment.completed" })).status).toBe(422);
    expect((await deliver({ ...event, status: "unknown" })).status).toBe(422);
    const arrived: unknown = await (await deliver(event)).json();
    expect(arrived).toMatchObject({ applied: true, duplicate: false, operation: { phase: "OpConfirmed", evidenceRef: event.eventId } });
    expect(JSON.stringify(arrived)).not.toContain("not for response");
    expect(await (await deliver(event)).json()).toMatchObject({ applied: false, duplicate: true, operation: { appliedEvents: 1 } });
    expect(await (await deliver({ ...event, eventId: "ride-done", status: "completed" })).json()).toMatchObject({
      applied: true, operation: { phase: "OpCompleted", appliedEvents: 2 },
    });
    expect(await (await deliver({ ...event, eventId: "ride-late" })).json()).toMatchObject({
      applied: false, operation: { phase: "OpCompleted", ignoredEvents: 1 },
    });
    const operationsBody = (await (await fetch(`${base}/api/product/enclave/concierge/operations?vertical=rides`, { headers: seniorHeaders })).json()) as {
      readonly operations: readonly { readonly providerRef: string; readonly phase: string }[];
    };
    expect(operationsBody.operations.some((op) => op.providerRef === event.providerRef && op.phase === "OpCompleted")).toBe(true);
    const currentRides = await fetch(`${base}/api/product/enclave/concierge/rides`, { headers: seniorHeaders });
    expect(await currentRides.json()).toMatchObject({ state: { trips: [] } });

    const seniorHomeQuotesRes = await fetch(`${base}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({
        action: "requestQuotes",
        jobId: "emu-job-1",
        category: "Plumber",
        summary: "Kitchen faucet leak",
      }),
    });
    expect(seniorHomeQuotesRes.status).toBe(200);

    const placesVertical = (await (
      await fetch(`${base}/api/product/enclave/concierge/home-services`, {
        method: "POST",
        headers: agentHeaders,
        body: JSON.stringify({ action: "searchGooglePlaces", jobId: SEED_PHASE2.homeServices.jobId, categoryQuery: "plumber" }),
      })
    ).json()) as { readonly candidates: readonly unknown[]; readonly glance: { readonly openJobCount: number } };
    expect(placesVertical.candidates.length).toBeGreaterThanOrEqual(2);
    expect(placesVertical.glance.openJobCount).toBeGreaterThanOrEqual(1);

    const seniorForbiddenCheck = await fetch(`${base}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "checkTrustedPros", jobId: "emu-job-1" }),
    });
    expect(seniorForbiddenCheck.status).toBe(403);

    const benefitsGone = await fetch(`${base}/api/product/enclave/benefits`, { headers: seniorHeaders });
    expect(benefitsGone.status).toBe(404);

    const docIngest = await fetch(`${base}/api/product/enclave/documents`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({
        documentId: "doc-ins-1",
        docCategory: "InsuranceCard",
        visibilityScope: "SeniorAndCaregiver",
        ciphertextHex: "aabbccdd",
      }),
    });
    expect(docIngest.status).toBe(201);
    expect(await docIngest.json()).toMatchObject({
      stored: true,
      documentId: "doc-ins-1",
      docCategory: "InsuranceCard",
      quarantineStatus: "ExtractedUnverified",
      ciphertextOnly: true,
    });

    const docVerify = await fetch(`${base}/api/product/enclave/documents`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "verify", documentId: "doc-ins-1", allowAgentContext: true, allowExternalCall: true }),
    });
    expect(docVerify.status).toBe(200);
    const docUpdateScopes = (await (
      await fetch(`${base}/api/product/enclave/documents`, {
        method: "POST",
        headers: caregiverHeaders,
        body: JSON.stringify({ action: "updateScopes", documentId: "doc-ins-1", visibilityScope: "CaregiverOnly", allowAgentContext: true }),
      })
    ).json()) as { readonly externalCallShareable: boolean; readonly visibilityScope: string };
    expect(docUpdateScopes.visibilityScope).toBe("CaregiverOnly");
    expect(docUpdateScopes.externalCallShareable).toBe(true);

    const changeDocument = async (body: Record<string, unknown>) =>
      fetch(`${base}/api/product/enclave/documents`, { method: "POST", headers: caregiverHeaders, body: JSON.stringify(body) });
    const documentNow = async (documentId: string) =>
      ((await (await fetch(`${base}/api/product/enclave/documents`, { headers: seniorHeaders })).json()) as {
        readonly documents: readonly { readonly documentId: string; readonly quarantineStatus: string }[];
      }).documents.find((doc) => doc.documentId === documentId);
    const blockedIngest = await changeDocument({
      documentId: "doc-secret-1", docCategory: "GeneralDocument", visibilityScope: "SeniorAndCaregiver", highSensitivity: true, scanText: "SSN 123-45-6789", ciphertextHex: "aabbccdd",
    });
    expect(await blockedIngest.json()).toMatchObject({ quarantineStatus: "QuarantinedSecret" });
    for (const refused of [
      { action: "verify", documentId: "doc-secret-1", allowAgentContext: true, allowExternalCall: false },
      { action: "updateScopes", documentId: "doc-secret-1", visibilityScope: "SeniorAndCaregiver", allowAgentContext: true },
      { action: "grantStepUpLease", documentId: "doc-secret-1", durationMin: 10 },
      { action: "updateScopes", documentId: "doc-ins-1", visibilityScope: "CaregiverOnly", allowAgentContext: false, allowExternalCall: true },
      { action: "grantStepUpLease", documentId: "doc-ins-1", durationMin: 10 },
    ]) {
      const answered = await changeDocument(refused);
      expect(answered.status, JSON.stringify(refused)).toBe(403);
      expect(await answered.json()).toMatchObject({ error: "document_transition_denied", action: refused.action });
    }
    expect(await documentNow("doc-secret-1")).toMatchObject({ quarantineStatus: "QuarantinedSecret", indexedForRag: false, agentContextAllowed: false });
    const archived = await changeDocument({ action: "archive", documentId: "doc-ins-1" });
    expect(await archived.json()).toMatchObject({
      quarantineStatus: "ArchivedDoc", indexedForRag: false, agentContextAllowed: false, externalCallShareable: false,
    });
    expect((await changeDocument({ action: "archive", documentId: "doc-ins-1" })).status).toBe(403);

    const stationsUrl = `${base}/api/product/enclave/companion/stations`;
    const stationsBefore = await fetch(stationsUrl, { headers: seniorHeaders });
    expect(stationsBefore.status).toBe(200);
    expect(await stationsBefore.json()).toMatchObject({ area: "stations", revision: 0 });
    const stations = [{ id: "station-wbgo", name: "WBGO", genre: "", streamUrl: "https://wbgo.example/live", addedBy: "Lily" }];
    const stationAdded = await fetch(stationsUrl, {
      method: "POST",
      headers: { ...seniorHeaders, "x-grace-actor-role": "FamilyMember" },
      body: JSON.stringify({ action: "addStation", data: { stations }, expectedRevision: 0 }),
    });
    expect(stationAdded.status).toBe(200);
    expect(await (await fetch(stationsUrl, { headers: seniorHeaders })).json()).toMatchObject({ revision: 1, data: { stations } });

    const docDeleteBadQuery = await fetch(`${base}/api/product/enclave/documents?id=doc-ins-1`, {
      method: "DELETE",
      headers: caregiverHeaders,
    });
    expect(docDeleteBadQuery.status).toBe(400);

    const docDeleteOk = await fetch(`${base}/api/product/enclave/documents?documentId=doc-ins-1`, {
      method: "DELETE",
      headers: caregiverHeaders,
    });
    expect(docDeleteOk.status).toBe(200);
    expect(await docDeleteOk.json()).toMatchObject({ deleted: true, documentId: "doc-ins-1" });

    // spec/cloud/enclave.md, "A file is available only after all its bytes arrived and matched its hash"
    const mediaUrl = `${base}/api/product/enclave/media`;
    const contentUrl = (mediaId: string) => `${mediaUrl}/content?mediaId=${mediaId}`;
    const sendMedia = (headers: Record<string, string>, body: Record<string, unknown>) =>
      fetch(mediaUrl, { method: "POST", headers, body: JSON.stringify(body) });
    const listMedia = async (headers: Record<string, string>) => (await (await fetch(mediaUrl, { headers })).json()) as { readonly files: readonly unknown[] };
    const putMedia = (headers: Record<string, string>, mediaId: string, body: Uint8Array<ArrayBuffer>) =>
      fetch(contentUrl(mediaId), { method: "PUT", headers: { ...headers, "content-type": "image/jpeg" }, body });
    const photoBytes = new Uint8Array(200_000).fill(0xff);
    const sha256 = createHash("sha256").update(photoBytes).digest("hex");
    const photo = {
      action: "announce", mediaId: "photo-lake-1", kind: "HouseholdPhoto", name: "Lake.jpg",
      contentType: "image/jpeg", bytes: photoBytes.byteLength, sha256,
    };
    const received = { action: "received", mediaId: photo.mediaId, deviceId: "dev-susan-1", sha256 };

    const announced = await sendMedia(seniorHeaders, photo);
    expect(announced.status).toBe(201);
    expect(await announced.json()).toMatchObject({ mediaId: photo.mediaId, state: "MediaExpected" });
    expect((await sendMedia(seniorHeaders, photo)).status).toBe(200);
    expect((await sendMedia(seniorHeaders, { ...photo, mediaId: "short" })).status).toBe(400);
    expect((await sendMedia(seniorHeaders, { ...photo, mediaId: "photo-pdf-1", contentType: "application/pdf" })).status).toBe(400);
    const tooLarge = await sendMedia(seniorHeaders, { ...photo, mediaId: "photo-huge-1", bytes: 20_971_521 });
    expect(tooLarge.status).toBe(413);
    expect(await tooLarge.json()).toEqual({ error: "payload_too_large", maxBytes: 20_971_520 });

    const wrongBytes = await putMedia(seniorHeaders, photo.mediaId, new Uint8Array(photoBytes.byteLength));
    expect(wrongBytes.status).toBe(422);
    expect(await wrongBytes.json()).toMatchObject({ error: "media_incomplete", state: "MediaExpected" });
    const cutOff = await putMedia(seniorHeaders, photo.mediaId, photoBytes.slice(1));
    expect(cutOff.status).toBe(422);
    expect(await cutOff.json()).toMatchObject({ expectedBytes: 200_000, arrivedBytes: 199_999 });
    expect((await putMedia(seniorHeaders, photo.mediaId, new Uint8Array(200_001))).status).toBe(413);
    expect((await putMedia(caregiverHeaders, photo.mediaId, photoBytes)).status).toBe(404);
    expect((await listMedia(caregiverHeaders)).files).toEqual([]);
    expect((await fetch(contentUrl(photo.mediaId), { headers: caregiverHeaders })).status).toBe(404);
    expect((await sendMedia(caregiverHeaders, received)).status).toBe(404);

    const stored = await putMedia(seniorHeaders, photo.mediaId, photoBytes);
    expect(stored.status).toBe(201);
    expect(await stored.json()).toMatchObject({ mediaId: photo.mediaId, state: "MediaAvailable" });
    expect((await putMedia(seniorHeaders, photo.mediaId, photoBytes)).status).toBe(200);
    const listed = await listMedia(caregiverHeaders);
    expect(listed.files).toMatchObject([{ mediaId: photo.mediaId, sentBy: "senior", kind: "HouseholdPhoto", bytes: 200_000, receivedBy: [] }]);
    expect(listed.files[0]).not.toHaveProperty("sha256");
    const opened = await fetch(contentUrl(photo.mediaId), { headers: caregiverHeaders });
    expect(opened.status).toBe(200);
    expect(opened.headers.get("content-type")).toBe("image/jpeg");
    expect(opened.headers.get("content-disposition")).toBe("attachment");
    expect(Buffer.from(await opened.arrayBuffer()).equals(photoBytes)).toBe(true);
    expect((await listMedia(agentHeaders)).files).toEqual([]);
    expect((await fetch(contentUrl(photo.mediaId), { headers: agentHeaders })).status).toBe(404);

    // spec/cloud/enclave.md, "A file is reported received only by the device that has it"
    expect((await sendMedia(seniorHeaders, received)).status).toBe(403);
    expect((await sendMedia(caregiverHeaders, { ...received, sha256: "0".repeat(64) })).status).toBe(403);
    for (let report = 0; report < 2; report += 1) {
      const receipt = await sendMedia(caregiverHeaders, received);
      expect(receipt.status).toBe(200);
      expect(await receipt.json()).toMatchObject({ mediaId: photo.mediaId, received: true });
    }
    expect((await listMedia(seniorHeaders)).files).toMatchObject([{ receivedBy: [{ memberId: "susan" }] }]);

    const taken = await sendMedia(seniorHeaders, { ...photo, sha256: "0".repeat(64) });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ error: "media_id_taken", mediaId: photo.mediaId });

    const paper = { ...photo, mediaId: "paper-codes-1", kind: "HouseholdPaper", name: "Letter.pdf", contentType: "application/pdf", words: "Password: hunter2" };
    const quarantined = await sendMedia(caregiverHeaders, paper);
    expect(quarantined.status).toBe(201);
    expect(await quarantined.json()).toMatchObject({ mediaId: paper.mediaId, state: "MediaQuarantined" });
    const quarantinedBytes = await putMedia(caregiverHeaders, paper.mediaId, photoBytes);
    expect(quarantinedBytes.status).toBe(403);
    expect(await quarantinedBytes.json()).toMatchObject({ error: "media_quarantined" });
    expect((await fetch(contentUrl(paper.mediaId), { headers: caregiverHeaders })).status).toBe(404);

    const helperSend = await sendMedia(helperHeaders, { ...photo, mediaId: "photo-helper-1" });
    expect(helperSend.status).toBe(403);
    expect(await helperSend.json()).toMatchObject({ error: "media_actor_denied", actorRole: "CareHelper" });
    expect((await listMedia(helperHeaders)).files).toMatchObject([{ mediaId: photo.mediaId }]);
    const removeMedia = (headers: Record<string, string>) => fetch(`${mediaUrl}?mediaId=${photo.mediaId}`, { method: "DELETE", headers });
    expect((await removeMedia(helperHeaders)).status).toBe(403);
    const removed = await removeMedia(caregiverHeaders);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({ mediaId: photo.mediaId, removed: true });
    expect((await listMedia(seniorHeaders)).files).toEqual([]);
    expect((await fetch(contentUrl(photo.mediaId), { headers: seniorHeaders })).status).toBe(404);
    expect((await removeMedia(seniorHeaders)).status).toBe(404);
    expect((await fetch(mediaUrl, { method: "DELETE", headers: seniorHeaders })).status).toBe(400);

    const envelopePayload = (itemId: string, epoch: number, origin: string) =>
      JSON.stringify({
        itemId,
        origin,
        epoch,
        dekIvHex: "a".repeat(24),
        wrappedDekHex: "b".repeat(32),
        wrappedDekTagHex: "c".repeat(32),
        itemIvHex: "d".repeat(24),
        ciphertextHex: "deadbeef",
        authTagHex: "e".repeat(32),
      });
    const postVaultEnvelope = (itemId: string, epoch: number) =>
      fetch(`${base}/api/product/enclave/vault/envelopes`, {
        method: "POST",
        headers: caregiverHeaders,
        body: envelopePayload(itemId, epoch, "https://water.example.invalid"),
      });

    const vaultEpochConflict = await postVaultEnvelope("item-stale", 99);
    expect(vaultEpochConflict.status).toBe(409);

    const vaultOk = await postVaultEnvelope("item-1", 1);
    expect(vaultOk.status).toBe(201);

    const execCommit = "a".repeat(64);
    const escrowRec = await fetch(`${base}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({
        action: "escrow",
        enclaveShareCiphertextHex: SEED_PHASE2.vault.enclaveShareCiphertextHex,
        enclaveShareCommitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex,
      }),
    });
    expect(escrowRec.status).toBe(201);
    const initRec = await fetch(`${base}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "initiate", executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit } }),
    });
    expect(initRec.status).toBe(200);
    const vetoRec = await fetch(`${base}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "veto" }),
    });
    expect(vetoRec.status).toBe(200);
    await fetch(`${base}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "initiate", executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit } }),
    });
    await fetch(`${base}/__control/advance-recovery`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ householdId: session.accountId, hours: 72 }),
    });
    const completeRec = (await (
      await fetch(`${base}/api/product/enclave/vault/recovery`, {
        method: "POST",
        headers: caregiverHeaders,
        body: JSON.stringify({
          action: "complete",
          executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit },
          enclaveShare: { index: 2, bytesHex: "55667788", commitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex },
        }),
      })
    ).json()) as { readonly recoveryPhase: string; readonly recoveredKekFingerprintHex: string };
    expect(completeRec.recoveryPhase).toBe("RecoveryCompleted");
    expect(completeRec.recoveredKekFingerprintHex).toMatch(/^[0-9a-f]{64}$/);

    const digestGet = (await (await fetch(`${base}/api/product/enclave/companion/digest`, { headers: caregiverHeaders })).json()) as {
      readonly seniorName: string;
      readonly online: boolean;
      readonly batteryPct: number;
    };
    expect(digestGet.seniorName).toBe("Margaret Hill");
    expect(digestGet.online).toBe(true);
    expect(digestGet.batteryPct).toBe(92);

    const mediaPost = (await (
      await fetch(`${base}/api/product/enclave/companion/media`, {
        method: "POST",
        headers: caregiverHeaders,
        body: JSON.stringify({ action: "sendPhotoOrClip", data: { id: "media-42", kind: "photo", tabletReported: true } }),
      })
    ).json()) as { readonly id: string; readonly tabletReported: boolean };
    expect(mediaPost.id).toBe("media-42");
    expect(mediaPost.tabletReported).toBe(true);

    // spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
    const mediaRecord = `${base}/api/product/enclave/companion/media`;
    const postMedia = (headers: Record<string, string>, action: string, data: Record<string, unknown>) =>
      fetch(mediaRecord, { method: "POST", headers, body: JSON.stringify({ action, data }) });
    const mediaAsTablet = async () =>
      ((await (await fetch(mediaRecord, { headers: seniorHeaders })).json()) as { readonly data: unknown }).data;
    const show = (id: string, title: string) => ({ id, title, url: `https://youtu.be/${id}` });
    const familyHeaders = { ...seniorHeaders, "x-grace-actor-role": "FamilyMember" };
    const garden = { ...show("show-garden", "Gardening Hour"), addedBy: "Susan" };
    const welk = { ...show("show-welk", "Lawrence Welk"), addedBy: "Margaret" };
    const firstShow = await postMedia(caregiverHeaders, "sendVideoShow", { kind: "VideoShow", ...show("show-garden", "Gardening Hour") });
    expect(firstShow.status).toBe(200);
    expect(await firstShow.json()).toMatchObject({ id: "show-garden", tabletReported: false });
    expect((await postMedia(familyHeaders, "sendVideoShow", { kind: "VideoShow", ...show("show-welk", "Lawrence Welk") })).status).toBe(200);
    expect(await mediaAsTablet()).toEqual({ clips: [], shows: [garden, welk], onTablet: [] });
    expect((await postMedia(caregiverHeaders, "sendVideoShow", { id: "show-bad", title: "No link" })).status).toBe(400);
    expect((await postMedia(familyHeaders, "removeMediaItem", { id: "show-garden" })).status).toBe(403);
    expect((await postMedia(caregiverHeaders, "confirmOnTablet", { onTablet: ["show-garden", "show-gone"] })).status).toBe(200);
    expect(await mediaAsTablet()).toMatchObject({ shows: [garden, welk], onTablet: [] });
    expect((await postMedia(seniorHeaders, "confirmOnTablet", { onTablet: ["show-garden", "show-gone"] })).status).toBe(200);
    expect((await postMedia(seniorHeaders, "share", { kind: "photo", id: "roses", name: "Roses.jpg", recipientId: "susan" })).status).toBe(200);
    expect(await mediaAsTablet()).toMatchObject({ id: "roses", shows: [garden, welk], onTablet: ["show-garden"] });
    expect((await postMedia(caregiverHeaders, "removeMediaItem", { id: "show-garden" })).status).toBe(200);
    expect(await mediaAsTablet()).toEqual({ clips: [], shows: [welk], onTablet: [] });

    const sync1 = (await (
      await fetch(`${base}/api/product/enclave/companion/digest`, {
        method: "POST",
        headers: caregiverHeaders,
        body: JSON.stringify({ expectedRevision: 0, data: { needsYou: 1 } }),
      })
    ).json()) as { readonly revision: number; readonly area: string };
    expect(sync1).toMatchObject({ area: "digest", revision: 1 });

    const syncConflict = await fetch(`${base}/api/product/enclave/companion/digest`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ expectedRevision: 0, data: { needsYou: 2 } }),
    });
    expect(syncConflict.status).toBe(409);

    const helperPairingDenied = await fetch(`${base}/api/product/enclave/companion/pairing`, {
      method: "POST",
      headers: helperHeaders,
      body: JSON.stringify({ data: { paired: true } }),
    });
    expect(helperPairingDenied.status).toBe(403);
    expect(await helperPairingDenied.json()).toMatchObject({ error: "forbidden_actor" });

    const pushTokenMissingDevice = await fetch(`${base}/api/product/enclave/companion/push-token`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ platform: "apns", token: "a".repeat(64), voip: true }),
    });
    expect(pushTokenMissingDevice.status).toBe(400);

    const pushTokenRes = await fetch(`${base}/api/product/enclave/companion/push-token`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ deviceId: "dev-susan-1", platform: "apns", token: "a".repeat(64), voip: true }),
    });
    expect(pushTokenRes.status).toBe(200);
    expect(await pushTokenRes.json()).toMatchObject({ registered: true, deviceId: "dev-susan-1", platform: "apns" });
  });

  test("Grace Enclave rejects invalid shapes with 400 and unauthorized system/observer actors with 403", async () => {
    const session = await issueEnclaveSession();
    const seniorHeaders = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const agentHeaders = { ...seniorHeaders, "x-grace-actor-role": "ConciergeAgent" };
    const systemHeaders = { ...seniorHeaders, "x-grace-system-secret": "emu-system-actor-secret" };
    const base = emulators.graceEnclave.origin;

    const invalidCases: readonly { readonly path: string; readonly body: unknown }[] = [
      { path: "/api/product/enclave/circle", body: { action: "reportHomeHazard", kind: "GasOrSmoke" } },
      { path: "/api/product/enclave/circle", body: { action: "changeCarePlan", carePlan: "Together" } },
      { path: "/api/product/enclave/circle", body: { action: "changeCarePlan", targetPlan: "Together" } },
      { path: "/api/product/enclave/concierge/rides", body: { action: "book", provider: "UberHealth" } },
      { path: "/api/product/enclave/concierge/rides", body: { action: "dispatchTrip", id: "r-1" } },
      { path: "/api/product/enclave/concierge/rides", body: { action: "cancelTrip", id: "r-1" } },
      { path: "/api/product/enclave/concierge/rides", body: { action: "setupRideService", provider: "UberHealth" } },
      { path: "/api/product/enclave/concierge/grocery", body: { action: "submitCart", id: "g-1" } },
      { path: "/api/product/enclave/concierge/bill-pay", body: { action: "approveBill" } },
      { path: "/api/product/enclave/concierge/bill-pay", body: { action: "declineBill" } },
      { path: "/api/product/enclave/companion/digest", body: { needsYou: 1 } },
      { path: "/api/product/enclave/vault/envelopes", body: { password: "plaintext-not-allowed" } },
      { path: "/api/product/enclave/vault/envelopes", body: { itemId: "i1", ciphertext: "not-hex-schema" } },
    ];
    for (const tc of invalidCases) {
      const res = await fetch(`${base}${tc.path}`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify(tc.body),
      });
      expect(res.status, `${tc.path} ${JSON.stringify(tc.body)}`).toBe(400);
    }

    const claimedSystem = await fetch(`${base}/api/product/enclave/circle`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "closeHomeHazard", by: "EnclaveSystem" }),
    });
    expect(claimedSystem.status).toBe(403);
    expect(await claimedSystem.json()).toMatchObject({ error: "system_actor_forbidden" });

    const forbiddenActorCases: readonly { readonly path: string; readonly headers: Record<string, string>; readonly body: unknown }[] = [
      {
        path: "/api/product/enclave/concierge/human-desk",
        headers: agentHeaders,
        body: { action: "verifyAgentPosture", agentId: "ag-1", fido2Ok: true, vdiOk: true },
      },
      {
        path: "/api/product/enclave/concierge/human-desk",
        headers: agentHeaders,
        body: { action: "grantJitTaskContext" },
      },
      {
        path: "/api/product/enclave/concierge/medications",
        headers: seniorHeaders,
        body: { action: "reportPharmacyResponse", medId: "m1", observedCopay: 500, confirmationRef: "rx-1" },
      },
      {
        path: "/api/product/enclave/concierge/bill-pay",
        headers: seniorHeaders,
        body: { action: "confirmBillPayment", confirmationRef: "cb-1" },
      },
      {
        path: "/api/product/enclave/concierge/rides",
        headers: seniorHeaders,
        body: { action: "assignDriver", id: "r1", firstName: "Sam", carModel: "Camry", plate: "ABC", etaMin: 5 },
      },
      {
        path: "/api/product/enclave/concierge/grocery",
        headers: seniorHeaders,
        body: { action: "confirmGroceryOrder", id: "g1", receiptRef: "ord-1", windowEnd: 60 },
      },
      {
        path: "/api/product/enclave/concierge/tasks",
        headers: seniorHeaders,
        body: { action: "observeProviderOutcome", taskId: "t1", confirmed: true, confirmationRef: "conf-1" },
      },
    ];
    for (const tc of forbiddenActorCases) {
      const res = await fetch(`${base}${tc.path}`, {
        method: "POST",
        headers: tc.headers,
        body: JSON.stringify(tc.body),
      });
      expect(res.status, `forbidden_actor ${tc.path}`).toBe(403);
      expect(await res.json()).toMatchObject({ error: "forbidden_actor" });
    }

    const phiAllowed = await fetch(`${base}/api/product/enclave/phi/route`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ endpoint: "AwsRdsPostgres" }),
    });
    expect(phiAllowed.status).toBe(200);

    const phiDenied = await fetch(`${base}/api/product/enclave/phi/route`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ endpoint: "CloudflareOrangeProxy" }),
    });
    expect(phiDenied.status).toBe(403);

    const zone2Clean = await fetch(`${base}/api/product/enclave/zone2/dispatch`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ vendor: "StripeVendor", payload: { householdId: session.accountId, planCode: "grace_monthly" } }),
    });
    expect(zone2Clean.status).toBe(200);

    const zone2Blocked = await fetch(`${base}/api/product/enclave/zone2/dispatch`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ vendor: "StripeVendor", payload: { householdId: session.accountId, planCode: "lisinopril 10mg" } }),
    });
    expect(zone2Blocked.status).toBe(422);

    const validP1Calls: readonly { readonly path: string; readonly headers: Record<string, string>; readonly body: unknown }[] = [
      { path: "/api/product/enclave/concierge/tasks", headers: systemHeaders, body: { action: "observeProviderOutcome", taskId: "t1", confirmed: true, confirmationRef: "ok-1" } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "dial", poolDid: "+15135550194", destinationRef: "+15135550100", brandedReason: "Appointment check" } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "enterHoldMonitor" } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "advanceHoldTick", minutes: 3 } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "resumeFromHold" } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "bridgeWarmConference", participantRef: "susan" } },
      { path: "/api/product/enclave/concierge/voice", headers: agentHeaders, body: { action: "escalateCallToHuman" } },
      { path: "/api/product/enclave/concierge/home-services", headers: agentHeaders, body: { action: "placeVendorQuoteCall", jobId: "j1", proId: "p1", businessName: "Riverside Plumbing", source: "TrustedPro", poolDid: "+15135550194", destinationRef: "+15135550122" } },
      { path: "/api/product/enclave/concierge/medications", headers: agentHeaders, body: { action: "requestPharmacyRefill", medId: "m1", fulfilment: "Delivery", ivrCall: { poolDid: "+15135550194", pharmacyRef: "+15135550133" } } },
      { path: "/api/product/enclave/reminders", headers: seniorHeaders, body: { action: "upsert", reminder: { id: "rem-1", title: "Take evening walk", timeIso: "2026-12-06T18:00:00Z" } } },
      { path: "/api/product/enclave/wellness", headers: seniorHeaders, body: { action: "setQuietHours", active: true } },
      { path: "/api/product/enclave/device/hardening", headers: seniorHeaders, body: { action: "enroll", platform: "AospGraceTablet" } },
      { path: "/api/product/enclave/compliance/b2b-questionnaire", headers: systemHeaders, body: { action: "setChannel", channel: "B2bClinicianProgram" } },
      { path: "/api/product/enclave/compliance/b2b-questionnaire", headers: seniorHeaders, body: { action: "export", questionnaireId: "q-intake-1", requestedScored: false } },
    ];
    for (const tc of validP1Calls) {
      const res = await fetch(`${base}${tc.path}`, {
        method: "POST",
        headers: tc.headers,
        body: JSON.stringify(tc.body),
      });
      expect(res.status, `P1 ${tc.path}`).toBe(200);
    }

    const scoredBlocked = await fetch(`${base}/api/product/enclave/compliance/b2b-questionnaire`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "export", questionnaireId: "q-1", requestedScored: true }),
    });
    expect(scoredBlocked.status).toBe(403);
    expect(await scoredBlocked.json()).toMatchObject({ error: "b2b_questionnaire_export_rejected", requestedScored: true });
  });

  test("AWS KMS/S3 SigV4, ListObjectsV2/DeleteObjects, Crypto-Shred CLI parity, and Audit Chain CLI verification", async () => {
    const s3Origin = emulators.awsKmsS3.origin;
    const unsignedKms = await fetch(`${s3Origin}/`, {
      method: "POST",
      headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": "TrentService.ScheduleKeyDeletion" },
      body: JSON.stringify({ KeyId: "alias/grace-hdek-test", PendingWindowInDays: 7 }),
    });
    expect(unsignedKms.status).toBe(403);

    const kmsUrl = new URL("/", s3Origin);
    const badKmsBody = JSON.stringify({ KeyId: "alias/grace-hdek-test", PendingWindowInDays: 7, householdId: "hh-bad" });
    const badKmsRes = await fetch(kmsUrl, {
      method: "POST",
      headers: signAwsSigV4Headers({
        method: "POST",
        url: kmsUrl,
        service: "kms",
        body: badKmsBody,
        extraHeaders: { "content-type": "application/x-amz-json-1.1", "x-amz-target": "TrentService.ScheduleKeyDeletion" },
      }),
      body: badKmsBody,
    });
    expect(badKmsRes.status).toBe(400);

    const session = await issueEnclaveSession();
    const enclaveAuth = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const putUrl = new URL(`/grace-phi-enclave/households/${encodeURIComponent(session.accountId)}/note.bin`, s3Origin);
    const putRes = await fetch(putUrl, {
      method: "PUT",
      headers: signAwsSigV4Headers({ method: "PUT", url: putUrl, service: "s3", body: "encrypted-phi" }),
      body: "encrypted-phi",
    });
    expect(putRes.status).toBe(200);

    // spec/cloud/enclave.md, "Story: Keep a household's photos and papers in one place"
    for (const size of [1_048_577, 20_971_520 + 1024]) {
      const photo = randomBytes(size);
      const photoUrl = new URL(`/grace-phi-enclave/photos/${String(size)}.bin`, s3Origin);
      const stored = await fetch(photoUrl, {
        method: "PUT",
        headers: signAwsSigV4Headers({ method: "PUT", url: photoUrl, service: "s3" }),
        body: photo,
      });
      expect(stored.status, String(size)).toBe(200);
      const read = await fetch(photoUrl, { headers: signAwsSigV4Headers({ method: "GET", url: photoUrl, service: "s3" }) });
      expect(photo.equals(Buffer.from(await read.arrayBuffer()))).toBe(true);
    }

    const listUrl = new URL(`/grace-phi-enclave?list-type=2&prefix=${encodeURIComponent(`households/${session.accountId}/`)}`, s3Origin);
    const listRes = await fetch(listUrl, {
      method: "GET",
      headers: signAwsSigV4Headers({ method: "GET", url: listUrl, service: "s3" }),
    });
    expect(listRes.status).toBe(200);
    const listXml = await listRes.text();
    expect(listXml).toContain("<ListBucketResult");
    expect(listXml).toContain(`households/${session.accountId}/note.bin`);

    const wrongConfirmShred = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/privacy/shred`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ confirmHouseholdId: "wrong-household" }),
    });
    expect(wrongConfirmShred.status).toBe(403);

    const shredRes = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/privacy/shred`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ confirmHouseholdId: session.accountId }),
    });
    expect(shredRes.status).toBe(200);
    const shredJson = (await shredRes.json()) as {
      readonly hdekStatus: string;
      readonly activePhiStored: boolean;
      readonly backupsRecoverable: boolean;
      readonly identityMapPurged: boolean;
      readonly wormRetentionDays: number;
      readonly wormAuditPreserved: boolean;
      readonly externalShred: { readonly kmsScheduledDeletion: boolean; readonly s3ObjectsPurged: boolean };
      readonly auditRecord: { readonly seq: number; readonly entryHashHex: string };
    };
    expect(shredJson.hdekStatus).toBe("HdekDestroyed");
    expect(shredJson.activePhiStored).toBe(false);
    expect(shredJson.backupsRecoverable).toBe(false);
    expect(shredJson.identityMapPurged).toBe(true);
    expect(shredJson.wormRetentionDays).toBeGreaterThanOrEqual(2192);
    expect(shredJson.wormAuditPreserved).toBe(true);
    expect(shredJson.externalShred.kmsScheduledDeletion).toBe(true);
    expect(shredJson.externalShred.s3ObjectsPurged).toBe(true);
    expect(shredJson.auditRecord.seq).toBeGreaterThanOrEqual(1);
    expect(shredJson.auditRecord.entryHashHex).toMatch(/^[0-9a-f]{64}$/);

    const afterListRes = await fetch(listUrl, {
      method: "GET",
      headers: signAwsSigV4Headers({ method: "GET", url: listUrl, service: "s3" }),
    });
    expect(await afterListRes.text()).toContain("<KeyCount>0</KeyCount>");

    const afterShred = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/circle`, { headers: enclaveAuth });
    expect(afterShred.status).toBe(403);
    expect(await afterShred.json()).toMatchObject({ error: "household_shredded", hdekStatus: "HdekDestroyed" });

    const auditRes = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/audit/chain`, { headers: enclaveAuth });
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as {
      readonly householdId: string;
      readonly retentionMinDays: number;
      readonly verification: { readonly ok: boolean; readonly valid: boolean };
      readonly records: readonly ChainedAuditRecord[];
    };
    expect(auditJson.householdId).toBe(session.accountId);
    expect(auditJson.retentionMinDays).toBeGreaterThanOrEqual(2192);
    expect(auditJson.verification.ok).toBe(true);
    expect(auditJson.verification.valid).toBe(true);
    expect(verifyAuditChain(auditJson.records).ok).toBe(true);

    const auditPaged = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/audit/chain?afterSeq=0&limit=1`, { headers: enclaveAuth })
    ).json()) as {
      readonly verification: { readonly ok: boolean };
      readonly records: readonly { readonly seq: number }[];
    };
    expect(auditPaged.verification.ok).toBe(true);
    expect(auditPaged.records.length).toBe(1);
  });

  test("APNs and FCM push notification emulator validates auth, tokens, and deliveries", async () => {
    const pushOrigin = emulators.push.origin;
    const validApnsToken = "a1b2c3d4".repeat(8);

    const apnsOk = await fetch(`${pushOrigin}/3/device/${validApnsToken}`, {
      method: "POST",
      headers: { "content-type": "application/json", "apns-topic": "technology.graceful.companion.voip", "apns-push-type": "voip" },
      body: JSON.stringify({ aps: { alert: "Incoming call" } }),
    });
    expect(apnsOk.status).toBe(200);
    expect(apnsOk.headers.get("apns-id")).toMatch(/^[0-9a-f-]{36}$/);

    const apnsBad = await fetch(`${pushOrigin}/3/device/not-hex`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aps: { alert: "test" } }),
    });
    expect(apnsBad.status).toBe(400);

    const apnsGone = await fetch(`${pushOrigin}/3/device/${"deadbeef".repeat(8)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ aps: { alert: "test" } }),
    });
    expect(apnsGone.status).toBe(410);

    const fcmUnauth = await fetch(`${pushOrigin}/v1/projects/grace-prod/messages:send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: { token: "fcm-tok-1" } }),
    });
    expect(fcmUnauth.status).toBe(401);

    const fcmOk = await fetch(`${pushOrigin}/v1/projects/grace-prod/messages:send`, {
      method: "POST",
      headers: { authorization: "Bearer emu-fcm-oauth-token", "content-type": "application/json" },
      body: JSON.stringify({ message: { token: "fcm-tok-1", data: { eventId: "evt-1" } } }),
    });
    expect(fcmOk.status).toBe(200);
    const fcmJson = (await fcmOk.json()) as { readonly name: string };
    expect(fcmJson.name).toMatch(/^projects\/grace-prod\/messages\/emu-fcm-/);

    const fcmUnreg = await fetch(`${pushOrigin}/v1/projects/grace-prod/messages:send`, {
      method: "POST",
      headers: { authorization: "Bearer emu-fcm-oauth-token", "content-type": "application/json" },
      body: JSON.stringify({ message: { token: "unregistered-device-1" } }),
    });
    expect(fcmUnreg.status).toBe(404);

    // spec/platform/zoneTwoBoundary.md, "Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist"
    const session = await issueEnclaveSession();
    const headers = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const send = (path: string, body: Record<string, unknown>) =>
      fetch(`${emulators.graceEnclave.origin}/api/product/enclave/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    const payload = { eventId: "evt-42", category: "calendar_update" };
    const dispatch = { vendor: "ApnsFcmVendor", payload };
    expect((await send("zone2/dispatch", dispatch)).status).toBe(503);
    expect((await send("companion/push-token", { deviceId: "dev-apns-1", platform: "apns", token: validApnsToken })).status).toBe(200);
    expect((await send("companion/push-token", { deviceId: "dev-fcm-1", platform: "fcm", token: "earlier-device" })).status).toBe(200);
    expect((await send("companion/push-token", { deviceId: "dev-fcm-2", platform: "fcm", token: "superseded-token" })).status).toBe(200);
    expect((await send("companion/push-token", { deviceId: "dev-fcm-2", platform: "fcm", token: "active-device" })).status).toBe(200);
    // spec/companion/index.md, "Remove this phone forgets the circle, and the household can end the session"
    const added = await send("companion/push-token", { platform: "fcm", token: "removed-device", deviceId: "dev-fcm-1" });
    expect(added.status).toBe(200);
    const { householdId, memberId } = (await added.json()) as { householdId: string; memberId: string };
    expect(householdId).toBeTruthy();
    expect(memberId).toBeTruthy();
    const removePhone = (member: string) => send("companion/pairing", {
      action: "removeThisPhone", data: { householdId, memberId: member, deviceId: "dev-fcm-1" },
    });
    expect((await removePhone("another-member")).status).toBe(409);
    const removed = await removePhone(memberId);
    expect(removed.status).toBe(200);
    const receipt = (await removed.json()) as { data: unknown };
    expect(receipt).toMatchObject({ householdId, memberId, removedDeviceId: "dev-fcm-1" });
    expect(receipt.data).toEqual({ action: "removeThisPhone" });
    expect((await send("zone2/dispatch", { ...dispatch, payload: { ...payload, title: "Private appointment" } })).status).toBe(422);
    const gone = await send("zone2/dispatch", { ...dispatch, pushToken: "unregistered-1", pushPlatform: "fcm" });
    expect(gone.status).toBe(502);
    expect(await gone.json()).toMatchObject({ dispatched: false, status: 404 });
    const sent = await send("zone2/dispatch", dispatch);
    expect(sent.status).toBe(200);
    expect(await sent.json()).toMatchObject({ dispatched: true, status: 200, state: { pushSentCount: 1 } });
    const deliveries = await fetch(`${pushOrigin}/__control/deliveries`);
    expect(await deliveries.json()).toMatchObject({
      apnsDeliveries: [{ pushType: "voip" }, { deviceToken: validApnsToken, pushType: "alert", payload }],
      fcmDeliveries: [{ target: "fcm-tok-1" }, { target: "active-device", payload: { data: payload } }],
    });
  });

  test("Grace Enclave enforces screen permissions, videoCallingEnabled flag, admin-only vault, reminder skip/roles, and LiveKit webhooks", async () => {
    const enabledEnclave = await createGraceEnclaveEmulator({
      graceCloudOrigin: emulators.graceCloud.origin,
      livekitOrigin: emulators.livekit.origin,
      videoCallingEnabled: true,
      remoteControlEnabled: true,
    });
    try {
      const session = await issueEnclaveSession();
      const base = enabledEnclave.origin;
      const seniorHeaders = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
      const primaryHeaders = { ...seniorHeaders, "x-grace-actor-role": "PrimaryCaregiver" };
      const editorHeaders = { ...seniorHeaders, "x-grace-actor-role": "CaregiverEditor" };
      const helperHeaders = { ...seniorHeaders, "x-grace-actor-role": "CareHelper" };
      const familyHeaders = { ...seniorHeaders, "x-grace-actor-role": "FamilyMember" };
      const agentHeaders = { ...seniorHeaders, "x-grace-actor-role": "ConciergeAgent" };
      const systemHeaders = { ...seniorHeaders, "x-grace-system-secret": "emu-system-actor-secret" };

      const healthRes = await fetch(`${base}/api/product/enclave/health`, { headers: seniorHeaders });
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toMatchObject({ features: { videoCallingEnabled: true, remoteControlEnabled: true } });

      const inviteConcierge = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "inviteMember", memberId: "grace-agent", name: "Grace", role: "ConciergeAgent" }),
      });
      expect(inviteConcierge.status).toBe(201);

      const viewSeniorDenied = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "setScreenView", memberId: "senior", allowed: true }),
      });
      expect(viewSeniorDenied.status).toBe(403);
      expect(await viewSeniorDenied.json()).toMatchObject({ error: "care_circle_rejected" });

      const viewAgentDenied = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "setScreenView", memberId: "grace-agent", allowed: true }),
      });
      expect(viewAgentDenied.status).toBe(403);

      const primaryInCollabDenied = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({ action: "setScreenView", memberId: "susan", allowed: true }),
      });
      expect(primaryInCollabDenied.status).toBe(403);

      const controlBeforeFlagDenied = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "setScreenControl", memberId: "susan", allowed: true }),
      });
      expect(controlBeforeFlagDenied.status).toBe(403);
      expect(await controlBeforeFlagDenied.json()).toMatchObject({ error: "care_circle_rejected" });

      const postScreenPerm = async (
        headers: Record<string, string>,
        action: "setScreenView" | "setScreenControl",
        allowed: boolean,
      ) =>
        (await (
          await fetch(`${base}/api/product/enclave/circle`, {
            method: "POST",
            headers,
            body: JSON.stringify({ action, memberId: "susan", allowed }),
          })
        ).json()) as {
          readonly state: { readonly people: Readonly<Record<string, { readonly canViewScreen: boolean; readonly canControlScreen: boolean }>> };
        };

      const enableCircleCalling = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({ action: "setVideoCallingEnabled", on: true }),
      });
      expect(enableCircleCalling.status).toBe(200);
      expect(await enableCircleCalling.json()).toMatchObject({ videoCallingEnabled: true });

      const enableCircleRemoteControl = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({ action: "setRemoteControlEnabled", on: true }),
      });
      expect(enableCircleRemoteControl.status).toBe(200);
      expect(await enableCircleRemoteControl.json()).toMatchObject({ remoteControlEnabled: true });

      const viewSusanOk = await postScreenPerm(seniorHeaders, "setScreenView", true);
      expect(viewSusanOk.state.people.susan).toMatchObject({ canViewScreen: true, canControlScreen: false });

      const toManaged = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "changeCarePlan", targetPlan: "ManagedMemorySupport" }),
      });
      expect(toManaged.status).toBe(200);

      const controlSusanOk = await postScreenPerm(primaryHeaders, "setScreenControl", true);
      expect(controlSusanOk.state.people.susan).toMatchObject({ canViewScreen: true, canControlScreen: true });

      const revokeViewOnly = await postScreenPerm(seniorHeaders, "setScreenView", false);
      expect(revokeViewOnly.state.people.susan).toMatchObject({ canViewScreen: false, canControlScreen: true });

      const parityRes = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: editorHeaders,
        body: JSON.stringify({ action: "editHouseholdParity", section: "ManageSavedDetails", data: { pharmacy: "Oakridge" } }),
      });
      expect(parityRes.status).toBe(200);
      expect(await parityRes.json()).toMatchObject({ householdParity: { ManageSavedDetails: { pharmacy: "Oakridge" } } });

      // spec/companion/vaultManager.md, "Story: Admin-only password management and companion parity over photos, saved details, and tablet settings"
      const aboutHer = { doctorName: "Dr. Patel", allergies: "penicillin" };
      const aboutRes = await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({ action: "editHouseholdParity", section: "ManageAboutHer", data: aboutHer }),
      });
      expect(aboutRes.status).toBe(200);
      expect(await aboutRes.json()).toMatchObject({
        householdParity: { ManageSavedDetails: { pharmacy: "Oakridge" }, ManageAboutHer: aboutHer },
      });

      const badCallingShape = await fetch(`${base}/api/product/enclave/calling`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "incomingCall", who: "susan" }),
      });
      expect(badCallingShape.status).toBe(400);

      const nonSystemSync = await fetch(`${base}/api/product/enclave/calling`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "syncCircle" }),
      });
      expect(nonSystemSync.status).toBe(403);
      expect(await nonSystemSync.json()).toMatchObject({ error: "forbidden_actor" });

      const syncCircleRes = (await (
        await fetch(`${base}/api/product/enclave/calling`, {
          method: "POST",
          headers: systemHeaders,
          body: JSON.stringify({ action: "syncCircle" }),
        })
      ).json()) as {
        readonly state: { readonly seeScreen: readonly string[]; readonly helpOnScreen: readonly string[] };
      };
      expect(syncCircleRes.state.seeScreen).toEqual([]);
      expect(syncCircleRes.state.helpOnScreen).toEqual(["susan"]);

      const managedPrimaryOn = async (targetPlan: "Collaborative" | "ManagedMemorySupport") => {
        const planned = await fetch(`${base}/api/product/enclave/circle`, {
          method: "POST",
          headers: seniorHeaders,
          body: JSON.stringify({ action: "changeCarePlan", targetPlan }),
        });
        expect(planned.status).toBe(200);
        const synced = await fetch(`${base}/api/product/enclave/calling`, { method: "POST", headers: systemHeaders, body: JSON.stringify({ action: "syncCircle" }) });
        return ((await synced.json()) as { readonly state: { readonly primaryId: string } }).state.primaryId;
      };
      expect(await managedPrimaryOn("Collaborative")).toBe("");
      expect(await managedPrimaryOn("ManagedMemorySupport")).toBe("susan");

      const placeRes = await fetch(`${base}/api/product/enclave/calling`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ event: { type: "placeCall", callee: "susan", wantsScreen: false } }),
      });
      expect(placeRes.status).toBe(200);
      const expectedRoom = liveKitRoomNameForHousehold(session.accountId);
      const placed = (await placeRes.json()) as {
        readonly state: { readonly phase: string };
        readonly livekit: { readonly url: string; readonly roomName: string; readonly token: string; readonly identity: string; readonly transport: string };
      };
      expect(placed.state.phase).toBe("Ringing");
      expect(placed.livekit).toMatchObject({
        url: emulators.livekit.origin,
        roomName: expectedRoom,
        identity: "senior",
        transport: "emulator",
      });
      expect(placed.livekit.token.split(".")).toHaveLength(3);

      const primaryCallingGet = (await (
        await fetch(`${base}/api/product/enclave/calling`, { headers: primaryHeaders })
      ).json()) as {
        readonly livekit?: { readonly identity: string; readonly roomName: string; readonly transport: string };
      };
      expect(primaryCallingGet.livekit).toMatchObject({
        identity: "susan",
        roomName: expectedRoom,
        transport: "emulator",
      });

      const signWebhookJwt = async (rawBody: string, overrides?: { readonly iss?: string; readonly exp?: number; readonly secret?: string; readonly sha256?: string }) => {
        const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8").toString("base64url");
        const nowSec = Math.floor(Date.now() / 1000);
        const bodyHash = overrides?.sha256 ?? createHash("sha256").update(rawBody, "utf8").digest("base64");
        const payload = Buffer.from(
          JSON.stringify({
            iss: overrides?.iss ?? DEFAULT_LIVEKIT_API_KEY,
            exp: overrides?.exp ?? nowSec + 120,
            sha256: bodyHash,
          }),
          "utf8",
        ).toString("base64url");
        const signingInput = `${header}.${payload}`;
        const keyMaterial = new TextEncoder().encode(overrides?.secret ?? DEFAULT_LIVEKIT_API_SECRET);
        const signingKey = await crypto.subtle.importKey("raw", keyMaterial, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
        const sigBytes = await crypto.subtle.sign("HMAC", signingKey, new TextEncoder().encode(signingInput));
        const sig = Buffer.from(sigBytes).toString("base64url");
        return `${signingInput}.${sig}`;
      };

      const joinSeniorBody = JSON.stringify({ event: "participant_joined", room: { name: expectedRoom }, participant: { identity: "senior" } });
      const badSigWebhook = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(joinSeniorBody, { secret: "wrong-secret" }), "content-type": "application/json" },
        body: joinSeniorBody,
      });
      expect(badSigWebhook.status).toBe(401);
      expect(await badSigWebhook.json()).toMatchObject({ error: "livekit_webhook_unauthorized" });

      const badHashWebhook = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(joinSeniorBody, { sha256: "tampered" }), "content-type": "application/json" },
        body: joinSeniorBody,
      });
      expect(badHashWebhook.status).toBe(401);

      const expiredWebhook = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(joinSeniorBody, { exp: 1 }), "content-type": "application/json" },
        body: joinSeniorBody,
      });
      expect(expiredWebhook.status).toBe(401);

      const okJoinSenior = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(joinSeniorBody), "content-type": "application/json" },
        body: joinSeniorBody,
      });
      expect(okJoinSenior.status).toBe(200);
      expect(await okJoinSenior.json()).toEqual({ ok: true, handled: "participant_joined" });

      const joinSusanBody = JSON.stringify({ event: "participant_joined", room: { name: expectedRoom }, participant: { identity: "susan" } });
      const okJoinSusan = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: `Bearer ${await signWebhookJwt(joinSusanBody)}`, "content-type": "application/json" },
        body: joinSusanBody,
      });
      expect(okJoinSusan.status).toBe(200);
      expect(await okJoinSusan.json()).toEqual({ ok: true, handled: "participant_joined" });

      const liveState = (await (await fetch(`${base}/api/product/enclave/calling`, { headers: seniorHeaders })).json()) as {
        readonly state: { readonly phase: string; readonly joined: readonly string[] };
        readonly glance: unknown;
      };
      expect(liveState.state.phase).toBe("Live");
      expect(liveState.glance).toEqual({ tag: "OnCallWith" });
      expect(liveState.state.joined).toEqual(["senior", "susan"]);

      const unknownWebhookBody = JSON.stringify({ event: "track_published", room: { name: expectedRoom } });
      const unknownWebhook = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(unknownWebhookBody), "content-type": "application/json" },
        body: unknownWebhookBody,
      });
      expect(unknownWebhook.status).toBe(200);
      expect(await unknownWebhook.json()).toEqual({ ok: true, ignored: true });

      const leftSusanBody = JSON.stringify({ event: "participant_left", room: { name: expectedRoom }, participant: { identity: "susan" } });
      const okLeftSusan = await fetch(`${base}/api/product/enclave/webhooks/livekit`, {
        method: "POST",
        headers: { authorization: await signWebhookJwt(leftSusanBody), "content-type": "application/json" },
        body: leftSusanBody,
      });
      expect(okLeftSusan.status).toBe(200);
      expect(await okLeftSusan.json()).toEqual({ ok: true, handled: "participant_left" });

      const endedAfterLeft = (await (await fetch(`${base}/api/product/enclave/calling`, { headers: seniorHeaders })).json()) as {
        readonly state: { readonly phase: string; readonly endReason: string };
      };
      expect(endedAfterLeft.state).toMatchObject({ phase: "Ended", endReason: "HungUp" });

      for (const deniedHeaders of [editorHeaders, helperHeaders, familyHeaders, agentHeaders]) {
        const getDenied = await fetch(`${base}/api/product/enclave/vault/envelopes`, { headers: deniedHeaders });
        expect(getDenied.status).toBe(403);
        expect(await getDenied.json()).toMatchObject({ error: "vault_actor_denied" });
        const postDenied = await fetch(`${base}/api/product/enclave/vault/envelopes`, {
          method: "POST",
          headers: deniedHeaders,
          body: JSON.stringify({
            itemId: "item-denied",
            origin: "https://example.invalid",
            epoch: 1,
            dekIvHex: "1".repeat(24),
            wrappedDekHex: "2".repeat(32),
            wrappedDekTagHex: "3".repeat(32),
            itemIvHex: "4".repeat(24),
            ciphertextHex: "cafebabe",
            authTagHex: "5".repeat(32),
          }),
        });
        expect(postDenied.status).toBe(403);
        expect(await postDenied.json()).toMatchObject({ error: "vault_actor_denied" });
      }

      const inviteEditor = (await (
        await fetch(`${base}/api/product/enclave/circle`, {
          method: "POST",
          headers: seniorHeaders,
          body: JSON.stringify({ action: "invite", memberId: "ed", name: "Ed", role: "CaregiverEditor" }),
        })
      ).json()) as { readonly inviteToken: string };
      await fetch(`${base}/api/product/enclave/circle`, {
        method: "POST",
        headers: editorHeaders,
        body: JSON.stringify({ action: "accept", memberId: "ed", inviteToken: inviteEditor.inviteToken }),
      });
      const kekNonAdmin = await fetch(`${base}/api/product/enclave/vault/envelopes`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({
          kind: "wrappedKek",
          memberId: "ed",
          envelope: {
            version: 1,
            epoch: 1,
            householdId: session.accountId,
            memberId: "ed",
            ivHex: "a".repeat(24),
            authTagHex: "b".repeat(32),
            ciphertextHex: "deadbeef",
            ephemeralPublicKeyHex: "11".repeat(32),
            grantorPublicKeyHex: "22".repeat(32),
            signatureHex: "33".repeat(64),
          },
        }),
      });
      expect(kekNonAdmin.status).toBe(403);
      expect(await kekNonAdmin.json()).toMatchObject({ error: "vault_actor_denied" });

      for (const deniedHeaders of [familyHeaders, agentHeaders]) {
        const deniedRem = await fetch(`${base}/api/product/enclave/reminders`, {
          method: "POST",
          headers: deniedHeaders,
          body: JSON.stringify({ action: "upsert", reminder: { id: "r-deny", title: "Nope", timeIso: "09:00" } }),
        });
        expect(deniedRem.status).toBe(403);
        expect(await deniedRem.json()).toMatchObject({ error: "forbidden_actor" });
      }

      // spec/concierge/billPayGuardrails.md, "Story: A bill that needs Susan's OK pauses at the review"
      const websiteBillUrl = `${base}/api/product/enclave/concierge/bill-pay`;
      const websiteBill = (headers: typeof seniorHeaders, body: unknown) =>
        fetch(websiteBillUrl, { method: "POST", headers, body: JSON.stringify(body) });
      const evaluate = { action: "evaluateWebsiteBill", payeeRef: "https://water.example", amountCents: 8420 };
      const requestWebsiteBill = async () => {
        const res = await websiteBill(seniorHeaders, evaluate);
        expect(res.status).toBe(200);
        const body = await res.json() as { websiteReview: { requestId: string; expiresAt: number } };
        expect(body.websiteReview.expiresAt).toBeGreaterThan(Date.now());
        expect(body).toMatchObject({
          state: { phase: "BillIdle" },
          websiteReview: { state: {
            phase: "AwaitingCaregiverCoSign", coSignRequired: true, clientCardBuffer: "",
            serverRecord: { amountCents: 8420, payeeRef: evaluate.payeeRef, fundingTokenRef: `website:${body.websiteReview.requestId}` },
          } },
        });
        return body.websiteReview.requestId;
      };
      expect((await websiteBill(primaryHeaders, evaluate)).status).toBe(403);
      expect((await websiteBill(seniorHeaders, { ...evaluate, payeeRef: "http://water.example" })).status).toBe(409);
      const staleReview = await requestWebsiteBill();
      const websiteRequestId = await requestWebsiteBill();
      expect(websiteRequestId).not.toBe(staleReview);
      const approval = { action: "caregiverCoSignBill", websiteRequestId };
      const halt = { action: "haltBillPayment", websiteRequestId };
      expect(await (await fetch(websiteBillUrl, { headers: editorHeaders })).json()).toMatchObject({ websiteReview: { requestId: websiteRequestId } });
      expect(await (await fetch(websiteBillUrl, { headers: agentHeaders })).json()).not.toHaveProperty("websiteReview");
      for (const headers of [seniorHeaders, agentHeaders, familyHeaders, helperHeaders]) {
        expect((await websiteBill(headers, approval)).status).toBe(403);
      }
      expect((await websiteBill(primaryHeaders, { ...approval, websiteRequestId: staleReview })).status).toBe(409);
      const approved = await websiteBill(editorHeaders, approval);
      expect(await approved.json()).toMatchObject({
        websiteReview: { requestId: websiteRequestId, state: { phase: "BillReadyToDispatch", caregiverCoSigned: true } },
      });
      expect((await websiteBill(primaryHeaders, halt)).status).toBe(409);
      const refused = await websiteBill(primaryHeaders, { ...halt, websiteRequestId: await requestWebsiteBill() });
      expect(await refused.json()).toMatchObject({ websiteReview: { state: { phase: "BillHalted", caregiverCoSigned: false } } });
      const pending = await requestWebsiteBill();
      const configurePolicy = { action: "configureBillPolicy", autoLimitCents: 2000, askEveryTime: true, carePlan: "Collaborative" };
      expect((await websiteBill(editorHeaders, configurePolicy)).status).toBe(403);
      expect((await websiteBill(primaryHeaders, configurePolicy)).status).toBe(200);
      expect((await websiteBill(primaryHeaders, { ...approval, websiteRequestId: pending })).status).toBe(409);
      await requestWebsiteBill();
      // spec/concierge/billPayGuardrails.md, "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"
      expect(await (await fetch(websiteBillUrl, { headers: seniorHeaders })).json()).toMatchObject({ caregiver: { answer: "OkNeeded" } });
      expect(await (await fetch(websiteBillUrl, { headers: primaryHeaders })).json()).not.toHaveProperty("caregiver");
      expect(await (await fetch(websiteBillUrl, { headers: primaryHeaders })).json()).toMatchObject({
        websiteReview: { state: { householdAutoLimitCents: 2000, askEveryTime: true } },
      });

      const calendar = async (headers: typeof seniorHeaders, body: unknown) =>
        fetch(`${base}/api/product/enclave/companion/calendar`, { method: "POST", headers, body: JSON.stringify(body) });
      const events = [{ id: "visit", graceTells: true }, { id: "private", visibility: "Personal", graceTells: true }];
      for (const headers of [helperHeaders, familyHeaders]) {
        expect((await calendar(headers, { action: "createSharedEvent", data: { events } })).status).toBe(403);
        expect((await fetch(`${base}/api/product/enclave/companion/services`, { headers })).status).toBe(403);
      }
      const createdEvent = await calendar(primaryHeaders, { action: "createSharedEvent", data: { events, seen: [{ id: "visit", atMin: 1 }] } });
      const createdBody = await createdEvent.json() as { revision: number };
      expect(createdBody).toMatchObject({ data: { events, seen: [] } });
      const ack = { action: "sheSawIt", expectedRevision: createdBody.revision, data: { id: "visit", atMin: 620 } };
      expect((await calendar(primaryHeaders, ack)).status).toBe(403);
      expect((await calendar(seniorHeaders, { ...ack, data: { id: "private", atMin: 620 } })).status).toBe(409);
      expect(await (await calendar(seniorHeaders, ack)).json()).toMatchObject({ data: { events, seen: [ack.data] } });
      expect((await calendar(seniorHeaders, ack)).status).toBe(409);
      const readCalendar = await fetch(`${base}/api/product/enclave/companion/calendar`, { headers: primaryHeaders });
      expect(await readCalendar.json()).toMatchObject({
        area: "calendar", revision: createdBody.revision + 1, data: { events, seen: [ack.data] },
      });
      const notificationUrl = `${base}/api/product/enclave/companion/notifications`;
      const watches = [
        { occurrenceId: "occ-a", dueMin: 545, fired: true, answered: false },
        { occurrenceId: "occ-b", dueMin: 665, fired: false, answered: true },
      ];
      const preferences = {
        quiet: true, quietFrom: "21:00", quietTo: "08:00", missedRemindersOn: false, rideUpdatesOn: true, watches,
      };
      const savePreferences = (headers: typeof seniorHeaders) => fetch(notificationUrl, {
        method: "POST", headers, body: JSON.stringify({ action: "setMissedReminders", expectedRevision: 0, data: preferences }),
      });
      expect((await savePreferences(helperHeaders)).status).toBe(403);
      expect((await savePreferences(primaryHeaders)).status).toBe(200);
      expect((await savePreferences(editorHeaders)).status).toBe(409);
      const restored = await fetch(notificationUrl, { headers: seniorHeaders });
      expect(await restored.json()).toMatchObject({ area: "notifications", revision: 1, data: preferences });
      const helperUpsert = await fetch(`${base}/api/product/enclave/reminders`, {
        method: "POST",
        headers: helperHeaders,
        body: JSON.stringify({
          action: "upsert",
          reminder: { id: "rem-walk", title: "Evening walk", timeIso: "18:00", startDate: "2026-12-01", recurrence: "OnDays", days: ["1", "3", "5"], notes: "Bring hat" },
        }),
      });
      expect(helperUpsert.status).toBe(200);
      expect(await helperUpsert.json()).toMatchObject({
        reminders: [{ id: "rem-walk", tellFamily: false, recurrence: "OnDays", days: ["1", "3", "5"], notes: "Bring hat" }],
      });

      const editorSnooze = await fetch(`${base}/api/product/enclave/reminders`, {
        method: "POST",
        headers: editorHeaders,
        body: JSON.stringify({ action: "snooze", id: "rem-walk", snoozedUntilIso: "2026-12-06T18:15:00Z" }),
      });
      expect(editorSnooze.status).toBe(200);
      expect(await editorSnooze.json()).toMatchObject({
        reminders: [{ id: "rem-walk", snoozes: 1, snoozedUntilIso: "2026-12-06T18:15:00Z" }],
      });

      const seniorSkip = await fetch(`${base}/api/product/enclave/reminders`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "skip", id: "rem-walk", outcomeDate: "2026-12-07" }),
      });
      expect(seniorSkip.status).toBe(200);
      const skipped = await seniorSkip.json() as unknown;
      expect(skipped).toMatchObject({
        reminders: [{ id: "rem-walk", done: false, outcome: "Skipped", startDate: "2026-12-01", outcomeDate: "2026-12-07" }],
      });
      expect(skipped).not.toHaveProperty("reminders.0.snoozedUntilIso");
      const nextDay = await fetch(`${base}/api/product/enclave/reminders`, {
        method: "POST", headers: editorHeaders,
        body: JSON.stringify({ action: "snooze", id: "rem-walk", outcomeDate: "2026-12-09", snoozedUntilIso: "2026-12-09T18:15:00Z" }),
      });
      expect(nextDay.status).toBe(200);
      const synced = await (await fetch(`${base}/api/product/enclave/reminders`, { headers: seniorHeaders })).json() as unknown;
      expect(synced).toMatchObject({ reminders: [{ done: false, outcomeDate: "2026-12-09", snoozes: 1 }] });
      expect(synced).not.toHaveProperty("reminders.0.outcome");
      expect(synced).toHaveProperty("serverNowMs", expect.any(Number));

      const primaryComplete = await fetch(`${base}/api/product/enclave/reminders`, {
        method: "POST",
        headers: primaryHeaders,
        body: JSON.stringify({ action: "complete", id: "rem-walk", outcomeDate: "2026-12-09" }),
      });
      expect(primaryComplete.status).toBe(200);
      const completed = await primaryComplete.json() as unknown;
      expect(completed).toMatchObject({
        reminders: [{ id: "rem-walk", done: true, outcome: "Done", outcomeDate: "2026-12-09" }],
      });
      expect(completed).not.toHaveProperty("reminders.0.snoozedUntilIso");
      for (const [body, status] of [
        [{ action: "skip", id: "rem-walk", outcomeDate: "2026-12-07" }, 409],
        [{ action: "snooze", id: "rem-walk", outcomeDate: "2026-12-09", snoozedUntilIso: "2026-12-09T18:30:00Z" }, 409],
        [{ action: "snooze", id: "rem-walk", outcomeDate: "2026-12-11", snoozedUntilIso: "In 15 minutes" }, 400],
        [{ action: "skip", id: "rem-walk", outcomeDate: "2026-02-30" }, 400],
        [{ action: "complete", id: "removed", outcomeDate: "2026-12-11" }, 404],
      ] as const) {
        const refused = await fetch(`${base}/api/product/enclave/reminders`, {
          method: "POST", headers: editorHeaders, body: JSON.stringify(body),
        });
        expect(refused.status).toBe(status);
      }
      for (const planReceipt of [{ reminderRevision: 4, dueMin: 0 }, { reminderRevision: 5, dueMin: 4_000_000_000 }]) {
        const refused = await fetch(`${base}/api/product/enclave/companion/notifications`, {
          method: "POST", headers: primaryHeaders, body: JSON.stringify({ action: "fireReminderWatch", data: { planReceipt } }),
        });
        expect(refused.status).toBe(409);
        expect(await refused.json()).toMatchObject({ error: "reminder_watch_conflict" });
      }
      const stillDone = await fetch(`${base}/api/product/enclave/reminders`, { headers: seniorHeaders });
      expect(await stillDone.json()).toMatchObject({ revision: 5, reminders: [{
        outcome: "Done", outcomeDate: "2026-12-09", markedByCaregiver: true,
        history: { "2026-12-07": "Skipped", "2026-12-09": "Done" },
      }] });
    } finally {
      await enabledEnclave.stop();
    }
  });

  test("enclave emulator schemas stay aligned with apps/cloud/src/enclaveSchemas.ts and manifest has no broken capturesDir", () => {
    const repoRoot = path.resolve(import.meta.dirname, "../..");
    const cloudSchemasSource = fs.readFileSync(path.join(repoRoot, "apps/cloud/src/enclaveSchemas.ts"), "utf8");
    const emuSchemasSource = fs.readFileSync(path.join(repoRoot, "emulators/grace-enclave-schemas.ts"), "utf8");
    const actionPattern = /action:\s*Schema\.Literal\("([^"]+)"\)/g;
    const cloudActions = new Set<string>();
    for (let match = actionPattern.exec(cloudSchemasSource); match !== null; match = actionPattern.exec(cloudSchemasSource)) {
      if (match[1]) cloudActions.add(match[1]);
    }
    expect(cloudActions.size).toBeGreaterThan(50);
    for (const action of cloudActions) {
      const escaped = action.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matcher = new RegExp(`(?:Schema\\.Literal|act|bare)\\("${escaped}"`);
      expect(emuSchemasSource, `Missing enclave action literal "${action}" in emulators/grace-enclave-schemas.ts`).toMatch(matcher);
    }

    const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, "emulators/manifest.json"), "utf8")) as {
      readonly entries: readonly { readonly service: string; readonly status: string; readonly capturesDir?: string; readonly files: readonly string[]; readonly baseUrlEnv: string }[];
    };
    const services = new Set(manifest.entries.map((e) => e.service));
    expect(services.has("apns")).toBe(true);
    expect(services.has("fcm")).toBe(true);
    expect(services.has("cerebras")).toBe(true);
    expect(services.has("instacart")).toBe(true);
    expect(services.has("uber")).toBe(true);
    expect(services.size).toBe(manifest.entries.length);
    const routed = new Set<string>();
    for (const entry of manifest.entries) {
      const url = new URL(emulators.env[entry.baseUrlEnv]);
      expect(emulators.origins, entry.service).toContain(url.origin);
      expect(["127.0.0.1", "localhost", "[::1]"]).toContain(url.hostname);
      routed.add(url.origin);
      for (const file of entry.files) expect(fs.existsSync(path.join(repoRoot, file)), entry.service).toBe(true);
      if (entry.capturesDir !== undefined) {
        expect(entry.capturesDir).not.toContain("/tmp/");
        expect(entry.capturesDir).not.toContain("/var/folders/");
        expect(entry.capturesDir.startsWith("emulators/captures/")).toBe(true);
        expect(fs.existsSync(path.join(repoRoot, entry.capturesDir))).toBe(true);
      }
      if (entry.status === "verified") {
        expect(entry.capturesDir).toBeDefined();
      }
    }
    expect(routed).toEqual(new Set(emulators.origins));
  });

  test("Grace adapter contract endpoints on checkbook-plaid, grocery, and uber-health emulators support quotes, links, Plaid sync, and idempotency queries", async () => {
    const auth = { authorization: "Bearer emu-test-key", "content-type": "application/json" };

    const linkTok = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v1/link/token`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ householdRef: "hh-emu-1" }),
      })
    ).json()) as { readonly linkToken: string; readonly expiration: string };
    expect(linkTok.linkToken).toContain("hh-emu-1");

    const exchanged = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v1/item/exchange`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ publicToken: "public-sandbox-test" }),
      })
    ).json()) as { readonly itemRef: string };
    expect(exchanged.itemRef).toMatch(/^plaid-item-/);

    const synced = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v1/transactions/sync`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ itemRef: exchanged.itemRef }),
      })
    ).json()) as { readonly added: readonly unknown[]; readonly nextCursor: string; readonly hasMore: boolean };
    expect(synced.added.length).toBeGreaterThan(0);
    expect(synced.hasMore).toBe(true);

    const checkCreated = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/check/digital`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-emu-query-1" },
        body: JSON.stringify({ recipient: "Oak Electric", amountCents: 4400, deliveryMode: "DigitalCheck" }),
      })
    ).json()) as { readonly paymentRef: string };
    const checkQueried = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/payments?idempotencyKey=idem-emu-query-1`, { headers: auth })
    ).json()) as { readonly payments: readonly { readonly paymentRef: string }[] };
    expect(checkQueried.payments.map((p) => p.paymentRef)).toEqual([checkCreated.paymentRef]);

    const shopLink = (await (
      await fetch(`${emulators.grocery.origin}/v1/shopping-list-links`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-emu-link-1" },
        body: JSON.stringify({ title: "Pantry", items: [{ name: "Milk", quantity: 1, unit: "gallon" }] }),
      })
    ).json()) as { readonly linkRef: string; readonly url: string };
    expect(shopLink.url).toContain("instacart.com");
    const list = (quantity: number) => fetch(`${emulators.grocery.origin}/idp/v1/products/products_link`, {
      method: "POST", headers: { ...auth, "Idempotency-Key": "vendor-pantry" },
      body: JSON.stringify({ title: "Pantry", line_items: [{ name: "Milk", quantity }] }),
    });
    expect((await list(0)).status).toBe(400);
    const vendorLink = await (await list(2)).json() as { id: string };
    expect(vendorLink).toMatchObject({ item_count: 1, products_link_url: `https://www.instacart.com/store/lists/${vendorLink.id}` });
    expect(await (await list(2)).json()).toMatchObject({ id: vendorLink.id, idempotentReplay: true });
    expect((await list(3)).status).toBe(409);

    const quote = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/quotes`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          pickup: { latitude: 39.96, longitude: -82.99, address: "100 Main St" },
          dropoff: { latitude: 39.98, longitude: -83.01, address: "200 Oak Ave" },
          mobility: "Standard",
        }),
      })
    ).json()) as { readonly quoteRef: string; readonly fareCents: number };
    expect(quote.quoteRef).toContain("quote");
    expect(quote.fareCents).toBeGreaterThan(0);

    const trip = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-emu-trip-query-1" },
        body: JSON.stringify({
          quoteRef: quote.quoteRef,
          pickupTimeMin: 15,
          mobilityClass: "Standard",
          driverNote: "Front porch",
        }),
      })
    ).json()) as { readonly tripRef: string };
    const queriedTrips = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips?idempotencyKey=idem-emu-trip-query-1`, { headers: auth })
    ).json()) as { readonly trips: readonly { readonly tripRef: string }[] };
    expect(queriedTrips.trips.map((t) => t.tripRef)).toEqual([trip.tripRef]);
  });

  test("Wave 2 parity: SEED_PHASE2 hydration, GRACE-PAIR-2026 accept, BlooioSms, verticals, auth/namespace, env, CORS, S3 WORM batch XML", async () => {
    const enc = emulators.graceEnclave.origin;
    const cloud = emulators.graceCloud.origin;
    const defaultToken = emulators.defaultSessionToken;
    const defaultHeaders = { authorization: `Bearer ${defaultToken}`, "content-type": "application/json" };
    const caregiverHeaders = { ...defaultHeaders, "x-grace-actor-role": "PrimaryCaregiver" };
    const agentHeaders = { ...defaultHeaders, "x-grace-actor-role": "ConciergeAgent" };
    const systemHeaders = { ...defaultHeaders, "x-grace-system-secret": "emu-system-actor-secret" };

    expect(emulators.env.LIVEKIT_API_KEY).toBeTruthy();
    expect(emulators.env.LIVEKIT_API_SECRET).toBeTruthy();
    expect(emulators.env.FCM_AUTH_TOKEN).toBeTruthy();
    expect(emulators.env.APNS_AUTH_TOKEN).toBeTruthy();
    expect(emulators.env.FCM_PROJECT_ID).toBeTruthy();
    expect(emulators.env.APNS_BUNDLE_ID).toBeTruthy();
    expect(emulators.env.STRIPE_API_URL).toBe(emulators.stripe.origin);
    expect(emulators.env.STRIPE_API_KEY).toBeTruthy();
    expect(emulators.env.GRACE_ENCLAVE_TOKEN).toBe(defaultToken);
    expect(emulators.env.VITE_ENCLAVE_SESSION_TOKEN).toBe(defaultToken);
    expect(emulators.env.TELNYX_POOL_DID).toBe(SEED_PHASE2.voice.poolDid);
    expect(emulators.seedInfo.phase2?.controls.push).toBe(`${emulators.push.origin}/__control/deliveries`);

    const freshAuditRes = await fetch(`${enc}/api/product/enclave/audit/chain`, { headers: defaultHeaders });
    expect(freshAuditRes.status).toBe(200);
    const freshAudit = (await freshAuditRes.json()) as {
      readonly householdId: string;
      readonly retentionMinDays: number;
      readonly verification: { readonly ok: boolean; readonly count: number };
      readonly records: readonly ChainedAuditRecord[];
    };
    expect(freshAudit.householdId).toBe(SEED_PHASE2.householdId);
    expect(freshAudit.retentionMinDays).toBe(2192);
    expect(freshAudit.verification.ok).toBe(true);
    expect(freshAudit.records.length).toBeGreaterThanOrEqual(2);
    expect(verifyAuditChain(freshAudit.records).ok).toBe(true);

    const inviteGet = await fetch(
      `${enc}/api/product/enclave/companion/pairing/invite?code=${encodeURIComponent(SEED_PHASE2.careCircle.pendingInvite.code)}`,
    );
    expect(inviteGet.status).toBe(200);
    expect(await inviteGet.json()).toMatchObject({
      valid: true,
      status: "valid",
      seniorDisplayName: "Margaret Hill",
      memberId: "elena",
      grants: { call: true, screen: true, help: false, calendar: true, alerts: true },
    });

    const inviteBad = await fetch(`${enc}/api/product/enclave/companion/pairing/invite?code=NO-SUCH-CODE`);
    expect(inviteBad.status).toBe(404);
    expect(await inviteBad.json()).toEqual({ valid: false, status: "invalid" });

    const unauthPairingPost = await fetch(`${enc}/api/product/enclave/companion/pairing`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "lookupInvite", code: SEED_PHASE2.careCircle.pendingInvite.code }),
    });
    expect(unauthPairingPost.status).toBe(401);

    const circleBefore = (await (await fetch(`${enc}/api/product/enclave/circle`, { headers: defaultHeaders })).json()) as {
      readonly members: readonly { readonly memberId: string; readonly status: string }[];
    };
    expect(circleBefore.members.map((m) => m.memberId)).toEqual(expect.arrayContaining(["senior", "susan", "david", "elena"]));

    const elena = async () =>
      ((await (await fetch(`${enc}/api/product/enclave/circle`, { headers: defaultHeaders })).json()) as {
        readonly members: readonly { readonly memberId: string; readonly status: string }[];
      }).members.find((m) => m.memberId === "elena")?.status;
    const acceptWrongCode = await fetch(`${enc}/api/product/enclave/circle`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "accept", memberId: "elena", inviteToken: "NO-SUCH-CODE" }),
    });
    expect(acceptWrongCode.status).toBe(403);
    expect(await acceptWrongCode.json()).toMatchObject({ error: "care_circle_rejected", action: "accept" });
    expect(await elena()).toBe("InvitedMember");

    const acceptSeedInvite = await fetch(`${enc}/api/product/enclave/circle`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "accept", memberId: "elena", inviteToken: SEED_PHASE2.careCircle.pendingInvite.code }),
    });
    expect(acceptSeedInvite.status).toBe(200);
    expect(await elena()).toBe("WaitingForHerYes");
    const letIn = await fetch(`${enc}/api/product/enclave/companion/pairing`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "seniorAnswerJoin", data: { memberId: "elena", yes: true } }),
    });
    expect(letIn.status).toBe(200);
    expect(await elena()).toBe("ActiveMember");
    for (const [body, status] of [
      [{ action: "accept", memberId: "elena", inviteToken: SEED_PHASE2.careCircle.pendingInvite.code }, 403],
      [{ action: "invite", memberId: "nora", name: "Nora", role: "FamilyMember" }, 201],
      [{ action: "accept", memberId: "nora", inviteToken: SEED_PHASE2.careCircle.pendingInvite.code }, 403],
      [{ action: "revoke", memberId: "elena" }, 200],
      [{ action: "accept", memberId: "elena", inviteToken: SEED_PHASE2.careCircle.pendingInvite.code }, 403],
    ] as const) {
      const answered = await fetch(`${enc}/api/product/enclave/circle`, { method: "POST", headers: defaultHeaders, body: JSON.stringify(body) });
      expect(answered.status, JSON.stringify(body)).toBe(status);
    }
    expect(await elena()).toBe("RevokedMember");

    const seededDigest = (await (await fetch(`${enc}/api/product/enclave/companion/digest`, { headers: defaultHeaders })).json()) as {
      readonly seniorName: string;
      readonly data: { readonly seniorName: string; readonly online: boolean; readonly batteryPct: number };
    };
    expect(seededDigest.data.seniorName).toBe("Margaret Hill");
    expect(seededDigest.data.online).toBe(true);
    expect(seededDigest.data.batteryPct).toBe(92);

    const benefitsStillGone = await fetch(`${enc}/api/product/enclave/benefits`, { headers: defaultHeaders });
    expect(benefitsStillGone.status).toBe(404);

    const seededVault = (await (await fetch(`${enc}/api/product/enclave/vault/envelopes`, { headers: caregiverHeaders })).json()) as {
      readonly envelopes: readonly { readonly itemId?: string }[];
    };
    expect(seededVault.envelopes.some((e) => e.itemId === SEED_PHASE2.vault.sealedItemId)).toBe(true);
    const seededRecovery = (await (await fetch(`${enc}/api/product/enclave/vault/recovery`, { headers: caregiverHeaders })).json()) as {
      readonly escrowed: boolean;
    };
    expect(seededRecovery.escrowed).toBe(true);

    const seededDocs = (await (await fetch(`${enc}/api/product/enclave/documents`, { headers: defaultHeaders })).json()) as {
      readonly documents: readonly { readonly documentId: string; readonly quarantineStatus: string }[];
    };
    expect(seededDocs.documents.some((d) => d.documentId === "doc-seed-medicare-card" && d.quarantineStatus === "VerifiedDoc")).toBe(true);

    const blooioRes = await fetch(`${enc}/api/product/enclave/phi/route`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ endpoint: "BlooioSms" }),
    });
    expect(blooioRes.status).toBe(403);
    const blooioJson = (await blooioRes.json()) as { readonly reason: string; readonly auditSeq: number };
    expect(blooioJson.reason).toBe("NonBaaEndpointBlocked");
    expect(blooioJson.auditSeq).toBeGreaterThanOrEqual(3);

    const setUpRideVendorRes = await fetch(`${enc}/api/product/enclave/concierge/rides`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "setUpRideVendor", provider: "UberHealth" }),
    });
    expect(setUpRideVendorRes.status).toBe(200);
    const configureRidesRes = await fetch(`${enc}/api/product/enclave/concierge/rides`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "configureRides", fareCapCents: 6000, askEveryTime: false, mobility: "Standard", riderPhone: "MobilePhone" }),
    });
    expect(configureRidesRes.status).toBe(200);
    const emptyDriverNoteRes = await fetch(`${enc}/api/product/enclave/concierge/rides`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({
        action: "prepareRide",
        id: "ride-empty-note",
        purpose: "Errand",
        destination: "Oakridge Library",
        calendarRef: "",
        whenMode: "Now",
        whenMin: 600,
        travelMin: 15,
        returnMode: "NoReturn",
        returnAtMin: 0,
        driverNote: "",
      }),
    });
    expect(emptyDriverNoteRes.status).toBe(200);

    const emptyInvoiceRes = await fetch(`${enc}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "completeService", jobId: SEED_PHASE2.homeServices.jobId, invoiceRef: "" }),
    });
    expect(emptyInvoiceRes.status).toBe(200);

    const missingSourceQuoteCall = await fetch(`${enc}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: agentHeaders,
      body: JSON.stringify({ action: "placeVendorQuoteCall", jobId: "j1", proId: "p1", poolDid: "+15135550194", destinationRef: "+15135550122" }),
    });
    expect(missingSourceQuoteCall.status).toBe(400);

    const drugLookup = (await (
      await fetch(`${enc}/api/product/enclave/concierge/medications`, {
        method: "POST",
        headers: defaultHeaders,
        body: JSON.stringify({ action: "lookupDrugInfo", queryRxCui: "11289" }),
      })
    ).json()) as { readonly label: { readonly genericName: string; readonly labelSummary: string; readonly storageGuidance: string } };
    expect(drugLookup.label.genericName.toLowerCase()).toContain("warfarin");
    expect(drugLookup.label.labelSummary.length).toBeGreaterThan(5);
    expect(drugLookup.label.storageGuidance.length).toBeGreaterThan(5);

    const placesPayload = JSON.stringify({ action: "searchGooglePlaces", jobId: SEED_PHASE2.homeServices.jobId, categoryQuery: "plumber" });
    const placesResponse = await fetch(`${enc}/api/product/enclave/concierge/home-services`, { method: "POST", headers: agentHeaders, body: placesPayload });
    const placesRes = (await placesResponse.json()) as {
      readonly candidates: readonly { readonly vendorId: string; readonly displayName: string; readonly category: string; readonly ratingTenths: number }[];
    };
    expect(placesRes.candidates.length).toBeGreaterThanOrEqual(2);
    expect(typeof placesRes.candidates[0]?.vendorId).toBe("string");
    expect(typeof placesRes.candidates[0]?.displayName).toBe("string");
    expect(typeof placesRes.candidates[0]?.ratingTenths).toBe("number");

    const billGet = (await (await fetch(`${enc}/api/product/enclave/concierge/bill-pay`, { headers: defaultHeaders })).json()) as {
      readonly rollingAvgCents: number;
      readonly state: { readonly rollingAvgCents: number };
    };
    expect(billGet.rollingAvgCents).toBe(14250);
    expect(billGet.state.rollingAvgCents).toBe(14250);

    const billDispatch = (await (
      await fetch(`${enc}/api/product/enclave/concierge/bill-pay`, {
        method: "POST",
        headers: defaultHeaders,
        body: JSON.stringify({ action: "dispatchPayment" }),
      })
    ).json()) as { readonly paymentRef: string; readonly receipt: { readonly paymentRef: string } };
    expect(billDispatch.paymentRef).toMatch(/^cb-portal-/);
    expect(billDispatch.receipt.paymentRef).toBe(billDispatch.paymentRef);

    const billPay = async (ns: string, role: string, body: Record<string, unknown>) =>
      fetch(`${enc}/api/product/enclave/concierge/bill-pay`, {
        method: "POST",
        headers: { ...defaultHeaders, [NAMESPACE_HEADER]: ns, "x-grace-actor-role": role },
        body: JSON.stringify(body),
      });
    const paymentsHeld = async (ns: string) =>
      ((await (await fetch(`${emulators.checkbookPlaid.origin}/v3/payments`, {
        headers: { authorization: "Bearer emu-checkbook-key", [NAMESPACE_HEADER]: ns },
      })).json()) as { readonly payments: readonly unknown[] }).payments.length;
    const websiteBill = { action: "evaluateBill", payeeRef: "Pacific Power", amountCents: 19500, payeeVerified: true, portalSupported: true, preferDigitalCheck: false, fundingTokenRef: "fund-1" };
    const paidOnce = await paymentsHeld("default");
    for (const body of [{ action: "dispatchPayment" }, websiteBill, { action: "dispatchPayment" }]) {
      expect((await billPay("default", "SeniorOwner", body)).status).toBe(409);
    }
    expect(await paymentsHeld("default")).toBe(paidOnce);

    const beforeFamilyTap = await paymentsHeld("bill-family");
    const familyTap = await billPay("bill-family", "PrimaryCaregiver", { action: "dispatchPayment" });
    expect(familyTap.status).toBe(403);
    expect(await familyTap.json()).toMatchObject({ error: "concierge_bill_pay_denied", action: "dispatchPayment" });
    expect(await paymentsHeld("bill-family")).toBe(beforeFamilyTap);
    expect((await billPay("bill-family", "SeniorOwner", { action: "dispatchPayment" })).status).toBe(200);
    expect(await paymentsHeld("bill-family")).toBe(beforeFamilyTap + 1);

    const callingEnclave = await createGraceEnclaveEmulator({
      graceCloudOrigin: cloud,
      livekitOrigin: emulators.livekit.origin,
      videoCallingEnabled: true,
    });
    try {
      expect(
        (
          await fetch(`${callingEnclave.origin}/api/product/enclave/circle`, {
            method: "POST",
            headers: caregiverHeaders,
            body: JSON.stringify({ action: "setVideoCallingEnabled", on: true }),
          })
        ).status,
      ).toBe(200);
      const placeCallRes = (await (
        await fetch(`${callingEnclave.origin}/api/product/enclave/calling`, {
          method: "POST",
          headers: defaultHeaders,
          body: JSON.stringify({ event: { type: "placeCall", callee: "susan", wantsScreen: false } }),
        })
      ).json()) as { readonly livekit: { readonly roomName: string; readonly token: string } };
      const lkRoomsRes = (await (
        await fetch(`${emulators.livekit.origin}/twirp/livekit.RoomService/ListRooms`, {
          method: "POST",
          headers: { authorization: `Bearer ${placeCallRes.livekit.token}`, "content-type": "application/json" },
          body: "{}",
        })
      ).json()) as { readonly rooms: readonly { readonly name: string }[] };
      expect(lkRoomsRes.rooms.some((r) => r.name === placeCallRes.livekit.roomName)).toBe(true);
    } finally {
      await callingEnclave.stop();
    }

    const voiceDial = (await (
      await fetch(`${enc}/api/product/enclave/concierge/voice`, {
        method: "POST",
        headers: agentHeaders,
        body: JSON.stringify({ action: "dial", poolDid: "+15135550194", destinationRef: "+15135550155", brandedReason: "Appointment check" }),
      })
    ).json()) as { readonly callRef: string };
    expect(voiceDial.callRef).toMatch(/^v3_telnyx_call_/);
    const telnyxCall = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(voiceDial.callRef)}`, {
      headers: { authorization: "Bearer emu-telnyx-baa-key" },
    });
    expect(telnyxCall.status).toBe(200);

    const grocerySubmit = (await (
      await fetch(`${enc}/api/product/enclave/concierge/grocery`, {
        method: "POST",
        headers: defaultHeaders,
        body: JSON.stringify({ action: "submitGroceryCart", id: SEED_PHASE2.grocery.cartId, deliveryAddress: SEED_PHASE2.grocery.deliveryAddress, itemSkus: ["sku-milk-2pct"] }),
      })
    ).json()) as { readonly orderRef: string };
    expect(grocerySubmit.orderRef).toMatch(/^groc-ord-/);

    const downHeaders = { ...defaultHeaders, [NAMESPACE_HEADER]: "vendor-down" };
    const askDown = async (vertical: string, headers: Record<string, string>, body: Record<string, unknown>) =>
      fetch(`${enc}/api/product/enclave/concierge/${vertical}`, { method: "POST", headers, body: JSON.stringify(body) });
    const stateDown = async (vertical: string) =>
      (await (await fetch(`${enc}/api/product/enclave/concierge/${vertical}`, { headers: downHeaders })).json()) as Record<string, Record<string, unknown>>;
    const cart = { action: "submitGroceryCart", id: "cart-down", deliveryAddress: "1 Main Street", itemSkus: ["sku-milk-2pct"] };
    const paymentsBefore = await paymentsHeld("vendor-down");
    for (const { vertical, origin, path, body, kept } of [
      { vertical: "bill-pay", origin: emulators.checkbookPlaid.origin, path: "/v3/payment/portal", body: { action: "dispatchPayment" }, kept: "payments" },
      { vertical: "grocery", origin: emulators.grocery.origin, path: "/v1/orders", body: cart, kept: "orders" },
    ]) {
      const control = createEmulatorControlClient(origin, "vendor-down");
      const before = (await stateDown(vertical)).state?.[kept];
      await control.armFault({ method: "POST", path, status: 422, remaining: 1 });
      const refused = await askDown(vertical, downHeaders, body);
      expect(refused.status, vertical).toBe(503);
      expect(await refused.json()).toMatchObject({ error: "concierge_provider_error" });
      await control.armFault({ method: "POST", path, status: 503, remaining: 1 });
      const unanswered = await askDown(vertical, downHeaders, body);
      expect(unanswered.status, vertical).toBe(202);
      expect(await unanswered.json()).toMatchObject({ status: "uncertain_pending", pending: true, reconciliationRequired: true });
      expect((await stateDown(vertical)).state?.[kept]).toEqual(before);
    }
    expect((await askDown("bill-pay", downHeaders, websiteBill)).status).toBe(409);
    expect((await askDown("bill-pay", downHeaders, { action: "dispatchPayment" })).status).toBe(202);
    expect(await paymentsHeld("vendor-down")).toBe(paymentsBefore);

    const callBefore = await stateDown("voice");
    for (const status of [422, 503]) {
      await createEmulatorControlClient(emulators.telnyx.origin, "vendor-down").armFault({ method: "POST", path: "/v2/calls", status, remaining: 1 });
      const notCalled = await askDown("voice", { ...downHeaders, "x-grace-actor-role": "ConciergeAgent" }, {
        action: "dial", poolDid: "+15135550194", destinationRef: "+15135550155", brandedReason: "Appointment check",
      });
      expect(notCalled.status).toBe(503);
      expect(await notCalled.json()).toMatchObject({ error: "outbound_voice_provider_error" });
    }
    expect(await stateDown("voice")).toEqual(callBefore);

    const zone2Push = await fetch(`${enc}/api/product/enclave/zone2/dispatch`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({
        vendor: "ApnsFcmVendor",
        payload: { eventId: "evt-z2-1", category: "call" },
        pushPlatform: "fcm",
        pushToken: "fcm-token-z2-1",
      }),
    });
    expect(zone2Push.status).toBe(200);
    const pushDeliveries = (await (await fetch(`${emulators.push.origin}/__control/deliveries`)).json()) as {
      readonly fcmDeliveries: readonly { readonly target: string }[];
    };
    expect(pushDeliveries.fcmDeliveries.some((d) => d.target === "fcm-token-z2-1")).toBe(true);

    const dualCookieHealth = await fetch(`${enc}/api/product/enclave/health`, {
      headers: { cookie: `__Host-eliza-session=${defaultToken}; eliza-session=stale-ignored-token` },
    });
    expect(dualCookieHealth.status).toBe(200);

    const badAuthFailClosed = await fetch(`${enc}/api/product/enclave/health`, {
      headers: { authorization: "Basic invalid", cookie: `__Host-eliza-session=${defaultToken}` },
    });
    expect(badAuthFailClosed.status).toBe(401);

    const corsRes = await fetch(`${enc}/api/product/enclave/health`, {
      method: "OPTIONS",
      headers: { origin: "https://app.graceforseniors.com" },
    });
    const allowHeaders = corsRes.headers.get("access-control-allow-headers") ?? "";
    expect(allowHeaders).toContain("X-Grace-Request-Id");
    expect(allowHeaders).toContain("X-Grace-Carrier-Secret");
    expect(allowHeaders).toContain("X-Grace-Household-Id");
    expect(allowHeaders).toContain("X-Vibestack-Namespace");
    expect(allowHeaders).not.toContain("X-Grace-System-");

    const forbiddenActorExpanded = await fetch(`${enc}/api/product/enclave/wellness`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "setQuietHours", active: true, by: "B2bProgramAdmin" }),
    });
    expect(forbiddenActorExpanded.status).toBe(403);

    const wellnessRbacDeny = await fetch(`${enc}/api/product/enclave/wellness`, {
      method: "POST",
      headers: defaultHeaders,
      body: JSON.stringify({ action: "offerCheckIn" }),
    });
    expect(wellnessRbacDeny.status).toBe(403);

    const b2bNotEnrolled = await fetch(`${enc}/api/product/enclave/compliance/b2b-questionnaire?questionnaireId=q-1`, {
      headers: defaultHeaders,
    });
    expect(b2bNotEnrolled.status).toBe(403);
    expect(await b2bNotEnrolled.json()).toMatchObject({ error: "b2b_questionnaire_export_rejected", b2bEnrolled: false });

    const earlyRecoveryComplete = await fetch(`${enc}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({
        action: "complete",
        executorShare: { index: 1, bytesHex: "1122", commitmentHex: "a".repeat(64) },
        enclaveShare: { index: 2, bytesHex: "3344", commitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex },
      }),
    });
    expect(earlyRecoveryComplete.status).toBe(403);

    const nsName = "ns-w2-isolation";
    const nsHealth = await fetch(`${enc}/api/product/enclave/health`, {
      headers: { authorization: `Bearer ${defaultToken}`, "x-vibestack-namespace": nsName },
    });
    expect(nsHealth.status).toBe(200);
    expect(await nsHealth.json()).toMatchObject({ householdId: SEED_PHASE2.householdId });

    const cloudEnclaveBlocked = await fetch(`${cloud}/api/product/enclave/health`, { headers: defaultHeaders });
    expect(cloudEnclaveBlocked.status).toBe(403);
    expect(await cloudEnclaveBlocked.json()).toEqual({ error: "enclave_route_not_served_here" });

    const unsignedWebhook = await fetch(`${cloud}/api/v1/billing/webhooks/stripe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "checkout.session.completed" }),
    });
    expect(unsignedWebhook.status).toBe(400);

    const unauthPlans = await fetch(`${cloud}/api/v1/subscriptions/plans`);
    expect(unauthPlans.status).toBe(401);

    const batchDeleteUrl = new URL(`/${SEED_PHASE2.kmsS3.s3PhiBucket}?delete`, emulators.awsKmsS3.origin);
    const batchDeleteXml = `<Delete><Object><Key>${SEED_PHASE2.kmsS3.seededWormAuditKey}</Key></Object></Delete>`;
    const batchDeleteRes = await fetch(batchDeleteUrl, {
      method: "POST",
      headers: signAwsSigV4Headers({
        method: "POST",
        url: batchDeleteUrl,
        service: "s3",
        body: batchDeleteXml,
        extraHeaders: { "content-type": "application/xml" },
      }),
      body: batchDeleteXml,
    });
    expect(batchDeleteRes.status).toBe(200);
    const batchDeleteText = await batchDeleteRes.text();
    expect(batchDeleteText).toContain(`<Error><Key>${SEED_PHASE2.kmsS3.seededWormAuditKey}</Key><Code>AccessDenied</Code>`);
    expect(batchDeleteText).not.toContain(`<Deleted><Key>${SEED_PHASE2.kmsS3.seededWormAuditKey}</Key></Deleted>`);

    const systemSetChannel = await fetch(`${enc}/api/product/enclave/compliance/b2b-questionnaire`, {
      method: "POST",
      headers: systemHeaders,
      body: JSON.stringify({ action: "setChannel", channel: "B2bClinicianProgram" }),
    });
    expect(systemSetChannel.status).toBe(200);

    const b2bGetOk = await fetch(`${enc}/api/product/enclave/compliance/b2b-questionnaire?questionnaireId=q-raw-1`, {
      headers: defaultHeaders,
    });
    expect(b2bGetOk.status).toBe(200);
  });
});
