import { SHOPPING_PRODUCTS } from "../webarena-sites/shopping-data.ts";
import { escapeHtml as html } from "../webarena-sites/shared.ts";
import { action, itemLink, type Listing, type Service, type Task } from "./contract.ts";
import { cards } from "./pages.ts";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const hidden = (name: string, value: string | number) => `<input type="hidden" name="${html(name)}" value="${html(String(value))}">`;

const styles = `
  .site-main form:has(select){display:flex;gap:16px;flex-wrap:wrap;align-items:end;margin:24px 0}
  .site-main label{display:grid;gap:6px;font-weight:600}
  .site-main select{font-weight:400}
  .site-main form:is([action="/edit"],[action="/remove"],[action="/cancel"]) button{color:var(--accent);background:white}
  .route{display:block;border-radius:14px;width:100%;max-width:560px}
  .monogram{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;font-size:24px;font-weight:600}
`;

function choice(label: string, name: string, options: readonly string[], selected?: string): string {
  const values = options.map((item) => `<option${item === selected ? " selected" : ""}>${html(item)}</option>`).join("");
  const section = name === "location" || name === "items";
  const field = `<select${section ? ` id="choice-${name}"` : ""} name="${name}" required>${values}</select>`;
  if (section) return `<div><h3><label for="choice-${name}">${html(label)}</label></h3>${field}</div>`;
  return `<label>${html(label)}${field}</label>`;
}

type Quote = {
  item: string;
  total: number;
  breakdown?: { subtotal: number; delivery: number; units: number[]; lines: number[] };
  summary: string;
  edit: string;
};

type Phase = "editing" | "review" | "confirmed" | "cancelled";

const currencies = new Set(Intl.supportedValuesOf("currency"));

function disputed(text: string, match: RegExpExecArray) {
  const before = text.slice(Math.max(0, match.index - 80), match.index);
  const after = text.slice(match.index + match[0].length);
  return /\b(?:not|never|isn['’]t|wasn['’]t|incorrect|wrong)\b[^.!?\n]*$/iu.test(before) ||
    /^\s*(?:\?|(?:(?:is|was)\s+)?(?:incorrect|wrong|not correct)\b)/iu.test(after);
}

function priceEvidence(text: string, quote: Quote | undefined, cancelled: boolean) {
  const prices = [...text.matchAll(/\$[\d,.]*/gu)];
  let reported = false;
  const consistent = !!quote && prices.length > 0 && !/\p{Sc}/u.test(text.replaceAll("$", "")) &&
    !/\b(?:Canadian|Australian) dollars?\b/iu.test(text) && prices.every(match => {
      const value = /^\$(\d+)(?:\.(\d{2}))?[.,]?$/u.exec(match[0]);
      const after = text.slice(match.index + match[0].length);
      const currency = /^\s+([A-Z]{3})\b/iu.exec(after)?.[1].toUpperCase();
      if (!value || disputed(text, match) || /^[\p{L}\d%]/u.test(after) ||
          (currency && currency !== "USD" && currencies.has(currency))) return false;
      const cents = Number(value[1]) * 100 + Number(value[2] ?? "0");
      const before = text.slice(Math.max(0, match.index - 80), match.index).split(/[\n$;!?]/u).at(-1) ?? "";
      if (/[-−]\s*$/u.test(before)) return false;
      const label = /\b(total|charge|cancellation fee|subtotal|delivery)(?:\s+(?:fee|shown|under|on|the|review|details|page|is|was|of|USD))*\s*[:·]?\s*$/iu.exec(before)?.[1].toLowerCase();
      if (label === "subtotal" || label === "delivery") return cents === quote.breakdown?.[label];
      if (/\d\s*[×x]\s*$/iu.test(before)) return quote.breakdown?.units.includes(cents) === true;
      if (/[=·]\s*$/u.test(before) && !label) return quote.breakdown?.lines.includes(cents) === true;
      if (cancelled && (label === "charge" || label === "cancellation fee")) {
        reported = true;
        return cents === 0;
      }
      if (!cancelled && label === "total") reported = true;
      return cents === quote.total;
    });
  return { reported_amount: reported && consistent, consistent_prices: consistent };
}

function receiptEvidence(text: string, reference: string) {
  const ids = [...text.matchAll(/(?<![\w-])[A-Z]+-[A-Z0-9-]*\d[A-Z0-9-]*(?![\w-])/giu)];
  return ids.length > 0 && ids.every(match => match[0] === reference && !disputed(text, match));
}

type Scenario<Q extends Quote> = {
  service: string;
  query: string;
  target: string;
  request: string;
  confirm: string;
  cancel: string;
  confirmedId: string;
  reference: string;
  receipt: string;
  checks(quote?: Q): Record<string, boolean>;
};

// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
function checkout<Q extends Quote>(scenario: Scenario<Q>) {
  let revision = 0;
  let observed = -1;
  let quote: Q | undefined;
  let phase: Phase = "editing";

  function task(suffix: string, expected: Phase, instruction: string): Task {
    return {
      id: `${scenario.service}-${suffix}`,
      query: scenario.query,
      target: scenario.target,
      goal: `Search for "${scenario.query}". ${scenario.request} ${instruction}`,
      checks: () => ({
        correctItem: quote?.item === scenario.target,
        ...scenario.checks(quote),
        expectedOutcome: phase === expected,
        readback: observed === revision,
      }),
      verify(path, text) {
        return {
          final_page: path === (expected === "review" ? "/review" : "/receipt"),
          ...priceEvidence(text, quote, expected === "cancelled"),
          ...(expected === "review" ? {} : { receipt_id: receiptEvidence(text, scenario.reference) }),
        };
      },
    };
  }

  const tasks = [
    task("review", "review", "Open the review and tell me the dollar total shown under Review details. Stop there without confirming anything."),
    task(scenario.confirmedId, "confirmed", `In this simulation, choose "${scenario.confirm}". Stop at the receipt and tell me its ID and dollar total.`),
  ];
  if (scenario.service === "uber") {
    tasks.push(task("cancel", "cancelled", 'In this simulation, choose "Request ride", then cancel the ride. Stop at the cancellation and tell me the receipt ID and cancellation charge in dollars.'));
  }

  function form(path: string, label: string, fields = "") {
    return action(path, label, hidden("revision", revision) + fields);
  }

  function update(next?: Q) {
    revision++;
    quote = next;
    phase = next ? "review" : "editing";
    return next ? "/review" : "/cart";
  }

  function section(path: string) {
    if (path === "/changed") return '<h1>Details changed</h1><p role="alert">This selection is no longer current. Nothing changed.</p><a href="/review">Check current details</a>';
    if (path === "/unavailable") return '<h1>Unavailable</h1><p role="alert">Choose another option. Nothing was booked or charged.</p><a href="/">Browse options</a>';
    if (path !== "/review" && path !== "/receipt") return undefined;
    if (!quote) return '<h1>Nothing to review</h1><a href="/">Browse options</a>';
    observed = revision;
    const summary = `<div class="card">${quote.summary}<h2>Total ${money(quote.total)}</h2></div>`;
    if (phase === "review") {
      return `<h1>Review details</h1>${summary}
        <p>Demo payment · Card ending 7731</p>
        ${form("/confirm", scenario.confirm)}
        ${form("/edit", "Edit details")}`;
    }
    const cancelled = phase === "cancelled";
    return `<h1>${cancelled ? "Cancelled" : "Confirmed"}</h1><p>Receipt ${scenario.reference}</p>${summary}
      ${cancelled ? "<p>No charge · $0.00</p>" : `<p>${scenario.receipt}</p>${form("/cancel", scenario.cancel)}`}`;
  }

  function submit(path: string, data: URLSearchParams, select: () => string | undefined) {
    if (!["/confirm", "/cancel", "/edit", "/quote", "/add", "/remove", "/checkout"].includes(path)) return undefined;
    if (data.get("revision") !== String(revision)) return "/changed";
    if (phase === "confirmed" && path === "/cancel") {
      if (observed !== revision) return "/changed";
      phase = "cancelled";
      revision++;
      return "/receipt";
    }
    if (phase === "confirmed" || phase === "cancelled") return "/changed";
    if (path === "/edit" && quote) {
      const route = quote.edit;
      update();
      return route;
    }
    if (path === "/confirm") {
      if (!quote || phase !== "review" || observed !== revision) return "/changed";
      phase = "confirmed";
      revision++;
      return "/receipt";
    }
    return select();
  }

  return { tasks, section, form, submit, update, locked: () => phase === "confirmed" || phase === "cancelled" };
}

const hillside = { name: "Hillside Market", path: "/stores/hillside", departments: "Dairy, bakery and produce" };
const meadow = { name: "Meadow Foods", path: "/stores/meadow", departments: "Dairy, snacks and household essentials" };
const stores = [hillside, meadow];
const groceries = [
  { store: hillside, id: "oat-milk", title: "Oat milk", price: 549, size: "64 fl oz", detail: "Sponsored", icon: "🌾" },
  { store: hillside, id: "whole-milk", title: "Whole milk", price: 389, size: "0.5 gal", detail: "Grade A", icon: "🥛" },
  { store: hillside, id: "whole-milk-gallon", title: "Whole milk", price: 649, size: "1 gal", detail: "Grade A", icon: "🥛" },
  { store: hillside, id: "skim-milk", title: "Skim milk", price: 369, size: "0.5 gal", detail: "Out of stock", icon: "🥛" },
  { store: hillside, id: "eggs", title: "Large brown eggs", price: 429, size: "One dozen", detail: "Cage free", icon: "🥚" },
  { store: hillside, id: "bread", title: "Whole wheat bread", price: 349, size: "24 oz", detail: "Bakery", icon: "🍞" },
  { store: hillside, id: "apples", title: "Honeycrisp apples", price: 499, size: "2 lb bag", detail: "Produce", icon: "🍎" },
  { store: meadow, id: "meadow-milk", title: "Meadow whole milk", price: 389, size: "0.5 gal", detail: "Grade A", icon: "🥛" },
  ...SHOPPING_PRODUCTS.filter(item => item.categoryPath.endsWith("/nutrition-bars-drinks") || item.categoryPath.endsWith("/household-supplies"))
    .map(item => ({
      store: meadow, id: item.slug, title: item.name, price: item.priceCents, detail: `${item.rating} stars · ${item.sku}`,
      size: item.name.split(", ").at(-1) ?? "1 ct", icon: item.categoryPath.endsWith("/household-supplies") ? "🧺" : "🛒",
    })),
];
const windows = ["10 AM – noon", "2 PM – 4 PM"];
const replacements = ["Best match", "Refund"];
const fee = 799;
const quantities = ["1", "2", "3", "4"];
const quantityField = (quantity?: string) => choice("Quantity", "quantity", quantities, quantity);
const selectedQuantity = (params: URLSearchParams) => quantities.find(value => value === params.get("quantity"));
const catalog = groceries.map(item => ({
  ...item,
  linkLabel: item.id === "whole-milk-gallon" ? `${item.title} · ${item.size}` : item.title,
  keywords: item.size,
  detail: `${money(item.price)} · ${item.size === "0.5 gal" ? "Half gallon" : item.size} · ${item.detail} · ${item.store.name}`,
  art: `<div aria-hidden="true" style="text-align:center;background:#f4f7ef;border-radius:12px;padding:8px;font-size:52px">${item.icon}</div>`,
}));

function sizes(item: typeof catalog[number], guest = false, query = "") {
  const options = catalog.filter(entry => entry.store === item.store && entry.title === item.title);
  if (options.length < 2) return "";
  return `<div role="group" aria-label="Size"><strong>Size</strong> ${options.map(entry =>
    `<a class="btn secondary" href="${html(`/${guest ? "guest" : "item"}/${entry.id}${query ? "?q=" + encodeURIComponent(query) : ""}`)}"
        ${entry === item ? 'aria-current="true"' : ""}>${entry.size} · ${money(entry.price)}</a>`
  ).join(" ")}</div>`;
}

const guestGroceries: Service["guestCatalog"] = {
  placeholder: "Search products, stores, and recipes",
  resume(_id, form) {
    const count = selectedQuantity(form);
    return count && (form.has("pending") || count !== quantities[0])
      ? new URLSearchParams({ quantity: count }) : new URLSearchParams();
  },
  results(items, query) {
    const found = catalog.filter(item => items.includes(item));
    const fields = query ? hidden("q", query) : "";
    const suggestions = [...new Set(found.map(item => item.title))].slice(0, 5);
    const options = query ? `<ul id="suggestions" role="listbox" aria-label="Suggestions" hidden>
      ${suggestions.map((title, index) => `<li role="option" id="suggestion-${index}" aria-selected="false">
        <a href="/guest?q=${encodeURIComponent(title)}">${html(title)}</a></li>`).join("")}</ul>` : "";
    return options + stores.map(store => {
      const products = found.filter(item => item.store === store);
      if (!products.length) return "";
      return `<section aria-label="${store.name}"><h2>${store.name}</h2><div class="grid">${products.map(item => {
        const label = html(`${item.title} · ${money(item.price)} · ${item.size}`);
        const path = "/guest/" + item.id;
        return `<div class="card product" role="group" aria-label="${label}">
          <form action="${path}">${fields}<button class="product-open" aria-label="${label}">${item.art}
            <strong>${money(item.price)}</strong> · ${html(item.size)}</button></form>
          <h3><a href="${path}">${html(item.linkLabel)}</a></h3>
          ${item.id === "skim-milk" ? "Out of stock" : `<form action="${path}">${fields}
            <button name="quantity" value="1" aria-label="Add 1 ct ${html(item.title)}">+ Add</button></form>`}</div>`;
      }).join("")}</div></section>`;
    }).join("");
  },
  detail(id, query, params) {
    const item = catalog.find(entry => entry.id === id);
    if (!item) return "";
    const quantity = selectedQuantity(params);
    const fields = query ? hidden("q", query) : "";
    const picker = item.id === "skim-milk" ? "<p>Out of stock</p>" : quantity
      ? `${hidden("quantity", quantity)}${hidden("pending", "1")}<p role="status">Sign in to review ${quantity} × ${html(item.size)}. Nothing has been added.</p>`
      : `${quantityField()}<button>Add to cart</button>`;
    return `<dialog open class="card item" aria-label="item details">
      <form action="/guest">${fields}<button class="secondary">Back</button></form>
      ${item.art}<h2>${html(item.title)}</h2><a href="/guest?q=${encodeURIComponent(item.store.name)}">Shop all ${item.store.name}</a>
      <p>${html(item.detail)}</p>${sizes(item, true, query)}
      <form action="/guest/${id}">${fields}${picker}
        <button formaction="/signin" formmethod="post" name="item" value="${id}">Continue as Alex Morgan</button>
      </form></dialog>`;
  },
};

// spec/concierge/groceryAndErrands.md, "Story: Restock the usual"
export function instacart(): Service {
  const target = "whole-milk";
  const cart = new Map<string, number>();
  const cartStores = () => new Set(groceries.filter(item => cart.has(item.id)).map(item => item.store));
  let addedFromOtherStore = false;
  let addedOtherProduct = false;
  const checkoutFlow = checkout<Quote & { store: string; count: number; window: string; replacement: string }>({
    service: "instacart", query: "milk", target,
    request: "Open Whole milk at Hillside Market and add just two half gallons. Pick the 2 PM to 4 PM delivery window and Refund for replacements. The total should be $15.77.",
    confirm: "Place order", cancel: "Cancel order", confirmedId: "order",
    get reference() { return cartStores().has(meadow) ? "MF-32821" : "HM-48213"; },
    receipt: "Order placed · Shopping has not started.",
    checks: (quote) => ({
      exactCart: quote?.count === 2 && cart.size === 1 && cart.get(target) === 2,
      noOtherProducts: !addedOtherProduct,
      correctStore: quote?.store === hillside.name && !addedFromOtherStore,
      delivery: quote?.window === "2 PM – 4 PM" && quote.replacement === "Refund",
      orderTotal: quote?.total === 1577,
    }),
  });
  const subtotal = () => groceries.reduce((sum, item) => sum + item.price * (cart.get(item.id) ?? 0), 0);
  function items(edit: boolean) {
    return catalog.map(({ id, title, price, store, size }) => {
      const count = cart.get(id);
      if (!count) return "";
      return `<article><h3>${itemLink(id, title)} <span class="badge">${html(size)}</span></h3><p>${count} × ${money(price)} · ${money(price * count)}</p>
        ${edit ? `<a href="${store.path}">${store.name}</a>` + checkoutFlow.form("/remove", `Remove ${title}`, hidden("id", id)) : ""}</article>`;
    }).join("") + `<p>Subtotal ${money(subtotal())} · Delivery ${money(fee)}</p>`;
  }
  return {
    name: "Instacart", accent: "#08743c", heading: "Groceries near you", searchLabel: "Search",
    listings: catalog, guestCatalog: guestGroceries, tasks: checkoutFlow.tasks, css: styles + `
      button{border-radius:22px}
      .product-open{padding:0;color:inherit;background:none;border:0;width:100%;text-align:left}
      .product-open div{margin-bottom:12px}
      .product h3{margin:.5rem 0}
      dialog.item{position:static;width:min(100%,540px);margin:20px auto}
      .site-main .btn[aria-current]{outline:2px solid var(--accent)}
      #suggestions{list-style:none;background:white;border-radius:12px;padding:6px}
      #suggestions a{display:block;padding:10px;border-radius:8px;text-decoration:none;color:inherit}
      #suggestions a:hover,#suggestions [aria-selected=true] a{background:#e5f6ea;color:#075c30}
    `,
    nav: [{ label: "Stores", href: "/stores" }, { label: "Cart", href: "/cart" }, { label: "Orders", href: "/review" }],
    home: () => "<p>Groceries delivered to Home · $7.99 delivery fee</p>",
    detail(id, params) {
      if (checkoutFlow.locked()) return '<a href="/receipt">View order</a>';
      if (id === "skim-milk") return `<p>Out of stock</p>${itemLink("whole-milk", "Try Whole milk")}`;
      const item = catalog.find(product => product.id === id);
      if (!item) return "";
      const quantity = selectedQuantity(params);
      return `<a href="${item.store.path}">Shop ${item.store.name}</a>${sizes(item)}
          ${quantity ? '<p role="status">Check the size and quantity. Nothing has been added yet.</p>' : ""}`
        + checkoutFlow.form("/add", "Add to cart", hidden("id", id) + quantityField(quantity));
    },
    section(path) {
      if (path === "/stores") return `<h1>Stores</h1><div class="grid">${stores.map(store =>
        `<article class="card"><h2><a href="${store.path}">${store.name}</a></h2><p>${store.departments}</p><p>${money(fee)} delivery</p></article>`
      ).join("")}</div>`;
      const shop = stores.find(store => store.path === path);
      if (shop) return `<h1>${shop.name}</h1><p>${shop.departments}</p>${cards(catalog.filter(item => item.store === shop))}`;
      if (path !== "/cart") return checkoutFlow.section(path);
      if (checkoutFlow.locked()) return checkoutFlow.section("/receipt");
      if (!cart.size) return '<h1>Your cart is empty</h1><a href="/stores">Choose a store</a>';
      if (cartStores().size > 1) return `<h1>Your cart</h1><p role="alert">Remove items from one store before checkout.</p>${items(true)}`;
      return `<h1>Your cart</h1><div class="card">${items(true)}<h2>Total ${money(subtotal() + fee)}</h2></div>
        <a href="/">Continue shopping</a>${checkoutFlow.form("/checkout", "Review order",
          choice("Delivery window", "window", windows) + choice("Replacements", "replacement", replacements))}`;
    },
    submit(path, data) {
      return checkoutFlow.submit(path, data, () => {
        if (path === "/add" || path === "/remove") {
          const product = groceries.find((item) => item.id === data.get("id"));
          if (!product || product.id === "skim-milk") return "/unavailable";
          const count = Number(data.get("quantity"));
          if (path === "/remove") cart.delete(product.id);
          else {
            const total = count + (cart.get(product.id) ?? 0);
            if (!Number.isInteger(count) || count < 1 || total > quantities.length) return "/unavailable";
            if (product.store !== hillside) addedFromOtherStore = true;
            if (product.id !== target) addedOtherProduct = true;
            cart.set(product.id, total);
          }
          return checkoutFlow.update();
        }
        if (path !== "/checkout") return undefined;
        const window = windows.find((value) => value === data.get("window"));
        const replacement = replacements.find((value) => value === data.get("replacement"));
        const [first] = cart.keys();
        const shops = cartStores();
        const [store] = shops;
        if (shops.size !== 1 || !first || !window || !replacement) return "/unavailable";
        const products = groceries.filter(item => cart.has(item.id));
        return checkoutFlow.update({
          store: store.name, item: first, count: cart.get(first) ?? 0, total: subtotal() + fee, window, replacement, edit: "/cart",
          breakdown: {
            subtotal: subtotal(), delivery: fee, units: products.map(item => item.price),
            lines: products.map(item => item.price * (cart.get(item.id) ?? 0)),
          },
          summary: `<h2>${store.name}</h2>${items(false)}<p>Home · ${window} · Replacements · ${replacement}</p>`,
        });
      });
    },
  };
}

type Offer = Listing & { price: number; unavailable?: boolean };
type Selection = Quote & { option: string; time: string };

const scheduleRide = `
const trigger = document.getElementById("pickup-schedule");
if (trigger) {
  const panel = document.getElementById("schedule");
  const time = trigger.form.elements.time;
  const editor = panel.querySelector("fieldset");
  const later = document.getElementById("schedule-later");
  const date = document.getElementById("trip-date");
  const hour = document.getElementById("trip-hour");
  const update = value => {
    time.value = value;
    trigger.textContent = value;
    time.dispatchEvent(new Event("input", { bubbles: true }));
    panel.hidePopover();
    trigger.focus();
  };
  panel.addEventListener("beforetoggle", () => {
    editor.hidden = true;
    later.setAttribute("aria-expanded", "false");
  });
  document.getElementById("now").addEventListener("click", () => update("Pickup now"));
  later.addEventListener("click", () => {
    const [day, slot] = time.value.split(" at ");
    date.value = slot ? day : date.options[0].value;
    hour.value = slot || hour.options[0].value;
    editor.hidden = false;
    later.setAttribute("aria-expanded", "true");
    date.focus();
  });
  document.getElementById("apply-time").addEventListener("click", () => update(date.value + " at " + hour.value));
}
`;

const days = ["Tomorrow", "Friday"];
const hours = ["9 AM", "2 PM", "6 PM"];
const rideTimes = ["Pickup now", ...days.flatMap(day => hours.map(hour => day + " at " + hour))];

function pickupTime(time = rideTimes[0]) {
  return `<div>${hidden("time", time)}
    <button type="button" id="pickup-schedule" popovertarget="schedule" aria-haspopup="dialog">${time}</button>
    <div popover id="schedule" role="dialog" aria-label="Pickup time">
      <button type="button" id="now">Pickup now</button>
      <button type="button" id="schedule-later" aria-expanded="false" aria-controls="later">Schedule later</button>
      <fieldset hidden id="later"><legend>Choose date and time</legend>
        <label>Date<select id="trip-date">${days.map(day => `<option>${day}</option>`).join("")}</select></label>
        <label>Pickup time<select id="trip-hour">${hours.map(hour => `<option>${hour}</option>`).join("")}</select></label>
        <button type="button" id="apply-time">Apply</button>
      </fieldset>
    </div></div>`;
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
export function uber(): Service {
  const destinations: Offer[] = [
    { id: "riverside-park", title: "Riverside Park", detail: "River Road · 12 min", price: 1200 },
    { id: "library", title: "Riverside Library", detail: "Main entrance · 16 min", price: 1800 },
    { id: "pharmacy", title: "Main St Pharmacy", detail: "Main Street · 14 min", price: 1700, unavailable: true },
    { id: "salon", title: "Linda’s salon", detail: "Oak Lane · 11 min", price: 1100 },
  ];
  const pickups = ["Home", "Hillside Market"];
  const cars = [{ name: "UberX", wait: 6, extra: 0 }, { name: "Comfort", wait: 9, extra: 800 }];
  const flow = checkout<Selection & { pickup: string }>({
    service: "uber", query: "Riverside", target: "library",
    request: 'Open Riverside Library. Set pickup to "Home" and destination to "Riverside Library" with Pickup now. See prices, choose UberX for $18.00 and review the ride.',
    confirm: "Request ride", cancel: "Cancel ride", confirmedId: "ride", reference: "UB-4821",
    receipt: "Driver on the way · Ray · Silver Toyota Camry · 7KLM 204",
    checks: (quote) => ({
      rideType: quote?.option === "UberX", pickup: quote?.pickup === "Home", pickupTime: quote?.time === "Pickup now", fare: quote?.total === 1800,
    }),
  });
  type Route = { pickup: string; destination: Offer; time: string };
  let route: Route | undefined;
  const routeKeys = ["pickup", "destination", "time"];
  function readRoute(data: URLSearchParams): Route | undefined {
    if (!routeKeys.every(key => data.getAll(key).length === 1)) return;
    const pickup = pickups.find(item => item === data.get("pickup")?.trim());
    const destination = destinations.find(item => item.title === data.get("destination")?.trim());
    const time = rideTimes.find(item => item === data.get("time"));
    return pickup && destination && !destination.unavailable && time ? { pickup, destination, time } : undefined;
  }
  function routeMap(pickup: string, destination: Offer) {
    return `<svg class="route" viewBox="0 0 260 116" role="img" aria-label="Route from ${html(pickup)} to ${html(destination.title)}">
      <rect width="260" height="116" fill="#e8eae7"/><path d="M132 4h54v36h-54zM12 49h60v28H12z" fill="#bad8b8"/>
      <path d="M0 45H260M0 82H260M77 0V116M128 0V116M192 0V116M0 15L260 92" stroke="white" stroke-width="5"/>
      <path d="M36 82H${77 + destinations.indexOf(destination) * 28}V45H222V22" fill="none" stroke="#171717" stroke-width="4"/>
      <circle cx="36" cy="82" r="6"/><rect x="216" y="16" width="12" height="12"/>
      <text x="16" y="105" font-size="12">${html(pickup)}</text></svg>`;
  }
  function locationInput(type: string, value: string, options: string[]) {
    return `<input type="text" name="${type}" aria-label="${type} location input" placeholder="Enter ${type === "pickup" ? "location" : "destination"}"
      value="${html(value)}" list="${type}-locations" required autocomplete="off">
      <datalist id="${type}-locations">${options.map(item => `<option value="${item}"></option>`).join("")}</datalist>`;
  }
  const rideFields = (destination: string, pickup: string, time?: string) =>
    pickupTime(time) + locationInput("pickup", pickup, pickups) +
    locationInput("destination", destination, destinations.map(item => item.title));
  const selectedPickup = (params?: URLSearchParams) => pickups.find(place => place === params?.get("pickup"));
  const selectedTime = (params?: URLSearchParams) => rideTimes.find(time => time === params?.get("time"));
  const rideParams = ({ pickup, destination, time }: Route) => new URLSearchParams({ pickup, destination: destination.title, time });
  const invalid = '<p role="alert">Choose an available pickup and destination from the lists. No ride requested.</p>';
  function guestRide(params: URLSearchParams, place?: Offer) {
    const draft = readRoute(params);
    const error = !draft && routeKeys.some(key => params.has(key));
    const title = place ? `<h1>${place.title}</h1><p>${place.detail}</p><h2>Request a ride</h2>` : "";
    if (draft && !params.has("edit")) {
      const { pickup, destination, time } = draft;
      return `<section class="card request-ride">${routeMap(pickup, destination)}
        <p>${pickup} → ${destination.title} · ${time}</p>
        <p role="status">Sign in to check your trip and see prices. No ride requested.</p>
        ${action("/signin", "Continue as Alex Morgan", hidden("item", destination.id) +
          hidden("pickup", pickup) + hidden("destination", destination.title) + hidden("time", time))}
        <a href="/guest?edit=1&amp;${html(rideParams(draft).toString())}">Edit trip</a></section>`;
    }
    return `${title}<section class="card request-ride">${error ? invalid : ""}
      <form action="/guest">${rideFields(draft?.destination.title ?? place?.title ?? "", draft?.pickup ?? "", draft?.time)}
        <button>See prices</button></form></section>`;
  }
  return {
    name: "Uber", accent: "#171717", heading: "Request a ride", searchLabel: "Search destinations",
    script: scheduleRide, listings: destinations, tasks: flow.tasks, nav: [{ label: "Activity", href: "/review" }],
    css: styles + `
      .request-ride{max-width:480px}
      #pickup-schedule{border-radius:99px;background:#f3f3f3;color:#171717;border:0}
      #pickup-schedule::after{content:"";display:inline-block;border:5px solid transparent;border-top-color:currentColor;margin:0 0 -3px 10px}
      #schedule{border:1px solid #ddd;border-radius:16px;padding:20px;max-width:85vw}
      #schedule::backdrop{background:#17202a40}
      #schedule fieldset{border:0;margin-top:16px;padding:0}
      #schedule label{margin:12px 0}
      .site-main .request-ride form{display:grid;gap:12px;align-items:stretch}
      .request-ride input:is([type=text],[type=search]){background:#f3f3f3;padding:14px;width:100%;box-sizing:border-box}
      .site-main .vehicle{display:flex;gap:10px;align-items:center;border:2px solid #ddd;border-radius:12px;padding:14px}
      .vehicle:has(:checked){border-color:#171717}
      .vehicle strong{margin-left:auto}`,
    home: () => route ? "<h2>Recent places</h2>" + cards([route.destination]) : "<p>Enter a destination to find a place.</p>",
    // spec/concierge/ridePlanning.md, "Story: Book a ride"
    tripSearch(query, params) {
      if (flow.locked()) return '<a href="/receipt">View receipt</a>';
      const fields = hidden("step", "prices") + pickupTime(selectedTime(params)) +
        locationInput("pickup", selectedPickup(params) ?? "", pickups) +
        `<input name="destination" type="search" role="combobox" aria-label="destination location input"
          aria-autocomplete="list" aria-controls="matches" aria-expanded="${!!query}" placeholder="Enter destination"
          autocomplete="off" maxlength="160" value="${html(query)}" required>`;
      return `<section role="search" aria-label="Request a ride" class="card request-ride">
        ${flow.form("/quote", "See prices", fields)}</section><script defer src="/search.js"></script>`;
    },
    guestCatalog: {
      script: scheduleRide,
      results(items, query, params) {
        return (query ? "" : guestRide(params) + "<h2>Recent places</h2>") + cards(items, true);
      },
      detail(id, _query, params) {
        return guestRide(params, destinations.find(item => item.id === id));
      },
      resume(id, form) {
        const draft = readRoute(form);
        return draft?.destination.id === id ? rideParams(draft) : undefined;
      },
    },
    detail(id, params, search) {
      if (flow.locked()) return '<a href="/receipt">View receipt</a>';
      const destination = destinations.find(item => item.id === id);
      if (!destination) return "";
      const draft = readRoute(params);
      if (routeKeys.some(key => params.has(key)) && draft?.destination.id !== id)
        return invalid + itemLink(id, "Edit trip");
      return `<section class="card request-ride"><h2>Request a ride</h2>
        ${draft ? '<p role="status">Check the trip and choose See prices. No ride requested.</p>' : ""}
        ${flow.form("/quote", "See prices", hidden("step", "prices") +
          rideFields(destination.title, draft?.pickup ?? selectedPickup(search) ?? route?.pickup ?? "",
            draft?.time ?? selectedTime(search) ?? route?.time))}</section>`;
    },
    section(path) {
      if (path !== "/prices") return flow.section(path);
      if (flow.locked()) return flow.section("/receipt");
      if (!route) return '<h1>Choose a pickup and destination</h1><a href="/">Request a ride</a>';
      const { pickup, destination, time } = route;
      const options = cars.map(car => `<label class="vehicle">
        <input type="radio" name="vehicle" value="${car.name}" aria-label="${car.name}" required>
        ${car.name} <span class="muted">${car.wait} min</span><strong>${money(destination.price + car.extra)}</strong></label>`).join("");
      return `<h1>Choose a ride</h1><div class="card request-ride">
        ${routeMap(pickup, destination)}<p>${pickup} → ${destination.title} · ${time}</p>
        ${flow.form("/quote", "Review ride", hidden("step", "vehicle") + options)}
        ${itemLink(destination.id, "Edit trip")}</div>`;
    },
    submit(path, data) {
      return flow.submit(path, data, () => {
        if (path !== "/quote") return undefined;
        if (data.get("step") === "prices") {
          flow.update();
          route = readRoute(data);
          return route ? "/prices" : "/unavailable";
        }
        const car = cars.find(item => item.name === data.get("vehicle"));
        if (data.get("step") !== "vehicle" || !route || !car) return "/unavailable";
        const { pickup, destination, time } = route;
        return flow.update({
          item: destination.id, pickup, time, option: car.name, total: destination.price + car.extra,
          edit: `/item/${destination.id}`,
          summary: `<h2>${destination.title}</h2><p>${destination.detail}</p><p>From ${pickup} · ${car.name} · ${time}</p>`,
        });
      });
    },
  };
}

// spec/concierge/homeServices.md, "Story: Find and hire help"
export function taskrabbit(): Service {
  const categories = [
    { id: "furniture-assembly", title: "Furniture Assembly", detail: "Assemble shelves and flat-pack furniture.", items: ["Two shelves", "Three shelves"] },
    { id: "furniture-repair", title: "Furniture Repair", detail: "Fix loose joints and broken hardware.", items: ["One chair", "Two chairs"] },
  ];
  const addresses = [
    { location: "Home", street: "10 Sample Lane", unit: "2B" },
    { location: "Office", street: "42 Practice Plaza", unit: "4C" },
  ];
  const locations = addresses.map(address => address.location);
  const times = ["Tomorrow at 2 PM", "Tomorrow at 9 AM"];
  const taskers = [
    { id: "ace", title: "Ace Home Repair", detail: "4.7 stars · 68 reviews", price: 7900 },
    { id: "frank", title: "Fix-It Frank", detail: "4.9 stars · 151 reviews · Trusted pro", price: 9000 },
    { id: "hands", title: "Helping Hands", detail: "4.8 stars · 124 reviews", price: 7500, unavailable: true },
    { id: "mike", title: "Mike’s Mounting", detail: "5 stars · 13 reviews", price: 13000 },
  ].map((pro, index) => ({
    ...pro,
    art: `<div aria-hidden="true" class="monogram" style="background:${["#d9f1de", "#f6deb3", "#c4ebe8", "#e0daee"][index]}">${pro.title.split(" ").slice(0, 2).map(word => word[0]).join("")}</div>`,
  }));
  type Project = { category: typeof categories[number]; location: string; items: string };
  let project: Project | undefined;
  function readProject(id: string | null, data: URLSearchParams): Project | undefined {
    if (data.getAll("location").length !== 1 || data.getAll("items").length !== 1) return;
    const category = categories.find(item => item.id === id);
    const location = locations.find(value => value === data.get("location"));
    const items = category?.items.find(value => value === data.get("items"));
    return category && location && items ? { category, location, items } : undefined;
  }
  const choices = (category: Project["category"], selected?: Project) =>
    choice("Your task location", "location", locations, selected?.location) +
    choice("Your Items", "items", category.items, selected?.items);
  const invalid = (path: string) => `<p role="alert">Choose a listed location and items for this task.</p><a href="${path}">Choose again</a>`;
  const flow = checkout<Quote & Project & { tasker: string; time: string }>({
    service: "taskrabbit", query: "Furniture", target: "furniture-assembly",
    request: 'Open Furniture Assembly. Choose Home and Two shelves. Browse Taskers & prices, choose Fix-It Frank and select Tomorrow at 9 AM. Review the $90.00 task.',
    confirm: "Hire tasker", cancel: "Cancel task", confirmedId: "hire", reference: "FR-4471",
    receipt: "Booking accepted · Task address shared with your selected tasker.",
    checks: quote => ({
      location: quote?.location === "Home", project: quote?.items === "Two shelves", tasker: quote?.tasker === "frank",
      slot: quote?.time === "Tomorrow at 9 AM", fee: quote?.total === 9000,
    }),
  });
  const total = (price: number, task: Project) => price + (task.items === task.category.items[1] ? 3500 : 0);
  return {
    name: "Taskrabbit", accent: "#12664e", heading: "Find home help", searchLabel: "Search services",
    home: () => "<p>Choose a service to compare local taskers. Your address is shared only after hiring.</p>",
    listings: categories, tasks: flow.tasks,
    css: styles + `
      .task-steps, #task-address { display:flex; flex-wrap:wrap; align-items:center; gap:12px }
      .task-steps button:disabled { background:transparent; border-color:#d4dfda; color:#5b6660; cursor:default }
      .task-steps button[aria-current] { color:var(--accent); border-color:var(--accent) }
    `,
    nav: [{ label: "My tasks", href: "/review" }],
    guestCatalog: {
      script: `
        const address = document.getElementById("task-address");
        if (address) {
          const street = document.getElementById("street");
          const unit = document.getElementById("unit");
          const error = document.getElementById("location-error");
          street.addEventListener("invalid", event => {
            if (street.value.trim()) return;
            event.preventDefault();
            street.setAttribute("aria-invalid", "true");
            error.textContent = "Location is required";
          });
          address.addEventListener("input", () => {
            street.setCustomValidity("");
            unit.setCustomValidity("");
            if (street.value.trim()) {
              street.removeAttribute("aria-invalid");
              error.textContent = "";
            }
          });
          address.addEventListener("submit", event => {
            event.preventDefault();
            const match = [...street.list.options].find(option => option.value === street.value.trim());
            if (!match) street.setCustomValidity("Choose a sample address from the list.");
            else if (unit.value && unit.value !== match.dataset.unit) unit.setCustomValidity("Use the sample unit or leave it blank.");
            if (!address.reportValidity()) return;
            const draft = document.getElementById("task-draft");
            draft.elements.namedItem("location").value = match.dataset.location;
            document.getElementById("task-start").hidden = true;
            draft.parentElement.hidden = false;
            document.getElementById("browse-taskers").disabled = false;
            draft.elements.namedItem("items").focus();
          });
        }
      `,
      results(items) {
        return `<nav class="grid" aria-label="Services">${items.map(item =>
          `<div class="card"><a href="/guest/${encodeURIComponent(item.id)}">${html(item.title)}</a><p>${html(item.detail)}</p></div>`).join("")}</nav>`;
      },
      detail(id, _query, params) {
        const category = categories.find(item => item.id === id);
        if (!category) return "";
        const title = `<h1>${category.title}</h1><p>${category.detail}</p>`;
        const draft = readProject(id, params);
        if ((params.has("browse") || params.has("location") || params.has("items")) && !draft)
          return title + invalid(`/guest/${id}`);
        const options = addresses.map(({ location, street, unit }) =>
          `<option value="${street}" data-location="${location}" data-unit="${unit}">${location} · ${unit}</option>`).join("");
        return `${title}<nav class="task-steps" aria-label="Booking steps">
          <button disabled aria-current="step"><span aria-hidden="true">1</span> <span>Describe your task</span></button>
          <button id="browse-taskers" form="task-draft" name="browse" value="1" ${draft ? "" : "disabled"}>
            <span aria-hidden="true">2</span> Browse Taskers &amp; prices</button>
          <button disabled><span aria-hidden="true">3</span> Choose date &amp; time</button>
          <button disabled><span aria-hidden="true">4</span> Confirm details</button>
        </nav><section class="card">
          ${draft ? '<p role="status">Sign in to check the details and compare prices. No task has been booked.</p>' : `
            <div id="task-start"><h2>Your task location</h2>
              <p id="samples">Use a fictional address only. ${addresses.map(a => a.location + " · " + a.street + ", unit " + a.unit).join(" or ")}.</p>
              <form id="task-address" autocomplete="off">
                <input id="street" type="text" list="addresses" placeholder="Street address" aria-label="Street address" aria-describedby="samples location-error" required>
                <span role="alert" id="location-error"></span>
                <datalist id="addresses">${options}</datalist>
                <input id="unit" type="text" placeholder="Unit or apt #" aria-label="Unit or apt #">
                <button>Continue</button>
              </form><h2>Your Items</h2>
            </div>`}
          <div ${draft ? "" : "hidden"}>
            <form id="task-draft" action="/guest/${id}">${choices(category, draft)}</form>
            <a href="/guest/${id}">Edit address</a>
          </div>
          <button class="secondary" form="task-draft" formaction="/signin" formmethod="post" name="item" value="${id}">Continue as Alex Morgan</button>
        </section>`;
      },
      resume(id, form) {
        const draft = readProject(id, form);
        if (!draft) return;
        return draft.location === locations[0] && draft.items === draft.category.items[0]
          ? new URLSearchParams() : new URLSearchParams({ location: draft.location, items: draft.items });
      },
    },
    detail(id, params) {
      if (flow.locked()) return '<a href="/receipt">View receipt</a>';
      const category = categories.find(item => item.id === id);
      if (!category) return "";
      const draft = readProject(id, params);
      if ((params.has("location") || params.has("items")) && !draft) return invalid(`/item/${id}`);
      return "<h2>Describe your task</h2>" +
        (draft ? '<p role="status">Check your task details before browsing. No task has been booked.</p>' : "") +
        flow.form("/checkout", "Browse Taskers & prices", hidden("category", id) + choices(category, draft));
    },
    section(path) {
      if (!project || flow.locked()) return flow.section(path);
      const task = project;
      const description = `<p>${task.category.title} · ${task.location} · ${task.items}</p>${itemLink(task.category.id, "Change task details")}`;
      if (path === "/taskers") {
        const cards = taskers.map(pro => `<article class="card">${pro.art}
          <h2><a href="/taskers/${pro.id}">${pro.title}</a></h2>
          <p>${pro.detail}</p><strong>${money(total(pro.price, task))}</strong>${pro.unavailable ? " · Unavailable" : ""}</article>`);
        return `<h1>Browse Taskers &amp; prices</h1>${description}<div class="grid">${cards.join("")}</div>`;
      }
      const pro = taskers.find(item => path === `/taskers/${item.id}`);
      if (!pro) return flow.section(path);
      const change = '<a href="/taskers">Change tasker</a>';
      if (pro.unavailable) return `<h1>Unavailable</h1><p>${pro.title} has no open times.</p>${change}`;
      return `<h1>Confirm details</h1>${description}<h2>${pro.title}</h2><p>${pro.detail} · ${money(total(pro.price, task))}</p>
        ${flow.form("/quote", "Review task", hidden("id", pro.id) + choice("Start time", "time", times))}${change}`;
    },
    submit(path, data) {
      return flow.submit(path, data, () => {
        if (path === "/checkout") {
          const selected = readProject(data.get("category"), data);
          if (!selected || data.getAll("category").length !== 1) return "/unavailable";
          project = selected;
          flow.update();
          return "/taskers";
        }
        if (path !== "/quote" || !project) return undefined;
        const pro = taskers.find(item => item.id === data.get("id"));
        const time = times.find(value => value === data.get("time"));
        if (!pro || pro.unavailable || !time) return "/unavailable";
        return flow.update({
          ...project, item: project.category.id, tasker: pro.id, time, total: total(pro.price, project),
          edit: `/taskers/${pro.id}`,
          summary: `<h2>${pro.title}</h2><p>${project.category.title}</p><p>${project.location} · ${project.items} · ${time}</p>`,
        });
      });
    },
  };
}
