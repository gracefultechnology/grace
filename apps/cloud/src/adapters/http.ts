// spec/cloud/providerAdapters.md, "Story: Admit internal enclave provider requests and translate them to vendor sandboxes"
import { createHash, randomUUID } from "node:crypto"
import { Option, Schema } from "effect"
import { isAllowedProviderUrl } from "@repo/concierge"
import { classifyUpstreamStatus } from "../../gen/cloud__providerAdapters.ts"
import { MAX_ADAPTER_BODY_BYTES } from "./schemas.ts"

const UTF8_FATAL_DECODER = new TextDecoder("utf-8", { fatal: true })
const SAFE_SEGMENT_PATTERN = /^[A-Za-z0-9._-]{1,128}$/
const SAFE_CORRELATION_PATTERN = /^[A-Za-z0-9._:/-]{1,128}$/

/** @throws {never} */
export function resolveCorrelationId(request: Request): string {
  const incoming = request.headers.get("x-grace-correlation-id")?.trim()
  if (incoming !== undefined && SAFE_CORRELATION_PATTERN.test(incoming)) {
    return incoming
  }
  return randomUUID()
}

/** @throws {never} */
export function readBearerToken(request: Request): string | undefined {
  const auth = request.headers.get("authorization")?.trim()
  if (auth === undefined) return undefined
  const match = /^Bearer\s+(\S+)$/i.exec(auth)
  return match?.[1]
}

/** @throws {never} */
export function readSafeIdempotencyKey(request: Request): string | undefined {
  const raw = request.headers.get("idempotency-key")?.trim()
  if (raw === undefined || raw.length === 0) return undefined
  return SAFE_SEGMENT_PATTERN.test(raw) ? raw : undefined
}

/** @throws {never} */
export function safeDecodePathRef(segment: string): string | undefined {
  try {
    const decoded = decodeURIComponent(segment)
    return SAFE_SEGMENT_PATTERN.test(decoded) ? decoded : undefined
  } catch {
    return undefined
  }
}

/** @throws {never} */
export function resolveVendorUrl(baseRaw: string | undefined, defaultBase: string, endpointPath: string): URL | undefined {
  const base = (baseRaw?.trim() ?? "") !== "" ? (baseRaw?.trim() ?? defaultBase) : defaultBase
  const parsed = URL.parse(endpointPath, base)
  if (parsed === null || !isAllowedProviderUrl(parsed)) return undefined
  return parsed
}

export type BoundedRawBodyResult =
  | { readonly kind: "ok"; readonly bytes: Uint8Array; readonly text: string }
  | { readonly kind: "too_large" }
  | { readonly kind: "invalid"; readonly detail: string }

/** @throws {never} */
export async function readBoundedRawBody(
  request: Request,
  maxBytes = MAX_ADAPTER_BODY_BYTES,
): Promise<BoundedRawBodyResult> {
  const lenHeader = request.headers.get("content-length")?.trim()
  if (lenHeader !== undefined && /^\d+$/.test(lenHeader) && Number(lenHeader) > maxBytes) {
    return { kind: "too_large" }
  }
  if (request.body === null) {
    return { kind: "ok", bytes: new Uint8Array(), text: "" }
  }
  const parts: Uint8Array[] = []
  let byteCount = 0
  try {
    for await (const chunk of request.body as AsyncIterable<Uint8Array>) {
      byteCount += chunk.byteLength
      if (byteCount > maxBytes) {
        return { kind: "too_large" }
      }
      parts.push(chunk)
    }
  } catch {
    return { kind: "invalid", detail: "unreadable_body" }
  }
  const bytes = Buffer.concat(parts, byteCount)
  try {
    const text = UTF8_FATAL_DECODER.decode(bytes)
    return { kind: "ok", bytes: new Uint8Array(bytes), text }
  } catch {
    return { kind: "invalid", detail: "invalid_utf8" }
  }
}

/** @throws {never} */
export function parseJsonText(rawText: string): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
  if (rawText.trim().length === 0) return { ok: true, value: {} }
  try {
    return { ok: true, value: JSON.parse(rawText) as unknown }
  } catch {
    return { ok: false }
  }
}

/** @throws {never} */
export function adapterJsonResponse(
  status: number,
  payload: unknown,
  correlationId: string,
  extraHeaders?: Readonly<Record<string, string>>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-grace-correlation-id": correlationId,
      ...(extraHeaders ?? {}),
    },
  })
}

export type AdapterResult<T> =
  | { readonly ok: true; readonly status: number; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly error: string; readonly retryable: boolean }

type UpstreamCallResult =
  | { readonly kind: "ok"; readonly status: number; readonly body: unknown }
  | { readonly kind: "definite_rejection"; readonly status: number; readonly error: string }
  | { readonly kind: "uncertain"; readonly status: number; readonly error: string }

function extractVendorErrorCode(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null && !Array.isArray(body)) {
    const rec = body as Readonly<Record<string, unknown>>
    for (const key of ["error_code", "error", "code"]) {
      const candidate = rec[key]
      if (typeof candidate === "string" && candidate.trim().length > 0 && candidate.length <= 64) {
        return candidate.trim()
      }
    }
  }
  return fallback
}

function isTimeoutError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false
  return (
    cause.name === "TimeoutError" ||
    cause.name === "AbortError" ||
    cause.message.toLowerCase().includes("timed out") ||
    cause.message.toLowerCase().includes("aborted")
  )
}

async function executeVendorHttp(input: {
  readonly url: URL
  readonly method: "GET" | "POST" | "DELETE"
  readonly headers: Readonly<Record<string, string>>
  readonly body?: string
  readonly timeoutMs: number
  readonly fetchImpl?: typeof fetch
}): Promise<UpstreamCallResult> {
  const doFetch = input.fetchImpl ?? globalThis.fetch
  let response: Response
  try {
    response = await doFetch(input.url, {
      method: input.method,
      headers: input.headers,
      ...(input.body === undefined ? {} : { body: input.body }),
      redirect: "error",
      signal: AbortSignal.timeout(input.timeoutMs),
    })
  } catch (cause) {
    if (isTimeoutError(cause)) {
      return { kind: "uncertain", status: 504, error: "upstream_timeout" }
    }
    return { kind: "uncertain", status: 502, error: "upstream_network_error" }
  }

  let parsedBody: unknown = null
  if (response.status !== 204) {
    try {
      const text = await response.text()
      if (text.trim().length > 0) {
        try {
          parsedBody = JSON.parse(text) as unknown
        } catch {
          parsedBody = text
        }
      }
    } catch {
      return { kind: "uncertain", status: 502, error: "upstream_unreadable_response" }
    }
  }

  if (response.ok) {
    return { kind: "ok", status: response.status, body: parsedBody }
  }

  if (classifyUpstreamStatus(response.status) === "DefiniteRejection") {
    return {
      kind: "definite_rejection",
      status: response.status,
      error: extractVendorErrorCode(parsedBody, "vendor_request_rejected"),
    }
  }

  return {
    kind: "uncertain",
    status: 502,
    error: extractVendorErrorCode(parsedBody, "upstream_unavailable"),
  }
}

/** @throws {never} */
export function decodeWebhookJson<S extends Schema.Top & { readonly DecodingServices: never }>(
  rawText: string,
  schema: S,
):
  | { readonly ok: true; readonly value: S["Type"] }
  | { readonly ok: false; readonly status: number; readonly error: string } {
  const parsed = parseJsonText(rawText)
  if (!parsed.ok) return { ok: false, status: 400, error: "invalid_webhook_json" }
  const decoded = Option.getOrUndefined(Schema.decodeUnknownOption(schema)(parsed.value))
  if (decoded === undefined) return { ok: false, status: 400, error: "invalid_webhook_payload" }
  return { ok: true, value: decoded }
}

/** @throws {never} */
export async function callVendorAndMap<T>(input: {
  readonly url: URL
  readonly method: "GET" | "POST" | "DELETE"
  readonly headers: Readonly<Record<string, string>>
  readonly body?: string
  readonly timeoutMs: number
  readonly fetchImpl?: typeof fetch
  readonly invalidError: string
  readonly mapBody: (body: unknown) => T | undefined
}): Promise<AdapterResult<T>> {
  const result = await executeVendorHttp(input)
  if (result.kind === "definite_rejection") {
    return { ok: false, status: result.status, error: result.error, retryable: false }
  }
  if (result.kind === "uncertain") {
    return { ok: false, status: result.status, error: result.error, retryable: true }
  }
  const mapped = input.mapBody(result.body)
  if (mapped === undefined) {
    return { ok: false, status: 502, error: input.invalidError, retryable: true }
  }
  return { ok: true, status: 200, data: mapped }
}

export interface IdempotentCacheEntry {
  readonly fingerprint: string
  readonly status: number
  readonly body: unknown
}

export type AdapterIdempotencyLookupResult =
  | { readonly kind: "miss" }
  | { readonly kind: "replay"; readonly status: number; readonly body: unknown }
  | { readonly kind: "conflict" }

export interface AdapterIdempotencyBackend {
  readonly get: (key: string) => IdempotentCacheEntry | undefined | Promise<IdempotentCacheEntry | undefined>
  readonly set: (key: string, entry: IdempotentCacheEntry) => void | Promise<void>
  readonly delete?: (key: string) => void | Promise<void>
}

export interface AdapterIdempotencyStoreOptions {
  readonly maxEntries?: number
  readonly backend?: AdapterIdempotencyBackend
}

export class AdapterIdempotencyStore {
  readonly #entries = new Map<string, IdempotentCacheEntry>()
  readonly #maxEntries: number
  readonly #backend: AdapterIdempotencyBackend | undefined

  constructor(maxEntriesOrOptions: number | AdapterIdempotencyStoreOptions = 1024) {
    if (typeof maxEntriesOrOptions === "number") {
      this.#maxEntries = Math.max(1, maxEntriesOrOptions)
      this.#backend = undefined
    } else {
      this.#maxEntries = Math.max(1, maxEntriesOrOptions.maxEntries ?? 1024)
      this.#backend = maxEntriesOrOptions.backend
    }
  }

  #putLocal(key: string, entry: IdempotentCacheEntry): void {
    if (this.#entries.size >= this.#maxEntries && !this.#entries.has(key)) {
      const oldest = this.#entries.keys().next().value
      if (oldest !== undefined) this.#entries.delete(oldest)
    }
    this.#entries.set(key, entry)
  }

  /** @throws {never} */
  lookup(
    scope: string,
    idempotencyKey: string | undefined,
    payload: unknown,
  ): AdapterIdempotencyLookupResult {
    if (idempotencyKey === undefined) return { kind: "miss" }
    const key = `${scope}:${idempotencyKey}`
    const existing = this.#entries.get(key)
    if (existing === undefined) return { kind: "miss" }
    const fp = fingerprintPayload(scope, payload)
    if (existing.fingerprint !== fp) return { kind: "conflict" }
    return { kind: "replay", status: existing.status, body: existing.body }
  }

  /** @throws {never} */
  async lookupAsync(
    scope: string,
    idempotencyKey: string | undefined,
    payload: unknown,
  ): Promise<AdapterIdempotencyLookupResult> {
    if (idempotencyKey === undefined) return { kind: "miss" }
    const local = this.lookup(scope, idempotencyKey, payload)
    if (local.kind !== "miss" || this.#backend === undefined) return local
    const key = `${scope}:${idempotencyKey}`
    try {
      const persisted = await this.#backend.get(key)
      if (persisted === undefined) return { kind: "miss" }
      this.#putLocal(key, persisted)
      const fp = fingerprintPayload(scope, payload)
      if (persisted.fingerprint !== fp) return { kind: "conflict" }
      return { kind: "replay", status: persisted.status, body: persisted.body }
    } catch {
      return { kind: "miss" }
    }
  }

  /** @throws {never} */
  record(scope: string, idempotencyKey: string | undefined, payload: unknown, status: number, body: unknown): void {
    if (idempotencyKey === undefined) return
    const key = `${scope}:${idempotencyKey}`
    this.#putLocal(key, {
      fingerprint: fingerprintPayload(scope, payload),
      status,
      body,
    })
  }

  /** @throws {never} */
  async recordAsync(
    scope: string,
    idempotencyKey: string | undefined,
    payload: unknown,
    status: number,
    body: unknown,
  ): Promise<void> {
    if (idempotencyKey === undefined) return
    const key = `${scope}:${idempotencyKey}`
    const entry: IdempotentCacheEntry = {
      fingerprint: fingerprintPayload(scope, payload),
      status,
      body,
    }
    this.#putLocal(key, entry)
    if (this.#backend !== undefined) {
      try {
        await this.#backend.set(key, entry)
      } catch {
        return
      }
    }
  }
}

/** @throws {never} */
export function createAdapterIdempotencyStore(
  maxEntriesOrOptions: number | AdapterIdempotencyStoreOptions = 1024,
): AdapterIdempotencyStore {
  return new AdapterIdempotencyStore(maxEntriesOrOptions)
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`
}

function fingerprintPayload(scope: string, payload: unknown): string {
  return createHash("sha256").update(`${scope}|${stableJson(payload)}`, "utf8").digest("hex")
}
