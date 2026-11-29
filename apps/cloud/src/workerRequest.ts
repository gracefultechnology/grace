// spec/app/setup.md, "Story: Sign in to Grace and manage my subscription"; spec/app/conversation.md, "Story: Talk with Grace through her cloud voice"
const SESSION_COOKIE = "__Host-eliza-session="
const SESSION_TOKEN = /^eliza_session_[A-Za-z0-9_-]{43}$/
const HOSTED_SESSION_ROUTES: ReadonlySet<string> = new Set<`${"GET" | "POST"} /${string}`>([
  "GET /api/v1/billing/limits",
  "POST /api/v1/subscription/redeem",
  "POST /api/v1/subscriptions/checkout",
  "POST /api/v1/subscriptions/portal",
  "POST /api/v1/voice/speech/consent",
  "POST /api/v1/voice/speech/session",
])
const HOSTED_SPEECH_REVOKE = /^POST \/api\/v1\/voice\/speech\/session\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/revoke$/

/** @throws {never} */
export function forwardedRequest(request: Request, name: string, value: string): Request {
  const headers = new Headers(request.headers)
  headers.set(name, value)
  return new Request(request, { headers })
}

/** @throws {never} */
export function browserSessionCookie(request: Request): string | undefined {
  const cookies = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(SESSION_COOKIE))
  return cookies.length === 1 ? cookies[0] : undefined
}

/** @throws {never} */
export function extractSessionToken(request: Request): string | undefined {
  const auth = request.headers.get("authorization")
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7).trim()
    return token.length > 0 ? token : undefined
  }
  const cookie = browserSessionCookie(request)
  if (cookie === undefined) return undefined
  const token = cookie.slice(SESSION_COOKIE.length)
  return SESSION_TOKEN.test(token) ? token : undefined
}

/** @throws {never} */
export function hostedSessionRequest(request: Request, url: URL, webOrigin: string): Request {
  if (request.headers.get("origin") !== webOrigin || request.headers.has("authorization")) return request
  const route = `${request.method} ${url.pathname}`
  if (!HOSTED_SESSION_ROUTES.has(route) && !HOSTED_SPEECH_REVOKE.test(route) && !url.pathname.startsWith("/api/product/enclave/")) {
    return request
  }
  const session = browserSessionCookie(request)?.slice(SESSION_COOKIE.length)
  return session !== undefined && SESSION_TOKEN.test(session)
    ? forwardedRequest(request, "authorization", `Bearer ${session}`)
    : request
}

/** @throws {never} */
export function stripeWebhookRequest(request: Request, url: URL): Request {
  if (request.method !== "POST" || url.pathname !== "/api/v1/billing/webhook") return request
  const destination = new URL(url)
  destination.pathname = "/api/stripe/webhook"
  return new Request(destination, request)
}

/** @throws {never} */
export function isReturnTemplate(pathname: string): boolean {
  try {
    return /^\/(?:return-to-app(?:\.connected)?|checkout-outcome\.(?:paid|canceled))\.html$/.test(decodeURI(pathname))
  } catch {
    return false
  }
}

export type BoundedJsonResult =
  | { readonly kind: "ok"; readonly value: unknown }
  | { readonly kind: "too_large" }
  | { readonly kind: "invalid"; readonly detail: string }

/** @throws {never} */
export async function readBoundedJsonBody(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const contentLength = request.headers.get("content-length")
  if (contentLength !== null && /^\d+$/.test(contentLength.trim())) {
    if (Number(contentLength.trim()) > maxBytes) {
      return { kind: "too_large" }
    }
  }
  if (request.body === null) {
    return { kind: "ok", value: {} }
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
        await reader.cancel().catch(() => undefined)
        return { kind: "too_large" }
      }
      chunks.push(value)
    }
  } catch {
    return { kind: "invalid", detail: "unreadable_body" }
  }
  if (totalBytes === 0) return { kind: "ok", value: {} }
  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  let rawText: string
  try {
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(merged)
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
