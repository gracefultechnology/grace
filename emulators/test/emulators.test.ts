// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/network.md, "Story: Join the network I choose"; spec/app/mailboxes.md, "Story: See all my email in one place"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createEmulatorControlClient, createWavFixture, NAMESPACE_HEADER } from "vibestack/emulate";
import {
  signAwsSigV4Headers,
  verifyAuditChain,
  type ChainedAuditRecord,
} from "../grace-enclave-schemas.ts";
import {
  computeStripeSignatureHeader,
  startAllGraceEmulators,
  startDevelopEmulators,
  type AllGraceEmulators,
  type DevelopEmulators,
  type GraceCloudLlmAuditEvent,
} from "../index.ts";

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
    expect(providers).toEqual({ google: true, email: true, sms: false });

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
    expect(new URL(checkout.checkoutUrl).origin).toBe("https://checkout.stripe.com");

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
    expect(authUrl.origin).toBe("https://accounts.google.com");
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

  test("Uber Health, Lyft Healthcare, Grocery, Checkbook/Plaid, RxNorm/openFDA, and Google Places emulators serve full contracts", async () => {
    const auth = { authorization: "Bearer emu-test-key", "content-type": "application/json" };

    const uberTrip = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ provider: "UberHealth", pickupTimeMin: 15, mobilityClass: "Standard", driverNote: "Front porch" }),
      })
    ).json()) as { readonly trip_id: string; readonly status: string };
    expect(uberTrip.trip_id).toMatch(/^uber-trip-/);
    const uberCancel = (await (
      await fetch(`${emulators.uberHealth.origin}/v1/trips/${encodeURIComponent(uberTrip.trip_id)}/cancel`, {
        method: "POST",
        headers: auth,
        body: "{}",
      })
    ).json()) as { readonly cancelled: boolean };
    expect(uberCancel.cancelled).toBe(true);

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

    const postGroceryOrder = () =>
      fetch(`${emulators.grocery.origin}/v1/orders`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-groc-1" },
        body: JSON.stringify({ merchant: "Whole Foods", totalCents: 4820 }),
      }).then((r) => r.json());
    const groc1 = (await postGroceryOrder()) as { readonly order_id: string };
    const groc2 = (await postGroceryOrder()) as { readonly order_id: string; readonly idempotentReplay: boolean };
    expect(groc2.order_id).toBe(groc1.order_id);
    expect(groc2.idempotentReplay).toBe(true);

    const portalPay = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/payment/portal`, {
        method: "POST",
        headers: { ...auth, "Idempotency-Key": "idem-bill-1" },
        body: JSON.stringify({ payee: "Riverside Water", amountCents: 6400 }),
      })
    ).json()) as { readonly paymentRef: string };
    expect(portalPay.paymentRef).toMatch(/^cb-portal-/);
    const digitalCheck = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/check/digital`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ payee: "Oak Electric", amountCents: 9800 }),
      })
    ).json()) as { readonly check_id: string };
    expect(digitalCheck.check_id).toMatch(/^cb-dchk-/);
    const physicalCheck = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v3/check/physical`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ payee: "City Gas", amountCents: 5200 }),
      })
    ).json()) as { readonly check_id: string };
    expect(physicalCheck.check_id).toMatch(/^cb-pchk-/);
    const plaidAvg = (await (
      await fetch(`${emulators.checkbookPlaid.origin}/v1/rolling-average`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ householdId: "hh-1" }),
      })
    ).json()) as { readonly rollingAverageCents: number };
    expect(plaidAvg.rollingAverageCents).toBeGreaterThan(0);

    const rxNorm = (await (
      await fetch(`${emulators.rxnormOpenfda.origin}/REST/rxcui/314076/properties.json`)
    ).json()) as { readonly properties: { readonly name: string } };
    expect(rxNorm.properties.name).toContain("lisinopril");
    const openFda = (await (
      await fetch(`${emulators.rxnormOpenfda.origin}/drug/label.json?search=openfda.rxcui:%22314076%22&limit=1`)
    ).json()) as { readonly results: readonly { readonly indications_and_usage: readonly string[] }[] };
    expect(openFda.results[0]?.indications_and_usage[0]).toContain("hypertension");

    const places = (await (
      await fetch(`${emulators.googlePlaces.origin}/v1/places:searchText`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Goog-Api-Key": "emu-places-key",
          "X-Goog-FieldMask": "places.id,places.displayName,places.primaryType,places.rating",
        },
        body: JSON.stringify({ textQuery: "plumber" }),
      })
    ).json()) as { readonly places: readonly { readonly id: string; readonly primaryType: string }[] };
    expect(places.places[0]?.primaryType).toBe("plumber");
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
    expect(emulators.env.APNS_ORIGIN).toBe(emulators.push.origin);
    expect(emulators.env.FCM_ORIGIN).toBe(emulators.push.origin);
    expect("VITE_GRACE_ENCLAVE_ORIGIN" in emulators.env).toBe(false);
  });

  test("Telnyx, LiveKit WS, and Grace Cloud Enclave enforce Zone-1 security, auth, and exact enclaveSchemas parity", async () => {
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
    for (const action of ["speak", "transcription_stop", "transcription_start", "hold", "unhold", "bridge", "hangup"]) {
      const actionRes = await fetch(`${emulators.telnyx.origin}/v2/calls/${encodeURIComponent(callId)}/actions/${action}`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ payload: "Hello", call_control_id: "peer-1", sfu_url: emulators.livekit.origin }),
      });
      expect(actionRes.status).toBe(200);
    }

    const tokenRes = (await (
      await fetch(`${emulators.livekit.origin}/v1/tokens`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ room: "grace-family-room", identity: "margaret" }),
      })
    ).json()) as { readonly token: string };
    expect(tokenRes.token.length).toBeGreaterThan(10);
    const livekitWsUrl =
      emulators.livekit.origin.replace(/^http/, "ws") +
      `/rtc?access_token=${encodeURIComponent(tokenRes.token)}&protocol=12&auto_subscribe=1`;
    const lkMessages = await wsRoundTrip(livekitWsUrl, JSON.stringify({ type: "offer", sdp: "v=0" }), 3);
    expect(JSON.parse(lkMessages[0] ?? "{}")).toMatchObject({ type: "join", room: { name: "grace-family-room" } });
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

    const unauth = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/health`);
    expect(unauth.status).toBe(401);
    expect(await unauth.json()).toMatchObject({ error: "authentication_required" });

    const session = await issueEnclaveSession();
    const enclaveAuth = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };

    const liveness = await fetch(`${emulators.graceEnclave.origin}/health`);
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
      wormRetentionMinDays: 2190,
    });

    const cfRejected = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/health`, {
      headers: { ...enclaveAuth, "cf-ray": "abc123-ORD" },
    });
    expect(cfRejected.status).toBe(403);
    expect(await cfRejected.json()).toMatchObject({ error: "orange_cloud_proxy_forbidden" });

    const emergencyGone = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/emergency/sos`, {
      method: "POST",
      headers: enclaveAuth,
      body: "{}",
    });
    expect(emergencyGone.status).toBe(404);
  });

  test("Grace Enclave enforces exact Circle, Calling+LiveKit, Benefits, Documents, Vault, and Companion contracts", async () => {
    const session = await issueEnclaveSession();
    const seniorHeaders = { authorization: `Bearer ${session.token}`, "content-type": "application/json" };
    const caregiverHeaders = { ...seniorHeaders, "x-grace-actor-role": "PrimaryCaregiver" };
    const helperHeaders = { ...seniorHeaders, "x-grace-actor-role": "CareHelper" };
    const base = emulators.graceEnclave.origin;

    const circleGet = (await (await fetch(`${base}/api/product/enclave/circle`, { headers: seniorHeaders })).json()) as {
      readonly carePlan: string;
      readonly members: readonly { readonly memberId: string }[];
      readonly state: { readonly carePlan: string };
    };
    expect(circleGet.carePlan).toBe("Collaborative");
    expect(circleGet.members.length).toBeGreaterThanOrEqual(2);
    expect(circleGet.state.carePlan).toBe("Collaborative");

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
      code: inviteRes.inviteToken,
      memberId: "david",
      firstName: "Margaret",
      status: "InvitedMember",
    });

    const callingPlace = (await (
      await fetch(`${base}/api/product/enclave/calling`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ event: { type: "placeCall", callee: "susan", wantsScreen: false } }),
      })
    ).json()) as { readonly state: { readonly phase: string }; readonly livekit: { readonly url: string; readonly roomName: string; readonly token: string } };
    expect(callingPlace.state.phase).toBe("Ringing");
    expect(callingPlace.livekit.url).toBe(emulators.livekit.origin);
    expect(callingPlace.livekit.token.split(".")).toHaveLength(3);

    const callingJoinRes = await fetch(`${base}/api/product/enclave/calling`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ action: "joinCall" }),
    });
    expect(callingJoinRes.status).toBe(200);
    const callingJoin = (await callingJoinRes.json()) as {
      readonly state: { readonly phase: string };
      readonly livekit: { readonly url: string; readonly token: string };
    };
    expect(callingJoin.state.phase).toBe("Live");
    expect(callingJoin.livekit.url).toBe(emulators.livekit.origin);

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

    const seniorHomeQuotesRes = await fetch(`${base}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({
        action: "requestQuotes",
        jobId: "emu-job-1",
        category: "Plumber",
        summary: "Kitchen faucet leak",
        proId: "plumber-1",
        priceKind: "PriceRange",
        priceCents: 12000,
        slot: 1,
      }),
    });
    expect(seniorHomeQuotesRes.status).toBe(200);

    const seniorForbiddenCheck = await fetch(`${base}/api/product/enclave/concierge/home-services`, {
      method: "POST",
      headers: seniorHeaders,
      body: JSON.stringify({ action: "checkTrustedPros", jobId: "emu-job-1" }),
    });
    expect(seniorForbiddenCheck.status).toBe(403);

    const benefitsRes = (await (
      await fetch(`${base}/api/product/enclave/benefits`, {
        method: "POST",
        headers: seniorHeaders,
        body: JSON.stringify({ action: "prepareCase", caseId: "case-1", programId: "liheap" }),
      })
    ).json()) as { readonly householdId: string; readonly glance: { readonly caseCount: number }; readonly nextQuestion: null; readonly state: Record<string, unknown> };
    expect(benefitsRes.householdId).toBe(session.accountId);
    expect(benefitsRes.glance.caseCount).toBe(1);
    expect(benefitsRes.nextQuestion).toBeNull();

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

    const vaultOk = await fetch(`${base}/api/product/enclave/vault/envelopes`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({
        itemId: "item-1",
        origin: "https://water.example.invalid",
        epoch: 1,
        dekIvHex: "a".repeat(24),
        wrappedDekHex: "b".repeat(32),
        wrappedDekTagHex: "c".repeat(32),
        itemIvHex: "d".repeat(24),
        ciphertextHex: "deadbeef",
        authTagHex: "e".repeat(32),
      }),
    });
    expect(vaultOk.status).toBe(201);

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

    const pushTokenRes = await fetch(`${base}/api/product/enclave/companion/push-token`, {
      method: "POST",
      headers: caregiverHeaders,
      body: JSON.stringify({ platform: "apns", token: "a".repeat(64), voip: true }),
    });
    expect(pushTokenRes.status).toBe(201);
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
      { path: "/api/product/enclave/calling", body: { action: "incomingCall", who: "susan" } },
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
        path: "/api/product/enclave/calling",
        headers: seniorHeaders,
        body: { action: "syncCircle" },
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
      { path: "/api/product/enclave/concierge/home-services", headers: agentHeaders, body: { action: "placeVendorQuoteCall", jobId: "j1", proId: "p1", source: "TrustedPro", poolDid: "+15135550194", destinationRef: "+15135550122" } },
      { path: "/api/product/enclave/concierge/medications", headers: agentHeaders, body: { action: "requestPharmacyRefill", medId: "m1", fulfilment: "Delivery", ivrCall: { poolDid: "+15135550194", pharmacyRef: "+15135550133" } } },
      { path: "/api/product/enclave/reminders", headers: seniorHeaders, body: { action: "upsert", reminder: { id: "rem-1", title: "Take evening walk", timeIso: "2026-12-06T18:00:00Z" } } },
      { path: "/api/product/enclave/wellness", headers: seniorHeaders, body: { action: "setQuietHours", active: true } },
      { path: "/api/product/enclave/device/hardening", headers: seniorHeaders, body: { action: "enroll", platform: "AospGraceTablet" } },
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
    expect(scoredBlocked.status).toBe(422);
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

    const listUrl = new URL(`/grace-phi-enclave?list-type=2&prefix=${encodeURIComponent(`households/${session.accountId}/`)}`, s3Origin);
    const listRes = await fetch(listUrl, {
      method: "GET",
      headers: signAwsSigV4Headers({ method: "GET", url: listUrl, service: "s3" }),
    });
    expect(listRes.status).toBe(200);
    const listXml = await listRes.text();
    expect(listXml).toContain("<ListBucketResult");
    expect(listXml).toContain(`households/${session.accountId}/note.bin`);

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
      readonly auditRecord: { readonly seq: number; readonly entryHashHex: string };
    };
    expect(shredJson.hdekStatus).toBe("HdekDestroyed");
    expect(shredJson.activePhiStored).toBe(false);
    expect(shredJson.backupsRecoverable).toBe(false);
    expect(shredJson.identityMapPurged).toBe(true);
    expect(shredJson.wormRetentionDays).toBeGreaterThanOrEqual(2190);
    expect(shredJson.wormAuditPreserved).toBe(true);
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
    expect(auditJson.retentionMinDays).toBeGreaterThanOrEqual(2190);
    expect(auditJson.verification.ok).toBe(true);
    expect(auditJson.verification.valid).toBe(true);
    expect(verifyAuditChain(auditJson.records).ok).toBe(true);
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
      readonly entries: readonly { readonly service: string; readonly status: string; readonly capturesDir?: string }[];
    };
    const services = new Set(manifest.entries.map((e) => e.service));
    expect(services.has("apns")).toBe(true);
    expect(services.has("fcm")).toBe(true);
    expect(services.has("cerebras")).toBe(true);
    for (const entry of manifest.entries) {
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
  });
});
