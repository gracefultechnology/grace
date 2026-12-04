// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"; spec/app/accounts.md, "Story: Connect the email I already use"
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  assertNoSecrets,
  createWavFixture,
  NAMESPACE_HEADER,
  redactPayload,
} from "vibestack/emulate";
import type { QaPageLike } from "vibestack/qa";
import { createGraceQaSession, defineGraceStoryFlow, GRACE_OVERFLOW_CHECK_SCRIPT } from "../qa-probes.ts";
import { startGraceCloudEmulator } from "./grace-cloud.ts";
import {
  signStripeWebhookPayload,
  startCartesiaEmulator,
  startGoogleEmulator,
  startMailDiscoveryEmulator,
  startStripeEmulator,
} from "./providers.ts";

describe("Grace external-service emulators", () => {
  test("Grace Cloud isolates namespaces, streams SSE chat, relays WS speech, and injects 503 warming faults", async () => {
    const cloud = await startGraceCloudEmulator();
    try {
      cloud.setCannedChat([
        {
          id: "greet",
          match: (req) => req.prompt.includes("appointment"),
          respond: () => JSON.stringify({ text: "Your checkup is Tuesday at 10 AM.", answers: [], actions: [] }),
        },
      ], "ns-a");

      await cloud.control.armFault({
        method: "POST",
        path: "/api/v1/voice/speech/session",
        namespace: "ns-a",
        status: 503,
        retryAfter: 1,
        headers: { "x-eliza-admission": "warming" },
        body: { error: "warming" },
        remaining: 1,
      });

      const warming = await fetch(`${cloud.origin}/api/v1/voice/speech/session`, {
        method: "POST",
        headers: { [NAMESPACE_HEADER]: "ns-a", "content-type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      expect(warming.status).toBe(503);
      expect(warming.headers.get("x-eliza-admission")).toBe("warming");

      const leaseRes = await fetch(`${cloud.origin}/api/v1/voice/speech/session`, {
        method: "POST",
        headers: { [NAMESPACE_HEADER]: "ns-a", "content-type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      expect(leaseRes.status).toBe(200);
      const lease = (await leaseRes.json()) as { readonly sessionId: string; readonly token: string; readonly wsUrl: string };

      const wsMessages = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const ws = new WebSocket(lease.wsUrl, { headers: { [NAMESPACE_HEADER]: "ns-a" } } as unknown as string[]);
        const frames: Record<string, unknown>[] = [];
        ws.addEventListener("open", () => {
          ws.send(JSON.stringify({ type: "auth", token: lease.token }));
        });
        ws.addEventListener("message", (event) => {
          const parsed = JSON.parse(String(event.data)) as Record<string, unknown>;
          frames.push(parsed);
          if (parsed.type === "ready") {
            const wav = createWavFixture({ durationMs: 60, transcriptTag: "Hey Grace, check my email" });
            ws.send(JSON.stringify({ type: "audio", dataBase64: wav.toString("base64") }));
          } else if (parsed.type === "transcript") {
            ws.close();
          }
        });
        ws.addEventListener("close", () => { resolve(frames); });
        ws.addEventListener("error", () => { reject(new Error("WebSocket failed")); });
      });
      expect(wsMessages.some((m) => m.type === "ready")).toBe(true);
      expect(wsMessages.some((m) => m.type === "transcript" && m.text === "Hey Grace, check my email")).toBe(true);

      const sseRes = await fetch(`${cloud.origin}/api/v1/chat/completions`, {
        method: "POST",
        headers: {
          [NAMESPACE_HEADER]: "ns-a",
          authorization: "Bearer sk-test-super-secret-token-value-123456",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "grace-model",
          stream: true,
          messages: [{ role: "user", content: "When is my appointment?" }],
        }),
      });
      expect(sseRes.status).toBe(200);
      const sseText = await sseRes.text();
      expect(sseText).toContain("Tuesday at 10 AM");
      expect(sseText).toContain("data: [DONE]");

      expect(cloud.emulator.getState("ns-a").chatTurns).toHaveLength(1);
      expect(cloud.emulator.getState("ns-b").chatTurns).toHaveLength(0);

      const recorded = await cloud.control.requests({ namespace: "ns-a" });
      const redacted = redactPayload(recorded);
      assertNoSecrets(redacted, "grace-cloud recorded requests");
      expect(JSON.stringify(redacted)).not.toContain("sk-test-super-secret-token-value-123456");

      await cloud.control.reset({ namespace: "ns-a" });
      expect(cloud.emulator.getState("ns-a").chatTurns).toHaveLength(0);
    } finally {
      await cloud.stop();
    }
  });

  test("Google OAuth PKCE, Stripe billing, Mail Discovery, and Cartesia voice emulators work offline", async () => {
    const [google, stripe, discovery, cartesia] = await Promise.all([
      startGoogleEmulator(),
      startStripeEmulator(),
      startMailDiscoveryEmulator(),
      startCartesiaEmulator(),
    ]);
    try {
      const verifier = "grace_pkce_verifier_value_0123456789abcdefghijklmnopqrstuvwxyz";
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const redirectUri = "http://127.0.0.1/callback";
      const authRes = await fetch(
        `${google.origin}/o/oauth2/v2/auth?redirect_uri=${encodeURIComponent(redirectUri)}&code_challenge=${encodeURIComponent(challenge)}&auto_approve=1&state=s1`,
        { redirect: "manual" },
      );
      expect(authRes.status).toBe(302);
      const location = new URL(authRes.headers.get("location") ?? "");
      const code = location.searchParams.get("code") ?? "";
      expect(code.length).toBeGreaterThan(0);

      const tokenRes = await fetch(`${google.origin}/oauth2/v4/token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, code_verifier: verifier }),
      });
      expect(tokenRes.status).toBe(200);
      const tokenJson = (await tokenRes.json()) as { readonly access_token: string };
      expect(tokenJson.access_token.startsWith("ya29")).toBe(true);

      const checkoutRes = await fetch(`${stripe.origin}/v1/checkout/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customer_email: "member@grace.test" }),
      });
      expect(checkoutRes.status).toBe(200);
      const sig = signStripeWebhookPayload('{"id":"evt_1"}', "whsec_test_fixture");
      expect(sig).toContain("v1=");

      const xmlRes = await fetch(`${discovery.origin}/v1.1/riverview.test`);
      expect(xmlRes.status).toBe(200);
      expect(await xmlRes.text()).toContain("imap.riverview.test");

      const srvRes = await fetch(`${discovery.origin}/resolve?name=_imaps._tcp.riverview.test&type=SRV`);
      expect(srvRes.status).toBe(200);
      const srvJson = (await srvRes.json()) as { readonly Answer: readonly { readonly data: string }[] };
      expect(srvJson.Answer[0]?.data).toContain("imap.riverview.test");

      const ttsRes = await fetch(`${cartesia.origin}/tts/bytes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcript: "Good morning Grace" }),
      });
      expect(ttsRes.status).toBe(200);
      const wavBuffer = Buffer.from(await ttsRes.arrayBuffer());
      expect(wavBuffer.subarray(0, 4).toString("ascii")).toBe("RIFF");

      const sttRes = await fetch(`${cartesia.origin}/stt`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ audioBase64: wavBuffer.toString("base64") }),
      });
      expect(sttRes.status).toBe(200);
      expect((await sttRes.json()) as { readonly text: string }).toEqual({
        text: "Good morning Grace",
        language: "en",
      });
    } finally {
      await Promise.all([google.stop(), stripe.stop(), discovery.stop(), cartesia.stop()]);
    }
  });

  test("QA probe session captures redacted emulator traffic, overflow checks, and story flows", async () => {
    const cloud = await startGraceCloudEmulator();
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "grace-qa-probe-"));
    try {
      await fetch(`${cloud.origin}/api/auth/session`, {
        headers: { [NAMESPACE_HEADER]: "qa-1", authorization: "Bearer sk-qa-secret-12345678901234" },
      });
      const fakePage: QaPageLike = {
        url: () => "http://127.0.0.1:5173/",
        on: () => {},
        off: () => {},
        evaluate: <R = unknown>() => Promise.resolve([] as unknown as R),
      };
      const storyId = 'spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"';
      const flow = defineGraceStoryFlow({
        id: "grace-sign-in",
        title: "Sign in to Grace",
        stories: [storyId],
        run: () => {},
      });
      expect(flow.id).toBe("grace-sign-in");
      expect(GRACE_OVERFLOW_CHECK_SCRIPT).toContain("document-overflow");

      const session = createGraceQaSession(fakePage, {
        rootDir: tmpRoot,
        storyId,
        specFile: "spec/app/setup.md",
        storyTitle: "Story: Sign in to Grace and manage my subscription",
        emulatorOrigins: [cloud.origin],
        emulatorNamespace: "qa-1",
      });
      const written = await session.collectAndWrite("pass", { notes: ["verified offline"] });
      session.dispose();

      const saved = fs.readFileSync(written.summaryPath, "utf8");
      expect(saved).not.toContain("sk-qa-secret-12345678901234");
      expect(written.bundle.status).toBe("pass");
      expect(written.bundle.emulatorRequests?.length ?? 0).toBeGreaterThan(0);
    } finally {
      await cloud.stop();
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
