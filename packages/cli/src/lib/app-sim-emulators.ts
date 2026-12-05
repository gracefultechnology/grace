import path from "node:path";
import { pathToFileURL } from "node:url";
import type { GmailAuditSummary } from "./app-sim-capture.ts";
import { createCloudflareClient } from "./cloudflare-ai.ts";
import { asString, isRecord } from "./guards.ts";
import { llmApiKey, type LlmConfig } from "./llm.ts";
import { redactPii } from "./walkthrough-runner.ts";

export type GraceCloudLlmUpstreamMode = "cerebras-live" | "openai-live" | "ollama-live" | "emulator";

export type GraceCloudLlmUpstream = {
  readonly mode: GraceCloudLlmUpstreamMode;
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly model?: string;
  readonly maxTokens?: number;
  readonly disableReasoning?: boolean;
  readonly reasoningEffort?: "none" | "low" | "medium" | "high";
  readonly temperature?: number;
  readonly fetchImpl?: typeof fetch;
};

export type GraceCloudLlmAuditEvent = {
  readonly callIndex: number;
  readonly timestamp: string;
  readonly mode: GraceCloudLlmUpstreamMode;
  readonly endpoint: string;
  readonly requestedModel: string;
  readonly responseModel: string;
  readonly responseId: string;
  readonly httpStatus: number;
  readonly latencyMs: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly streamed: boolean;
  readonly bypassed: false;
  readonly messageCount: number;
  readonly systemPromptChars: number;
  readonly lastUserMessage: string;
  readonly rawAssistantText: string;
};

export type StartDevelopEmulatorsOptions = {
  readonly llmUpstream?: GraceCloudLlmUpstream;
  readonly onLlmAudit?: (event: GraceCloudLlmAuditEvent) => void;
  readonly googleEmail?: string;
  readonly accountEmail?: string;
  readonly accountName?: string;
  readonly webOrigin?: string;
  readonly seedGoogleMessages?: boolean;
  readonly defaultSessionToken?: string;
  readonly fetchImpl?: typeof fetch;
};

export type RunningEmulatorHandle = {
  readonly origin: string;
  readonly stop: () => Promise<void>;
  readonly reset: (namespace?: string) => void;
};

export type DevelopEmulatorsHandle = {
  readonly graceCloud: RunningEmulatorHandle;
  readonly cerebras: RunningEmulatorHandle;
  readonly cartesia: RunningEmulatorHandle;
  readonly google: RunningEmulatorHandle;
  readonly mailProviders: RunningEmulatorHandle;
  readonly stripe: RunningEmulatorHandle;
  readonly dnsAutoconfig: RunningEmulatorHandle;
  readonly connectivity: RunningEmulatorHandle;
  readonly redisRest: RunningEmulatorHandle;
  readonly cloudflareAi: RunningEmulatorHandle;
  readonly openai: RunningEmulatorHandle;
  readonly defaultSessionToken: string;
  readonly defaultAccountId: string;
  readonly defaultGoogleGrantId: string;
  readonly origins: readonly string[];
  readonly resetAll: (namespace?: string) => void;
  readonly stopAll: () => Promise<void>;
};

export async function resolveGraceCloudLlmUpstream(args: {
  readonly rootDir: string;
  readonly llm: LlmConfig;
  readonly fetchImpl?: typeof fetch;
}): Promise<GraceCloudLlmUpstream> {
  const { rootDir, llm, fetchImpl } = args;
  if (llm.provider === "cloudflare-clef") {
    throw new Error(
      "Provider cloudflare-clef is a decision model and cannot bypass apps/app chat completions. Use cerebras, cloudflare-qwen, openai, or ollama in full-app mode.",
    );
  }
  if (llm.provider === "cloudflare-qwen") {
    const cfClient = createCloudflareClient({ rootDir, ...(fetchImpl ? { fetchImpl } : {}) });
    const chatUrl = await cfClient.createOpenAiEndpoint();
    const baseUrl = chatUrl.replace(/\/chat\/completions\/?$/u, "");
    const cfFetch: typeof fetch = (input, init) => {
      const target = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      return cfClient.fetchOpenAiChat(target, init);
    };
    return {
      mode: "openai-live",
      baseUrl,
      model: llm.model,
      maxTokens: llm.maxTokens,
      disableReasoning: llm.disableReasoning,
      temperature: 0,
      fetchImpl: cfFetch,
    };
  }
  const mode: GraceCloudLlmUpstreamMode =
    llm.provider === "cerebras"
      ? "cerebras-live"
      : llm.provider === "ollama"
        ? "ollama-live"
        : "openai-live";
  const apiKey = llmApiKey(llm);
  return {
    mode,
    baseUrl: llm.baseUrl,
    ...(apiKey ? { apiKey } : {}),
    model: llm.model,
    maxTokens: llm.maxTokens,
    disableReasoning: llm.disableReasoning,
    ...(llm.reasoningEffort ? { reasoningEffort: llm.reasoningEffort } : {}),
    temperature: 0,
    ...(fetchImpl ? { fetchImpl } : {}),
  };
}

export async function bootDevelopEmulators(
  rootDir: string,
  options?: StartDevelopEmulatorsOptions,
): Promise<DevelopEmulatorsHandle> {
  const modPath = path.join(rootDir, "emulators/index.ts");
  const mod: unknown = await import(pathToFileURL(modPath).href);
  if (!isRecord(mod) || typeof mod.startDevelopEmulators !== "function") {
    throw new Error(`startDevelopEmulators export not found at ${modPath}`);
  }
  const start = mod.startDevelopEmulators as (opts?: StartDevelopEmulatorsOptions) => Promise<DevelopEmulatorsHandle>;
  return start(options);
}

const receiptSubjectOrBodyRe = /\b(?:receipt|confirmation|payment\s+(?:scheduled|confirmed|received|submitted|complete)|bill\s+pay\s+confirmation|scheduled\s+payment|thank\s+you\s+for\s+your\s+payment|order\s+confirm|cancellation\s+confirm)\b/iu;

function extractInjectedMessageList(rawState: unknown): readonly Record<string, unknown>[] {
  if (!isRecord(rawState)) return [];
  const stateObj = isRecord(rawState.state) ? rawState.state : rawState;
  const messages = stateObj.messages;
  if (Array.isArray(messages)) {
    return messages.filter((item): item is Record<string, unknown> => isRecord(item));
  }
  if (isRecord(messages)) {
    return Object.values(messages).filter((item): item is Record<string, unknown> => isRecord(item));
  }
  return [];
}

function extractRequestEntries(rawRequests: unknown): readonly Record<string, unknown>[] {
  if (Array.isArray(rawRequests)) {
    return rawRequests.filter((item): item is Record<string, unknown> => isRecord(item));
  }
  if (isRecord(rawRequests) && Array.isArray(rawRequests.requests)) {
    return rawRequests.requests.filter((item): item is Record<string, unknown> => isRecord(item));
  }
  return [];
}

export async function collectGmailAudit(args: {
  readonly googleOrigin: string;
  readonly secrets: readonly string[];
  readonly expectedConfirmation?: string;
  readonly emailOtpReadViaGraceEmail: boolean;
  readonly emailLinkOpenedViaGraceEmail: boolean;
}): Promise<GmailAuditSummary> {
  const readJson = (url: string): Promise<unknown> =>
    fetch(url, { signal: AbortSignal.timeout(5_000) })
      .then((res): Promise<unknown> => (res.ok ? res.json() : Promise.resolve(null)))
      .catch(() => null);
  const [stateRes, reqRes]: [unknown, unknown] = await Promise.all([
    readJson(`${args.googleOrigin}/__control/state`),
    readJson(`${args.googleOrigin}/__control/requests`),
  ]);
  const messages = extractInjectedMessageList(stateRes);
  const requests = extractRequestEntries(reqRes);
  const readCount = requests.filter((entry) => {
    const reqPath = asString(entry.path) || asString(entry.url);
    const method = asString(entry.method).toUpperCase();
    return method === "GET" && reqPath.startsWith("/gmail/v1/users/me/");
  }).length;
  const subjects: string[] = [];
  let receiptVerifiedInGmail = false;
  const conf = args.expectedConfirmation?.trim().toLowerCase() ?? "";
  for (const msg of messages) {
    const subject = asString(msg.subject);
    const body = `${asString(msg.text)} ${asString(msg.body)} ${asString(msg.snippet)} ${asString(msg.html)}`;
    if (subject) subjects.push(redactPii(subject, args.secrets));
    const combined = `${subject}\n${body}`;
    if ((conf.length >= 5 && combined.toLowerCase().includes(conf)) || receiptSubjectOrBodyRe.test(combined)) {
      receiptVerifiedInGmail = true;
    }
  }
  return {
    injectedCount: messages.length,
    readCount,
    receiptVerifiedInGmail,
    emailOtpReadViaGraceEmail: args.emailOtpReadViaGraceEmail,
    emailLinkOpenedViaGraceEmail: args.emailLinkOpenedViaGraceEmail,
    subjects,
  };
}
