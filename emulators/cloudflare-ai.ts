import {
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendJson,
  sendSseStream,
  type EmulatorOptions,
  type RunningEmulator,
  type SseEnvelope,
} from "vibestack/emulate";

export interface CloudflareAiEmulatorState {
  runs: number;
  scriptedReplies: string[];
  accountId: string;
}

export interface CloudflareAiEmulatorOptions extends EmulatorOptions {
  readonly accountId?: string;
  readonly requireAuth?: boolean;
}

function deterministicVector(text: string, size = 16): number[] {
  const out: number[] = [];
  for (let i = 0; i < size; i += 1) {
    const ch = text.charCodeAt(i % Math.max(1, text.length)) || 97;
    out.push(Number((((ch * 31 + i * 13) % 200 - 100) / 100).toFixed(4)));
  }
  return out;
}

function promptFromBody(body: Record<string, unknown> | undefined): string {
  const direct = asString(body?.prompt);
  if (direct) return direct;
  const messages = body?.messages;
  if (Array.isArray(messages)) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const rec = asRecord(messages[i]);
      if (rec && asString(rec.role) === "user") {
        const content = asString(rec.content);
        if (content) return content;
      }
    }
  }
  return "emulated cloudflare prompt";
}

export async function createCloudflareAiEmulator(
  options: CloudflareAiEmulatorOptions = {},
): Promise<RunningEmulator<CloudflareAiEmulatorState>> {
  const defaultAccountId = options.accountId ?? "cf-emu-account-001";

  return createEmulatorServer<CloudflareAiEmulatorState>({
    options,
    createInitial: () => ({
      runs: 0,
      scriptedReplies: [],
      accountId: defaultAccountId,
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
        sendJson(res, 401, { success: false, errors: [{ code: 10000, message: "Authentication error" }] });
        return;
      }
      const state = ctx.getState();
      if (req.method === "GET" && req.pathname === "/client/v4/accounts") {
        sendJson(res, 200, {
          success: true,
          errors: [],
          messages: [],
          result: [{ id: state.accountId, name: "Grace Emulated Account" }],
        });
        return;
      }
      const body = asRecord(req.body);
      const chatMatch = /^\/client\/v4\/accounts\/[^/]+\/ai\/v1\/chat\/completions$/.exec(req.pathname);
      if (req.method === "POST" && chatMatch) {
        state.runs += 1;
        const prompt = promptFromBody(body);
        const reply = state.scriptedReplies.shift() ?? `Cloudflare AI reply: ${prompt}`;
        const model = asString(body?.model) ?? "@cf/qwen/qwen3.8-27b";
        const id = `cf-chat-${String(state.runs)}`;
        if (asBoolean(body?.stream)) {
          const frames: SseEnvelope[] = [
            {
              data: {
                id,
                object: "chat.completion.chunk",
                model,
                choices: [{ index: 0, delta: { role: "assistant", content: reply }, finish_reason: null }],
              },
            },
            {
              data: {
                id,
                object: "chat.completion.chunk",
                model,
                choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
              },
            },
          ];
          await sendSseStream(res, frames, { doneSentinel: true });
          return;
        }
        sendJson(res, 200, {
          id,
          object: "chat.completion",
          created: 1764000000 + state.runs,
          model,
          choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
          usage: { prompt_tokens: prompt.length, completion_tokens: reply.length, total_tokens: prompt.length + reply.length },
        });
        return;
      }
      const runMatch = /^\/client\/v4\/accounts\/[^/]+\/ai\/run\/(.+)$/.exec(req.pathname);
      if (req.method === "POST" && runMatch) {
        state.runs += 1;
        const modelId = runMatch[1] ?? "";
        if (modelId.includes("bge") || modelId.includes("embed")) {
          const rawText = body?.text;
          const texts = Array.isArray(rawText)
            ? rawText.filter((item): item is string => typeof item === "string")
            : [typeof rawText === "string" ? rawText : ""];
          sendJson(res, 200, {
            success: true,
            errors: [],
            messages: [],
            result: { shape: [texts.length, 16], data: texts.map((t) => deterministicVector(t)) },
          });
          return;
        }
        const prompt = promptFromBody(body);
        const reply = state.scriptedReplies.shift() ?? `Cloudflare AI (${modelId}): ${prompt}`;
        sendJson(res, 200, {
          success: true,
          errors: [],
          messages: [],
          result: { response: reply },
        });
        return;
      }
      sendJson(res, 404, { success: false, errors: [{ code: 404, message: `Unhandled Cloudflare AI route: ${req.method} ${req.pathname}` }] });
    },
  });
}
