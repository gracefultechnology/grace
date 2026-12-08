// spec/app/conversation.md, "Cloud speech tokens and inference keys leave only to their cloud endpoints"

export const hostFetch: typeof fetch = (input, init) => globalThis.fetch(input, init)

export const isHostOnline = (): boolean => typeof navigator === "undefined" ? true : navigator.onLine

export const randomUuid = (): string => globalThis.crypto.randomUUID()

export function plainHeaders(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {}
  if (Array.isArray(headers)) return Object.fromEntries(headers)
  if (headers instanceof globalThis.Headers) return Object.fromEntries(headers.entries())
  return { ...headers }
}
