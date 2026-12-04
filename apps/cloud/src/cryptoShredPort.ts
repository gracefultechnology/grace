// spec/platform/phiEnclave.md, "Story: Cryptographically shred a household's H-DEK on deletion while keeping 6-year WORM audits"
import { isAllowedProviderUrl } from "@repo/concierge"
import type { EnclaveEnv } from "./enclaveSchemas.ts"

export interface HttpCryptoShredReceipt {
  readonly kmsScheduledDeletion: boolean
  readonly s3ObjectsPurged: boolean
}

export interface HttpCryptoShredPort {
  shredHousehold(input: {
    readonly householdId: string
    readonly kmsKeyArn: string
  }): Promise<HttpCryptoShredReceipt>
}

const DEFAULT_SHRED_TIMEOUT_MS = 8_000

function parseAllowedOrigin(raw: string | undefined): URL | undefined {
  const trimmed = raw?.trim() ?? ""
  if (trimmed === "") return undefined
  const parsed = URL.parse(trimmed)
  return parsed !== null && isAllowedProviderUrl(parsed) ? parsed : undefined
}

/** @throws {never} */
export function createHttpCryptoShredPort(
  env: EnclaveEnv,
  fetchImpl?: typeof fetch,
): HttpCryptoShredPort | undefined {
  const kmsUrl = parseAllowedOrigin(env.KMS_ENDPOINT_URL)
  const s3Url = parseAllowedOrigin(env.S3_ENDPOINT_URL)
  if (kmsUrl === undefined || s3Url === undefined) return undefined
  const bucket = env.S3_PHI_BUCKET?.trim() || "grace-phi-enclave"
  const kmsKey = env.KMS_API_KEY?.trim() ?? ""
  const s3Key = env.S3_API_KEY?.trim() ?? ""
  const doFetch = fetchImpl ?? globalThis.fetch

  return {
    async shredHousehold({ householdId, kmsKeyArn }) {
      const kmsHeaders: Record<string, string> = {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": "TrentService.ScheduleKeyDeletion",
      }
      if (kmsKey.length > 0) kmsHeaders.authorization = `Bearer ${kmsKey}`
      const kmsRes = await doFetch(new URL("/", kmsUrl), {
        method: "POST",
        headers: kmsHeaders,
        body: JSON.stringify({
          KeyId: kmsKeyArn,
          PendingWindowInDays: 7,
          householdId,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(DEFAULT_SHRED_TIMEOUT_MS),
      })
      if (!kmsRes.ok) {
        await kmsRes.body?.cancel().catch(() => undefined)
        throw new Error(`KMS ScheduleKeyDeletion failed with HTTP ${String(kmsRes.status)}`)
      }
      await kmsRes.body?.cancel().catch(() => undefined)

      const s3Headers: Record<string, string> = {}
      if (s3Key.length > 0) s3Headers.authorization = `Bearer ${s3Key}`
      const s3Res = await doFetch(
        new URL(`/${encodeURIComponent(bucket)}/households/${encodeURIComponent(householdId)}`, s3Url),
        {
          method: "DELETE",
          headers: s3Headers,
          redirect: "error",
          signal: AbortSignal.timeout(DEFAULT_SHRED_TIMEOUT_MS),
        },
      )
      if (!s3Res.ok) {
        await s3Res.body?.cancel().catch(() => undefined)
        throw new Error(`S3 household purge failed with HTTP ${String(s3Res.status)}`)
      }
      await s3Res.body?.cancel().catch(() => undefined)

      return { kmsScheduledDeletion: true, s3ObjectsPurged: true }
    },
  }
}
