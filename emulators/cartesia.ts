import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import {
  acceptWebSocket,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  createEmulatorServer,
  createVoiceTranscriptMap,
  createWavFixture,
  extractWavTranscriptTag,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type EmulatorWebSocket,
  type RunningEmulator,
} from "vibestack/emulate";
import { stripWavHeaderToPcm } from "./shared.ts";
import { parseSpeechTurns, playSpeechTurns, type SpeechTurnKind, type SpeechTurnStep } from "./speech-turns.ts";

const turnDefaults = { start_threshold: 0.8, eager_end_threshold: 0.6, end_threshold: 0.3, end_timeout_ms: 5600 };
type TurnSettings = typeof turnDefaults;
const turnRanges: Readonly<Record<keyof TurnSettings, readonly [number, number]>> = {
  start_threshold: [0.5, 0.9],
  eager_end_threshold: [0.3, 0.8],
  end_threshold: [0.05, 0.5],
  end_timeout_ms: [640, 11_200],
};
const turnFields = ["start_threshold", "eager_end_threshold", "end_threshold", "end_timeout_ms"] as const;
const turnTypes: Readonly<Record<SpeechTurnKind, string>> = {
  start: "turn.start",
  update: "turn.update",
  "eager-end": "turn.eager_end",
  resume: "turn.resume",
  end: "turn.end",
  error: "error",
  close: "close",
};

export interface CartesiaEmulatorState {
  ttsCalls: number;
  sttCalls: number;
  wsSessions: number;
  lastTranscript: string | undefined;
  scriptedTranscripts: string[];
  scriptedTurns: readonly SpeechTurnStep[];
  turnSettings: TurnSettings;
}

export interface CartesiaEmulatorOptions extends EmulatorOptions {
  readonly defaultVoiceId?: string;
  readonly defaultModelId?: string;
}

function mergedTurnSettings(current: TurnSettings, given: Readonly<Record<string, unknown>>): TurnSettings | undefined {
  const next = { ...current };
  for (const field of turnFields) {
    if (given[field] === undefined) continue;
    const value = asNumber(given[field]);
    const [least, most] = turnRanges[field];
    if (value === undefined || value < least || value > most) return undefined;
    next[field] = value;
  }
  return next.end_threshold < next.eager_end_threshold && next.eager_end_threshold < next.start_threshold ? next : undefined;
}

function serveTurns(
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  state: CartesiaEmulatorState,
  query: URLSearchParams,
  transcribe: (audio: Buffer) => string | undefined,
): void {
  const asked = Object.fromEntries(turnFields.flatMap((field) => {
    const value = query.get(`turn_${field}`);
    return value === null ? [] : [[field, Number(value)]];
  }));
  const opened = mergedTurnSettings(turnDefaults, asked);
  if (opened === undefined || query.get("encoding") !== "pcm_s16le" || query.get("sample_rate") !== "16000") {
    socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    return;
  }
  state.wsSessions += 1;
  state.turnSettings = opened;
  const requestId = randomUUID();
  let settings = opened;
  let turns = 0;
  let speech: Buffer[] = [];
  let script: readonly SpeechTurnStep[] = [];
  const send = (ws: EmulatorWebSocket, step: Pick<SpeechTurnStep, "kind" | "transcript">) => {
    if (step.kind === "close") {
      socket.destroy();
      return;
    }
    if (step.kind === "error") {
      ws.sendText(JSON.stringify({ type: "error", status_code: 500, title: "Scripted failure", message: "Scripted failure", request_id: requestId }));
      ws.close(1011, "Scripted failure");
      return;
    }
    if (step.kind === "start") turns += 1;
    const worded = step.kind !== "start" && step.kind !== "resume";
    if (step.kind === "end") state.lastTranscript = step.transcript;
    ws.sendText(JSON.stringify({ type: turnTypes[step.kind], request_id: requestId, turn_id: `${requestId}-${turns}`, ...(worded ? { transcript: step.transcript } : {}) }));
  };
  const finish = (ws: EmulatorWebSocket) => {
    const audio = Buffer.concat(speech);
    speech = [];
    const transcript = extractWavTranscriptTag(audio) ?? state.scriptedTranscripts.shift() ?? transcribe(audio) ?? "Hello Grace";
    send(ws, { kind: "update", transcript });
    send(ws, { kind: "end", transcript });
  };
  const refuse = (ws: EmulatorWebSocket, message: string) => {
    ws.sendText(JSON.stringify({ type: "error", status_code: 400, title: "Invalid message", message, request_id: requestId }));
  };
  const accepted = acceptWebSocket(req, socket, {
    head,
    onBinary: (data, ws) => {
      state.sttCalls += 1;
      const silent = data.every((byte) => byte === 0);
      if (script.length === 0 && !silent && state.scriptedTurns.length > 0) {
        script = state.scriptedTurns;
        state.scriptedTurns = [];
        void playSpeechTurns(script, () => ws.isOpen, (step) => { send(ws, step); });
      }
      if (script.length > 0) return;
      if (!silent) {
        if (speech.length === 0) send(ws, { kind: "start", transcript: "" });
        speech.push(data);
      }
      if (speech.length > 0 && (silent || extractWavTranscriptTag(data) !== undefined)) finish(ws);
    },
    onText: (raw, ws) => {
      let message: Record<string, unknown> | undefined;
      try {
        message = asRecord(JSON.parse(raw) as unknown);
      } catch {
        refuse(ws, "The message is not JSON");
        return;
      }
      if (message?.type === "close") {
        if (speech.length > 0) finish(ws);
        ws.close(1000);
        return;
      }
      const turn = message?.turn === undefined ? {} : asRecord(message.turn);
      const merged = message?.type === "config" && turn !== undefined ? mergedTurnSettings(settings, turn) : undefined;
      if (merged === undefined) {
        refuse(ws, "The message is not a valid config or close");
        return;
      }
      settings = merged;
      state.turnSettings = merged;
    },
  });
  accepted.sendText(JSON.stringify({ type: "connected", request_id: requestId }));
}

export async function createCartesiaEmulator(
  options: CartesiaEmulatorOptions = {},
): Promise<RunningEmulator<CartesiaEmulatorState>> {
  const defaultVoiceId = options.defaultVoiceId ?? "273f9ef7-9fc2-4def-88bb-ab108c6249ca";
  const defaultModelId = options.defaultModelId ?? "sonic-3.6";
  const transcripts = createVoiceTranscriptMap([
    "Check my email from Dr. Patel.",
    "What is on my calendar tomorrow?",
    "Turn up the volume.",
  ]);

  return createEmulatorServer<CartesiaEmulatorState>({
    options,
    createInitial: () => ({
      ttsCalls: 0,
      sttCalls: 0,
      wsSessions: 0,
      lastTranscript: undefined,
      scriptedTranscripts: [],
      scriptedTurns: [],
      turnSettings: turnDefaults,
    }),
    onControl: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/transcript") {
        const body = asRecord(req.body);
        const list = asStringArray(body?.transcripts);
        const single = asString(body?.transcript);
        const queued = list ?? (single ? [single] : []);
        ctx.getState().scriptedTranscripts = [...queued];
        sendJson(res, 200, { ok: true, queued: queued.length });
        return true;
      }
      if (req.method === "POST" && req.pathname === "/__control/turns") {
        const turns = parseSpeechTurns(asRecord(req.body)?.turns);
        if (turns === undefined) {
          sendJson(res, 400, { error: "invalid speech turns" });
          return true;
        }
        ctx.getState().scriptedTurns = turns;
        sendJson(res, 200, { ok: true, queued: turns.length });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (req.method === "GET" && req.pathname === "/voices") {
        sendJson(res, 200, {
          data: [
            {
              id: defaultVoiceId,
              name: "Grace Warm Voice",
              language: "en",
              model_id: defaultModelId,
            },
          ],
        });
        return;
      }
      if (req.method === "POST" && req.pathname === "/tts/bytes") {
        const body = asRecord(req.body);
        const transcript = asString(body?.transcript) ?? "Hello from Grace.";
        state.ttsCalls += 1;
        state.lastTranscript = transcript;
        const wav = createWavFixture({ durationMs: 120, sampleRate: 16000, transcriptTag: transcript });
        sendBytes(res, 200, wav, "audio/wav");
        return;
      }
      if (req.method === "POST" && req.pathname === "/stt") {
        state.sttCalls += 1;
        const tagged = extractWavTranscriptTag(req.rawBytes);
        const scripted = !tagged ? state.scriptedTranscripts.shift() : undefined;
        const mapped = transcripts.transcribe(req.rawBytes);
        const body = asRecord(req.body);
        const text = tagged ?? scripted ?? mapped ?? asString(body?.transcript) ?? "Hello Grace";
        state.lastTranscript = text;
        sendJson(res, 200, { text, language: "en", duration: 0.4 });
        return;
      }
      sendJson(res, 404, { error: `Unhandled Cartesia route: ${req.method} ${req.pathname}` });
    },
    onUpgrade: (req, socket, head, ctx) => {
      const { pathname, searchParams } = new URL(req.url ?? "/", "http://127.0.0.1");
      if (pathname === "/stt/turns/websocket") {
        serveTurns(req, socket, head, ctx.getState(), searchParams, (audio) => transcripts.transcribe(audio));
        return;
      }
      if (pathname !== "/tts/websocket" && pathname !== "/stt/websocket") {
        socket.destroy();
        return;
      }
      const state = ctx.getState();
      state.wsSessions += 1;
      acceptWebSocket(req, socket, {
        head,
        onText: (data, ws) => {
          if (pathname === "/tts/websocket") {
            let contextId = "ctx-1";
            let transcript = "Hello from Grace.";
            let container = "wav";
            try {
              const parsed = asRecord(JSON.parse(data) as unknown);
              contextId = asString(parsed?.context_id) ?? contextId;
              transcript = asString(parsed?.transcript) ?? transcript;
              container = asString(asRecord(parsed?.output_format)?.container) ?? "wav";
            } catch {
              transcript = data;
            }
            state.ttsCalls += 1;
            state.lastTranscript = transcript;
            const wav = createWavFixture({ durationMs: 80, sampleRate: 16000, transcriptTag: transcript });
            const audio = container === "raw" ? stripWavHeaderToPcm(wav) : wav;
            ws.sendText(JSON.stringify({ type: "chunk", context_id: contextId, data: audio.toString("base64"), done: false }));
            ws.sendText(JSON.stringify({ type: "done", context_id: contextId, done: true }));
            return;
          }
          state.sttCalls += 1;
          let text: string;
          try {
            const parsed = asRecord(JSON.parse(data) as unknown);
            if (asString(parsed?.type) === "finalize") {
              ws.sendText(JSON.stringify({ type: "done", is_final: true }));
              return;
            }
            text = asString(parsed?.text) ?? data;
          } catch {
            text = data;
          }
          state.lastTranscript = text;
          ws.sendText(JSON.stringify({ type: "transcript", is_final: true, text, language: "en" }));
        },
        onBinary: (data, ws) => {
          state.sttCalls += 1;
          const tagged = extractWavTranscriptTag(data);
          const scripted = !tagged ? state.scriptedTranscripts.shift() : undefined;
          const text = tagged ?? scripted ?? transcripts.transcribe(data) ?? "Hello Grace";
          state.lastTranscript = text;
          ws.sendText(JSON.stringify({ type: "transcript", is_final: true, text, language: "en" }));
        },
      });
    },
  });
}
