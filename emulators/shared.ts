import type { ServerResponse } from "node:http";
import { asRecord, asString, bearerToken, sendJson, sendSseStream, type ParsedRequest, type SseEnvelope } from "vibestack/emulate";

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

export function handleScriptControl(
  req: ParsedRequest,
  res: ServerResponse,
  ctx: { getState(): ScriptableState },
): boolean {
  if (req.pathname !== "/__control/script" || req.method !== "POST") return false;
  const body = asRecord(req.body);
  const replies = Array.isArray(body?.replies)
    ? body.replies.filter((item): item is string => typeof item === "string")
    : [];
  ctx.getState().scriptedReplies = [...replies];
  sendJson(res, 200, { ok: true, queued: replies.length });
  return true;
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
