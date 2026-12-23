// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
const UTF8_FATAL_DECODER = new TextDecoder("utf-8", { fatal: true })

const ENCLAVE_SESSION_TOKEN_PATTERN = /^eliza_session_[A-Za-z0-9_-]{43}$/
const ENCLAVE_DEVICE_BEARER_PATTERN = /^Bearer (eliza_mobile_[0-9a-f]{64})$/
const SESSION_COOKIE_PREFIXES = ["__Host-eliza-session=", "eliza-session="] as const

function extractSingleCookieToken(cookieHeader: string, prefix: string): string | undefined {
  const matches = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(prefix))
  if (matches.length !== 1) return undefined
  const value = matches[0]?.slice(prefix.length) ?? ""
  return ENCLAVE_SESSION_TOKEN_PATTERN.test(value) ? value : undefined
}

/** @throws {never} */
export function sessionToken(request: Request, allowDeviceBearer = false): string | undefined {
  const authorization = request.headers.get("authorization")
  if (authorization !== null) {
    return /^Bearer (eliza_session_[A-Za-z0-9_-]{43})$/.exec(authorization)?.[1] ??
      (allowDeviceBearer ? ENCLAVE_DEVICE_BEARER_PATTERN.exec(authorization)?.[1] : undefined)
  }
  const cookieHeader = request.headers.get("cookie")
  if (cookieHeader === null) return undefined
  for (const prefix of SESSION_COOKIE_PREFIXES) {
    const present = cookieHeader
      .split(";")
      .some((part) => part.trim().startsWith(prefix))
    if (present) {
      return extractSingleCookieToken(cookieHeader, prefix)
    }
  }
  return undefined
}

export type BoundedTextResult =
  | { readonly kind: "ok"; readonly text: string }
  | { readonly kind: "too_large" }
  | { readonly kind: "invalid"; readonly detail: string }

export type BoundedJsonResult =
  | { readonly kind: "ok"; readonly value: unknown }
  | { readonly kind: "too_large" }
  | { readonly kind: "invalid"; readonly detail: string }

export type BoundedBytesResult =
  | { readonly kind: "ok"; readonly bytes: Uint8Array }
  | { readonly kind: "too_large" }
  | { readonly kind: "invalid"; readonly detail: string }

/** @throws {never} */
export async function readBoundedBytes(request: Request, maxBytes: number): Promise<BoundedBytesResult> {
  const contentLength = request.headers.get("content-length")
  if (contentLength !== null && /^\d+$/.test(contentLength.trim())) {
    if (Number(contentLength.trim()) > maxBytes) {
      return { kind: "too_large" }
    }
  }
  if (request.body === null) {
    return { kind: "ok", bytes: new Uint8Array() }
  }
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value === undefined) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        void reader.cancel().catch(() => undefined)
        return { kind: "too_large" }
      }
      chunks.push(value)
    }
  } catch {
    return { kind: "invalid", detail: "unreadable_body" }
  }
  return { kind: "ok", bytes: chunks.length === 1 ? (chunks[0] ?? new Uint8Array()) : concatChunks(chunks, totalBytes) }
}

/** @throws {never} */
export function decodeUtf8Json(bytes: Uint8Array): BoundedJsonResult {
  if (bytes.byteLength === 0) return { kind: "ok", value: {} }
  let rawText: string
  try {
    rawText = UTF8_FATAL_DECODER.decode(bytes)
  } catch {
    return { kind: "invalid", detail: "invalid_utf8" }
  }
  if (rawText.trim().length === 0) return { kind: "ok", value: {} }
  try {
    return { kind: "ok", value: JSON.parse(rawText) as unknown }
  } catch {
    return { kind: "invalid", detail: "invalid_json" }
  }
}

/** @throws {never} */
export async function readBoundedTextBody(request: Request, maxBytes: number): Promise<BoundedTextResult> {
  const read = await readBoundedBytes(request, maxBytes)
  if (read.kind !== "ok") return read
  if (read.bytes.byteLength === 0) return { kind: "ok", text: "" }
  try {
    return { kind: "ok", text: UTF8_FATAL_DECODER.decode(read.bytes) }
  } catch {
    return { kind: "invalid", detail: "invalid_utf8" }
  }
}

/** @throws {never} */
export async function readBoundedJsonBody(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const read = await readBoundedBytes(request, maxBytes)
  return read.kind === "ok" ? decodeUtf8Json(read.bytes) : read
}

function concatChunks(chunks: readonly Uint8Array[], totalBytes: number): Uint8Array {
  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

/** @throws {never} */
export function generateRequestId(): string {
  return crypto.randomUUID()
}

/** @throws {never} */
export function jsonResponse(
  status: number,
  payload: unknown,
  headers?: Readonly<Record<string, string>>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...(headers ?? {}),
    },
  })
}

// spec/cloud/enclave.md, "A file is available only after all its bytes arrived and matched its hash"
/** @throws {never} */
export function fileResponse(bytes: Uint8Array, contentType: string): Response {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: { "content-type": contentType, "content-disposition": "attachment", "cache-control": "private, no-store" },
  })
}

/** @throws {never} */
export function emptyResponse(
  status: number,
  headers?: Readonly<Record<string, string>>,
): Response {
  return new Response(null, headers === undefined ? { status } : { status, headers })
}

/** @throws {never} */
export function attachResponseHeaders(
  response: Response,
  extra: Readonly<Record<string, string>>,
): Response {
  const headers = new Headers(response.headers)
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
