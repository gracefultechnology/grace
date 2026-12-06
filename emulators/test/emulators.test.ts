// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/network.md, "Story: Join the network I choose"; spec/app/mailboxes.md, "Story: See all my email in one place"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Schema } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createEmulatorControlClient, createWavFixture, NAMESPACE_HEADER } from "vibestack/emulate";
import {
  armRedisCommandFault,
  computeStripeSignatureHeader,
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
    expect(preflight.headers.get("access-control-expose-headers")).toContain("ETag");
    expect(preflight.headers.get("access-control-expose-headers")).toContain("X-Eliza-Admission");

    const health = (await (await fetch(`${base}/api/health`, { headers: ns })).json()) as { readonly ok: boolean; readonly status: string };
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
    const wsErr = JSON.parse((await wsRoundTrip(speechExhausted.wsUrl, JSON.stringify({ t: "hello", token: speechExhausted.token }), 1))[0] ?? "{}") as {
      readonly t: string;
      readonly code: string;
      readonly reason: string;
    };
    expect(wsErr).toMatchObject({ t: "error", code: "allowance_exhausted", reason: "allowance_exhausted" });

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

  test("makeConciergeProvidersHttpLayer(emulators.env) drives all 6 Phase 2 provider emulators end-to-end", async () => {
    const conciergeDist = pathToFileURL(path.resolve(import.meta.dirname, "../../packages/concierge/dist/src/index.js")).href;
    const concierge = (await import(conciergeDist)) as {
      readonly makeConciergeProvidersHttpLayer: (env: Readonly<Record<string, string>>) => unknown;
      readonly RideDispatchProvider: unknown;
      readonly GroceryMerchantProvider: unknown;
      readonly BillPayProvider: unknown;
      readonly DrugLookupProvider: unknown;
      readonly PlaceSearchProvider: unknown;
      readonly OutboundVoiceProvider: unknown;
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
        const rides = (yield* (concierge.RideDispatchProvider as never)) as {
          readonly dispatchTrip: (req: unknown) => Effect.Effect<{ readonly tripRef: string }, unknown>;
          readonly cancelTrip: (ref: string) => Effect.Effect<{ readonly cancelled: true }, unknown>;
        };
        const grocery = (yield* (concierge.GroceryMerchantProvider as never)) as {
          readonly submitCart: (req: unknown) => Effect.Effect<{ readonly orderRef: string }, unknown>;
        };
        const bills = (yield* (concierge.BillPayProvider as never)) as {
          readonly dispatchPortalPayment: (req: unknown) => Effect.Effect<{ readonly paymentRef: string }, unknown>;
          readonly dispatchCheckbookCheck: (req: unknown) => Effect.Effect<{ readonly paymentRef: string }, unknown>;
          readonly fetchRollingAverageCents: (hh: string) => Effect.Effect<number, unknown>;
        };
        const drugs = (yield* (concierge.DrugLookupProvider as never)) as {
          readonly lookupByRxcui: (rxcui: string) => Effect.Effect<{ readonly genericName: string }, unknown>;
        };
        const places = (yield* (concierge.PlaceSearchProvider as never)) as {
          readonly searchCategory: (q: string) => Effect.Effect<readonly { readonly vendorId: string }[], unknown>;
        };
        const voice = (yield* (concierge.OutboundVoiceProvider as never)) as {
          readonly dialFromSharedPool: (req: unknown) => Effect.Effect<{ readonly callRef: string }, unknown>;
          readonly playDisclosure: (ref: string, text: string) => Effect.Effect<{ readonly disclosed: true }, unknown>;
          readonly setHoldMonitor: (ref: string, active: boolean) => Effect.Effect<{ readonly holdMonitorActive: boolean }, unknown>;
          readonly bridgeConference: (ref: string, peer: string) => Effect.Effect<{ readonly bridged: true }, unknown>;
          readonly hangup: (ref: string) => Effect.Effect<{ readonly ended: true }, unknown>;
        };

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
    expect(result.plumbers.length).toBeGreaterThanOrEqual(2);
    expect(result.emptyPlaces).toEqual([]);
    expect(result.call.callRef).toMatch(/^v3_telnyx_call_/);
    expect(result.disclosed.disclosed).toBe(true);
    expect(result.held.holdMonitorActive).toBe(true);
    expect(result.bridged.bridged).toBe(true);
    expect(result.ended.ended).toBe(true);
  });

  test("Telnyx, LiveKit JWT/Twirp/WS relay, AWS KMS/S3 WORM lock, and Grace Cloud Enclave enforce full Zone-1 contracts and H-DEK crypto-shred", async () => {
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

    const livekitWsUrl = `${emulators.livekit.origin.replace(/^http/, "ws")}/rtc?access_token=${encodeURIComponent(tokenRes.token)}`;
    const lkMessages = await wsRoundTrip(livekitWsUrl, JSON.stringify({ type: "offer", sdp: "v=0" }), 2);
    expect(JSON.parse(lkMessages[0] ?? "{}")).toMatchObject({ type: "join", participant: { identity: "margaret" } });
    expect(JSON.parse(lkMessages[1] ?? "{}")).toMatchObject({ type: "ack", receivedType: "offer" });

    const webhookRes = (await (
      await fetch(`${emulators.telnyx.origin}/__control/inbound-webhook`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetUrl: `${emulators.graceEnclave.origin}/api/product/enclave/concierge/voice/carrier`,
          payload: { action: "inbound", householdId: "hh-carrier-test" },
        }),
      })
    ).json()) as { readonly ok: boolean; readonly status: number; readonly body: { readonly rejected: boolean } };
    expect(webhookRes.ok).toBe(true);
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.rejected).toBe(true);

    const s3List = (await (
      await fetch(`${emulators.awsKmsS3.origin}/${SEED_PHASE2.kmsS3.s3PhiBucket}?prefix=audit/`)
    ).json()) as { readonly contents: readonly { readonly key: string; readonly lockMode?: string }[] };
    expect(s3List.contents.some((obj) => obj.key === SEED_PHASE2.kmsS3.seededWormAuditKey && obj.lockMode === "COMPLIANCE")).toBe(true);
    const wormDeleteDenied = await fetch(
      `${emulators.awsKmsS3.origin}/${SEED_PHASE2.kmsS3.s3PhiBucket}/${SEED_PHASE2.kmsS3.seededWormAuditKey}`,
      { method: "DELETE" },
    );
    expect(wormDeleteDenied.status).toBe(403);

    const cloud = emulators.graceCloud.origin;
    const unauthUserRes = await fetch(`${cloud}/api/v1/user`);
    expect(unauthUserRes.status).toBe(401);
    expect(await unauthUserRes.json()).toMatchObject({
      error: "authentication_required",
      errorDescription: "Sign in required.",
      retryable: false,
    });

    await fetch(`${cloud}/api/auth/email/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "margaret@example.invalid" }),
    });
    const inbox = (await (await fetch(`${cloud}/api/test/inbox/margaret%40example.invalid`)).json()) as { readonly codes: readonly string[] };
    const session = (await (
      await fetch(`${cloud}/api/auth/email/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "margaret@example.invalid", code: inbox.codes[0] }),
      })
    ).json()) as { readonly token: string; readonly accountId: string };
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
    expect(await liveness.json()).toMatchObject({ status: "ok", zone: "zone-1-hipaa-phi-enclave" });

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
    });

    const emergencyGone = await fetch(`${enc}/api/product/enclave/emergency/sos`, {
      method: "POST",
      headers: enclaveAuth,
      body: "{}",
    });
    expect(emergencyGone.status).toBe(404);

    const lookupSeedInvite = (await (
      await fetch(`${enc}/api/product/enclave/companion/pairing`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "lookupInvite", code: SEED_PHASE2.careCircle.pendingInvite.code }),
      })
    ).json()) as { readonly code: string; readonly firstName: string; readonly householdId: string; readonly grants: { readonly call: boolean } };
    expect(lookupSeedInvite.code).toBe(SEED_PHASE2.careCircle.pendingInvite.code);
    expect(lookupSeedInvite.firstName).toBe("Elena");
    expect(lookupSeedInvite.grants.call).toBe(true);

    const circleGet = (await (await fetch(`${enc}/api/product/enclave/circle`, { headers: enclaveAuth })).json()) as {
      readonly carePlan: string;
      readonly vaultMode: string;
      readonly members: readonly { readonly memberId: string }[];
    };
    expect(circleGet.carePlan).toBe("Collaborative");
    expect(circleGet.vaultMode).toBe("SeniorFull");
    expect(circleGet.members.some((m) => m.memberId === "susan")).toBe(true);

    const changePlanRes = await fetch(`${enc}/api/product/enclave/circle`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "changeCarePlan", targetPlan: "Independent" }),
    });
    expect(changePlanRes.status).toBe(200);
    const inviteRes = await fetch(`${enc}/api/product/enclave/circle`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "invite", memberId: "carol", name: "Carol Hill", role: "FamilyMember" }),
    });
    expect(inviteRes.status).toBe(201);
    const inviteBody = (await inviteRes.json()) as { readonly memberId: string; readonly inviteToken: string };
    expect(inviteBody.inviteToken).toMatch(/^inv_/);
    const acceptRes = await fetch(`${enc}/api/product/enclave/circle`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "accept", memberId: "carol", inviteToken: inviteBody.inviteToken }),
    });
    expect(acceptRes.status).toBe(200);

    const circleHazard = (await (
      await fetch(`${enc}/api/product/enclave/circle`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "reportHomeHazard", kind: "GasSmell" }),
      })
    ).json()) as { readonly state: { readonly homeHazard: { readonly kind: string } }; readonly auditSeq: number };
    expect(circleHazard.state.homeHazard.kind).toBe("GasSmell");
    expect(circleHazard.auditSeq).toBeGreaterThan(0);

    const phiBlooio = await fetch(`${enc}/api/product/enclave/phi/route`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ endpoint: "BlooioSms" }),
    });
    expect(phiBlooio.status).toBe(403);
    expect(await phiBlooio.json()).toMatchObject({ admitted: false, error: "phi_route_denied", reason: "NonBaaEndpoint" });
    const phiAllowed = await fetch(`${enc}/api/product/enclave/phi/route`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ endpoint: "AwsRdsPostgres" }),
    });
    expect(phiAllowed.status).toBe(200);
    expect(await phiAllowed.json()).toMatchObject({ admitted: true, endpoint: "AwsRdsPostgres" });

    const z2Blocked = await fetch(`${enc}/api/product/enclave/zone2/dispatch`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ vendor: "StripeVendor", payload: { householdId: "hh-1", planCode: "plus", diagnosis: "hypertension" } }),
    });
    expect(z2Blocked.status).toBe(422);
    const z2Clean = await fetch(`${enc}/api/product/enclave/zone2/dispatch`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ vendor: "StripeVendor", payload: { householdId: "hh-1", planCode: "plus_monthly" } }),
    });
    expect(z2Clean.status).toBe(200);
    expect(await z2Clean.json()).toMatchObject({ dispatched: true, decision: "DispatchedClean" });

    const callingRes = await fetch(`${enc}/api/product/enclave/calling`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ event: { type: "ringFromPhone", who: "susan", wantsScreen: false, privateContext: "" } }),
    });
    expect(callingRes.status).toBe(200);
    const sfuDenied = await fetch(`${enc}/api/product/enclave/calling`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "sfuJoined", who: "susan" }),
    });
    expect(sfuDenied.status).toBe(403);

    const benefitsGet = (await (await fetch(`${enc}/api/product/enclave/benefits`, { headers: enclaveAuth })).json()) as {
      readonly connected: boolean;
      readonly activeCases: number;
    };
    expect(benefitsGet.connected).toBe(true);
    expect(benefitsGet.activeCases).toBeGreaterThanOrEqual(1);
    const benefitsPost = (await (
      await fetch(`${enc}/api/product/enclave/benefits`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "prepareCase", caseId: "case-1", programId: "liheap" }),
      })
    ).json()) as { readonly connected: boolean; readonly activeCases: number };
    expect(benefitsPost.connected).toBe(true);
    expect(benefitsPost.activeCases).toBe(benefitsGet.activeCases + 1);

    const docPlaintextRejected = await fetch(`${enc}/api/product/enclave/documents`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ documentId: "doc-bad", password: "secret", ciphertextHex: "deadbeef" }),
    });
    expect(docPlaintextRejected.status).toBe(400);
    const docIngest = await fetch(`${enc}/api/product/enclave/documents`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({
        documentId: "doc-rx-1",
        docCategory: "MedicationSchedule",
        visibilityScope: "SeniorAndCaregiver",
        ciphertextHex: "deadbeefcafebabe",
      }),
    });
    expect(docIngest.status).toBe(201);
    const docVerify = await fetch(`${enc}/api/product/enclave/documents`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "verify", documentId: "doc-rx-1", allowAgentContext: true, allowExternalCall: true }),
    });
    expect(docVerify.status).toBe(200);
    const docUpdateScopes = (await (
      await fetch(`${enc}/api/product/enclave/documents`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "updateScopes", documentId: "doc-rx-1", visibilityScope: "CaregiverOnly", allowAgentContext: false }),
      })
    ).json()) as { readonly externalCallShareable: boolean; readonly visibilityScope: string };
    expect(docUpdateScopes.visibilityScope).toBe("CaregiverOnly");
    expect(docUpdateScopes.externalCallShareable).toBe(true);
    const docDeleteMissingParam = await fetch(`${enc}/api/product/enclave/documents`, { method: "DELETE", headers: enclaveAuth });
    expect(docDeleteMissingParam.status).toBe(400);
    const docDeleteNotFound = await fetch(`${enc}/api/product/enclave/documents?documentId=missing`, { method: "DELETE", headers: enclaveAuth });
    expect(docDeleteNotFound.status).toBe(404);
    const docDeleteOk = await fetch(`${enc}/api/product/enclave/documents?documentId=doc-rx-1`, { method: "DELETE", headers: enclaveAuth });
    expect(docDeleteOk.status).toBe(200);

    const vaultBadKey = await fetch(`${enc}/api/product/enclave/vault/envelopes`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ itemId: "item-bad", plaintext: "my-secret" }),
    });
    expect(vaultBadKey.status).toBe(400);
    const vaultEpochConflict = await fetch(`${enc}/api/product/enclave/vault/envelopes`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({
        itemId: "item-stale",
        origin: "bank.example",
        epoch: 99,
        dekIvHex: "0102030405060708090a0b0c",
        wrappedDekHex: "aa".repeat(32),
        wrappedDekTagHex: "bb".repeat(16),
        itemIvHex: "0102030405060708090a0b0c",
        ciphertextHex: "deadbeef",
        authTagHex: "cc".repeat(16),
      }),
    });
    expect(vaultEpochConflict.status).toBe(409);
    const vaultStored = await fetch(`${enc}/api/product/enclave/vault/envelopes`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({
        itemId: "item-bank",
        origin: "bank.example",
        epoch: 1,
        dekIvHex: "0102030405060708090a0b0c",
        wrappedDekHex: "aa".repeat(32),
        wrappedDekTagHex: "bb".repeat(16),
        itemIvHex: "0102030405060708090a0b0c",
        ciphertextHex: "deadbeef",
        authTagHex: "cc".repeat(16),
      }),
    });
    expect(vaultStored.status).toBe(201);

    const execCommit = "a".repeat(64);
    const initRec = await fetch(`${enc}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "initiate", executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit } }),
    });
    expect(initRec.status).toBe(200);
    const vetoRec = await fetch(`${enc}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "veto" }),
    });
    expect(vetoRec.status).toBe(200);
    await fetch(`${enc}/api/product/enclave/vault/recovery`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ action: "initiate", executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit } }),
    });
    await fetch(`${enc}/__control/advance-recovery`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ householdId: session.accountId, hours: 72 }),
    });
    const completeRec = (await (
      await fetch(`${enc}/api/product/enclave/vault/recovery`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({
          action: "complete",
          executorShare: { index: 1, bytesHex: "11223344", commitmentHex: execCommit },
          enclaveShare: { index: 2, bytesHex: "55667788", commitmentHex: SEED_PHASE2.vault.enclaveShareCommitmentHex },
        }),
      })
    ).json()) as { readonly recoveryPhase: string; readonly recoveredKekFingerprintHex: string };
    expect(completeRec.recoveryPhase).toBe("RecoveryCompleted");
    expect(completeRec.recoveredKekFingerprintHex).toMatch(/^[0-9a-f]{64}$/);

    const voiceGet = (await (await fetch(`${enc}/api/product/enclave/concierge/voice`, { headers: enclaveAuth })).json()) as {
      readonly currentCall: { readonly phase: string };
      readonly history: readonly unknown[];
    };
    expect(voiceGet.currentCall.phase).toBe("CallIdle");
    expect(voiceGet.history.length).toBeGreaterThanOrEqual(1);

    const ridesRes = (await (
      await fetch(`${enc}/api/product/enclave/concierge/rides`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "bookRide", id: SEED_PHASE2.rides.enclaveRideId, provider: "UberHealth" }),
      })
    ).json()) as { readonly vertical: string; readonly glance: { readonly activeCount: number }; readonly result: { readonly tripRef?: string } };
    expect(ridesRes.vertical).toBe("rides");
    expect(ridesRes.glance.activeCount).toBeGreaterThanOrEqual(1);
    expect(ridesRes.result.tripRef).toMatch(/^uber-trip-/);

    const placesVertical = (await (
      await fetch(`${enc}/api/product/enclave/concierge/home-services`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "searchGooglePlaces", jobId: SEED_PHASE2.homeServices.jobId, categoryQuery: "plumber" }),
      })
    ).json()) as { readonly candidates: readonly unknown[]; readonly glance: { readonly openJobCount: number } };
    expect(placesVertical.candidates.length).toBeGreaterThanOrEqual(2);
    expect(placesVertical.glance.openJobCount).toBeGreaterThanOrEqual(1);

    const digestGet = (await (await fetch(`${enc}/api/product/enclave/companion/digest`, { headers: enclaveAuth })).json()) as {
      readonly seniorName: string;
      readonly online: boolean;
      readonly batteryPct: number;
    };
    expect(digestGet.seniorName).toBe("Margaret Hill");
    expect(digestGet.online).toBe(true);
    expect(digestGet.batteryPct).toBe(92);

    const mediaPost = (await (
      await fetch(`${enc}/api/product/enclave/companion/media`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "sendPhotoOrClip", data: { id: "media-42", kind: "photo", tabletReported: true } }),
      })
    ).json()) as { readonly id: string; readonly tabletReported: boolean };
    expect(mediaPost.id).toBe("media-42");
    expect(mediaPost.tabletReported).toBe(true);

    const auditPost = await fetch(`${enc}/api/product/enclave/audit`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ category: "Phi", resultKind: "AllowAudit", actionCode: "test.seal", sealBatch: true }),
    });
    expect(auditPost.status).toBe(201);

    await fetch(`${emulators.awsKmsS3.origin}/grace-phi-enclave/households/${encodeURIComponent(session.accountId)}/note.bin`, {
      method: "PUT",
      body: "encrypted-phi",
    });
    const wrongConfirmShred = await fetch(`${enc}/api/product/enclave/privacy/shred`, {
      method: "POST",
      headers: enclaveAuth,
      body: JSON.stringify({ confirmHouseholdId: "wrong-household" }),
    });
    expect(wrongConfirmShred.status).toBe(403);

    const shredRes = (await (
      await fetch(`${enc}/api/product/enclave/privacy/shred`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ confirmHouseholdId: session.accountId }),
      })
    ).json()) as {
      readonly hdekStatus: string;
      readonly activePhiStored: boolean;
      readonly backupsRecoverable: boolean;
      readonly identityMapPurged: boolean;
      readonly wormRetentionDays: number;
      readonly wormAuditPreserved: boolean;
      readonly externalShred: { readonly kmsScheduledDeletion: boolean; readonly s3ObjectsPurged: boolean };
      readonly auditRecord: { readonly seq: number; readonly entryHashHex: string };
    };
    expect(shredRes.hdekStatus).toBe("HdekDestroyed");
    expect(shredRes.activePhiStored).toBe(false);
    expect(shredRes.backupsRecoverable).toBe(false);
    expect(shredRes.identityMapPurged).toBe(true);
    expect(shredRes.wormRetentionDays).toBeGreaterThanOrEqual(2190);
    expect(shredRes.wormAuditPreserved).toBe(true);
    expect(shredRes.externalShred.kmsScheduledDeletion).toBe(true);
    expect(shredRes.externalShred.s3ObjectsPurged).toBe(true);
    expect(shredRes.auditRecord.entryHashHex).toMatch(/^[0-9a-f]{64}$/);

    const afterShred = await fetch(`${enc}/api/product/enclave/circle`, { headers: enclaveAuth });
    expect(afterShred.status).toBe(403);

    const auditChain = (await (
      await fetch(`${enc}/api/product/enclave/audit/chain`, { headers: enclaveAuth })
    ).json()) as {
      readonly verification: { readonly ok: boolean; readonly count: number; readonly merkleRootHex: string };
      readonly retentionMinDays: number;
      readonly records: readonly { readonly seq: number; readonly entryHashHex: string }[];
    };
    expect(auditChain.verification.ok).toBe(true);
    expect(auditChain.retentionMinDays).toBeGreaterThanOrEqual(2190);
    expect(auditChain.records.length).toBeGreaterThanOrEqual(10);

    const auditPaged = (await (
      await fetch(`${enc}/api/product/enclave/audit/chain?afterSeq=2&limit=3`, { headers: enclaveAuth })
    ).json()) as {
      readonly verification: { readonly ok: boolean; readonly count: number };
      readonly records: readonly { readonly seq: number }[];
      readonly page: { readonly afterSeq: number; readonly limit: number; readonly nextAfterSeq: number | null };
    };
    expect(auditPaged.verification.ok).toBe(true);
    expect(auditPaged.records.map((r) => r.seq)).toEqual([3, 4, 5]);
    expect(auditPaged.page.nextAfterSeq).toBe(5);
  });
});
