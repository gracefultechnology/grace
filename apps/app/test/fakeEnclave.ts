// spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"; spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/benefits.md, "Story: Find help I may qualify for"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"
import { createEnclaveClient, type EnclaveFetcher } from "../src/enclaveClient.vibe";

export type FakeEnclaveRequest = {
  readonly path: string;
  readonly method: string;
  readonly body: string;
  readonly authorization: string | null;
};

export type FakeEnclaveGrocerySubmitMode = "placed" | "uncertain" | "quoteDrifted" | "paymentDeclined" | "storeRejected";

export type FakeEnclaveOptions = {
  readonly sessionToken?: string;
  readonly grocerySubmitMode?: FakeEnclaveGrocerySubmitMode;
  readonly initialOrderRevision?: number;
};

const SEED_SLOTS = [
  { scheduled_id: "slot-10am-11am", minimum: 600, maximum: 660, delivery_fee: 299, label: "10:00 AM – 11:00 AM" },
  { scheduled_id: "slot-2pm-3pm", minimum: 840, maximum: 900, delivery_fee: 399, label: "2:00 PM – 3:00 PM" },
  { scheduled_id: "slot-5pm-6pm", minimum: 1020, maximum: 1080, delivery_fee: 199, label: "5:00 PM – 6:00 PM" },
];

const SEED_STORES = [
  {
    _id: "store-safeway-1",
    menu_id: "menu-safeway-1",
    name: "Safeway",
    type: "grocery",
    is_open: true,
    delivery_enabled: true,
    pickup_enabled: true,
    miles: 1.4,
    weighted_rating_value: 4.7,
    estimated_delivery_fee_cents: 399,
    estimated_time_min: 35,
    estimated_time_max: 50,
    quotes: { delivery: { order_minimum: 1500, delivery_fee: { delivery_fee_flat: 399 }, time_estimate: { minimum: 35, maximum: 50, scheduled: SEED_SLOTS } } },
  },
  {
    _id: "store-hillside-1",
    menu_id: "menu-hillside-1",
    name: "Hillside Neighborhood Market",
    type: "grocery",
    is_open: true,
    delivery_enabled: true,
    pickup_enabled: true,
    miles: 0.9,
    weighted_rating_value: 4.8,
    estimated_delivery_fee_cents: 299,
    estimated_time_min: 25,
    estimated_time_max: 40,
    quotes: { delivery: { order_minimum: 1200, delivery_fee: { delivery_fee_flat: 299 }, time_estimate: { minimum: 25, maximum: 40, scheduled: SEED_SLOTS } } },
  },
  {
    _id: "store-wholefoods-1",
    menu_id: "menu-wholefoods-1",
    name: "Whole Foods Market",
    type: "grocery",
    is_open: true,
    delivery_enabled: true,
    pickup_enabled: true,
    miles: 2.3,
    weighted_rating_value: 4.6,
    estimated_delivery_fee_cents: 499,
    estimated_time_min: 45,
    estimated_time_max: 60,
    quotes: { delivery: { order_minimum: 2000, delivery_fee: { delivery_fee_flat: 499 }, time_estimate: { minimum: 45, maximum: 60, scheduled: SEED_SLOTS } } },
  },
  {
    _id: "store-traderjoes-1",
    menu_id: "menu-traderjoes-1",
    name: "Trader Joe's",
    type: "grocery",
    is_open: true,
    delivery_enabled: false,
    pickup_enabled: false,
    miles: 1.9,
    weighted_rating_value: 4.9,
    estimated_delivery_fee_cents: 0,
    estimated_time_min: 0,
    estimated_time_max: 0,
  },
  {
    _id: "store-homestead-1",
    menu_id: "menu-homestead-1",
    name: "Homestead Kitchen & Soup",
    type: "restaurant",
    is_open: true,
    delivery_enabled: true,
    pickup_enabled: true,
    miles: 1.1,
    weighted_rating_value: 4.8,
    estimated_delivery_fee_cents: 299,
    estimated_time_min: 25,
    estimated_time_max: 35,
    quotes: { delivery: { order_minimum: 1200, delivery_fee: { delivery_fee_flat: 299 }, time_estimate: { minimum: 25, maximum: 35, scheduled: SEED_SLOTS } } },
  },
];

type FakeProduct = {
  readonly product_id: string;
  readonly name: string;
  readonly price: number;
  readonly original_price: number | null;
  readonly unit_size: number;
  readonly unit_of_measurement: string;
  readonly description: string;
  readonly attributes: readonly string[];
  readonly is_alcoholic: boolean;
  readonly is_weighted: boolean;
  readonly is_available: boolean;
  readonly max_qty: number;
  readonly category: string;
  readonly subcategory_id: string;
  readonly customizations: readonly Record<string, unknown>[];
};

type FakeCategory = {
  readonly name: string;
  readonly subcategory_id: string;
  readonly menu_name: string;
  readonly menu_item_list: readonly FakeProduct[];
};

function groceryCategoriesFor(prefix: string, bumpCents = 0): readonly FakeCategory[] {
  return [
    {
      name: "Dairy & Eggs",
      subcategory_id: `${prefix}-cat-dairy`,
      menu_name: "Grocery",
      menu_item_list: [
        {
          product_id: `${prefix}-milk-2pct`,
          name: "2% Reduced Fat Milk",
          price: 379 + bumpCents,
          original_price: 429 + bumpCents,
          unit_size: 64,
          unit_of_measurement: "oz",
          description: "Half gallon reduced fat milk",
          attributes: ["Vitamin D"],
          is_alcoholic: false,
          is_weighted: false,
          is_available: true,
          max_qty: 6,
          category: "Dairy & Eggs",
          subcategory_id: `${prefix}-cat-dairy`,
          customizations: [],
        },
        {
          product_id: `${prefix}-oat-milk`,
          name: "Original Oat Milk",
          price: 449 + bumpCents,
          original_price: null,
          unit_size: 64,
          unit_of_measurement: "oz",
          description: "Creamy dairy-free oat milk",
          attributes: ["Dairy-Free", "Lactose-Free", "Vegan"],
          is_alcoholic: false,
          is_weighted: false,
          is_available: true,
          max_qty: 6,
          category: "Dairy & Eggs",
          subcategory_id: `${prefix}-cat-dairy`,
          customizations: [],
        },
        {
          product_id: `${prefix}-eggs-dozen`,
          name: "Large Grade A Eggs",
          price: 469 + bumpCents,
          original_price: null,
          unit_size: 12,
          unit_of_measurement: "ct",
          description: "Pasture-raised dozen eggs",
          attributes: [],
          is_alcoholic: false,
          is_weighted: false,
          is_available: true,
          max_qty: 4,
          category: "Dairy & Eggs",
          subcategory_id: `${prefix}-cat-dairy`,
          customizations: [],
        },
      ],
    },
    {
      name: "Produce",
      subcategory_id: `${prefix}-cat-produce`,
      menu_name: "Grocery",
      menu_item_list: [
        {
          product_id: `${prefix}-bananas`,
          name: "Fresh Yellow Bananas",
          price: 219 + bumpCents,
          original_price: null,
          unit_size: 2,
          unit_of_measurement: "lb",
          description: "Sweet fresh bunch",
          attributes: ["Vegan"],
          is_alcoholic: false,
          is_weighted: true,
          is_available: true,
          max_qty: 5,
          category: "Produce",
          subcategory_id: `${prefix}-cat-produce`,
          customizations: [
            {
              customization_id: `${prefix}-cust-ripeness`,
              name: "Ripeness Preference",
              min_choice_options: 1,
              max_choice_options: 1,
              charge_threshold: 0,
              options: [
                { option_id: `${prefix}-opt-ripe-yellow`, name: "Yellow & Ready to Eat", price: 0, default_qty: 1, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 0, is_available: true },
                { option_id: `${prefix}-opt-ripe-green`, name: "Slightly Green (Lasts Longer)", price: 0, default_qty: 0, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 0, is_available: true },
                { option_id: `${prefix}-opt-ripe-organic`, name: "Organic Upgrade", price: 60, default_qty: 0, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 0, is_available: true },
              ],
            },
          ],
        },
        {
          product_id: `${prefix}-blueberries-oos`,
          name: "Seasonal Heirloom Blueberries",
          price: 599 + bumpCents,
          original_price: null,
          unit_size: 12,
          unit_of_measurement: "oz",
          description: "Currently out of stock",
          attributes: ["Vegan"],
          is_alcoholic: false,
          is_weighted: false,
          is_available: false,
          max_qty: 4,
          category: "Produce",
          subcategory_id: `${prefix}-cat-produce`,
          customizations: [],
        },
      ],
    },
    {
      name: "Deli & Meat",
      subcategory_id: `${prefix}-cat-deli`,
      menu_name: "Grocery",
      menu_item_list: [
        {
          product_id: `${prefix}-turkey-deli`,
          name: "Oven-Roasted Turkey Breast",
          price: 899 + bumpCents,
          original_price: null,
          unit_size: 1,
          unit_of_measurement: "lb",
          description: "Freshly sliced to order",
          attributes: ["Low-Sodium"],
          is_alcoholic: false,
          is_weighted: true,
          is_available: true,
          max_qty: 4,
          category: "Deli & Meat",
          subcategory_id: `${prefix}-cat-deli`,
          customizations: [
            {
              customization_id: `${prefix}-cust-slice`,
              name: "Deli Slice Thickness",
              min_choice_options: 1,
              max_choice_options: 1,
              charge_threshold: 0,
              options: [
                { option_id: `${prefix}-opt-slice-thin`, name: "Thin Sliced", price: 0, default_qty: 1, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 0, is_available: true },
                { option_id: `${prefix}-opt-slice-thick`, name: "Sandwich Cut", price: 0, default_qty: 0, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 0, is_available: true },
              ],
            },
            {
              customization_id: `${prefix}-cust-extras`,
              name: "Deli Extras (1 Included Free)",
              min_choice_options: 0,
              max_choice_options: 3,
              charge_threshold: 1,
              options: [
                { option_id: `${prefix}-opt-mustard`, name: "Honey Mustard Packet", price: 75, default_qty: 0, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 1, is_available: true },
                { option_id: `${prefix}-opt-cheese`, name: "Sliced Swiss Cheese", price: 150, default_qty: 0, min_qty: 0, max_qty: 1, is_required: false, charge_threshold: 1, is_available: true },
              ],
            },
          ],
        },
      ],
    },
    {
      name: "Bakery & Pantry",
      subcategory_id: `${prefix}-cat-pantry`,
      menu_name: "Grocery",
      menu_item_list: [
        {
          product_id: `${prefix}-sourdough`,
          name: "Artisan Sourdough Bread",
          price: 549 + bumpCents,
          original_price: null,
          unit_size: 24,
          unit_of_measurement: "oz",
          description: "Fresh baked loaf",
          attributes: [],
          is_alcoholic: false,
          is_weighted: false,
          is_available: true,
          max_qty: 4,
          category: "Bakery & Pantry",
          subcategory_id: `${prefix}-cat-pantry`,
          customizations: [],
        },
        {
          product_id: `${prefix}-broth`,
          name: "Low Sodium Chicken Broth",
          price: 349 + bumpCents,
          original_price: null,
          unit_size: 32,
          unit_of_measurement: "oz",
          description: "Rich low-sodium broth",
          attributes: ["Low-Sodium"],
          is_alcoholic: false,
          is_weighted: false,
          is_available: true,
          max_qty: 6,
          category: "Bakery & Pantry",
          subcategory_id: `${prefix}-cat-pantry`,
          customizations: [],
        },
      ],
    },
    {
      name: "Beverages & Alcohol",
      subcategory_id: `${prefix}-cat-beverages`,
      menu_name: "Grocery",
      menu_item_list: [
        {
          product_id: `${prefix}-wine`,
          name: "Valley Reserve Chardonnay Wine",
          price: 1899 + bumpCents,
          original_price: null,
          unit_size: 750,
          unit_of_measurement: "ml",
          description: "Age-restricted beverage",
          attributes: [],
          is_alcoholic: true,
          is_weighted: false,
          is_available: true,
          max_qty: 2,
          category: "Beverages & Alcohol",
          subcategory_id: `${prefix}-cat-beverages`,
          customizations: [],
        },
      ],
    },
  ];
}

const RESTAURANT_CATEGORIES: readonly FakeCategory[] = [
  {
    name: "Soups & Comfort",
    subcategory_id: "homestead-cat-soups",
    menu_name: "All Day",
    menu_item_list: [
      {
        product_id: "homestead-chicken-soup",
        name: "Homestyle Chicken Noodle Soup",
        price: 1199,
        original_price: null,
        unit_size: 16,
        unit_of_measurement: "oz",
        description: "Slow-simmered soup with egg noodles",
        attributes: ["Low-Sodium"],
        is_alcoholic: false,
        is_weighted: false,
        is_available: true,
        max_qty: 4,
        category: "Soups & Comfort",
        subcategory_id: "homestead-cat-soups",
        customizations: [],
      },
    ],
  },
];

export function fakeEnclave(
  answer: (request: FakeEnclaveRequest, count: number) => number | Promise<number> = () => 200,
  options: FakeEnclaveOptions = {},
) {
  const str = (value: unknown, fallback: string) => (typeof value === "string" && value !== "" ? value : fallback);
  const requests: FakeEnclaveRequest[] = [];
  let auditSeq = 0;
  let submitMode: FakeEnclaveGrocerySubmitMode = options.grocerySubmitMode ?? "placed";
  const orderRevisions = new Map<string, number>();
  const orderQuoteHashes = new Map<string, string>();
  const paymentMethods = [
    { id: "pm_visa_4242", brand: "Visa", last4: "4242", expMonth: 12, expYear: 2028, isDefault: true },
  ];

  const fetcher: EnclaveFetcher = async (input, init) => {
    const rawUrl = String(input instanceof Request ? input.url : input);
    const parsed = URL.parse(rawUrl);
    const path = parsed?.pathname ?? rawUrl;
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string"
      ? init.body
      : init?.body instanceof Uint8Array
        ? new TextDecoder().decode(init.body)
        : "";
    const headers = new Headers(init?.headers);
    const authorization = headers.get("Authorization");
    const entry: FakeEnclaveRequest = { path, method, body, authorization };
    const count = requests.push(entry);
    const status = await answer(entry, count);
    if (status < 200 || status >= 300) {
      return Response.json({ error: "enclave_refused" }, { status });
    }
    if (path === "/api/product/enclave/health") {
      return Response.json(
        { status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" },
        { status },
      );
    }
    if (path === "/api/product/enclave/audit") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: "household-1", auditSeq }, { status });
    }
    if (path === "/api/product/enclave/calling") {
      auditSeq += 1;
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          livekit: {
            url: "wss://livekit.grace.test",
            roomName: "grace-household-1",
            token: "lk_test_token_1",
          },
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/rides") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (parsedBody.action === "bookRide" || method === "GET") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            tripRef: `trip-${str(parsedBody.id, "1")}`,
            driver: { firstName: "Elena", carModel: "Blue Honda CR-V", plate: "8AB-209", etaMin: 5 },
          },
          { status },
        );
      }
      return Response.json({ ok: true, householdId: 1, auditSeq }, { status });
    }
    if (path === "/api/product/enclave/concierge/grocery/search") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      const op = str(parsedBody.op, "stores");
      if (op === "stores") {
        const storeType = typeof parsedBody.storeType === "string" ? parsedBody.storeType : "";
        const filtered = storeType === ""
          ? SEED_STORES
          : SEED_STORES.filter((s) => s.type === storeType);
        return Response.json({ ok: true, stores: filtered }, { status });
      }
      if (op === "inventory") {
        const storeId = str(parsedBody.storeId, "store-safeway-1");
        const categories = storeId === "store-homestead-1"
          ? RESTAURANT_CATEGORIES
          : storeId === "store-hillside-1"
            ? groceryCategoriesFor("hillside", -20)
            : storeId === "store-wholefoods-1"
              ? groceryCategoriesFor("wf", 80)
              : groceryCategoriesFor("safeway", 0);
        return Response.json(
          {
            ok: true,
            menuId: str(parsedBody.menuId, `menu-${storeId}`),
            quote: { time_estimate: { minimum: 30, maximum: 45, scheduled: SEED_SLOTS } },
            categories,
          },
          { status },
        );
      }
      if (op === "products") {
        const q = str(parsedBody.query, "").toLowerCase();
        const all: readonly FakeProduct[] = [
          ...groceryCategoriesFor("safeway", 0).flatMap((c) => c.menu_item_list),
          ...RESTAURANT_CATEGORIES.flatMap((c) => c.menu_item_list),
        ];
        const matches = all.filter((item) => item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q));
        return Response.json({ ok: true, products: matches }, { status });
      }
      if (op === "recommend") {
        const itemsObj = typeof parsedBody.items === "object" && parsedBody.items !== null
          ? parsedBody.items as Record<string, number>
          : {};
        const requestedCount = Math.max(1, Object.keys(itemsObj).length);
        const priority = str(parsedBody.priority, "BestOverall");
        const requestedStoreName = str(parsedBody.requestedStoreName, "");
        const candidates = [
          {
            storeId: "store-hillside-1",
            menuId: "menu-hillside-1",
            storeName: "Hillside Neighborhood Market",
            storeType: "grocery",
            matchedItems: requestedCount,
            requestedItems: requestedCount,
            missingItems: [],
            subtotalCents: 1850,
            landedCostCents: 2349,
            orderMinimumCents: 1200,
            minimumMet: true,
            shortfallCents: 0,
            etaMin: 25,
            etaMax: 40,
            miles: 0.9,
            rating: 4.8,
            isFavorite: false,
            avoidsBusyWindow: true,
            summaryLine: `Hillside Neighborhood Market: ${String(requestedCount)}/${String(requestedCount)} items, ~$23.49, 25-40 min`,
          },
          {
            storeId: "store-safeway-1",
            menuId: "menu-safeway-1",
            storeName: "Safeway",
            storeType: "grocery",
            matchedItems: requestedCount,
            requestedItems: requestedCount,
            missingItems: [],
            subtotalCents: 1920,
            landedCostCents: 2519,
            orderMinimumCents: 1500,
            minimumMet: true,
            shortfallCents: 0,
            etaMin: 35,
            etaMax: 50,
            miles: 1.4,
            rating: 4.7,
            isFavorite: true,
            avoidsBusyWindow: true,
            summaryLine: `Safeway: ${String(requestedCount)}/${String(requestedCount)} items, ~$25.19, 35-50 min`,
          },
          {
            storeId: "store-wholefoods-1",
            menuId: "menu-wholefoods-1",
            storeName: "Whole Foods Market",
            storeType: "grocery",
            matchedItems: requestedCount,
            requestedItems: requestedCount,
            missingItems: [],
            subtotalCents: 2280,
            landedCostCents: 2999,
            orderMinimumCents: 2000,
            minimumMet: true,
            shortfallCents: 0,
            etaMin: 45,
            etaMax: 60,
            miles: 2.3,
            rating: 4.6,
            isFavorite: false,
            avoidsBusyWindow: true,
            summaryLine: `Whole Foods Market: ${String(requestedCount)}/${String(requestedCount)} items, ~$29.99, 45-60 min`,
          },
        ];
        const ordered = priority === "LowestCost" || priority === "Fastest"
          ? [candidates[0], candidates[1], candidates[2]]
          : [candidates[1], candidates[0], candidates[2]];
        const unavailableRequestedStore = requestedStoreName.toLowerCase().includes("trader")
          ? { storeName: "Trader Joe's", reason: "Trader Joe's doesn't offer delivery here" }
          : undefined;
        const best = ordered[0];
        const runner = ordered[1];
        const prefix = unavailableRequestedStore ? `${unavailableRequestedStore.reason}, so ` : "";
        const explanation = `${prefix}${best.storeName} has all ${String(requestedCount)} items, delivers in ${String(best.etaMin)} min, and totals about $${(best.landedCostCents / 100).toFixed(2)} compared to ${runner.storeName}.`;
        return Response.json(
          {
            ok: true,
            recommendation: {
              recommended: best,
              alternatives: ordered.slice(1),
              ...(unavailableRequestedStore ? { unavailableRequestedStore } : {}),
              explanation,
            },
            carts: [],
          },
          { status },
        );
      }
      return Response.json({ ok: true, stores: SEED_STORES }, { status });
    }
    if (path === "/api/product/enclave/concierge/grocery/quote") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      const orderId = str(parsedBody.orderId, `order-${auditSeq}`);
      const storeId = str(parsedBody.storeId, "store-safeway-1");
      const storeName = str(parsedBody.storeName, "Safeway");
      const fulfillmentMode = str(parsedBody.fulfillmentMode, "Delivery");
      const items = Array.isArray(parsedBody.items) ? parsedBody.items as Array<Record<string, unknown>> : [];
      const subtotalCents = items.reduce((sum, item) => {
        const qty = typeof item.quantity === "number" ? item.quantity : 1;
        const price = typeof item.unitPriceCents === "number" ? item.unitPriceCents : 400;
        return sum + qty * price;
      }, 0);
      const storeSeed = SEED_STORES.find((s) => s._id === storeId);
      const minimumOrderCents = fulfillmentMode === "Pickup" ? 0 : (storeSeed?.quotes?.delivery?.order_minimum ?? 1500);
      const minimumMet = subtotalCents >= minimumOrderCents;
      const deliveryFeeCents = fulfillmentMode === "Pickup" ? 0 : 399;
      const serviceFeeCents = Math.max(150, Math.round(subtotalCents * 0.05));
      const smallOrderFeeCents = minimumMet ? 0 : 200;
      const taxCents = Math.round(subtotalCents * 0.065);
      const tipCents = fulfillmentMode === "Pickup" ? 0 : (typeof parsedBody.tipCents === "number" ? parsedBody.tipCents : 0);
      const promo = str(parsedBody.promoCode, "").toUpperCase();
      const promoDiscountCents = promo === "SAVE5" && subtotalCents >= 1000 ? 500 : promo === "FREEDELIV" ? deliveryFeeCents : 0;
      const estWeightBufferCents = 250;
      const totalCents = Math.max(100, subtotalCents + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + taxCents + tipCents - promoDiscountCents);
      const preAuthHoldCents = totalCents + estWeightBufferCents;
      const quoteHash = `qh-${orderId}-${String(totalCents)}-${promo || "none"}`;
      const prevRev = orderRevisions.get(orderId) ?? options.initialOrderRevision ?? 1;
      const nextRev = prevRev + 2;
      orderRevisions.set(orderId, nextRev);
      orderQuoteHashes.set(orderId, quoteHash);
      return Response.json(
        {
          householdId: "household-1",
          orderId,
          mealmeOrderId: `mm-ord-${orderId}`,
          rev: nextRev,
          storeId,
          storeName,
          quoteHash,
          quoteExpiresAt: 600,
          state: {
            orders: [
              {
                id: orderId,
                revision: nextRev,
                phase: "Quoted",
                quoteHash,
                quoteExpiresAt: 600,
                mealmeOrderId: `mm-ord-${orderId}`,
                totalCents,
              },
            ],
          },
          glance: { kind: "NoDeliveryGlance" },
          auditSeq,
          quote: {
            subtotalCents,
            deliveryFeeCents,
            serviceFeeCents,
            smallOrderFeeCents,
            taxCents,
            tipCents,
            promoDiscountCents,
            estWeightBufferCents,
            totalCents,
            preAuthHoldCents,
            minimumOrderCents,
            minimumMet,
            deliveryTimeMin: 35,
            deliveryTimeMax: 50,
            scheduledSlots: SEED_SLOTS,
          },
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/grocery/payment-methods") {
      auditSeq += 1;
      if (method === "POST" && body !== "") {
        const parsedBody = JSON.parse(body) as Record<string, unknown>;
        paymentMethods.push({
          id: str(parsedBody.paymentMethodId, `pm_${auditSeq}`),
          brand: str(parsedBody.brand, "Visa"),
          last4: str(parsedBody.last4, "1111"),
          expMonth: 12,
          expYear: 2029,
          isDefault: Boolean(parsedBody.setDefault),
        });
      }
      return Response.json({ ok: true, householdId: 1, paymentMethods }, { status });
    }
    if (path === "/api/product/enclave/concierge/grocery") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (method === "GET") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            deliveryPreferences: {
              deliveryAddress: "412 Oakridge Ln, Apt 2B, Oakridge, CA 94110",
              dropoffPreference: "LeaveAtDoor",
              deliveryNote: "Leave by the front door",
              preferredGroceryStoreId: "store-safeway-1",
              preferredMealStoreId: "store-homestead-1",
              hasAccessCode: true,
            },
            paymentMethods,
          },
          { status },
        );
      }
      if (parsedBody.action === "submitMealMeOrder") {
        const id = str(parsedBody.id, "order-1");
        const expectedRev = orderRevisions.get(id);
        const expectedHash = orderQuoteHashes.get(id);
        const sentRev = typeof parsedBody.rev === "number" ? parsedBody.rev : undefined;
        const sentHash = typeof parsedBody.expectedQuoteHash === "string" ? parsedBody.expectedQuoteHash : undefined;
        if (
          (expectedRev !== undefined && sentRev !== undefined && sentRev !== expectedRev) ||
          (expectedHash !== undefined && sentHash !== undefined && sentHash !== expectedHash)
        ) {
          return Response.json(
            { error: "concierge_grocery_rejected", action: "submitMealMeOrder", expectedRev, sentRev },
            { status: 403 },
          );
        }
        if (submitMode === "uncertain") {
          return Response.json(
            {
              householdId: "household-1",
              vertical: "grocery",
              action: "submitMealMeOrder",
              outcome: "uncertain",
              id,
              state: { orders: [{ id, phase: "Uncertain", uncertainLocked: true }] },
              glance: { kind: "CheckingOrderStatus" },
              auditSeq,
            },
            { status: 202 },
          );
        }
        if (submitMode === "quoteDrifted") {
          const nextRev = (expectedRev ?? 2) + 1;
          orderRevisions.set(id, nextRev);
          return Response.json(
            {
              householdId: "household-1",
              vertical: "grocery",
              action: "submitMealMeOrder",
              outcome: "failed",
              error: "QuoteDrifted",
              code: "price_changed",
              reason: "Store updated item prices before checkout",
              previousTotalCents: 2499,
              orderId: id,
              rev: nextRev,
              mealmeOrderId: `mm-ord-${id}`,
              quoteHash: `qh-${id}-refreshed`,
              quoteExpiresAt: 620,
              refreshedQuote: {
                store: "Safeway",
                store_id: "store-safeway-1",
                quote_id: `qh-${id}-refreshed`,
                tip: 210,
                total_with_tip: 2996,
                est_weight_buffer_cents: 250,
                quote_expires_at: 620,
                misc_fees: [],
                quote: {
                  subtotal: 2100,
                  delivery_fee_cents: 399,
                  service_fee_cents: 150,
                  small_order_fee_cents: 0,
                  sales_tax_cents: 137,
                  delivery_time_min: 35,
                  delivery_time_max: 50,
                  total_without_tips: 2786,
                },
              },
              state: {
                orders: [{ id, revision: nextRev, phase: "Failed", uncertainLocked: false }],
              },
              glance: { kind: "ProblemWithOrder" },
              auditSeq,
            },
            { status: 409 },
          );
        }
        if (submitMode === "paymentDeclined") {
          return Response.json(
            {
              householdId: "household-1",
              vertical: "grocery",
              action: "submitMealMeOrder",
              outcome: "failed",
              error: "mealme_submission_failed",
              problem: "PaymentDeclined",
              reason: "Card declined by issuer",
              state: {
                orders: [{ id, phase: "Failed", problem: "PaymentDeclined", uncertainLocked: false }],
              },
              glance: { kind: "ProblemWithOrder" },
              auditSeq,
            },
            { status: 402 },
          );
        }
        if (submitMode === "storeRejected") {
          return Response.json(
            {
              householdId: "household-1",
              vertical: "grocery",
              action: "submitMealMeOrder",
              outcome: "failed",
              error: "mealme_submission_failed",
              problem: "StoreRejected",
              reason: "Store is temporarily closed",
              state: {
                orders: [{ id, phase: "Failed", problem: "StoreRejected", uncertainLocked: false }],
              },
              glance: { kind: "ProblemWithOrder" },
              auditSeq,
            },
            { status: 406 },
          );
        }
        return Response.json(
          {
            householdId: "household-1",
            vertical: "grocery",
            action: "submitMealMeOrder",
            outcome: "placed",
            auditSeq,
            receiptRef: `mm-rcpt-${id}`,
            mealmeOrderId: `mm-ord-${id}`,
            trackingUrl: `https://track.mealme.ai/mm-ord-${id}`,
            state: {
              orders: [
                {
                  id,
                  phase: "Placed",
                  receiptRef: `mm-rcpt-${id}`,
                  mealmeOrderId: `mm-ord-${id}`,
                  trackingUrl: `https://track.mealme.ai/mm-ord-${id}`,
                  windowEnd: 180,
                },
              ],
            },
            glance: { kind: "OrderOnTheWay" },
          },
          { status },
        );
      }
      if (parsedBody.action === "reconcileUncertainOrder") {
        const id = str(parsedBody.id, "order-1");
        return Response.json(
          {
            householdId: "household-1",
            vertical: "grocery",
            action: "reconcileUncertainOrder",
            resolution: "reconciled",
            state: {
              orders: [
                {
                  id,
                  phase: "StoreAccepted",
                  receiptRef: `mm-rcpt-${id}`,
                  mealmeOrderId: `mm-ord-${id}`,
                  trackingUrl: `https://track.mealme.ai/mm-ord-${id}`,
                  courierEtaMin: 30,
                  windowEnd: 180,
                  finalTotalCents: 0,
                  refundedCents: 0,
                },
              ],
              substitutions: [],
            },
            glance: { kind: "OrderOnTheWay" },
            auditSeq,
          },
          { status },
        );
      }
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          orderRef: `rcpt-${str(parsedBody.id, "1")}`,
          receiptRef: `rcpt-${str(parsedBody.id, "1")}`,
          windowEnd: 180,
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/medications") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (parsedBody.action === "requestPharmacyRefill") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            observedCopay: 1000,
            confirmationRef: `rx-${str(parsedBody.medId, "med")}`,
          },
          { status },
        );
      }
      return Response.json(
        {
          ok: true,
          householdId: 1,
          auditSeq,
          label: {
            genericName: "Lisinopril",
            labelSummary: "Take once daily as directed on your pharmacy label.",
            storageGuidance: "Store at room temperature away from moisture.",
          },
        },
        { status },
      );
    }
    if (path === "/api/product/enclave/concierge/home-services") {
      auditSeq += 1;
      const parsedBody = body !== "" ? JSON.parse(body) as Record<string, unknown> : {};
      if (parsedBody.action === "releaseAddressAndDispatch") {
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            agreed: true,
            evidenceRef: `book-${str(parsedBody.jobId, "job")}`,
          },
          { status },
        );
      }
      if (parsedBody.action === "requestQuotes") {
        const jobId = str(parsedBody.jobId, "job");
        const proId = str(parsedBody.proId, "pro-1");
        const category = str(parsedBody.category, "Plumber");
        const priceCents = typeof parsedBody.priceCents === "number" ? parsedBody.priceCents : 12000;
        const priceKind = str(parsedBody.priceKind, "PriceRange");
        const priceHiCents = priceKind === "PriceRange" ? priceCents + 2500 : priceCents;
        const slot = typeof parsedBody.slot === "number" ? parsedBody.slot : 1;
        return Response.json(
          {
            ok: true,
            householdId: 1,
            auditSeq,
            candidates: [{ vendorId: proId, displayName: proId, category, ratingTenths: 48 }],
            call: { receipt: { callRef: `voice-${jobId}`, poolDid: "+18005550100" } },
            quote: { proId, priceKind, priceCents, priceHiCents, slot },
          },
          { status },
        );
      }
      if (parsedBody.action === "cancelService") {
        return Response.json({ ok: true, householdId: 1, auditSeq, confirmed: true }, { status });
      }
      return Response.json({ ok: true, householdId: 1, auditSeq, candidates: [] }, { status });
    }
    if (path === "/api/product/enclave/concierge/voice") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: 1, auditSeq, callRef: `voice-${auditSeq}`, poolDid: "+18005550100" },
        { status },
      );
    }
    if (path === "/api/product/enclave/reminders") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: 1, revision: auditSeq, reminders: [], auditSeq }, { status });
    }
    if (path === "/api/product/enclave/wellness") {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: 1, revision: auditSeq, state: {}, auditSeq }, { status });
    }
    if (path === "/api/product/enclave/device/hardening") {
      auditSeq += 1;
      return Response.json(
        { ok: true, householdId: 1, deviceId: "primary-tablet", revision: auditSeq, state: { enrolled: false }, auditSeq },
        { status },
      );
    }
    if (path.startsWith("/api/product/enclave/")) {
      auditSeq += 1;
      return Response.json({ ok: true, householdId: "household-1", auditSeq }, { status });
    }
    return Response.json({ ok: true }, { status });
  };
  const token = options.sessionToken ?? "test-enclave-session-token";
  return {
    requests,
    setGrocerySubmitMode: (next: FakeEnclaveGrocerySubmitMode) => { submitMode = next; },
    client: createEnclaveClient("https://enclave.grace.test", fetcher, token),
  };
}
