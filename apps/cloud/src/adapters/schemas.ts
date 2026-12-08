// spec/cloud/providerAdapters.md, "Story: Admit internal enclave provider requests and translate them to vendor sandboxes"; spec/cloud/providerAdapters.md, "Story: Verify vendor webhooks over the raw body and forward signed normalized events to the enclave"; spec/cloud/providerAdapters.md, "Story: Preview a synthetic NYC grocery basket through MealMe"
import { Schema } from "effect"
import {
  mealMePilotMaxCartLines,
  mealMePilotMaxIdLength,
  mealMePilotMaxQuantity,
} from "../../gen/cloud__providerAdapters.ts"

export const MAX_ADAPTER_BODY_BYTES = 128 * 1024

export const PLAID_SANDBOX_HOST = "https://sandbox.plaid.com"
export const CHECKBOOK_SANDBOX_HOST = "https://api.sandbox.checkbook.io"
export const INSTACART_DEV_HOST = "https://connect.dev.instacart.tools"
export const UBER_HEALTH_SANDBOX_HOST = "https://sandbox-api.uber.com"
export const UBER_AUTH_HOST = "https://auth.uber.com"
export const MEALME_GROCERY_PILOT_PATH = "/v1/grocery/pilot"

const PositiveInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))
const NonNegativeInt = Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))
const PositiveFinite = Schema.Finite.check(Schema.isGreaterThan(0))

export const ProviderAdapterEnvSchema = Schema.Struct({
  HOST: Schema.optionalKey(Schema.NonEmptyString),
  PORT: Schema.optionalKey(
    Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 0, maximum: 65535 })),
  ),
  PLAID_API_KEY: Schema.optionalKey(Schema.String),
  CHECKBOOK_API_KEY: Schema.optionalKey(Schema.String),
  GROCERY_API_KEY: Schema.optionalKey(Schema.String),
  UBER_HEALTH_API_KEY: Schema.optionalKey(Schema.String),
  ENCLAVE_ORIGIN: Schema.optionalKey(Schema.String),
  ENCLAVE_SYSTEM_SECRET: Schema.optionalKey(Schema.String),
  PLAID_CLIENT_ID: Schema.optionalKey(Schema.String),
  PLAID_SECRET: Schema.optionalKey(Schema.String),
  PLAID_BASE_URL: Schema.optionalKey(Schema.String),
  PLAID_TOKEN_KEY: Schema.optionalKey(Schema.String),
  CHECKBOOK_PUBLISHABLE_KEY: Schema.optionalKey(Schema.String),
  CHECKBOOK_SECRET_KEY: Schema.optionalKey(Schema.String),
  CHECKBOOK_BASE_URL: Schema.optionalKey(Schema.String),
  CHECKBOOK_WEBHOOK_SECRET: Schema.optionalKey(Schema.String),
  INSTACART_API_KEY: Schema.optionalKey(Schema.String),
  INSTACART_BASE_URL: Schema.optionalKey(Schema.String),
  ENCLAVE_ZONE_MODE: Schema.optionalKey(Schema.String),
  MEALME_API_KEY: Schema.optionalKey(Schema.String),
  UBER_HEALTH_CLIENT_ID: Schema.optionalKey(Schema.String),
  UBER_HEALTH_CLIENT_SECRET: Schema.optionalKey(Schema.String),
  UBER_HEALTH_BASE_URL: Schema.optionalKey(Schema.String),
  UBER_AUTH_URL: Schema.optionalKey(Schema.String),
  ADAPTER_UPSTREAM_TIMEOUT_MS: Schema.optionalKey(Schema.String),
  WEBHOOK_MAX_SKEW_SECONDS: Schema.optionalKey(Schema.String),
  FORWARD_MAX_ATTEMPTS: Schema.optionalKey(Schema.String),
  FORWARD_RETRY_BASE_MS: Schema.optionalKey(Schema.String),
})

export type ProviderAdapterEnv = typeof ProviderAdapterEnvSchema.Type

export const CheckbookStatusSchema = Schema.Literals([
  "in_process",
  "mailed",
  "paid",
  "voided",
  "failed",
  "returned",
])

export type CheckbookStatus = typeof CheckbookStatusSchema.Type

export const CheckbookCreateRequestSchema = Schema.Struct({
  recipient: Schema.NonEmptyString,
  amountCents: PositiveInt,
  deliveryMode: Schema.NonEmptyString,
  payee: Schema.optionalKey(
    Schema.Struct({
      name: Schema.NonEmptyString,
      email: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ),
})

export type CheckbookCreateRequest = typeof CheckbookCreateRequestSchema.Type

export const CheckbookCreateResponseSchema = Schema.Struct({
  paymentRef: Schema.NonEmptyString,
  status: CheckbookStatusSchema,
})

export const CheckbookPaymentDetailSchema = Schema.Struct({
  paymentRef: Schema.NonEmptyString,
  status: CheckbookStatusSchema,
  amountCents: NonNegativeInt,
})

export type CheckbookPaymentDetail = typeof CheckbookPaymentDetailSchema.Type

export const CheckbookPaymentsListResponseSchema = Schema.Struct({
  payments: Schema.Array(CheckbookPaymentDetailSchema),
})

export const CheckbookVendorCheckSchema = Schema.Struct({
  id: Schema.NonEmptyString,
  status: Schema.NonEmptyString,
  amount: Schema.optionalKey(Schema.Finite),
  amountCents: Schema.optionalKey(NonNegativeInt),
  idempotency_key: Schema.optionalKey(Schema.String),
  idempotencyKey: Schema.optionalKey(Schema.String),
})

export const CheckbookVendorListSchema = Schema.Struct({
  checks: Schema.Array(CheckbookVendorCheckSchema),
})

export const CheckbookWebhookPayloadSchema = Schema.Struct({
  event: Schema.optionalKey(Schema.String),
  timestamp: Schema.optionalKey(Schema.String),
  data: Schema.Struct({
    id: Schema.NonEmptyString,
    status: Schema.NonEmptyString,
    amount: Schema.optionalKey(Schema.Finite),
    currency: Schema.optionalKey(Schema.String),
    created: Schema.optionalKey(Schema.String),
  }),
})

export const PlaidLinkTokenRequestSchema = Schema.Struct({
  householdRef: Schema.NonEmptyString,
})

export const PlaidLinkTokenResponseSchema = Schema.Struct({
  linkToken: Schema.NonEmptyString,
  expiration: Schema.NonEmptyString,
})

export const PlaidItemExchangeRequestSchema = Schema.Struct({
  publicToken: Schema.NonEmptyString,
})

export const PlaidItemExchangeResponseSchema = Schema.Struct({
  itemRef: Schema.NonEmptyString,
})

export const PlaidTransactionsSyncRequestSchema = Schema.Struct({
  itemRef: Schema.NonEmptyString,
  cursor: Schema.optionalKey(Schema.String),
})

export const PlaidTransactionNormalizedSchema = Schema.Struct({
  transactionRef: Schema.NonEmptyString,
  amountCents: Schema.Number.check(Schema.isInt()),
  date: Schema.NonEmptyString,
  merchantName: Schema.optionalKey(Schema.String),
  pending: Schema.Boolean,
})

export const PlaidTransactionsSyncResponseSchema = Schema.Struct({
  added: Schema.Array(PlaidTransactionNormalizedSchema),
  modified: Schema.Array(PlaidTransactionNormalizedSchema),
  removed: Schema.Array(Schema.NonEmptyString),
  nextCursor: Schema.String,
  hasMore: Schema.Boolean,
})

export const PlaidVendorLinkTokenSchema = Schema.Struct({
  link_token: Schema.NonEmptyString,
  expiration: Schema.NonEmptyString,
})

export const PlaidVendorExchangeSchema = Schema.Struct({
  access_token: Schema.NonEmptyString,
  item_id: Schema.NonEmptyString,
})

const PlaidVendorTransactionSchema = Schema.Struct({
  transaction_id: Schema.NonEmptyString,
  amount: Schema.Finite,
  date: Schema.NonEmptyString,
  merchant_name: Schema.optionalKey(Schema.NullOr(Schema.String)),
  name: Schema.optionalKey(Schema.String),
  pending: Schema.Boolean,
})

const PlaidVendorRemovedSchema = Schema.Struct({
  transaction_id: Schema.NonEmptyString,
})

export const PlaidVendorSyncSchema = Schema.Struct({
  added: Schema.Array(PlaidVendorTransactionSchema),
  modified: Schema.Array(PlaidVendorTransactionSchema),
  removed: Schema.Array(PlaidVendorRemovedSchema),
  next_cursor: Schema.String,
  has_more: Schema.Boolean,
})

export const InstacartShoppingListRequestSchema = Schema.Struct({
  title: Schema.NonEmptyString,
  items: Schema.Array(
    Schema.Struct({
      name: Schema.NonEmptyString,
      quantity: PositiveFinite,
      unit: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ).check(Schema.isMinLength(1)),
  linkbackUrl: Schema.optionalKey(Schema.NonEmptyString),
})

export type InstacartShoppingListRequest = typeof InstacartShoppingListRequestSchema.Type

export const MealMePilotIdSchema = Schema.NonEmptyString.check(
  Schema.isMaxLength(mealMePilotMaxIdLength),
  Schema.isPattern(/^[A-Za-z0-9_-]+$/),
)

export const MealMePilotRequestSchema = Schema.Union([
  Schema.Struct({ action: Schema.Literal("search") }),
  Schema.Struct({ action: Schema.Literal("menu"), storeId: MealMePilotIdSchema }),
  Schema.Struct({
    action: Schema.Literal("quote"),
    storeId: MealMePilotIdSchema,
    items: Schema.Array(
      Schema.Struct({
        id: MealMePilotIdSchema,
        quantity: PositiveInt.check(Schema.isLessThanOrEqualTo(mealMePilotMaxQuantity)),
      }),
    ).check(Schema.isMinLength(1), Schema.isMaxLength(mealMePilotMaxCartLines)),
  }),
])

export type MealMePilotRequest = typeof MealMePilotRequestSchema.Type

export const InstacartShoppingListResponseSchema = Schema.Struct({
  linkRef: Schema.NonEmptyString,
  url: Schema.NonEmptyString,
  expiresAt: Schema.optionalKey(Schema.NonEmptyString),
})

export const InstacartVendorLinkResponseSchema = Schema.Struct({
  products_link_url: Schema.NonEmptyString,
  id: Schema.optionalKey(Schema.NonEmptyString),
  expires_at: Schema.optionalKey(Schema.NonEmptyString),
})

const GeoPointSchema = Schema.Struct({
  latitude: Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 })),
  longitude: Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 })),
  address: Schema.NonEmptyString,
})

export const UberTripStatusSchema = Schema.Literals([
  "processing",
  "accepted",
  "arriving",
  "in_progress",
  "completed",
  "cancelled",
  "no_drivers_available",
  "failed",
])

export type UberTripStatus = typeof UberTripStatusSchema.Type

export const UberQuoteRequestSchema = Schema.Struct({
  pickup: GeoPointSchema,
  dropoff: GeoPointSchema,
  pickupAt: Schema.optionalKey(Schema.Union([Schema.NonEmptyString, PositiveInt])),
  mobility: Schema.NonEmptyString,
})

export type UberQuoteRequest = typeof UberQuoteRequestSchema.Type

export const UberQuoteResponseSchema = Schema.Struct({
  quoteRef: Schema.NonEmptyString,
  fareCents: NonNegativeInt,
  fareMaxCents: NonNegativeInt,
  pickupEtaMin: NonNegativeInt,
  expiresAt: Schema.NonEmptyString,
})

export const UberTripCreateRequestSchema = Schema.Struct({
  quoteRef: Schema.optionalKey(Schema.NonEmptyString),
  pickup: Schema.optionalKey(GeoPointSchema),
  dropoff: Schema.optionalKey(GeoPointSchema),
  pickupTimeMin: PositiveInt,
  mobilityClass: Schema.NonEmptyString,
  driverNote: Schema.String,
  rider: Schema.optionalKey(
    Schema.Struct({
      firstName: Schema.NonEmptyString,
      phone: Schema.NonEmptyString,
    }),
  ),
})

export type UberTripCreateRequest = typeof UberTripCreateRequestSchema.Type

export const UberTripDriverSchema = Schema.Struct({
  firstName: Schema.NonEmptyString,
  carModel: Schema.NonEmptyString,
  plate: Schema.NonEmptyString,
})

export const UberTripSummarySchema = Schema.Struct({
  tripRef: Schema.NonEmptyString,
  status: UberTripStatusSchema,
  driver: Schema.optionalKey(UberTripDriverSchema),
  etaMin: Schema.optionalKey(NonNegativeInt),
  fareCents: Schema.optionalKey(NonNegativeInt),
})

export type UberTripSummary = typeof UberTripSummarySchema.Type

export const UberTripCreateResponseSchema = Schema.Struct({
  tripRef: Schema.NonEmptyString,
  status: UberTripStatusSchema,
})

export const UberTripsListResponseSchema = Schema.Struct({
  trips: Schema.Array(UberTripSummarySchema),
})

export const UberTripCancelResponseSchema = Schema.Struct({
  tripRef: Schema.NonEmptyString,
  status: Schema.Literal("cancelled"),
  feeCents: Schema.optionalKey(NonNegativeInt),
})

export const UberVendorOAuthResponseSchema = Schema.Struct({
  access_token: Schema.NonEmptyString,
  token_type: Schema.optionalKey(Schema.String),
  expires_in: PositiveInt,
})

export const UberVendorEstimatesResponseSchema = Schema.Struct({
  trip_estimates: Schema.Array(
    Schema.Struct({
      product_id: Schema.NonEmptyString,
      fare_id: Schema.NonEmptyString,
      fare_value: Schema.Finite,
      fare_low: Schema.optionalKey(Schema.Finite),
      fare_high: Schema.optionalKey(Schema.Finite),
      pickup_estimate: NonNegativeInt,
      expires_at: Schema.NonEmptyString,
    }),
  ).check(Schema.isMinLength(1)),
})

export const UberVendorTripSchema = Schema.Struct({
  request_id: Schema.NonEmptyString,
  status: Schema.NonEmptyString,
  eta: Schema.optionalKey(NonNegativeInt),
  fare_cents: Schema.optionalKey(NonNegativeInt),
  cancellation_fee_cents: Schema.optionalKey(NonNegativeInt),
  idempotency_key: Schema.optionalKey(Schema.String),
  driver: Schema.optionalKey(
    Schema.Struct({
      first_name: Schema.NonEmptyString,
    }),
  ),
  vehicle: Schema.optionalKey(
    Schema.Struct({
      make: Schema.NonEmptyString,
      model: Schema.NonEmptyString,
      license_plate: Schema.NonEmptyString,
    }),
  ),
})

export const UberVendorTripsListSchema = Schema.Struct({
  trips: Schema.Array(UberVendorTripSchema),
})

export const UberWebhookPayloadSchema = Schema.Struct({
  event_id: Schema.NonEmptyString,
  event_time: PositiveInt,
  event_type: Schema.NonEmptyString,
  resource_href: Schema.optionalKey(Schema.String),
  meta: Schema.Struct({
    resource_id: Schema.NonEmptyString,
    status: Schema.NonEmptyString,
  }),
})

export const ForwardedProviderEventSchema = Schema.Struct({
  provider: Schema.Literals(["Checkbook", "UberHealth"]),
  eventId: Schema.NonEmptyString,
  providerRef: Schema.NonEmptyString,
  eventType: Schema.NonEmptyString,
  status: Schema.NonEmptyString,
  occurredAt: Schema.NonEmptyString,
  evidence: Schema.Record(
    Schema.String,
    Schema.Union([Schema.String, Schema.Number, Schema.Boolean]),
  ),
})

export type ForwardedProviderEvent = typeof ForwardedProviderEventSchema.Type

/** @throws {never} */
export function normalizeCheckbookStatus(raw: string): CheckbookStatus {
  const normalized = raw.trim().toLowerCase().replaceAll(" ", "_")
  switch (normalized) {
    case "in_process":
    case "unpaid":
    case "queued":
    case "dispatched":
      return "in_process"
    case "mailed":
    case "printed":
      return "mailed"
    case "paid":
    case "deposited":
      return "paid"
    case "void":
    case "voided":
    case "cancelled":
    case "canceled":
      return "voided"
    case "returned":
      return "returned"
    default:
      return "failed"
  }
}

/** @throws {never} */
export function normalizeUberStatus(raw: string): UberTripStatus {
  const normalized = raw.trim().toLowerCase()
  switch (normalized) {
    case "processing":
    case "dispatched":
      return "processing"
    case "accepted":
    case "en_route":
      return "accepted"
    case "arriving":
    case "arrived":
      return "arriving"
    case "in_progress":
      return "in_progress"
    case "completed":
      return "completed"
    case "cancelled":
    case "canceled":
    case "rider_canceled":
    case "driver_canceled":
      return "cancelled"
    case "no_drivers_available":
      return "no_drivers_available"
    default:
      return "failed"
  }
}

/** @throws {never} */
export function parsePositiveIntEnv(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return fallback
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}
