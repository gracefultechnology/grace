import {
  acceptWebSocket,
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createCannedMatcher,
  createEmulatorControlClient,
  createEmulatorServer,
  createVoiceTranscriptMap,
  createWavFixture,
  randomToken,
  sendJson,
  sendSseStream,
  type CannedMatcher,
  type CannedRule,
  type EmulatorControlClient,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface GraceCloudMailItem {
  readonly externalId: string;
  readonly from: string;
  readonly subject: string;
  readonly bodyText: string;
  readonly receivedAt: string;
  readonly isUnread: boolean;
}

export interface GraceCloudEventItem {
  readonly externalId: string;
  readonly title: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly location: string;
}

export interface GraceSpeechLease {
  readonly sessionId: string;
  readonly token: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
}

export interface GraceCloudState {
  accountId: string;
  email: string;
  subscriptionStatus: "inactive" | "active";
  redeemedCodes: string[];
  speechConsent: boolean;
  speechLeases: Record<string, GraceSpeechLease>;
  mail: GraceCloudMailItem[];
  events: GraceCloudEventItem[];
  sentMail: { readonly to: string; readonly subject: string; readonly bodyText: string }[];
  chatTurns: { readonly prompt: string; readonly reply: string }[];
  speechTranscripts: string[];
}

export interface GraceChatInput {
  readonly model: string;
  readonly prompt: string;
  readonly stream: boolean;
}

export interface GraceCloudEmulatorHandle {
  readonly emulator: RunningEmulator<GraceCloudState>;
  readonly control: EmulatorControlClient;
  readonly origin: string;
  readonly setCannedChat: (rules: readonly CannedRule<GraceChatInput, string>[], namespace?: string) => void;
  readonly stop: () => Promise<void>;
}

const DEFAULT_MAIL: readonly GraceCloudMailItem[] = [
  {
    externalId: "msg-grace-1",
    from: "Dr. Patel Clinic <clinic@example.test>",
    subject: "Appointment reminder for Tuesday",
    bodyText: "Your checkup is Tuesday at 10:00 AM.",
    receivedAt: "2026-12-01T14:00:00.000Z",
    isUnread: true,
  },
];

const DEFAULT_EVENTS: readonly GraceCloudEventItem[] = [
  {
    externalId: "evt-grace-1",
    title: "Dr. Patel Checkup",
    startAt: "2026-12-08T15:00:00.000Z",
    endAt: "2026-12-08T15:45:00.000Z",
    location: "Riverside Clinic",
  },
];

function createInitialCloudState(): GraceCloudState {
  return {
    accountId: "acct_grace_01",
    email: "member@grace.test",
    subscriptionStatus: "active",
    redeemedCodes: [],
    speechConsent: false,
    speechLeases: {},
    mail: DEFAULT_MAIL.map((item) => ({ ...item })),
    events: DEFAULT_EVENTS.map((item) => ({ ...item })),
    sentMail: [],
    chatTurns: [],
    speechTranscripts: [],
  };
}

function lastUserPrompt(body: Record<string, unknown> | undefined): string {
  const messages = body?.messages;
  if (!Array.isArray(messages)) return "";
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const rec = asRecord(messages[i]);
    if (asString(rec?.role) === "user") {
      return asString(rec?.content) ?? "";
    }
  }
  return "";
}

export async function startGraceCloudEmulator(
  options?: EmulatorOptions,
): Promise<GraceCloudEmulatorHandle> {
  const matchers = new Map<string, CannedMatcher<GraceChatInput, string>>();
  const voiceMap = createVoiceTranscriptMap([
    "Hey Grace, check my email",
    "Read my next appointment",
  ]);

  const emulator = await createEmulatorServer<GraceCloudState>({
    ...(options ? { options } : {}),
    createInitial: () => createInitialCloudState(),
    onReset: (params, ctx) => {
      if (asBoolean(params.all) === true) {
        matchers.clear();
      } else {
        matchers.delete(ctx.namespace);
      }
    },
    onUpgrade: (req, socket, head) => {
      const parsedUrl = new URL(req.url ?? "/", "http://127.0.0.1");
      if (parsedUrl.pathname !== "/api/v1/voice/speech/ws") {
        socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      const sessionId = parsedUrl.searchParams.get("sessionId") ?? "";
      const nsHeader = req.headers["x-vibestack-namespace"];
      const namespace = typeof nsHeader === "string" && nsHeader.trim() ? nsHeader.trim() : emulator.defaultNamespace;
      const state = emulator.getState(namespace);
      const lease = state.speechLeases[sessionId];
      if (!lease || lease.revoked) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      acceptWebSocket(req, socket, {
        head,
        onText: (text, ws) => {
          let payload: Record<string, unknown> | undefined;
          try {
            payload = asRecord(JSON.parse(text));
          } catch {
            ws.sendText(JSON.stringify({ type: "error", code: "invalid_json" }));
            return;
          }
          const kind = asString(payload?.type);
          if (kind === "auth") {
            const token = asString(payload?.token);
            if (token !== lease.token) {
              ws.sendText(JSON.stringify({ type: "unavailable", code: "unauthorized" }));
              ws.close(4001, "unauthorized");
              return;
            }
            ws.sendText(JSON.stringify({ type: "ready", sessionId }));
            return;
          }
          if (kind === "speak") {
            const textToSpeak = asString(payload?.text) ?? "Hello from Grace";
            const wav = createWavFixture({ durationMs: 60, transcriptTag: textToSpeak });
            ws.sendText(JSON.stringify({ type: "audio", mimeType: "audio/wav", dataBase64: wav.toString("base64") }));
            ws.sendText(JSON.stringify({ type: "done", text: textToSpeak }));
            return;
          }
          if (kind === "audio") {
            const b64 = asString(payload?.dataBase64) ?? "";
            const wavBytes = Buffer.from(b64, "base64");
            const transcript = voiceMap.transcribe(wavBytes) ?? asString(payload?.fallbackText) ?? "Hey Grace";
            state.speechTranscripts.push(transcript);
            ws.sendText(JSON.stringify({ type: "transcript", final: true, text: transcript }));
          }
        },
      });
    },
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();
      const body = asRecord(req.body);

      if (req.method === "GET" && req.pathname === "/api/auth/session") {
        sendJson(res, 200, { account: { id: state.accountId, email: state.email } });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/auth/refresh") {
        sendJson(res, 200, { ok: true, account: { id: state.accountId, email: state.email } });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/product/files/scope") {
        const token = bearerToken(req.headers) ?? req.headers.cookie;
        if (!token) {
          sendJson(res, 401, { error: "authentication_required" });
          return;
        }
        sendJson(res, 200, {
          accountId: state.accountId,
          owner: "a".repeat(64),
          session: "b".repeat(64),
        });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/v1/billing/limits") {
        sendJson(res, 200, {
          status: state.subscriptionStatus,
          plan: state.subscriptionStatus === "active" ? "plus_monthly" : "free",
        });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/v1/subscription/redeem") {
        const code = asString(body?.code)?.trim() ?? "";
        if (!code || state.redeemedCodes.includes(code)) {
          sendJson(res, 400, { error: "invalid_or_used_code" });
          return;
        }
        state.redeemedCodes.push(code);
        state.subscriptionStatus = "active";
        sendJson(res, 200, { ok: true, status: state.subscriptionStatus });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/consent") {
        state.speechConsent = true;
        sendJson(res, 200, { ok: true, consent: true });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/session") {
        const sessionId = `00000000-0000-4000-8000-${String(Object.keys(state.speechLeases).length + 1).padStart(12, "0")}`;
        const token = randomToken("lease", 24);
        const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
        state.speechLeases[sessionId] = { sessionId, token, expiresAt, revoked: false };
        const wsOrigin = emulator.origin.replace(/^http/, "ws");
        sendJson(res, 200, {
          sessionId,
          token,
          expiresAt,
          wsUrl: `${wsOrigin}/api/v1/voice/speech/ws?sessionId=${sessionId}`,
        });
        return;
      }
      const revokeMatch = /^\/api\/v1\/voice\/speech\/session\/([^/]+)\/revoke$/.exec(req.pathname);
      if (req.method === "POST" && revokeMatch) {
        const sessionId = revokeMatch[1] ?? "";
        const existing = state.speechLeases[sessionId];
        if (!existing) {
          sendJson(res, 404, { error: "session_not_found" });
          return;
        }
        state.speechLeases[sessionId] = { ...existing, revoked: true };
        sendJson(res, 200, { ok: true, revoked: true });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/status") {
        sendJson(res, 200, {
          accountId: state.accountId,
          provider: "google",
          side: "owner",
          mode: "cloud_managed",
          configured: true,
          connected: true,
          grantedCapabilities: ["gmail.read", "gmail.send", "calendar.read"],
          identity: { email: state.email },
        });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/gmail/triage") {
        sendJson(res, 200, {
          accountId: state.accountId,
          messages: state.mail,
          nextPageToken: null,
        });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/gmail/send") {
        const to = asString(body?.to) ?? "";
        const subject = asString(body?.subject) ?? "";
        const bodyText = asString(body?.bodyText) ?? "";
        state.sentMail.push({ to, subject, bodyText });
        sendJson(res, 200, { ok: true, sentId: `sent-${String(state.sentMail.length)}` });
        return;
      }
      if (req.method === "GET" && req.pathname === "/api/v1/eliza/google/calendar/feed") {
        sendJson(res, 200, {
          accountId: state.accountId,
          events: state.events,
          nextPageToken: null,
        });
        return;
      }
      if (req.method === "POST" && req.pathname === "/api/v1/chat/completions") {
        const model = asString(body?.model) ?? "grace-model";
        const prompt = lastUserPrompt(body);
        const stream = asBoolean(body?.stream) === true;
        const matcher = matchers.get(ctx.namespace);
        const reply = matcher
          ? matcher.match({ model, prompt, stream })
          : JSON.stringify({ text: `Grace heard: ${prompt}`, answers: [], actions: [] });
        state.chatTurns.push({ prompt, reply });
        if (stream) {
          await sendSseStream(res, [
            { data: JSON.stringify({ choices: [{ delta: { content: reply } }] }) },
            { data: "[DONE]" },
          ]);
          return;
        }
        sendJson(res, 200, {
          id: `chatcmpl_${String(state.chatTurns.length)}`,
          model,
          choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
        });
        return;
      }

      sendJson(res, 404, { error: "not_found", path: req.pathname });
    },
  });

  return {
    emulator,
    control: createEmulatorControlClient(emulator.origin),
    origin: emulator.origin,
    setCannedChat: (rules, namespace = emulator.defaultNamespace) => {
      matchers.set(namespace, createCannedMatcher({ name: "grace-cloud-chat", rules, strict: true }));
    },
    stop: () => emulator.stop(),
  };
}
