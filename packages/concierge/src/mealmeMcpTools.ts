// spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Only a person's tap submits a quote-bound order, and uncertain submissions stay locked against duplicates"
import { detectPhiLeak, detectSecretCredentialLeak } from "@repo/platform"
import { Data, Effect } from "effect"
import type { FulfillmentMode, StorePriority } from "../gen/concierge__groceryAndErrands.ts"
import { computeQuoteHash } from "./providerHttp.ts"
import {
  type MealMeError,
  type MealMeOrderItemInput,
  MealMeProvider,
} from "./providers/mealme.vibe"
import { type CalendarBusyWindow, recommendStores } from "./storeRecommender.ts"

export type MealMeMcpToolName =
  | "mealme_search_stores"
  | "mealme_recommend_stores"
  | "mealme_search_products"
  | "mealme_get_inventory"
  | "mealme_get_product_details"
  | "mealme_compare_carts"
  | "mealme_create_quote"
  | "mealme_get_order_status"
  | "mealme_initiate_support_chat"
  | "mealme_list_payment_methods"

export type MealMeMcpToolDefinition = {
  readonly name: MealMeMcpToolName
  readonly description: string
  readonly readOnly: boolean
  readonly inputSchema: Readonly<Record<string, unknown>>
}

export class MealMeMcpToolError extends Data.TaggedError("MealMeMcpToolError")<{
  readonly toolName: string
  readonly code: "forbidden_tool" | "forbidden_argument" | "invalid_arguments"
  readonly reason: string
}> {}

export type MealMeMcpToolResult = {
  readonly toolName: MealMeMcpToolName
  readonly data: unknown
}

export const MEALME_MCP_TOOL_DEFINITIONS: readonly MealMeMcpToolDefinition[] = [
  {
    name: "mealme_search_stores",
    description: "Search nearby grocery stores and restaurants deliverable to a household address.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["latitude", "longitude"],
      properties: {
        latitude: { type: "number" },
        longitude: { type: "number" },
        query: { type: "string" },
        storeType: { type: "string", enum: ["grocery", "restaurant", ""] },
        pickup: { type: "boolean" },
        open: { type: "boolean" },
        maximumMiles: { type: "number" },
        sort: { type: "string", enum: ["relevance", "cheapest", "fastest", "rating", "distance"] },
      },
    },
  },
  {
    name: "mealme_recommend_stores",
    description: "Compare nearby stores for a shopping list and rank them with landed cost, calendar-aware windows, and a contrastive explanation.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["latitude", "longitude", "items"],
      properties: {
        latitude: { type: "number" },
        longitude: { type: "number" },
        items: { type: "object" },
        fulfillmentMode: { type: "string", enum: ["Delivery", "Pickup"] },
        storeType: { type: "string", enum: ["grocery", "restaurant", ""] },
        priority: { type: "string", enum: ["BestOverall", "LowestCost", "Fastest", "BestMatch"] },
        requestedStoreName: { type: "string" },
        favoriteStoreIds: { type: "array", items: { type: "string" } },
        priorOrderStoreIds: { type: "array", items: { type: "string" } },
        dietaryTags: { type: "array", items: { type: "string" } },
        busyWindows: { type: "array" },
        nowEpochSec: { type: "number" },
        maximumMiles: { type: "number" },
      },
    },
  },
  {
    name: "mealme_search_products",
    description: "Search products across nearby stores by text query, product_id, or UPC codes.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["userLatitude", "userLongitude"],
      properties: {
        userLatitude: { type: "number" },
        userLongitude: { type: "number" },
        query: { type: "string" },
        productId: { type: "string" },
        upcCodes: { type: "array", items: { type: "string" } },
        storeName: { type: "string" },
        menuId: { type: "string" },
        pickup: { type: "boolean" },
        open: { type: "boolean" },
        maximumMiles: { type: "number" },
      },
    },
  },
  {
    name: "mealme_get_inventory",
    description: "Fetch paginated aisles and products for a store or menu.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        menuId: { type: "string" },
        storeId: { type: "string" },
        page: { type: "integer" },
        subcategoryId: { type: "string" },
        pickup: { type: "boolean" },
        includeQuote: { type: "boolean" },
        available: { type: "boolean" },
      },
    },
  },
  {
    name: "mealme_get_product_details",
    description: "Fetch product details, pricing, stock, and customization options for a single product.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["productId"],
      properties: {
        productId: { type: "string" },
        pickup: { type: "boolean" },
        includeQuote: { type: "boolean" },
      },
    },
  },
  {
    name: "mealme_compare_carts",
    description: "Compare multi-store basket matches and estimated landed totals via MealMe cart search.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["items", "userLatitude", "userLongitude"],
      properties: {
        items: { type: "object" },
        userLatitude: { type: "number" },
        userLongitude: { type: "number" },
        pickup: { type: "boolean" },
        storeType: { type: "string", enum: ["grocery", "restaurant", ""] },
        maximumMiles: { type: "number" },
        sort: { type: "string", enum: ["relevance", "cheapest", "fastest", "rating", "distance"] },
      },
    },
  },
  {
    name: "mealme_create_quote",
    description: "Fetch an unplaced itemized MealMe quote (strictly place_order=false, never charges or submits an order).",
    readOnly: false,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["userId", "userName", "userEmail", "userPhone", "pickup", "items"],
      properties: {
        orderId: { type: "string" },
        userId: { type: "string" },
        userName: { type: "string" },
        userEmail: { type: "string" },
        userPhone: { type: "string" },
        pickup: { type: "boolean" },
        items: { type: "array" },
        userLatitude: { type: "number" },
        userLongitude: { type: "number" },
        userStreetNum: { type: "string" },
        userStreetName: { type: "string" },
        userAptNum: { type: "string" },
        userCity: { type: "string" },
        userState: { type: "string" },
        userZipcode: { type: "string" },
        userCountry: { type: "string", enum: ["US", "CA"] },
        userDropoffNotes: { type: "string" },
        driverTipCents: { type: "integer" },
        scheduledId: { type: "string" },
        customerOrderId: { type: "string" },
        promoCode: { type: "string" },
      },
    },
  },
  {
    name: "mealme_get_order_status",
    description: "Read authoritative order fulfillment and courier tracking status from MealMe.",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        orderId: { type: "string" },
        customerOrderId: { type: "string" },
        userId: { type: "string" },
      },
    },
  },
  {
    name: "mealme_initiate_support_chat",
    description: "Open a post-delivery customer support chat for a missing or damaged item issue.",
    readOnly: false,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["userId", "orderId", "message"],
      properties: {
        userId: { type: "string" },
        orderId: { type: "string" },
        message: { type: "string" },
      },
    },
  },
  {
    name: "mealme_list_payment_methods",
    description: "List tokenized saved payment methods (brand, last4, expiry only — never raw PAN/CVC).",
    readOnly: true,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        userId: { type: "string" },
        userEmail: { type: "string" },
      },
    },
  },
]

const FORBIDDEN_ARG_KEYS: ReadonlySet<string> = new Set([
  "place_order",
  "placeorder",
  "access_code",
  "accesscode",
  "gate_code",
  "gatecode",
  "card_pan",
  "cardpan",
  "card_number",
  "cardnumber",
  "cvc",
  "cvv",
  "api_key",
  "apikey",
  "mealme_api_key",
  "mealmeapikey",
  "id_token",
  "idtoken",
  "webhook_secret",
  "webhooksecret",
  "vault_credential",
  "vaultcredential",
  "clinical_note",
  "clinicalnote",
])

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function findForbiddenInput(value: unknown): string | undefined {
  if (typeof value === "string") {
    if (detectPhiLeak(value)) return "PHI detected in MCP tool argument"
    if (detectSecretCredentialLeak(value)) return "Secret credential or PAN detected in MCP tool argument"
    return undefined
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findForbiddenInput(item)
      if (hit !== undefined) return hit
    }
    return undefined
  }
  if (isPlainRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      if (FORBIDDEN_ARG_KEYS.has(key.toLowerCase())) {
        return `Forbidden argument "${key}" is never permitted in MealMe MCP tools`
      }
      const hit = findForbiddenInput(entry)
      if (hit !== undefined) return hit
    }
  }
  return undefined
}

function readStr(rec: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const val = rec[key]
  return typeof val === "string" ? val : undefined
}

function readNum(rec: Readonly<Record<string, unknown>>, key: string): number | undefined {
  const val = rec[key]
  return typeof val === "number" && Number.isFinite(val) ? val : undefined
}

function readBool(rec: Readonly<Record<string, unknown>>, key: string): boolean | undefined {
  const val = rec[key]
  return typeof val === "boolean" ? val : undefined
}

function readStrArray(rec: Readonly<Record<string, unknown>>, key: string): readonly string[] | undefined {
  const val = rec[key]
  if (!Array.isArray(val)) return undefined
  return val.filter((entry): entry is string => typeof entry === "string")
}

function readItemQtyMap(rec: Readonly<Record<string, unknown>>, key: string): Readonly<Record<string, number>> | undefined {
  const raw = rec[key]
  if (!isPlainRecord(raw)) return undefined
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      out[k] = Math.round(v)
    }
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function readBusyWindows(rec: Readonly<Record<string, unknown>>, key: string): readonly CalendarBusyWindow[] | undefined {
  const raw = rec[key]
  if (!Array.isArray(raw)) return undefined
  const out: CalendarBusyWindow[] = []
  for (const entry of raw) {
    if (!isPlainRecord(entry)) continue
    const startEpochSec = readNum(entry, "startEpochSec")
    const endEpochSec = readNum(entry, "endEpochSec")
    if (startEpochSec !== undefined && endEpochSec !== undefined) {
      const label = readStr(entry, "label")
      out.push({ startEpochSec, endEpochSec, ...(label !== undefined ? { label } : {}) })
    }
  }
  return out
}

function readOrderItems(rec: Readonly<Record<string, unknown>>, key: string): readonly MealMeOrderItemInput[] | undefined {
  const raw = rec[key]
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const out: MealMeOrderItemInput[] = []
  for (const entry of raw) {
    if (!isPlainRecord(entry)) return undefined
    const productId = readStr(entry, "product_id") ?? readStr(entry, "productId")
    const qty = readNum(entry, "quantity") ?? 1
    if (productId === undefined || productId.trim() === "" || qty <= 0) return undefined
    const notes = readStr(entry, "notes")
    out.push({
      product_id: productId,
      quantity: Math.round(qty),
      ...(notes !== undefined ? { notes } : {}),
    })
  }
  return out
}

function invalidArgs(toolName: string, reason: string): MealMeMcpToolError {
  return new MealMeMcpToolError({ toolName, code: "invalid_arguments", reason })
}

function runDiscoveryMcpTool(
  toolName:
    | "mealme_search_stores"
    | "mealme_recommend_stores"
    | "mealme_search_products"
    | "mealme_get_inventory"
    | "mealme_get_product_details"
    | "mealme_compare_carts",
  rawArgs: Readonly<Record<string, unknown>>,
  mealme: MealMeProvider.Shape,
): Effect.Effect<MealMeMcpToolResult, MealMeMcpToolError | MealMeError> {
  return Effect.gen(function* () {
    switch (toolName) {
      case "mealme_search_stores": {
        const latitude = readNum(rawArgs, "latitude")
        const longitude = readNum(rawArgs, "longitude")
        if (latitude === undefined || longitude === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "latitude and longitude are required"))
        }
        const query = readStr(rawArgs, "query")
        const storeType = readStr(rawArgs, "storeType") as "grocery" | "restaurant" | "" | undefined
        const pickup = readBool(rawArgs, "pickup")
        const open = readBool(rawArgs, "open")
        const maximumMiles = readNum(rawArgs, "maximumMiles")
        const sort = readStr(rawArgs, "sort") as "relevance" | "cheapest" | "fastest" | "rating" | "distance" | undefined
        const data = yield* mealme.searchStores({
          latitude,
          longitude,
          ...(query !== undefined ? { query } : {}),
          ...(storeType !== undefined ? { storeType } : {}),
          ...(pickup !== undefined ? { pickup } : {}),
          ...(open !== undefined ? { open } : {}),
          ...(maximumMiles !== undefined ? { maximumMiles } : {}),
          ...(sort !== undefined ? { sort } : {}),
        })
        return { toolName, data }
      }
      case "mealme_recommend_stores": {
        const latitude = readNum(rawArgs, "latitude")
        const longitude = readNum(rawArgs, "longitude")
        const items = readItemQtyMap(rawArgs, "items")
        if (latitude === undefined || longitude === undefined || items === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "latitude, longitude, and non-empty items map are required"))
        }
        const fulfillmentMode = (readStr(rawArgs, "fulfillmentMode") as FulfillmentMode | undefined) ?? "Delivery"
        const storeType = (readStr(rawArgs, "storeType") as "grocery" | "restaurant" | "" | undefined) ?? "grocery"
        const maximumMiles = readNum(rawArgs, "maximumMiles") ?? 5
        const [storesRes, cartsRes] = yield* Effect.all([
          mealme.searchStores({ latitude, longitude, storeType, pickup: fulfillmentMode === "Pickup", maximumMiles }),
          mealme.searchCart({ items, userLatitude: latitude, userLongitude: longitude, pickup: fulfillmentMode === "Pickup", storeType, maximumMiles }),
        ])
        const priority = readStr(rawArgs, "priority") as StorePriority | undefined
        const requestedStoreName = readStr(rawArgs, "requestedStoreName")
        const favoriteStoreIds = readStrArray(rawArgs, "favoriteStoreIds")
        const priorOrderStoreIds = readStrArray(rawArgs, "priorOrderStoreIds")
        const dietaryTags = readStrArray(rawArgs, "dietaryTags")
        const busyWindows = readBusyWindows(rawArgs, "busyWindows")
        const nowEpochSec = readNum(rawArgs, "nowEpochSec")
        const data = recommendStores({
          stores: storesRes.stores,
          carts: cartsRes.carts,
          requestedItems: items,
          fulfillmentMode,
          ...(priority !== undefined ? { priority } : {}),
          ...(requestedStoreName !== undefined ? { requestedStoreName } : {}),
          ...(favoriteStoreIds !== undefined ? { favoriteStoreIds } : {}),
          ...(priorOrderStoreIds !== undefined ? { priorOrderStoreIds } : {}),
          ...(dietaryTags !== undefined ? { dietaryTags } : {}),
          ...(busyWindows !== undefined ? { busyWindows } : {}),
          ...(nowEpochSec !== undefined ? { nowEpochSec } : {}),
        })
        return { toolName, data }
      }
      case "mealme_search_products": {
        const userLatitude = readNum(rawArgs, "userLatitude")
        const userLongitude = readNum(rawArgs, "userLongitude")
        if (userLatitude === undefined || userLongitude === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "userLatitude and userLongitude are required"))
        }
        const query = readStr(rawArgs, "query")
        const productId = readStr(rawArgs, "productId")
        const upcCodes = readStrArray(rawArgs, "upcCodes")
        const storeName = readStr(rawArgs, "storeName")
        const menuId = readStr(rawArgs, "menuId")
        const pickup = readBool(rawArgs, "pickup")
        const open = readBool(rawArgs, "open")
        const maximumMiles = readNum(rawArgs, "maximumMiles")
        const data = yield* mealme.searchProducts({
          userLatitude,
          userLongitude,
          ...(query !== undefined ? { query } : {}),
          ...(productId !== undefined ? { productId } : {}),
          ...(upcCodes !== undefined ? { upcCodes } : {}),
          ...(storeName !== undefined ? { storeName } : {}),
          ...(menuId !== undefined ? { menuId } : {}),
          ...(pickup !== undefined ? { pickup } : {}),
          ...(open !== undefined ? { open } : {}),
          ...(maximumMiles !== undefined ? { maximumMiles } : {}),
        })
        return { toolName, data }
      }
      case "mealme_get_inventory": {
        const menuId = readStr(rawArgs, "menuId")
        const storeId = readStr(rawArgs, "storeId")
        if (menuId === undefined && storeId === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "menuId or storeId is required"))
        }
        const page = readNum(rawArgs, "page")
        const subcategoryId = readStr(rawArgs, "subcategoryId")
        const pickup = readBool(rawArgs, "pickup")
        const includeQuote = readBool(rawArgs, "includeQuote")
        const available = readBool(rawArgs, "available")
        const data = yield* mealme.getInventory({
          ...(menuId !== undefined ? { menuId } : {}),
          ...(storeId !== undefined ? { storeId } : {}),
          ...(page !== undefined ? { page } : {}),
          ...(subcategoryId !== undefined ? { subcategoryId } : {}),
          ...(pickup !== undefined ? { pickup } : {}),
          ...(includeQuote !== undefined ? { includeQuote } : {}),
          ...(available !== undefined ? { available } : {}),
        })
        return { toolName, data }
      }
      case "mealme_get_product_details": {
        const productId = readStr(rawArgs, "productId")
        if (productId === undefined || productId.trim() === "") {
          return yield* Effect.fail(invalidArgs(toolName, "productId is required"))
        }
        const pickup = readBool(rawArgs, "pickup")
        const includeQuote = readBool(rawArgs, "includeQuote")
        const data = yield* mealme.getProductDetails({
          productId,
          ...(pickup !== undefined ? { pickup } : {}),
          ...(includeQuote !== undefined ? { includeQuote } : {}),
        })
        return { toolName, data }
      }
      case "mealme_compare_carts": {
        const items = readItemQtyMap(rawArgs, "items")
        const userLatitude = readNum(rawArgs, "userLatitude")
        const userLongitude = readNum(rawArgs, "userLongitude")
        if (items === undefined || userLatitude === undefined || userLongitude === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "items, userLatitude, and userLongitude are required"))
        }
        const pickup = readBool(rawArgs, "pickup")
        const storeType = readStr(rawArgs, "storeType") as "grocery" | "restaurant" | "" | undefined
        const maximumMiles = readNum(rawArgs, "maximumMiles")
        const sort = readStr(rawArgs, "sort") as "relevance" | "cheapest" | "fastest" | "rating" | "distance" | undefined
        const data = yield* mealme.searchCart({
          items,
          userLatitude,
          userLongitude,
          ...(pickup !== undefined ? { pickup } : {}),
          ...(storeType !== undefined ? { storeType } : {}),
          ...(maximumMiles !== undefined ? { maximumMiles } : {}),
          ...(sort !== undefined ? { sort } : {}),
        })
        return { toolName, data }
      }
    }
  })
}

function runOrderAndSupportMcpTool(
  toolName:
    | "mealme_create_quote"
    | "mealme_get_order_status"
    | "mealme_initiate_support_chat"
    | "mealme_list_payment_methods",
  rawArgs: Readonly<Record<string, unknown>>,
  mealme: MealMeProvider.Shape,
): Effect.Effect<MealMeMcpToolResult, MealMeMcpToolError | MealMeError> {
  return Effect.gen(function* () {
    switch (toolName) {
      case "mealme_create_quote": {
        const userId = readStr(rawArgs, "userId")
        const userName = readStr(rawArgs, "userName")
        const userEmail = readStr(rawArgs, "userEmail")
        const userPhone = readStr(rawArgs, "userPhone")
        const pickup = readBool(rawArgs, "pickup")
        const items = readOrderItems(rawArgs, "items")
        if (
          userId === undefined ||
          userName === undefined ||
          userEmail === undefined ||
          userPhone === undefined ||
          pickup === undefined ||
          items === undefined
        ) {
          return yield* Effect.fail(
            invalidArgs(toolName, "userId, userName, userEmail, userPhone, pickup, and items are required"),
          )
        }
        const orderId = readStr(rawArgs, "orderId")
        const userLatitude = readNum(rawArgs, "userLatitude")
        const userLongitude = readNum(rawArgs, "userLongitude")
        const userStreetNum = readStr(rawArgs, "userStreetNum")
        const userStreetName = readStr(rawArgs, "userStreetName")
        const userAptNum = readStr(rawArgs, "userAptNum")
        const userCity = readStr(rawArgs, "userCity")
        const userState = readStr(rawArgs, "userState")
        const userZipcode = readStr(rawArgs, "userZipcode")
        const userCountry = readStr(rawArgs, "userCountry") as "US" | "CA" | undefined
        const userDropoffNotes = readStr(rawArgs, "userDropoffNotes")
        const driverTipCents = readNum(rawArgs, "driverTipCents")
        const scheduledId = readStr(rawArgs, "scheduledId")
        const customerOrderId = readStr(rawArgs, "customerOrderId")
        const promoCode = readStr(rawArgs, "promoCode")
        const quoted = yield* mealme.createOrUpdateOrder({
          placeOrder: false,
          userId,
          userName,
          userEmail,
          userPhone,
          pickup,
          items,
          ...(orderId !== undefined ? { orderId } : {}),
          ...(userLatitude !== undefined ? { userLatitude } : {}),
          ...(userLongitude !== undefined ? { userLongitude } : {}),
          ...(userStreetNum !== undefined ? { userStreetNum } : {}),
          ...(userStreetName !== undefined ? { userStreetName } : {}),
          ...(userAptNum !== undefined ? { userAptNum } : {}),
          ...(userCity !== undefined ? { userCity } : {}),
          ...(userState !== undefined ? { userState } : {}),
          ...(userZipcode !== undefined ? { userZipcode } : {}),
          ...(userCountry !== undefined ? { userCountry } : {}),
          ...(userDropoffNotes !== undefined ? { userDropoffNotes } : {}),
          ...(driverTipCents !== undefined ? { driverTipCents } : {}),
          ...(scheduledId !== undefined ? { scheduledId } : {}),
          ...(customerOrderId !== undefined ? { customerOrderId } : {}),
          ...(promoCode !== undefined ? { promoCode } : {}),
        })
        const fq = quoted.final_quote
        const promoDiscountCents = fq.misc_fees
          .filter((fee) => fee.amount_cents < 0)
          .reduce((sum, fee) => sum + Math.abs(fee.amount_cents), 0)
        const quoteHash = computeQuoteHash({
          orderId: customerOrderId ?? quoted.order_id,
          storeId: fq.store_id,
          fulfillmentMode: pickup ? "Pickup" : "Delivery",
          subtotalCents: fq.quote.subtotal,
          deliveryFeeCents: fq.quote.delivery_fee_cents,
          serviceFeeCents: fq.quote.service_fee_cents,
          smallOrderFeeCents: fq.quote.small_order_fee_cents,
          taxCents: fq.quote.sales_tax_cents,
          tipCents: fq.tip,
          promoDiscountCents,
          estWeightBufferCents: fq.est_weight_buffer_cents,
          totalCents: fq.total_with_tip,
          ...(scheduledId !== undefined ? { scheduledSlotId: scheduledId } : {}),
          items: fq.items.map((item) => ({
            productId: item.product_id,
            quantity: item.quantity,
            unitPriceCents: item.base_price,
          })),
        })
        return { toolName, data: { ...quoted, quoteHash } }
      }
      case "mealme_get_order_status": {
        const orderId = readStr(rawArgs, "orderId")
        const customerOrderId = readStr(rawArgs, "customerOrderId")
        const userId = readStr(rawArgs, "userId")
        const data = yield* mealme.getAccountOrders({
          ...(orderId !== undefined ? { orderId } : {}),
          ...(customerOrderId !== undefined ? { customerOrderId } : {}),
          ...(userId !== undefined ? { userId } : {}),
        })
        return { toolName, data }
      }
      case "mealme_initiate_support_chat": {
        const userId = readStr(rawArgs, "userId")
        const orderId = readStr(rawArgs, "orderId")
        const message = readStr(rawArgs, "message")
        if (userId === undefined || orderId === undefined || message === undefined) {
          return yield* Effect.fail(invalidArgs(toolName, "userId, orderId, and message are required"))
        }
        const data = yield* mealme.initiateSupportChat({ userId, orderId, message })
        return { toolName, data }
      }
      case "mealme_list_payment_methods": {
        const userId = readStr(rawArgs, "userId")
        const userEmail = readStr(rawArgs, "userEmail")
        const data = yield* mealme.listPaymentMethods({
          ...(userId !== undefined ? { userId } : {}),
          ...(userEmail !== undefined ? { userEmail } : {}),
        })
        return { toolName, data }
      }
    }
  })
}

export function executeMealMeMcpTool(
  toolName: string,
  rawArgs: unknown,
): Effect.Effect<MealMeMcpToolResult, MealMeMcpToolError | MealMeError, MealMeProvider> {
  return Effect.gen(function* () {
    const allowed = MEALME_MCP_TOOL_DEFINITIONS.find((def) => def.name === toolName)
    if (allowed === undefined) {
      return yield* Effect.fail(
        new MealMeMcpToolError({
          toolName,
          code: "forbidden_tool",
          reason: `Tool "${toolName}" is not in the safe read/draft/quote MealMe MCP catalog`,
        }),
      )
    }
    if (!isPlainRecord(rawArgs)) {
      return yield* Effect.fail(invalidArgs(toolName, "Tool arguments must be a JSON object"))
    }
    const forbidden = findForbiddenInput(rawArgs)
    if (forbidden !== undefined) {
      return yield* Effect.fail(
        new MealMeMcpToolError({
          toolName,
          code: "forbidden_argument",
          reason: forbidden,
        }),
      )
    }

    const mealme = yield* MealMeProvider
    if (
      allowed.name === "mealme_create_quote" ||
      allowed.name === "mealme_get_order_status" ||
      allowed.name === "mealme_initiate_support_chat" ||
      allowed.name === "mealme_list_payment_methods"
    ) {
      return yield* runOrderAndSupportMcpTool(allowed.name, rawArgs, mealme)
    }
    return yield* runDiscoveryMcpTool(allowed.name, rawArgs, mealme)
  })
}
