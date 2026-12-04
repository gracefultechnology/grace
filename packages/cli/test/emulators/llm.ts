import {
  asBoolean,
  asRecord,
  asString,
  createCannedMatcher,
  createEmulatorControlClient,
  createEmulatorServer,
  sendJson,
  sendSseStream,
  UnmatchedCannedRequestError,
  type CannedMatcher,
  type CannedRule,
  type EmulatorControlClient,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface LlmChatRequest {
  readonly provider: "openai" | "cerebras" | "cloudflare" | "ollama";
  readonly model: string;
  readonly prompt: string;
  readonly stream: boolean;
}

export interface LlmEmulatorState {
  accountId: string;
  calls: { readonly provider: string; readonly model: string; readonly prompt: string; readonly reply: string }[];
}

export interface LlmEmulatorHandle {
  readonly emulator: RunningEmulator<LlmEmulatorState>;
  readonly control: EmulatorControlClient;
  readonly origin: string;
  readonly setRules: (rules: readonly CannedRule<LlmChatRequest, string>[], namespace?: string) => void;
  readonly stop: () => Promise<void>;
}

function extractPrompt(body: Record<string, unknown> | undefined): string {
  const direct = asString(body?.prompt);
  if (direct !== undefined) return direct;
  const messages: readonly unknown[] = Array.isArray(body?.messages) ? body.messages : [];
  const lastUser = [...messages].reverse().map((item) => asRecord(item)).find((rec) => asString(rec?.role) === "user");
  return asString(lastUser?.content) ?? "";
}

async function respondChat(
  res: Parameters<typeof sendJson>[0],
  id: string,
  model: string,
  reply: string,
  stream: boolean,
): Promise<void> {
  if (stream) {
    const deltaFrame = JSON.stringify({ choices: [{ delta: { content: reply } }] });
    await sendSseStream(res, [{ data: deltaFrame }, { data: "[DONE]" }]);
    return;
  }
  sendJson(res, 200, {
    id,
    model,
    choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
    usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12 },
  });
}

export async function startLlmEmulator(options?: EmulatorOptions): Promise<LlmEmulatorHandle> {
  const matchers = new Map<string, CannedMatcher<LlmChatRequest, string>>();

  const emulator = await createEmulatorServer<LlmEmulatorState>({
    ...(options ? { options } : {}),
    createInitial: () => ({
      accountId: "cf_acct_emulated_01",
      calls: [],
    }),
    onReset: (params, ctx) => {
      if (asBoolean(params.all) === true) {
        matchers.clear();
      } else {
        matchers.delete(ctx.namespace);
      }
    },
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();
      const body = asRecord(req.body);

      if (req.method === "GET" && req.pathname === "/client/v4/accounts") {
        sendJson(res, 200, {
          success: true,
          result: [{ id: state.accountId, name: "Emulated Grace Account" }],
        });
        return;
      }

      const cfRun = /^\/client\/v4\/accounts\/([^/]+)\/ai\/run\/(.+)$/.exec(req.pathname);
      const cfChat = /^\/client\/v4\/accounts\/([^/]+)\/ai\/v1\/chat\/completions$/.exec(req.pathname);
      const isOpenAiCompat = req.pathname === "/v1/chat/completions" || Boolean(cfChat);

      if (req.method === "POST" && (isOpenAiCompat || Boolean(cfRun))) {
        const provider: LlmChatRequest["provider"] = cfRun || cfChat ? "cloudflare" : "openai";
        const model = cfRun ? decodeURIComponent(cfRun[2] ?? "") : (asString(body?.model) ?? "emulated-model");
        const prompt = extractPrompt(body);
        const stream = asBoolean(body?.stream) === true;
        const matcher = matchers.get(ctx.namespace);
        let reply: string;
        try {
          reply = matcher ? matcher.match({ provider, model, prompt, stream }) : `emulated:${prompt}`;
        } catch (error) {
          if (error instanceof UnmatchedCannedRequestError) {
            sendJson(res, 400, { error: "unmatched_canned_request", message: error.message });
            return;
          }
          throw error;
        }
        state.calls.push({ provider, model, prompt, reply });

        if (cfRun) {
          sendJson(res, 200, { success: true, result: { response: reply } });
          return;
        }
        await respondChat(res, `cmpl_${String(state.calls.length)}`, model, reply, stream);
        return;
      }

      sendJson(res, 404, { error: "not_found", path: req.pathname });
    },
  });

  const control = createEmulatorControlClient(emulator.origin);
  return {
    emulator,
    control,
    origin: emulator.origin,
    setRules: (rules, namespace = emulator.defaultNamespace) => {
      matchers.set(namespace, createCannedMatcher({ name: "cli-llm", rules, strict: true }));
    },
    stop: () => emulator.stop(),
  };
}
