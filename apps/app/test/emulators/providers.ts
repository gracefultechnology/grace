import { createHmac } from "node:crypto";
import {
  acceptWebSocket,
  asRecord,
  asString,
  createEmulatorControlClient,
  createEmulatorServer,
  createVoiceTranscriptMap,
  createWavFixture,
  escapeHtml,
  randomToken,
  sendBytes,
  sendHtml,
  sendJson,
  sendRedirect,
  verifyPkceS256,
  type EmulatorControlClient,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface GoogleOAuthState {
  pendingCodes: Record<string, { readonly email: string; readonly codeChallenge?: string; readonly redirectUri: string }>;
  issuedTokens: string[];
}

export interface StripeEmulatorState {
  checkoutSessions: Record<string, { readonly id: string; readonly customerEmail: string; readonly status: "open" | "complete" }>;
  portalSessions: { readonly id: string; readonly returnUrl: string }[];
  subscriptions: Record<string, { readonly id: string; readonly status: "active" | "canceled"; readonly plan: string }>;
}

export interface MailDiscoveryState {
  domains: Record<string, { readonly imapHost: string; readonly smtpHost: string }>;
  queries: string[];
}

export interface CartesiaEmulatorState {
  synthesized: string[];
  transcribed: string[];
}

export interface EmulatedServiceHandle<S> {
  readonly emulator: RunningEmulator<S>;
  readonly control: EmulatorControlClient;
  readonly origin: string;
  readonly stop: () => Promise<void>;
}

function wrapHandle<S>(emulator: RunningEmulator<S>): EmulatedServiceHandle<S> {
  return {
    emulator,
    control: createEmulatorControlClient(emulator.origin),
    origin: emulator.origin,
    stop: () => emulator.stop(),
  };
}

export async function startGoogleEmulator(options?: EmulatorOptions): Promise<EmulatedServiceHandle<GoogleOAuthState>> {
  const emulator = await createEmulatorServer<GoogleOAuthState>({
    ...(options ? { options } : {}),
    createInitial: () => ({ pendingCodes: {}, issuedTokens: [] }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "GET" && req.pathname === "/o/oauth2/v2/auth") {
        const redirectUri = req.query.redirect_uri ?? "";
        const loginHint = req.query.login_hint ?? "member@grace.test";
        const challenge = req.query.code_challenge;
        const code = randomToken("gcode", 12);
        state.pendingCodes[code] = {
          email: loginHint,
          redirectUri,
          ...(challenge ? { codeChallenge: challenge } : {}),
        };
        if (req.query.auto_approve === "1" && redirectUri) {
          const next = new URL(redirectUri);
          next.searchParams.set("code", code);
          if (req.query.state) next.searchParams.set("state", req.query.state);
          sendRedirect(res, next.toString());
          return;
        }
        sendHtml(
          res,
          200,
          `<!doctype html><html><body><h1>Sign in to Google</h1><p>${escapeHtml(loginHint)}</p><a href="${escapeHtml(redirectUri)}?code=${escapeHtml(code)}">Allow</a></body></html>`,
        );
        return;
      }
      if (req.method === "POST" && req.pathname === "/oauth2/v4/token") {
        const body = asRecord(req.body);
        const code = asString(body?.code) ?? "";
        const verifier = asString(body?.code_verifier) ?? "";
        const pending = state.pendingCodes[code];
        if (!pending) {
          sendJson(res, 400, { error: "invalid_grant" });
          return;
        }
        if (pending.codeChallenge && !verifyPkceS256(verifier, pending.codeChallenge)) {
          sendJson(res, 400, { error: "invalid_grant", error_description: "pkce_mismatch" });
          return;
        }
        delete state.pendingCodes[code];
        const accessToken = randomToken("ya29", 16);
        state.issuedTokens.push(accessToken);
        sendJson(res, 200, {
          access_token: accessToken,
          token_type: "Bearer",
          expires_in: 3600,
          scope: "openid email https://www.googleapis.com/auth/gmail.modify",
        });
        return;
      }
      sendJson(res, 404, { error: "not_found" });
    },
  });
  return wrapHandle(emulator);
}

export function signStripeWebhookPayload(payload: string, secret: string, timestamp = 1795640000): string {
  const sig = createHmac("sha256", secret).update(`${String(timestamp)}.${payload}`).digest("hex");
  return `t=${String(timestamp)},v1=${sig}`;
}

export async function startStripeEmulator(options?: EmulatorOptions): Promise<EmulatedServiceHandle<StripeEmulatorState>> {
  const emulator = await createEmulatorServer<StripeEmulatorState>({
    ...(options ? { options } : {}),
    createInitial: () => ({
      checkoutSessions: {},
      portalSessions: [],
      subscriptions: {
        sub_grace_01: { id: "sub_grace_01", status: "active", plan: "plus_monthly" },
      },
    }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      const body = asRecord(req.body);
      if (req.method === "POST" && req.pathname === "/v1/checkout/sessions") {
        const id = `cs_test_${String(Object.keys(state.checkoutSessions).length + 1)}`;
        const customerEmail = asString(body?.customer_email) ?? "member@grace.test";
        state.checkoutSessions[id] = { id, customerEmail, status: "open" };
        sendJson(res, 200, { id, url: `${emulator.origin}/checkout/${id}`, status: "open" });
        return;
      }
      if (req.method === "POST" && req.pathname === "/v1/billing_portal/sessions") {
        const id = `bps_test_${String(state.portalSessions.length + 1)}`;
        const returnUrl = asString(body?.return_url) ?? "https://app.graceforseniors.com/";
        state.portalSessions.push({ id, returnUrl });
        sendJson(res, 200, { id, url: `${emulator.origin}/portal/${id}`, return_url: returnUrl });
        return;
      }
      const subMatch = /^\/v1\/subscriptions\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && subMatch) {
        const sub = state.subscriptions[subMatch[1] ?? ""];
        if (!sub) {
          sendJson(res, 404, { error: "subscription_not_found" });
          return;
        }
        sendJson(res, 200, sub);
        return;
      }
      sendJson(res, 404, { error: "not_found" });
    },
  });
  return wrapHandle(emulator);
}

export async function startMailDiscoveryEmulator(
  options?: EmulatorOptions,
): Promise<EmulatedServiceHandle<MailDiscoveryState>> {
  const emulator = await createEmulatorServer<MailDiscoveryState>({
    ...(options ? { options } : {}),
    createInitial: () => ({
      domains: {
        "riverview.test": { imapHost: "imap.riverview.test", smtpHost: "smtp.riverview.test" },
      },
      queries: [],
    }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "GET" && req.pathname === "/resolve") {
        const name = req.query.name ?? "";
        state.queries.push(name);
        const domain = name.replace(/^_(?:imaps|submission)\._tcp\./, "");
        const entry = state.domains[domain];
        if (!entry) {
          sendJson(res, 200, { Status: 3, Answer: [] });
          return;
        }
        const host = name.startsWith("_imaps.") ? entry.imapHost : entry.smtpHost;
        const port = name.startsWith("_imaps.") ? 993 : 587;
        sendJson(res, 200, {
          Status: 0,
          Answer: [{ name, type: 33, TTL: 300, data: `10 1 ${String(port)} ${host}.` }],
        });
        return;
      }
      const xmlMatch = /^\/v1\.1\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && (xmlMatch || req.pathname === "/mail/config-v1.1.xml")) {
        const domain = xmlMatch ? decodeURIComponent(xmlMatch[1] ?? "") : (req.query.domain ?? "riverview.test");
        state.queries.push(domain);
        const entry = state.domains[domain];
        if (!entry) {
          sendJson(res, 404, { error: "domain_not_found" });
          return;
        }
        const xml = `<?xml version="1.0" encoding="UTF-8"?><clientConfig version="1.1"><emailProvider id="${escapeHtml(domain)}"><incomingServer type="imap"><hostname>${escapeHtml(entry.imapHost)}</hostname><port>993</port><socketType>SSL</socketType></incomingServer><outgoingServer type="smtp"><hostname>${escapeHtml(entry.smtpHost)}</hostname><port>587</port><socketType>STARTTLS</socketType></outgoingServer></emailProvider></clientConfig>`;
        sendBytes(res, 200, Buffer.from(xml, "utf8"), "application/xml; charset=utf-8");
        return;
      }
      sendJson(res, 404, { error: "not_found" });
    },
  });
  return wrapHandle(emulator);
}

export async function startCartesiaEmulator(options?: EmulatorOptions): Promise<EmulatedServiceHandle<CartesiaEmulatorState>> {
  const voiceMap = createVoiceTranscriptMap([
    "Good morning Grace",
    "Check my electricity bill",
  ]);
  const emulator = await createEmulatorServer<CartesiaEmulatorState>({
    ...(options ? { options } : {}),
    createInitial: () => ({ synthesized: [], transcribed: [] }),
    onUpgrade: (req, socket, head) => {
      const parsedUrl = new URL(req.url ?? "/", "http://127.0.0.1");
      if (parsedUrl.pathname !== "/tts/websocket") {
        socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      acceptWebSocket(req, socket, {
        head,
        onText: (text, ws) => {
          const body = asRecord(JSON.parse(text));
          const transcript = asString(body?.transcript) ?? "Hello from Cartesia";
          const contextId = asString(body?.context_id) ?? "ctx-1";
          const wav = createWavFixture({ durationMs: 60, transcriptTag: transcript });
          emulator.getState().synthesized.push(transcript);
          ws.sendText(JSON.stringify({ type: "chunk", context_id: contextId, data: wav.toString("base64") }));
          ws.sendText(JSON.stringify({ type: "done", context_id: contextId }));
        },
      });
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "POST" && req.pathname === "/tts/bytes") {
        const body = asRecord(req.body);
        const transcript = asString(body?.transcript) ?? "Hello";
        state.synthesized.push(transcript);
        const wav = voiceMap.synthesize(transcript, { durationMs: 80 });
        sendBytes(res, 200, wav, "audio/wav");
        return;
      }
      if (req.method === "POST" && req.pathname === "/stt") {
        const body = asRecord(req.body);
        const wavBytes = Buffer.from(asString(body?.audioBase64) ?? "", "base64");
        const transcript = voiceMap.transcribe(wavBytes) ?? "";
        state.transcribed.push(transcript);
        sendJson(res, 200, { text: transcript, language: "en" });
        return;
      }
      sendJson(res, 404, { error: "not_found" });
    },
  });
  return wrapHandle(emulator);
}
