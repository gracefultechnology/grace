import {
  asBoolean,
  asRecord,
  asString,
  bearerToken,
  createCannedMatcher,
  createEmulatorServer,
  sendJson,
  type CannedRule,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";
import { handleScriptControl, sendChatCompletionResponse } from "./shared.ts";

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
    onControl: (req, res, ctx) => handleScriptControl(req, res, ctx.getState()),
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
        await sendChatCompletionResponse(res, {
          id: `chatcmpl-cerebras-${String(state.completions)}`,
          model,
          reply,
          created: 1764000000 + state.completions,
          stream,
          prompt,
        });
        return;
      }
      sendJson(res, 404, { error: { message: `Unhandled Cerebras route: ${req.method} ${req.pathname}`, type: "not_found" } });
    },
  });
}
