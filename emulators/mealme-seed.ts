export type MealMeStoreType = "grocery" | "restaurant";

export interface MealMeAddress {
  readonly street_addr: string;
  readonly street_addr_2: string;
  readonly city: string;
  readonly state: string;
  readonly zipcode: string;
  readonly country: string;
  readonly latitude: number;
  readonly longitude: number;
}

export interface MealMeHoursMap {
  readonly Monday: string;
  readonly Tuesday: string;
  readonly Wednesday: string;
  readonly Thursday: string;
  readonly Friday: string;
  readonly Saturday: string;
  readonly Sunday: string;
}

export interface MealMeLocalHours {
  readonly operational: MealMeHoursMap;
  readonly delivery: MealMeHoursMap;
  readonly pickup: MealMeHoursMap;
  readonly dine_in: MealMeHoursMap;
}

export interface MealMeScheduledTime {
  readonly scheduled_id: string;
  readonly minimum: number;
  readonly maximum: number;
  readonly delivery_fee: number;
}

export interface MealMeThresholdFee {
  readonly threshold_cents: number;
  readonly threshold_fee_cents: number;
}

export interface MealMeQuote {
  readonly time_estimate: {
    readonly minimum: number;
    readonly maximum: number;
    readonly scheduled: readonly MealMeScheduledTime[];
  };
  readonly sales_tax_percent: number;
  readonly order_minimum: number;
  readonly order_maximum: number;
  readonly min_tip: number;
  readonly asap_available: boolean;
  readonly first_party_quote: boolean;
  readonly third_party_quote: boolean;
  readonly courier_quote: boolean;
  readonly accepts_delivery_tip: boolean;
  readonly accepts_pickup_tip: boolean;
  readonly accepts_pickup_note: boolean;
  readonly is_final_pricing: boolean;
  readonly delivery_fee: {
    readonly delivery_fee_flat: number;
    readonly delivery_fee_percent: number;
    readonly delivery_fee_taxable: boolean;
    readonly threshold_fees: readonly MealMeThresholdFee[];
  };
  readonly service_fee: {
    readonly service_fee_flat: number;
    readonly service_fee_percent: number;
    readonly service_fee_min: number;
    readonly service_fee_max: number;
    readonly service_fee_taxable: boolean;
    readonly threshold_fees: readonly MealMeThresholdFee[];
  };
  readonly small_order_fee: {
    readonly minimum_order_value: number;
    readonly small_order_fee_flat: number;
    readonly small_order_fee_percent: number;
  };
}

export interface MealMeCustomizationOption {
  readonly option_id: string;
  readonly name: string;
  readonly price: number;
  readonly formatted_price: string;
  readonly default_qty: number;
  readonly min_qty: number;
  readonly max_qty: number;
  readonly is_required: boolean;
  readonly charge_threshold: number;
  readonly conditional_price: number | null;
  readonly is_available: boolean;
  readonly customizations: readonly MealMeCustomization[];
}

export interface MealMeCustomization {
  readonly customization_id: string;
  readonly name: string;
  readonly min_choice_options: number;
  readonly max_choice_options: number;
  readonly charge_threshold: number;
  readonly options: readonly MealMeCustomizationOption[];
}

export interface MealMeInventoryProduct {
  readonly product_id: string;
  readonly name: string;
  readonly price: number;
  readonly min_price: number;
  readonly original_price: number | null;
  readonly qty_available: number | null;
  readonly unit_size: number;
  readonly unit_of_measurement: string;
  readonly description: string;
  readonly image: string;
  readonly formatted_price: string;
  readonly attributes: readonly string[];
  readonly is_alcoholic: boolean;
  readonly is_weighted: boolean;
  readonly upc_code: string | null;
  readonly upc_codes: readonly string[];
  readonly should_fetch_customizations: boolean;
  readonly supports_image_scaling: boolean;
  readonly is_available: boolean;
  readonly next_available: {
    readonly day: string;
    readonly open: string;
    readonly close: string;
    readonly next_open_timestamp: number;
    readonly next_close_timestamp: number;
  } | null;
  readonly max_qty: number;
  readonly category: string;
  readonly subcategory_id: string;
  readonly customizations: readonly MealMeCustomization[];
}

export interface MealMeCategorySeed {
  readonly name: string;
  readonly subcategory_id: string;
  readonly menu_name: string;
  readonly menu_item_list: readonly MealMeInventoryProduct[];
}

export interface MealMeStoreSeed {
  readonly _id: string;
  readonly menu_id: string;
  readonly name: string;
  readonly phone_number: number;
  readonly address: MealMeAddress;
  readonly type: MealMeStoreType;
  readonly description: string;
  readonly local_hours: MealMeLocalHours;
  readonly cuisines: readonly string[];
  readonly food_photos: readonly string[];
  readonly logo_photos: readonly string[];
  readonly store_photos: readonly string[];
  readonly dollar_signs: number;
  readonly pickup_enabled: boolean;
  readonly delivery_enabled: boolean;
  readonly is_open: boolean;
  readonly offers_first_party_delivery: boolean;
  readonly offers_third_party_delivery: boolean;
  readonly weighted_rating_value: number;
  readonly aggregated_rating_count: number;
  readonly supports_upc_codes: boolean;
  readonly max_delivery_miles: number;
  readonly base_eta_min: number;
  readonly base_eta_max: number;
  readonly sales_tax_percent: number;
  readonly order_minimum: number;
  readonly order_maximum: number;
  readonly delivery_fee_flat: number;
  readonly service_fee_percent: number;
  readonly service_fee_min: number;
  readonly service_fee_max: number;
  readonly small_order_fee_flat: number;
  readonly categories: readonly MealMeCategorySeed[];
}

export interface MealMePromoRule {
  readonly code: string;
  readonly description: string;
  readonly discount_flat: number;
  readonly discount_percent: number;
  readonly free_delivery: boolean;
  readonly min_subtotal_cents: number;
  readonly max_discount_cents: number;
}

export interface MealMeGeocodeFixture {
  readonly formatted_address: string;
  readonly street_num: string;
  readonly street_name: string;
  readonly apt_num: string;
  readonly city: string;
  readonly state: string;
  readonly zipcode: string;
  readonly country: "US" | "CA";
  readonly latitude: number;
  readonly longitude: number;
}

export const MEALME_DEFAULT_API_KEY = "emu-mealme-key";
export const MEALME_DEFAULT_WEBHOOK_SECRET = "emu-mealme-webhook-secret";
export const MEALME_DEFAULT_CLOCK_MS = 1764000000000;

export function formatCentsUsd(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}$${String(dollars)}.${rem}`;
}

export function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 3958.7613;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const dist = 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(dist * 100) / 100;
}

function makeHours(range: string): MealMeHoursMap {
  return {
    Monday: range,
    Tuesday: range,
    Wednesday: range,
    Thursday: range,
    Friday: range,
    Saturday: range,
    Sunday: range,
  };
}

function makeLocalHours(range: string, deliveryRange: string): MealMeLocalHours {
  return {
    operational: makeHours(range),
    delivery: makeHours(deliveryRange),
    pickup: makeHours(deliveryRange),
    dine_in: makeHours("Closed"),
  };
}

function makeOpt(args: {
  readonly id: string;
  readonly name: string;
  readonly price?: number;
  readonly defaultQty?: number;
  readonly maxQty?: number;
  readonly chargeThreshold?: number;
  readonly required?: boolean;
}): MealMeCustomizationOption {
  const price = args.price ?? 0;
  return {
    option_id: args.id,
    name: args.name,
    price,
    formatted_price: formatCentsUsd(price),
    default_qty: args.defaultQty ?? 0,
    min_qty: 0,
    max_qty: args.maxQty ?? 3,
    is_required: args.required ?? false,
    charge_threshold: args.chargeThreshold ?? 0,
    conditional_price: null,
    is_available: true,
    customizations: [],
  };
}

function makeCust(args: {
  readonly id: string;
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly chargeThreshold: number;
  readonly options: readonly MealMeCustomizationOption[];
}): MealMeCustomization {
  return {
    customization_id: args.id,
    name: args.name,
    min_choice_options: args.min,
    max_choice_options: args.max,
    charge_threshold: args.chargeThreshold,
    options: args.options,
  };
}

interface ProductSpec {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly originalPrice?: number;
  readonly unitSize: number;
  readonly uom: string;
  readonly desc: string;
  readonly category: string;
  readonly subId: string;
  readonly upc?: string;
  readonly attrs?: readonly string[];
  readonly alcoholic?: boolean;
  readonly weighted?: boolean;
  readonly available?: boolean;
  readonly qtyAvailable?: number | null;
  readonly customizations?: readonly MealMeCustomization[];
}

function makeProduct(storePrefix: string, spec: ProductSpec): MealMeInventoryProduct {
  const productId = `${storePrefix}-${spec.id}`;
  const available = spec.available ?? true;
  const customizations = spec.customizations ?? [];
  return {
    product_id: productId,
    name: spec.name,
    price: spec.price,
    min_price: spec.price,
    original_price: spec.originalPrice ?? null,
    qty_available: spec.qtyAvailable !== undefined ? spec.qtyAvailable : available ? null : 0,
    unit_size: spec.unitSize,
    unit_of_measurement: spec.uom,
    description: spec.desc,
    image: `https://cdn.mealme.emu/items/${productId}.jpg`,
    formatted_price: formatCentsUsd(spec.price),
    attributes: spec.attrs ?? [],
    is_alcoholic: spec.alcoholic ?? false,
    is_weighted: spec.weighted ?? spec.uom === "lb",
    upc_code: spec.upc ?? null,
    upc_codes: spec.upc ? [spec.upc] : [],
    should_fetch_customizations: customizations.length > 0,
    supports_image_scaling: true,
    is_available: available,
    next_available: available
      ? null
      : {
          day: "Tomorrow",
          open: "08:00AM",
          close: "09:00PM",
          next_open_timestamp: Math.floor(MEALME_DEFAULT_CLOCK_MS / 1000) + 43200,
          next_close_timestamp: Math.floor(MEALME_DEFAULT_CLOCK_MS / 1000) + 90000,
        },
    max_qty: 20,
    category: spec.category,
    subcategory_id: spec.subId,
    customizations,
  };
}

function buildDairyAndProduce(
  prefix: string,
  adj: (base: number) => number,
  options: { readonly includeOatMilk?: boolean; readonly includeOrganic?: boolean },
): readonly MealMeCategorySeed[] {
  const ripenessCust = makeCust({
    id: `${prefix}-cust-ripeness`,
    name: "Ripeness Preference",
    min: 1,
    max: 1,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-ripe-yellow`, name: "Yellow & Ready to Eat", defaultQty: 1 }),
      makeOpt({ id: `${prefix}-opt-ripe-green`, name: "Slightly Green (Lasts Longer)" }),
      makeOpt({ id: `${prefix}-opt-ripe-organic`, name: "Organic Upgrade", price: 60 }),
    ],
  });

  const dairyItems: MealMeInventoryProduct[] = [
    makeProduct(prefix, {
      id: "milk-2pct",
      name: "2% Reduced Fat Milk",
      price: adj(429),
      unitSize: 64,
      uom: "oz",
      desc: "Fresh grade A 2% reduced fat milk, half gallon.",
      category: "Dairy & Eggs",
      subId: `${prefix}-cat-dairy`,
      upc: "004122057613",
      attrs: ["Calcium-Rich", "Gluten-Free"],
    }),
    makeProduct(prefix, {
      id: "milk-whole",
      name: "Whole Milk",
      price: adj(449),
      unitSize: 64,
      uom: "oz",
      desc: "Vitamin D whole milk, half gallon.",
      category: "Dairy & Eggs",
      subId: `${prefix}-cat-dairy`,
      upc: "004122057614",
      attrs: ["Gluten-Free"],
    }),
    makeProduct(prefix, {
      id: "eggs-large",
      name: "Large Grade A Eggs",
      price: adj(479),
      originalPrice: adj(529),
      unitSize: 12,
      uom: "ct",
      desc: "Pasture-friendly grade A large brown eggs, 1 dozen.",
      category: "Dairy & Eggs",
      subId: `${prefix}-cat-dairy`,
      upc: "004122057620",
      attrs: ["High-Protein", "Gluten-Free"],
    }),
    makeProduct(prefix, {
      id: "yogurt-greek",
      name: "Plain Greek Yogurt",
      price: adj(549),
      unitSize: 32,
      uom: "oz",
      desc: "Creamy plain strained Greek yogurt.",
      category: "Dairy & Eggs",
      subId: `${prefix}-cat-dairy`,
      upc: "004122057631",
      attrs: ["High-Protein", "Probiotic"],
    }),
  ];

  if (options.includeOatMilk !== false) {
    dairyItems.push(
      makeProduct(prefix, {
        id: "milk-oat",
        name: "Original Oat Milk",
        price: adj(499),
        unitSize: 64,
        uom: "oz",
        desc: "Creamy unsweetened oat milk.",
        category: "Dairy & Eggs",
        subId: `${prefix}-cat-dairy`,
        upc: "004122057619",
        attrs: ["Dairy-Free", "Lactose-Free", "Vegan"],
      }),
    );
  }

  const produceItems: MealMeInventoryProduct[] = [
    makeProduct(prefix, {
      id: "bananas",
      name: "Fresh Yellow Bananas",
      price: adj(149),
      unitSize: 1,
      uom: "lb",
      desc: "Sweet fresh bananas sold by the pound.",
      category: "Produce",
      subId: `${prefix}-cat-produce`,
      upc: "000000004011",
      attrs: ["Fresh-Produce", "Vegan"],
      weighted: true,
      customizations: [ripenessCust],
    }),
    makeProduct(prefix, {
      id: "apples-honeycrisp",
      name: "Honeycrisp Apples",
      price: adj(599),
      unitSize: 2,
      uom: "lb",
      desc: "Crisp orchard Honeycrisp apples, approximately 2 lb bag.",
      category: "Produce",
      subId: `${prefix}-cat-produce`,
      upc: "000000003283",
      attrs: options.includeOrganic ? ["Organic", "Fresh-Produce"] : ["Fresh-Produce"],
      weighted: true,
    }),
    makeProduct(prefix, {
      id: "carrots",
      name: "Fresh Whole Carrots",
      price: adj(249),
      unitSize: 1,
      uom: "lb",
      desc: "Sweet washed whole carrots for soups and roasting.",
      category: "Produce",
      subId: `${prefix}-cat-produce`,
      upc: "000000004562",
      attrs: ["Fresh-Produce", "Vegan"],
      weighted: true,
    }),
    makeProduct(prefix, {
      id: "celery-hearts",
      name: "Crisp Celery Hearts",
      price: adj(329),
      unitSize: 16,
      uom: "oz",
      desc: "Trimmed organic celery hearts.",
      category: "Produce",
      subId: `${prefix}-cat-produce`,
      upc: "000000004583",
      attrs: ["Fresh-Produce", "Vegan"],
    }),
    makeProduct(prefix, {
      id: "blueberries-seasonal",
      name: "Seasonal Heirloom Blueberries",
      price: adj(649),
      unitSize: 12,
      uom: "oz",
      desc: "Limited harvest blueberries (out of stock fixture).",
      category: "Produce",
      subId: `${prefix}-cat-produce`,
      upc: "000000004240",
      available: false,
      qtyAvailable: 0,
    }),
  ];

  return [
    { name: "Dairy & Eggs", subcategory_id: `${prefix}-cat-dairy`, menu_name: "Grocery", menu_item_list: dairyItems },
    { name: "Produce", subcategory_id: `${prefix}-cat-produce`, menu_name: "Grocery", menu_item_list: produceItems },
  ];
}

function buildPantryDeliBeverages(prefix: string, adj: (base: number) => number): readonly MealMeCategorySeed[] {
  const deliSliceCust = makeCust({
    id: `${prefix}-cust-slice`,
    name: "Deli Slice Thickness",
    min: 1,
    max: 1,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-slice-thin`, name: "Thin Sliced", defaultQty: 1 }),
      makeOpt({ id: `${prefix}-opt-slice-shaved`, name: "Shaved" }),
      makeOpt({ id: `${prefix}-opt-slice-thick`, name: "Sandwich Cut" }),
    ],
  });
  const deliAddonCust = makeCust({
    id: `${prefix}-cust-deli-addons`,
    name: "Deli Extras (1 Included Free)",
    min: 0,
    max: 3,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-addon-mustard`, name: "Honey Mustard Packet", price: 75 }),
      makeOpt({ id: `${prefix}-opt-addon-pickle`, name: "Dill Pickle Spear", price: 100 }),
      makeOpt({ id: `${prefix}-opt-addon-cheese`, name: "Sliced Swiss Cheese", price: 150 }),
    ],
  });
  const breadCutCust = makeCust({
    id: `${prefix}-cust-bread`,
    name: "Bread Preparation",
    min: 1,
    max: 1,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-bread-sliced`, name: "Thick Sliced", defaultQty: 1 }),
      makeOpt({ id: `${prefix}-opt-bread-whole`, name: "Unsliced Whole Loaf" }),
    ],
  });

  const bakeryPantryItems: MealMeInventoryProduct[] = [
    makeProduct(prefix, {
      id: "oats-rolled",
      name: "Old Fashioned Rolled Oats",
      price: adj(459),
      unitSize: 18,
      uom: "oz",
      desc: "100% whole grain rolled oats canister.",
      category: "Bakery & Pantry",
      subId: `${prefix}-cat-pantry`,
      upc: "003000001020",
      attrs: ["Whole-Grain", "Heart-Healthy"],
    }),
    makeProduct(prefix, {
      id: "bread-sourdough",
      name: "Artisan Sourdough Bread",
      price: adj(529),
      unitSize: 24,
      uom: "oz",
      desc: "Slow-fermented bakery sourdough loaf.",
      category: "Bakery & Pantry",
      subId: `${prefix}-cat-pantry`,
      upc: "007341001234",
      attrs: ["Bakery-Fresh"],
      customizations: [breadCutCust],
    }),
    makeProduct(prefix, {
      id: "chicken-broth",
      name: "Low Sodium Chicken Broth",
      price: adj(349),
      unitSize: 32,
      uom: "oz",
      desc: "Savory low-sodium chicken broth carton for homemade soup.",
      category: "Bakery & Pantry",
      subId: `${prefix}-cat-pantry`,
      upc: "005100014510",
      attrs: ["Low-Sodium", "Gluten-Free"],
    }),
    makeProduct(prefix, {
      id: "egg-noodles",
      name: "Wide Egg Noodles",
      price: adj(289),
      unitSize: 12,
      uom: "oz",
      desc: "Tender homestyle wide egg noodles.",
      category: "Bakery & Pantry",
      subId: `${prefix}-cat-pantry`,
      upc: "004132100420",
      attrs: ["Pantry-Staple"],
    }),
  ];

  const deliMeatItems: MealMeInventoryProduct[] = [
    makeProduct(prefix, {
      id: "deli-turkey",
      name: "Oven-Roasted Turkey Breast",
      price: adj(999),
      unitSize: 1,
      uom: "lb",
      desc: "Freshly sliced oven-roasted deli turkey breast.",
      category: "Deli & Meat",
      subId: `${prefix}-cat-deli`,
      upc: "002100005511",
      attrs: ["High-Protein", "Gluten-Free"],
      weighted: true,
      customizations: [deliSliceCust, deliAddonCust],
    }),
    makeProduct(prefix, {
      id: "rotisserie-chicken",
      name: "Warm Rotisserie Chicken",
      price: adj(899),
      unitSize: 32,
      uom: "oz",
      desc: "Seasoned whole roasted rotisserie chicken.",
      category: "Deli & Meat",
      subId: `${prefix}-cat-deli`,
      upc: "002100005522",
      attrs: ["High-Protein", "Ready-to-Eat"],
    }),
  ];

  const bevItems: MealMeInventoryProduct[] = [
    makeProduct(prefix, {
      id: "tea-chamomile",
      name: "Chamomile Herbal Tea Bags",
      price: adj(419),
      unitSize: 20,
      uom: "ct",
      desc: "Caffeine-free soothing chamomile herbal tea.",
      category: "Beverages & Alcohol",
      subId: `${prefix}-cat-beverages`,
      upc: "007073400015",
      attrs: ["Caffeine-Free"],
    }),
    makeProduct(prefix, {
      id: "wine-chardonnay",
      name: "Valley Reserve Chardonnay Wine",
      price: adj(1599),
      unitSize: 750,
      uom: "ml",
      desc: "Dry oak-aged Chardonnay white wine (21+ ID verification required).",
      category: "Beverages & Alcohol",
      subId: `${prefix}-cat-beverages`,
      upc: "008500001881",
      attrs: ["Alcohol", "21+"],
      alcoholic: true,
    }),
  ];

  return [
    { name: "Bakery & Pantry", subcategory_id: `${prefix}-cat-pantry`, menu_name: "Grocery", menu_item_list: bakeryPantryItems },
    { name: "Deli & Meat", subcategory_id: `${prefix}-cat-deli`, menu_name: "Grocery", menu_item_list: deliMeatItems },
    { name: "Beverages & Alcohol", subcategory_id: `${prefix}-cat-beverages`, menu_name: "Grocery", menu_item_list: bevItems },
  ];
}

function buildGroceryCatalog(
  prefix: string,
  priceDelta: number,
  options: { readonly includeOatMilk?: boolean; readonly includeOrganic?: boolean } = {},
): readonly MealMeCategorySeed[] {
  const adj = (base: number) => Math.max(99, base + priceDelta);
  return [...buildDairyAndProduce(prefix, adj, options), ...buildPantryDeliBeverages(prefix, adj)];
}

function buildRestaurantCatalog(prefix: string, priceDelta: number): readonly MealMeCategorySeed[] {
  const adj = (base: number) => Math.max(199, base + priceDelta);
  const soupSizeCust = makeCust({
    id: `${prefix}-cust-size`,
    name: "Portion Size",
    min: 1,
    max: 1,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-size-bowl`, name: "Warm Bowl (16 oz)", defaultQty: 1 }),
      makeOpt({ id: `${prefix}-opt-size-quart`, name: "Family Quart (32 oz)", price: 500 }),
    ],
  });
  const toppingCust = makeCust({
    id: `${prefix}-cust-sides`,
    name: "Accompaniments (1 Free)",
    min: 0,
    max: 3,
    chargeThreshold: 1,
    options: [
      makeOpt({ id: `${prefix}-opt-side-crackers`, name: "Oyster Crackers", price: 100 }),
      makeOpt({ id: `${prefix}-opt-side-roll`, name: "Warm Dinner Roll", price: 150 }),
      makeOpt({ id: `${prefix}-opt-side-salad`, name: "Side Garden Salad", price: 325 }),
    ],
  });

  return [
    {
      name: "Soups & Comfort",
      subcategory_id: `${prefix}-cat-soups`,
      menu_name: "All Day",
      menu_item_list: [
        makeProduct(prefix, {
          id: "chicken-noodle-soup",
          name: "Homestyle Chicken Noodle Soup",
          price: adj(1199),
          unitSize: 16,
          uom: "oz",
          desc: "Slow-simmered chicken broth with tender chicken, carrots, celery, and egg noodles.",
          category: "Soups & Comfort",
          subId: `${prefix}-cat-soups`,
          attrs: ["Hot-Meal", "Comfort-Food"],
          customizations: [soupSizeCust, toppingCust],
        }),
        makeProduct(prefix, {
          id: "tomato-basil-soup",
          name: "Roasted Tomato Basil Soup",
          price: adj(1049),
          unitSize: 16,
          uom: "oz",
          desc: "Velvety roasted tomato soup with fresh sweet basil.",
          category: "Soups & Comfort",
          subId: `${prefix}-cat-soups`,
          attrs: ["Vegetarian", "Gluten-Free"],
          customizations: [soupSizeCust],
        }),
      ],
    },
    {
      name: "Entrees",
      subcategory_id: `${prefix}-cat-entrees`,
      menu_name: "All Day",
      menu_item_list: [
        makeProduct(prefix, {
          id: "roast-turkey-plate",
          name: "Roast Turkey & Mashed Potatoes",
          price: adj(1699),
          unitSize: 1,
          uom: "ea",
          desc: "Sliced herb-roasted turkey breast with whipped potatoes and green beans.",
          category: "Entrees",
          subId: `${prefix}-cat-entrees`,
          attrs: ["Hot-Meal", "High-Protein"],
        }),
        makeProduct(prefix, {
          id: "baked-salmon",
          name: "Lemon Herb Baked Salmon",
          price: adj(1899),
          unitSize: 1,
          uom: "ea",
          desc: "Flaky Atlantic salmon fillet with steamed rice and broccoli.",
          category: "Entrees",
          subId: `${prefix}-cat-entrees`,
          attrs: ["Heart-Healthy", "Gluten-Free"],
        }),
      ],
    },
  ];
}

export function buildScheduledSlots(storeId: string, deliveryFeeFlat: number, nowMs: number): readonly MealMeScheduledTime[] {
  const baseSec = Math.floor(nowMs / 1000);
  const roundedHour = baseSec - (baseSec % 3600) + 3600;
  return [
    {
      scheduled_id: `sched-${storeId}-slot-1`,
      minimum: roundedHour + 3600,
      maximum: roundedHour + 7200,
      delivery_fee: deliveryFeeFlat,
    },
    {
      scheduled_id: `sched-${storeId}-slot-2`,
      minimum: roundedHour + 10800,
      maximum: roundedHour + 14400,
      delivery_fee: deliveryFeeFlat,
    },
    {
      scheduled_id: `sched-${storeId}-slot-3`,
      minimum: roundedHour + 86400,
      maximum: roundedHour + 90000,
      delivery_fee: Math.max(0, deliveryFeeFlat - 100),
    },
  ];
}

export function buildStoreQuote(store: MealMeStoreSeed, pickup: boolean, nowMs: number): MealMeQuote {
  const deliveryFee = pickup ? 0 : store.delivery_fee_flat;
  return {
    time_estimate: {
      minimum: pickup ? Math.max(15, store.base_eta_min - 15) : store.base_eta_min,
      maximum: pickup ? Math.max(25, store.base_eta_max - 15) : store.base_eta_max,
      scheduled: buildScheduledSlots(store._id, deliveryFee, nowMs),
    },
    sales_tax_percent: store.sales_tax_percent,
    order_minimum: store.order_minimum,
    order_maximum: store.order_maximum,
    min_tip: 0,
    asap_available: store.is_open && (pickup ? store.pickup_enabled : store.delivery_enabled),
    first_party_quote: store.offers_first_party_delivery,
    third_party_quote: store.offers_third_party_delivery,
    courier_quote: false,
    accepts_delivery_tip: !pickup,
    accepts_pickup_tip: pickup,
    accepts_pickup_note: true,
    is_final_pricing: false,
    delivery_fee: {
      delivery_fee_flat: deliveryFee,
      delivery_fee_percent: 0,
      delivery_fee_taxable: false,
      threshold_fees: [{ threshold_cents: 5000, threshold_fee_cents: 0 }],
    },
    service_fee: {
      service_fee_flat: 0,
      service_fee_percent: store.service_fee_percent,
      service_fee_min: store.service_fee_min,
      service_fee_max: store.service_fee_max,
      service_fee_taxable: false,
      threshold_fees: [],
    },
    small_order_fee: {
      minimum_order_value: store.order_minimum,
      small_order_fee_flat: store.small_order_fee_flat,
      small_order_fee_percent: 0,
    },
  };
}

function createSeedGroceryStores(): readonly MealMeStoreSeed[] {
  return [
    {
      _id: "store-hillside-1",
      menu_id: "menu-hillside-1",
      name: "Hillside Neighborhood Market",
      phone_number: 15135550201,
      address: {
        street_addr: "502 Maple Street",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45202",
        country: "US",
        latitude: 39.1055,
        longitude: -84.5142,
      },
      type: "grocery",
      description: "Friendly neighborhood grocery market with fresh produce, bakery, and deli.",
      local_hours: makeLocalHours("07:00AM - 09:00PM", "08:00AM - 08:30PM"),
      cuisines: ["Grocery", "Organic", "Deli"],
      food_photos: ["https://cdn.mealme.emu/stores/hillside-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/hillside-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/hillside-store.jpg"],
      dollar_signs: 2,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: true,
      offers_first_party_delivery: true,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.9,
      aggregated_rating_count: 514,
      supports_upc_codes: true,
      max_delivery_miles: 8,
      base_eta_min: 30,
      base_eta_max: 45,
      sales_tax_percent: 5.5,
      order_minimum: 1000,
      order_maximum: 50000,
      delivery_fee_flat: 299,
      service_fee_percent: 4,
      service_fee_min: 150,
      service_fee_max: 699,
      small_order_fee_flat: 200,
      categories: buildGroceryCatalog("hillside", 0, { includeOatMilk: true }),
    },
    {
      _id: "store-safeway-1",
      menu_id: "menu-safeway-1",
      name: "Safeway",
      phone_number: 15135550202,
      address: {
        street_addr: "1200 Oakridge Blvd",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45202",
        country: "US",
        latitude: 39.1102,
        longitude: -84.5065,
      },
      type: "grocery",
      description: "Full-service supermarket with everyday low prices and full aisle inventory.",
      local_hours: makeLocalHours("06:00AM - 11:00PM", "07:00AM - 10:00PM"),
      cuisines: ["Grocery", "Supermarket", "Bakery"],
      food_photos: ["https://cdn.mealme.emu/stores/safeway-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/safeway-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/safeway-store.jpg"],
      dollar_signs: 2,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: true,
      offers_first_party_delivery: true,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.6,
      aggregated_rating_count: 842,
      supports_upc_codes: true,
      max_delivery_miles: 10,
      base_eta_min: 35,
      base_eta_max: 55,
      sales_tax_percent: 5.5,
      order_minimum: 1500,
      order_maximum: 60000,
      delivery_fee_flat: 399,
      service_fee_percent: 5,
      service_fee_min: 199,
      service_fee_max: 799,
      small_order_fee_flat: 299,
      categories: buildGroceryCatalog("safeway", -35, { includeOatMilk: true }),
    },
    {
      _id: "store-wholefoods-1",
      menu_id: "menu-wholefoods-1",
      name: "Whole Foods Market",
      phone_number: 15135550203,
      address: {
        street_addr: "2450 Riverview Pkwy",
        street_addr_2: "Suite B",
        city: "Oakridge",
        state: "OH",
        zipcode: "45208",
        country: "US",
        latitude: 39.1185,
        longitude: -84.519,
      },
      type: "grocery",
      description: "Natural and organic grocery market with chef-prepared foods.",
      local_hours: makeLocalHours("08:00AM - 10:00PM", "08:30AM - 09:30PM"),
      cuisines: ["Grocery", "Organic", "Natural"],
      food_photos: ["https://cdn.mealme.emu/stores/wholefoods-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/wholefoods-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/wholefoods-store.jpg"],
      dollar_signs: 3,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: true,
      offers_first_party_delivery: false,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.8,
      aggregated_rating_count: 1290,
      supports_upc_codes: true,
      max_delivery_miles: 10,
      base_eta_min: 40,
      base_eta_max: 60,
      sales_tax_percent: 5.5,
      order_minimum: 2000,
      order_maximum: 75000,
      delivery_fee_flat: 599,
      service_fee_percent: 6,
      service_fee_min: 250,
      service_fee_max: 999,
      small_order_fee_flat: 399,
      categories: buildGroceryCatalog("wholefoods", 80, { includeOatMilk: true, includeOrganic: true }),
    },
    {
      _id: "store-traderjoes-1",
      menu_id: "menu-traderjoes-1",
      name: "Trader Joe's",
      phone_number: 15135550204,
      address: {
        street_addr: "3100 Cedar Commons",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45209",
        country: "US",
        latitude: 39.115,
        longitude: -84.501,
      },
      type: "grocery",
      description: "Neighborhood specialty grocer (in-store shopping only; no delivery or pickup).",
      local_hours: makeLocalHours("08:00AM - 09:00PM", "Closed"),
      cuisines: ["Grocery", "Specialty"],
      food_photos: ["https://cdn.mealme.emu/stores/traderjoes-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/traderjoes-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/traderjoes-store.jpg"],
      dollar_signs: 2,
      pickup_enabled: false,
      delivery_enabled: false,
      is_open: true,
      offers_first_party_delivery: false,
      offers_third_party_delivery: false,
      weighted_rating_value: 4.9,
      aggregated_rating_count: 2150,
      supports_upc_codes: false,
      max_delivery_miles: 0,
      base_eta_min: 0,
      base_eta_max: 0,
      sales_tax_percent: 5.5,
      order_minimum: 0,
      order_maximum: 0,
      delivery_fee_flat: 0,
      service_fee_percent: 0,
      service_fee_min: 0,
      service_fee_max: 0,
      small_order_fee_flat: 0,
      categories: buildGroceryCatalog("traderjoes", -20, { includeOatMilk: false }),
    },
  ];
}

function createSeedRestaurantStores(): readonly MealMeStoreSeed[] {
  return [
    {
      _id: "store-homestead-1",
      menu_id: "menu-homestead-1",
      name: "Homestead Kitchen & Soup",
      phone_number: 15135550205,
      address: {
        street_addr: "618 Walnut Ave",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45202",
        country: "US",
        latitude: 39.107,
        longitude: -84.5095,
      },
      type: "restaurant",
      description: "Scratch-made soups, warm homestyle dinners, and gentle senior-friendly portions.",
      local_hours: makeLocalHours("10:30AM - 09:00PM", "10:30AM - 08:45PM"),
      cuisines: ["American", "Soup", "Comfort Food"],
      food_photos: ["https://cdn.mealme.emu/stores/homestead-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/homestead-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/homestead-store.jpg"],
      dollar_signs: 2,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: true,
      offers_first_party_delivery: true,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.8,
      aggregated_rating_count: 418,
      supports_upc_codes: false,
      max_delivery_miles: 8,
      base_eta_min: 25,
      base_eta_max: 40,
      sales_tax_percent: 7.5,
      order_minimum: 1000,
      order_maximum: 30000,
      delivery_fee_flat: 299,
      service_fee_percent: 5,
      service_fee_min: 150,
      service_fee_max: 599,
      small_order_fee_flat: 200,
      categories: buildRestaurantCatalog("homestead", 0),
    },
    {
      _id: "store-maplediner-1",
      menu_id: "menu-maplediner-1",
      name: "Maple Street Diner",
      phone_number: 15135550206,
      address: {
        street_addr: "430 Maple Street",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45202",
        country: "US",
        latitude: 39.104,
        longitude: -84.513,
      },
      type: "restaurant",
      description: "Classic neighborhood diner serving hot breakfasts, soups, and roasted entrees.",
      local_hours: makeLocalHours("07:00AM - 08:30PM", "07:30AM - 08:00PM"),
      cuisines: ["American", "Diner", "Comfort Food"],
      food_photos: ["https://cdn.mealme.emu/stores/maplediner-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/maplediner-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/maplediner-store.jpg"],
      dollar_signs: 1,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: true,
      offers_first_party_delivery: false,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.5,
      aggregated_rating_count: 612,
      supports_upc_codes: false,
      max_delivery_miles: 8,
      base_eta_min: 20,
      base_eta_max: 35,
      sales_tax_percent: 7.5,
      order_minimum: 1200,
      order_maximum: 25000,
      delivery_fee_flat: 349,
      service_fee_percent: 5,
      service_fee_min: 150,
      service_fee_max: 599,
      small_order_fee_flat: 200,
      categories: buildRestaurantCatalog("maplediner", -100),
    },
    {
      _id: "store-closed-bakery-1",
      menu_id: "menu-closed-bakery-1",
      name: "Sunrise Corner Bakery",
      phone_number: 15135550207,
      address: {
        street_addr: "715 Linden Dr",
        street_addr_2: "",
        city: "Oakridge",
        state: "OH",
        zipcode: "45202",
        country: "US",
        latitude: 39.1082,
        longitude: -84.5105,
      },
      type: "restaurant",
      description: "Early-morning neighborhood bakery (closed fixture for testing 406).",
      local_hours: makeLocalHours("06:00AM - 02:00PM", "06:30AM - 01:30PM"),
      cuisines: ["Bakery", "Cafe"],
      food_photos: ["https://cdn.mealme.emu/stores/sunrise-food.jpg"],
      logo_photos: ["https://cdn.mealme.emu/stores/sunrise-logo.png"],
      store_photos: ["https://cdn.mealme.emu/stores/sunrise-store.jpg"],
      dollar_signs: 2,
      pickup_enabled: true,
      delivery_enabled: true,
      is_open: false,
      offers_first_party_delivery: false,
      offers_third_party_delivery: true,
      weighted_rating_value: 4.7,
      aggregated_rating_count: 185,
      supports_upc_codes: false,
      max_delivery_miles: 6,
      base_eta_min: 25,
      base_eta_max: 40,
      sales_tax_percent: 7.5,
      order_minimum: 1000,
      order_maximum: 20000,
      delivery_fee_flat: 299,
      service_fee_percent: 5,
      service_fee_min: 150,
      service_fee_max: 499,
      small_order_fee_flat: 200,
      categories: buildRestaurantCatalog("sunrise", 50),
    },
  ];
}

export function createSeedMealMeStores(): readonly MealMeStoreSeed[] {
  return [...createSeedGroceryStores(), ...createSeedRestaurantStores()];
}

export const MEALME_PROMO_RULES: Readonly<Record<string, MealMePromoRule>> = {
  SAVE5: {
    code: "SAVE5",
    description: "$5 off orders of $15 or more",
    discount_flat: 500,
    discount_percent: 0,
    free_delivery: false,
    min_subtotal_cents: 1500,
    max_discount_cents: 500,
  },
  FREEDELIV: {
    code: "FREEDELIV",
    description: "Free delivery fee waiver",
    discount_flat: 0,
    discount_percent: 0,
    free_delivery: true,
    min_subtotal_cents: 1000,
    max_discount_cents: 1500,
  },
  SENIOR10: {
    code: "SENIOR10",
    description: "10% senior savings discount (up to $15)",
    discount_flat: 0,
    discount_percent: 10,
    free_delivery: false,
    min_subtotal_cents: 1000,
    max_discount_cents: 1500,
  },
};

export const MEALME_GEOCODE_FIXTURES: readonly MealMeGeocodeFixture[] = [
  {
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
  },
  {
    formatted_address: "880 Sycamore Lane, Apt 4B, Oakridge, OH 45202",
    street_num: "880",
    street_name: "Sycamore Lane",
    apt_num: "4B",
    city: "Oakridge",
    state: "OH",
    zipcode: "45202",
    country: "US",
    latitude: 39.1095,
    longitude: -84.515,
  },
  {
    formatted_address: "999 Remote Mountain Rd, Faraway, OH 45999",
    street_num: "999",
    street_name: "Remote Mountain Rd",
    apt_num: "",
    city: "Faraway",
    state: "OH",
    zipcode: "45999",
    country: "US",
    latitude: 40.5,
    longitude: -82.0,
  },
];
