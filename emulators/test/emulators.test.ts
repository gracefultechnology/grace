// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/setup.md, "Story: Read the Google mail and calendar I connected"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/network.md, "Story: Join the network I choose"; spec/app/mailboxes.md, "Story: See all my email in one place"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createEmulatorControlClient, createWavFixture, NAMESPACE_HEADER } from "vibestack/emulate";
import {
  computeStripeSignatureHeader,
  startAllGraceEmulators,
  startDevelopEmulators,
  type AllGraceEmulators,
  type DevelopEmulators,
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

  test("Telnyx, LiveKit WS, AWS KMS/S3, and Grace Cloud Enclave enforce Zone-1 security, auth, Pass 6 routes, and H-DEK crypto-shred", async () => {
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
    const livekitWsUrl = emulators.livekit.origin.replace(/^http/, "ws") + "/rtc?room=grace-family-room&identity=margaret";
    const lkMessages = await wsRoundTrip(livekitWsUrl, JSON.stringify({ type: "offer", sdp: "v=0" }), 2);
    expect(JSON.parse(lkMessages[0] ?? "{}")).toMatchObject({ type: "join" });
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

    const cloud = emulators.graceCloud.origin;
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

    const liveness = await fetch(`${emulators.graceEnclave.origin}/health`);
    expect(liveness.status).toBe(200);
    expect(await liveness.json()).toMatchObject({ status: "ok", zone: "zone-1-hipaa-phi-enclave" });

    const cfRejected = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/health`, {
      headers: { ...enclaveAuth, "cf-ray": "abc123-ORD" },
    });
    expect(cfRejected.status).toBe(403);

    const emergencyGone = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/emergency/sos`, {
      method: "POST",
      headers: enclaveAuth,
      body: "{}",
    });
    expect(emergencyGone.status).toBe(404);

    const circleRes = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/circle`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "reportHomeHazard", kind: "GasOrSmoke" }),
      })
    ).json()) as { readonly state: { readonly homeHazard: { readonly kind: string } }; readonly auditSeq: number };
    expect(circleRes.state.homeHazard.kind).toBe("GasOrSmoke");
    expect(circleRes.auditSeq).toBeGreaterThan(0);

    const benefitsRes = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/benefits`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "prepareCase", caseId: "case-1", programId: "liheap" }),
      })
    ).json()) as { readonly glance: { readonly caseCount: number } };
    expect(benefitsRes.glance.caseCount).toBe(1);

    const ridesRes = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/concierge/rides`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ action: "book", provider: "UberHealth" }),
      })
    ).json()) as { readonly vertical: string; readonly result: { readonly ok: boolean } };
    expect(ridesRes.vertical).toBe("rides");
    expect(ridesRes.result.ok).toBe(true);

    const companionSync = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/companion/digest`, {
        method: "POST",
        headers: enclaveAuth,
        body: JSON.stringify({ data: { needsYou: 1 } }),
      })
    ).json()) as { readonly revision: number; readonly area: string };
    expect(companionSync.area).toBe("digest");
    expect(companionSync.revision).toBe(1);

    await fetch(`${emulators.awsKmsS3.origin}/grace-phi-enclave/households/${encodeURIComponent(session.accountId)}/note.bin`, {
      method: "PUT",
      body: "encrypted-phi",
    });
    const shredRes = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/privacy/shred`, {
        method: "POST",
        headers: enclaveAuth,
        body: "{}",
      })
    ).json()) as { readonly hdekStatus: string; readonly kmsScheduledDeletion: boolean; readonly s3ObjectsPurged: boolean };
    expect(shredRes.hdekStatus).toBe("Shredded");
    expect(shredRes.kmsScheduledDeletion).toBe(true);
    expect(shredRes.s3ObjectsPurged).toBe(true);

    const afterShred = await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/circle`, { headers: enclaveAuth });
    expect(afterShred.status).toBe(403);

    const auditChain = (await (
      await fetch(`${emulators.graceEnclave.origin}/api/product/enclave/audit/chain`, { headers: enclaveAuth })
    ).json()) as { readonly valid: boolean; readonly length: number };
    expect(auditChain.valid).toBe(true);
    expect(auditChain.length).toBeGreaterThanOrEqual(5);
  });
});
