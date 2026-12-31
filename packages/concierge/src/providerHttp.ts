// spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Restock the usual"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"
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

export type RxNormOpenFdaOptions = {
  readonly rxNavBaseUrl?: string
  readonly openFdaBaseUrl?: string
  readonly openFdaApiKey?: string
  readonly timeoutMs?: number
}

export type FetchedDrugLabel = {
  readonly rxcui: string
  readonly genericName: string
  readonly labelSummary: string
  readonly storageGuidance: string
  readonly source: "RxNormOpenFda"
}

export type FetchedDrugMatch = {
  readonly rxcui: string
  readonly name: string
}

export type FetchedPlaceCandidate = {
  readonly vendorId: string
  readonly displayName: string
  readonly category: string
  readonly ratingTenths: number
}

export type FetchedPlaceDetails = {
  readonly vendorId: string
  readonly displayName: string
  readonly formattedAddress: string
  readonly nationalPhoneNumber: string
  readonly websiteUri: string
  readonly ratingTenths: number
}

export type FetchedRideQuote = {
  readonly quoteRef: string
  readonly fareCents: number
  readonly fareMaxCents: number
  readonly pickupEtaMin: number
  readonly expiresAt: number
}

export type FetchedRideStatus = {
  readonly tripRef: string
  readonly status: string
  readonly etaMin?: number
  readonly fareCents?: number
  readonly driver?: {
    readonly firstName: string
    readonly carModel: string
    readonly plate: string
  }
}

export type FetchedShoppingListLink = {
  readonly linkRef: string
  readonly url: string
  readonly expiresAt?: string
}

export type FetchedBillPaymentStatus = {
  readonly paymentRef: string
  readonly status: string
  readonly amountCents?: number
}

export type FetchedPlaidLinkToken = {
  readonly linkToken: string
  readonly expiration: string
}

export type FetchedPlaidItemExchange = {
  readonly itemRef: string
}

export type FetchedPlaidTransaction = {
  readonly transactionRef: string
  readonly amountCents: number
  readonly date: string
  readonly merchantName?: string
  readonly pending: boolean
}

export type FetchedPlaidTransactionsSync = {
  readonly added: readonly FetchedPlaidTransaction[]
  readonly modified: readonly FetchedPlaidTransaction[]
  readonly removed: readonly string[]
  readonly nextCursor: string
  readonly hasMore: boolean
}

const RxNormPropertiesSchema = Schema.Struct({
  properties: Schema.optionalKey(
    Schema.Struct({
      rxcui: Schema.optionalKey(Schema.String),
      name: Schema.optionalKey(Schema.String),
    }),
  ),
})

const RxNormDrugsSchema = Schema.Struct({
  drugGroup: Schema.optionalKey(
    Schema.Struct({
      conceptGroup: Schema.optionalKey(
        Schema.Array(
          Schema.Struct({
            tty: Schema.optionalKey(Schema.String),
            conceptProperties: Schema.optionalKey(
              Schema.Array(Schema.Struct({ rxcui: Schema.String, name: Schema.String, tty: Schema.optionalKey(Schema.String) })),
            ),
          }),
        ),
      ),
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
const decodeRxNormDrugs = Schema.decodeUnknownOption(RxNormDrugsSchema)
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

export class ProviderHttpError extends Error {
  readonly httpStatus: number | undefined
  readonly uncertain: boolean

  constructor(message: string, options: { readonly httpStatus?: number; readonly uncertain: boolean }) {
    super(message)
    this.name = "ProviderHttpError"
    this.httpStatus = options.httpStatus
    this.uncertain = options.uncertain
  }
}

const SENSITIVE_FIELD_PATTERN =
  /phone|email|address|street|pan|card|account|routing|ssn|token|secret|password|authorization|api.?key|cookie|credential/i

/** @throws {never} */
export function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value
  if (typeof value === "string") {
    return value.length > 240 ? `${value.slice(0, 240)}...` : value
  }
  if (typeof value === "number" || typeof value === "boolean") return value
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveFields(item, depth + 1))
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_FIELD_PATTERN.test(k) ? "[REDACTED]" : redactSensitiveFields(v, depth + 1)
    }
    return out
  }
  return "[REDACTED]"
}

/** @throws {Error} */
export async function parseJsonResponse(response: Response, allowNotFound = false): Promise<unknown> {
  if (response.status === 404 && allowNotFound) {
    await response.body?.cancel().catch(() => undefined)
    return undefined
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    const uncertain = response.status === 408 || response.status === 429 || response.status >= 500
    throw new ProviderHttpError(`Upstream provider returned HTTP ${String(response.status)}`, {
      httpStatus: response.status,
      uncertain,
    })
  }
  try {
    return await response.json()
  } catch {
    throw new ProviderHttpError("Upstream provider returned invalid JSON", {
      httpStatus: response.status,
      uncertain: true,
    })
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

export const MAX_DRUG_MATCHES = 12

/** @throws {Error} */
export function parseRxNormDrugMatches(raw: unknown, mustContain: readonly string[]): readonly FetchedDrugMatch[] {
  const decoded = decodeRxNormDrugs(raw)
  if (Option.isNone(decoded)) {
    throw new Error("RxNorm drugs response failed schema validation")
  }
  const words = mustContain
    .flatMap((word) => word.toLowerCase().replace(/(\d)(?=[a-z])/g, "$1 ").split(" "))
    .map((word) => word.replace(/(?<=ch)es$|s$/, ""))
    .filter((word) => word !== "pill")
  const groups = decoded.value.drugGroup?.conceptGroup ?? []
  const products = [...groups.filter((g) => g.tty === "SCD"), ...groups.filter((g) => g.tty === "SBD")]
  return products
    .flatMap((g) => g.conceptProperties ?? [])
    .filter((c) => isValidRxCui(c.rxcui) && c.name.trim() !== "")
    .filter((c) => words.every((word) => /^[\d.]+$/.test(word)
      ? c.name.split(/[^\d.]+/).includes(word)
      : c.name.toLowerCase().includes(word)))
    .slice(0, MAX_DRUG_MATCHES)
    .map((c) => ({ rxcui: c.rxcui, name: c.name.trim() }))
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

export const GOOGLE_PLACE_DETAILS_FIELD_MASK = "id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,rating"

const GooglePlaceDetailsResponseSchema = Schema.Struct({
  id: NonBlankText,
  displayName: Schema.optionalKey(Schema.Struct({ text: Schema.optionalKey(Schema.String) })),
  formattedAddress: Schema.optionalKey(Schema.String),
  nationalPhoneNumber: Schema.optionalKey(Schema.String),
  websiteUri: Schema.optionalKey(Schema.String),
  rating: Schema.optionalKey(Schema.Number),
})

const RideQuoteResponseSchema = Schema.Struct({
  quoteRef: NonBlankText,
  fareCents: Schema.Number,
  fareMaxCents: Schema.Number,
  pickupEtaMin: Schema.Number,
  expiresAt: Schema.Union([Schema.Number, NonBlankText]),
})

const RideDriverSchema = Schema.Struct({
  firstName: Schema.String,
  carModel: Schema.String,
  plate: Schema.String,
})

const RideStatusResponseSchema = Schema.Struct({
  trip_id: Schema.optionalKey(SafePathSegmentId),
  tripRef: Schema.optionalKey(SafePathSegmentId),
  id: Schema.optionalKey(SafePathSegmentId),
  status: NonBlankText,
  etaMin: Schema.optionalKey(Schema.Number),
  fareCents: Schema.optionalKey(Schema.Number),
  driver: Schema.optionalKey(RideDriverSchema),
})

const RideListResponseSchema = Schema.Struct({
  trips: Schema.Array(RideStatusResponseSchema),
})

const ShoppingListLinkResponseSchema = Schema.Struct({
  linkRef: NonBlankText,
  url: NonBlankText,
  expiresAt: Schema.optionalKey(Schema.String),
})

const BillPaymentStatusResponseSchema = Schema.Struct({
  id: Schema.optionalKey(NonBlankText),
  paymentRef: Schema.optionalKey(NonBlankText),
  check_id: Schema.optionalKey(NonBlankText),
  status: NonBlankText,
  amountCents: Schema.optionalKey(Schema.Number),
})

const BillPaymentListResponseSchema = Schema.Struct({
  payments: Schema.Array(BillPaymentStatusResponseSchema),
})

const PlaidLinkTokenResponseSchema = Schema.Struct({
  linkToken: NonBlankText,
  expiration: NonBlankText,
})

const PlaidItemExchangeResponseSchema = Schema.Struct({
  itemRef: NonBlankText,
})

const PlaidTransactionSchema = Schema.Struct({
  transactionRef: NonBlankText,
  amountCents: Schema.Number,
  date: NonBlankText,
  merchantName: Schema.optionalKey(Schema.String),
  pending: Schema.Boolean,
})

const PlaidTransactionsSyncResponseSchema = Schema.Struct({
  added: Schema.Array(PlaidTransactionSchema),
  modified: Schema.Array(PlaidTransactionSchema),
  removed: Schema.Array(NonBlankText),
  nextCursor: Schema.String,
  hasMore: Schema.Boolean,
})

const decodeGooglePlaceDetails = Schema.decodeUnknownOption(GooglePlaceDetailsResponseSchema)
const decodeRideQuote = Schema.decodeUnknownOption(RideQuoteResponseSchema)
const decodeRideStatus = Schema.decodeUnknownOption(RideStatusResponseSchema)
const decodeRideList = Schema.decodeUnknownOption(RideListResponseSchema)
const decodeShoppingListLink = Schema.decodeUnknownOption(ShoppingListLinkResponseSchema)
const decodeBillPaymentStatus = Schema.decodeUnknownOption(BillPaymentStatusResponseSchema)
const decodeBillPaymentList = Schema.decodeUnknownOption(BillPaymentListResponseSchema)
const decodePlaidLinkToken = Schema.decodeUnknownOption(PlaidLinkTokenResponseSchema)
const decodePlaidItemExchange = Schema.decodeUnknownOption(PlaidItemExchangeResponseSchema)
const decodePlaidTransactionsSync = Schema.decodeUnknownOption(PlaidTransactionsSyncResponseSchema)

function toRideStatus(row: typeof RideStatusResponseSchema.Type): FetchedRideStatus {
  const tripRef = row.tripRef ?? row.trip_id ?? row.id
  if (tripRef === undefined) {
    throw new Error("Ride status response missing trip identifier")
  }
  return {
    tripRef,
    status: row.status,
    ...(row.etaMin === undefined ? {} : { etaMin: Math.round(row.etaMin) }),
    ...(row.fareCents === undefined ? {} : { fareCents: Math.round(row.fareCents) }),
    ...(row.driver === undefined ? {} : { driver: row.driver }),
  }
}

function toBillPaymentStatus(row: typeof BillPaymentStatusResponseSchema.Type): FetchedBillPaymentStatus {
  const paymentRef = row.paymentRef ?? row.check_id ?? row.id
  if (paymentRef === undefined) {
    throw new Error("Bill payment status response missing payment identifier")
  }
  return {
    paymentRef,
    status: row.status,
    ...(row.amountCents === undefined ? {} : { amountCents: Math.round(row.amountCents) }),
  }
}

/** @throws {Error} */
export function parseGooglePlaceDetailsResponse(raw: unknown): FetchedPlaceDetails {
  const decoded = decodeGooglePlaceDetails(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Google Place Details response failed schema validation")
  }
  const value = decoded.value
  return {
    vendorId: value.id,
    displayName: value.displayName?.text?.trim() || value.id,
    formattedAddress: value.formattedAddress?.trim() ?? "",
    nationalPhoneNumber: value.nationalPhoneNumber?.trim() ?? "",
    websiteUri: value.websiteUri?.trim() ?? "",
    ratingTenths: value.rating !== undefined && Number.isFinite(value.rating) ? Math.round(value.rating * 10) : 0,
  }
}

/** @throws {Error} */
export function parseRideQuoteResponse(raw: unknown): FetchedRideQuote {
  const decoded = decodeRideQuote(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Ride quote response failed schema validation")
  }
  const value = decoded.value
  if (value.fareCents < 0 || value.fareMaxCents < value.fareCents || value.pickupEtaMin < 0) {
    throw new Error("Ride quote response contained invalid fare or ETA")
  }
  const parsedExpiresAt =
    typeof value.expiresAt === "number"
      ? Math.round(value.expiresAt)
      : (() => {
          const parsedMs = Date.parse(value.expiresAt)
          return Number.isFinite(parsedMs) ? Math.max(1, Math.floor(parsedMs / 60_000)) : 1800
        })()
  return {
    quoteRef: value.quoteRef,
    fareCents: Math.round(value.fareCents),
    fareMaxCents: Math.round(value.fareMaxCents),
    pickupEtaMin: Math.round(value.pickupEtaMin),
    expiresAt: parsedExpiresAt,
  }
}

/** @throws {Error} */
export function parseRideStatusResponse(raw: unknown): FetchedRideStatus | undefined {
  if (raw === undefined) return undefined
  const decoded = decodeRideStatus(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Ride status response failed schema validation")
  }
  return toRideStatus(decoded.value)
}

/** @throws {Error} */
export function parseRideListResponse(raw: unknown): readonly FetchedRideStatus[] {
  const decoded = decodeRideList(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Ride list response failed schema validation")
  }
  return decoded.value.trips.map(toRideStatus)
}

/** @throws {Error} */
export function parseShoppingListLinkResponse(raw: unknown): FetchedShoppingListLink {
  const decoded = decodeShoppingListLink(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Shopping list link response failed schema validation")
  }
  const parsedUrl = parseHttpsUrl(decoded.value.url)
  if (parsedUrl === undefined) {
    throw new Error("Shopping list link URL must be HTTPS")
  }
  return {
    linkRef: decoded.value.linkRef,
    url: parsedUrl.href,
    ...(decoded.value.expiresAt === undefined ? {} : { expiresAt: decoded.value.expiresAt }),
  }
}

/** @throws {Error} */
export function parseBillPaymentStatusResponse(raw: unknown): FetchedBillPaymentStatus | undefined {
  if (raw === undefined) return undefined
  const decoded = decodeBillPaymentStatus(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Bill payment status response failed schema validation")
  }
  return toBillPaymentStatus(decoded.value)
}

/** @throws {Error} */
export function parseBillPaymentListResponse(raw: unknown): readonly FetchedBillPaymentStatus[] {
  const decoded = decodeBillPaymentList(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Bill payment list response failed schema validation")
  }
  return decoded.value.payments.map(toBillPaymentStatus)
}

/** @throws {Error} */
export function parsePlaidLinkTokenResponse(raw: unknown): FetchedPlaidLinkToken {
  const decoded = decodePlaidLinkToken(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Plaid link token response failed schema validation")
  }
  return decoded.value
}

/** @throws {Error} */
export function parsePlaidItemExchangeResponse(raw: unknown): FetchedPlaidItemExchange {
  const decoded = decodePlaidItemExchange(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Plaid item exchange response failed schema validation")
  }
  return decoded.value
}

/** @throws {Error} */
export function parsePlaidTransactionsSyncResponse(raw: unknown): FetchedPlaidTransactionsSync {
  const decoded = decodePlaidTransactionsSync(raw)
  if (Option.isNone(decoded)) {
    throw new Error("Plaid transactions sync response failed schema validation")
  }
  return decoded.value
}
