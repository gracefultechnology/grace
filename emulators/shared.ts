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
}

export interface DraftRecord {
  readonly id: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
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
    await sendSseStream(res, frames, { doneSentinel: true });
    return;
  }

  sendJson(res, 200, {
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
  });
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

export function buildDraftRecord(seq: number, body: Record<string, unknown> | undefined): DraftRecord {
  return {
    id: `draft-${String(seq)}`,
    to: asString(body?.to) ?? "",
    subject: asString(body?.subject) ?? "",
    body: asString(body?.body) ?? "",
  };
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
