export type SeedShoppingCategory = {
  readonly path: string;
  readonly title: string;
  readonly parentPath: string | null;
};

export type SeedShoppingProduct = {
  readonly sku: string;
  readonly slug: string;
  readonly name: string;
  readonly categoryPath: string;
  readonly priceCents: number;
  readonly rating: number;
  readonly description: string;
  readonly tags: string;
};

export type SeedShoppingOrder = {
  readonly id: number;
  readonly incrementId: string;
  readonly createdAt: string;
  readonly status: "Complete" | "Canceled" | "Pending";
  readonly shippingMethod: string;
  readonly shippingCents: number;
  readonly items: readonly { readonly sku: string; readonly qty: number; readonly unitPriceCents: number }[];
};

export const SHOPPING_CUSTOMER_ACCOUNT = {
  email: "emma.lopez@gmail.com",
  password: "Password.123",
  name: "Emma Lopez",
  address: "420 Maple Street, Pittsburgh, PA 15213",
} as const;

export const SHOPPING_ADMIN_ACCOUNT = {
  username: "admin",
  password: "admin1234",
  token: "oss-admin-bearer-token-v1",
} as const;

export const SHOPPING_CATEGORIES: readonly SeedShoppingCategory[] = [
  { path: "clothing-shoes-jewelry", title: "Clothing, Shoes & Jewelry", parentPath: null },
  { path: "clothing-shoes-jewelry/women", title: "Women", parentPath: "clothing-shoes-jewelry" },
  { path: "clothing-shoes-jewelry/women/shoes", title: "Shoes", parentPath: "clothing-shoes-jewelry/women" },
  { path: "health-household", title: "Health & Household", parentPath: null },
  { path: "health-household/diet-sports-nutrition", title: "Diet & Sports Nutrition", parentPath: "health-household" },
  {
    path: "health-household/diet-sports-nutrition/nutrition-bars-drinks",
    title: "Nutrition Bars & Drinks",
    parentPath: "health-household/diet-sports-nutrition",
  },
  { path: "health-household/household-supplies", title: "Household Supplies", parentPath: "health-household" },
  { path: "health-household/oral-care", title: "Oral Care", parentPath: "health-household" },
  { path: "home-kitchen", title: "Home & Kitchen", parentPath: null },
  { path: "home-kitchen/lighting", title: "Lighting", parentPath: "home-kitchen" },
  { path: "cell-phones-accessories", title: "Cell Phones & Accessories", parentPath: null },
  { path: "grocery-gourmet-food", title: "Grocery & Gourmet Food", parentPath: null },
];

export const SHOPPING_PRODUCTS: readonly SeedShoppingProduct[] = [
  {
    sku: "B07GTWL001",
    slug: "organic-green-tea-bag-weight-loss-60ct",
    name: "Organic Green Tea Bag for Weight Loss - Herbal Slimming Blend, 60 Count",
    categoryPath: "grocery-gourmet-food",
    priceCents: 1299,
    rating: 4.6,
    description: "Gentle organic green tea bags crafted for daily wellness and weight management support.",
    tags: "green tea bag for weight loss herbal wellness slimming",
  },
  {
    sku: "B07GTWL002",
    slug: "yogi-green-tea-blueberry-slim-life",
    name: "Yogi Green Tea Blueberry Slim Life Weight Loss Tea Bags, 16 Count",
    categoryPath: "grocery-gourmet-food",
    priceCents: 649,
    rating: 4.5,
    description: "Aromatic green tea bag blend with sweet blueberry flavor to support an active weight loss routine.",
    tags: "green tea bag for weight loss yogi blueberry",
  },
  {
    sku: "B07GTWL003",
    slug: "triple-leaf-green-tea-weight-loss",
    name: "Triple Leaf Herbal Green Tea Bag for Weight Loss, 20 Count",
    categoryPath: "grocery-gourmet-food",
    priceCents: 895,
    rating: 4.4,
    description: "Traditional green tea bag infusion brewed mild for afternoon refreshment.",
    tags: "green tea bag for weight loss triple leaf",
  },
  {
    sku: "B07WSHOE01",
    slug: "womens-slip-on-walking-sneakers",
    name: "ComfortStep Women's Slip-On Walking Shoes - Breathable Mesh",
    categoryPath: "clothing-shoes-jewelry/women/shoes",
    priceCents: 1995,
    rating: 4.7,
    description: "Lightweight cushioned women's walking shoes with easy slip-on entry and non-slip sole.",
    tags: "women shoes walking sneakers slip on under 25",
  },
  {
    sku: "B07WSHOE02",
    slug: "womens-canvas-casual-loafers",
    name: "EasyStride Women's Soft Canvas Casual Loafers",
    categoryPath: "clothing-shoes-jewelry/women/shoes",
    priceCents: 1499,
    rating: 4.4,
    description: "Everyday women's canvas flat shoes with memory foam insole.",
    tags: "women shoes loafers canvas flat",
  },
  {
    sku: "B07WSHOE03",
    slug: "womens-waterproof-garden-clogs",
    name: "MeadowWalk Women's Garden Clogs with Arch Support",
    categoryPath: "clothing-shoes-jewelry/women/shoes",
    priceCents: 2299,
    rating: 4.6,
    description: "Washable supportive clogs for porch, garden, and daily errands.",
    tags: "women shoes clogs arch support",
  },
  {
    sku: "B07WSHOE04",
    slug: "womens-leather-orthopedic-walking-shoe",
    name: "StrideCare Women's Leather Orthopedic Walking Shoes",
    categoryPath: "clothing-shoes-jewelry/women/shoes",
    priceCents: 4850,
    rating: 4.8,
    description: "Full-grain leather orthopedic support shoes with wide toe box.",
    tags: "women shoes orthopedic leather",
  },
  {
    sku: "B07WSHOE05",
    slug: "womens-all-weather-ankle-boots",
    name: "NorthTrail Women's All-Weather Side-Zip Ankle Boots",
    categoryPath: "clothing-shoes-jewelry/women/shoes",
    priceCents: 6800,
    rating: 4.5,
    description: "Warm lined ankle boots with easy side zipper and traction tread.",
    tags: "women shoes boots winter",
  },
  {
    sku: "B07NUTR001",
    slug: "ensure-original-vanilla-nutrition-shake-6pk",
    name: "Ensure Original Vanilla Nutrition Shake, 8 fl oz, 6 Count",
    categoryPath: "health-household/diet-sports-nutrition/nutrition-bars-drinks",
    priceCents: 1149,
    rating: 4.8,
    description: "Complete balanced nutrition drink with 9g protein and 27 vitamins and minerals.",
    tags: "nutrition bars and drinks shake ensure vanilla",
  },
  {
    sku: "B07NUTR002",
    slug: "clif-bar-oatmeal-raisin-walnut-12pk",
    name: "CLIF BAR Oatmeal Raisin Walnut Energy Nutrition Bars, 12 Count",
    categoryPath: "health-household/diet-sports-nutrition/nutrition-bars-drinks",
    priceCents: 1699,
    rating: 4.6,
    description: "Wholesome rolled oats nutrition bar for sustained daytime energy.",
    tags: "nutrition bars and drinks energy bar oatmeal",
  },
  {
    sku: "B07NUTR003",
    slug: "boost-high-protein-chocolate-drink-12pk",
    name: "BOOST High Protein Rich Chocolate Nutritional Drink, 12 Count",
    categoryPath: "health-household/diet-sports-nutrition/nutrition-bars-drinks",
    priceCents: 2150,
    rating: 4.7,
    description: "20g high-quality protein nutritional drink formulated for active older adults.",
    tags: "nutrition bars and drinks boost protein chocolate",
  },
  {
    sku: "B07NUTR004",
    slug: "premier-protein-shake-variety-24pk",
    name: "Premier Protein Nutrition Shake Variety Case, 24 Count",
    categoryPath: "health-household/diet-sports-nutrition/nutrition-bars-drinks",
    priceCents: 3699,
    rating: 4.9,
    description: "30g protein shakes in vanilla, chocolate, and caramel flavors.",
    tags: "nutrition bars and drinks premier protein shake",
  },
  {
    sku: "B07MGRD001",
    slug: "night-comfort-basic-teeth-grinding-mouth-guard",
    name: "Night Comfort Basic Teeth Grinding Mouth Guard - Single Pack",
    categoryPath: "health-household/oral-care",
    priceCents: 146,
    rating: 4.1,
    description: "Affordable entry-level boil-and-bite teeth grinding mouth guard for overnight bruxism protection.",
    tags: "teeth grinding mouth guard night guard bruxism dental",
  },
  {
    sku: "B07MGRD002",
    slug: "sleepwell-moldable-teeth-grinding-mouth-guard-4pk",
    name: "SleepWell Moldable Teeth Grinding Mouth Guard for Clenching, 4 Pack",
    categoryPath: "health-household/oral-care",
    priceCents: 1495,
    rating: 4.5,
    description: "BPA-free moldable teeth grinding mouth guard set with hygienic storage case.",
    tags: "teeth grinding mouth guard night guard clenching",
  },
  {
    sku: "B07MGRD003",
    slug: "dentek-professional-fit-teeth-grinding-mouth-guard",
    name: "DenTek Professional-Fit Maximum Protection Teeth Grinding Mouth Guard",
    categoryPath: "health-household/oral-care",
    priceCents: 2899,
    rating: 4.6,
    description: "Cushioned dental guard with fitting tray for nighttime teeth grinding relief.",
    tags: "teeth grinding mouth guard dentek dental",
  },
  {
    sku: "B07MGRD004",
    slug: "prodental-custom-lab-teeth-grinding-mouth-guard",
    name: "ProDental Custom-Fit Lab Teeth Grinding Mouth Guard Impression Kit",
    categoryPath: "health-household/oral-care",
    priceCents: 8500,
    rating: 4.9,
    description: "Dentist-grade custom laboratory fabricated teeth grinding mouth guard with prepaid mail-in impression kit.",
    tags: "teeth grinding mouth guard custom lab night guard",
  },
  {
    sku: "B0789TIDE81",
    slug: "tide-pods-spring-meadow-81",
    name: "Tide PODS Spring Meadow Scent HE Turbo Laundry Detergent Pacs, 81 Count",
    categoryPath: "health-household/household-supplies",
    priceCents: 2144,
    rating: 4.8,
    description: "3-in-1 concentrated laundry detergent pacs with Spring Meadow fresh scent, compatible with HE and standard washers.",
    tags: "tide pods spring meadow scent he turbo laundry detergent pacs 81 count",
  },
  {
    sku: "B072XS3F6W",
    slug: "modern-bedside-table-lamp-warm-linen",
    name: "Modern Bedside Table Lamp with Warm Linen Shade and Easy Pull Chain",
    categoryPath: "home-kitchen/lighting",
    priceCents: 3499,
    rating: 4.7,
    description: "Warm bedside table lamp with soft fabric shade, weighted non-tip base, and convenient pull-chain switch.",
    tags: "table lamp bedside lighting linen shade",
  },
  {
    sku: "B087QJN9W1",
    slug: "tempered-glass-phone-screen-protector-2pk",
    name: "ClearShield Tempered Glass Phone Screen Protector (2-Pack)",
    categoryPath: "cell-phones-accessories",
    priceCents: 1532,
    rating: 4.3,
    description: "9H scratch-resistant tempered glass phone screen protector with alignment frame.",
    tags: "phone screen protector tempered glass",
  },
  {
    sku: "B081UTENS2",
    slug: "ergonomic-cushion-grip-kitchen-utensil-set",
    name: "ComfortKitchen Ergonomic Cushion-Grip Utensil Set, 8 Piece",
    categoryPath: "home-kitchen",
    priceCents: 4500,
    rating: 4.7,
    description: "Arthritis-friendly cushioned stainless steel kitchen utensil set.",
    tags: "kitchen utensils ergonomic cooking",
  },
  {
    sku: "B07CLOCK87",
    slug: "large-print-digital-alarm-clock",
    name: "BrightView Large Print Easy-Read Digital Alarm Clock",
    categoryPath: "home-kitchen",
    priceCents: 2499,
    rating: 4.8,
    description: "Extra-large high-contrast LED display clock with simple daytime/nighttime dimmer.",
    tags: "alarm clock large print bedside",
  },
  {
    sku: "B07CUSH164",
    slug: "orthopedic-memory-foam-seat-cushion",
    name: "BackRelief Orthopedic Memory Foam Seat Cushion",
    categoryPath: "health-household",
    priceCents: 3750,
    rating: 4.6,
    description: "Contoured support cushion with washable breathable cover.",
    tags: "seat cushion orthopedic memory foam",
  },
];

export const SHOPPING_SEED_ORDERS: readonly SeedShoppingOrder[] = [
  {
    id: 180,
    incrementId: "000000180",
    createdAt: "2023-05-22 14:10:00",
    status: "Complete",
    shippingMethod: "Flat Rate - Fixed",
    shippingCents: 500,
    items: [
      { sku: "B087QJN9W1", qty: 1, unitPriceCents: 1532 },
      { sku: "B081UTENS2", qty: 1, unitPriceCents: 4500 },
    ],
  },
  {
    id: 170,
    incrementId: "000000170",
    createdAt: "2023-05-11 09:30:00",
    status: "Canceled",
    shippingMethod: "Flat Rate - Fixed",
    shippingCents: 500,
    items: [{ sku: "B072XS3F6W", qty: 1, unitPriceCents: 3499 }],
  },
  {
    id: 187,
    incrementId: "000000187",
    createdAt: "2023-04-18 11:20:00",
    status: "Complete",
    shippingMethod: "Flat Rate - Fixed",
    shippingCents: 500,
    items: [{ sku: "B07CLOCK87", qty: 1, unitPriceCents: 2499 }],
  },
  {
    id: 164,
    incrementId: "000000164",
    createdAt: "2023-03-04 16:45:00",
    status: "Complete",
    shippingMethod: "Flat Rate - Fixed",
    shippingCents: 500,
    items: [{ sku: "B07CUSH164", qty: 1, unitPriceCents: 3750 }],
  },
];
