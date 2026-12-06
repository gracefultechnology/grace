import type { ServerResponse } from "node:http";
import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  sendSseStream,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
  type SseEnvelope,
} from "vibestack/emulate";

interface ScriptableState {
  scriptedReplies: string[];
}

interface ChatCompletionPayload {
  readonly id: string;
  readonly model: string;
  readonly reply: string;
  readonly created: number;
  readonly stream: boolean;
  readonly prompt: string;
  readonly extraFields?: Readonly<Record<string, unknown>>;
  readonly extraUsage?: Readonly<Record<string, unknown>>;
  readonly extraHeaders?: Readonly<Record<string, string>>;
}

export function requestOrigin(req: ParsedRequest): string {
  const proto = req.headers["x-forwarded-proto"]?.split(",")[0]?.trim() || "http";
  return req.headers.host ? `${proto}://${req.headers.host}` : req.url.origin;
}

export function requestCorsHeaders(req: ParsedRequest): Record<string, string> {
  const origin = req.headers.origin;
  if (!origin) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-expose-headers": "Retry-After, Content-Type, ETag, X-Eliza-Admission, X-Vibestack-Namespace",
    vary: "Origin",
  };
}

export function formatEmulatedReply(reply: string, responseFormat: unknown): string {
  const formatType = asString(asRecord(responseFormat)?.type);
  if (formatType !== "json_object") return reply;
  const trimmed = reply.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (asRecord(parsed)) return trimmed;
    } catch {
      return JSON.stringify({ text: reply, isQuestion: trimmed.endsWith("?"), answers: [], actions: [] });
    }
  }
  return JSON.stringify({ text: reply, isQuestion: trimmed.endsWith("?"), answers: [], actions: [] });
}

export function handleScriptControl(req: ParsedRequest, res: ServerResponse, state: ScriptableState): boolean {
  if (req.pathname !== "/__control/script" || req.method !== "POST") return false;
  const body = asRecord(req.body);
  const replies = Array.isArray(body?.replies)
    ? body.replies.filter((item): item is string => typeof item === "string")
    : [];
  state.scriptedReplies = [...replies];
  sendJson(res, 200, { ok: true, queued: replies.length });
  return true;
}

export function checkOptionalBearer(
  req: ParsedRequest,
  res: ServerResponse,
  requireAuth: boolean | undefined,
  unauthorizedBody: unknown,
): boolean {
  if (!requireAuth || bearerToken(req.headers)) return true;
  sendJson(res, 401, unauthorizedBody);
  return false;
}

export function handleOpenAiModelsList(
  req: ParsedRequest,
  res: ServerResponse,
  models: ReadonlyArray<{ readonly id: string; readonly owned_by: string }>,
): boolean {
  return handleModelsList(req, res, models.map((m) => ({ id: m.id, ownedBy: m.owned_by })));
}

export async function sendChatCompletionResponse(res: ServerResponse, payload: ChatCompletionPayload): Promise<void> {
  const { id, model, reply, created, stream, prompt } = payload;
  if (stream) {
    const words = reply.split(" ");
    const frames: SseEnvelope[] = words.map((word, idx) => ({
      data: {
        id,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [
          {
            index: 0,
            delta: {
              ...(idx === 0 ? { role: "assistant" } : {}),
              content: idx === 0 ? word : ` ${word}`,
            },
            finish_reason: null,
          },
        ],
      },
    }));
    frames.push({
      data: {
        id,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      },
    });
    await sendSseStream(res, frames, {
      doneSentinel: true,
      ...(payload.extraHeaders ? { extraHeaders: payload.extraHeaders } : {}),
    });
    return;
  }

  sendJson(
    res,
    200,
    {
      id,
      object: "chat.completion",
      created,
      model,
      choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
      usage: {
        prompt_tokens: Math.max(1, prompt.length),
        completion_tokens: Math.max(1, reply.length),
        total_tokens: Math.max(2, prompt.length + reply.length),
        ...payload.extraUsage,
      },
      ...payload.extraFields,
    },
    payload.extraHeaders,
  );
}

export function readFormOrJson(json: unknown, rawBody: string): Record<string, string> {
  const out: Record<string, string> = {};
  const rec = asRecord(json);
  if (rec) {
    for (const [k, v] of Object.entries(rec)) {
      if (typeof v === "string") out[k] = v;
      else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
    }
    return out;
  }
  const params = new URLSearchParams(rawBody);
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export interface RideDispatchTrip {
  readonly trip_id: string;
  readonly tripRef: string;
  readonly id: string;
  readonly provider: string;
  readonly pickupTimeMin: number;
  readonly mobilityClass: string;
  readonly driverNote: string;
  status: "dispatched" | "cancelled";
  readonly createdAt: string;
  cancelledAt?: string;
}

export interface RideDispatchEmulatorState {
  seq: number;
  trips: Record<string, RideDispatchTrip>;
}

export interface RideDispatchEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
}

export function readIdempotencyKey(req: ParsedRequest): string | undefined {
  const raw = req.headers["idempotency-key"];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

export function replayIdempotentRecord<T extends object>(
  res: ServerResponse,
  idempotencyKey: string | undefined,
  byKey: Record<string, string>,
  records: Record<string, T>,
): boolean {
  const existingId = idempotencyKey ? byKey[idempotencyKey] : undefined;
  const existing = existingId ? records[existingId] : undefined;
  if (!existing) return false;
  sendJson(res, 200, { ...existing, idempotentReplay: true });
  return true;
}

export function requireBearerAuth(
  req: ParsedRequest,
  res: ServerResponse,
  required: boolean | undefined,
  errorBody: unknown,
): boolean {
  if (!required || bearerToken(req.headers)) return false;
  sendJson(res, 401, errorBody);
  return true;
}

export function handleModelsList(
  req: ParsedRequest,
  res: ServerResponse,
  models: readonly { readonly id: string; readonly ownedBy: string }[],
): boolean {
  if (req.method !== "GET" || (req.pathname !== "/v1/models" && req.pathname !== "/models")) return false;
  sendJson(res, 200, {
    object: "list",
    data: models.map((m) => ({ id: m.id, object: "model", created: 0, owned_by: m.ownedBy })),
  });
  return true;
}

export function requireBearerAndList<T>(
  req: ParsedRequest,
  res: ServerResponse,
  requireAuth: boolean,
  listPath: string,
  listKey: string,
  records: Record<string, T>,
): boolean {
  if (!checkOptionalBearer(req, res, requireAuth, { error: "unauthorized", message: "Bearer token required" })) {
    return true;
  }
  if (req.method === "GET" && req.pathname === listPath) {
    sendJson(res, 200, { [listKey]: Object.values(records) });
    return true;
  }
  return false;
}

export async function createRideDispatchEmulator(
  config: { readonly label: string; readonly tripPrefix: string; readonly defaultProvider: string },
  options: RideDispatchEmulatorOptions = {},
): Promise<RunningEmulator<RideDispatchEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  return createEmulatorServer<RideDispatchEmulatorState>({
    options,
    createInitial: () => ({ seq: 0, trips: {} }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (requireBearerAndList(req, res, requireAuth, "/v1/trips", "trips", state.trips)) {
        return;
      }
      if (req.method === "POST" && req.pathname === "/v1/trips") {
        const body = asRecord(req.body);
        const pickupTimeMin = asNumber(body?.pickupTimeMin) ?? 15;
        const mobilityClass = asString(body?.mobilityClass) ?? "Standard";
        const driverNote = asString(body?.driverNote) ?? "";
        const provider = asString(body?.provider) ?? config.defaultProvider;
        if (!Number.isInteger(pickupTimeMin) || pickupTimeMin <= 0) {
          sendJson(res, 400, { error: "invalid_pickup_time" });
          return;
        }
        state.seq += 1;
        const tripRef = `${config.tripPrefix}-${String(state.seq)}`;
        const trip: RideDispatchTrip = {
          trip_id: tripRef,
          tripRef,
          id: tripRef,
          provider,
          pickupTimeMin,
          mobilityClass,
          driverNote,
          status: "dispatched",
          createdAt: new Date(1764000000000 + state.seq * 1000).toISOString(),
        };
        state.trips[tripRef] = trip;
        sendJson(res, 200, trip);
        return;
      }
      const cancelMatch = /^\/v1\/trips\/([^/]+)\/cancel$/.exec(req.pathname);
      if (req.method === "POST" && cancelMatch && cancelMatch[1]) {
        const tripRef = decodeURIComponent(cancelMatch[1]);
        const existing = state.trips[tripRef];
        if (!existing) {
          sendJson(res, 404, { error: "trip_not_found", tripRef });
          return;
        }
        existing.status = "cancelled";
        existing.cancelledAt = new Date(1764000000000 + (state.seq + 1) * 1000).toISOString();
        sendJson(res, 200, { trip_id: tripRef, tripRef, cancelled: true, status: existing.status });
        return;
      }
      const getMatch = /^\/v1\/trips\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && getMatch && getMatch[1]) {
        const tripRef = decodeURIComponent(getMatch[1]);
        const existing = state.trips[tripRef];
        if (!existing) {
          sendJson(res, 404, { error: "trip_not_found", tripRef });
          return;
        }
        sendJson(res, 200, existing);
        return;
      }
      sendJson(res, 404, { error: `Unhandled ${config.label} route: ${req.method} ${req.pathname}` });
    },
  });
}

export function stripWavHeaderToPcm(wavBytes: Buffer, alignEven = false): Buffer {
  let payload = wavBytes;
  if (wavBytes.byteLength >= 44 && wavBytes.subarray(0, 4).toString("ascii") === "RIFF") {
    let offset = 12;
    while (offset + 8 <= wavBytes.byteLength) {
      const id = wavBytes.subarray(offset, offset + 4).toString("ascii");
      const size = wavBytes.readUInt32LE(offset + 4);
      const start = offset + 8;
      if (id === "data") {
        payload = wavBytes.subarray(start, Math.min(wavBytes.byteLength, start + size));
        break;
      }
      offset = start + size + (size % 2);
    }
  }
  if (alignEven && payload.byteLength % 2 !== 0) {
    return payload.subarray(0, payload.byteLength - 1);
  }
  return payload;
}

export async function readResponseJsonOrText(
  response: Response,
): Promise<{ readonly status: number; readonly ok: boolean; readonly data: unknown }> {
  if (response.status === 204) {
    return { status: 204, ok: true, data: null };
  }
  const text = await response.text();
  let data: unknown = null;
  if (text.trim() !== "") {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = text;
    }
  }
  return { status: response.status, ok: response.ok, data };
}
