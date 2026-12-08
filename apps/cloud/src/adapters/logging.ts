// spec/cloud/providerAdapters.md, "Story: Keep vendor sandbox credentials, internal keys, token sealing keys, and webhook signing secrets behind egress sinks"
const REDACTED_KEYS = new Set([
  "authorization",
  "secret",
  "password",
  "token",
  "access_token",
  "accesstoken",
  "public_token",
  "publictoken",
  "link_token",
  "linktoken",
  "api_key",
  "apikey",
  "client_secret",
  "clientsecret",
  "client_id",
  "clientid",
  "signature",
  "x-uber-signature",
  "x-grace-system-signature",
  "phone",
  "phone_number",
  "phonenumber",
  "email",
  "recipient",
  "address",
  "street",
  "first_name",
  "firstname",
  "last_name",
  "lastname",
  "name",
  "payee",
  "rider",
  "guest",
  "driver_note",
  "drivernote",
  "note_for_driver",
  "account_number",
  "accountnumber",
  "routing_number",
  "routingnumber",
  "pan",
  "card",
  "fundingtokenref",
  "funding_token_ref",
])

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE_PATTERN = /(?<![0-9a-fA-F])(?:\+\d[\d\s().-]{7,}\d|\(\d{3}\)\s?\d{3}[-\s]\d{4}|\b\d{3}[-\s]\d{3}[-\s]\d{4}\b)(?![0-9a-fA-F])/g
const BEARER_PATTERN = /Bearer\s+\S+/gi

function scrubString(value: string): string {
  return value
    .replaceAll(BEARER_PATTERN, "Bearer [REDACTED]")
    .replaceAll(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replaceAll(PHONE_PATTERN, "[REDACTED_PHONE]")
}

function isRedactedKey(key: string): boolean {
  const lowered = key.toLowerCase()
  if (REDACTED_KEYS.has(lowered)) return true
  return (
    lowered.includes("secret") ||
    lowered.includes("token") ||
    lowered.includes("password") ||
    lowered.includes("apikey") ||
    lowered.includes("api_key") ||
    lowered.includes("signature") ||
    lowered.includes("phone") ||
    lowered.includes("email") ||
    lowered.includes("address") ||
    lowered.includes("payee") ||
    lowered.includes("rider") ||
    lowered.includes("recipient")
  )
}

/** @throws {never} */
export function redactForAuditLog(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[REDACTED_DEPTH]"
  if (value === null || value === undefined) return value
  if (typeof value === "string") return scrubString(value)
  if (typeof value === "number" || typeof value === "boolean") return value
  if (Array.isArray(value)) {
    return value.map((item) => redactForAuditLog(item, depth + 1))
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isRedactedKey(k) ? "[REDACTED]" : redactForAuditLog(v, depth + 1)
    }
    return out
  }
  return "[REDACTED]"
}

export interface AdapterAuditLogEntry {
  readonly event: string
  readonly correlationId: string
  readonly provider: string
  readonly method: string
  readonly path: string
  readonly status: number
  readonly outcome: string
  readonly idempotencyKeyPresent?: boolean
  readonly detail?: Readonly<Record<string, unknown>>
}

/** @throws {never} */
export function sanitizeAuditLogEntry(entry: AdapterAuditLogEntry): Readonly<Record<string, unknown>> {
  const base: Record<string, unknown> = {
    event: entry.event,
    correlationId: entry.correlationId,
    provider: entry.provider,
    method: entry.method,
    path: entry.path,
    status: entry.status,
    outcome: entry.outcome,
    ...(entry.idempotencyKeyPresent === undefined ? {} : { idempotencyKeyPresent: entry.idempotencyKeyPresent }),
  }
  if (entry.detail !== undefined) {
    base.detail = redactForAuditLog(entry.detail)
  }
  return base
}
