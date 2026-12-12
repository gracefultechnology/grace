import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import * as Redacted from "effect/Redacted";
import { asString, isRecord } from "./guards.ts";

export type CloudflareAuthSource = "env" | "wrangler" | "loopback";

export type CloudflareCredentials = {
  readonly accountId: string;
  readonly token: Redacted.Redacted<string>;
  readonly source: CloudflareAuthSource;
  readonly expiresAtMs?: number;
  readonly configPath?: string;
};

export type CloudflareClefSelector = "clef" | "clef-flash" | "clef-omni";

export type CloudflareClefModelSpec = {
  readonly modelId: `@cf/cloudflare/${CloudflareClefSelector}`;
  readonly modelSelector: CloudflareClefSelector;
};

export type ClairicStatsSink = {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export type ObservedPageSummary = {
  readonly url: string;
  readonly title: string;
  readonly heading: string;
  readonly text: string;
};

export type CloudflareRunModel = (
  modelId: string,
  payload: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

export type CloudflareClientOptions = {
  readonly rootDir?: string;
  readonly baseUrl?: string;
  readonly accountId?: string;
  readonly apiToken?: string;
  readonly wranglerConfigPath?: string;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
};

export type CloudflareClient = {
  readonly resolveAccountId: () => Promise<string>;
  readonly runModel: CloudflareRunModel;
  readonly createOpenAiEndpoint: () => Promise<string>;
  readonly fetchOpenAiChat: (url: string, init?: RequestInit) => Promise<Response>;
  readonly getUsage: () => { readonly calls: number; readonly neurons: number };
};

const retryableStatuses = new Set([408, 429, 500, 502, 503, 504, 520, 522, 524]);

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function tryParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function combinedSignal(callerSignal: AbortSignal | null | undefined, timeoutMs: number): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal;
}

export function resolveCloudflareClefModel(raw?: string): CloudflareClefModelSpec {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (normalized === "" || normalized === "clef" || normalized === "@cf/cloudflare/clef") {
    return { modelId: "@cf/cloudflare/clef", modelSelector: "clef" };
  }
  if (normalized === "clef-flash" || normalized === "@cf/cloudflare/clef-flash") {
    return { modelId: "@cf/cloudflare/clef-flash", modelSelector: "clef-flash" };
  }
  if (normalized === "clef-omni" || normalized === "@cf/cloudflare/clef-omni") {
    return { modelId: "@cf/cloudflare/clef-omni", modelSelector: "clef-omni" };
  }
  throw new Error(
    `Unsupported Cloudflare Clef model "${raw ?? ""}". Expected clef, clef-flash, clef-omni, or @cf/cloudflare/<variant>.`,
  );
}

export function parseWranglerOAuthToml(
  content: string,
): { readonly token: Redacted.Redacted<string>; readonly expiresAtMs?: number } | null {
  const tokenMatch = /^\s*oauth_token\s*=\s*"([^"]+)"/mu.exec(content);
  if (!tokenMatch?.[1]) return null;
  const expiryMatch = /^\s*expiration_time\s*=\s*"([^"]+)"/mu.exec(content);
  const parsedExpiry = expiryMatch?.[1] ? Date.parse(expiryMatch[1]) : Number.NaN;
  return {
    token: Redacted.make(tokenMatch[1].trim()),
    ...(Number.isFinite(parsedExpiry) ? { expiresAtMs: parsedExpiry } : {}),
  };
}

export function defaultWranglerConfigPaths(explicitPath?: string): readonly string[] {
  const home = os.homedir();
  const xdgConfig = process.env.XDG_CONFIG_HOME ?? path.join(home, ".config");
  const candidates = [
    explicitPath,
    process.env.WRANGLER_CONFIG_PATH,
    path.join(home, "Library", "Preferences", ".wrangler", "config", "default.toml"),
    path.join(xdgConfig, ".wrangler", "config", "default.toml"),
  ];
  return [...new Set(candidates.filter((item): item is string => typeof item === "string" && item.trim().length > 0))];
}

function readAccountIdFromWranglerFiles(rootDir?: string): string {
  if (!rootDir) return "";
  const files = [
    path.join(rootDir, "packages/cloud-worker/wrangler.jsonc"),
    path.join(rootDir, "packages/cloud-worker/wrangler.toml"),
    path.join(rootDir, "wrangler.jsonc"),
    path.join(rootDir, "wrangler.toml"),
  ];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, "utf8");
    const match = /"account_id"\s*:\s*"([a-f0-9]{32})"|^\s*account_id\s*=\s*"([a-f0-9]{32})"/imu.exec(raw);
    const found = match?.[1] ?? match?.[2];
    if (found) return found;
  }
  return "";
}

function refreshWranglerOAuth(rootDir?: string): void {
  const localBin = rootDir
    ? path.join(rootDir, "node_modules/.pnpm/node_modules/.bin/wrangler")
    : "";
  const bin = localBin && existsSync(localBin) ? localBin : "wrangler";
  try {
    execFileSync(bin, ["whoami"], { stdio: "ignore", timeout: 20_000 });
  } catch {
    return;
  }
}

function isLoopbackBaseUrl(baseUrl: string | undefined): boolean {
  if (!baseUrl) return false;
  try {
    const { hostname } = new URL(baseUrl);
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

export function resolveCloudflareCredentials(options: {
  readonly rootDir?: string;
  readonly baseUrl?: string;
  readonly accountId?: string;
  readonly apiToken?: string;
  readonly wranglerConfigPath?: string;
  readonly forceRefreshWrangler?: boolean;
} = {}): CloudflareCredentials {
  const accountId = (
    options.accountId ??
    process.env.CLOUDFLARE_ACCOUNT_ID ??
    process.env.CF_ACCOUNT_ID ??
    readAccountIdFromWranglerFiles(options.rootDir)
  ).trim();
  const envToken = (
    options.apiToken ??
    process.env.CLOUDFLARE_API_TOKEN ??
    process.env.CF_API_TOKEN ??
    ""
  ).trim();
  if (envToken.length > 0) {
    return { accountId, token: Redacted.make(envToken), source: "env" };
  }

  if (options.forceRefreshWrangler) {
    refreshWranglerOAuth(options.rootDir);
  }
  for (const configPath of defaultWranglerConfigPaths(options.wranglerConfigPath)) {
    if (!existsSync(configPath)) continue;
    const parsed = parseWranglerOAuthToml(readFileSync(configPath, "utf8"));
    if (parsed && Redacted.value(parsed.token).length > 0) {
      return {
        accountId,
        token: parsed.token,
        source: "wrangler",
        ...(parsed.expiresAtMs !== undefined ? { expiresAtMs: parsed.expiresAtMs } : {}),
        configPath,
      };
    }
  }
  const effectiveBaseUrl = options.baseUrl ?? process.env.CLOUDFLARE_API_BASE_URL;
  if (isLoopbackBaseUrl(effectiveBaseUrl)) {
    return {
      accountId: accountId || "cf-emulator-account",
      token: Redacted.make("cf-emulator-token"),
      source: "loopback",
    };
  }
  throw new Error(
    "Cloudflare Workers AI credentials not found. Set CLOUDFLARE_API_TOKEN (and CLOUDFLARE_ACCOUNT_ID) or sign in with Wrangler.",
  );
}

export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1;
  return value.slice(0, end);
}

export function createCloudflareClient(options: CloudflareClientOptions = {}): CloudflareClient {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 45_000;
  const maxRetries = Math.max(0, options.maxRetries ?? 2);
  const apiBase = stripTrailingSlashes(
    options.baseUrl ??
      process.env.CLOUDFLARE_API_BASE_URL ??
      "https://api.cloudflare.com/client/v4",
  );
  let cachedCreds: CloudflareCredentials | null = null;
  let cachedAccountId = "";
  let totalCalls = 0;
  let totalNeurons = 0;

  const getCreds = (forceRefresh = false): CloudflareCredentials => {
    const now = Date.now();
    const expiringSoon =
      cachedCreds?.source === "wrangler" &&
      cachedCreds.expiresAtMs !== undefined &&
      cachedCreds.expiresAtMs - now <= 120_000;
    if (!forceRefresh && cachedCreds && !expiringSoon) {
      return cachedCreds;
    }
    cachedCreds = resolveCloudflareCredentials({
      ...(options.rootDir ? { rootDir: options.rootDir } : {}),
      baseUrl: apiBase,
      ...(options.accountId ? { accountId: options.accountId } : {}),
      ...(options.apiToken ? { apiToken: options.apiToken } : {}),
      ...(options.wranglerConfigPath ? { wranglerConfigPath: options.wranglerConfigPath } : {}),
      forceRefreshWrangler: forceRefresh || expiringSoon,
    });
    if (cachedCreds.accountId) {
      cachedAccountId = cachedCreds.accountId;
    }
    return cachedCreds;
  };

  const requestJson = async (
    url: string,
    method: "GET" | "POST",
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    const targetUrl = new URL(url);
    const isAllowedOrigin =
      targetUrl.origin === "https://api.cloudflare.com" ||
      ((targetUrl.protocol === "http:" || targetUrl.protocol === "https:") && isLoopbackBaseUrl(targetUrl.origin));
    if (!isAllowedOrigin) {
      throw new Error(`Refusing to send Cloudflare credentials to unexpected origin: ${targetUrl.origin}`);
    }
    let lastError = "unknown Cloudflare API failure";
    let refreshedAuth = false;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const creds = getCreds(refreshedAuth);
      refreshedAuth = false;
      if (creds.source === "wrangler" && targetUrl.origin !== "https://api.cloudflare.com") {
        throw new Error(`Refusing to send Wrangler OAuth token to unexpected origin: ${targetUrl.origin}`);
      }
      try {
        const res = await fetchImpl(targetUrl.toString(), {
          method,
          headers: {
            Authorization: `Bearer ${Redacted.value(creds.token)}`,
            ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if ((res.status === 401 || res.status === 403) && creds.source === "wrangler" && attempt < maxRetries) {
          lastError = `HTTP ${String(res.status)}`;
          refreshedAuth = true;
          continue;
        }
        if (retryableStatuses.has(res.status) && attempt < maxRetries) {
          lastError = `HTTP ${String(res.status)}`;
          continue;
        }
        const rawText = await res.text();
        const parsed = tryParseJson(rawText);
        if (!res.ok) {
          const detail = isRecord(parsed) && parsed.errors !== undefined
            ? JSON.stringify(parsed.errors).slice(0, 220)
            : rawText.trim().slice(0, 220) || `status ${String(res.status)}`;
          throw new Error(`Cloudflare Workers AI HTTP ${String(res.status)}: ${detail}`);
        }
        if (!isRecord(parsed)) {
          throw new Error("Cloudflare Workers AI returned a non-object JSON payload.");
        }
        totalCalls += 1;
        const usage = isRecord(parsed.usage)
          ? parsed.usage
          : isRecord(parsed.result) && isRecord(parsed.result.usage)
            ? parsed.result.usage
            : null;
        if (usage && typeof usage.neurons === "number") {
          totalNeurons += asNumber(usage.neurons);
        }
        return parsed;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        if (attempt < maxRetries && !/HTTP 4\d\d/u.test(lastError)) {
          continue;
        }
        throw error;
      }
    }
    throw new Error(`Cloudflare Workers AI request failed: ${lastError}`);
  };

  const resolveAccountId = async (): Promise<string> => {
    if (cachedAccountId) return cachedAccountId;
    const creds = getCreds(false);
    if (creds.accountId) {
      cachedAccountId = creds.accountId;
      return cachedAccountId;
    }
    const payload = await requestJson(`${apiBase}/accounts?per_page=5`, "GET");
    const accounts = Array.isArray(payload.result) ? payload.result : [];
    for (const item of accounts) {
      if (isRecord(item) && typeof item.id === "string" && item.id.trim().length > 0) {
        cachedAccountId = item.id.trim();
        return cachedAccountId;
      }
    }
    throw new Error("Could not discover Cloudflare account ID. Set CLOUDFLARE_ACCOUNT_ID explicitly.");
  };

  const runModel: CloudflareRunModel = async (modelId, payload) => {
    const accountId = await resolveAccountId();
    const url = `${apiBase}/accounts/${accountId}/ai/run/${modelId}`;
    return requestJson(url, "POST", payload);
  };

  const createOpenAiEndpoint = async (): Promise<string> => {
    const accountId = await resolveAccountId();
    return `${apiBase}/accounts/${accountId}/ai/v1/chat/completions`;
  };

  const fetchOpenAiChat = async (url: string, init?: RequestInit): Promise<Response> => {
    let refreshedAuth = false;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const creds = getCreds(refreshedAuth);
      refreshedAuth = false;
      const targetUrl = new URL(url);
      if (creds.source === "wrangler" && targetUrl.origin !== "https://api.cloudflare.com") {
        throw new Error(`Refusing to send Wrangler OAuth token to unexpected origin: ${targetUrl.origin}`);
      }
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${Redacted.value(creds.token)}`);
      if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      const res = await fetchImpl(targetUrl.toString(), {
        ...init,
        method: init?.method ?? "POST",
        headers,
        signal: combinedSignal(init?.signal, timeoutMs),
      });
      if ((res.status === 401 || res.status === 403) && creds.source === "wrangler" && attempt < maxRetries) {
        refreshedAuth = true;
        continue;
      }
      if (retryableStatuses.has(res.status) && attempt < maxRetries) {
        continue;
      }
      if (res.ok) {
        totalCalls += 1;
        const rawText = await res.text();
        const parsed = tryParseJson(rawText);
        if (isRecord(parsed) && isRecord(parsed.usage) && typeof parsed.usage.neurons === "number") {
          totalNeurons += asNumber(parsed.usage.neurons);
        }
        return new Response(rawText, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      }
      return res;
    }
    throw new Error("Cloudflare Workers AI OpenAI chat request failed after retries.");
  };

  return {
    resolveAccountId,
    runModel,
    createOpenAiEndpoint,
    fetchOpenAiChat,
    getUsage: () => ({ calls: totalCalls, neurons: totalNeurons }),
  };
}

function buildClairicState(args: {
  readonly goal?: string;
  readonly observation: Record<string, unknown>;
  readonly observedPages: readonly ObservedPageSummary[];
  readonly downloadedFiles: readonly string[];
  readonly redact: (value: string) => string;
}): string {
  const parts: string[] = [];
  if (args.goal) parts.push(`Goal: ${args.goal}`);
  parts.push("--- Current Page ---");
  const title = asString(args.observation.title);
  const heading = asString(args.observation.pageHeading);
  if (title) parts.push(`Title: ${title}`);
  if (heading) parts.push(`Heading: ${heading}`);
  const cards = Array.isArray(args.observation.cards) ? args.observation.cards : [];
  for (const card of cards.slice(0, 20)) {
    if (!isRecord(card)) continue;
    const cardHeading = asString(card.heading);
    if (cardHeading) parts.push(cardHeading);
    const lines = Array.isArray(card.textLines) ? card.textLines : [];
    for (const line of lines.slice(0, 12)) {
      if (typeof line === "string" && line.trim()) parts.push(line);
    }
  }
  const tables = Array.isArray(args.observation.tables) ? args.observation.tables : [];
  for (const table of tables.slice(0, 8)) {
    if (!isRecord(table) || !Array.isArray(table.rows)) continue;
    for (const row of table.rows.slice(0, 20)) {
      if (!isRecord(row) || !Array.isArray(row.cells)) continue;
      const joined = row.cells.filter((cell): cell is string => typeof cell === "string" && cell.trim().length > 0).join(" | ");
      if (joined) parts.push(joined);
    }
  }
  const excerpt = asString(args.observation.textExcerpt);
  if (excerpt) parts.push(excerpt.slice(0, 4500));
  if (args.observedPages.length > 0) {
    parts.push("--- Earlier Visited Pages ---");
    for (const page of args.observedPages.slice(-5)) {
      parts.push(`[${page.heading || page.title || page.url}] ${page.text.slice(0, 1400)}`);
    }
  }
  if (args.downloadedFiles.length > 0) {
    parts.push(`--- Browser Downloads ---\nDownloaded files: ${args.downloadedFiles.join(", ")}`);
  }
  return args.redact(parts.join("\n")).slice(0, 14_000);
}

function buildClairicFields(outcomeFields: readonly string[]): Record<string, Record<string, unknown>> {
  const fields: Record<string, Record<string, unknown>> = {
    verbatim_fact_1: {
      type: "text",
      instructions:
        "Copy verbatim the single most important line or value answering the user's goal (confirmation number, current active listed price, or primary requested fact).",
    },
    verbatim_fact_2: {
      type: "text",
      instructions:
        "Copy verbatim a second line or value with additional requested facts (allergy, deductible, remaining balance, or date), or null if none.",
    },
    verbatim_fact_3: {
      type: "text",
      instructions:
        "Copy verbatim a third line or value with any remaining requested fact from the goal, or null if none.",
    },
  };
  for (const key of outcomeFields) {
    if (key === "confirmation") {
      fields.confirmation = {
        type: "text",
        instructions: "Extract ONLY the exact confirmation, receipt, renewal, or reference code string shown on the page.",
      };
    } else if (key === "statementFilename") {
      fields.statementFilename = {
        type: "text",
        instructions: "Extract ONLY the exact downloaded PDF or image filename from browser downloads or page text.",
      };
    } else if (key === "scheduledDate" || key === "billingDate") {
      fields[key] = {
        type: "date",
        instructions: `Extract the specific ${key === "scheduledDate" ? "scheduled payment or appointment" : "billing or due"} date requested by the goal.`,
      };
    } else if (key.endsWith("Cents")) {
      const base = key.slice(0, -5);
      const label = base.replace(/([a-z])([A-Z])/gu, "$1 $2").toLowerCase();
      fields[`${base}Dollars`] = {
        type: "number",
        decimals: 2,
        instructions: `Extract ONLY the exact ${label} dollar amount in dollars (e.g. 0.00 or 84.32, not cents) requested by the goal.`,
      };
    }
  }
  return fields;
}

export function createClairicCompletionExtractor(args: {
  readonly runModel: CloudflareRunModel;
  readonly outcomeFields?: readonly string[];
  readonly observedPages?: readonly ObservedPageSummary[];
  readonly downloadedFiles?: readonly string[];
  readonly redact: (value: string) => string;
  readonly statsSink?: ClairicStatsSink;
  readonly factsSink?: Record<string, unknown>;
}) {
  const outcomeFields = args.outcomeFields ?? [];
  return async (input: {
    readonly goal?: string;
    readonly observation?: Record<string, unknown>;
    readonly chosenFact?: string;
  }): Promise<{
    readonly quotes: readonly string[];
    readonly summary: string;
    readonly extractedFacts: Record<string, unknown>;
  }> => {
    const startedAt = Date.now();
    const observation = input.observation ?? {};
    const state = buildClairicState({
      ...(input.goal ? { goal: input.goal } : {}),
      observation,
      observedPages: args.observedPages ?? [],
      downloadedFiles: args.downloadedFiles ?? [],
      redact: args.redact,
    });
    const fields = buildClairicFields(outcomeFields);
    const raw = await args.runModel("@cf/cloudflare/clairic-flash", {
      model: "clairic-flash",
      state,
      fields,
    });
    const result = isRecord(raw.result) ? raw.result : raw;
    const answers = isRecord(result.answers) ? result.answers : {};
    const usage = isRecord(result.usage) ? result.usage : null;
    if (args.statsSink) {
      args.statsSink.calls += 1;
      args.statsSink.latencyMs += Date.now() - startedAt;
      args.statsSink.inputTokens += asNumber(usage?.input_tokens);
      args.statsSink.outputTokens += asNumber(usage?.output_tokens);
    }

    const quotes: string[] = [];
    const seen = new Set<string>();
    const pushQuote = (rawQuote: unknown) => {
      if (typeof rawQuote !== "string") return;
      const clean = args.redact(rawQuote).replace(/\s+/gu, " ").trim();
      if (clean.length < 2) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      quotes.push(clean);
    };
    pushQuote(input.chosenFact);
    for (const k of ["verbatim_fact_1", "verbatim_fact_2", "verbatim_fact_3"]) {
      const entry = answers[k];
      if (isRecord(entry)) pushQuote(entry.value);
    }

    const extractedFacts: Record<string, unknown> = {};
    for (const key of outcomeFields) {
      const answerKey = key.endsWith("Cents") ? `${key.slice(0, -5)}Dollars` : key;
      const entry = answers[answerKey];
      const val = isRecord(entry) ? entry.value : undefined;
      if (val === undefined || val === null || val === "") continue;
      if (key.endsWith("Cents") && typeof val === "number" && Number.isFinite(val)) {
        extractedFacts[key] = Math.round(val * 100);
      } else if (typeof val === "string") {
        let cleaned = args.redact(val).trim().replace(/^#/u, "");
        if (key === "confirmation") {
          const codeMatch = /\b(?=[A-Z0-9-]*\d)[A-Z]{2,8}(?:-[A-Z0-9]{1,12})+\b/u.exec(cleaned) ??
            /\b(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,}\b/u.exec(cleaned);
          const isValidCode =
            codeMatch !== null &&
            !/^\d{4}-\d{2}-\d{2}$/u.test(codeMatch[0]) &&
            !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/u.test(codeMatch[0]);
          if (!isValidCode) continue;
          cleaned = codeMatch[0];
        }
        extractedFacts[key] = cleaned;
        if (key === "confirmation" || key === "statementFilename") pushQuote(cleaned);
      }
    }
    if (args.factsSink && Object.keys(extractedFacts).length > 0) {
      Object.assign(args.factsSink, extractedFacts);
    }

    const heading = asString(observation.pageHeading) || asString(observation.title) || "current page";
    return {
      quotes: quotes.slice(0, 5),
      summary: quotes.length > 0 ? `Verified on page: ${quotes.join(" | ")}` : `Completed goal on ${heading}.`,
      extractedFacts,
    };
  };
}
