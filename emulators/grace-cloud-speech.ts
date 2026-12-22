// spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
import { randomBytes, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import {
  acceptWebSocket,
  asBoolean,
  asRecord,
  asString,
  createWavFixture,
  extractWavTranscriptTag,
  type EmulatorContext,
  type EmulatorWebSocket,
  type ParsedRequest,
} from "vibestack/emulate";
import {
  jsonReply,
  resolveSession,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
} from "./grace-cloud-types.ts";
import { requestOrigin, stripWavHeaderToPcm } from "./shared.ts";
import { playSpeechTurns, type SpeechTurnKind, type SpeechTurnStep } from "./speech-turns.ts";

const SPEECH_TTL_MS = 60_000;
const MAX_PCM_CHUNK = 32_000;
const MAX_UPLINK_CHUNK = 3_200;
const MAX_QUEUED_FRAMES = 64;
const WINDOW_MS = 60_000;
const WINDOW_PCM_BYTES = WINDOW_MS * 32;

const relayEvents: Readonly<Record<Exclude<SpeechTurnKind, "error" | "close">, string>> = {
  start: "start-of-turn",
  update: "transcript-update",
  "eager-end": "eager-end-of-turn",
  resume: "turn-resumed",
  end: "end-of-turn",
};

export function handleSpeechHttpRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
): boolean {
  const body = asRecord(req.body);

  if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/consent") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    state.speechConsentGranted = asBoolean(body?.granted) ?? true;
    jsonReply(req, res, 200, { ok: true, granted: state.speechConsentGranted });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/voice/speech/session") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    if (state.speechMode === "warming") {
      jsonReply(
        req,
        res,
        503,
        { error: "warming", message: "Speech service warming up" },
        { "x-eliza-admission": "warming", "retry-after": "1" },
      );
      return true;
    }
    if (state.speechMode === "allowance_exhausted") {
      jsonReply(req, res, 402, { error: "allowance_exhausted", code: "allowance_exhausted" });
      return true;
    }
    const consentInBody = asBoolean(body?.consent) === true;
    if (!consentInBody && !state.speechConsentGranted) {
      jsonReply(req, res, 403, { error: "speech_consent_required", code: "consent_required" });
      return true;
    }
    if (consentInBody) {
      state.speechConsentGranted = true;
    }
    const dailyLimit = state.subscriptionPlan === "plus_monthly" && state.subscriptionStatus !== "canceled" ? 100 : 10;
    if (state.speechDailySessionsUsed >= dailyLimit) {
      jsonReply(req, res, 402, { error: "daily_limit_reached", code: "allowance_exhausted", limit: dailyLimit });
      return true;
    }
    state.speechDailySessionsUsed += 1;
    state.seq += 1;
    const sessionId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + SPEECH_TTL_MS).toISOString();
    state.speechSessions[sessionId] = { sessionId, token, expiresAt, revoked: false, opened: false, heardPcmBytes: 0, lostPcmBytes: 0 };
    const wsOrigin = requestOrigin(req).replace(/^http/, "ws");
    jsonReply(req, res, 200, {
      version: 1,
      sessionId,
      token,
      expiresAt,
      wsUrl: `${wsOrigin}/api/v1/voice/speech/ws?sessionId=${sessionId}`,
    });
    return true;
  }

  const revokeMatch = /^\/api\/v1\/voice\/speech\/session\/([^/]+)\/revoke$/.exec(req.pathname);
  if (req.method === "POST" && revokeMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const sessionId = decodeURIComponent(revokeMatch[1] ?? "");
    const existing = state.speechSessions[sessionId];
    if (existing) {
      state.speechSessions[sessionId] = { ...existing, revoked: true };
    }
    jsonReply(req, res, 200, { ok: true, sessionId, revoked: true });
    return true;
  }

  return false;
}

async function synthesizePcmFromCartesia(
  text: string,
  options: GraceCloudEmulatorOptions,
  namespace?: string,
): Promise<Buffer> {
  if (options.cartesiaOrigin) {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (namespace) headers["x-vibestack-namespace"] = namespace;
      const response = await fetchImpl(`${options.cartesiaOrigin}/tts/bytes`, {
        method: "POST",
        headers,
        body: JSON.stringify({ transcript: text }),
      });
      if (response.ok) {
        const wav = Buffer.from(await response.arrayBuffer());
        const pcm = stripWavHeaderToPcm(wav, true);
        if (pcm.byteLength >= 2) return pcm;
      }
    } catch {
      const fallbackWav = createWavFixture({ durationMs: 80, sampleRate: 16000, transcriptTag: text });
      return stripWavHeaderToPcm(fallbackWav, true);
    }
  }
  const fallbackWav = createWavFixture({ durationMs: 80, sampleRate: 16000, transcriptTag: text });
  return stripWavHeaderToPcm(fallbackWav, true);
}

async function transcribePcmViaCartesia(
  audioBytes: Buffer,
  options: GraceCloudEmulatorOptions,
  namespace?: string,
): Promise<string> {
  const tagged = extractWavTranscriptTag(audioBytes);
  if (tagged) return tagged;
  if (options.cartesiaOrigin) {
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    try {
      const headers: Record<string, string> = { "content-type": "audio/wav" };
      if (namespace) headers["x-vibestack-namespace"] = namespace;
      const response = await fetchImpl(`${options.cartesiaOrigin}/stt`, {
        method: "POST",
        headers,
        body: new Uint8Array(audioBytes),
      });
      if (response.ok) {
        const parsed = asRecord(await response.json());
        const text = asString(parsed?.text);
        if (text) return text;
      }
    } catch {
      return "I would like to pay my power bill.";
    }
  }
  return "I would like to pay my power bill.";
}

function sendBinarySpeechFrames(ws: EmulatorWebSocket, contextId: string, pcm: Buffer): void {
  const idBuf = Buffer.from(contextId, "utf8");
  if (idBuf.byteLength < 1 || idBuf.byteLength > 64) return;
  for (let offset = 0; offset < pcm.byteLength; offset += MAX_PCM_CHUNK) {
    const slice = pcm.subarray(offset, Math.min(pcm.byteLength, offset + MAX_PCM_CHUNK));
    const evenSlice = slice.byteLength % 2 === 0 ? slice : slice.subarray(0, slice.byteLength - 1);
    if (evenSlice.byteLength < 2) continue;
    const frame = Buffer.allocUnsafe(2 + idBuf.byteLength + evenSlice.byteLength);
    frame[0] = 1;
    frame[1] = idBuf.byteLength;
    idBuf.copy(frame, 2);
    evenSlice.copy(frame, 2 + idBuf.byteLength);
    ws.sendBinary(frame);
  }
}

function orderedOutput(): (step: () => void | Promise<void>) => void {
  let last: Promise<void> = Promise.resolve();
  return (step) => {
    last = last.then(step);
  };
}

export function handleSpeechUpgrade(
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  ctx: EmulatorContext<GraceCloudEmulatorState>,
  options: GraceCloudEmulatorOptions,
): void {
  const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
  if (parsed.pathname !== "/api/v1/voice/speech/ws") {
    socket.destroy();
    return;
  }
  const sessionId = parsed.searchParams.get("sessionId") ?? "";
  const headerNs = typeof req.headers["x-vibestack-namespace"] === "string"
    ? req.headers["x-vibestack-namespace"].trim() || undefined
    : undefined;
  let ownerNamespace: string | undefined = headerNs;
  let ownerState = ctx.getState(ownerNamespace);
  let session = ownerState.speechSessions[sessionId];
  if (!session) {
    for (const ns of ctx.listNamespaces()) {
      const candidate = ctx.getState(ns);
      if (candidate.speechSessions[sessionId]) {
        ownerNamespace = ns;
        ownerState = candidate;
        session = candidate.speechSessions[sessionId];
        break;
      }
    }
  }
  if (!session || session.revoked || session.opened || Date.parse(session.expiresAt) <= Date.now()) {
    socket.write("HTTP/1.1 410 Gone\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  ownerState.speechSessions[sessionId] = { ...session, opened: true };

  let ready = false;
  let errorReasons = false;
  let connected = false;
  let queuedFrames = 0;
  let windowEndsAt = 0;
  let windowPcmBytes = 0;
  let script: readonly SpeechTurnStep[] = [];
  let scriptStarted = false;
  let speaking = false;
  let speechChunks: Buffer[] = [];
  const prepared = new Set<string>();
  let queue: Promise<void> = Promise.resolve();
  const hear = orderedOutput();
  const speak = orderedOutput();
  const refuse = (ws: EmulatorWebSocket, code: "unauthorized" | "unavailable" | "protocol" | "allowance_exhausted"): void => {
    const funding = code === "allowance_exhausted";
    ws.sendText(JSON.stringify({ t: "error", code: funding ? "unavailable" : code, ...(funding && errorReasons ? { reason: code } : {}) }));
    ws.close(funding ? 4402 : 1008, "Speech refused");
  };
  const enqueue = (ws: EmulatorWebSocket, handleFrame: () => void): Promise<void> => {
    queuedFrames += 1;
    if (queuedFrames > MAX_QUEUED_FRAMES) {
      refuse(ws, "protocol");
      return Promise.resolve();
    }
    const next = queue.then(() => {
      try {
        if (ws.isOpen) handleFrame();
      } finally {
        queuedFrames -= 1;
      }
    });
    queue = next.catch(() => undefined);
    return next;
  };
  const connect = (ws: EmulatorWebSocket): void => {
    connected = true;
    ws.sendText(JSON.stringify({ t: "stt", event: { type: "connected" } }));
  };
  const finishTurn = (ws: EmulatorWebSocket): void => {
    const audio = Buffer.concat(speechChunks);
    speechChunks = [];
    speaking = false;
    hear(async () => {
      const transcript = await transcribePcmViaCartesia(audio, options, ownerNamespace);
      ws.sendText(JSON.stringify({ t: "stt", event: { type: "end-of-turn", transcript } }));
    });
  };
  const countPcm = (counter: "heardPcmBytes" | "lostPcmBytes", bytes: number): void => {
    const current = ownerState.speechSessions[sessionId];
    if (current) ownerState.speechSessions[sessionId] = { ...current, [counter]: current[counter] + bytes };
  };
  const admitPcm = (ws: EmulatorWebSocket, bytes: number): boolean => {
    if (bytes < 2 || bytes % 2 !== 0 || bytes > MAX_UPLINK_CHUNK) {
      refuse(ws, "protocol");
      return false;
    }
    if (!connected) {
      countPcm("lostPcmBytes", bytes);
      return false;
    }
    while (Date.now() >= windowEndsAt) {
      windowEndsAt += WINDOW_MS;
      windowPcmBytes = 0;
    }
    if (windowPcmBytes + bytes > WINDOW_PCM_BYTES) {
      refuse(ws, "protocol");
      return false;
    }
    windowPcmBytes += bytes;
    countPcm("heardPcmBytes", bytes);
    return true;
  };
  const playStep = (ws: EmulatorWebSocket, step: SpeechTurnStep): void => {
    if (step.kind === "error") refuse(ws, "unavailable");
    else if (step.kind === "close") socket.destroy();
    else ws.sendText(JSON.stringify({ t: "stt", event: { type: relayEvents[step.kind], transcript: step.transcript } }));
  };

  acceptWebSocket(req, socket, {
    head,
    onBinary: (data, ws) =>
      enqueue(ws, () => {
        if (!ready) {
          refuse(ws, "unavailable");
          return;
        }
        if (!admitPcm(ws, data.byteLength)) return;
        const silent = data.every((byte) => byte === 0);
        if (script.length > 0) {
          if (silent || scriptStarted) return;
          scriptStarted = true;
          void playSpeechTurns(script, () => ws.isOpen, (step) => { playStep(ws, step); });
          return;
        }
        if (!silent) {
          if (!speaking) {
            speaking = true;
            speechChunks = [data];
            hear(() => { ws.sendText(JSON.stringify({ t: "stt", event: { type: "start-of-turn", transcript: "" } })); });
          } else {
            speechChunks.push(data);
          }
          if (extractWavTranscriptTag(data)) finishTurn(ws);
          return;
        }
        if (speaking) finishTurn(ws);
      }),
    onText: (raw, ws) =>
      enqueue(ws, () => {
        let msg: Record<string, unknown> | undefined;
        try {
          msg = asRecord(JSON.parse(raw) as unknown);
        } catch {
          refuse(ws, "unavailable");
          return;
        }
        const tag = asString(msg?.t);
        if (!ready) {
          if (tag !== "hello" || asString(msg?.token) !== session.token) {
            refuse(ws, "unauthorized");
            return;
          }
          errorReasons = asBoolean(msg?.errorReasons) === true;
          if (ownerState.speechMode === "ws_allowance_exhausted") {
            refuse(ws, "allowance_exhausted");
            return;
          }
          ready = true;
          ws.sendText(
            JSON.stringify({
              t: "ready",
              version: 1,
              sampleRate: 16000,
              channels: 1,
              expiresAt: session.expiresAt,
            }),
          );
          windowEndsAt = Date.now() + WINDOW_MS;
          script = ownerState.speechTurns;
          ownerState.speechTurns = [];
          if (ownerState.speechConnectedAfterMs === 0) connect(ws);
          else void delay(ownerState.speechConnectedAfterMs).then(() => { if (ws.isOpen) connect(ws); });
          return;
        }
        if (tag === "stop") {
          ws.close(1000, "Speech stopped");
          return;
        }
        const id = asString(msg?.id) ?? "";
        if (!id) {
          refuse(ws, "unavailable");
          return;
        }
        if ((tag === "prepare" || tag === "tts") && !prepared.has(id)) {
          prepared.add(id);
          ws.sendText(JSON.stringify({ t: "tts_prepared", id }));
        }
        if (tag === "prepare") return;
        if (tag === "tts") {
          const text = asString(msg?.text) ?? "";
          const flush = asBoolean(msg?.flush) === true;
          speak(async () => {
            sendBinarySpeechFrames(ws, id, await synthesizePcmFromCartesia(text, options, ownerNamespace));
            if (flush) ws.sendText(JSON.stringify({ t: "flush_complete", id }));
          });
          return;
        }
        if (tag === "finish" || tag === "cancel") {
          speak(() => { ws.sendText(JSON.stringify({ t: "complete", id })); });
          return;
        }
        refuse(ws, "unavailable");
      }),
  });
}
