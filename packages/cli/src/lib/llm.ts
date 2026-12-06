import * as Redacted from "effect/Redacted";
import { resolveCloudflareClefModel } from "./cloudflare-ai.ts";

export type LlmProvider = "cerebras" | "openai" | "ollama" | "cloudflare-clef" | "cloudflare-qwen";

export type LlmConfig = {
  readonly provider: LlmProvider;
  readonly baseUrl: string;
  readonly apiKey: Redacted.Redacted<string>;
  readonly model: string;
  readonly maxTokens: number;
  readonly disableReasoning: boolean;
  readonly reasoningEffort?: "low" | "medium" | "high";
  readonly clefSelector?: "clef" | "clef-flash" | "clef-omni";
};

export function llmApiKey(config: LlmConfig): string {
  return Redacted.value(config.apiKey);
}

function parseLlmProvider(raw: string | undefined): LlmProvider {
  if (
    raw === "cerebras" ||
    raw === "openai" ||
    raw === "ollama" ||
    raw === "cloudflare-clef" ||
    raw === "cloudflare-qwen"
  ) {
    return raw;
  }
  if (raw === undefined || raw === "") {
    if (process.env.CEREBRAS_API_KEY) return "cerebras";
    if (process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN) return "cloudflare-clef";
    if (process.env.OPENAI_API_KEY) return "openai";
    return "ollama";
  }
  throw new Error(
    `Unsupported LLM provider "${raw}". Expected cerebras, openai, ollama, cloudflare-clef, or cloudflare-qwen.`,
  );
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

export function resolveLlmConfig(options: {
  readonly provider?: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly maxTokens?: number;
}): LlmConfig {
  const provider = parseLlmProvider(options.provider);
  if (provider === "cerebras") {
    const model = options.model ?? process.env.GRACE_LLM_MODEL ?? "qwen-3.8-27b";
    const isGptOss = /gpt-oss/iu.test(model);
    return {
      provider,
      baseUrl: stripTrailingSlashes(options.baseUrl ?? process.env.CEREBRAS_BASE_URL ?? "https://api.cerebras.ai/v1"),
      apiKey: Redacted.make(process.env.CEREBRAS_API_KEY ?? ""),
      model,
      maxTokens: options.maxTokens ?? 2048,
      disableReasoning: !isGptOss,
      ...(isGptOss ? { reasoningEffort: "low" as const } : {}),
    };
  }
  if (provider === "cloudflare-clef") {
    const spec = resolveCloudflareClefModel(options.model ?? process.env.GRACE_LLM_MODEL);
    return {
      provider,
      baseUrl: stripTrailingSlashes(options.baseUrl ?? process.env.CLOUDFLARE_API_BASE_URL ?? "https://api.cloudflare.com/client/v4"),
      apiKey: Redacted.make(""),
      model: spec.modelId,
      maxTokens: options.maxTokens ?? 1024,
      disableReasoning: true,
      clefSelector: spec.modelSelector,
    };
  }
  if (provider === "cloudflare-qwen") {
    const model = options.model ?? process.env.GRACE_LLM_MODEL ?? "@cf/qwen/qwen3.8-27b";
    return {
      provider,
      baseUrl: stripTrailingSlashes(options.baseUrl ?? process.env.CLOUDFLARE_API_BASE_URL ?? "https://api.cloudflare.com/client/v4"),
      apiKey: Redacted.make(""),
      model,
      maxTokens: options.maxTokens ?? 1024,
      disableReasoning: true,
    };
  }
  if (provider === "openai") {
    const model = options.model ?? process.env.GRACE_LLM_MODEL ?? "gpt-4o-mini";
    return {
      provider,
      baseUrl: stripTrailingSlashes(options.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"),
      apiKey: Redacted.make(process.env.OPENAI_API_KEY ?? ""),
      model,
      maxTokens: options.maxTokens ?? 2048,
      disableReasoning: false,
    };
  }
  return {
    provider,
    baseUrl: stripTrailingSlashes(options.baseUrl ?? process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434/v1"),
    apiKey: Redacted.make(process.env.OLLAMA_API_KEY ?? "ollama"),
    model: options.model ?? process.env.GRACE_LLM_MODEL ?? "qwen2.5:14b",
    maxTokens: options.maxTokens ?? 2048,
    disableReasoning: false,
  };
}
