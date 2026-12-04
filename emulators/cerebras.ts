import {
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createCannedMatcher,
  createEmulatorServer,
  sendJson,
  sendSseStream,
  type CannedRule,
  type EmulatorOptions,
  type RunningEmulator,
  type SseEnvelope,
} from "vibestack/emulate";

export interface CerebrasMessage {
  readonly role: string;
  readonly content: string;
}

export interface CerebrasCompletionRequest {
  readonly model: string;
  readonly messages: readonly CerebrasMessage[];
  readonly stream: boolean;
}

export interface CerebrasEmulatorState {
  completions: number;
  scriptedReplies: string[];
  lastPrompt: string | undefined;
}

export interface CerebrasEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly defaultModel?: string;
  readonly cannedRules?: readonly CannedRule<CerebrasCompletionRequest, string>[];
}

function extractLastUserMessage(messages: readonly CerebrasMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg && msg.role === "user") return msg.content;
  }
  return messages.at(-1)?.content ?? "";
}

function parseMessages(raw: unknown): CerebrasMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: CerebrasMessage[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) continue;
    const role = asString(rec.role) ?? "user";
    const rawContent = rec.content;
    if (typeof rawContent === "string") {
      out.push({ role, content: rawContent });
    } else if (Array.isArray(rawContent)) {
      const joined = rawContent
        .map((part) => {
          const partRec = asRecord(part);
          return partRec ? (asString(partRec.text) ?? "") : "";
        })
        .filter(Boolean)
        .join("\n");
      out.push({ role, content: joined });
    }
  }
  return out;
}

export async function createCerebrasEmulator(
  options: CerebrasEmulatorOptions = {},
): Promise<RunningEmulator<CerebrasEmulatorState>> {
  const defaultModel = options.defaultModel ?? "qwen-3.8-27b";
  const matcher = options.cannedRules
    ? createCannedMatcher<CerebrasCompletionRequest, string>({
        strict: false,
        rules: options.cannedRules,
        fallback: (req) => `Cerebras emulated reply: ${extractLastUserMessage(req.messages)}`,
      })
    : undefined;

  return createEmulatorServer<CerebrasEmulatorState>({
    options,
    createInitial: () => ({
      completions: 0,
      scriptedReplies: [],
      lastPrompt: undefined,
    }),
    onControl: (req, res, ctx) => {
      if (req.pathname === "/__control/script" && req.method === "POST") {
        const body = asRecord(req.body);
        const replies = Array.isArray(body?.replies)
          ? body.replies.filter((item): item is string => typeof item === "string")
          : [];
        ctx.getState().scriptedReplies = [...replies];
        sendJson(res, 200, { ok: true, queued: replies.length });
        return true;
      }
      return false;
    },
    onRequest: async (req, res, ctx) => {
      if (options.requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: { message: "Missing Authorization bearer token", type: "invalid_request_error" } });
        return;
      }
      if (req.method === "GET" && (req.pathname === "/v1/models" || req.pathname === "/models")) {
        sendJson(res, 200, {
          object: "list",
          data: [
            { id: defaultModel, object: "model", owned_by: "cerebras" },
            { id: "llama-3.3-70b", object: "model", owned_by: "cerebras" },
          ],
        });
        return;
      }
      if (req.method === "POST" && (req.pathname === "/v1/chat/completions" || req.pathname === "/chat/completions")) {
        const body = asRecord(req.body);
        const model = asString(body?.model) ?? defaultModel;
        const messages = parseMessages(body?.messages);
        const stream = asBoolean(body?.stream) ?? false;
        const state = ctx.getState();
        state.completions += 1;
        const prompt = extractLastUserMessage(messages);
        state.lastPrompt = prompt;
        const reply =
          state.scriptedReplies.shift() ??
          (matcher ? matcher.match({ model, messages, stream }) : `I heard you say: ${prompt} What would you like to do next?`);
        const id = `chatcmpl-cerebras-${String(state.completions)}`;
        const created = 1764000000 + state.completions;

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
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: reply },
              finish_reason: "stop",
            },
          ],
          usage: {
            prompt_tokens: Math.max(1, prompt.length),
            completion_tokens: Math.max(1, reply.length),
            total_tokens: Math.max(2, prompt.length + reply.length),
          },
        });
        return;
      }
      sendJson(res, 404, { error: { message: `Unhandled Cerebras route: ${req.method} ${req.pathname}`, type: "not_found" } });
    },
  });
}
