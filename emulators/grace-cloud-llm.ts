import type { ServerResponse } from "node:http";
import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  CORS_HEADERS,
  type ParsedRequest,
} from "vibestack/emulate";
import {
  jsonReply,
  resolveSession,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudLlmAuditEvent,
} from "./grace-cloud-types.ts";
import { formatEmulatedReply, requestCorsHeaders, sendChatCompletionResponse } from "./shared.ts";

interface PromptMetrics {
  readonly messageCount: number;
  readonly systemPromptChars: number;
  readonly lastUserMessage: string;
}

function summarizeMessages(raw: unknown): PromptMetrics {
  if (!Array.isArray(raw)) {
    return { messageCount: 0, systemPromptChars: 0, lastUserMessage: "" };
  }
  let systemPromptChars = 0;
  let lastUserMessage = "";
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) continue;
    const role = asString(rec.role) ?? "";
    const content = asString(rec.content) ?? "";
    if (role === "system") systemPromptChars += content.length;
    if (role === "user") lastUserMessage = content;
  }
  return { messageCount: raw.length, systemPromptChars, lastUserMessage };
}

function emitAudit(options: GraceCloudEmulatorOptions, event: GraceCloudLlmAuditEvent): void {
  options.onLlmAudit?.(event);
}

function parseSseDataLine(line: string): Record<string, unknown> | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return undefined;
  const payload = trimmed.slice(5).trim();
  if (payload === "" || payload === "[DONE]") return undefined;
  try {
    return asRecord(JSON.parse(payload) as unknown);
  } catch {
    return undefined;
  }
}

async function forwardStreamingResponse(
  req: ParsedRequest,
  res: ServerResponse,
  upstreamRes: Response,
): Promise<{
  readonly responseId: string;
  readonly responseModel: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly rawAssistantText: string;
}> {
  res.writeHead(200, {
    ...CORS_HEADERS,
    ...requestCorsHeaders(req),
    "content-type": upstreamRes.headers.get("content-type") ?? "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    connection: "keep-alive",
  });
  res.flushHeaders();

  let responseId = "";
  let responseModel = "";
  let promptTokens = 0;
  let completionTokens = 0;
  let rawAssistantText = "";
  let lineBuffer = "";

  const inspectChunkText = (chunkText: string): void => {
    lineBuffer += chunkText;
    const lines = lineBuffer.split(/\r?\n/);
    lineBuffer = lines.pop() ?? "";
    for (const line of lines) {
      const parsed = parseSseDataLine(line);
      if (!parsed) continue;
      if (typeof parsed.id === "string" && parsed.id) responseId = parsed.id;
      if (typeof parsed.model === "string" && parsed.model) responseModel = parsed.model;
      const usage = asRecord(parsed.usage);
      if (usage) {
        promptTokens = asNumber(usage.prompt_tokens) ?? promptTokens;
        completionTokens = asNumber(usage.completion_tokens) ?? completionTokens;
      }
      const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
      const first = asRecord(choices[0]);
      const delta = asRecord(first?.delta);
      const deltaText = asString(delta?.content);
      if (deltaText) rawAssistantText += deltaText;
    }
  };

  const reader = upstreamRes.body?.getReader();
  const decoder = new TextDecoder();
  if (reader) {
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        if (!res.writableEnded && !res.destroyed) {
          res.write(Buffer.from(next.value));
        }
        inspectChunkText(decoder.decode(next.value, { stream: true }));
      }
    } catch {
      res.destroy();
    }
    const tail = decoder.decode();
    if (tail) inspectChunkText(tail);
    if (lineBuffer.trim() !== "") inspectChunkText("\n");
  }
  if (!res.writableEnded && !res.destroyed) {
    res.end();
  }
  return { responseId, responseModel, promptTokens, completionTokens, rawAssistantText };
}

function buildUpstreamBody(
  body: Record<string, unknown>,
  options: GraceCloudEmulatorOptions,
  stream: boolean,
): { readonly payload: Record<string, unknown>; readonly requestedModel: string } {
  const upstream = options.llmUpstream;
  const requestedModel = upstream?.model ?? asString(body.model) ?? "qwen-3.8-27b";
  const payload: Record<string, unknown> = {
    ...body,
    model: requestedModel,
    stream,
  };
  if (upstream?.temperature !== undefined && payload.temperature === undefined) {
    payload.temperature = upstream.temperature;
  }
  if (upstream?.maxTokens !== undefined && payload.max_completion_tokens === undefined && payload.max_tokens === undefined) {
    payload.max_completion_tokens = upstream.maxTokens;
  }
  if (upstream?.mode === "cerebras-live") {
    if (upstream.disableReasoning === true) {
      payload.disable_reasoning = true;
      delete payload.reasoning_effort;
    } else if (upstream.reasoningEffort !== undefined) {
      payload.reasoning_effort = upstream.reasoningEffort;
    }
  }
  return { payload, requestedModel };
}

async function handleChatCompletions(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<void> {
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "unauthorized" });
    return;
  }
  const requestedAccountId = req.headers["x-eliza-account-id"]?.trim();
  if (requestedAccountId && requestedAccountId !== session.accountId) {
    jsonReply(req, res, 409, { error: "account_mismatch" });
    return;
  }
  if (state.llmMode === "warming") {
    jsonReply(
      req,
      res,
      503,
      { error: "warming", message: "Service is warming up" },
      { "x-eliza-admission": "warming", "retry-after": "1" },
    );
    return;
  }
  if (state.llmMode === "allowance_exhausted") {
    jsonReply(req, res, 402, { error: "allowance_exhausted", code: "allowance_exhausted" });
    return;
  }
  const body = asRecord(req.body) ?? {};
  const stream = asBoolean(body.stream) ?? false;
  const idempotencyKey = !stream ? req.headers["idempotency-key"]?.trim() : undefined;
  if (idempotencyKey && state.llmIdempotency[idempotencyKey]) {
    const cached = state.llmIdempotency[idempotencyKey];
    res.writeHead(cached.status, {
      ...CORS_HEADERS,
      ...requestCorsHeaders(req),
      "content-type": cached.contentType,
      "x-idempotent-replay": "true",
    });
    res.end(cached.body);
    return;
  }
  const metrics = summarizeMessages(body.messages);
  const callStart = Date.now();
  state.seq += 1;
  state.llmCallSeq += 1;
  const callIndex = state.llmCallSeq;

  if (state.scriptedReplies.length > 0 || !options.llmUpstream) {
    const rawReply =
      state.scriptedReplies.shift() ??
      `I heard you say: ${metrics.lastUserMessage || "hello"} What would you like to do next?`;
    const reply = formatEmulatedReply(rawReply, body.response_format);
    const model = options.llmUpstream?.model ?? asString(body.model) ?? "qwen-3.8-27b";
    const id = `grace-chat-${String(state.seq)}`;
    const corsHeaders = requestCorsHeaders(req);
    if (idempotencyKey) {
      const payload = JSON.stringify({
        id,
        object: "chat.completion",
        created: Math.floor(callStart / 1000),
        model,
        choices: [{ index: 0, message: { role: "assistant", content: reply }, finish_reason: "stop" }],
        usage: {
          prompt_tokens: Math.max(1, (metrics.lastUserMessage || "hello").length),
          completion_tokens: Math.max(1, reply.length),
          total_tokens: Math.max(2, (metrics.lastUserMessage || "hello").length + reply.length),
        },
      });
      state.llmIdempotency[idempotencyKey] = {
        status: 200,
        body: payload,
        contentType: "application/json; charset=utf-8",
      };
    }
    await sendChatCompletionResponse(res, {
      id,
      model,
      reply,
      created: Math.floor(callStart / 1000),
      stream,
      prompt: metrics.lastUserMessage || "hello",
      extraHeaders: corsHeaders,
    });
    emitAudit(options, {
      callIndex,
      timestamp: new Date(callStart).toISOString(),
      mode: "emulator",
      endpoint: "emulated://grace-cloud/chat/completions",
      requestedModel: model,
      responseModel: model,
      responseId: id,
      httpStatus: 200,
      latencyMs: Math.max(0, Date.now() - callStart),
      promptTokens: Math.max(1, metrics.lastUserMessage.length),
      completionTokens: Math.max(1, reply.length),
      streamed: stream,
      bypassed: false,
      messageCount: metrics.messageCount,
      systemPromptChars: metrics.systemPromptChars,
      lastUserMessage: metrics.lastUserMessage,
      rawAssistantText: reply,
    });
    return;
  }

  const upstream = options.llmUpstream;
  const baseUrl = upstream.baseUrl.replace(/\/+$/, "");
  const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
  const { payload, requestedModel } = buildUpstreamBody(body, options, stream);
  const fetchImpl = upstream.fetchImpl ?? options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (upstream.apiKey) headers.authorization = `Bearer ${upstream.apiKey}`;
  if (req.explicitNamespace && upstream.mode === "emulator") {
    headers["x-vibestack-namespace"] = req.explicitNamespace;
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    jsonReply(req, res, 502, { error: "upstream_llm_unreachable", detail });
    emitAudit(options, {
      callIndex,
      timestamp: new Date(callStart).toISOString(),
      mode: upstream.mode,
      endpoint,
      requestedModel,
      responseModel: "",
      responseId: "",
      httpStatus: 502,
      latencyMs: Math.max(0, Date.now() - callStart),
      promptTokens: 0,
      completionTokens: 0,
      streamed: stream,
      bypassed: false,
      messageCount: metrics.messageCount,
      systemPromptChars: metrics.systemPromptChars,
      lastUserMessage: metrics.lastUserMessage,
      rawAssistantText: detail,
    });
    return;
  }

  if (!upstreamRes.ok) {
    const errorText = await upstreamRes.text();
    const latencyMs = Math.max(0, Date.now() - callStart);
    res.writeHead(upstreamRes.status, {
      ...CORS_HEADERS,
      ...requestCorsHeaders(req),
      "content-type": upstreamRes.headers.get("content-type") ?? "application/json; charset=utf-8",
    });
    res.end(errorText);
    emitAudit(options, {
      callIndex,
      timestamp: new Date(callStart).toISOString(),
      mode: upstream.mode,
      endpoint,
      requestedModel,
      responseModel: "",
      responseId: "",
      httpStatus: upstreamRes.status,
      latencyMs,
      promptTokens: 0,
      completionTokens: 0,
      streamed: stream,
      bypassed: false,
      messageCount: metrics.messageCount,
      systemPromptChars: metrics.systemPromptChars,
      lastUserMessage: metrics.lastUserMessage,
      rawAssistantText: errorText.slice(0, 4000),
    });
    return;
  }

  if (stream) {
    const streamed = await forwardStreamingResponse(req, res, upstreamRes);
    emitAudit(options, {
      callIndex,
      timestamp: new Date(callStart).toISOString(),
      mode: upstream.mode,
      endpoint,
      requestedModel,
      responseModel: streamed.responseModel || requestedModel,
      responseId: streamed.responseId,
      httpStatus: 200,
      latencyMs: Math.max(0, Date.now() - callStart),
      promptTokens: streamed.promptTokens,
      completionTokens: streamed.completionTokens,
      streamed: true,
      bypassed: false,
      messageCount: metrics.messageCount,
      systemPromptChars: metrics.systemPromptChars,
      lastUserMessage: metrics.lastUserMessage,
      rawAssistantText: streamed.rawAssistantText,
    });
    return;
  }

  const rawText = await upstreamRes.text();
  const latencyMs = Math.max(0, Date.now() - callStart);
  const contentType = upstreamRes.headers.get("content-type") ?? "application/json; charset=utf-8";
  if (idempotencyKey) {
    state.llmIdempotency[idempotencyKey] = { status: 200, body: rawText, contentType };
  }
  res.writeHead(200, {
    ...CORS_HEADERS,
    ...requestCorsHeaders(req),
    "content-type": contentType,
  });
  res.end(rawText);
  let parsed: Record<string, unknown> | undefined;
  try {
    parsed = asRecord(JSON.parse(rawText) as unknown);
  } catch {
    parsed = undefined;
  }
  const choices = Array.isArray(parsed?.choices) ? parsed.choices : [];
  const first = asRecord(choices[0]);
  const msg = asRecord(first?.message);
  const usage = asRecord(parsed?.usage);
  emitAudit(options, {
    callIndex,
    timestamp: new Date(callStart).toISOString(),
    mode: upstream.mode,
    endpoint,
    requestedModel,
    responseModel: asString(parsed?.model) ?? requestedModel,
    responseId: asString(parsed?.id) ?? "",
    httpStatus: 200,
    latencyMs,
    promptTokens: asNumber(usage?.prompt_tokens) ?? 0,
    completionTokens: asNumber(usage?.completion_tokens) ?? 0,
    streamed: false,
    bypassed: false,
    messageCount: metrics.messageCount,
    systemPromptChars: metrics.systemPromptChars,
    lastUserMessage: metrics.lastUserMessage,
    rawAssistantText: asString(msg?.content) ?? "",
  });
}

function chooseCandidate(
  goal: string,
  candidates: readonly { readonly id: string; readonly label: string }[],
  scripted: GraceCloudEmulatorState["scriptedDecision"],
): string | null {
  if (scripted && goal.includes(scripted.goalIncludes)) {
    const found = candidates.find((c) => scripted.labels.includes(c.label));
    return found?.id ?? null;
  }
  const goalWords = new Set(
    goal
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3),
  );
  let bestId: string | null = null;
  let bestScore = 0;
  for (const candidate of candidates) {
    const labelWords = candidate.label
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2);
    let score = 0;
    for (const w of labelWords) {
      if (goalWords.has(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = candidate.id;
    }
  }
  return bestId;
}

function handleDecisions(req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState): void {
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "unauthorized" });
    return;
  }
  const body = asRecord(req.body);
  const kind = asString(body?.kind) ?? "choice";
  if (kind === "mode") {
    jsonReply(req, res, 200, {
      status: "ok",
      model: "emulated-clef",
      kind: "mode",
      suggestedMode: "tell",
      askProbability: 0.1,
    });
    return;
  }
  if (kind === "turn") {
    jsonReply(req, res, 200, {
      status: "ok",
      model: "emulated-clef",
      kind: "turn",
      complete: true,
      completeProbability: 0.95,
    });
    return;
  }
  const goal = asString(body?.goal) ?? "";
  const rawCandidates = Array.isArray(body?.candidates) ? body.candidates : [];
  const candidates = rawCandidates
    .map((entry) => {
      const rec = asRecord(entry);
      const id = asString(rec?.id);
      const label = asString(rec?.label);
      return id && label ? { id, label } : undefined;
    })
    .filter((item): item is { id: string; label: string } => item !== undefined);
  const queuedDecision =
    state.scriptedDecisions.length > 0 ? state.scriptedDecisions.shift() : state.scriptedDecision;
  const choice = chooseCandidate(goal, candidates, queuedDecision);
  const winner = choice ?? "none";
  const probabilities: Record<string, number> = { none: winner === "none" ? 1 : 0 };
  for (const candidate of candidates) {
    probabilities[candidate.id] = candidate.id === winner ? 1 : 0;
  }
  jsonReply(req, res, 200, {
    status: "ok",
    model: "emulated-clef",
    kind: "choice",
    choice,
    confidence: 1,
    probabilities,
  });
}

export async function handleLlmRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (req.method === "POST" && req.pathname === "/api/v1/chat/completions") {
    await handleChatCompletions(req, res, state, options);
    return true;
  }
  if (req.method === "POST" && req.pathname === "/api/v1/decisions") {
    handleDecisions(req, res, state);
    return true;
  }
  return false;
}
