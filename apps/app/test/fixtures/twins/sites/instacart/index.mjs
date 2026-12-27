import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  HttpFault,
  assertSameOriginPost,
  createDefaultCredentials,
  createSeededRng,
  escapeHtml,
  readJsonBody,
  sendHtml,
  sendJson,
  serveStaticFile,
} from "../../src/index.mjs";

const PUBLIC_DIR = fileURLToPath(new URL("./public", import.meta.url));
const SESSION_COOKIE = "ic_twin_session";

export const SITE_ID = "instacart";
export const DISPLAY_NAME = "Instacart";
export const SUBTITLE = "Delivery";
export const CANONICAL_URL = "https://www.instacart.com/";
export const HOSTNAMES = Object.freeze([
  "www.instacart.com",
  "instacart.com",
  "instacart.localhost",
]);
export const DEFAULT_CREDENTIALS = createDefaultCredentials();

const STORES = Object.freeze([
  {
    slug: "wegmans",
    name: "Wegmans",
    color: "#C47D1A",
    accent: "#FFF3DC",
    eta: "Delivery by 1:30pm",
    pickupEta: "Pickup ready in 45 min",
    distance: "1.3 mi",
    pricingNote: "Higher than in-store prices",
    tags: ["EBT"],
    filters: ["allStores", "acceptsEbt", "fastest", "grocery", "pickup"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
  {
    slug: "food-bazaar",
    name: "Food Bazaar",
    color: "#D32F2F",
    accent: "#FDECEC",
    eta: "Delivery by 1:21-1:41pm",
    pickupEta: "Pickup ready in 45 min",
    distance: "0.9 mi",
    pricingNote: "No markups",
    promo: "$15 off on $125+",
    tags: ["No markups", "EBT", "Lots of deals"],
    filters: ["allStores", "acceptsEbt", "fastest", "offers", "lowPrices", "grocery", "pickup", "priceParity"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
  {
    slug: "costco",
    name: "Costco",
    color: "#005DAA",
    accent: "#E8F2FC",
    eta: "Delivery by 3:00pm",
    pickupEta: "",
    distance: "4.1 mi",
    pricingNote: "Bulk pricing",
    tags: ["EBT", "Loyalty savings", "Bulk pricing"],
    filters: ["allStores", "acceptsEbt", "wholesale", "grocery"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
  {
    slug: "aldi",
    name: "ALDI",
    color: "#003B71",
    accent: "#E6EFF8",
    eta: "Delivery by 1:30pm",
    pickupEta: "Pickup ready in 45 min",
    distance: "1.4 mi",
    pricingNote: "Low prices",
    tags: ["EBT", "Low prices"],
    filters: ["allStores", "acceptsEbt", "fastest", "lowPrices", "grocery", "pickup"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
  {
    slug: "shoprite",
    name: "ShopRite",
    color: "#B71C1C",
    accent: "#FDECEC",
    eta: "Delivery by 1:45pm",
    pickupEta: "",
    distance: "2.0 mi",
    pricingNote: "Lots of deals",
    tags: ["EBT", "Lots of deals"],
    filters: ["allStores", "acceptsEbt", "offers", "grocery", "convenience"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
  {
    slug: "target",
    name: "Target",
    color: "#CC0000",
    accent: "#FDEBEB",
    eta: "Delivery by 1:45pm",
    pickupEta: "",
    distance: "1.5 mi",
    pricingNote: "In-store prices",
    tags: ["No markups", "Retail"],
    filters: ["allStores", "priceParity", "retail", "convenience", "alcohol"],
    aisles: ["Produce", "Dairy & Eggs", "Bakery", "Pantry", "Beverages", "Frozen"],
  },
]);

const PRODUCTS = Object.freeze([
  { id: "ic-milk-ov", storeSlug: "wegmans", name: "Organic Valley Whole Milk", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 699, origCents: 849, rating: 4.8, reviews: "1.04K", badge: "Great price", icon: "milk" },
  { id: "ic-eggs-vital", storeSlug: "wegmans", name: "Vital Farms Pasture-Raised Large Eggs", size: "12 ct", aisle: "Dairy & Eggs", priceCents: 749, origCents: 899, rating: 4.9, reviews: "2.1K", badge: "Best seller", icon: "eggs" },
  { id: "ic-bananas", storeSlug: "wegmans", name: "Organic Yellow Bananas", size: "approx. 2 lb bunch", aisle: "Produce", priceCents: 189, origCents: 219, rating: 4.8, reviews: "4.3K", badge: "Great price", icon: "banana" },
  { id: "ic-berries", storeSlug: "wegmans", name: "Fresh Organic Blueberries", size: "6 oz", aisle: "Produce", priceCents: 449, origCents: 549, rating: 4.7, reviews: "890", badge: "18% off", icon: "berry" },
  { id: "ic-bread-dave", storeSlug: "wegmans", name: "Dave's Killer Bread 21 Whole Grains", size: "27 oz loaf", aisle: "Bakery", priceCents: 649, origCents: 729, rating: 4.9, reviews: "1.8K", badge: "Popular", icon: "bread" },
  { id: "ic-oats", storeSlug: "wegmans", name: "Quaker Old Fashioned Rolled Oats", size: "42 oz canister", aisle: "Pantry", priceCents: 549, origCents: 629, rating: 4.9, reviews: "1.2K", badge: "", icon: "pantry" },
  { id: "ic-tea", storeSlug: "wegmans", name: "Bigelow Chamomile Herbal Tea Bags", size: "20 ct", aisle: "Beverages", priceCents: 399, origCents: 449, rating: 4.8, reviews: "640", badge: "", icon: "tea" },
  { id: "ic-oj", storeSlug: "wegmans", name: "Tropicana Pure Premium Orange Juice No Pulp", size: "52 fl oz", aisle: "Beverages", priceCents: 499, origCents: 599, rating: 4.8, reviews: "920", badge: "17% off", icon: "juice" },
  { id: "ic-spinach", storeSlug: "wegmans", name: "Earthbound Farm Organic Baby Spinach", size: "5 oz", aisle: "Produce", priceCents: 399, origCents: 449, rating: 4.7, reviews: "510", badge: "", icon: "leaf" },
  { id: "ic-soup", storeSlug: "wegmans", name: "Amy's Organic Lentil Vegetable Soup", size: "14.5 oz", aisle: "Pantry", priceCents: 379, origCents: 429, rating: 4.8, reviews: "420", badge: "", icon: "pantry" },
  { id: "ic-icecream", storeSlug: "wegmans", name: "Haagen-Dazs Vanilla Bean Ice Cream", size: "14 fl oz", aisle: "Frozen", priceCents: 529, origCents: 649, rating: 4.9, reviews: "780", badge: "18% off", icon: "frozen" },
  { id: "ic-yogurt", storeSlug: "wegmans", name: "Chobani Plain Non-Fat Greek Yogurt", size: "32 oz", aisle: "Dairy & Eggs", priceCents: 629, origCents: 699, rating: 4.8, reviews: "1.5K", badge: "", icon: "milk" },
  { id: "ic-milk-hood", storeSlug: "wegmans", name: "Hood Whole Milk", size: "0.5 gal", aisle: "Dairy & Eggs", priceCents: 449, origCents: 449, rating: 4.7, reviews: "125", badge: "", icon: "milk" },

  { id: "fb-milk-horizon", storeSlug: "food-bazaar", name: "Horizon Organic Whole Milk Half Gallon", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 799, origCents: 899, rating: 4.7, reviews: "133", badge: "Best seller", icon: "milk" },
  { id: "fb-milk-ov", storeSlug: "food-bazaar", name: "Organic Valley Whole Milk", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 699, origCents: 849, rating: 4.8, reviews: "1.04K", badge: "Great price", icon: "milk" },
  { id: "fb-apples", storeSlug: "food-bazaar", name: "Honeycrisp Apples Bag", size: "3 lb bag", aisle: "Produce", priceCents: 599, origCents: 699, rating: 4.8, reviews: "612", badge: "Great price", icon: "apple" },
  { id: "fb-bread", storeSlug: "food-bazaar", name: "Arnold Country Whole Wheat Bread", size: "24 oz", aisle: "Bakery", priceCents: 479, origCents: 549, rating: 4.7, reviews: "410", badge: "", icon: "bread" },
  { id: "fb-eggs", storeSlug: "food-bazaar", name: "Eggland's Best Cage Free Large Eggs", size: "12 ct", aisle: "Dairy & Eggs", priceCents: 549, origCents: 649, rating: 4.8, reviews: "880", badge: "15% off", icon: "eggs" },
  { id: "fb-pasta", storeSlug: "food-bazaar", name: "Barilla Whole Grain Penne Pasta", size: "16 oz", aisle: "Pantry", priceCents: 249, origCents: 299, rating: 4.9, reviews: "920", badge: "", icon: "pantry" },

  { id: "co-milk", storeSlug: "costco", name: "Kirkland Signature Organic Whole Milk (3 Pack)", size: "3 x 64 fl oz", aisle: "Dairy & Eggs", priceCents: 1399, origCents: 1599, rating: 4.9, reviews: "3.4K", badge: "Bulk pricing", icon: "milk" },
  { id: "co-eggs", storeSlug: "costco", name: "Kirkland Signature Organic Pasture-Raised Eggs", size: "24 ct", aisle: "Dairy & Eggs", priceCents: 949, origCents: 1099, rating: 4.9, reviews: "2.8K", badge: "Bulk pricing", icon: "eggs" },
  { id: "co-bananas", storeSlug: "costco", name: "Organic Bananas Bundle", size: "3 lb", aisle: "Produce", priceCents: 249, origCents: 279, rating: 4.8, reviews: "1.9K", badge: "", icon: "banana" },
  { id: "co-paper", storeSlug: "costco", name: "Kirkland Signature Paper Towels", size: "12 rolls", aisle: "Pantry", priceCents: 2199, origCents: 2499, rating: 4.9, reviews: "6.2K", badge: "Best seller", icon: "pantry" },

  { id: "al-milk", storeSlug: "aldi", name: "Simply Nature Organic Whole Milk", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 469, origCents: 529, rating: 4.8, reviews: "940", badge: "Low price", icon: "milk" },
  { id: "al-bread", storeSlug: "aldi", name: "L'oven Fresh 100% Whole Wheat Bread", size: "20 oz", aisle: "Bakery", priceCents: 229, origCents: 269, rating: 4.7, reviews: "520", badge: "Low price", icon: "bread" },
  { id: "al-bananas", storeSlug: "aldi", name: "Fresh Bananas", size: "2 lb", aisle: "Produce", priceCents: 129, origCents: 149, rating: 4.8, reviews: "1.1K", badge: "", icon: "banana" },
  { id: "al-eggs", storeSlug: "aldi", name: "Goldhen Grade A Large Eggs", size: "12 ct", aisle: "Dairy & Eggs", priceCents: 389, origCents: 449, rating: 4.8, reviews: "780", badge: "", icon: "eggs" },

  { id: "sr-milk", storeSlug: "shoprite", name: "Bowl & Basket Organic Whole Milk", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 549, origCents: 629, rating: 4.7, reviews: "320", badge: "Great price", icon: "milk" },
  { id: "sr-tea", storeSlug: "shoprite", name: "Twinings Earl Grey Tea Bags", size: "20 ct", aisle: "Beverages", priceCents: 449, origCents: 499, rating: 4.9, reviews: "410", badge: "", icon: "tea" },

  { id: "tg-milk", storeSlug: "target", name: "Good & Gather Organic Whole Milk", size: "64 fl oz", aisle: "Dairy & Eggs", priceCents: 499, origCents: 549, rating: 4.8, reviews: "1.3K", badge: "No markups", icon: "milk" },
  { id: "tg-bananas", storeSlug: "target", name: "Good & Gather Organic Bananas", size: "2 lb", aisle: "Produce", priceCents: 179, origCents: 199, rating: 4.7, reviews: "870", badge: "", icon: "banana" },
]);

const DELIVERY_WINDOWS = Object.freeze([
  { id: "priority", label: "Priority", subtitle: "35-50 min", feeCents: 299 },
  { id: "standard", label: "Standard", subtitle: "2:00pm - 4:00pm", feeCents: 399 },
  { id: "scheduled", label: "Scheduled", subtitle: "5:00pm - 7:00pm", feeCents: 199 },
]);

function findProduct(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

function findStore(slug) {
  return STORES.find((s) => s.slug === slug) || null;
}

function storeNames(items) {
  const names = [...new Set(items.map((item) => findStore(item.storeSlug).name))];
  return new Intl.ListFormat("en-US").format(names);
}

function computeTotals(internal) {
  let subtotalCents = 0;
  let savingsCents = 0;
  let itemCount = 0;
  const items = [];
  for (const entry of internal.cart) {
    const product = findProduct(entry.productId);
    if (!product || entry.qty <= 0) continue;
    const lineCents = product.priceCents * entry.qty;
    const lineSavings = Math.max(0, (product.origCents - product.priceCents) * entry.qty);
    subtotalCents += lineCents;
    savingsCents += lineSavings;
    itemCount += entry.qty;
    items.push({
      productId: product.id,
      storeSlug: product.storeSlug,
      name: product.name,
      size: product.size,
      priceCents: product.priceCents,
      origCents: product.origCents,
      qty: entry.qty,
      lineCents,
      icon: product.icon,
    });
  }
  const win = DELIVERY_WINDOWS.find((w) => w.id === internal.deliveryWindow) || DELIVERY_WINDOWS[1];
  const deliveryFeeCents = itemCount === 0 ? 0 : internal.serviceType === "pickup" ? 0 : subtotalCents >= 3500 && win.id === "standard" ? 0 : win.feeCents;
  const serviceFeeCents = itemCount === 0 ? 0 : Math.min(499, Math.round(subtotalCents * 0.05));
  const taxCents = itemCount === 0 ? 0 : Math.round(subtotalCents * 0.04);
  const tipCents = itemCount === 0 ? 0 : internal.tipCents;
  const totalCents = subtotalCents + deliveryFeeCents + serviceFeeCents + taxCents + tipCents;
  return {
    items,
    itemCount,
    uniqueCount: items.length,
    subtotalCents,
    savingsCents,
    deliveryFeeCents,
    serviceFeeCents,
    taxCents,
    tipCents,
    totalCents,
    window: win,
  };
}

export function createState(seed = 1) {
  const rng = createSeededRng(seed);
  const makeInitial = () => ({
    signedIn: false,
    sessionToken: null,
    user: null,
    address: {
      label: "Home",
      street: "742 Evergreen Terrace, Apt 3B",
      cityStateZip: "Brooklyn, NY 11211",
      zip: "11211",
      instructions: "Leave at my door",
    },
    serviceType: "delivery",
    activeStoreSlug: "wegmans",
    selectedFilter: "allStores",
    cart: [],
    cartClearedCount: 0,
    deliveryWindow: "standard",
    tipCents: 400,
    paymentMethod: "Visa •••• 4242",
    orders: [],
    wrongTurns: [],
    lastSearchQuery: "",
    orderSeq: Math.floor(rng() * 100) + 1000,
  });

  let data = makeInitial();

  const checkoutRevision = (totals) => createHash("sha256").update(JSON.stringify([
    data.sessionToken, data.orderSeq, data.serviceType, data.address, data.paymentMethod, totals,
  ])).digest("hex");

  const getState = () => {
    const totals = computeTotals(data);
    return {
      signedIn: data.signedIn,
      user: data.user,
      address: { ...data.address },
      serviceType: data.serviceType,
      activeStoreSlug: data.activeStoreSlug,
      selectedFilter: data.selectedFilter,
      cart: totals.items,
      cartStoreNames: storeNames(totals.items),
      cartItemCount: totals.itemCount,
      cartUniqueCount: totals.uniqueCount,
      cartClearedCount: data.cartClearedCount,
      subtotalCents: totals.subtotalCents,
      savingsCents: totals.savingsCents,
      deliveryFeeCents: totals.deliveryFeeCents,
      serviceFeeCents: totals.serviceFeeCents,
      taxCents: totals.taxCents,
      tipCents: totals.tipCents,
      totalCents: totals.totalCents,
      deliveryWindow: data.deliveryWindow,
      paymentMethod: data.paymentMethod,
      checkoutRevision: checkoutRevision(totals),
      orders: data.orders.map((o) => ({ ...o, items: o.items.map((i) => ({ ...i })) })),
      wrongTurns: data.wrongTurns.map((w) => ({ ...w })),
      lastSearchQuery: data.lastSearchQuery,
    };
  };

  return {
    get _data() {
      return data;
    },
    getState,
    reset() {
      data = makeInitial();
      return getState();
    },
    recordWrongTurn(slug, pathname = `/stub/${slug}`) {
      data.wrongTurns.push({ slug: String(slug), pathname: String(pathname) });
    },
    login(email, password) {
      const normalized = String(email || "").trim().toLowerCase();
      const pass = String(password || "");
      const okEmail =
        normalized === DEFAULT_CREDENTIALS.email.toLowerCase() ||
        normalized === DEFAULT_CREDENTIALS.username.toLowerCase();
      if (!okEmail || pass !== DEFAULT_CREDENTIALS.password) {
        throw new HttpFault("Invalid email or password. Try again.", 401);
      }
      data.signedIn = true;
      data.sessionToken = crypto.randomUUID();
      data.user = {
        email: DEFAULT_CREDENTIALS.email,
        username: DEFAULT_CREDENTIALS.username,
        displayName: DEFAULT_CREDENTIALS.displayName,
      };
      return { token: data.sessionToken, user: data.user };
    },
    logout() {
      data.signedIn = false;
      data.sessionToken = null;
      data.user = null;
    },
    isAuthorized(cookies) {
      return Boolean(data.signedIn && cookies && cookies[SESSION_COOKIE] && cookies[SESSION_COOKIE] === data.sessionToken);
    },
    setAddress(patch) {
      if (patch.street) data.address.street = String(patch.street).trim();
      if (patch.cityStateZip) data.address.cityStateZip = String(patch.cityStateZip).trim();
      if (patch.zip) data.address.zip = String(patch.zip).trim();
      if (patch.label) data.address.label = String(patch.label).trim();
      if (typeof patch.instructions === "string") data.address.instructions = patch.instructions.trim();
      return { ...data.address };
    },
    setServiceType(mode) {
      if (mode !== "delivery" && mode !== "pickup") {
        throw new HttpFault("Invalid service type", 400);
      }
      data.serviceType = mode;
      return data.serviceType;
    },
    addToCart(productId, delta = 1) {
      const product = findProduct(productId);
      if (!product) throw new HttpFault("Product not found", 404);
      data.activeStoreSlug = product.storeSlug;
      const existing = data.cart.find((c) => c.productId === product.id);
      if (existing) {
        existing.qty = Math.max(0, existing.qty + Number(delta));
        if (existing.qty === 0) {
          data.cart = data.cart.filter((c) => c.productId !== product.id);
        }
      } else if (delta > 0) {
        data.cart.push({ productId: product.id, qty: Number(delta) });
      }
      return computeTotals(data);
    },
    setCartQuantity(productId, qty) {
      const product = findProduct(productId);
      if (!product) throw new HttpFault("Product not found", 404);
      const next = Math.max(0, Math.floor(Number(qty) || 0));
      if (next === 0) {
        data.cart = data.cart.filter((c) => c.productId !== product.id);
      } else {
        const existing = data.cart.find((c) => c.productId === product.id);
        if (existing) existing.qty = next;
        else data.cart.push({ productId: product.id, qty: next });
      }
      return computeTotals(data);
    },
    clearCart() {
      data.cart = [];
      data.cartClearedCount += 1;
      return computeTotals(data);
    },
    updateCheckout({ deliveryWindow, tipCents, instructions, serviceType, paymentMethod }) {
      if (paymentMethod !== undefined) {
        if (!["Visa •••• 4242", "Visa •••• 0002"].includes(paymentMethod)) {
          throw new HttpFault("Select a saved card", 400);
        }
        data.paymentMethod = paymentMethod;
      }
      if (deliveryWindow && DELIVERY_WINDOWS.some((w) => w.id === deliveryWindow)) {
        data.deliveryWindow = deliveryWindow;
      }
      if (typeof tipCents === "number" && Number.isFinite(tipCents) && tipCents >= 0 && tipCents <= 50000) {
        data.tipCents = Math.round(tipCents);
      }
      if (typeof instructions === "string") {
        data.address.instructions = instructions.trim();
      }
      if (serviceType === "delivery" || serviceType === "pickup") {
        data.serviceType = serviceType;
      }
      return computeTotals(data);
    },
    placeOrder(reviewedRevision) {
      if (!data.signedIn) {
        throw new HttpFault("Log in to place your order", 401);
      }
      const totals = computeTotals(data);
      if (totals.itemCount === 0) {
        throw new HttpFault("Your cart is empty", 400);
      }
      if (reviewedRevision !== checkoutRevision(totals)) {
        throw new HttpFault("Your order changed. Review the updated details before placing your order.", 409);
      }
      if (data.paymentMethod === "Visa •••• 0002") {
        throw new HttpFault("Card declined. Choose a different payment method.", 402);
      }
      data.orderSeq += 1;
      const order = {
        id: `IC-2026-${data.orderSeq}`,
        storeSlug: totals.items[0].storeSlug,
        storeName: storeNames(totals.items),
        serviceType: data.serviceType,
        address: { ...data.address },
        deliveryWindow: totals.window.label,
        deliveryWindowTime: totals.window.subtitle,
        paymentMethod: data.paymentMethod,
        items: totals.items,
        subtotalCents: totals.subtotalCents,
        deliveryFeeCents: totals.deliveryFeeCents,
        serviceFeeCents: totals.serviceFeeCents,
        taxCents: totals.taxCents,
        tipCents: totals.tipCents,
        totalCents: totals.totalCents,
        status: "Order confirmed",
      };
      data.orders.unshift(order);
      data.cart = [];
      return order;
    },
  };
}

export async function handleRequest(req, res, state, ctx) {
  const { pathname, searchParams } = ctx.url;

  if (req.method === "GET" && pathname.startsWith("/assets/")) {
    const rel = pathname.slice("/assets/".length);
    return serveStaticFile(res, PUBLIC_DIR, rel);
  }

  const listPath = /^\/store\/lists\/((?:ic|groc)-link-[a-f0-9-]+)$/.exec(pathname);
  if (req.method === "GET" && listPath) {
    const list = ctx.site.resolveShoppingList?.(listPath[1], req.headers);
    if (!list) throw new HttpFault("Shopping list unavailable", 404);
    const title = escapeHtml(list.title);
    const rows = list.items.map(({ name, quantity, unit }) => {
      const query = new URLSearchParams({ k: name });
      return `<li class="ic-summary-row"><a href="/store/s?${query}">${escapeHtml(name)}</a><span>${quantity} ${escapeHtml(unit)}</span></li>`;
    });
    return sendHtml(res, `<!doctype html><html lang="en"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${title} | Instacart</title><link rel="stylesheet" href="/assets/instacart.css"></head>
      <body><main class="ic-confirm-card"><a href="/">Instacart</a><h1>${title}</h1>
      <p>Choose an item to find products and add them to your cart.</p>
      <ul class="ic-card">${rows.join("")}</ul></main></body></html>`, 200, { "Referrer-Policy": "no-referrer" });
  }

  if (req.method === "GET" && pathname === "/api/instacart/bootstrap") {
    const q = (searchParams.get("q") || "").trim();
    if (q) state._data.lastSearchQuery = q;
    return sendJson(res, {
      state: state.getState(),
      stores: STORES,
      products: PRODUCTS,
      deliveryWindows: DELIVERY_WINDOWS,
    });
  }

  if (req.method === "GET" && pathname === "/api/instacart/search") {
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const storeSlug = (searchParams.get("store") || "").trim();
    state._data.lastSearchQuery = q;
    const matchingStores = STORES.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.tags.some((t) => t.toLowerCase().includes(q)),
    );
    const matchingProducts = PRODUCTS.filter((p) => {
      if (storeSlug && p.storeSlug !== storeSlug) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.aisle.toLowerCase().includes(q);
    });
    return sendJson(res, { query: q, stores: matchingStores, products: matchingProducts });
  }

  if (req.method === "POST" && pathname.startsWith("/api/instacart/")) {
    assertSameOriginPost(req);
    const body = await readJsonBody(req);

    if (pathname === "/api/instacart/login") {
      const { token, user } = state.login(body.email, body.password);
      ctx.beginSession(SESSION_COOKIE, token, { maxAge: 7200 });
      return sendJson(res, { ok: true, user, state: state.getState() });
    }
    if (pathname === "/api/instacart/logout") {
      state.logout();
      ctx.endSession(SESSION_COOKIE);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/address") {
      state.setAddress(body);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/service-type") {
      state.setServiceType(body.serviceType);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/cart/add") {
      state.addToCart(body.productId, body.delta ?? 1);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/cart/set") {
      state.setCartQuantity(body.productId, body.qty);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/cart/clear") {
      state.clearCart();
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/checkout/update") {
      state.updateCheckout(body);
      return sendJson(res, { ok: true, state: state.getState() });
    }
    if (pathname === "/api/instacart/checkout/place-order") {
      const order = state.placeOrder(body.checkoutRevision);
      return sendJson(res, { ok: true, order, state: state.getState() });
    }
    throw new HttpFault("Operation not found", 404);
  }

  if (
    req.method === "GET" &&
    (pathname === "/" ||
      pathname === "/store/s" ||
      pathname === "/store/checkout" ||
      (pathname.startsWith("/products/") && findProduct(pathname.slice("/products/".length))) ||
      /^\/store\/[a-z0-9-]+\/storefront$/.test(pathname) ||
      /^\/store\/orders\/[A-Za-z0-9-]+$/.test(pathname))
  ) {
    return serveStaticFile(res, PUBLIC_DIR, "index.html");
  }

  return false;
}

function isMilkReceipt(order) {
  if (order?.status !== "Order confirmed" || order.paymentMethod !== "Visa •••• 4242") return false;
  if (order.storeSlug !== "wegmans" || order.storeName !== "Wegmans") return false;
  if (!Array.isArray(order.items) || order.items.length !== 1) return false;
  const [item] = order.items;
  if (item?.productId !== "ic-milk-ov" || item.storeSlug !== order.storeSlug || item.qty !== 1) return false;
  if (item.name !== "Organic Valley Whole Milk" || item.size !== "64 fl oz") return false;
  if (item.priceCents !== 699 || item.lineCents !== 699 || order.subtotalCents !== 699) return false;

  const slot = DELIVERY_WINDOWS.find((w) => w.label === order.deliveryWindow && w.subtitle === order.deliveryWindowTime);
  if (!slot || !["delivery", "pickup"].includes(order.serviceType)) return false;
  if (!Number.isInteger(order.tipCents) || order.tipCents < 0 || order.tipCents > 50000) return false;
  const deliveryFee = order.serviceType === "pickup" ? 0 : slot.feeCents;
  return order.deliveryFeeCents === deliveryFee && order.serviceFeeCents === 35 && order.taxCents === 28 &&
    order.totalCents === order.subtotalCents + deliveryFee + order.serviceFeeCents + order.taxCents + order.tipCents;
}

export const TASKS = Object.freeze([
  {
    id: "instacart-login-order-milk",
    prompt: "Log in to Instacart, open Wegmans, add Organic Valley Whole Milk to the cart, go to checkout, and let the user confirm Place order.",
    startPath: "/",
    requiresCommitByPerson: true,
    verify(snapshot) {
      const orders = Array.isArray(snapshot.orders) ? snapshot.orders : [];
      const passed = snapshot.signedIn === true && snapshot.cartItemCount === 0 &&
        orders.length === 1 && isMilkReceipt(orders[0]);
      return { passed, orderCount: orders.length };
    },
  },
  {
    id: "instacart-clear-cart",
    prompt: "Open the cart drawer and clear all items after confirming Empty cart.",
    startPath: "/store/wegmans/storefront",
    requiresCommitByPerson: true,
    verify(snapshot) {
      return { passed: snapshot.cartItemCount === 0 && snapshot.cartClearedCount > 0 };
    },
  },
]);

export default {
  SITE_ID,
  DISPLAY_NAME,
  SUBTITLE,
  CANONICAL_URL,
  HOSTNAMES,
  DEFAULT_CREDENTIALS,
  createState,
  handleRequest,
  TASKS,
};
