// spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"
import { sha256Hex } from "@repo/shared"
import { Option, Schema } from "effect"
import { validRxcui, type ValidRxcui } from "../gen/concierge__medicationsAndRefills.ts"
import {
  validPathSegmentId,
  validProviderUrl,
  type ValidPathSegmentId,
  type ValidProviderUrl,
} from "../gen/concierge__outboundVoice.ts"

export const DEFAULT_RXNAV_BASE_URL = "https://rxnav.nlm.nih.gov"
export const DEFAULT_OPENFDA_BASE_URL = "https://api.fda.gov"
export const DEFAULT_GOOGLE_PLACES_BASE_URL = "https://places.googleapis.com"
export const DEFAULT_CONCIERGE_HTTP_TIMEOUT_MS = 8_000
export const RXCUI_VALIDATION_ERROR = "rxcui must contain digits only with zero patient identifiers"
export const GOOGLE_PLACES_FIELD_MASK = "places.id,places.displayName,places.primaryType,places.rating"

const RXCUI_PATTERN = /^\d{1,12}$/
const NonBlankText = Schema.NonEmptyString.check(Schema.isPattern(/\S/))

function hasForbiddenPathChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) return true
    const ch = value[i]
    if (ch === "/" || ch === "\\" || ch === "%" || ch === "?" || ch === "#") return true
  }
  return /\s/.test(value)
}

/** @throws {never} */
export function verifyPathSegmentId(value: string): ValidPathSegmentId | undefined {
  const candidate = { value, length: value.length, hasForbiddenChars: hasForbiddenPathChars(value) }
  return validPathSegmentId(candidate) ? candidate : undefined
}

/** @throws {never} */
export function isSafePathSegmentId(value: string): boolean {
  return verifyPathSegmentId(value) !== undefined
}

const SafePathSegmentId = Schema.NonEmptyString.check(Schema.makeFilter(isSafePathSegmentId))

/** @throws {never} */
export function verifyProviderUrl(parsed: URL): ValidProviderUrl | undefined {
  const candidate = {
    protocol: parsed.protocol,
    host: parsed.hostname,
    hasCredentials: parsed.username !== "" || parsed.password !== "",
  }
  return validProviderUrl(candidate) ? candidate : undefined
}

/** @throws {never} */
export function isAllowedProviderUrl(parsed: URL): boolean {
  return verifyProviderUrl(parsed) !== undefined
}

/** @throws {never} */
export function parseHttpsUrl(raw: string | undefined): URL | undefined {
  const trimmed = raw?.trim() ?? ""
  if (trimmed === "") return undefined
  const parsed = URL.parse(trimmed)
  return parsed !== null && isAllowedProviderUrl(parsed) ? parsed : undefined
}

/** @throws {never} */
export function verifyRxcui(value: string): ValidRxcui | undefined {
  const candidate = { rxcui: value, digitsOnly: RXCUI_PATTERN.test(value), length: value.length }
  return validRxcui(candidate) ? candidate : undefined
}

/** @throws {never} */
export function isValidRxCui(value: string): boolean {
  return verifyRxcui(value) !== undefined
}

/** @throws {never} */
export function deterministicIdempotencyKey(scope: string, parts: readonly (string | number)[]): string {
  const canonical = [scope, ...parts.map((part) => String(part))]
    .map((part) => `${String(part.length)}:${part}`)
    .join("|")
  return `grace-${scope}-${sha256Hex(canonical).slice(0, 32)}`
}

export type CanonicalQuoteHashItem = {
  readonly productId: string
  readonly quantity: number
  readonly unitPriceCents: number
}

export type CanonicalQuoteHashInput = {
  readonly orderId: string
  readonly storeId: string
  readonly fulfillmentMode: "Delivery" | "Pickup"
  readonly subtotalCents: number
  readonly deliveryFeeCents: number
  readonly serviceFeeCents: number
  readonly smallOrderFeeCents: number
  readonly taxCents: number
  readonly tipCents: number
  readonly promoDiscountCents: number
  readonly estWeightBufferCents: number
  readonly totalCents: number
  readonly scheduledSlotId?: string
  readonly items?: readonly CanonicalQuoteHashItem[]
}

/** @throws {never} */
export function computeQuoteHash(input: CanonicalQuoteHashInput): string {
  const sortedItems = [...(input.items ?? [])]
    .sort((a, b) => a.productId.localeCompare(b.productId))
    .map((item) => `${item.productId.trim()}:${String(item.quantity)}:${String(item.unitPriceCents)}`)
  const parts = [
    input.orderId.trim(),
    input.storeId.trim(),
    input.fulfillmentMode,
    String(input.subtotalCents),
    String(input.deliveryFeeCents),
    String(input.serviceFeeCents),
    String(input.smallOrderFeeCents),
    String(input.taxCents),
    String(input.tipCents),
    String(input.promoDiscountCents),
    String(input.estWeightBufferCents),
    String(input.totalCents),
    (input.scheduledSlotId ?? "").trim(),
    ...sortedItems,
  ]
  const canonical = parts.map((part) => `${String(part.length)}:${part}`).join("|")
  return `qh-${sha256Hex(canonical).slice(0, 32)}`
}

export type RxNormOpenFdaOptions = {
  readonly rxNavBaseUrl?: string
  readonly openFdaBaseUrl?: string
  readonly openFdaApiKey?: string
  readonly timeoutMs?: number
  readonly fetchImpl?: typeof fetch
}

export type FetchedDrugLabel = {
  readonly rxcui: string
  readonly genericName: string
  readonly labelSummary: string
  readonly storageGuidance: string
  readonly source: "RxNormOpenFda"
}

export type FetchedPlaceCandidate = {
  readonly vendorId: string
  readonly displayName: string
  readonly category: string
  readonly ratingTenths: number
}

const RxNormPropertiesSchema = Schema.Struct({
  properties: Schema.optionalKey(
    Schema.Struct({
      rxcui: Schema.optionalKey(Schema.String),
      name: Schema.optionalKey(Schema.String),
    }),
  ),
})

const OpenFdaLabelResponseSchema = Schema.Struct({
  results: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        openfda: Schema.optionalKey(
          Schema.Struct({
            generic_name: Schema.optionalKey(Schema.Array(Schema.String)),
          }),
        ),
        indications_and_usage: Schema.optionalKey(Schema.Array(Schema.String)),
        description: Schema.optionalKey(Schema.Array(Schema.String)),
        how_supplied: Schema.optionalKey(Schema.Array(Schema.String)),
        storage_and_handling: Schema.optionalKey(Schema.Array(Schema.String)),
      }),
    ),
  ),
})

const TelnyxDialResponseSchema = Schema.Struct({
  data: Schema.Struct({
    call_control_id: SafePathSegmentId,
  }),
})

const RideDispatchResponseSchema = Schema.Struct({
  trip_id: Schema.optionalKey(SafePathSegmentId),
  tripRef: Schema.optionalKey(SafePathSegmentId),
  id: Schema.optionalKey(SafePathSegmentId),
})

const GroceryOrderResponseSchema = Schema.Struct({
  order_id: Schema.optionalKey(NonBlankText),
  orderRef: Schema.optionalKey(NonBlankText),
  id: Schema.optionalKey(NonBlankText),
})

const BillPaymentResponseSchema = Schema.Struct({
  id: Schema.optionalKey(NonBlankText),
  paymentRef: Schema.optionalKey(NonBlankText),
  check_id: Schema.optionalKey(NonBlankText),
})

const PlaidAverageResponseSchema = Schema.Struct({
  rollingAverageCents: Schema.optionalKey(Schema.Number),
  rolling_average_cents: Schema.optionalKey(Schema.Number),
})

const GooglePlacesSearchResponseSchema = Schema.Struct({
  places: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        id: NonBlankText,
        displayName: Schema.optionalKey(
          Schema.Struct({
            text: Schema.optionalKey(Schema.String),
          }),
        ),
        primaryType: Schema.optionalKey(Schema.String),
        rating: Schema.optionalKey(Schema.Number),
      }),
    ),
  ),
})

const decodeRxNormProperties = Schema.decodeUnknownOption(RxNormPropertiesSchema)
const decodeOpenFdaLabelResponse = Schema.decodeUnknownOption(OpenFdaLabelResponseSchema)
const decodeTelnyxDialResponse = Schema.decodeUnknownOption(TelnyxDialResponseSchema)
const decodeRideDispatchResponse = Schema.decodeUnknownOption(RideDispatchResponseSchema)
const decodeGroceryOrderResponse = Schema.decodeUnknownOption(GroceryOrderResponseSchema)
const decodeBillPaymentResponse = Schema.decodeUnknownOption(BillPaymentResponseSchema)
const decodePlaidAverageResponse = Schema.decodeUnknownOption(PlaidAverageResponseSchema)
const decodeGooglePlacesSearchResponse = Schema.decodeUnknownOption(GooglePlacesSearchResponseSchema)

/** @throws {never} */
export function parseHttpTimeoutMs(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_CONCIERGE_HTTP_TIMEOUT_MS
  const parsed = Number.parseInt(raw.trim(), 10)
  return Number.isInteger(parsed) && parsed >= 500 && parsed <= 60_000
    ? parsed
    : DEFAULT_CONCIERGE_HTTP_TIMEOUT_MS
}

/** @throws {Error} */
export function buildProviderUrl(baseUrl: string, path: string): URL {
  const target = new URL(path, baseUrl)
  if (verifyProviderUrl(target) === undefined) {
    throw new Error(`Concierge provider URL must use HTTPS or loopback HTTP: ${target.protocol}//${target.hostname}`)
  }
  return target
}

/** @throws {Error} */
export async function parseJsonResponse(response: Response, allowNotFound = false): Promise<unknown> {
  if (response.status === 404 && allowNotFound) {
    await response.body?.cancel().catch(() => undefined)
    return undefined
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    throw new Error(`Upstream provider returned HTTP ${String(response.status)}`)
  }
  try {
    return await response.json()
  } catch {
    throw new Error("Upstream provider returned invalid JSON")
  }
}

function firstNonBlankText(values: readonly string[] | undefined): string | undefined {
  if (values === undefined) return undefined
  for (const item of values) {
    const trimmed = item.trim()
    if (trimmed !== "") return trimmed.slice(0, 400)
  }
  return undefined
}

/** @throws {Error} */
export function parseRxNormOpenFdaLabel(rxcui: string, rxNormRaw: unknown, openFdaRaw: unknown): FetchedDrugLabel {
  const rxNormDecoded = decodeRxNormProperties(rxNormRaw)
  if (Option.isNone(rxNormDecoded)) {
    throw new Error("RxNorm properties response failed schema validation")
  }
  const rxNormName = rxNormDecoded.value.properties?.name?.trim() ?? ""

  let fdaGenericName = ""
  let labelSummary = "Refer to pharmacy container label for full verbatim monograph."
  let storageGuidance = "Store according to pharmacy container label."
  if (openFdaRaw !== undefined) {
    const fdaDecoded = decodeOpenFdaLabelResponse(openFdaRaw)
    if (Option.isNone(fdaDecoded)) {
      throw new Error("openFDA label response failed schema validation")
    }
    const firstResult = fdaDecoded.value.results?.[0]
    if (firstResult !== undefined) {
      fdaGenericName = firstNonBlankText(firstResult.openfda?.generic_name) ?? ""
      labelSummary =
        firstNonBlankText(firstResult.indications_and_usage)
        ?? firstNonBlankText(firstResult.description)
        ?? firstNonBlankText(firstResult.how_supplied)
        ?? labelSummary
      storageGuidance = firstNonBlankText(firstResult.storage_and_handling) ?? storageGuidance
    }
  }

  const genericName = rxNormName !== "" ? rxNormName : fdaGenericName
  if (genericName === "") {
    throw new Error(`RxNorm concept ${rxcui} returned no generic drug name`)
  }
  return {
    rxcui,
    genericName,
    labelSummary,
    storageGuidance,
    source: "RxNormOpenFda",
  }
}

/** @throws {Error} */
export function parseTelnyxDialRef(raw: unknown): string {
  const decoded = decodeTelnyxDialResponse(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Telnyx Call Control v2 response missing data.call_control_id")
  }
  return decoded.value.data.call_control_id
}

/** @throws {Error} */
export function parseRideTripRef(raw: unknown): string {
  const decoded = decodeRideDispatchResponse(raw)
  const tripRef = Option.isSome(decoded)
    ? decoded.value.trip_id ?? decoded.value.tripRef ?? decoded.value.id
    : undefined
  if (tripRef === undefined) {
    throw new Error("Ride provider response missing trip identifier")
  }
  return tripRef
}

/** @throws {Error} */
export function parseGroceryOrderRef(raw: unknown): string {
  const decoded = decodeGroceryOrderResponse(raw)
  const orderRef = Option.isSome(decoded)
    ? decoded.value.order_id ?? decoded.value.orderRef ?? decoded.value.id
    : undefined
  if (orderRef === undefined) {
    throw new Error("Grocery merchant response missing order identifier")
  }
  return orderRef
}

/** @throws {Error} */
export function parseBillPaymentRef(raw: unknown): string {
  const decoded = decodeBillPaymentResponse(raw)
  const paymentRef = Option.isSome(decoded)
    ? decoded.value.paymentRef ?? decoded.value.check_id ?? decoded.value.id
    : undefined
  if (paymentRef === undefined) {
    throw new Error("Bill-pay provider response missing payment identifier")
  }
  return paymentRef
}

/** @throws {Error} */
export function parsePlaidRollingAverage(raw: unknown): number {
  const decoded = decodePlaidAverageResponse(raw)
  const cents = Option.isSome(decoded)
    ? decoded.value.rollingAverageCents ?? decoded.value.rolling_average_cents
    : undefined
  if (cents === undefined || !Number.isInteger(cents) || cents < 0) {
    throw new Error("Plaid rolling-average response missing non-negative integer cents")
  }
  return cents
}

/** @throws {Error} */
export function parseGooglePlacesCandidates(raw: unknown, query: string): readonly FetchedPlaceCandidate[] {
  const decoded = decodeGooglePlacesSearchResponse(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Google Places response failed schema validation")
  }
  return (decoded.value.places ?? []).map((place) => ({
    vendorId: place.id,
    displayName: place.displayName?.text?.trim() || place.id,
    category: place.primaryType?.trim() || query,
    ratingTenths: place.rating !== undefined && Number.isFinite(place.rating)
      ? Math.round(place.rating * 10)
      : 0,
  }))
}
