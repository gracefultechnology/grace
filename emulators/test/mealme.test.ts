// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { RunningEmulator } from "vibestack/emulate";
import {
  createMealMeEmulator,
  MEALME_DEFAULT_API_KEY,
  MEALME_DEFAULT_WEBHOOK_SECRET,
  verifyMealMeSignature,
  type MealMeEmulatorState,
  type MealMeFinalQuote,
} from "../index.ts";

interface CapturedWebhook {
  readonly rawBody: string;
  readonly parsed: Record<string, unknown>;
  readonly signature: string;
}

async function startWebhookReceiver(): Promise<{
  readonly url: string;
  readonly received: CapturedWebhook[];
  readonly clear: () => void;
  readonly stop: () => Promise<void>;
}> {
  const received: CapturedWebhook[] = [];
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const sig = typeof req.headers["x-mealme-signature"] === "string" ? req.headers["x-mealme-signature"] : "";
      received.push({
        rawBody,
        parsed: JSON.parse(rawBody) as Record<string, unknown>,
        signature: sig,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}/webhooks/mealme`,
    received,
    clear: () => {
      received.length = 0;
    },
    stop: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const OAKRIDGE_ADDR = {
  user_latitude: 39.1031,
  user_longitude: -84.512,
  user_street_num: "412",
  user_street_name: "Maple Street",
  user_city: "Oakridge",
  user_state: "OH",
  user_zipcode: "45202",
  user_country: "US",
};

const OAKRIDGE_QUERY = new URLSearchParams(
  Object.fromEntries(Object.entries(OAKRIDGE_ADDR).map(([k, v]) => [k, String(v)])),
).toString();

function makeOrderPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    place_order: false,
    pickup: false,
    user_id: "hhGrace1",
    user_name: "Margaret Hill",
    user_email: "margaret@example.invalid",
    user_phone: 15135550199,
    driver_tip_cents: 400,
    charge_user: false,
    items: [
      { product_id: "hillside-milk-2pct", quantity: 1 },
      { product_id: "hillside-eggs-large", quantity: 1 },
      { product_id: "hillside-oats-rolled", quantity: 1 },
    ],
    ...OAKRIDGE_ADDR,
    ...overrides,
  };
}

describe("MealMe v4 local emulator", () => {
  let emu: RunningEmulator<MealMeEmulatorState>;
  let webhookReceiver: Awaited<ReturnType<typeof startWebhookReceiver>>;

  const authHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
    "Id-Token": MEALME_DEFAULT_API_KEY,
    "content-type": "application/json",
    ...extra,
  });

  async function apiJson<T>(
    path: string,
    init: { readonly method?: string; readonly body?: unknown; readonly headers?: Record<string, string> } = {},
  ): Promise<{ readonly status: number; readonly data: T }> {
    const res = await fetch(`${emu.origin}${path}`, {
      method: init.method ?? "GET",
      headers: init.headers ?? authHeaders(),
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    const data = (await res.json()) as T;
    return { status: res.status, data };
  }

  async function setScenario(body: Record<string, unknown>): Promise<void> {
    const res = await fetch(`${emu.origin}/__control/set_scenario`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
  }

  beforeAll(async () => {
    webhookReceiver = await startWebhookReceiver();
    emu = await createMealMeEmulator();
  });

  beforeEach(() => {
    emu.reset();
    webhookReceiver.clear();
  });

  afterAll(async () => {
    await Promise.all([emu.stop(), webhookReceiver.stop()]);
  });

  test("enforces Id-Token authentication and configurable 429 rate-limit simulation", async () => {
    const noKey = await fetch(`${emu.origin}/search/store/v3?latitude=39.1031&longitude=-84.512`);
    expect(noKey.status).toBe(401);
    expect(await noKey.json()).toEqual({ error: "Incorrect API key" });

    const wrongKey = await fetch(`${emu.origin}/search/store/v3?latitude=39.1031&longitude=-84.512`, {
      headers: { "Id-Token": "wrong-key" },
    });
    expect(wrongKey.status).toBe(401);
    expect(await wrongKey.json()).toEqual({ error: "Incorrect API key" });

    await setScenario({ scenario: "rate_limit" });
    const limited = await apiJson<{ readonly error: string }>("/search/store/v3?latitude=39.1031&longitude=-84.512");
    expect(limited.status).toBe(429);
    expect(limited.data).toEqual({ error: "10 per 1 second(s)!" });
  });

  test("discovers stores, products, multi-store carts, inventory, store lookup, and geocoding accurately", async () => {
    const missingAddr = await apiJson<{ readonly error: string }>(
      "/search/store/v3?latitude=39.1031&longitude=-84.512&store_type=grocery&fetch_quotes=true",
    );
    expect(missingAddr.status).toBe(400);

    const groceryStores = await apiJson<{
      readonly stores: readonly {
        readonly _id: string;
        readonly name: string;
        readonly type: string;
        readonly delivery_enabled: boolean;
        readonly pickup_enabled: boolean;
        readonly quotes?: { readonly delivery?: unknown };
        readonly miles: number;
        readonly supports_upc_codes: boolean;
      }[];
    }>(`/search/store/v3?latitude=39.1031&longitude=-84.512&store_type=grocery&fetch_quotes=true&sort=rating&${OAKRIDGE_QUERY}`);
    expect(groceryStores.status).toBe(200);
    expect(groceryStores.data.stores.length).toBe(4);
    const traderJoes = groceryStores.data.stores.find((s) => s._id === "store-traderjoes-1");
    expect(traderJoes).toMatchObject({ name: "Trader Joe's", delivery_enabled: false, pickup_enabled: false });
    const hillside = groceryStores.data.stores.find((s) => s._id === "store-hillside-1");
    expect(hillside?.supports_upc_codes).toBe(true);
    expect(hillside?.quotes?.delivery).toBeDefined();

    const openRestaurants = await apiJson<{ readonly stores: readonly { readonly _id: string; readonly is_open: boolean }[] }>(
      "/search/store/v3?latitude=39.1031&longitude=-84.512&store_type=restaurant&open=true",
    );
    expect(openRestaurants.status).toBe(200);
    expect(openRestaurants.data.stores.length).toBe(2);
    expect(openRestaurants.data.stores.every((s) => s.is_open)).toBe(true);

    const allRestaurants = await apiJson<{ readonly stores: readonly { readonly _id: string }[] }>(
      "/search/store/v3?latitude=39.1031&longitude=-84.512&store_type=restaurant",
    );
    expect(allRestaurants.data.stores.some((s) => s._id === "store-closed-bakery-1")).toBe(true);

    const upcSearch = await apiJson<{
      readonly products: readonly { readonly product_id: string; readonly item_name: string; readonly attributes: readonly string[] }[];
    }>("/search/product/v4?user_latitude=39.1031&user_longitude=-84.512&upc_codes=004122057619&query=ignored");
    expect(upcSearch.status).toBe(200);
    expect(upcSearch.data.products.length).toBeGreaterThanOrEqual(3);
    expect(upcSearch.data.products[0]?.item_name).toContain("Oat Milk");
    expect(upcSearch.data.products[0]?.attributes).toContain("Dairy-Free");

    const cartQuery = encodeURIComponent(JSON.stringify({ "2% Reduced Fat Milk": 1, "Large Grade A Eggs": 1, "Low Sodium Chicken Broth": 1 }));
    const cartCompare = await apiJson<{
      readonly carts: readonly {
        readonly store: { readonly _id: string; readonly name: string };
        readonly grand_total: number;
        readonly products: Record<string, readonly { readonly product_id: string }[]>;
      }[];
    }>(`/search/cart?query=${cartQuery}&user_latitude=39.1031&user_longitude=-84.512&sort=cheapest`);
    expect(cartCompare.status).toBe(200);
    expect(cartCompare.data.carts.length).toBe(3);
    expect(cartCompare.data.carts.some((c) => c.store._id === "store-traderjoes-1")).toBe(false);
    expect(cartCompare.data.carts[0]?.grand_total).toBeLessThanOrEqual(cartCompare.data.carts[1]?.grand_total ?? 0);

    const invPage0 = await apiJson<{
      readonly menu_id: string;
      readonly quote: { readonly time_estimate: { readonly scheduled: readonly { readonly scheduled_id: string }[] } };
      readonly categories: readonly { readonly name: string; readonly menu_item_list: readonly { readonly product_id: string }[] }[];
    }>("/details/inventory/v4?store_id=store-hillside-1&page=0&include_quote=true");
    expect(invPage0.status).toBe(200);
    expect(invPage0.data.categories.length).toBe(3);
    expect(invPage0.data.quote.time_estimate.scheduled.length).toBeGreaterThanOrEqual(3);

    const invPage1 = await apiJson<{ readonly categories: readonly { readonly name: string }[] }>(
      "/details/inventory/v4?store_id=store-hillside-1&page=1",
    );
    expect(invPage1.status).toBe(200);
    expect(invPage1.data.categories.length).toBe(2);

    const tjInv = await apiJson<{ readonly error: string }>("/details/inventory/v4?store_id=store-traderjoes-1&page=0");
    expect(tjInv.status).toBe(406);

    const turkeyDetails = await apiJson<{
      readonly product_id: string;
      readonly should_fetch_customizations: boolean;
      readonly customizations: readonly { readonly charge_threshold: number }[];
      readonly quote: unknown;
    }>("/details/product/v2?product_id=hillside-deli-turkey&include_quote=true");
    expect(turkeyDetails.status).toBe(200);
    expect(turkeyDetails.data.should_fetch_customizations).toBe(true);
    expect(turkeyDetails.data.customizations.length).toBe(2);
    expect(turkeyDetails.data.quote).toBeDefined();

    const lookup = await apiJson<{ readonly stores: readonly { readonly _id: string }[] }>(
      "/utils/store_lookup/v3?store_ids=store-hillside-1,store-safeway-1",
    );
    expect(lookup.status).toBe(200);
    expect(lookup.data.stores.map((s) => s._id).sort()).toEqual(["store-hillside-1", "store-safeway-1"]);

    const geoHome = await apiJson<{ readonly latitude: number; readonly zipcode: string }>("/location/geocode/v2", {
      method: "POST",
      body: { address: "412 Maple Street, Oakridge, OH 45202" },
    });
    expect(geoHome.status).toBe(200);
    expect(geoHome.data.zipcode).toBe("45202");

    const geoFar = await apiJson<{ readonly latitude: number; readonly zipcode: string }>("/location/geocode/v2", {
      method: "POST",
      body: { address: "999 Remote Mountain Rd, Faraway, OH 45999" },
    });
    expect(geoFar.status).toBe(200);
    expect(geoFar.data.zipcode).toBe("45999");

    const revGeo = await apiJson<{ readonly city: string }>("/location/reverse_geocode/v2", {
      method: "POST",
      body: { latitude: 39.1031, longitude: -84.512 },
    });
    expect(revGeo.status).toBe(200);
    expect(revGeo.data.city).toBe("Oakridge");
  });

  test("manages Cart CRUD and enforces same-store menu constraints", async () => {
    const created = await apiJson<{ readonly cart_id: string }>("/cart/create", {
      method: "POST",
      body: {
        user_id: "hhGrace1",
        pickup: false,
        items: [{ product_id: "hillside-milk-2pct", quantity: 1 }],
      },
    });
    expect(created.status).toBe(200);
    const cartId = created.data.cart_id;

    const added = await apiJson<{ readonly items: readonly { readonly product_id: string; readonly quantity: number }[] }>(
      "/cart/add",
      {
        method: "POST",
        body: {
          cart_id: cartId,
          items: [
            { product_id: "hillside-milk-2pct", quantity: 1 },
            { product_id: "hillside-eggs-large", quantity: 2 },
          ],
        },
      },
    );
    expect(added.status).toBe(200);
    expect(added.data.items.find((i) => i.product_id === "hillside-milk-2pct")?.quantity).toBe(2);

    const crossStore = await apiJson<{ readonly error: string }>("/cart/add", {
      method: "POST",
      body: { cart_id: cartId, items: [{ product_id: "safeway-milk-2pct", quantity: 1 }] },
    });
    expect(crossStore.status).toBe(422);

    const removed = await apiJson<{ readonly items: readonly { readonly product_id: string; readonly quantity: number }[] }>(
      "/cart/remove",
      {
        method: "POST",
        body: { cart_id: cartId, items: [{ product_id: "hillside-eggs-large", quantity: 2 }] },
      },
    );
    expect(removed.status).toBe(200);
    expect(removed.data.items.length).toBe(1);

    const retrieved = await apiJson<{ readonly cart_id: string; readonly store_id: string }>(
      `/cart/retrieve/v2?cart_id=${encodeURIComponent(cartId)}`,
    );
    expect(retrieved.status).toBe(200);
    expect(retrieved.data.store_id).toBe("store-hillside-1");

    const listed = await apiJson<{ readonly carts: readonly { readonly cart_id: string }[] }>(
      "/cart/list/v2?user_id=hhGrace1",
    );
    expect(listed.status).toBe(200);
    expect(listed.data.carts.some((c) => c.cart_id === cartId)).toBe(true);
  });

  test("validates order errors (400, 406, 420, 422), charge_threshold pricing, promos, weight buffers, and scheduled windows", async () => {
    const badUser = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ user_id: "bad-id-with-dash" }),
    });
    expect(badUser.status).toBe(400);

    const badWindow = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ dropoff_window: { start_time: 1764003600, end_time: 1764004000 } }),
    });
    expect(badWindow.status).toBe(400);

    const closedStore = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        items: [{ product_id: "sunrise-roast-turkey-plate", quantity: 1 }],
      }),
    });
    expect(closedStore.status).toBe(406);

    const outOfRange = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ user_latitude: 40.5, user_longitude: -82.0 }),
    });
    expect(outOfRange.status).toBe(406);

    const badSchedule = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ scheduled_id: "sched-nonexistent" }),
    });
    expect(badSchedule.status).toBe(406);

    const oosItem = await apiJson<{ readonly error: string; readonly invalid_product_ids: readonly string[] }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        items: [
          { product_id: "hillside-milk-2pct", quantity: 2 },
          { product_id: "hillside-blueberries-seasonal", quantity: 1 },
        ],
      }),
    });
    expect(oosItem.status).toBe(420);
    expect(oosItem.data.invalid_product_ids).toEqual(["hillside-blueberries-seasonal"]);

    const missingCust = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        items: [{ product_id: "hillside-deli-turkey", quantity: 1 }],
      }),
    });
    expect(missingCust.status).toBe(422);

    const badOption = await apiJson<{ readonly invalid_option_ids: readonly string[] }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        items: [
          {
            product_id: "hillside-deli-turkey",
            quantity: 1,
            selected_options: [{ option_id: "nonexistent-opt", quantity: 1 }],
          },
        ],
      }),
    });
    expect(badOption.status).toBe(422);
    expect(badOption.data.invalid_option_ids).toEqual(["nonexistent-opt"]);

    const belowMin = await apiJson<{ readonly order_minimum: number }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        items: [{ product_id: "hillside-milk-2pct", quantity: 1 }],
      }),
    });
    expect(belowMin.status).toBe(422);
    expect(belowMin.data.order_minimum).toBe(1000);

    const quoteRes = await apiJson<{
      readonly order_placed: boolean;
      readonly order_id: string;
      readonly final_quote: MealMeFinalQuote;
    }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({
        scheduled_id: "sched-store-hillside-1-slot-1",
        promo_code: "SAVE5",
        items: [
          {
            product_id: "hillside-deli-turkey",
            quantity: 1,
            selected_options: [
              { option_id: "hillside-opt-slice-thin", quantity: 1 },
              { option_id: "hillside-opt-addon-mustard", quantity: 1 },
              { option_id: "hillside-opt-addon-pickle", quantity: 1 },
            ],
          },
          { product_id: "hillside-apples-honeycrisp", quantity: 1 },
        ],
      }),
    });
    expect(quoteRes.status).toBe(202);
    expect(quoteRes.data.order_placed).toBe(false);
    const turkeyQuoted = quoteRes.data.final_quote.items.find((i) => i.product_id === "hillside-deli-turkey");
    expect(turkeyQuoted?.options_price).toBe(100);
    expect(quoteRes.data.final_quote.est_weight_buffer_cents).toBeGreaterThan(0);
    expect(quoteRes.data.final_quote.quote.scheduled).toBe(true);
    expect(quoteRes.data.final_quote.misc_fees.some((f) => f.name === "Promo SAVE5" && f.amount_cents === -500)).toBe(true);

    const updatedInPlace = await apiJson<{ readonly order_id: string; readonly final_quote: MealMeFinalQuote }>(
      "/order/order/v4",
      {
        method: "POST",
        body: makeOrderPayload({
          order_id: quoteRes.data.order_id,
          promo_code: "FREEDELIV",
          items: [
            { product_id: "hillside-milk-2pct", quantity: 2 },
            { product_id: "hillside-eggs-large", quantity: 2 },
          ],
        }),
      },
    );
    expect(updatedInPlace.status).toBe(202);
    expect(updatedInPlace.data.order_id).toBe(quoteRes.data.order_id);
    expect(updatedInPlace.data.final_quote.misc_fees.some((f) => f.name === "Promo FREEDELIV")).toBe(true);
  });

  test("handles vaulted payments, PaymentIntents, idempotency, quote expiry, price drift, timeout reconciliation, and webhooks", async () => {
    const attachWh = await apiJson<{ readonly status: string }>("/account/tracking/add_webhook", {
      method: "POST",
      body: { endpoint: webhookReceiver.url },
    });
    expect(attachWh.status).toBe(200);
    expect(attachWh.data.status).toContain(webhookReceiver.url);

    const pmCreate = await apiJson<{ readonly payment_method_id: string }>("/payment/create/v2", {
      method: "POST",
      body: {
        user_id: "hhGrace1",
        user_email: "margaret@example.invalid",
        payment_method: { card_number: "4242424242424242", expiration_month: 12, expiration_year: 2028, cvc: "123" },
      },
    });
    expect(pmCreate.status).toBe(200);
    const pmId = pmCreate.data.payment_method_id;

    const pmList = await apiJson<{ readonly payment_methods: readonly Record<string, unknown>[] }>(
      "/payment/list?user_id=hhGrace1",
    );
    expect(pmList.data.payment_methods[0]).toEqual({
      id: pmId,
      exp_month: 12,
      exp_year: 2028,
      last4: "4242",
      network: "visa",
    });
    expect("card_number" in (pmList.data.payment_methods[0] ?? {})).toBe(false);

    const piRes = await apiJson<{ readonly client_secret: string; readonly order_id: string; readonly payment_intent_id: string }>(
      "/payment/get_payment_intent",
      {
        method: "POST",
        body: makeOrderPayload({ charge_user: true, payment_method_id: pmId, customer_order_id: "grace-ord-101" }),
      },
    );
    expect(piRes.status).toBe(200);
    expect(piRes.data.client_secret).toContain(piRes.data.payment_intent_id);

    await setScenario({ scenario: "payment_declined" });
    const declined = await apiJson<{ readonly error: string }>("/order/finalize", {
      method: "POST",
      body: { order_id: piRes.data.order_id },
    });
    expect(declined.status).toBe(402);

    await setScenario({ scenario: "price_drift", productId: "hillside-milk-2pct", deltaCents: 300 });
    const drifted = await apiJson<{
      readonly code: string;
      readonly previous_total_with_tip: number;
      readonly final_quote: MealMeFinalQuote;
    }>("/order/finalize", {
      method: "POST",
      body: { order_id: piRes.data.order_id },
    });
    expect(drifted.status).toBe(409);
    expect(drifted.data.code).toBe("price_drift");
    expect(drifted.data.final_quote.total_with_tip).toBeGreaterThan(drifted.data.previous_total_with_tip);

    await fetch(`${emu.origin}/__control/advance_clock`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ seconds: 601 }),
    });
    const expired = await apiJson<{ readonly code: string; readonly final_quote: MealMeFinalQuote }>("/order/finalize", {
      method: "POST",
      body: { order_id: piRes.data.order_id },
    });
    expect(expired.status).toBe(409);
    expect(expired.data.code).toBe("quote_expired");

    const finalized = await apiJson<{ readonly order_placed: boolean; readonly order_id: string; readonly is_sandbox: boolean }>(
      "/order/finalize",
      {
        method: "POST",
        headers: authHeaders({ "Idempotency-Key": "idem-fin-1" }),
        body: { order_id: piRes.data.order_id },
      },
    );
    expect(finalized.status).toBe(200);
    expect(finalized.data.order_placed).toBe(true);
    expect(finalized.data.is_sandbox).toBe(true);

    const idemConflict = await apiJson<{ readonly error: string }>("/order/finalize", {
      method: "POST",
      headers: authHeaders({ "Idempotency-Key": "idem-fin-1" }),
      body: { order_id: "different-order" },
    });
    expect(idemConflict.status).toBe(409);

    const webhookCountAfterFirst = webhookReceiver.received.length;
    expect(webhookCountAfterFirst).toBe(1);
    const firstWh = webhookReceiver.received[0];
    expect(firstWh?.parsed.event).toBe("order_accepted");
    expect(verifyMealMeSignature(firstWh?.rawBody ?? "", firstWh?.signature ?? "", MEALME_DEFAULT_WEBHOOK_SECRET)).toBe(true);

    const reFinalize = await apiJson<{ readonly order_placed: boolean }>("/order/finalize", {
      method: "POST",
      body: { order_id: piRes.data.order_id },
    });
    expect(reFinalize.status).toBe(200);
    expect(webhookReceiver.received.length).toBe(webhookCountAfterFirst);

    const delPm = await apiJson<{ readonly deleted: boolean }>("/payment/delete", {
      method: "POST",
      body: { user_id: "hhGrace1", payment_method_id: pmId },
    });
    expect(delPm.status).toBe(200);
    expect(delPm.data.deleted).toBe(true);

    await setScenario({ scenario: "slow_timeout_uncertain" });
    const timedOut = await apiJson<{ readonly error: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ place_order: true, customer_order_id: "grace-uncertain-202" }),
    });
    expect(timedOut.status).toBe(504);

    await setScenario({ scenario: "none" });
    const reconciled = await apiJson<{
      readonly orders: readonly { readonly status: string; readonly customer_order_id: string }[];
    }>("/account/orders?customer_order_id=grace-uncertain-202");
    expect(reconciled.status).toBe(200);
    expect(reconciled.data.orders.length).toBe(1);
    expect(reconciled.data.orders[0]?.status).toBe("awaiting_confirmation");
  });

  test("drives full delivery progression, duplicate webhooks, live substitutions, cancellation cutoff, and support chat refunds", async () => {
    await apiJson("/account/tracking/add_webhook", {
      method: "POST",
      body: { endpoint: webhookReceiver.url },
    });

    const placed = await apiJson<{ readonly order_id: string; readonly final_quote: MealMeFinalQuote }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ place_order: true, customer_order_id: "grace-lifecycle-1" }),
    });
    expect(placed.status).toBe(200);
    const orderId = placed.data.order_id;

    const subTriggered = await fetch(`${emu.origin}/__control/trigger_substitution`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        order_id: orderId,
        original_product_id: "hillside-milk-2pct",
        replacement_product_id: "hillside-milk-oat",
      }),
    });
    expect(subTriggered.status).toBe(200);
    const subJson = (await subTriggered.json()) as { readonly substitution: { readonly substitution_id: string } };
    expect(webhookReceiver.received.some((w) => w.parsed.event === "substitution_requested")).toBe(true);

    const subApproved = await apiJson<{
      readonly substitution: { readonly status: string };
      readonly final_quote: MealMeFinalQuote;
    }>("/order/substitution/respond", {
      method: "POST",
      body: {
        order_id: orderId,
        substitution_id: subJson.substitution.substitution_id,
        action: "approve",
      },
    });
    expect(subApproved.status).toBe(200);
    expect(subApproved.data.substitution.status).toBe("approved");
    expect(subApproved.data.final_quote.items.some((i) => i.product_id === "hillside-milk-oat")).toBe(true);

    await setScenario({ scenario: "duplicate_webhook" });
    const stages = [
      "store_confirmed",
      "shopping",
      "driver_assigned",
      "delivery_3_minutes_away",
      "driver_arrived",
      "completed",
    ] as const;
    for (const stage of stages) {
      const adv = await fetch(`${emu.origin}/__control/advance_order`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          order_id: orderId,
          target_stage: stage,
          ...(stage === "completed" ? { refund_cents: 120, dropoff_photo_url: "https://cdn.mealme.emu/porch.jpg" } : {}),
        }),
      });
      expect(adv.status).toBe(200);
      if (stage === "store_confirmed") {
        const lateCancel = await apiJson<{ readonly error: string }>("/order/cancel", {
          method: "POST",
          body: { order_id: orderId },
        });
        expect(lateCancel.status).toBe(409);
      }
    }

    const storeConfirmedCount = webhookReceiver.received.filter((w) => w.parsed.event === "store_confirmed").length;
    expect(storeConfirmedCount).toBe(2);

    const history = await apiJson<{
      readonly orders: readonly {
        readonly status: string;
        readonly refunded_amount: number;
        readonly tracking: { readonly driver_name: string; readonly dropoff_photo_url: string };
      }[];
    }>(`/account/orders?order_id=${encodeURIComponent(orderId)}`);
    expect(history.data.orders[0]).toMatchObject({
      status: "completed",
      refunded_amount: 120,
      tracking: {
        driver_name: "Elena Morales",
        dropoff_photo_url: "https://cdn.mealme.emu/porch.jpg",
      },
    });

    await setScenario({ scenario: "none" });
    const chatInit = await apiJson<{ readonly chat_id: string; readonly refunded_amount: number }>(
      "/customer/service/initiate_chat",
      {
        method: "POST",
        body: { user_id: "hhGrace1", order_id: orderId, message: "The eggs arrived damaged." },
      },
    );
    expect(chatInit.status).toBe(200);
    expect(chatInit.data.refunded_amount).toBeGreaterThan(0);

    await apiJson("/customer/service/send_message", {
      method: "POST",
      body: { chat_id: chatInit.data.chat_id, user_id: "hhGrace1", message: "Thank you for refunding that!" },
    });
    const chatRead = await apiJson<{ readonly messages: readonly unknown[]; readonly active: boolean }>(
      `/customer/service/read_messages?chat_id=${encodeURIComponent(chatInit.data.chat_id)}`,
    );
    expect(chatRead.data.messages.length).toBe(3);
    expect(chatRead.data.active).toBe(true);

    await apiJson("/customer/service/exit_chat", { method: "POST", body: { chat_id: chatInit.data.chat_id } });
    const chatIds = await apiJson<{ readonly chat_ids: readonly string[] }>(
      "/customer/service/fetch_chat_ids?user_id=hhGrace1",
    );
    expect(chatIds.data.chat_ids).toContain(chatInit.data.chat_id);

    const cancelable = await apiJson<{ readonly order_id: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ place_order: true, customer_order_id: "grace-cancel-1" }),
    });
    const canceled = await apiJson<{ readonly status: string }>("/order/cancel", {
      method: "POST",
      body: { order_id: cancelable.data.order_id, reason: "Changed mind" },
    });
    expect(canceled.status).toBe(200);
    expect(canceled.data.status).toBe("canceled");

    const stateRes = await fetch(`${emu.origin}/__control/state`);
    expect(stateRes.status).toBe(200);
    const stateJson = (await stateRes.json()) as {
      readonly ok: boolean;
      readonly state: { readonly orders: Record<string, unknown>; readonly webhooksSent: readonly unknown[] };
    };
    expect(stateJson.ok).toBe(true);
    expect(Object.keys(stateJson.state.orders).length).toBe(2);
    expect(stateJson.state.webhooksSent.length).toBeGreaterThan(5);

    const resetRes = await fetch(`${emu.origin}/__control/reset`, { method: "POST" });
    expect(resetRes.status).toBe(200);
    const afterReset = (await (await fetch(`${emu.origin}/__control/state`)).json()) as {
      readonly state: { readonly orders: Record<string, unknown> };
    };
    expect(Object.keys(afterReset.state.orders).length).toBe(0);
  });

  test("handles substitution rejection refund and store_cancelled scenario", async () => {
    await apiJson("/account/tracking/add_webhook", {
      method: "POST",
      body: { endpoint: webhookReceiver.url },
    });

    const placed = await apiJson<{ readonly order_id: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ place_order: true }),
    });
    const subRes = (await (
      await fetch(`${emu.origin}/__control/trigger_substitution`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          order_id: placed.data.order_id,
          original_product_id: "hillside-milk-2pct",
          replacement_product_id: "hillside-milk-whole",
        }),
      })
    ).json()) as { readonly substitution: { readonly substitution_id: string } };

    const rejected = await apiJson<{ readonly substitution: { readonly status: string }; readonly refunded_amount: number }>(
      "/order/substitution/respond",
      {
        method: "POST",
        body: {
          order_id: placed.data.order_id,
          substitution_id: subRes.substitution.substitution_id,
          action: "refund",
        },
      },
    );
    expect(rejected.status).toBe(200);
    expect(rejected.data.substitution.status).toBe("refunded");
    expect(rejected.data.refunded_amount).toBe(429);

    await setScenario({ scenario: "store_cancelled" });
    const storeCancelOrder = await apiJson<{ readonly order_id: string }>("/order/order/v4", {
      method: "POST",
      body: makeOrderPayload({ place_order: true }),
    });
    expect(storeCancelOrder.status).toBe(200);
    const fetched = await apiJson<{ readonly orders: readonly { readonly status: string; readonly cancelation_reason: string }[] }>(
      `/account/orders?order_id=${encodeURIComponent(storeCancelOrder.data.order_id)}`,
    );
    expect(fetched.data.orders[0]?.status).toBe("canceled");
    expect(fetched.data.orders[0]?.cancelation_reason).toContain("Store unable");
  });
});
