import { createHmac, timingSafeEqual } from "node:crypto";
import type { ServerResponse } from "node:http";
import {
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import {
  buildScheduledSlots,
  buildStoreQuote,
  createSeedMealMeStores,
  formatCentsUsd,
  haversineMiles,
  MEALME_DEFAULT_API_KEY,
  MEALME_DEFAULT_CLOCK_MS,
  MEALME_DEFAULT_WEBHOOK_SECRET,
  MEALME_GEOCODE_FIXTURES,
  MEALME_PROMO_RULES,
  type MealMeCustomization,
  type MealMeCustomizationOption,
  type MealMeGeocodeFixture,
  type MealMeInventoryProduct,
  type MealMeQuote,
  type MealMeScheduledTime,
  type MealMeStoreSeed,
} from "./mealme-seed.ts";
import { idempotencyFingerprint, readIdempotencyKey } from "./shared.ts";

export type MealMeOrderStatus =
  | "unplaced"
  | "awaiting_confirmation"
  | "in_progress"
  | "completed"
  | "canceled";

export type MealMeOrderStage =
  | "unplaced"
  | "awaiting_confirmation"
  | "store_confirmed"
  | "shopping"
  | "pickup_ready"
  | "driver_assigned"
  | "delivery_3_minutes_away"
  | "driver_arrived"
  | "completed"
  | "canceled";

export type MealMeScenarioName =
  | "none"
  | "price_drift"
  | "out_of_stock"
  | "slow_timeout_uncertain"
  | "payment_declined"
  | "store_cancelled"
  | "duplicate_webhook"
  | "rate_limit";

export type MealMeWebhookEventName =
  | "order_accepted"
  | "store_confirmed"
  | "pickup_ready"
  | "driver_assigned"
  | "delivery_3_minutes_away"
  | "driver_arrived"
  | "order_canceled"
  | "order_refunded"
  | "chat_initiated"
  | "substitution_requested";

export interface MealMeScenarioConfig {
  readonly scenario: MealMeScenarioName;
  readonly productId?: string;
  readonly deltaCents?: number;
}

export interface MealMeSelectedOptionInput {
  readonly option_id: string;
  readonly quantity: number;
  readonly marked_price?: number;
}

export interface MealMeOrderItemInput {
  readonly product_id: string;
  readonly quantity: number;
  readonly product_marked_price?: number;
  readonly selected_options?: readonly MealMeSelectedOptionInput[];
  readonly notes?: string;
}

export interface MealMeQuotedOption {
  readonly option_id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unit_price: number;
  readonly charged_price: number;
}

export interface MealMeQuotedItem {
  readonly product_id: string;
  readonly name: string;
  readonly quantity: number;
  readonly base_price: number;
  readonly marked_price: number;
  readonly options_price: number;
  readonly line_total_cents: number;
  readonly is_alcoholic: boolean;
  readonly is_weighted: boolean;
  readonly notes: string;
  readonly selected_options: readonly MealMeQuotedOption[];
}

export interface MealMeMiscFee {
  readonly name: string;
  readonly amount_cents: number;
}

export interface MealMePromotionSummary {
  readonly code: string;
  readonly description: string;
  readonly discount_flat: number;
  readonly discount_percent: number;
  readonly discount_total: number;
}

export interface MealMeFinalQuote {
  readonly store: string;
  readonly store_address: string;
  readonly store_id: string;
  readonly quote_id: string;
  readonly items: readonly MealMeQuotedItem[];
  readonly tip: number;
  readonly total_with_tip: number;
  readonly added_fees: number;
  readonly misc_fees: readonly MealMeMiscFee[];
  readonly marked_total_with_tip: number;
  readonly est_weight_buffer_cents: number;
  readonly quote_expires_at: number;
  readonly quote: {
    readonly subtotal: number;
    readonly delivery_fee_cents: number;
    readonly service_fee_cents: number;
    readonly small_order_fee_cents: number;
    readonly sales_tax_cents: number;
    readonly delivery_time_min: number;
    readonly delivery_time_max: number;
    readonly total_without_tips: number;
    readonly expected_time_of_arrival: number;
    readonly scheduled: boolean;
    readonly marked_subtotal: number;
    readonly marked_total_without_tips: number;
  };
}

export interface MealMeTrackingInfo {
  driver_latitude: number | null;
  driver_longitude: number | null;
  course: number | null;
  last_update_timestamp: number | null;
  completion_timestamp: number | null;
  vehicle_type: string | null;
  vehicle: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_photo_url: string | null;
  driver_rating: number | null;
  dropoff_photo_url: string | null;
}

export interface MealMePendingSubstitution {
  readonly substitution_id: string;
  readonly original_product_id: string;
  readonly original_name: string;
  readonly original_price: number;
  readonly replacement_product_id: string;
  readonly replacement_name: string;
  readonly replacement_price: number;
  readonly price_delta_cents: number;
  readonly expires_at: number;
  status: "pending" | "approved" | "rejected" | "refunded";
}

export interface MealMeOrderRecord {
  readonly order_id: string;
  readonly store_id: string;
  readonly menu_id: string;
  readonly user_id: string;
  readonly user_name: string;
  readonly user_email: string;
  readonly user_phone: string;
  readonly pickup: boolean;
  readonly charge_user: boolean;
  readonly payment_method_id: string | null;
  readonly delivery_latitude: number | null;
  readonly delivery_longitude: number | null;
  readonly delivery_address_text: string;
  readonly dropoff_notes: string;
  readonly pickup_notes: string;
  readonly scheduled_id: string | null;
  readonly dropoff_window: { readonly start_time: number; readonly end_time: number } | null;
  readonly customer_order_id: string | null;
  readonly metadata: Readonly<Record<string, string>>;
  readonly tracking_link: string;
  readonly realtime_tracking_available: boolean;
  readonly timestamp: number;
  status: MealMeOrderStatus;
  stage: MealMeOrderStage;
  store_confirmed_timestamp: number | null;
  eta_timestamp: number;
  is_ready: boolean;
  total_with_tip: number;
  final_quote: MealMeFinalQuote;
  refunded_amount: number;
  receipt_url: string | null;
  pickup_instructions: string | null;
  pickup_order_number: string | null;
  promotion: MealMePromotionSummary | null;
  cancelation_reason: string | null;
  tracking: MealMeTrackingInfo;
  pending_substitution: MealMePendingSubstitution | null;
  items_input: readonly MealMeOrderItemInput[];
  tip_cents: number;
  promo_code: string | null;
  extra_misc_fees: readonly MealMeMiscFee[];
  price_overrides: Record<string, number>;
}

export interface MealMeCartRecord {
  readonly cart_id: string;
  readonly store_id: string;
  readonly menu_id: string;
  readonly user_id: string;
  readonly pickup: boolean;
  readonly driver_tip_cents: number;
  readonly customer_order_id: string | null;
  readonly user_dropoff_notes: string;
  items: MealMeOrderItemInput[];
  readonly created_at: number;
  updated_at: number;
}

export interface MealMePaymentMethodRecord {
  readonly id: string;
  readonly user_id: string;
  readonly user_email: string;
  readonly exp_month: number;
  readonly exp_year: number;
  readonly last4: string;
  readonly network: string;
}

export interface MealMeWebhookDelivery {
  readonly id: string;
  readonly order_id: string;
  readonly event: MealMeWebhookEventName;
  readonly endpoint: string | null;
  readonly signature: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly delivered: boolean;
  readonly status: number | null;
  readonly timestamp: number;
}

export interface MealMeSupportMessage {
  readonly sender: "user" | "support";
  readonly text: string;
  readonly timestamp: number;
}

export interface MealMeSupportChat {
  readonly chat_id: string;
  readonly order_id: string;
  readonly user_id: string;
  active: boolean;
  readonly messages: MealMeSupportMessage[];
}

interface MealMeIdempotentResponse {
  readonly fingerprint: string;
  readonly status: number;
  readonly body: unknown;
}

export interface MealMeEmulatorState {
  seq: number;
  clockOffsetMs: number;
  stores: readonly MealMeStoreSeed[];
  orders: Record<string, MealMeOrderRecord>;
  carts: Record<string, MealMeCartRecord>;
  paymentMethods: Record<string, MealMePaymentMethodRecord>;
  paymentIntents: Record<string, { readonly payment_intent_id: string; readonly client_secret: string; readonly order_id: string }>;
  webhookEndpoint: string | null;
  webhookSecret: string | null;
  webhooksSent: MealMeWebhookDelivery[];
  supportChats: Record<string, MealMeSupportChat>;
  scenario: MealMeScenarioConfig;
  byIdempotencyKey: Record<string, MealMeIdempotentResponse>;
}

export interface MealMeEmulatorOptions extends EmulatorOptions {
  readonly requireAuth?: boolean;
  readonly apiKey?: string;
  readonly webhookSecret?: string;
  readonly defaultWebhookEndpoint?: string;
  readonly fetchImpl?: typeof fetch;
  readonly nowMs?: () => number;
}

const VALID_SCENARIOS: ReadonlySet<MealMeScenarioName> = new Set([
  "none",
  "price_drift",
  "out_of_stock",
  "slow_timeout_uncertain",
  "payment_declined",
  "store_cancelled",
  "duplicate_webhook",
  "rate_limit",
]);

const DELIVERY_STAGE_PROGRESSION: readonly MealMeOrderStage[] = [
  "awaiting_confirmation",
  "store_confirmed",
  "shopping",
  "driver_assigned",
  "delivery_3_minutes_away",
  "driver_arrived",
  "completed",
];

const PICKUP_STAGE_PROGRESSION: readonly MealMeOrderStage[] = [
  "awaiting_confirmation",
  "store_confirmed",
  "pickup_ready",
  "completed",
];

const REQUIRED_DELIVERY_ADDRESS_PARAMS = [
  "user_street_num",
  "user_street_name",
  "user_city",
  "user_state",
  "user_zipcode",
  "user_country",
] as const;

export function computeMealMeSignatureHeader(payload: string, secret: string): string {
  const digest = createHmac("sha256", secret).update(payload, "utf8").digest("hex");
  return `sha256=${digest}`;
}

export function verifyMealMeSignature(payload: string, headerValue: string, secret: string): boolean {
  const expected = computeMealMeSignatureHeader(payload, secret);
  const actualBuf = Buffer.from(headerValue, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.byteLength !== expectedBuf.byteLength) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

function parseBoolParam(raw: string | null, fallback: boolean): boolean {
  if (raw === null || raw === "") return fallback;
  return raw === "true" || raw === "1";
}

function parseNumParam(raw: string | null): number | undefined {
  if (raw === null || raw === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function allProductsOfStore(store: MealMeStoreSeed): readonly MealMeInventoryProduct[] {
  const out: MealMeInventoryProduct[] = [];
  for (const cat of store.categories) {
    for (const item of cat.menu_item_list) out.push(item);
  }
  return out;
}

function findProductAcrossStores(
  stores: readonly MealMeStoreSeed[],
  productId: string,
): { readonly store: MealMeStoreSeed; readonly product: MealMeInventoryProduct } | undefined {
  for (const store of stores) {
    for (const cat of store.categories) {
      const found = cat.menu_item_list.find((item) => item.product_id === productId);
      if (found) return { store, product: found };
    }
  }
  return undefined;
}

function formatStoreSummary(
  store: MealMeStoreSeed,
  miles: number,
  pickup: boolean,
  includeQuotes: boolean,
  nowMs: number,
): Record<string, unknown> {
  const quote = buildStoreQuote(store, pickup, nowMs);
  return {
    _id: store._id,
    menu_id: store.menu_id,
    name: store.name,
    phone_number: store.phone_number,
    address: store.address,
    type: store.type,
    description: store.description,
    local_hours: store.local_hours,
    hours: store.local_hours.operational,
    utc_hours: store.local_hours.operational,
    cuisines: store.cuisines,
    food_photos: store.food_photos,
    logo_photos: store.logo_photos,
    store_photos: store.store_photos,
    dollar_signs: store.dollar_signs,
    pickup_enabled: store.pickup_enabled,
    delivery_enabled: store.delivery_enabled,
    is_open: store.is_open,
    quotes: includeQuotes
      ? {
          ...(store.delivery_enabled ? { delivery: buildStoreQuote(store, false, nowMs) } : {}),
          ...(store.pickup_enabled ? { pickup: buildStoreQuote(store, true, nowMs) } : {}),
        }
      : undefined,
    quote_types: [
      ...(store.delivery_enabled ? ["delivery"] : []),
      ...(store.pickup_enabled ? ["pickup"] : []),
    ],
    offers_first_party_delivery: store.offers_first_party_delivery,
    offers_third_party_delivery: store.offers_third_party_delivery,
    miles,
    weighted_rating_value: store.weighted_rating_value,
    aggregated_rating_count: store.aggregated_rating_count,
    supports_upc_codes: store.supports_upc_codes,
    estimated_delivery_fee_cents: quote.delivery_fee.delivery_fee_flat,
    estimated_time_min: quote.time_estimate.minimum,
    estimated_time_max: quote.time_estimate.maximum,
  };
}

function estimateLandedTotal(store: MealMeStoreSeed, subtotalCents: number, pickup: boolean): number {
  const deliveryFee = pickup ? 0 : subtotalCents >= 5000 ? 0 : store.delivery_fee_flat;
  const rawService = Math.round((subtotalCents * store.service_fee_percent) / 100);
  const serviceFee = Math.min(store.service_fee_max, Math.max(store.service_fee_min, rawService));
  const smallOrderFee = subtotalCents < store.order_minimum + 500 ? store.small_order_fee_flat : 0;
  const tax = Math.round((subtotalCents * store.sales_tax_percent) / 100);
  return subtotalCents + deliveryFee + serviceFee + smallOrderFee + tax;
}

function matchProductText(product: MealMeInventoryProduct, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const nameLower = product.name.toLowerCase();
  if (nameLower === q) return 100;
  if (nameLower.includes(q)) return 80;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = `${nameLower} ${product.description.toLowerCase()} ${product.category.toLowerCase()} ${product.attributes.join(" ").toLowerCase()}`;
  const words = haystack.split(/[^a-z0-9%]+/).filter(Boolean);
  let matched = 0;
  for (const tok of tokens) {
    if (words.some((w) => w === tok || w.startsWith(tok))) matched += 1;
  }
  const ratio = matched / tokens.length;
  if (matched === 0 || (tokens.length >= 2 && ratio < 0.6)) return 0;
  return Math.round(ratio * 60);
}

function hasMissingFetchQuoteAddress(params: URLSearchParams): string | undefined {
  for (const field of REQUIRED_DELIVERY_ADDRESS_PARAMS) {
    const val = params.get(field);
    if (!val || val.trim() === "") return field;
  }
  const country = (params.get("user_country") ?? "").toUpperCase();
  if (country !== "US" && country !== "CA") return "user_country";
  return undefined;
}

function detectCardNetwork(digits: string): string {
  if (digits.startsWith("4")) return "visa";
  if (digits.startsWith("5") || digits.startsWith("2")) return "mastercard";
  if (digits.startsWith("3")) return "amex";
  if (digits.startsWith("6")) return "discover";
  return "card";
}

function parseOrderItemsInput(raw: unknown): MealMeOrderItemInput[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: MealMeOrderItemInput[] = [];
  for (const entry of raw) {
    const rec = asRecord(entry);
    const productId = asString(rec?.product_id);
    if (!productId) return undefined;
    const quantity = asNumber(rec?.quantity) ?? 1;
    const markedPrice = asNumber(rec?.product_marked_price);
    const notes = asString(rec?.notes);
    const rawOpts = Array.isArray(rec?.selected_options) ? rec.selected_options : [];
    const selectedOptions: MealMeSelectedOptionInput[] = [];
    for (const opt of rawOpts) {
      const oRec = asRecord(opt);
      const optId = asString(oRec?.option_id);
      const optQty = asNumber(oRec?.quantity);
      if (!optId || optQty === undefined) return undefined;
      const optMarked = asNumber(oRec?.marked_price);
      selectedOptions.push({
        option_id: optId,
        quantity: optQty,
        ...(optMarked !== undefined ? { marked_price: optMarked } : {}),
      });
    }
    out.push({
      product_id: productId,
      quantity,
      ...(markedPrice !== undefined ? { product_marked_price: markedPrice } : {}),
      ...(selectedOptions.length > 0 ? { selected_options: selectedOptions } : {}),
      ...(notes ? { notes } : {}),
    });
  }
  return out;
}

function parseMetadata(raw: unknown): Record<string, string> {
  const rec = asRecord(raw);
  if (!rec) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === "string") out[k] = v;
    else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
  }
  return out;
}

function parseExtraMiscFees(body: Readonly<Record<string, unknown>>): MealMeMiscFee[] {
  const receiptSpec = asRecord(body.email_receipt_specifications);
  const rawFees = Array.isArray(receiptSpec?.misc_fees)
    ? receiptSpec.misc_fees
    : Array.isArray(body.misc_fees)
      ? body.misc_fees
      : [];
  const out: MealMeMiscFee[] = [];
  for (const entry of rawFees) {
    const rec = asRecord(entry);
    const name = asString(rec?.name);
    const amount = asNumber(rec?.amount_cents) ?? asNumber(rec?.amount);
    if (name && amount !== undefined && Number.isFinite(amount)) {
      out.push({ name, amount_cents: Math.round(amount) });
    }
  }
  return out;
}

function evaluateProductOptions(
  product: MealMeInventoryProduct,
  selected: readonly MealMeSelectedOptionInput[],
  autofill: boolean,
):
  | { readonly ok: true; readonly quotedOptions: readonly MealMeQuotedOption[]; readonly optionsTotalCents: number }
  | { readonly ok: false; readonly error: string; readonly invalid_option_ids: readonly string[] } {
  const optionLookup = new Map<string, { readonly cust: MealMeCustomization; readonly opt: MealMeCustomizationOption }>();
  for (const cust of product.customizations) {
    for (const opt of cust.options) {
      optionLookup.set(opt.option_id, { cust, opt });
    }
  }

  const invalidOptionIds: string[] = [];
  const byCust = new Map<string, { readonly opt: MealMeCustomizationOption; readonly qty: number }[]>();
  for (const sel of selected) {
    if (!Number.isInteger(sel.quantity) || sel.quantity <= 0) {
      invalidOptionIds.push(sel.option_id);
      continue;
    }
    const found = optionLookup.get(sel.option_id);
    if (!found || !found.opt.is_available || sel.quantity > found.opt.max_qty) {
      invalidOptionIds.push(sel.option_id);
      continue;
    }
    const list = byCust.get(found.cust.customization_id) ?? [];
    list.push({ opt: found.opt, qty: sel.quantity });
    byCust.set(found.cust.customization_id, list);
  }
  if (invalidOptionIds.length > 0) {
    return { ok: false, error: "Invalid customization option", invalid_option_ids: invalidOptionIds };
  }

  const quotedOptions: MealMeQuotedOption[] = [];
  let optionsTotalCents = 0;

  for (const cust of product.customizations) {
    let entries = byCust.get(cust.customization_id) ?? [];
    if (entries.length === 0 && autofill && cust.min_choice_options > 0) {
      const defaults = cust.options.filter((o) => o.default_qty > 0 && o.is_available);
      const fallback = defaults.length > 0 ? defaults : cust.options.filter((o) => o.is_available).slice(0, cust.min_choice_options);
      entries = fallback.map((opt) => ({ opt, qty: Math.max(1, opt.default_qty) }));
    }
    const totalCount = entries.reduce((sum, item) => sum + item.qty, 0);
    if (totalCount < cust.min_choice_options || totalCount > cust.max_choice_options) {
      return {
        ok: false,
        error: `Customization "${cust.name}" requires between ${String(cust.min_choice_options)} and ${String(cust.max_choice_options)} selections`,
        invalid_option_ids: entries.map((e) => e.opt.option_id),
      };
    }

    let remainingFree = cust.charge_threshold;
    for (const entry of entries) {
      const optFree = Math.max(0, entry.opt.charge_threshold);
      let chargeableQty = Math.max(0, entry.qty - optFree);
      if (remainingFree > 0 && entry.opt.price > 0) {
        const covered = Math.min(remainingFree, chargeableQty);
        chargeableQty -= covered;
        remainingFree -= covered;
      } else if (remainingFree > 0 && entry.opt.price === 0) {
        remainingFree = Math.max(0, remainingFree - entry.qty);
      }
      const chargedPrice = chargeableQty * entry.opt.price;
      optionsTotalCents += chargedPrice;
      quotedOptions.push({
        option_id: entry.opt.option_id,
        name: entry.opt.name,
        quantity: entry.qty,
        unit_price: entry.opt.price,
        charged_price: chargedPrice,
      });
    }
  }

  return { ok: true, quotedOptions, optionsTotalCents };
}

function buildFinalQuote(args: {
  readonly store: MealMeStoreSeed;
  readonly quoteId: string;
  readonly itemsInput: readonly MealMeOrderItemInput[];
  readonly pickup: boolean;
  readonly tipCents: number;
  readonly scheduledSlot: MealMeScheduledTime | null;
  readonly dropoffWindow: { readonly start_time: number; readonly end_time: number } | null;
  readonly promoCode: string | null;
  readonly extraMiscFees: readonly MealMeMiscFee[];
  readonly autofill: boolean;
  readonly nowMs: number;
  readonly priceOverrides: Readonly<Record<string, number>>;
}):
  | { readonly ok: true; readonly finalQuote: MealMeFinalQuote; readonly promotion: MealMePromotionSummary | null }
  | { readonly ok: false; readonly status: number; readonly body: Record<string, unknown> } {
  const { store, itemsInput, pickup, tipCents, scheduledSlot, dropoffWindow, promoCode, extraMiscFees, autofill, nowMs, priceOverrides } = args;
  const storeProducts = new Map<string, MealMeInventoryProduct>();
  for (const prod of allProductsOfStore(store)) storeProducts.set(prod.product_id, prod);

  const quotedItems: MealMeQuotedItem[] = [];
  let subtotal = 0;
  let markedSubtotal = 0;
  let weightedSubtotal = 0;

  for (const item of itemsInput) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { ok: false, status: 422, body: { error: "Invalid item quantity", product_id: item.product_id } };
    }
    const product = storeProducts.get(item.product_id);
    if (!product) {
      return { ok: false, status: 422, body: { error: "Product does not belong to store menu", product_id: item.product_id } };
    }
    const optEval = evaluateProductOptions(product, item.selected_options ?? [], autofill);
    if (!optEval.ok) {
      return {
        ok: false,
        status: 422,
        body: { error: optEval.error, invalid_option_ids: optEval.invalid_option_ids },
      };
    }
    const basePrice = priceOverrides[product.product_id] ?? product.price;
    const markedPrice = item.product_marked_price ?? basePrice;
    const lineTotal = (basePrice + optEval.optionsTotalCents) * item.quantity;
    const markedLine = (markedPrice + optEval.optionsTotalCents) * item.quantity;
    subtotal += lineTotal;
    markedSubtotal += markedLine;
    if (product.is_weighted) weightedSubtotal += lineTotal;

    quotedItems.push({
      product_id: product.product_id,
      name: product.name,
      quantity: item.quantity,
      base_price: basePrice,
      marked_price: markedPrice,
      options_price: optEval.optionsTotalCents,
      line_total_cents: lineTotal,
      is_alcoholic: product.is_alcoholic,
      is_weighted: product.is_weighted,
      notes: item.notes ?? "",
      selected_options: optEval.quotedOptions,
    });
  }

  if (subtotal < store.order_minimum) {
    return {
      ok: false,
      status: 422,
      body: { error: "Order subtotal is below order_minimum", order_minimum: store.order_minimum, subtotal },
    };
  }
  if (store.order_maximum > 0 && subtotal > store.order_maximum) {
    return {
      ok: false,
      status: 422,
      body: { error: "Order subtotal exceeds order_maximum", order_maximum: store.order_maximum, subtotal },
    };
  }

  const deliveryFeeCents = pickup
    ? 0
    : scheduledSlot
      ? scheduledSlot.delivery_fee
      : subtotal >= 5000
        ? 0
        : store.delivery_fee_flat;
  const rawService = Math.round((subtotal * store.service_fee_percent) / 100);
  const serviceFeeCents = Math.min(store.service_fee_max, Math.max(store.service_fee_min, rawService));
  const smallOrderFeeCents = subtotal < store.order_minimum + 500 ? store.small_order_fee_flat : 0;

  const miscFees: MealMeMiscFee[] = [...extraMiscFees];
  let promotion: MealMePromotionSummary | null = null;
  let promoDiscount = 0;

  if (promoCode) {
    const rule = MEALME_PROMO_RULES[promoCode.trim().toUpperCase()];
    if (rule && subtotal >= rule.min_subtotal_cents) {
      if (rule.free_delivery) {
        promoDiscount = Math.min(rule.max_discount_cents, deliveryFeeCents);
      } else if (rule.discount_percent > 0) {
        promoDiscount = Math.min(rule.max_discount_cents, Math.round((subtotal * rule.discount_percent) / 100));
      } else {
        promoDiscount = Math.min(rule.max_discount_cents, rule.discount_flat);
      }
      if (promoDiscount > 0) {
        miscFees.push({ name: `Promo ${rule.code}`, amount_cents: -promoDiscount });
        promotion = {
          code: rule.code,
          description: rule.description,
          discount_flat: rule.discount_flat,
          discount_percent: rule.discount_percent,
          discount_total: promoDiscount,
        };
      }
    }
  }

  const miscFeesTotal = miscFees.reduce((sum, fee) => sum + fee.amount_cents, 0);
  const addedFees = extraMiscFees.reduce((sum, fee) => sum + Math.max(0, fee.amount_cents), 0);
  const taxableSubtotal = Math.max(0, subtotal - promoDiscount);
  const salesTaxCents = Math.round((taxableSubtotal * store.sales_tax_percent) / 100);
  const totalWithoutTips = Math.max(
    0,
    subtotal + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + salesTaxCents + miscFeesTotal,
  );
  const markedTotalWithoutTips = Math.max(
    0,
    markedSubtotal + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + salesTaxCents + miscFeesTotal,
  );
  const totalWithTip = totalWithoutTips + tipCents;
  const markedTotalWithTip = markedTotalWithoutTips + tipCents;
  const estWeightBufferCents = Math.round(weightedSubtotal * 0.15);

  const nowSec = Math.floor(nowMs / 1000);
  const timeMin = pickup ? Math.max(15, store.base_eta_min - 15) : store.base_eta_min;
  const timeMax = pickup ? Math.max(25, store.base_eta_max - 15) : store.base_eta_max;
  const isScheduled = scheduledSlot !== null || dropoffWindow !== null;
  const expectedEta = scheduledSlot
    ? scheduledSlot.maximum
    : dropoffWindow
      ? dropoffWindow.end_time
      : nowSec + timeMax * 60;

  const storeAddrText = `${store.address.street_addr}, ${store.address.city}, ${store.address.state} ${store.address.zipcode}`;
  return {
    ok: true,
    promotion,
    finalQuote: {
      store: store.name,
      store_address: storeAddrText,
      store_id: store._id,
      quote_id: args.quoteId,
      items: quotedItems,
      tip: tipCents,
      total_with_tip: totalWithTip,
      added_fees: addedFees,
      misc_fees: miscFees,
      marked_total_with_tip: markedTotalWithTip,
      est_weight_buffer_cents: estWeightBufferCents,
      quote_expires_at: nowSec + 600,
      quote: {
        subtotal,
        delivery_fee_cents: deliveryFeeCents,
        service_fee_cents: serviceFeeCents,
        small_order_fee_cents: smallOrderFeeCents,
        sales_tax_cents: salesTaxCents,
        delivery_time_min: timeMin,
        delivery_time_max: timeMax,
        total_without_tips: totalWithoutTips,
        expected_time_of_arrival: expectedEta,
        scheduled: isScheduled,
        marked_subtotal: markedSubtotal,
        marked_total_without_tips: markedTotalWithoutTips,
      },
    },
  };
}

function toOrderHistoryView(order: MealMeOrderRecord): Record<string, unknown> {
  return {
    order_id: order.order_id,
    store_id: order.store_id,
    menu_id: order.menu_id,
    user_id: order.user_id,
    pickup: order.pickup,
    status: order.status,
    stage: order.stage,
    tracking_link: order.tracking_link,
    realtime_tracking_available: order.realtime_tracking_available,
    eta_timestamp: order.eta_timestamp,
    timestamp: order.timestamp,
    store_confirmed_timestamp: order.store_confirmed_timestamp,
    is_ready: order.is_ready,
    total_with_tip: order.total_with_tip,
    final_quote: order.final_quote,
    refunded_amount: order.refunded_amount,
    receipt_url: order.receipt_url,
    pickup_instructions: order.pickup_instructions,
    pickup_order_number: order.pickup_order_number,
    promotion: order.promotion,
    cancelation_reason: order.cancelation_reason,
    customer_order_id: order.customer_order_id,
    metadata: order.metadata,
    tracking: order.tracking,
    pending_substitution: order.pending_substitution,
  };
}

function formatPlacedOrderResponse(order: MealMeOrderRecord): Record<string, unknown> {
  return {
    order_placed: true,
    order_id: order.order_id,
    tracking_link: order.tracking_link,
    final_quote: order.final_quote,
    is_sandbox: true,
  };
}

function createEmptyTracking(): MealMeTrackingInfo {
  return {
    driver_latitude: null,
    driver_longitude: null,
    course: null,
    last_update_timestamp: null,
    completion_timestamp: null,
    vehicle_type: null,
    vehicle: null,
    driver_name: null,
    driver_phone: null,
    driver_photo_url: null,
    driver_rating: null,
    dropoff_photo_url: null,
  };
}

function geocodeAddress(rawAddress: string): MealMeGeocodeFixture {
  const trimmed = rawAddress.trim();
  const lower = trimmed.toLowerCase();
  for (const fixture of MEALME_GEOCODE_FIXTURES) {
    if (
      fixture.formatted_address.toLowerCase() === lower ||
      lower.includes(fixture.street_name.toLowerCase()) ||
      lower.includes(fixture.zipcode)
    ) {
      return fixture;
    }
  }
  const numMatch = /^(\d+)\s+([^,]+)(?:,\s*([^,]+))?(?:,\s*([A-Z]{2})\s*(\d{5})?)?/i.exec(trimmed);
  return {
    formatted_address: trimmed || "412 Maple Street, Oakridge, OH 45202",
    street_num: numMatch?.[1] ?? "412",
    street_name: (numMatch?.[2] ?? "Maple Street").trim(),
    apt_num: "",
    city: (numMatch?.[3] ?? "Oakridge").trim(),
    state: (numMatch?.[4] ?? "OH").toUpperCase(),
    zipcode: numMatch?.[5] ?? "45202",
    country: "US",
    latitude: 39.1031,
    longitude: -84.512,
  };
}

function reverseGeocodeCoords(lat: number, lon: number): MealMeGeocodeFixture {
  let closest: MealMeGeocodeFixture = MEALME_GEOCODE_FIXTURES[0] ?? {
    formatted_address: "412 Maple Street, Oakridge, OH 45202",
    street_num: "412",
    street_name: "Maple Street",
    apt_num: "",
    city: "Oakridge",
    state: "OH",
    zipcode: "45202",
    country: "US",
    latitude: 39.1031,
    longitude: -84.512,
  };
  let minMiles = Number.POSITIVE_INFINITY;
  for (const fixture of MEALME_GEOCODE_FIXTURES) {
    const dist = haversineMiles(lat, lon, fixture.latitude, fixture.longitude);
    if (dist < minMiles) {
      minMiles = dist;
      closest = fixture;
    }
  }
  return { ...closest, latitude: lat, longitude: lon };
}

function validateCustomerFields(body: Readonly<Record<string, unknown>>):
  | { readonly ok: true; readonly userId: string; readonly userName: string; readonly userEmail: string; readonly userPhone: string }
  | { readonly ok: false; readonly error: string } {
  const userId = asString(body.user_id) ?? "";
  if (!/^[A-Za-z0-9]+$/.test(userId)) {
    return { ok: false, error: "user_id must be non-empty alphanumeric" };
  }
  const userName = (asString(body.user_name) ?? "").trim();
  if (!/^[A-Za-z]{2,}(?:\s+[A-Za-z]{2,})+$/.test(userName)) {
    return { ok: false, error: "user_name must contain first and last alphabetic names" };
  }
  const userEmail = (asString(body.user_email) ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
    return { ok: false, error: "user_email must be a valid email address" };
  }
  const phoneRaw = typeof body.user_phone === "number" ? String(body.user_phone) : asString(body.user_phone) ?? "";
  const digits = phoneRaw.replace(/\D/g, "");
  if (digits.length !== 10 && digits.length !== 11) {
    return { ok: false, error: "user_phone must be a 10 or 11 digit phone number" };
  }
  return { ok: true, userId, userName, userEmail, userPhone: digits };
}

function checkIdempotency(
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
  scope: string,
  payload: unknown,
): { readonly handled: true } | { readonly handled: false; readonly key: string | undefined; readonly fingerprint: string } {
  const key = readIdempotencyKey(req);
  const fingerprint = idempotencyFingerprint(scope, payload);
  if (!key) return { handled: false, key: undefined, fingerprint };
  const existing = state.byIdempotencyKey[key];
  if (!existing) return { handled: false, key, fingerprint };
  if (existing.fingerprint !== fingerprint) {
    sendJson(res, 409, {
      error: "idempotency_conflict",
      idempotencyKey: key,
      message: "Idempotency-Key was already used with a different request payload or endpoint",
    });
    return { handled: true };
  }
  sendJson(res, existing.status, existing.body);
  return { handled: true };
}

function saveIdempotency(
  state: MealMeEmulatorState,
  key: string | undefined,
  fingerprint: string,
  status: number,
  body: unknown,
): void {
  if (!key) return;
  state.byIdempotencyKey[key] = { fingerprint, status, body };
}

function sortRecordsByOption<T>(
  items: T[],
  sort: string,
  metrics: {
    readonly price: (item: T) => number;
    readonly eta: (item: T) => number;
    readonly rating: (item: T) => number;
    readonly miles: (item: T) => number;
    readonly relevance?: (item: T) => number;
  },
): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sort === "cheapest") return metrics.price(a) - metrics.price(b);
    if (sort === "fastest") return metrics.eta(a) - metrics.eta(b);
    if (sort === "rating") return metrics.rating(b) - metrics.rating(a);
    if (sort === "distance") return metrics.miles(a) - metrics.miles(b);
    if (metrics.relevance) {
      const diff = metrics.relevance(b) - metrics.relevance(a);
      if (diff !== 0) return diff;
    }
    return metrics.miles(a) - metrics.miles(b);
  });
  return copy;
}

interface MealMeRuntime {
  readonly fetchImpl: typeof fetch;
  readonly currentNowMs: (state: MealMeEmulatorState) => number;
}

async function dispatchWebhook(
  rt: MealMeRuntime,
  state: MealMeEmulatorState,
  orderId: string,
  event: MealMeWebhookEventName,
  extra: Readonly<Record<string, unknown>>,
  namespace?: string,
): Promise<readonly MealMeWebhookDelivery[]> {
  const deliveries: MealMeWebhookDelivery[] = [];
  const sendCount = state.scenario.scenario === "duplicate_webhook" ? 2 : 1;
  const payload: Readonly<Record<string, unknown>> = { order_id: orderId, event, ...extra };
  const rawBody = JSON.stringify(payload);
  const secret = state.webhookSecret;
  const signature = secret ? computeMealMeSignatureHeader(rawBody, secret) : null;
  const nowSec = Math.floor(rt.currentNowMs(state) / 1000);

  for (let idx = 0; idx < sendCount; idx += 1) {
    state.seq += 1;
    const deliveryId = `wh-mm-${String(state.seq)}`;
    let delivered = false;
    let status: number | null = null;
    if (state.webhookEndpoint) {
      try {
        const headers: Record<string, string> = { "content-type": "application/json" };
        if (signature) headers["x-mealme-signature"] = signature;
        if (namespace) headers["x-vibestack-namespace"] = namespace;
        const res = await rt.fetchImpl(state.webhookEndpoint, {
          method: "POST",
          headers,
          body: rawBody,
        });
        delivered = res.ok;
        status = res.status;
      } catch {
        delivered = false;
        status = null;
      }
    }
    const record: MealMeWebhookDelivery = {
      id: deliveryId,
      order_id: orderId,
      event,
      endpoint: state.webhookEndpoint,
      signature,
      payload,
      delivered,
      status,
      timestamp: nowSec,
    };
    state.webhooksSent.push(record);
    deliveries.push(record);
  }
  return deliveries;
}

function recomputeOrderQuote(
  rt: MealMeRuntime,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
):
  | { readonly ok: true; readonly finalQuote: MealMeFinalQuote; readonly promotion: MealMePromotionSummary | null }
  | { readonly ok: false; readonly status: number; readonly body: Record<string, unknown> } {
  const store = state.stores.find((s) => s._id === order.store_id);
  if (!store) return { ok: false, status: 404, body: { error: "Store not found" } };
  const nowMs = rt.currentNowMs(state);
  const slots = buildScheduledSlots(store._id, order.pickup ? 0 : store.delivery_fee_flat, nowMs);
  const slot = order.scheduled_id ? (slots.find((s) => s.scheduled_id === order.scheduled_id) ?? null) : null;
  state.seq += 1;
  return buildFinalQuote({
    store,
    quoteId: `q-mm-${String(state.seq)}`,
    itemsInput: order.items_input,
    pickup: order.pickup,
    tipCents: order.tip_cents,
    scheduledSlot: slot,
    dropoffWindow: order.dropoff_window,
    promoCode: order.promo_code,
    extraMiscFees: order.extra_misc_fees,
    autofill: true,
    nowMs,
    priceOverrides: order.price_overrides,
  });
}

function findUnavailableProducts(
  state: MealMeEmulatorState,
  store: MealMeStoreSeed,
  items: readonly MealMeOrderItemInput[],
): string[] {
  const storeProducts = new Map(allProductsOfStore(store).map((p) => [p.product_id, p]));
  const unavailable: string[] = [];
  for (const item of items) {
    const prod = storeProducts.get(item.product_id);
    if (!prod) continue;
    const scenarioOos =
      state.scenario.scenario === "out_of_stock" &&
      (!state.scenario.productId || state.scenario.productId === prod.product_id);
    if (!prod.is_available || prod.qty_available === 0 || scenarioOos) {
      unavailable.push(prod.product_id);
    }
  }
  return unavailable;
}

async function placeOrderRecord(
  rt: MealMeRuntime,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
  namespace?: string,
): Promise<{ readonly status: number; readonly body: Record<string, unknown> }> {
  const store = state.stores.find((s) => s._id === order.store_id);
  if (!store) return { status: 404, body: { error: "Store not found" } };

  const unavailable = findUnavailableProducts(state, store, order.items_input);
  if (unavailable.length > 0) {
    return { status: 420, body: { error: "Product Unavailable", invalid_product_ids: unavailable } };
  }

  if (order.charge_user && state.scenario.scenario === "payment_declined") {
    return { status: 402, body: { error: "Payment declined" } };
  }

  if (order.charge_user && order.payment_method_id) {
    const pm = state.paymentMethods[order.payment_method_id];
    if (!pm || pm.user_id !== order.user_id) {
      return { status: 400, body: { error: "Invalid payment_method_id for user" } };
    }
  }

  order.status = "awaiting_confirmation";
  order.stage = "awaiting_confirmation";
  order.receipt_url = `https://receipts.mealme.emu/${order.order_id}`;

  if (state.scenario.scenario === "slow_timeout_uncertain") {
    return { status: 504, body: { error: "Gateway Timeout" } };
  }

  const placedBody = formatPlacedOrderResponse(order);
  await dispatchWebhook(rt, state, order.order_id, "order_accepted", placedBody, namespace);

  if (state.scenario.scenario === "store_cancelled") {
    order.status = "canceled";
    order.stage = "canceled";
    order.cancelation_reason = "Store unable to fulfill order";
    await dispatchWebhook(
      rt,
      state,
      order.order_id,
      "order_canceled",
      { cancelation_reason: order.cancelation_reason },
      namespace,
    );
  }

  return { status: 200, body: placedBody };
}

async function applyOrderStage(
  rt: MealMeRuntime,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
  targetStage: MealMeOrderStage,
  opts: { readonly refundCents?: number; readonly cancelReason?: string; readonly dropoffPhotoUrl?: string },
  namespace?: string,
): Promise<MealMeWebhookDelivery[]> {
  const store = state.stores.find((s) => s._id === order.store_id);
  const nowSec = Math.floor(rt.currentNowMs(state) / 1000);
  const deliveries: MealMeWebhookDelivery[] = [];
  const storeLat = store?.address.latitude ?? 39.1055;
  const storeLon = store?.address.longitude ?? -84.5142;
  const destLat = order.delivery_latitude ?? 39.1031;
  const destLon = order.delivery_longitude ?? -84.512;

  order.stage = targetStage;
  if (targetStage === "store_confirmed") {
    order.status = "in_progress";
    order.store_confirmed_timestamp = nowSec;
    deliveries.push(...(await dispatchWebhook(rt, state, order.order_id, "store_confirmed", {}, namespace)));
  } else if (targetStage === "shopping") {
    order.status = "in_progress";
    if (!order.store_confirmed_timestamp) order.store_confirmed_timestamp = nowSec;
  } else if (targetStage === "pickup_ready") {
    order.status = "in_progress";
    order.is_ready = true;
    order.pickup_order_number = order.pickup_order_number ?? `PK-${order.order_id.slice(-4).toUpperCase()}`;
    order.pickup_instructions = order.pickup_instructions ?? "Check in at the customer pickup counter.";
    deliveries.push(...(await dispatchWebhook(rt, state, order.order_id, "pickup_ready", {}, namespace)));
  } else if (targetStage === "driver_assigned") {
    order.status = "in_progress";
    order.tracking = {
      ...order.tracking,
      driver_name: "Elena Morales",
      driver_phone: "+15135550912",
      driver_photo_url: "https://cdn.mealme.emu/drivers/elena.jpg",
      driver_rating: 4.95,
      vehicle_type: "car",
      vehicle: "Silver Honda CR-V",
      driver_latitude: storeLat,
      driver_longitude: storeLon,
      course: 185,
      last_update_timestamp: nowSec,
    };
    deliveries.push(...(await dispatchWebhook(rt, state, order.order_id, "driver_assigned", { tracking: order.tracking }, namespace)));
  } else if (targetStage === "delivery_3_minutes_away") {
    order.status = "in_progress";
    order.eta_timestamp = nowSec + 180;
    order.tracking = {
      ...order.tracking,
      driver_name: order.tracking.driver_name ?? "Elena Morales",
      vehicle: order.tracking.vehicle ?? "Silver Honda CR-V",
      driver_rating: order.tracking.driver_rating ?? 4.95,
      driver_latitude: Number(((storeLat + destLat * 3) / 4).toFixed(5)),
      driver_longitude: Number(((storeLon + destLon * 3) / 4).toFixed(5)),
      last_update_timestamp: nowSec,
    };
    deliveries.push(
      ...(await dispatchWebhook(
        rt,
        state,
        order.order_id,
        "delivery_3_minutes_away",
        { eta_timestamp: order.eta_timestamp, tracking: order.tracking },
        namespace,
      )),
    );
  } else if (targetStage === "driver_arrived") {
    order.status = "in_progress";
    order.eta_timestamp = nowSec;
    order.tracking = {
      ...order.tracking,
      driver_name: order.tracking.driver_name ?? "Elena Morales",
      driver_latitude: destLat,
      driver_longitude: destLon,
      last_update_timestamp: nowSec,
    };
    deliveries.push(...(await dispatchWebhook(rt, state, order.order_id, "driver_arrived", { tracking: order.tracking }, namespace)));
  } else if (targetStage === "completed") {
    order.status = "completed";
    order.is_ready = true;
    order.receipt_url = order.receipt_url ?? `https://receipts.mealme.emu/${order.order_id}`;
    order.tracking = {
      ...order.tracking,
      driver_latitude: destLat,
      driver_longitude: destLon,
      last_update_timestamp: nowSec,
      completion_timestamp: nowSec,
      dropoff_photo_url: opts.dropoffPhotoUrl ?? `https://cdn.mealme.emu/dropoff/${order.order_id}.jpg`,
    };
    if (opts.refundCents && opts.refundCents > 0) {
      deliveries.push(...(await recordAndDispatchRefund(rt, state, order, opts.refundCents, namespace)));
    }
  } else if (targetStage === "canceled") {
    order.status = "canceled";
    order.cancelation_reason = opts.cancelReason ?? "Order canceled by merchant";
    deliveries.push(
      ...(await dispatchWebhook(
        rt,
        state,
        order.order_id,
        "order_canceled",
        { cancelation_reason: order.cancelation_reason },
        namespace,
      )),
    );
    if (opts.refundCents && opts.refundCents > 0) {
      deliveries.push(...(await recordAndDispatchRefund(rt, state, order, opts.refundCents, namespace)));
    }
  }

  return deliveries;
}

async function recordAndDispatchRefund(
  rt: MealMeRuntime,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
  refundCents: number,
  namespace?: string,
): Promise<readonly MealMeWebhookDelivery[]> {
  order.refunded_amount += refundCents;
  return dispatchWebhook(rt, state, order.order_id, "order_refunded", { refund_amount: refundCents }, namespace);
}

function matchStoreInRadius(
  store: MealMeStoreSeed,
  lat: number,
  lon: number,
  maxMiles: number,
  storeNameFilter: string,
  menuIdFilter: string,
): number | null {
  if (storeNameFilter && !store.name.toLowerCase().includes(storeNameFilter)) return null;
  if (menuIdFilter && store.menu_id !== menuIdFilter) return null;
  const miles = haversineMiles(lat, lon, store.address.latitude, store.address.longitude);
  return miles <= maxMiles ? miles : null;
}

function handleSearchStores(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const params = req.url.searchParams;
    const lat = parseNumParam(params.get("latitude"));
    const lon = parseNumParam(params.get("longitude"));
    if (lat === undefined || lon === undefined) {
      sendJson(res, 400, { error: "latitude and longitude are required" });
      return;
    }
    const pickup = parseBoolParam(params.get("pickup"), false);
    const fetchQuotes = parseBoolParam(params.get("fetch_quotes"), false);
    const defaultQuote = parseBoolParam(params.get("default_quote"), false);
    if (fetchQuotes && !pickup) {
      const missingField = hasMissingFetchQuoteAddress(params);
      if (missingField) {
        sendJson(res, 400, { error: `Missing or invalid ${missingField} when fetch_quotes=true` });
        return;
      }
    }

    const storeTypeParam = params.get("store_type");
    const storeTypeFilter = storeTypeParam === null ? "restaurant" : storeTypeParam;
    const openOnly = params.get("open") !== null ? parseBoolParam(params.get("open"), false) : false;
    const maxMiles = parseNumParam(params.get("maximum_miles")) ?? 3;
    const minRating = parseNumParam(params.get("minimum_rating")) ?? 0;
    const query = (params.get("query") ?? "").trim().toLowerCase();
    const sort = params.get("sort") ?? "relevance";
    const page = Math.max(0, Math.floor(parseNumParam(params.get("page")) ?? 0));
    const pageSize = 20;
    const nowMs = rt.currentNowMs(state);

    const candidates = state.stores
      .map((store) => ({
        store,
        miles: haversineMiles(lat, lon, store.address.latitude, store.address.longitude),
      }))
      .filter(({ store, miles }) => {
        if (storeTypeFilter !== "" && store.type !== storeTypeFilter) return false;
        if (openOnly && !store.is_open) return false;
        if (miles > maxMiles) return false;
        if (store.weighted_rating_value < minRating) return false;
        if (query) {
          const storeHit =
            store.name.toLowerCase().includes(query) ||
            store.description.toLowerCase().includes(query) ||
            store.cuisines.some((c) => c.toLowerCase().includes(query));
          const itemHit = allProductsOfStore(store).some((p) => matchProductText(p, query) > 0);
          if (!storeHit && !itemHit) return false;
        }
        return true;
      });

    const sorted = sortRecordsByOption(candidates, sort, {
      price: (c) => c.store.delivery_fee_flat + c.store.order_minimum,
      eta: (c) => (c.store.delivery_enabled ? c.store.base_eta_min : 999),
      rating: (c) => c.store.weighted_rating_value,
      miles: (c) => c.miles,
      relevance: (c) => (c.store.delivery_enabled ? 10 : 0) + c.store.weighted_rating_value - c.miles,
    });

    const start = page * pageSize;
    const sliced = sorted.slice(start, start + pageSize);
    const hasNext = start + pageSize < sorted.length;
    sendJson(res, 200, {
      stores: sliced.map((c) => formatStoreSummary(c.store, c.miles, pickup, fetchQuotes || defaultQuote, nowMs)),
      ...(hasNext ? { next_page: page + 1 } : {}),
    });
  }

  function handleSearchProducts(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const params = req.url.searchParams;
    const lat = parseNumParam(params.get("user_latitude"));
    const lon = parseNumParam(params.get("user_longitude"));
    if (lat === undefined || lon === undefined) {
      sendJson(res, 400, { error: "user_latitude and user_longitude are required" });
      return;
    }
    const upcRaw = params.get("upc_codes");
    const productIdParam = params.get("product_id");
    const queryParam = params.get("query");
    if (!upcRaw && !productIdParam && !queryParam) {
      sendJson(res, 400, { error: "One of query, product_id, or upc_codes is required" });
      return;
    }
    const pickup = parseBoolParam(params.get("pickup"), false);
    const fetchQuotes = parseBoolParam(params.get("fetch_quotes"), false);
    const openOnly = params.get("open") !== null ? parseBoolParam(params.get("open"), false) : false;
    const maxMiles = parseNumParam(params.get("maximum_miles")) ?? 1.5;
    const storeNameFilter = (params.get("store_name") ?? "").trim().toLowerCase();
    const menuIdFilter = (params.get("menu_id") ?? "").trim();
    const sort = params.get("sort") ?? "relevance";
    const page = Math.max(0, Math.floor(parseNumParam(params.get("page")) ?? 0));
    const pageSize = 25;
    const nowMs = rt.currentNowMs(state);

    const upcSet = upcRaw
      ? new Set(
          upcRaw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        )
      : null;

    interface ProductHit {
      readonly store: MealMeStoreSeed;
      readonly product: MealMeInventoryProduct;
      readonly miles: number;
      readonly score: number;
      readonly grandTotal: number;
      readonly quote: MealMeQuote;
    }

    const hits: ProductHit[] = [];
    for (const store of state.stores) {
      if (openOnly && !store.is_open) continue;
      const miles = matchStoreInRadius(store, lat, lon, maxMiles, storeNameFilter, menuIdFilter);
      if (miles === null) continue;
      const quote = buildStoreQuote(store, pickup, nowMs);
      for (const product of allProductsOfStore(store)) {
        let score = 0;
        if (upcSet) {
          if (product.upc_codes.some((code) => upcSet.has(code))) score = 100;
        } else if (productIdParam) {
          if (product.product_id === productIdParam) score = 100;
        } else if (queryParam) {
          score = matchProductText(product, queryParam);
        }
        if (score > 0) {
          hits.push({
            store,
            product,
            miles,
            score,
            grandTotal: estimateLandedTotal(store, product.price, pickup),
            quote,
          });
        }
      }
    }

    const sorted = sortRecordsByOption(hits, sort, {
      price: (h) => h.product.price,
      eta: (h) => h.store.base_eta_min,
      rating: (h) => h.store.weighted_rating_value,
      miles: (h) => h.miles,
      relevance: (h) => h.score,
    });

    const sliced = sorted.slice(page * pageSize, (page + 1) * pageSize);
    sendJson(res, 200, {
      products: sliced.map((h) => ({
        product_id: h.product.product_id,
        item_name: h.product.name,
        image: h.product.image,
        description: h.product.description,
        category: h.product.category,
        price: h.product.price,
        formatted_price: h.product.formatted_price,
        original_price: h.product.original_price,
        upc_codes: h.product.upc_codes,
        unit_size: h.product.unit_size,
        unit_of_measurement: h.product.unit_of_measurement,
        should_fetch_customizations: h.product.should_fetch_customizations,
        attributes: h.product.attributes,
        is_alcoholic: h.product.is_alcoholic,
        menu_id: h.store.menu_id,
        grand_total: h.grandTotal,
        quote: fetchQuotes ? h.quote : undefined,
        store: formatStoreSummary(h.store, h.miles, pickup, fetchQuotes, nowMs),
      })),
    });
  }

  function handleSearchCart(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const params = req.url.searchParams;
    const queryRaw = params.get("query");
    const lat = parseNumParam(params.get("user_latitude"));
    const lon = parseNumParam(params.get("user_longitude"));
    if (!queryRaw || lat === undefined || lon === undefined) {
      sendJson(res, 400, { error: "query, user_latitude, and user_longitude are required" });
      return;
    }
    let itemMap: Record<string, number>;
    try {
      const parsed: unknown = JSON.parse(queryRaw);
      const rec = asRecord(parsed);
      if (!rec || Object.keys(rec).length === 0) {
        sendJson(res, 400, { error: "query must be a non-empty JSON object mapping item names to quantities" });
        return;
      }
      itemMap = {};
      for (const [k, v] of Object.entries(rec)) {
        const qty = asNumber(v);
        if (qty === undefined || qty <= 0) {
          sendJson(res, 400, { error: `Invalid quantity for "${k}"` });
          return;
        }
        itemMap[k] = Math.round(qty);
      }
    } catch {
      sendJson(res, 400, { error: "query must be valid JSON" });
      return;
    }

    const pickup = parseBoolParam(params.get("pickup"), false);
    const maxMiles = parseNumParam(params.get("maximum_miles")) ?? 3;
    const sort = params.get("sort") ?? "relevance";
    const storeTypeFilter = (params.get("store_type") ?? "").trim().toLowerCase();
    const storeNameFilter = (params.get("store_name") ?? "").trim().toLowerCase();
    const menuIdFilter = (params.get("menu_id") ?? "").trim();
    const nowMs = rt.currentNowMs(state);

    interface CartCandidate {
      readonly store: MealMeStoreSeed;
      readonly miles: number;
      readonly matchedCount: number;
      readonly grandTotal: number;
      readonly quote: MealMeQuote;
      readonly products: Record<string, Record<string, unknown>[]>;
    }

    const carts: CartCandidate[] = [];
    for (const store of state.stores) {
      if (!store.is_open) continue;
      if (storeTypeFilter && store.type !== storeTypeFilter) continue;
      if (pickup ? !store.pickup_enabled : !store.delivery_enabled) continue;
      const miles = matchStoreInRadius(store, lat, lon, maxMiles, storeNameFilter, menuIdFilter);
      if (miles === null) continue;

      const storeProducts = allProductsOfStore(store).filter((p) => p.is_available);
      const productsByKey: Record<string, Record<string, unknown>[]> = {};
      let subtotal = 0;
      let matchedCount = 0;

      for (const [itemQuery, qty] of Object.entries(itemMap)) {
        const scored = storeProducts
          .map((p) => ({ p, score: matchProductText(p, itemQuery) }))
          .filter((entry) => entry.score > 0)
          .sort((a, b) => b.score - a.score || a.p.price - b.p.price)
          .slice(0, 3);
        productsByKey[itemQuery] = scored.map(({ p }) => ({
          product_id: p.product_id,
          name: p.name,
          price: p.price,
          formatted_price: p.formatted_price,
          quantity: qty,
          unit_size: p.unit_size,
          unit_of_measurement: p.unit_of_measurement,
          upc_codes: p.upc_codes,
          should_fetch_customizations: p.should_fetch_customizations,
          is_alcoholic: p.is_alcoholic,
          attributes: p.attributes,
        }));
        const top = scored[0];
        if (top) {
          matchedCount += 1;
          subtotal += top.p.price * qty;
        }
      }

      if (matchedCount === 0) continue;
      const quote = buildStoreQuote(store, pickup, nowMs);
      carts.push({
        store,
        miles,
        matchedCount,
        grandTotal: estimateLandedTotal(store, subtotal, pickup),
        quote,
        products: productsByKey,
      });
    }

    const sorted = sortRecordsByOption(carts, sort, {
      price: (c) => c.grandTotal,
      eta: (c) => c.store.base_eta_min,
      rating: (c) => c.store.weighted_rating_value,
      miles: (c) => c.miles,
      relevance: (c) => c.matchedCount * 100000 - c.grandTotal,
    });

    sendJson(res, 200, {
      carts: sorted.map((c) => ({
        products: c.products,
        quote: c.quote,
        grand_total: c.grandTotal,
        store: formatStoreSummary(c.store, c.miles, pickup, true, nowMs),
      })),
    });
  }

  function handleInventoryDetails(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const params = req.url.searchParams;
    const menuId = params.get("menu_id");
    const storeId = params.get("store_id");
    if (!menuId && !storeId) {
      sendJson(res, 400, { error: "store_id or menu_id is required" });
      return;
    }
    const store = menuId
      ? state.stores.find((s) => s.menu_id === menuId)
      : state.stores.find((s) => s._id === storeId);
    if (!store || (!store.delivery_enabled && !store.pickup_enabled)) {
      sendJson(res, 406, { error: "Inventory Unavailable" });
      return;
    }
    const pageRaw = parseNumParam(params.get("page"));
    if (pageRaw !== undefined && (!Number.isInteger(pageRaw) || pageRaw < 0)) {
      sendJson(res, 400, { error: "page must be a non-negative integer" });
      return;
    }
    const page = pageRaw ?? 0;
    const subcategoryId = params.get("subcategory_id");
    const pickup = parseBoolParam(params.get("pickup"), false);
    const includeQuote = parseBoolParam(params.get("include_quote"), true);
    const includeCustomizations = parseBoolParam(params.get("include_customizations"), true);
    const availableOnly = parseBoolParam(params.get("available"), true);
    const nowMs = rt.currentNowMs(state);

    let categories = store.categories.map((cat) => ({
      name: cat.name,
      subcategory_id: cat.subcategory_id,
      menu_name: cat.menu_name,
      menu_item_list: cat.menu_item_list
        .filter((item) => (!availableOnly || item.is_available))
        .map((item) => ({
          ...item,
          customizations: includeCustomizations ? item.customizations : [],
        })),
    }));

    if (subcategoryId) {
      categories = categories.filter((c) => c.subcategory_id === subcategoryId);
    }

    const categoriesPerPage = store.type === "grocery" ? 3 : 10;
    const pagedCategories = categories.slice(page * categoriesPerPage, (page + 1) * categoriesPerPage);

    sendJson(res, 200, {
      menu_id: store.menu_id,
      ...(includeQuote ? { quote: buildStoreQuote(store, pickup, nowMs) } : {}),
      categories: pagedCategories,
    });
  }

  function handleProductDetails(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const params = req.url.searchParams;
    const productId = params.get("product_id");
    if (!productId) {
      sendJson(res, 400, { error: "product_id is required" });
      return;
    }
    const found = findProductAcrossStores(state.stores, productId);
    if (!found) {
      sendJson(res, 404, { error: "Product not found", product_id: productId });
      return;
    }
    const pickup = parseBoolParam(params.get("pickup"), false);
    const includeQuote = parseBoolParam(params.get("include_quote"), true);
    const scenarioOos =
      state.scenario.scenario === "out_of_stock" &&
      (!state.scenario.productId || state.scenario.productId === productId);
    const isAvailable = found.product.is_available && !scenarioOos;

    sendJson(res, 200, {
      ...found.product,
      is_available: isAvailable,
      qty_available: isAvailable ? found.product.qty_available : 0,
      store_id: found.store._id,
      menu_id: found.store.menu_id,
      ...(includeQuote ? { quote: buildStoreQuote(found.store, pickup, rt.currentNowMs(state)) } : {}),
    });
  }

  function handleStoreLookup(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): void {
    const idsRaw = req.url.searchParams.get("store_ids") ?? "";
    const ids = idsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0 || ids.length > 50) {
      sendJson(res, 400, { error: "store_ids must contain between 1 and 50 store IDs" });
      return;
    }
    const nowMs = rt.currentNowMs(state);
    const idSet = new Set(ids);
    const stores = state.stores
      .filter((s) => idSet.has(s._id))
      .map((s) => formatStoreSummary(s, 0, false, true, nowMs));
    sendJson(res, 200, { stores });
  }

  function handleCartRoutes(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): boolean {
    if (req.method === "POST" && req.pathname === "/cart/create") {
      const body = asRecord(req.body) ?? {};
      const items = parseOrderItemsInput(body.items);
      const firstItem = items?.[0];
      if (!items || !firstItem) {
        sendJson(res, 400, { error: "Valid non-empty items array is required" });
        return true;
      }
      const first = findProductAcrossStores(state.stores, firstItem.product_id);
      if (!first) {
        sendJson(res, 422, { error: "Unknown product_id", product_id: firstItem.product_id });
        return true;
      }
      const storeProductIds = new Set(allProductsOfStore(first.store).map((p) => p.product_id));
      for (const item of items) {
        if (!storeProductIds.has(item.product_id)) {
          sendJson(res, 422, { error: "All cart items must belong to the same menu", product_id: item.product_id });
          return true;
        }
      }
      state.seq += 1;
      const cartId = `cart-mm-${String(state.seq)}`;
      const nowSec = Math.floor(rt.currentNowMs(state) / 1000);
      state.carts[cartId] = {
        cart_id: cartId,
        store_id: first.store._id,
        menu_id: first.store.menu_id,
        user_id: asString(body.user_id) ?? "guest",
        pickup: body.pickup === true,
        driver_tip_cents: asNumber(body.driver_tip_cents) ?? 0,
        customer_order_id: asString(body.customer_order_id) ?? null,
        user_dropoff_notes: asString(body.user_dropoff_notes) ?? "",
        items: [...items],
        created_at: nowSec,
        updated_at: nowSec,
      };
      sendJson(res, 200, { cart_id: cartId });
      return true;
    }

    if (req.method === "POST" && req.pathname === "/cart/add") {
      const loaded = loadCartAndItems(req, res, state);
      if (!loaded) return true;
      const { cart, items } = loaded;
      const store = state.stores.find((s) => s._id === cart.store_id);
      const validIds = new Set(store ? allProductsOfStore(store).map((p) => p.product_id) : []);
      for (const incoming of items) {
        if (!validIds.has(incoming.product_id)) {
          sendJson(res, 422, { error: "Product does not belong to cart store", product_id: incoming.product_id });
          return true;
        }
        const existingIdx = cart.items.findIndex((entry) => entry.product_id === incoming.product_id);
        const prev = existingIdx >= 0 ? cart.items[existingIdx] : undefined;
        if (prev) {
          cart.items[existingIdx] = {
            ...prev,
            quantity: prev.quantity + incoming.quantity,
            ...(incoming.selected_options ? { selected_options: incoming.selected_options } : {}),
            ...(incoming.notes ? { notes: incoming.notes } : {}),
          };
        } else {
          cart.items.push(incoming);
        }
      }
      cart.updated_at = Math.floor(rt.currentNowMs(state) / 1000);
      sendJson(res, 200, cart);
      return true;
    }

    if (req.method === "POST" && req.pathname === "/cart/remove") {
      const loaded = loadCartAndItems(req, res, state);
      if (!loaded) return true;
      const { cart, items } = loaded;
      for (const removal of items) {
        const idx = cart.items.findIndex((entry) => entry.product_id === removal.product_id);
        const prev = idx >= 0 ? cart.items[idx] : undefined;
        if (prev) {
          const nextQty = prev.quantity - removal.quantity;
          if (nextQty <= 0) cart.items.splice(idx, 1);
          else cart.items[idx] = { ...prev, quantity: nextQty };
        }
      }
      cart.updated_at = Math.floor(rt.currentNowMs(state) / 1000);
      sendJson(res, 200, cart);
      return true;
    }

    if (req.method === "GET" && req.pathname === "/cart/retrieve/v2") {
      const cartId = req.url.searchParams.get("cart_id") ?? "";
      const cart = state.carts[cartId];
      if (!cart) {
        sendJson(res, 404, { error: "Cart not found" });
        return true;
      }
      sendJson(res, 200, cart);
      return true;
    }

    if (req.method === "GET" && req.pathname === "/cart/list/v2") {
      const userId = req.url.searchParams.get("user_id") ?? "";
      const carts = Object.values(state.carts).filter((c) => !userId || c.user_id === userId);
      sendJson(res, 200, { carts });
      return true;
    }

    return false;
  }

  function createOrUpdateUnplacedOrder(
    rt: MealMeRuntime,
    state: MealMeEmulatorState,
    body: Readonly<Record<string, unknown>>,
  ): { readonly ok: true; readonly order: MealMeOrderRecord } | { readonly ok: false; readonly status: number; readonly body: Record<string, unknown> } {
    const customer = validateCustomerFields(body);
    if (!customer.ok) return { ok: false, status: 400, body: { error: customer.error } };

    if (typeof body.pickup !== "boolean") {
      return { ok: false, status: 400, body: { error: "pickup boolean is required" } };
    }
    const pickup = body.pickup;
    const items = parseOrderItemsInput(body.items);
    const firstItem = items?.[0];
    if (!items || !firstItem) return { ok: false, status: 400, body: { error: "Valid non-empty items array is required" } };

    const firstLookup = findProductAcrossStores(state.stores, firstItem.product_id);
    if (!firstLookup) {
      return { ok: false, status: 422, body: { error: "Invalid product_id", product_id: firstItem.product_id } };
    }
    const store = firstLookup.store;
    const storeProductIds = new Set(allProductsOfStore(store).map((p) => p.product_id));
    for (const item of items) {
      if (!storeProductIds.has(item.product_id)) {
        return { ok: false, status: 422, body: { error: "All items must be from the same menu", product_id: item.product_id } };
      }
    }

    if (!store.is_open) return { ok: false, status: 406, body: { error: "This store is closed" } };
    if (pickup ? !store.pickup_enabled : !store.delivery_enabled) {
      return { ok: false, status: 406, body: { error: "Delivery/Pickup is currently unavailable" } };
    }

    const driverTip = asNumber(body.driver_tip_cents);
    const pickupTip = asNumber(body.pickup_tip_cents);
    if ((driverTip !== undefined && driverTip < 0) || (pickupTip !== undefined && pickupTip < 0)) {
      return { ok: false, status: 400, body: { error: "Tip must be non-negative" } };
    }
    if (pickup && driverTip !== undefined && driverTip > 0) {
      return { ok: false, status: 400, body: { error: "driver_tip_cents is only valid for delivery orders" } };
    }
    if (!pickup && pickupTip !== undefined && pickupTip > 0) {
      return { ok: false, status: 400, body: { error: "pickup_tip_cents is only valid for pickup orders" } };
    }
    const tipCents = pickup ? Math.round(pickupTip ?? 0) : Math.round(driverTip ?? 0);

    let deliveryLat: number | null = null;
    let deliveryLon: number | null = null;
    let deliveryAddressText = "";

    if (!pickup) {
      const uLat = asNumber(body.user_latitude);
      const uLon = asNumber(body.user_longitude);
      const streetNum = asString(body.user_street_num);
      const streetName = asString(body.user_street_name);
      const city = asString(body.user_city);
      const st = asString(body.user_state);
      const zip = asString(body.user_zipcode);
      const country = (asString(body.user_country) ?? "").toUpperCase();
      if (
        uLat === undefined ||
        uLon === undefined ||
        !streetNum ||
        !streetName ||
        !city ||
        !st ||
        !zip ||
        (country !== "US" && country !== "CA")
      ) {
        return { ok: false, status: 400, body: { error: "Complete delivery address fields are required for delivery" } };
      }
      const dist = haversineMiles(uLat, uLon, store.address.latitude, store.address.longitude);
      if (dist > store.max_delivery_miles) {
        return { ok: false, status: 406, body: { error: "Delivery address is out of range", miles: dist } };
      }
      deliveryLat = uLat;
      deliveryLon = uLon;
      const apt = asString(body.user_apt_num);
      deliveryAddressText = `${streetNum} ${streetName}${apt ? ` ${apt}` : ""}, ${city}, ${st} ${zip}`;
    }

    const nowMs = rt.currentNowMs(state);
    const scheduledId = asString(body.scheduled_id) ?? null;
    let scheduledSlot: MealMeScheduledTime | null = null;
    let dropoffWindow: { readonly start_time: number; readonly end_time: number } | null = null;

    if (scheduledId) {
      const slots = buildScheduledSlots(store._id, pickup ? 0 : store.delivery_fee_flat, nowMs);
      scheduledSlot = slots.find((s) => s.scheduled_id === scheduledId) ?? null;
      if (!scheduledSlot) {
        return { ok: false, status: 406, body: { error: "Scheduled id is not valid or not available" } };
      }
    } else if (body.dropoff_window !== undefined && body.dropoff_window !== null) {
      if (pickup) {
        return { ok: false, status: 400, body: { error: "dropoff_window is only supported for delivery orders" } };
      }
      const dw = asRecord(body.dropoff_window);
      const startTime = asNumber(dw?.start_time);
      const endTime = asNumber(dw?.end_time);
      if (startTime === undefined || endTime === undefined || endTime < startTime + 1200) {
        return { ok: false, status: 400, body: { error: "dropoff_window end_time must be >= start_time + 1200" } };
      }
      dropoffWindow = { start_time: Math.floor(startTime), end_time: Math.floor(endTime) };
    }

    const unavailable = findUnavailableProducts(state, store, items);
    if (unavailable.length > 0) {
      return { ok: false, status: 420, body: { error: "Product Unavailable", invalid_product_ids: unavailable } };
    }

    const existingOrderId = asString(body.order_id);
    if (existingOrderId) {
      const existing = state.orders[existingOrderId];
      if (!existing) return { ok: false, status: 404, body: { error: "Order not found", order_id: existingOrderId } };
      if (existing.status !== "unplaced") {
        return { ok: false, status: 409, body: { error: "Cannot modify an already placed order", order_id: existingOrderId } };
      }
    }

    const metadata = parseMetadata(body.metadata);
    const promoCode = asString(body.promo_code) ?? metadata["Promo Code"] ?? null;
    const extraMiscFees = parseExtraMiscFees(body);
    const autofill = body.autofill_selected_options === true;

    state.seq += 1;
    const orderId = existingOrderId ?? `mm-ord-${String(state.seq)}`;
    const quoteId = `q-mm-${String(state.seq)}`;
    const quoteRes = buildFinalQuote({
      store,
      quoteId,
      itemsInput: items,
      pickup,
      tipCents,
      scheduledSlot,
      dropoffWindow,
      promoCode,
      extraMiscFees,
      autofill,
      nowMs,
      priceOverrides: {},
    });
    if (!quoteRes.ok) return quoteRes;

    const trackingTemplate = asString(body.tracking_link);
    const trackingLink = trackingTemplate
      ? trackingTemplate.replace("<>", orderId)
      : `https://track.mealme.emu/orders/${orderId}`;

    const record: MealMeOrderRecord = {
      order_id: orderId,
      store_id: store._id,
      menu_id: store.menu_id,
      user_id: customer.userId,
      user_name: customer.userName,
      user_email: customer.userEmail,
      user_phone: customer.userPhone,
      pickup,
      charge_user: body.charge_user !== false,
      payment_method_id: asString(body.payment_method_id) ?? null,
      delivery_latitude: deliveryLat,
      delivery_longitude: deliveryLon,
      delivery_address_text: deliveryAddressText,
      dropoff_notes: asString(body.user_dropoff_notes) ?? "",
      pickup_notes: asString(body.user_pickup_notes) ?? "",
      scheduled_id: scheduledId,
      dropoff_window: dropoffWindow,
      customer_order_id: asString(body.customer_order_id) ?? null,
      metadata,
      tracking_link: trackingLink,
      realtime_tracking_available: !pickup,
      timestamp: Math.floor(nowMs / 1000),
      status: "unplaced",
      stage: "unplaced",
      store_confirmed_timestamp: null,
      eta_timestamp: quoteRes.finalQuote.quote.expected_time_of_arrival,
      is_ready: false,
      total_with_tip: quoteRes.finalQuote.total_with_tip,
      final_quote: quoteRes.finalQuote,
      refunded_amount: 0,
      receipt_url: null,
      pickup_instructions: pickup ? "Pick up inside main entrance at online order shelf." : null,
      pickup_order_number: null,
      promotion: quoteRes.promotion,
      cancelation_reason: null,
      tracking: createEmptyTracking(),
      pending_substitution: null,
      items_input: items,
      tip_cents: tipCents,
      promo_code: promoCode,
      extra_misc_fees: extraMiscFees,
      price_overrides: {},
    };
    state.orders[orderId] = record;
    return { ok: true, order: record };
  }

  function handlePaymentRoutes(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): boolean {
    if (req.method === "POST" && req.pathname === "/payment/create/v2") {
      const body = asRecord(req.body) ?? {};
      const userId = asString(body.user_id) ?? "";
      const userEmail = asString(body.user_email) ?? "";
      const pm = asRecord(body.payment_method);
      const cardNumber = (asString(pm?.card_number) ?? "").replace(/[\s-]/g, "");
      const expMonth = asNumber(pm?.expiration_month);
      const expYear = asNumber(pm?.expiration_year);
      const cvc = asString(pm?.cvc) ?? "";
      if (!/^[A-Za-z0-9]+$/.test(userId) || !userEmail.includes("@")) {
        sendJson(res, 400, { error: "Valid user_id and user_email are required" });
        return true;
      }
      if (!/^\d{13,19}$/.test(cardNumber) || !/^\d{3,4}$/.test(cvc)) {
        sendJson(res, 400, { error: "Invalid card_number or cvc" });
        return true;
      }
      if (expMonth === undefined || expMonth < 1 || expMonth > 12 || expYear === undefined || expYear < 2024) {
        sendJson(res, 400, { error: "Invalid expiration_month or expiration_year" });
        return true;
      }
      state.seq += 1;
      const pmId = `pm_mm_${String(state.seq)}`;
      state.paymentMethods[pmId] = {
        id: pmId,
        user_id: userId,
        user_email: userEmail,
        exp_month: Math.floor(expMonth),
        exp_year: Math.floor(expYear),
        last4: cardNumber.slice(-4),
        network: detectCardNetwork(cardNumber),
      };
      sendJson(res, 200, { status: "success", payment_method_id: pmId });
      return true;
    }

    if (req.method === "GET" && req.pathname === "/payment/list") {
      const userId = req.url.searchParams.get("user_id") ?? "";
      const userEmail = req.url.searchParams.get("user_email") ?? "";
      const list = Object.values(state.paymentMethods)
        .filter((pm) => (!userId || pm.user_id === userId) && (!userEmail || pm.user_email === userEmail))
        .map((pm) => ({
          id: pm.id,
          exp_month: pm.exp_month,
          exp_year: pm.exp_year,
          last4: pm.last4,
          network: pm.network,
        }));
      sendJson(res, 200, { payment_methods: list });
      return true;
    }

    if (req.method === "POST" && req.pathname === "/payment/delete") {
      const body = asRecord(req.body) ?? {};
      const pmId = asString(body.payment_method_id) ?? "";
      const userId = asString(body.user_id) ?? "";
      const existing = state.paymentMethods[pmId];
      if (!existing || (userId && existing.user_id !== userId)) {
        sendJson(res, 404, { error: "Payment method not found" });
        return true;
      }
      delete state.paymentMethods[pmId];
      sendJson(res, 200, { status: "success", deleted: true });
      return true;
    }

    if (req.method === "POST" && req.pathname === "/payment/get_payment_intent") {
      const body = asRecord(req.body) ?? {};
      const existingOrderId = asString(body.order_id);
      let order: MealMeOrderRecord | undefined;
      if (existingOrderId && !body.items) {
        order = state.orders[existingOrderId];
        if (!order) {
          sendJson(res, 404, { error: "Order not found", order_id: existingOrderId });
          return true;
        }
      } else {
        const created = createOrUpdateUnplacedOrder(rt, state, body);
        if (!created.ok) {
          sendJson(res, created.status, created.body);
          return true;
        }
        order = created.order;
      }
      const existingIntent = state.paymentIntents[order.order_id];
      if (existingIntent) {
        sendJson(res, 200, {
          client_secret: existingIntent.client_secret,
          order_id: order.order_id,
          payment_intent_id: existingIntent.payment_intent_id,
          tracking_link: order.tracking_link,
        });
        return true;
      }
      state.seq += 1;
      const intentId = `pi_mm_${String(state.seq)}`;
      const clientSecret = `${intentId}_secret_emu_${String(state.seq)}`;
      state.paymentIntents[order.order_id] = {
        payment_intent_id: intentId,
        client_secret: clientSecret,
        order_id: order.order_id,
      };
      sendJson(res, 200, {
        client_secret: clientSecret,
        order_id: order.order_id,
        payment_intent_id: intentId,
        tracking_link: order.tracking_link,
      });
      return true;
    }

    return false;
  }

  async function handleSupportRoutes(rt: MealMeRuntime, req: ParsedRequest, res: ServerResponse, state: MealMeEmulatorState): Promise<boolean> {
    if (req.method === "POST" && req.pathname === "/customer/service/initiate_chat") {
      const body = asRecord(req.body) ?? {};
      const userId = asString(body.user_id) ?? "";
      const orderId = asString(body.order_id) ?? "";
      const message = asString(body.message) ?? "";
      if (!userId || !orderId || !message) {
        sendJson(res, 400, { error: "user_id, order_id, and message are required" });
        return true;
      }
      const order = state.orders[orderId];
      if (!order) {
        sendJson(res, 404, { error: "Order not found", order_id: orderId });
        return true;
      }
      state.seq += 1;
      const chatId = `chat-mm-${String(state.seq)}`;
      const nowSec = Math.floor(rt.currentNowMs(state) / 1000);
      const messages: MealMeSupportMessage[] = [{ sender: "user", text: message, timestamp: nowSec }];
      const autoRefund = asNumber(body.auto_refund_cents);
      const lower = message.toLowerCase();
      const refundAmount =
        autoRefund !== undefined && autoRefund > 0
          ? Math.min(Math.round(autoRefund), order.total_with_tip)
          : lower.includes("missing") || lower.includes("damaged")
            ? Math.min(order.final_quote.items[0]?.line_total_cents ?? 500, order.total_with_tip)
            : 0;

      if (refundAmount > 0) {
        order.refunded_amount += refundAmount;
        messages.push({
          sender: "support",
          text: `We are sorry about the issue and have issued a refund of ${formatCentsUsd(refundAmount)}.`,
          timestamp: nowSec + 1,
        });
      } else {
        messages.push({
          sender: "support",
          text: "Thank you for contacting MealMe support. A specialist is reviewing your order.",
          timestamp: nowSec + 1,
        });
      }
      state.supportChats[chatId] = { chat_id: chatId, order_id: orderId, user_id: userId, active: true, messages };
      await dispatchWebhook(rt, state, orderId, "chat_initiated", { chat_id: chatId }, req.explicitNamespace);
      if (refundAmount > 0) {
        await dispatchWebhook(rt, state, orderId, "order_refunded", { refund_amount: refundAmount }, req.explicitNamespace);
      }
      sendJson(res, 200, { chat_id: chatId, success: true, ...(refundAmount > 0 ? { refunded_amount: refundAmount } : {}) });
      return true;
    }

    if (req.method === "POST" && req.pathname === "/customer/service/send_message") {
      const body = asRecord(req.body) ?? {};
      const chatId = asString(body.chat_id) ?? "";
      const message = asString(body.message) ?? "";
      const chat = state.supportChats[chatId];
      if (!chat) {
        sendJson(res, 404, { error: "Chat not found" });
        return true;
      }
      if (!chat.active) {
        sendJson(res, 409, { error: "Chat is already closed" });
        return true;
      }
      if (!message) {
        sendJson(res, 400, { error: "message is required" });
        return true;
      }
      chat.messages.push({ sender: "user", text: message, timestamp: Math.floor(rt.currentNowMs(state) / 1000) });
      sendJson(res, 200, { success: true, chat_id: chatId, message_count: chat.messages.length });
      return true;
    }

    if (req.method === "GET" && req.pathname === "/customer/service/read_messages") {
      const chatId = req.url.searchParams.get("chat_id") ?? "";
      const chat = state.supportChats[chatId];
      if (!chat) {
        sendJson(res, 404, { error: "Chat not found" });
        return true;
      }
      sendJson(res, 200, chat);
      return true;
    }

    if (req.method === "POST" && req.pathname === "/customer/service/exit_chat") {
      const body = asRecord(req.body) ?? {};
      const chatId = asString(body.chat_id) ?? "";
      const chat = state.supportChats[chatId];
      if (!chat) {
        sendJson(res, 404, { error: "Chat not found" });
        return true;
      }
      chat.active = false;
      sendJson(res, 200, { success: true, chat_id: chatId });
      return true;
    }

    if (req.method === "GET" && req.pathname === "/customer/service/fetch_chat_ids") {
      const userId = req.url.searchParams.get("user_id") ?? "";
      const chatIds = Object.values(state.supportChats)
        .filter((c) => !userId || c.user_id === userId)
        .map((c) => c.chat_id);
      sendJson(res, 200, { chat_ids: chatIds });
      return true;
    }

    return false;
  }

function handleDiscoveryRoutes(
  rt: MealMeRuntime,
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
): boolean {
  if (req.method === "GET" && req.pathname === "/search/store/v3") {
    handleSearchStores(rt, req, res, state);
    return true;
  }
  if (req.method === "GET" && req.pathname === "/search/product/v4") {
    handleSearchProducts(rt, req, res, state);
    return true;
  }
  if (req.method === "GET" && req.pathname === "/search/cart") {
    handleSearchCart(rt, req, res, state);
    return true;
  }
  if (req.method === "GET" && req.pathname === "/details/inventory/v4") {
    handleInventoryDetails(rt, req, res, state);
    return true;
  }
  if (req.method === "GET" && req.pathname === "/details/product/v2") {
    handleProductDetails(rt, req, res, state);
    return true;
  }
  if (req.method === "GET" && req.pathname === "/utils/store_lookup/v3") {
    handleStoreLookup(rt, req, res, state);
    return true;
  }
  if (req.method === "POST" && req.pathname === "/location/geocode/v2") {
    const body = asRecord(req.body) ?? {};
    const address = asString(body.address) ?? "";
    if (!address.trim()) {
      sendJson(res, 400, { error: "address is required" });
      return true;
    }
    sendJson(res, 200, geocodeAddress(address));
    return true;
  }
  if (req.method === "POST" && req.pathname === "/location/reverse_geocode/v2") {
    const body = asRecord(req.body) ?? {};
    const lat = asNumber(body.latitude);
    const lon = asNumber(body.longitude);
    if (lat === undefined || lon === undefined) {
      sendJson(res, 400, { error: "latitude and longitude are required" });
      return true;
    }
    sendJson(res, 200, reverseGeocodeCoords(lat, lon));
    return true;
  }
  return false;
}

function loadCartAndItems(
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
): { readonly cart: MealMeCartRecord; readonly items: readonly MealMeOrderItemInput[] } | null {
  const body = asRecord(req.body) ?? {};
  const cartId = asString(body.cart_id);
  const cart = cartId ? state.carts[cartId] : undefined;
  if (!cart) {
    sendJson(res, 404, { error: "Cart not found" });
    return null;
  }
  const items = parseOrderItemsInput(body.items);
  if (!items) {
    sendJson(res, 400, { error: "Valid items array is required" });
    return null;
  }
  return { cart, items };
}

function requireOrderFromBody(
  res: ServerResponse,
  state: MealMeEmulatorState,
  body: Readonly<Record<string, unknown>>,
): MealMeOrderRecord | null {
  const orderId = asString(body.order_id) ?? "";
  const order = state.orders[orderId];
  if (!order) {
    sendJson(res, 404, { error: "Order not found", order_id: orderId });
    return null;
  }
  return order;
}

function refreshAndRejectOrder(
  rt: MealMeRuntime,
  res: ServerResponse,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
  extra: Readonly<Record<string, unknown>>,
): void {
  const refreshed = recomputeOrderQuote(rt, state, order);
  if (!refreshed.ok) {
    sendJson(res, refreshed.status, refreshed.body);
    return;
  }
  order.final_quote = refreshed.finalQuote;
  order.total_with_tip = refreshed.finalQuote.total_with_tip;
  order.promotion = refreshed.promotion;
  sendJson(res, 409, { ...extra, order_id: order.order_id, final_quote: refreshed.finalQuote });
}

async function finishPlacementResponse(
  rt: MealMeRuntime,
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
  order: MealMeOrderRecord,
  idem: { readonly key: string | undefined; readonly fingerprint: string },
): Promise<void> {
  const placed = await placeOrderRecord(rt, state, order, req.explicitNamespace);
  if (placed.status === 200) {
    saveIdempotency(state, idem.key, idem.fingerprint, 200, placed.body);
  }
  sendJson(res, placed.status, placed.body);
}

async function handleOrderCoreRoutes(
  rt: MealMeRuntime,
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
): Promise<boolean> {
  if (req.method === "POST" && req.pathname === "/order/order/v4") {
    const body = asRecord(req.body) ?? {};
    const idem = checkIdempotency(req, res, state, "mealme:POST:/order/order/v4", body);
    if (idem.handled) return true;

    if (typeof body.place_order !== "boolean") {
      sendJson(res, 400, { error: "place_order boolean is required" });
      return true;
    }
    const created = createOrUpdateUnplacedOrder(rt, state, body);
    if (!created.ok) {
      sendJson(res, created.status, created.body);
      return true;
    }
    const order = created.order;
    if (!body.place_order) {
      const quoteBody = {
        order_placed: false,
        order_id: order.order_id,
        final_quote: order.final_quote,
      };
      saveIdempotency(state, idem.key, idem.fingerprint, 202, quoteBody);
      sendJson(res, 202, quoteBody);
      return true;
    }
    await finishPlacementResponse(rt, req, res, state, order, idem);
    return true;
  }

  if (req.method === "POST" && req.pathname === "/order/finalize") {
    const body = asRecord(req.body) ?? {};
    const idem = checkIdempotency(req, res, state, "mealme:POST:/order/finalize", body);
    if (idem.handled) return true;

    const order = requireOrderFromBody(res, state, body);
    if (!order) return true;
    if (order.status === "canceled") {
      sendJson(res, 409, { error: "Order has been canceled", order_id: order.order_id });
      return true;
    }
    if (order.status !== "unplaced") {
      const alreadyPlaced = formatPlacedOrderResponse(order);
      saveIdempotency(state, idem.key, idem.fingerprint, 200, alreadyPlaced);
      sendJson(res, 200, alreadyPlaced);
      return true;
    }

    const nowSec = Math.floor(rt.currentNowMs(state) / 1000);
    if (nowSec > order.final_quote.quote_expires_at) {
      refreshAndRejectOrder(rt, res, state, order, { error: "Quote expired", code: "quote_expired" });
      return true;
    }

    if (state.scenario.scenario === "price_drift") {
      const previousTotal = order.final_quote.total_with_tip;
      const targetProductId = state.scenario.productId ?? order.final_quote.items[0]?.product_id;
      const delta = state.scenario.deltaCents ?? 250;
      if (targetProductId) {
        const targetItem = order.final_quote.items.find((i) => i.product_id === targetProductId);
        if (targetItem) {
          order.price_overrides[targetProductId] = targetItem.base_price + delta;
        }
      }
      state.scenario = { scenario: "none" };
      refreshAndRejectOrder(rt, res, state, order, {
        error: "Price changed since quote was created",
        code: "price_drift",
        previous_total_with_tip: previousTotal,
      });
      return true;
    }

    await finishPlacementResponse(rt, req, res, state, order, idem);
    return true;
  }

  return false;
}

async function handleAccountAndExtensionRoutes(
  rt: MealMeRuntime,
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
): Promise<boolean> {
  if (req.method === "GET" && req.pathname === "/account/orders") {
    const params = req.url.searchParams;
    const orderId = params.get("order_id");
    const customerOrderId = params.get("customer_order_id");
    const userId = params.get("user_id");
    const statusCsv = params.get("status");
    const includeCount = parseBoolParam(params.get("include_order_count"), false);
    const page = Math.max(0, Math.floor(parseNumParam(params.get("page")) ?? 0));
    const pageSize = 100;

    let matched: MealMeOrderRecord[];
    if (orderId) {
      const single = state.orders[orderId];
      matched = single ? [single] : [];
    } else {
      const statusFilter = statusCsv
        ? new Set(
            statusCsv
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          )
        : null;
      matched = Object.values(state.orders).filter((o) => {
        if (customerOrderId && o.customer_order_id !== customerOrderId) return false;
        if (userId && o.user_id !== userId) return false;
        if (statusFilter && !statusFilter.has(o.status)) return false;
        return true;
      });
    }
    const paged = matched.slice(page * pageSize, (page + 1) * pageSize);
    sendJson(res, 200, {
      orders: paged.map(toOrderHistoryView),
      ...(includeCount ? { order_count: matched.length } : {}),
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/account/tracking/add_webhook") {
    const body = asRecord(req.body) ?? {};
    const endpoint = asString(body.endpoint) ?? "";
    try {
      const parsed = new URL(endpoint);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        sendJson(res, 400, { error: "Webhook endpoint must be http or https URL" });
        return true;
      }
    } catch {
      sendJson(res, 400, { error: "Invalid webhook endpoint URL" });
      return true;
    }
    state.webhookEndpoint = endpoint;
    if (typeof body.secret === "string") {
      state.webhookSecret = body.secret.trim() || null;
    }
    sendJson(res, 200, { status: `Current tracking webhook attached to account: ${endpoint}` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/order/substitution/respond") {
    const body = asRecord(req.body) ?? {};
    const orderId = asString(body.order_id) ?? "";
    const subId = asString(body.substitution_id) ?? "";
    const action = asString(body.action);
    const order = state.orders[orderId];
    if (!order) {
      sendJson(res, 404, { error: "Order not found", order_id: orderId });
      return true;
    }
    const pending = order.pending_substitution;
    if (!pending || pending.substitution_id !== subId || pending.status !== "pending") {
      sendJson(res, 409, { error: "No matching pending substitution", order_id: orderId });
      return true;
    }
    if (action !== "approve" && action !== "reject" && action !== "refund") {
      sendJson(res, 400, { error: "action must be approve, reject, or refund" });
      return true;
    }

    const prevTotal = order.total_with_tip;
    if (action === "approve") {
      const chosenId = asString(body.replacement_product_id) ?? pending.replacement_product_id;
      const replLookup = findProductAcrossStores(state.stores, chosenId);
      if (!replLookup || replLookup.store._id !== order.store_id) {
        sendJson(res, 422, { error: "Invalid replacement_product_id for store" });
        return true;
      }
      order.items_input = order.items_input.map((item) =>
        item.product_id === pending.original_product_id
          ? { ...item, product_id: chosenId, selected_options: undefined }
          : item,
      );
      pending.status = "approved";
      const refreshed = recomputeOrderQuote(rt, state, order);
      if (refreshed.ok) {
        order.final_quote = refreshed.finalQuote;
        order.total_with_tip = refreshed.finalQuote.total_with_tip;
        order.promotion = refreshed.promotion;
      }
      const refundDelta = Math.max(0, prevTotal - order.total_with_tip);
      if (refundDelta > 0) {
        order.refunded_amount += refundDelta;
        await dispatchWebhook(rt, state, orderId, "order_refunded", { refund_amount: refundDelta }, req.explicitNamespace);
      }
    } else {
      const origItem = order.final_quote.items.find((i) => i.product_id === pending.original_product_id);
      const itemRefund = origItem?.line_total_cents ?? pending.original_price;
      order.items_input = order.items_input.filter((item) => item.product_id !== pending.original_product_id);
      pending.status = action === "reject" ? "rejected" : "refunded";
      order.refunded_amount += itemRefund;
      if (order.items_input.length > 0) {
        const refreshed = recomputeOrderQuote(rt, state, order);
        if (refreshed.ok) {
          order.final_quote = refreshed.finalQuote;
          order.total_with_tip = refreshed.finalQuote.total_with_tip;
          order.promotion = refreshed.promotion;
        }
      } else {
        order.total_with_tip = Math.max(0, order.total_with_tip - itemRefund);
      }
      await dispatchWebhook(rt, state, orderId, "order_refunded", { refund_amount: itemRefund }, req.explicitNamespace);
    }

    sendJson(res, 200, {
      order_id: orderId,
      substitution: pending,
      final_quote: order.final_quote,
      refunded_amount: order.refunded_amount,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/order/cancel") {
    const body = asRecord(req.body) ?? {};
    const order = requireOrderFromBody(res, state, body);
    if (!order) return true;
    const orderId = order.order_id;
    if (order.status !== "unplaced" && order.status !== "awaiting_confirmation") {
      sendJson(res, 409, { error: "Order can no longer be canceled", order_id: orderId, status: order.status });
      return true;
    }
    order.status = "canceled";
    order.stage = "canceled";
    order.cancelation_reason = asString(body.reason) ?? "Customer requested cancellation";
    await dispatchWebhook(
      rt,
      state,
      orderId,
      "order_canceled",
      { cancelation_reason: order.cancelation_reason },
      req.explicitNamespace,
    );
    sendJson(res, 200, {
      order_id: orderId,
      status: order.status,
      cancelation_reason: order.cancelation_reason,
    });
    return true;
  }

  return false;
}

async function handleControlRoutes(
  rt: MealMeRuntime,
  req: ParsedRequest,
  res: ServerResponse,
  state: MealMeEmulatorState,
): Promise<boolean> {
  if (req.method === "POST" && req.pathname === "/__control/set_scenario") {
    const body = asRecord(req.body) ?? {};
    const scenarioName = asString(body.scenario) as MealMeScenarioName | undefined;
    if (!scenarioName || !VALID_SCENARIOS.has(scenarioName)) {
      sendJson(res, 400, { error: "Invalid scenario" });
      return true;
    }
    const productId = asString(body.productId);
    const deltaCents = asNumber(body.deltaCents);
    state.scenario = {
      scenario: scenarioName,
      ...(productId ? { productId } : {}),
      ...(deltaCents !== undefined ? { deltaCents: Math.round(deltaCents) } : {}),
    };
    sendJson(res, 200, { ok: true, scenario: state.scenario });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/advance_clock") {
    const body = asRecord(req.body) ?? {};
    const seconds = asNumber(body.seconds);
    if (seconds === undefined || !Number.isFinite(seconds)) {
      sendJson(res, 400, { error: "seconds number is required" });
      return true;
    }
    state.clockOffsetMs += Math.round(seconds * 1000);
    sendJson(res, 200, { ok: true, now_sec: Math.floor(rt.currentNowMs(state) / 1000) });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/advance_order") {
    const body = asRecord(req.body) ?? {};
    const orderId = asString(body.order_id) ?? asString(body.orderId);
    if (!orderId) {
      sendJson(res, 400, { error: "order_id is required" });
      return true;
    }
    const order = state.orders[orderId];
    if (!order) {
      sendJson(res, 404, { error: "Order not found", order_id: orderId });
      return true;
    }
    if (order.status === "completed" || order.status === "canceled") {
      sendJson(res, 409, { error: "Order is already terminal", order_id: orderId, status: order.status });
      return true;
    }
    const progression = order.pickup ? PICKUP_STAGE_PROGRESSION : DELIVERY_STAGE_PROGRESSION;
    const requested = asString(body.target_stage) as MealMeOrderStage | undefined;
    let nextStage: MealMeOrderStage;
    if (requested) {
      nextStage = requested;
    } else {
      const idx = progression.indexOf(order.stage);
      nextStage = progression[Math.min(idx + 1, progression.length - 1)] ?? "completed";
    }
    const deliveries = await applyOrderStage(
      rt,
      state,
      order,
      nextStage,
      {
        refundCents: asNumber(body.refund_cents),
        cancelReason: asString(body.cancel_reason),
        dropoffPhotoUrl: asString(body.dropoff_photo_url),
      },
      req.explicitNamespace,
    );
    sendJson(res, 200, { ok: true, order: toOrderHistoryView(order), webhooks_dispatched: deliveries.length });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/__control/trigger_substitution") {
    const body = asRecord(req.body) ?? {};
    const orderId = asString(body.order_id) ?? "";
    const origId = asString(body.original_product_id) ?? "";
    const replId = asString(body.replacement_product_id) ?? "";
    const order = state.orders[orderId];
    if (!order) {
      sendJson(res, 404, { error: "Order not found", order_id: orderId });
      return true;
    }
    const origItem = order.final_quote.items.find((i) => i.product_id === origId);
    const replLookup = findProductAcrossStores(state.stores, replId);
    if (!origItem || !replLookup) {
      sendJson(res, 400, { error: "Valid original_product_id (in order) and replacement_product_id are required" });
      return true;
    }
    state.seq += 1;
    const expiresIn = asNumber(body.expires_in_sec) ?? 600;
    const nowSec = Math.floor(rt.currentNowMs(state) / 1000);
    const sub: MealMePendingSubstitution = {
      substitution_id: `sub-mm-${String(state.seq)}`,
      original_product_id: origItem.product_id,
      original_name: origItem.name,
      original_price: origItem.base_price,
      replacement_product_id: replLookup.product.product_id,
      replacement_name: replLookup.product.name,
      replacement_price: replLookup.product.price,
      price_delta_cents: (replLookup.product.price - origItem.base_price) * origItem.quantity,
      expires_at: nowSec + Math.max(60, Math.round(expiresIn)),
      status: "pending",
    };
    order.pending_substitution = sub;
    await dispatchWebhook(rt, state, orderId, "substitution_requested", { substitution: sub }, req.explicitNamespace);
    sendJson(res, 200, { ok: true, order_id: orderId, substitution: sub });
    return true;
  }

  return false;
}

export async function createMealMeEmulator(
  options: MealMeEmulatorOptions = {},
): Promise<RunningEmulator<MealMeEmulatorState>> {
  const requireAuth = options.requireAuth ?? true;
  const expectedApiKey = options.apiKey ?? MEALME_DEFAULT_API_KEY;
  const defaultWebhookSecret = options.webhookSecret ?? MEALME_DEFAULT_WEBHOOK_SECRET;
  const defaultWebhookEndpoint = options.defaultWebhookEndpoint ?? null;
  const baseNowMs = options.nowMs ?? (() => MEALME_DEFAULT_CLOCK_MS);
  const rt: MealMeRuntime = {
    fetchImpl: options.fetchImpl ?? globalThis.fetch,
    currentNowMs: (state: MealMeEmulatorState): number => baseNowMs() + state.clockOffsetMs,
  };

  return createEmulatorServer<MealMeEmulatorState>({
    options,
    createInitial: () => ({
      seq: 0,
      clockOffsetMs: 0,
      stores: createSeedMealMeStores(),
      orders: {},
      carts: {},
      paymentMethods: {},
      paymentIntents: {},
      webhookEndpoint: defaultWebhookEndpoint,
      webhookSecret: defaultWebhookSecret,
      webhooksSent: [],
      supportChats: {},
      scenario: { scenario: "none" },
      byIdempotencyKey: {},
    }),
    onControl: (req, res, ctx) => handleControlRoutes(rt, req, res, ctx.getState()),
    onRequest: async (req, res, ctx) => {
      const state = ctx.getState();

      if (requireAuth) {
        const token = req.headers["id-token"];
        if (typeof token !== "string" || token.trim() !== expectedApiKey) {
          sendJson(res, 401, { error: "Incorrect API key" });
          return;
        }
      }

      if (state.scenario.scenario === "rate_limit") {
        sendJson(res, 429, { error: "10 per 1 second(s)!" });
        return;
      }

      if (handleDiscoveryRoutes(rt, req, res, state)) return;
      if (handleCartRoutes(rt, req, res, state)) return;
      if (handlePaymentRoutes(rt, req, res, state)) return;
      if (await handleSupportRoutes(rt, req, res, state)) return;
      if (await handleOrderCoreRoutes(rt, req, res, state)) return;
      if (await handleAccountAndExtensionRoutes(rt, req, res, state)) return;

      sendJson(res, 404, { error: `Unhandled MealMe route: ${req.method} ${req.pathname}` });
    },
  });
}
