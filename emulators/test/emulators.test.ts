// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/network.md, "Story: Join the network I choose"; spec/app/mailboxes.md, "Story: See all my email in one place"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createEmulatorControlClient, createWavFixture, NAMESPACE_HEADER } from "vibestack/emulate";
import { computeStripeSignatureHeader, startDevelopEmulators, type DevelopEmulators } from "../index.ts";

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

describe("develop external service and Grace Cloud emulators", () => {
  let emulators: DevelopEmulators;

  beforeAll(async () => {
    emulators = await startDevelopEmulators();
  });

  beforeEach(() => {
    emulators.resetAll();
  });

  afterAll(async () => {
    await emulators.stopAll();
  });

  test("Grace Cloud emulator serves auth, OTP inbox, files scope, billing, chat, speech WS, Google proxy, and non-Google providers", async () => {
    const base = emulators.graceCloud.origin;
    const ns = { [NAMESPACE_HEADER]: "grace-cloud-journey" };

    const health = await fetch(`${base}/api/health`, { headers: ns });
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true });

    const assetlinks = await fetch(`${base}/.well-known/assetlinks.json`, { headers: ns });
    expect(assetlinks.status).toBe(200);
    expect(Array.isArray(await assetlinks.json())).toBe(true);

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

    const verify = await fetch(`${base}/api/auth/email/verify`, {
      method: "POST",
      headers: { ...ns, "content-type": "application/json" },
      body: JSON.stringify({ email: "margaret@example.invalid", code: inbox.codes[0] }),
    });
    expect(verify.status).toBe(200);
    const verified = (await verify.json()) as { readonly token: string; readonly accountId: string };
    expect(verified.token).toMatch(/^eliza_session_/);

    const authHeaders = { ...ns, authorization: `Bearer ${verified.token}`, "content-type": "application/json" };

    const userRes = await fetch(`${base}/api/v1/user`, { headers: authHeaders });
    expect(userRes.status).toBe(200);
    expect(await userRes.json()).toMatchObject({ accountId: verified.accountId, email: "margaret@example.invalid" });

    const scopeRes = await fetch(`${base}/api/product/files/scope`, { headers: authHeaders });
    expect(scopeRes.status).toBe(200);
    expect(await scopeRes.json()).toMatchObject({ accountId: verified.accountId });

    const checkout = await fetch(`${base}/api/v1/subscriptions/checkout`, { method: "POST", headers: authHeaders, body: "{}" });
    expect(checkout.status).toBe(200);
    const limits = (await (await fetch(`${base}/api/v1/billing/limits`, { headers: authHeaders })).json()) as { readonly plan: string };
    expect(limits.plan).toBe("plus_monthly");

    const chat = (await (
      await fetch(`${base}/api/v1/chat/completions`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ model: "qwen-3.8-27b", messages: [{ role: "user", content: "Check my inbox" }] }),
      })
    ).json()) as { readonly choices: readonly { readonly message: { readonly content: string } }[] };
    expect(chat.choices[0]?.message.content).toContain("Check my inbox");

    const consent = await fetch(`${base}/api/v1/voice/speech/consent`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ granted: true }),
    });
    expect(consent.status).toBe(200);
    const speechSession = (await (
      await fetch(`${base}/api/v1/voice/speech/session`, { method: "POST", headers: authHeaders, body: "{}" })
    ).json()) as { readonly sessionId: string; readonly wsUrl: string };
    const wsReplies = await wsRoundTrip(speechSession.wsUrl, JSON.stringify({ type: "speak", text: "Good morning" }), 1);
    expect(JSON.parse(wsReplies[0] ?? "{}")).toMatchObject({ type: "audio", done: true });

    const revokeSpeech = await fetch(`${base}/api/v1/voice/speech/session/${speechSession.sessionId}/revoke`, {
      method: "POST",
      headers: authHeaders,
      body: "{}",
    });
    expect(revokeSpeech.status).toBe(200);

    const googleStatus = (await (await fetch(`${base}/api/v1/eliza/google/status`, { headers: authHeaders })).json()) as {
      readonly connected: boolean;
    };
    expect(googleStatus.connected).toBe(true);

    const gmailSend = await fetch(`${base}/api/v1/eliza/google/gmail/send`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ to: "family@example.invalid", subject: "Hello", body: "Checking in" }),
    });
    expect(gmailSend.status).toBe(200);

    const outlookMail = (await (await fetch(`${base}/api/v1/eliza/mail/outlook`, { headers: authHeaders })).json()) as {
      readonly messages: readonly unknown[];
    };
    expect(outlookMail.messages.length).toBeGreaterThan(0);

    const connectOther = await fetch(`${base}/api/v1/eliza/connections/other`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ name: "Riverview", address: "margaret@riverview.net" }),
    });
    expect(connectOther.status).toBe(200);
  });

  test("Cerebras, OpenAI, and Cloudflare Workers AI emulators serve JSON, SSE, and deterministic embeddings with fault injection", async () => {
    const cerebrasBase = emulators.cerebras.origin;
    const control = createEmulatorControlClient(cerebrasBase);

    const jsonRes = await fetch(`${cerebrasBase}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "qwen-3.8-27b", messages: [{ role: "user", content: "Hello Cerebras" }] }),
    });
    expect(jsonRes.status).toBe(200);
    expect(await jsonRes.json()).toMatchObject({ object: "chat.completion" });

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

  test("Google, Mail Providers, Stripe, DNS/Autoconfig, Connectivity, and Redis REST emulators enforce stateful behavior", async () => {
    const gBase = emulators.google.origin;
    const tokenRes = (await (
      await fetch(`${gBase}/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "grant_type=refresh_token&refresh_token=1//emu",
      })
    ).json()) as { readonly access_token: string };
    expect(tokenRes.access_token).toMatch(/^ya29\.emu/);

    const gmailList = (await (
      await fetch(`${gBase}/gmail/v1/users/me/messages`, { headers: { authorization: `Bearer ${tokenRes.access_token}` } })
    ).json()) as { readonly messages: readonly { readonly id: string }[] };
    expect(gmailList.messages.length).toBeGreaterThan(0);

    const calCreate = await fetch(`${gBase}/calendar/v3/calendars/primary/events`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${tokenRes.access_token}` },
      body: JSON.stringify({ summary: "Dentist visit" }),
    });
    expect(calCreate.status).toBe(200);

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
});
